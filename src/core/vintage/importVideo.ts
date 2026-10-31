import type { AssetRef } from '../types';
import { MEDIA_ROUTE, videoMimeFor } from './media';

export interface ImportedVideo {
  asset: AssetRef;
  duration: number;
}

export type ImportVideoResult = { ok: true; result: ImportedVideo } | { ok: false; problem: string };

/** Reads a video's length and size in the browser without uploading it. */
function readVideoMetadata(file: File): Promise<{ duration: number; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    const done = () => URL.revokeObjectURL(url);
    video.onloadedmetadata = () => {
      const result = { duration: video.duration, width: video.videoWidth, height: video.videoHeight };
      done();
      if (!Number.isFinite(result.duration) || result.duration <= 0) reject(new Error('the browser could not read its length'));
      else resolve(result);
    };
    video.onerror = () => {
      done();
      reject(new Error('the browser could not decode it (try an H.264 MP4)'));
    };
    video.src = url;
  });
}

/**
 * Copies a video into the project's media folder through the local dev
 * server, then returns an asset that refers to it by path.
 */
export async function importVideoFile(
  file: File,
  onProgress?: (fraction: number) => void,
): Promise<ImportVideoResult> {
  if (!videoMimeFor(file.name)) {
    return { ok: false, problem: `${file.name} is not an MP4, M4V, MOV or WebM video.` };
  }
  let metadata: { duration: number; width: number; height: number };
  try {
    metadata = await readVideoMetadata(file);
  } catch (error) {
    return { ok: false, problem: `${file.name} could not be read: ${error instanceof Error ? error.message : String(error)}.` };
  }
  const uploaded = await new Promise<{ ok: true; body: { relativePath: string; bytes: number; fileName: string } } | { ok: false; problem: string }>(
    (resolve) => {
      const request = new XMLHttpRequest();
      request.open('POST', `${MEDIA_ROUTE}?name=${encodeURIComponent(file.name)}`);
      request.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress?.(event.loaded / event.total);
      };
      request.onload = () => {
        try {
          const body = JSON.parse(request.responseText) as { relativePath?: string; bytes?: number; fileName?: string; error?: string };
          if (request.status >= 200 && request.status < 300 && body.relativePath && body.fileName) {
            resolve({ ok: true, body: { relativePath: body.relativePath, bytes: body.bytes ?? file.size, fileName: body.fileName } });
          } else resolve({ ok: false, problem: body.error ?? `The upload failed (${request.status}).` });
        } catch {
          resolve({ ok: false, problem: `The upload failed (${request.status}).` });
        }
      };
      request.onerror = () =>
        resolve({
          ok: false,
          problem: 'The local media server is not reachable. Run the editor with `npm run dev` to import videos.',
        });
      request.send(file);
    },
  );
  if (!uploaded.ok) return { ok: false, problem: uploaded.problem };
  return {
    ok: true,
    result: {
      duration: metadata.duration,
      asset: {
        id: `video-${uploaded.body.fileName}`,
        kind: 'video',
        name: file.name,
        relativePath: uploaded.body.relativePath,
        mimeType: videoMimeFor(file.name),
        width: metadata.width,
        height: metadata.height,
        dataUrl: null,
        bytes: uploaded.body.bytes,
      },
    },
  };
}
