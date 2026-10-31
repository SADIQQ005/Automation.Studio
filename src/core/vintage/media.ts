/**
 * Imported videos are too large to embed in a project file, so the editor
 * copies them into the project's `media/` folder through the local dev
 * server, and projects refer to them by that path. The same server serves
 * them back for the preview and for renders.
 */

export const MEDIA_ROUTE = '/api/media';
export const MEDIA_FOLDER = 'media';

/** The relative path stored on the asset, e.g. `media/3fa2…-street.mp4`. */
export function mediaRelativePath(fileName: string): string {
  return `${MEDIA_FOLDER}/${fileName}`;
}

/** Only plain file names inside media/ are ever served or written. */
export function safeMediaFileName(name: string): string | null {
  const trimmed = name.trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,180}$/.test(trimmed)) return null;
  if (trimmed.includes('..')) return null;
  return trimmed;
}

/** The URL a stored media path is served at, made absolute against `origin` when one is given. */
export function mediaUrl(relativePath: string, origin?: string | null): string | null {
  const prefix = `${MEDIA_FOLDER}/`;
  if (!relativePath.startsWith(prefix)) return null;
  const file = safeMediaFileName(relativePath.slice(prefix.length));
  if (!file) return null;
  const route = `${MEDIA_ROUTE}/${encodeURIComponent(file)}`;
  return origin ? `${origin.replace(/\/+$/, '')}${route}` : route;
}

export const VIDEO_TYPES: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
};

export function videoMimeFor(fileName: string): string | null {
  const match = /\.[a-z0-9]+$/i.exec(fileName);
  return match ? (VIDEO_TYPES[match[0].toLowerCase()] ?? null) : null;
}
