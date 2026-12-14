import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { bundle } from '@remotion/bundler';
import {
  makeCancelSignal,
  openBrowser,
  renderFrames,
  stitchFramesToVideo,
  renderStill,
  selectComposition,
  type CancelSignal,
} from '@remotion/renderer';
import { CHROME_MODE, RENDER_ENTRY, compositionIdFor } from '../src/core/render';

/**
 * Use software drawing for repeatable, fully painted frames. ANGLE can be
 * faster, but its GPU occasionally returns incomplete text or shape layers;
 * set RENDER_GL=angle to opt back into that path. The frame repair pass still
 * checks every output frame before encoding.
 */
/**
 * How long a page may take to load the app and draw one frame. Remotion's
 * 30 seconds is too short on a laptop drawing in software while several pages
 * load at once (the map data especially): the render then fails with
 * "Waiting for root component to load".
 */
const RENDER_TIMEOUT_MS = Number(process.env.RENDER_TIMEOUT_MS) || 180_000;
/**
 * How many pages draw frames at once: half the processor cores, up to four
 * (four on an 8-core M2). Every frame is still checked afterwards and any
 * broken one redrawn, so drawing in parallel cannot let a bad frame through.
 * Set RENDER_CONCURRENCY=1 to draw one frame at a time again.
 */
const RENDER_CONCURRENCY = Number(process.env.RENDER_CONCURRENCY) || Math.max(1, Math.min(4, Math.floor(os.cpus().length / 2)));

type GlMode = 'swangle' | 'angle' | 'egl' | 'swiftshader' | 'vulkan' | 'angle-egl';
const RENDER_CHROMIUM_OPTIONS = {
  gl: (process.env.RENDER_GL as GlMode | undefined) ?? 'swangle',
};

/**
 * A draft is for checking timing, not for the channel: it draws on the GPU (ANGLE), at half size, to
 * JPEG frames, skips the flicker check and encodes quickly. A stray half-drawn frame is possible in a
 * draft; the final render (software drawing, PNG frames, every frame checked) is the one to upload.
 */
const DRAFT_CHROMIUM_OPTIONS = {
  gl: (process.env.RENDER_DRAFT_GL as GlMode | undefined) ?? 'angle',
};
const DRAFT_SCALE = Number(process.env.RENDER_DRAFT_SCALE) || 0.5;
import { isTerminalStatus, type RenderUpdate } from '../src/core/renderJob';
import { validateRenderRequest } from './validateRenderRequest';
import { diskSpaceProblemFor } from './diskSpace';
import { repairFrameFiles } from './repairFrames';
import { findCachedClip, mediaStamps, outputFor, renderCacheKey, storeCachedClip, type RenderQuality } from './renderCache';
import type { Project } from '../src/core/types';

const projectRoot = process.cwd();
const BASE = '/api/render';

interface RenderJob {
  id: string;
  update: RenderUpdate;
  cancelSignal: CancelSignal;
  cancel: () => void;
  cancelled: boolean;
  subscribers: Set<ServerResponse>;
  outputLocation: string | null;
  browserLogs: string[];
}

const jobs = new Map<string, RenderJob>();
let serveUrlPromise: Promise<string> | null = null;
/** The newest change to the app's code when the bundle was built. */
let bundledAt = 0;

/** The time of the most recent change to any file under src/ (a quick walk, no reading). */
function latestSourceChange(dir = path.resolve(projectRoot, 'src')): number {
  let latest = 0;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) latest = Math.max(latest, latestSourceChange(full));
    else {
      try {
        latest = Math.max(latest, fs.statSync(full).mtimeMs);
      } catch {
        // A file that vanished mid-walk does not matter.
      }
    }
  }
  return latest;
}

const initialUpdate = (): RenderUpdate => ({
  status: 'bundling',
  stage: 'Waiting for the composition bundle',
  overallProgress: 0,
  renderedFrames: 0,
  encodedFrames: 0,
  totalFrames: 0,
  outputPath: null,
  error: null,
});

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = chunk as Buffer;
    size += buffer.length;
    // Projects embed their images (map relief images can be several megabytes).
    if (size > 96 * 1024 * 1024) {
      throw new Error('The project payload is larger than the 96 MB limit.');
    }
    chunks.push(buffer);
  }
  if (chunks.length === 0) return null;
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
}

function broadcast(job: RenderJob): void {
  const payload = `data: ${JSON.stringify(job.update)}\n\n`;
  for (const subscriber of job.subscribers) {
    subscriber.write(payload);
  }
}

