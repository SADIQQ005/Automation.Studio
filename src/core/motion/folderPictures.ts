import type { AssetRef } from '../types';
import { importMotionAsset } from './importAsset';
import { FOOTAGE_ROUTE, footageRelativePath, mediaUrl, videoMimeFor } from '../vintage/media';
import { normalizeName } from './story';

/** Where the dev server lists and serves the project's pictures/ folder. */
export const PICTURES_ROUTE = '/pictures/';

/** Badge pictures only ever show small, so they are embedded smaller and keep the saved project light. */
const BADGE_LONG_EDGE = 900;

/**
 * The name a beat uses for a picture file: "portrait__british-army-1942.jpg" is asked for as
 * [PORTRAIT:british-army-1942], "Bedouin tent.jpg" as subject "Bedouin tent".
 */
export function pictureStem(fileName: string): string {
  return fileName
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/^[a-z]+__/i, '')
    .replace(/@.*$/, '')
    .trim()
    .toLowerCase();
}

export interface FolderPicture {
  name: string;
  bytes: number;
  modified: number;
}

/** The files in the pictures/ folder a script names and the edit does not hold yet. */
export function picturesToPull(script: string, files: FolderPicture[], assets: AssetRef[]): FolderPicture[] {
  const have = new Set(assets.map((asset) => asset.name.toLowerCase()));
  const text = script.toLowerCase();
  return files.filter((file) => {
    const stem = pictureStem(file.name);
    return stem.length > 2 && !have.has(file.name.toLowerCase()) && text.includes(stem);
  });
}

/**
 * Pictures dropped into the project's pictures/ folder land in the edit on their own when a beat
 * names them, so a build never waits on uploading them one by one. Returns the new assets.
 */
export async function pullFolderPictures(script: string, assets: AssetRef[]): Promise<{ added: AssetRef[]; problems: string[] }> {
  let files: FolderPicture[] = [];
  try {
    const response = await fetch(PICTURES_ROUTE, { cache: 'no-store' });
    if (!response.ok) return { added: [], problems: [] };
    const body = (await response.json()) as { files?: FolderPicture[] };
    files = Array.isArray(body.files) ? body.files : [];
  } catch {
    // No dev server (a static build): there is no folder to read, and uploads still work.
    return { added: [], problems: [] };
  }
  const added: AssetRef[] = [];
  const problems: string[] = [];
  for (const file of picturesToPull(script, files, assets)) {
    try {
      const response = await fetch(PICTURES_ROUTE + encodeURIComponent(file.name), { cache: 'no-store' });
      if (!response.ok) throw new Error(String(response.status));
      const blob = await response.blob();
      const picture = new File([blob], file.name, { type: blob.type });
      const result = await importMotionAsset(picture, /^(portrait|org|logo|flag)__/i.test(file.name) ? BADGE_LONG_EDGE : undefined);
      if (result.ok) added.push(result.asset);
      else problems.push(result.problem);
    } catch {
      problems.push(`${file.name} in the pictures folder could not be read.`);
    }
  }
  return { added, problems };
}

/** Reads a clip's length and size from where it is served, without downloading all of it. */
function readClipMetadata(url: string): Promise<{ duration: number; width: number; height: number } | null> {
  if (typeof document === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    const timer = setTimeout(() => resolve(null), 15000);
    video.onloadedmetadata = () => {
      clearTimeout(timer);
      resolve(Number.isFinite(video.duration) && video.duration > 0 ? { duration: video.duration, width: video.videoWidth, height: video.videoHeight } : null);
    };
    video.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    video.src = url;
  });
}

/**
 * Video clips dropped into the project's footage/ folder come into the edit when a beat names them
 * ("shot "Port of Rotterdam"" finds "Port of Rotterdam.mp4"). They are played where they sit, not copied.
 */
export async function pullFolderFootage(script: string, assets: AssetRef[]): Promise<{ added: AssetRef[]; problems: string[] }> {
  let files: FolderPicture[] = [];
  try {
    const response = await fetch(`${FOOTAGE_ROUTE}/`, { cache: 'no-store' });
    if (!response.ok) return { added: [], problems: [] };
    const body = (await response.json()) as { files?: FolderPicture[] };
    files = Array.isArray(body.files) ? body.files : [];
  } catch {
    return { added: [], problems: [] };
  }
  const added: AssetRef[] = [];
  const problems: string[] = [];
  for (const file of picturesToPull(script, files, assets)) {
    const relativePath = footageRelativePath(file.name);
    const url = mediaUrl(relativePath);
    if (!url) continue;
    const meta = await readClipMetadata(url);
    if (!meta) {
      problems.push(`${file.name} in the footage folder could not be read (try an H.264 MP4).`);
      continue;
    }
    added.push({
      id: `footage-${normalizeName(file.name)}-${Math.round(file.modified)}`,
      kind: 'video',
      name: file.name,
      relativePath,
      mimeType: videoMimeFor(file.name),
      width: meta.width || null,
      height: meta.height || null,
      dataUrl: null,
      bytes: file.bytes,
      duration: meta.duration,
    });
  }
  return { added, problems };
}
