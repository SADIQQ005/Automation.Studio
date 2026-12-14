import type { Project } from './types';

export type RenderStatus =
  | 'bundling'
  | 'rendering'
  | 'encoding'
  | 'stitching'
  | 'done'
  | 'failed'
  | 'cancelled';

export interface RenderUpdate {
  status: RenderStatus;
  stage: string;
  overallProgress: number;
  renderedFrames: number;
  encodedFrames: number;
  totalFrames: number;
  outputPath: string | null;
  error: string | null;
}

export const isTerminalStatus = (status: RenderStatus): boolean =>
  status === 'done' || status === 'failed' || status === 'cancelled';

/** A draft is half size and quick, for checking timing; a final is full size with every frame checked. */
export type RenderQuality = 'draft' | 'final';

export interface RenderRequest {
  project: Project;
  quality?: RenderQuality;
  /** Draw it again even if nothing changed since the last render. */
  force?: boolean;
}

const BASE = '/api/render';

export async function isRenderServerAvailable(): Promise<boolean> {
  try {
    const response = await fetch(`${BASE}/health`);
    if (!response.ok) return false;
    const body = (await response.json()) as { available?: boolean };
    return body.available === true;
  } catch {
    return false;
  }
}

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string };
    if (typeof body.error === 'string' && body.error.length > 0) return body.error;
  } catch {
    return `The render server replied with ${response.status}.`;
  }
  return `The render server replied with ${response.status}.`;
}

export async function startRender(project: Project, quality: RenderQuality = 'final', force = false): Promise<string> {
  const response = await fetch(BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project, quality, force } satisfies RenderRequest),
  });
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  const body = (await response.json()) as { jobId?: string };
  if (typeof body.jobId !== 'string') {
    throw new Error('The render server did not return a job id.');
  }
  return body.jobId;
}

/** Renders one frame as a PNG next to the clip's output path; resolves with the written path. */
export async function renderStillFrame(project: Project, frame: number): Promise<string> {
  const response = await fetch(`${BASE}/still`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project, frame }),
  });
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  const body = (await response.json()) as { outputPath?: string };
  if (typeof body.outputPath !== 'string') throw new Error('The render server did not return a file path.');
  return body.outputPath;
}

export function subscribeToRender(
  jobId: string,
  onUpdate: (update: RenderUpdate) => void,
): () => void {
  const source = new EventSource(`${BASE}/${jobId}/events`);
  source.onmessage = (event: MessageEvent<string>) => {
    const update = JSON.parse(event.data) as RenderUpdate;
    onUpdate(update);
    if (isTerminalStatus(update.status)) {
      source.close();
    }
  };
  return () => source.close();
}

export async function cancelRender(jobId: string): Promise<void> {
  await fetch(`${BASE}/${jobId}/cancel`, { method: 'POST' });
}

export async function revealRender(jobId: string): Promise<void> {
  const response = await fetch(`${BASE}/${jobId}/reveal`, { method: 'POST' });
  if (!response.ok) {
    throw new Error(await readError(response));
  }
}