function patch(job: RenderJob, update: Partial<RenderUpdate>): void {
  job.update = { ...job.update, ...update };
  broadcast(job);
}

function closeSubscribers(job: RenderJob): void {
  for (const subscriber of job.subscribers) {
    subscriber.end();
  }
  job.subscribers.clear();
}

function describeError(error: unknown, browserLogs: string[]): string {
  const message = error instanceof Error ? error.message : String(error);
  const detail = browserLogs.slice(-4).join('\n');
  return detail.length > 0 ? `${message}\n\nBrowser log:\n${detail}` : message;
}

function getServeUrl(onProgress: (percent: number) => void): Promise<string> {
  // Rebuild when the app's code has changed since the last bundle, so a render
  // always matches the preview (an update no longer needs a server restart).
  const changed = latestSourceChange();
  if (serveUrlPromise !== null && changed > bundledAt) serveUrlPromise = null;
  if (serveUrlPromise === null) {
    bundledAt = changed;
    serveUrlPromise = bundle({
      entryPoint: path.resolve(projectRoot, RENDER_ENTRY),
      publicDir: null,
      onProgress,
    }).catch((error: unknown) => {
      serveUrlPromise = null;
      throw error;
    });
  }
  return serveUrlPromise;
}

/** The origin the renderer's browser uses to reach imported videos on this dev server. */
function mediaOriginFor(req: IncomingMessage): string {
  return `http://${req.headers.host ?? 'localhost:3000'}`;
}

