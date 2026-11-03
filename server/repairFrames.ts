import fs from 'node:fs';
import { THUMB_HEIGHT, THUMB_WIDTH, sameFrame, shouldReplace, suspectFrames } from './frameCheck';
import { pngThumbnail } from './pngThumb';

/**
 * The flicker guard. Every frame is drawn to a PNG first. Before the PNGs
 * are encoded into the MP4, each one is read as a small thumbnail; any frame
 * where some part of the picture blinks away and comes straight back (a grey
 * block, the corner of the picture repeated across the screen, a number that
 * vanishes for a frame) is drawn again, checked, and written over the bad
 * file. Only then is the video encoded.
 *
 * Suspects are redrawn together in one batch per attempt, by the pages that
 * are already open, which is far quicker than opening a page per frame.
 */

export interface RepairOptions {
  /** One PNG per frame, in frame order. */
  files: string[];
  /** Draws the given frames again and returns one PNG path per frame, in the same order. */
  redraw: (frames: number[]) => Promise<string[]>;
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

export async function repairFrameFiles({ files, redraw, onStage }: RepairOptions): Promise<RepairResult> {
  const thumbs: Uint8Array[] = [];
  for (const [index, file] of files.entries()) {
    if (index % 60 === 0) onStage?.(`Checking frame ${index + 1} of ${files.length} for flicker`, index / Math.max(1, files.length));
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
    suspects.forEach((frame) => allSuspects.add(frame));
    const neighboursOf = new Map(
      suspects.map((frame) => [
        frame,
        [frame - 1, frame + 1]
          .filter((other) => other >= 0 && other < thumbs.length && !suspects.includes(other))
          .map((other) => thumbs[other]),
      ]),
    );
    let waiting = suspects;
    for (let attempt = 0; attempt < TRIES && waiting.length > 0; attempt += 1) {
      onStage?.(`Redrawing ${waiting.length} frame${waiting.length === 1 ? '' : 's'}${attempt > 0 || pass > 0 ? ` (try ${pass * TRIES + attempt + 1})` : ''}`, 1);
      const outputs = await redraw(waiting);
      const still: number[] = [];
      waiting.forEach((frame, index) => {
        const output = outputs[index];
        const redone = output && fs.existsSync(output) ? pngThumbnail(fs.readFileSync(output), THUMB_WIDTH, THUMB_HEIGHT) : null;
        if (!redone) {
          still.push(frame);
        } else if (shouldReplace(thumbs[frame], redone, neighboursOf.get(frame) ?? [])) {
          fs.copyFileSync(output, files[frame]);
          thumbs[frame] = redone;
          replaced.add(frame);
        } else if (sameFrame(thumbs[frame], redone)) {
          // Drawn again, it comes out the same: a real change, not a fault.
          confirmed.add(frame);
        } else {
          still.push(frame);
        }
        if (output) fs.rmSync(output, { force: true });
      });
      waiting = still;
    }
    unresolved = waiting;
  }
  return {
    checked: thumbs.length,
    suspects: [...allSuspects].sort((a, b) => a - b),
    replaced: [...replaced].sort((a, b) => a - b),
    unresolved,
  };
}
