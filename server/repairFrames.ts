import fs from 'node:fs';
import { frameDistance, shouldReplace, suspectFrames } from './frameCheck';
import { pngThumbnail } from './pngThumb';

/**
 * The flicker guard. Every frame is drawn to a PNG first. Before the PNGs
 * are encoded into the MP4, each one is read as a small thumbnail; any frame
 * that jumps away from its neighbours and comes straight back (a grey block,
 * or the corner of the picture repeated across the screen when Chrome hands
 * over a frame it has not finished drawing) is drawn again on its own,
 * checked, and written over the bad file. Only then is the video encoded.
 */

export interface RepairOptions {
  /** One PNG per frame, in frame order. */
  files: string[];
  /** Draws one frame to a PNG at `output`. */
  renderFrame: (frame: number, output: string) => Promise<void>;
  onStage?: (stage: string, share: number) => void;
}

export interface RepairResult {
  checked: number;
  suspects: number[];
  replaced: number[];
  /** Suspects that still looked wrong after every retry. */
  unresolved: number[];
}

const TRIES = 4;

export async function repairFrameFiles({ files, renderFrame, onStage }: RepairOptions): Promise<RepairResult> {
  const thumbs: Uint8Array[] = [];
  for (const [index, file] of files.entries()) {
    if (index % 30 === 0) onStage?.(`Checking frame ${index + 1} of ${files.length} for flicker`, index / Math.max(1, files.length));
    thumbs.push(pngThumbnail(fs.readFileSync(file)));
  }
  const suspects = suspectFrames(thumbs);
  const replaced: number[] = [];
  const unresolved: number[] = [];

  for (const [index, frame] of suspects.entries()) {
    onStage?.(`Redrawing frame ${frame + 1} (${index + 1} of ${suspects.length})`, 1);
    const neighbours = [frame - 1, frame + 1]
      .filter((other) => other >= 0 && other < thumbs.length && !suspects.includes(other))
      .map((other) => thumbs[other]);
    const retry = `${files[frame]}.retry.png`;
    let settled = false;
    for (let attempt = 0; attempt < TRIES && !settled; attempt += 1) {
      await renderFrame(frame, retry);
      const redone = pngThumbnail(fs.readFileSync(retry));
      if (shouldReplace(thumbs[frame], redone, neighbours)) {
        fs.copyFileSync(retry, files[frame]);
        thumbs[frame] = redone;
        replaced.push(frame);
        settled = true;
      } else if (frameDistance(thumbs[frame], redone) <= 2) {
        // Drawn again, it comes out the same: a real change, not a fault.
        settled = true;
      }
    }
    fs.rmSync(retry, { force: true });
    if (!settled) unresolved.push(frame);
  }
  return { checked: thumbs.length, suspects, replaced, unresolved };
}