async function runRender(
  job: RenderJob,
  project: Project,
  outputLocation: string,
  mediaOrigin: string,
  quality: RenderQuality,
  force: boolean,
): Promise<void> {
  const draft = quality === 'draft';
  const chromiumOptions = draft ? DRAFT_CHROMIUM_OPTIONS : RENDER_CHROMIUM_OPTIONS;
  const scale = draft ? DRAFT_SCALE : 1;
  const imageFormat = draft ? 'jpeg' : 'png';
  const frameExtension = draft ? '.jpeg' : '.png';
  try {
    // Nothing that shapes the picture has changed since this sequence was last rendered in this mode:
    // copy that clip instead of drawing every frame again.
    const cacheKey = renderCacheKey(project, quality, mediaStamps(project, projectRoot), latestSourceChange());
    const cached = force ? null : findCachedClip(projectRoot, cacheKey);
    if (cached !== null) {
      fs.copyFileSync(cached, outputLocation);
      patch(job, {
        status: 'done',
        stage: `Unchanged since its last ${quality} render, so that clip was reused (no frames drawn)`,
        overallProgress: 1,
        totalFrames: project.canvas.durationInFrames,
        outputPath: path.relative(projectRoot, outputLocation),
        error: null,
      });
      return;
    }

    patch(job, { status: 'bundling', stage: 'Building the composition bundle' });

    const serveUrl = await getServeUrl((percent) => {
      patch(job, {
        status: 'bundling',
        stage: `Building the composition bundle (${Math.round(percent)}%)`,
        overallProgress: 0.02 + (percent / 100) * 0.08,
      });
    });

    const inputProps = { project, mediaOrigin };
    const composition = await selectComposition({
      serveUrl,
      id: compositionIdFor(project),
      inputProps,
      chromeMode: CHROME_MODE,
      chromiumOptions,
      timeoutInMilliseconds: RENDER_TIMEOUT_MS,
    });

    const { canvas } = project;
    const totalFrames = canvas.durationInFrames;

    patch(job, {
      status: 'rendering',
      stage: `Rendering frame 0 of ${totalFrames}`,
      totalFrames,
      overallProgress: 0.1,
    });

    const fullComposition = {
      ...composition,
      durationInFrames: totalFrames,
      fps: canvas.fps,
      width: canvas.width,
      height: canvas.height,
    };
    const onBrowserLog = (log: { type: string; text: string }) => {
      if (log.type !== 'error' && log.type !== 'warning') return;
      job.browserLogs.push(`${log.type}: ${log.text}`);
      if (job.browserLogs.length > 20) job.browserLogs.shift();
    };

    // Draw → check → encode. Every frame is drawn to a PNG first, every PNG is
    // checked for flicker and redrawn if broken, and only then is the MP4
    // encoded, so a broken frame never reaches the video. One browser is used
    // for drawing and redrawing.
    const frameDir = fs.mkdtempSync(path.join(os.tmpdir(), 'automation-studio-frames-'));
    const browser = await openBrowser('chrome', { chromiumOptions, chromeMode: CHROME_MODE });
    let repairNote = draft ? `Draft complete (half size, not flicker-checked)` : 'Render complete';
    try {
      const { assetsInfo } = await renderFrames({
        composition: fullComposition,
        serveUrl,
        inputProps,
        outputDir: frameDir,
        imageFormat,
        ...(draft ? { jpegQuality: 85 } : {}),
        scale,
        chromeMode: CHROME_MODE,
        chromiumOptions,
        timeoutInMilliseconds: RENDER_TIMEOUT_MS,
        puppeteerInstance: browser,
        concurrency: RENDER_CONCURRENCY,
        cancelSignal: job.cancelSignal,
        logLevel: 'warn',
        onBrowserLog,
        onStart: () => undefined,
        onFrameUpdate: (renderedFrames) => {
          patch(job, {
            status: 'rendering',
            stage: `Rendering frame ${Math.min(renderedFrames + 1, totalFrames)} of ${totalFrames}`,
            renderedFrames,
            totalFrames,
            overallProgress: 0.1 + 0.6 * Math.min(1, renderedFrames / Math.max(1, totalFrames)),
          });
        },
      });
      if (job.cancelled) throw new Error('cancelled');

      const files = fs
        .readdirSync(frameDir)
        .filter((name) => name.endsWith(frameExtension))
        .sort()
        .map((name) => path.join(frameDir, name));
      if (files.length !== totalFrames) {
        throw new Error(`Expected ${totalFrames} frames but ${files.length} were drawn.`);
      }

      if (!draft && process.env.RENDER_REPAIR !== 'off') {
        const repair = await repairFrameFiles({
          files,
          onStage: (stage, share) => patch(job, { status: 'rendering', stage, overallProgress: 0.7 + 0.1 * share }),
          redraw: async (frames) => {
            // The pages already open draw the suspects again, in one batch.
            const retryDir = fs.mkdtempSync(path.join(frameDir, 'retry-'));
            await renderFrames({
              composition: fullComposition,
              serveUrl,
              inputProps,
              outputDir: retryDir,
              frames,
              imageFormat: 'png',
              chromeMode: CHROME_MODE,
              chromiumOptions: RENDER_CHROMIUM_OPTIONS,
              timeoutInMilliseconds: RENDER_TIMEOUT_MS,
              puppeteerInstance: browser,
              concurrency: RENDER_CONCURRENCY,
              cancelSignal: job.cancelSignal,
              logLevel: 'warn',
              onBrowserLog,
              onStart: () => undefined,
              onFrameUpdate: () => undefined,
            });
            const drawn = fs
              .readdirSync(retryDir)
              .filter((name) => name.endsWith('.png'))
              .sort()
              .map((name) => path.join(retryDir, name));
            // Files come out in frame order, one per requested frame.
            const sorted = [...frames].sort((x, y) => x - y);
            const byFrame = new Map(sorted.map((frame, index) => [frame, drawn[index] ?? '']));
            return frames.map((frame) => byFrame.get(frame) ?? '');
          },
        });
        const fixed = repair.replaced.length;
        repairNote =
          fixed > 0
            ? `Render complete; every frame checked, ${fixed} flickering frame${fixed === 1 ? '' : 's'} redrawn`
            : 'Render complete; every frame checked, none flickered';
        if (repair.unresolved.length > 0) {
          repairNote += `; frame${repair.unresolved.length === 1 ? '' : 's'} ${repair.unresolved.map((frame) => frame + 1).join(', ')} still looked wrong after redrawing`;
        }
        if (fixed > 0) console.log(`[render] Redrew frame(s) ${repair.replaced.map((frame) => frame + 1).join(', ')}`);
      }
      if (job.cancelled) throw new Error('cancelled');

      patch(job, { status: 'encoding', stage: 'Encoding the MP4', overallProgress: 0.8 });
      // renderFrames() tidies away its working folders when it finishes, but
      // stitchFramesToVideo() writes into them; make them again, and forget
      // any downloaded sound so it is fetched afresh for the mix.
      const downloadMap = assetsInfo.downloadMap as unknown as Record<string, unknown>;
      for (const key of ['assetDir', 'downloadDir', 'complexFilter', 'preEncode', 'audioMixing', 'audioPreprocessing', 'stitchFrames', 'compositingDir']) {
        const dir = downloadMap[key];
        if (typeof dir === 'string') fs.mkdirSync(dir, { recursive: true });
      }
      downloadMap.hasBeenDownloadedMap = {};
      downloadMap.isDownloadingMap = {};
      const hasSound = assetsInfo.assets.some((frameAssets) => frameAssets.audioAndVideoAssets.length > 0 || frameAssets.inlineAudioAssets.length > 0);
      await stitchFramesToVideo({
        assetsInfo,
        fps: canvas.fps,
        // Frames are drawn at the render's scale (a draft is half size).
        width: Math.round(canvas.width * scale),
        height: Math.round(canvas.height * scale),
        outputLocation,
        force: true,
        codec: 'h264',
        pixelFormat: 'yuv420p',
        colorSpace: 'bt709',
        crf: draft ? 23 : 16,
        // CRF sets the quality; the preset only trades encoding time for file
        // size, so a fast preset keeps the picture and saves minutes.
        x264Preset: draft ? 'ultrafast' : 'veryfast',
        muted: !hasSound,
        cancelSignal: job.cancelSignal,
        onProgress: (encodedFrames) => {
          patch(job, {
            status: 'encoding',
            stage: `Encoding frame ${Math.min(encodedFrames, totalFrames)} of ${totalFrames}`,
            encodedFrames,
            totalFrames,
            overallProgress: 0.8 + 0.2 * Math.min(1, encodedFrames / Math.max(1, totalFrames)),
          });
        },
      });
    } finally {
      await browser.close({ silent: true }).catch(() => undefined);
      fs.rmSync(frameDir, { recursive: true, force: true });
    }

    if (!fs.existsSync(outputLocation)) {
      throw new Error('The renderer finished but no file was written.');
    }
    if (fs.statSync(outputLocation).size <= 0) {
      throw new Error('The renderer wrote an empty file.');
    }
    try {
      storeCachedClip(projectRoot, cacheKey, outputLocation);
    } catch (error) {
      // A full disk or a locked folder only costs the next render its shortcut.
      console.warn(`[render] Could not keep this clip in the render cache: ${error instanceof Error ? error.message : String(error)}`);
    }

    patch(job, {
      status: 'done',
      stage: repairNote,
      overallProgress: 1,
      outputPath: path.relative(projectRoot, outputLocation),
      error: null,
    });
  } catch (error) {
    if (job.cancelled) {
      patch(job, { status: 'cancelled', stage: 'Render cancelled', error: null });
    } else {
      patch(job, {
        status: 'failed',
        stage: 'Render failed',
        error: describeError(error, job.browserLogs),
      });
    }
  } finally {
    closeSubscribers(job);
  }
}

