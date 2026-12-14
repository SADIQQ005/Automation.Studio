import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Project } from '../src/core/types';

/**
 * The render cache. Each sequence is rendered as its own clip, so a sequence whose beats, pictures, clips
 * and render mode have not changed since its last render (and the app's code has not changed either) does
 * not need drawing again: the MP4 made last time is copied to the output instead. Renaming the output
 * file does not count as a change.
 */

export type RenderQuality = 'draft' | 'final';

/** Bump when the renderer's own output changes in a way the app's code stamp would not show. */
export const RENDER_CACHE_VERSION = 1;
export const RENDER_CACHE_FOLDER = '.render-cache';
/** How many cached clips are kept; the oldest go first. */
export const RENDER_CACHE_KEEP = 40;

export interface MediaStamp {
  path: string;
  bytes: number;
  modified: number;
}

/** Size and change time of every video the project plays from media/ or footage/ (they are not inside the project file). */
export function mediaStamps(project: Pick<Project, 'assets'>, projectRoot: string): MediaStamp[] {
  const stamps: MediaStamp[] = [];
  for (const asset of project.assets) {
    if (!asset.relativePath || !/^(media|footage)\//.test(asset.relativePath)) continue;
    const file = path.resolve(projectRoot, asset.relativePath);
    if (!file.startsWith(path.resolve(projectRoot) + path.sep)) continue;
    try {
      const stat = fs.statSync(file);
      stamps.push({ path: asset.relativePath, bytes: stat.size, modified: Math.round(stat.mtimeMs) });
    } catch {
      stamps.push({ path: asset.relativePath, bytes: -1, modified: 0 });
    }
  }
  return stamps.sort((a, b) => a.path.localeCompare(b.path));
}

/** A fingerprint of everything that decides what a render looks like. */
export function renderCacheKey(project: Project, quality: RenderQuality, media: MediaStamp[], codeStamp: number): string {
  // Where the file is written and what the project is called do not change a single frame.
  const { exportSettings: _exportSettings, name: _name, id: _id, ...look } = project as Project & Record<string, unknown>;
  const hash = createHash('sha256');
  hash.update(JSON.stringify({ version: RENDER_CACHE_VERSION, quality, codeStamp: Math.round(codeStamp), media }));
  hash.update(JSON.stringify(look));
  return hash.digest('hex').slice(0, 32);
}

export function cachedClipPath(projectRoot: string, key: string): string {
  return path.join(projectRoot, RENDER_CACHE_FOLDER, `${key}.mp4`);
}

/** The cached clip for this key, if one exists and is not empty. */
export function findCachedClip(projectRoot: string, key: string): string | null {
  const file = cachedClipPath(projectRoot, key);
  try {
    return fs.statSync(file).size > 0 ? file : null;
  } catch {
    return null;
  }
}

/** Keeps a finished render for next time, then trims the cache to the newest clips. */
export function storeCachedClip(projectRoot: string, key: string, output: string, keep = RENDER_CACHE_KEEP): void {
  const folder = path.join(projectRoot, RENDER_CACHE_FOLDER);
  fs.mkdirSync(folder, { recursive: true });
  const target = cachedClipPath(projectRoot, key);
  const partial = `${target}.part`;
  fs.copyFileSync(output, partial);
  fs.renameSync(partial, target);
  pruneCache(folder, keep);
}

export function pruneCache(folder: string, keep = RENDER_CACHE_KEEP): string[] {
  let files: { file: string; modified: number }[] = [];
  try {
    files = fs
      .readdirSync(folder)
      .filter((name) => name.endsWith('.mp4'))
      .map((name) => {
        const file = path.join(folder, name);
        return { file, modified: fs.statSync(file).mtimeMs };
      });
  } catch {
    return [];
  }
  const removed = files
    .sort((a, b) => b.modified - a.modified)
    .slice(keep)
    .map((entry) => entry.file);
  for (const file of removed) fs.rmSync(file, { force: true });
  return removed;
}

/** Where a render of this quality is written: a draft sits beside the final, never over it. */
export function outputFor(outputLocation: string, quality: RenderQuality): string {
  return quality === 'draft' ? outputLocation.replace(/(\.mp4)?$/i, '-draft.mp4') : outputLocation;
}
