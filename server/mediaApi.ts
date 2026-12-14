import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { FOOTAGE_FOLDER, FOOTAGE_ROUTE, MEDIA_FOLDER, MEDIA_ROUTE, mediaRelativePath, safeFootageName, safeMediaFileName, videoMimeFor } from '../src/core/vintage/media';

/**
 * Local media store for imported videos. Uploads are written into the
 * project's `media/` folder (never anywhere else) and served back with HTTP
 * range support so the preview and the renderer can seek.
 */

const projectRoot = process.cwd();
const mediaRoot = path.join(projectRoot, MEDIA_FOLDER);
const footageRoot = path.join(projectRoot, FOOTAGE_FOLDER);
export const MAX_MEDIA_BYTES = 8 * 1024 * 1024 * 1024;

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(payload) });
  res.end(payload);
}

/** A stored name: a content-hash prefix plus a cleaned version of the original name. */
export function storedMediaName(originalName: string, hash: string): string | null {
  const extension = (/\.[a-z0-9]+$/i.exec(originalName)?.[0] ?? '').toLowerCase();
  if (!videoMimeFor(`x${extension}`)) return null;
  const stem = originalName
    .slice(0, originalName.length - extension.length)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  return safeMediaFileName(`${hash.slice(0, 12)}-${stem || 'video'}${extension}`);
}

/** Parses a single `bytes=start-end` range against a file size. */
export function parseRange(header: string | undefined, size: number): { start: number; end: number } | null | 'invalid' {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return 'invalid';
  let start: number;
  let end: number;
  if (match[1] === '') {
    const suffix = Number(match[2]);
    if (!Number.isFinite(suffix) || suffix <= 0) return 'invalid';
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? size - 1 : Math.min(size - 1, Number(match[2]));
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) return 'invalid';
  return { start, end };
}

async function upload(req: IncomingMessage, res: ServerResponse, originalName: string): Promise<void> {
  if (!videoMimeFor(originalName)) {
    sendJson(res, 400, { error: `${originalName} is not an MP4, M4V, MOV or WebM video.` });
    return;
  }
  fs.mkdirSync(mediaRoot, { recursive: true });
  const temporary = path.join(mediaRoot, `.upload-${randomUUID()}`);
  const hash = createHash('sha1');
  let bytes = 0;
  const out = fs.createWriteStream(temporary);
  try {
    for await (const chunk of req) {
      const buffer = chunk as Buffer;
      bytes += buffer.length;
      if (bytes > MAX_MEDIA_BYTES) throw new Error('The video is larger than the 8 GB import limit.');
      hash.update(buffer);
      if (!out.write(buffer)) await new Promise((resolve) => out.once('drain', resolve));
    }
    await new Promise<void>((resolve, reject) => out.end((error?: Error | null) => (error ? reject(error) : resolve())));
    if (bytes === 0) throw new Error('The upload was empty.');
    const fileName = storedMediaName(originalName, hash.digest('hex'));
    if (!fileName) throw new Error('The video name could not be stored safely.');
    const target = path.join(mediaRoot, fileName);
    if (fs.existsSync(target)) fs.unlinkSync(temporary);
    else fs.renameSync(temporary, target);
    sendJson(res, 201, { fileName, relativePath: mediaRelativePath(fileName), bytes, mimeType: videoMimeFor(fileName) });
  } catch (error) {
    out.destroy();
    if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    sendJson(res, 400, { error: error instanceof Error ? error.message : String(error) });
  }
}

function serve(req: IncomingMessage, res: ServerResponse, fileName: string, root = mediaRoot): void {
  const file = path.join(root, fileName);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    sendJson(res, 404, { error: root === footageRoot ? `No clip ${fileName} in ${FOOTAGE_FOLDER}/.` : `No media file ${fileName} in ${MEDIA_FOLDER}/. Import the video again.` });
    return;
  }
  const { size } = fs.statSync(file);
  const type = videoMimeFor(fileName) ?? 'application/octet-stream';
  const range = parseRange(req.headers.range, size);
  const common = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache', 'Access-Control-Allow-Origin': '*' };
  if (range === 'invalid') {
    res.writeHead(416, { ...common, 'Content-Range': `bytes */${size}` });
    res.end();
    return;
  }
  if (range === null) {
    res.writeHead(200, { ...common, 'Content-Length': size });
    if (req.method === 'HEAD') res.end();
    else fs.createReadStream(file).pipe(res);
    return;
  }
  res.writeHead(206, { ...common, 'Content-Length': range.end - range.start + 1, 'Content-Range': `bytes ${range.start}-${range.end}/${size}` });
  if (req.method === 'HEAD') res.end();
  else fs.createReadStream(file, { start: range.start, end: range.end }).pipe(res);
}

export async function handleMediaRequest(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (!url.pathname.startsWith(MEDIA_ROUTE)) return false;
  const rest = decodeURIComponent(url.pathname.slice(MEDIA_ROUTE.length).replace(/^\//, ''));

  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Range' });
    res.end();
    return true;
  }
  if (rest === '' && req.method === 'POST') {
    await upload(req, res, url.searchParams.get('name') ?? 'video.mp4');
    return true;
  }
  if (req.method === 'GET' || req.method === 'HEAD') {
    const fileName = safeMediaFileName(rest);
    if (!fileName) {
      sendJson(res, 400, { error: 'That is not a media file name.' });
      return true;
    }
    serve(req, res, fileName);
    return true;
  }
  sendJson(res, 404, { error: `No media endpoint at ${url.pathname}.` });
  return true;
}

/**
 * The project's footage/ folder: /api/footage/ lists the clips in it (name, bytes, modified time) and
 * /api/footage/<name> serves one with range support, so the edit plays clips where they sit.
 */
export async function handleFootageRequest(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (!url.pathname.startsWith(FOOTAGE_ROUTE)) return false;
  const rest = decodeURIComponent(url.pathname.slice(FOOTAGE_ROUTE.length).replace(/^\//, ''));
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Range' });
    res.end();
    return true;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendJson(res, 404, { error: `No footage endpoint at ${url.pathname}.` });
    return true;
  }
  if (rest === '') {
    const files = fs.existsSync(footageRoot)
      ? fs
          .readdirSync(footageRoot, { withFileTypes: true })
          .filter((entry) => entry.isFile() && safeFootageName(entry.name))
          .map((entry) => {
            const stat = fs.statSync(path.join(footageRoot, entry.name));
            return { name: entry.name, bytes: stat.size, modified: stat.mtimeMs };
          })
      : [];
    res.setHeader('Access-Control-Allow-Origin', '*');
    sendJson(res, 200, { files });
    return true;
  }
  const fileName = safeFootageName(rest);
  if (!fileName) {
    sendJson(res, 400, { error: 'That is not a clip name.' });
    return true;
  }
  serve(req, res, fileName, footageRoot);
  return true;
}