function startRenderJob(project: Project, outputLocation: string, mediaOrigin: string, quality: RenderQuality, force: boolean): RenderJob {
  const { cancelSignal, cancel } = makeCancelSignal();
  const job: RenderJob = {
    id: randomUUID(),
    update: initialUpdate(),
    cancelSignal,
    cancel,
    cancelled: false,
    subscribers: new Set(),
    outputLocation,
    browserLogs: [],
  };
  jobs.set(job.id, job);
  void runRender(job, project, outputLocation, mediaOrigin, quality, force);
  return job;
}

function validateRequest(input: unknown): { project: Project; outputLocation: string } | string {
  const result = validateRenderRequest(input, projectRoot);
  if (!result.ok) return result.error;
  return { project: result.project, outputLocation: result.outputLocation };
}

function revealInFinder(target: string): void {
  const args = process.platform === 'darwin' ? ['-R', target] : [path.dirname(target)];
  const command = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open';
  const child = spawn(command, args, { stdio: 'ignore', detached: true });
  child.unref();
}

export async function handleRenderRequest(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<boolean> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (!url.pathname.startsWith(BASE)) return false;

  const rest = url.pathname.slice(BASE.length).replace(/^\//, '');
  const [first, second] = rest.split('/');

  if (first === 'health' && req.method === 'GET') {
    sendJson(res, 200, { available: true, chromeMode: CHROME_MODE });
    return true;
  }

  if (first === '' && req.method === 'POST') {
    let body: unknown;
    try {
      body = await readJsonBody(req);
    } catch (error) {
      sendJson(res, 400, { error: error instanceof Error ? error.message : 'Unreadable request body.' });
      return true;
    }
    const validated = validateRequest(body);
    if (typeof validated === 'string') {
      sendJson(res, 400, { error: validated });
      return true;
    }
    try {
      fs.mkdirSync(path.dirname(validated.outputLocation), { recursive: true });
    } catch (error) {
      sendJson(res, 400, {
        error: `The output directory could not be created: ${error instanceof Error ? error.message : String(error)}`,
      });
      return true;
    }
    const spaceProblem = diskSpaceProblemFor(
      path.dirname(validated.outputLocation),
      validated.project.canvas.width,
      validated.project.canvas.height,
      validated.project.canvas.durationInFrames,
    );
    if (spaceProblem !== null) {
      sendJson(res, 400, { error: spaceProblem });
      return true;
    }
    const options = (body ?? {}) as { quality?: unknown; force?: unknown };
    const quality: RenderQuality = options.quality === 'draft' ? 'draft' : 'final';
    const job = startRenderJob(validated.project, outputFor(validated.outputLocation, quality), mediaOriginFor(req), quality, options.force === true);
    sendJson(res, 202, { jobId: job.id });
    return true;
  }

  if (first === 'still' && req.method === 'POST') {
    // A single frame as a PNG, written next to where the MP4 would go.
    let body: unknown;
    try {
      body = await readJsonBody(req);
    } catch (error) {
      sendJson(res, 400, { error: error instanceof Error ? error.message : 'Unreadable request body.' });
      return true;
    }
    const validated = validateRequest(body);
    if (typeof validated === 'string') {
      sendJson(res, 400, { error: validated });
      return true;
    }
    const requested = (body as { frame?: unknown }).frame;
    const total = validated.project.canvas.durationInFrames;
    const frame = typeof requested === 'number' && Number.isFinite(requested) ? Math.max(0, Math.min(total - 1, Math.round(requested))) : 0;
    const output = validated.outputLocation.replace(/\.mp4$/i, '') + `-frame-${frame}.png`;
    try {
      fs.mkdirSync(path.dirname(output), { recursive: true });
      const serveUrl = await getServeUrl(() => undefined);
      const inputProps = { project: validated.project, mediaOrigin: mediaOriginFor(req) };
      const composition = await selectComposition({
        serveUrl,
        id: compositionIdFor(validated.project),
        inputProps,
        chromeMode: CHROME_MODE,
      chromiumOptions: RENDER_CHROMIUM_OPTIONS,
      timeoutInMilliseconds: RENDER_TIMEOUT_MS,
      });
      const { canvas } = validated.project;
      await renderStill({
        composition: { ...composition, durationInFrames: total, fps: canvas.fps, width: canvas.width, height: canvas.height },
        serveUrl,
        output,
        frame,
        inputProps,
        imageFormat: 'png',
        overwrite: true,
        chromeMode: CHROME_MODE,
      chromiumOptions: RENDER_CHROMIUM_OPTIONS,
      timeoutInMilliseconds: RENDER_TIMEOUT_MS,
      });
      if (!fs.existsSync(output) || fs.statSync(output).size <= 0) throw new Error('No image was written.');
      revealInFinder(output);
      sendJson(res, 200, { outputPath: path.relative(projectRoot, output) });
    } catch (error) {
      sendJson(res, 500, { error: error instanceof Error ? error.message : String(error) });
    }
    return true;
  }

  const job = first !== undefined ? jobs.get(first) : undefined;
  if (job === undefined) {
    sendJson(res, 404, { error: 'No render job with that id.' });
    return true;
  }

  if (second === 'events' && req.method === 'GET') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
    });
    res.write(`data: ${JSON.stringify(job.update)}\n\n`);
    if (isTerminalStatus(job.update.status)) {
      res.end();
      return true;
    }
    job.subscribers.add(res);
    req.on('close', () => {
      job.subscribers.delete(res);
    });
    return true;
  }

  if (second === 'cancel' && req.method === 'POST') {
    if (!isTerminalStatus(job.update.status)) {
      job.cancelled = true;
      job.cancel();
      patch(job, { status: 'cancelled', stage: 'Cancelling the render', error: null });
      closeSubscribers(job);
    }
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (second === 'reveal' && req.method === 'POST') {
    if (job.outputLocation === null || job.update.status !== 'done') {
      sendJson(res, 409, { error: 'That render has not produced a file yet.' });
      return true;
    }
    revealInFinder(job.outputLocation);
    sendJson(res, 200, { ok: true });
    return true;
  }

  sendJson(res, 404, { error: `No render endpoint at ${url.pathname}.` });
  return true;
}
