import fs from 'node:fs';
import { THUMB_HEIGHT, THUMB_WIDTH, sameFrame, shouldReplace, suspectFrames } from './frameCheck';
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
const PASSES = 3;

export async function repairFrameFiles({ files, renderFrame, onStage }: RepairOptions): Promise<RepairResult> {
  const thumbs: Uint8Array[] = [];
  for (const [index, file] of files.entries()) {
    if (index % 30 === 0) onStage?.(`Checking frame ${index + 1} of ${files.length} for flicker`, index / Math.max(1, files.length));
    thumbs.push(pngThumbnail(fs.readFileSync(file), THUMB_WIDTH, THUMB_HEIGHT));
  }
  const allSuspects = new Set<number>();
  const replaced = new Set<number>();
  /** Frames that come out the same when drawn again: real changes. */
  const confirmed = new Set<number>();
  let unresolved: number[] = [];

  // Check, redraw, and check again: a redrawn frame can reveal its neighbour
  // as the odd one out, so keep going until a pass finds nothing new.
  for (let pass = 0; pass < PASSES; pass += 1) {
    const suspects = suspectFrames(thumbs).filter((frame) => !confirmed.has(frame));
    if (suspects.length === 0) break;
    unresolved = [];
    for (const [index, frame] of suspects.entries()) {
      allSuspects.add(frame);
      onStage?.(`Redrawing frame ${frame + 1} (${index + 1} of ${suspects.length}${pass > 0 ? `, pass ${pass + 1}` : ''})`, 1);
      const neighbours = [frame - 1, frame + 1]
        .filter((other) => other >= 0 && other < thumbs.length && !suspects.includes(other))
        .map((other) => thumbs[other]);
      const retry = `${files[frame]}.retry.png`;
      let settled = false;
      for (let attempt = 0; attempt < TRIES && !settled; attempt += 1) {
        await renderFrame(frame, retry);
        const redone = pngThumbnail(fs.readFileSync(retry), THUMB_WIDTH, THUMB_HEIGHT);
        if (shouldReplace(thumbs[frame], redone, neighbours)) {
          fs.copyFileSync(retry, files[frame]);
          thumbs[frame] = redone;
          replaced.add(frame);
          settled = true;
        } else if (sameFrame(thumbs[frame], redone)) {
          // Drawn again, it comes out the same: a real change, not a fault.
          confirmed.add(frame);
          settled = true;
        }
      }
      fs.rmSync(retry, { force: true });
      if (!settled) unresolved.push(frame);
    }
  }
  return {
    checked: thumbs.length,
    suspects: [...allSuspects].sort((a, b) => a - b),
    replaced: [...replaced].sort((a, b) => a - b),
    unresolved,
  };
}
