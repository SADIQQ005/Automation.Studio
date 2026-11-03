import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RenderInternals } from '@remotion/renderer';
import { frameDistance, shouldReplace, suspectFrames } from './frameCheck';

/**
 * The last line of defence against flicker. After the MP4 is written, every
 * frame is read back as a small thumbnail. Any frame that jumps away and
 * comes straight back (a grey block, or the corner of the picture repeated
 * across the screen when Chrome captures a frame before it has finished
 * drawing it) is drawn again on its own, checked, and swapped into the video.
 */

const THUMB_W = 64;
const THUMB_H = 36;
const THUMB_SIZE = THUMB_W * THUMB_H;

const runFfmpeg = async (args: string[]): Promise<Buffer> => {
  // RENDER_FFMPEG points at another ffmpeg (used by the tests on Linux).
  if (process.env.RENDER_FFMPEG) {
    const { execFile } = await import('node:child_process');
    return new Promise((resolve, reject) => {
      execFile(process.env.RENDER_FFMPEG as string, args, { encoding: 'buffer', maxBuffer: 1024 * 1024 * 1024 }, (error, stdout) =>
        error ? reject(error) : resolve(stdout),
      );
    });
  }
  const task = RenderInternals.callFf({
    bin: 'ffmpeg',
    args,
    indent: false,
    logLevel: 'error',
    binariesDirectory: null,
    cancelSignal: undefined,
    // Raw thumbnails come back on stdout as bytes, not text.
    options: { encoding: null, maxBuffer: 1024 * 1024 * 1024 } as unknown as Parameters<typeof RenderInternals.callFf>[0]['options'],
  });
  const result = await task;
  return result.stdout as unknown as Buffer;
};

/** Grey thumbnails (full range) of every frame of a video or of one image. */
async function thumbnails(input: string, isVideo: boolean): Promise<Uint8Array[]> {
  const scale = isVideo
    ? `scale=${THUMB_W}:${THUMB_H}:flags=area:in_range=tv:out_range=pc,format=gray`
    : `scale=${THUMB_W}:${THUMB_H}:flags=area,format=gray`;
  const raw = await runFfmpeg(['-v', 'error', '-i', input, '-vf', scale, '-f', 'rawvideo', '-pix_fmt', 'gray', 'pipe:1']);
  const frames: Uint8Array[] = [];
  for (let offset = 0; offset + THUMB_SIZE <= raw.length; offset += THUMB_SIZE) {
    frames.push(new Uint8Array(raw.subarray(offset, offset + THUMB_SIZE)));
  }
  return frames;
}

export interface RepairOptions {
  video: string;
  /** Draws one frame to a PNG at `output`. */
  renderFrame: (frame: number, output: string) => Promise<void>;
  onStage?: (stage: string) => void;
}

export interface RepairResult {
  checked: number;
  suspects: number[];
  replaced: number[];
}

const TRIES = 3;

export async function repairBrokenFrames({ video, renderFrame, onStage }: RepairOptions): Promise<RepairResult> {
  onStage?.('Checking every frame for flicker');
  const thumbs = await thumbnails(video, true);
  const suspects = suspectFrames(thumbs);
  if (suspects.length === 0) return { checked: thumbs.length, suspects, replaced: [] };

  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'automation-studio-repair-'));
  const replacements = new Map<number, string>();
  try {
    for (const [index, frame] of suspects.entries()) {
      onStage?.(`Redrawing frame ${frame + 1} (${index + 1} of ${suspects.length})`);
      const neighbours = [frame - 1, frame + 1]
        .filter((other) => other >= 0 && other < thumbs.length && !suspects.includes(other))
        .map((other) => thumbs[other]);
      for (let attempt = 0; attempt < TRIES; attempt += 1) {
        const output = path.join(work, `frame-${frame}-${attempt}.png`);
        await renderFrame(frame, output);
        const [redone] = await thumbnails(output, false);
        if (!redone) continue;
        if (shouldReplace(thumbs[frame], redone, neighbours)) {
          replacements.set(frame, output);
          break;
        }
        // The redo matches the original: it was a real change, not a fault.
        if (frameDistance(thumbs[frame], redone) <= 2) break;
      }
    }

    if (replacements.size === 0) return { checked: thumbs.length, suspects, replaced: [] };

    onStage?.(`Fixing ${replacements.size} flickering frame${replacements.size === 1 ? '' : 's'}`);
    const frames = [...replacements.keys()].sort((a, b) => a - b);
    const inputs: string[] = ['-v', 'error', '-y', '-i', video];
    for (const frame of frames) inputs.push('-i', replacements.get(frame) as string);
    // Each redrawn PNG is converted with the video's own colour matrix and laid
    // over the video on its frame only.
    const parts: string[] = [];
    let last = '0:v';
    frames.forEach((frame, index) => {
      const input = index + 1;
      parts.push(`[${input}:v]scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p[p${index}]`);
      parts.push(`[${last}][p${index}]overlay=0:0:format=yuv420:eof_action=repeat:enable='eq(n,${frame})'[v${index}]`);
      last = `v${index}`;
    });
    const fixed = path.join(work, 'fixed.mp4');
    await runFfmpeg([
      ...inputs,
      '-filter_complex',
      parts.join(';'),
      '-map',
      `[${last}]`,
      '-map',
      '0:a?',
      '-c:a',
      'copy',
      '-c:v',
      'libx264',
      '-crf',
      '14',
      '-preset',
      'medium',
      '-pix_fmt',
      'yuv420p',
      '-colorspace',
      'bt709',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-movflags',
      '+faststart',
      fixed,
    ]);

    // Check the result once more before it replaces the render.
    const after = await thumbnails(fixed, true);
    if (after.length !== thumbs.length) throw new Error('The repaired video has a different number of frames.');
    fs.copyFileSync(fixed, video);
    return { checked: thumbs.length, suspects, replaced: frames };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}
