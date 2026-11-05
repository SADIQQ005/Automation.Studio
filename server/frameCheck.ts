/**
 * Pure helpers for finding broken frames in a render. A broken frame differs
 * sharply from the frame before it, and the frame after it looks like the
 * frame before it again: the picture "blinks". That can be the whole frame
 * (a grey block, the corner of the picture repeated across the screen) or
 * one part of it (a number that vanishes for a single frame). So frames are
 * compared cell by cell on a small grid, and a blink in any one cell counts.
 *
 * A real cut or a new element never blinks back, so it is not mistaken for a
 * fault; and every suspect is drawn again and compared before anything is
 * replaced, so a false alarm changes nothing.
 */

/** Thumbnail size the checks work on. The 5× downsample keeps small lettering and meter segments visible. */
export const THUMB_WIDTH = 384;
export const THUMB_HEIGHT = 216;
/** Grid cell size in thumbnail pixels: 64 × 36 cells. Fine enough to retain small glyph strokes. */
const CELL = 6;
const COLUMNS = THUMB_WIDTH / CELL;
const ROWS = THUMB_HEIGHT / CELL;

/** A cell that changes less than this (mean, 0–255) is ordinary movement. */
export const CELL_JUMP = 5;
/** After a blink, the cell must come back at least this close to where it was. */
const RETURN = 0.35;
/** The longest run of broken frames looked for. */
const MAX_RUN = 8;

/** Mean absolute difference per grid cell. */
export function cellDistances(a: Uint8Array, b: Uint8Array): Float32Array {
  const out = new Float32Array(COLUMNS * ROWS);
  if (a.length !== THUMB_WIDTH * THUMB_HEIGHT || b.length !== a.length) {
    // Not a grid thumbnail: one cell for the whole picture.
    out[0] = frameDistance(a, b);
    return out;
  }
  for (let y = 0; y < THUMB_HEIGHT; y += 1) {
    const row = Math.floor(y / CELL) * COLUMNS;
    for (let x = 0; x < THUMB_WIDTH; x += 1) {
      const i = y * THUMB_WIDTH + x;
      out[row + Math.floor(x / CELL)] += Math.abs(a[i] - b[i]);
    }
  }
  for (let c = 0; c < out.length; c += 1) out[c] /= CELL * CELL;
  return out;
}

/** Mean absolute difference between two thumbnails (0–255). */
export function frameDistance(a: Uint8Array, b: Uint8Array): number {
  const length = Math.min(a.length, b.length);
  if (length === 0) return 0;
  let total = 0;
  for (let i = 0; i < length; i += 1) total += Math.abs(a[i] - b[i]);
  return total / length;
}

/** Largest single-cell difference. */
export function largestCellChange(a: Uint8Array, b: Uint8Array): number {
  let largest = 0;
  for (const value of cellDistances(a, b)) largest = Math.max(largest, value);
  return largest;
}

/** Whether some cell jumps from `before` to `during` and comes back in `after`. */
function blinks(before: Uint8Array, during: Uint8Array, after: Uint8Array): boolean {
  const jump = cellDistances(before, during);
  const back = cellDistances(before, after);
  for (let c = 0; c < jump.length; c += 1) {
    if (jump[c] > CELL_JUMP && back[c] < jump[c] * RETURN) return true;
  }
  return false;
}

/**
 * Frames that look broken: some part of the picture jumps away from the frame
 * before and returns within a few frames. The first and last frames are
 * checked against the two frames next to them.
 */
export function suspectFrames(thumbs: Uint8Array[]): number[] {
  const count = thumbs.length;
  const found = new Set<number>();
  if (count < 3) return [];

  for (let i = 1; i < count; i += 1) {
    for (let run = 1; run <= MAX_RUN && i + run < count; run += 1) {
      if (blinks(thumbs[i - 1], thumbs[i], thumbs[i + run])) {
        for (let k = i; k < i + run; k += 1) found.add(k);
        break;
      }
    }
  }
  // The ends have only one side to compare with.
  if (blinks(thumbs[1], thumbs[0], thumbs[2])) found.add(0);
  if (blinks(thumbs[count - 2], thumbs[count - 1], thumbs[count - 3])) found.add(count - 1);

  return [...found].sort((a, b) => a - b);
}

/** Drawn again, the frame comes out the same as before. */
export function sameFrame(a: Uint8Array, b: Uint8Array): boolean {
  return largestCellChange(a, b) <= 3;
}

/**
 * Whether a redrawn frame should replace the original: it must differ from
 * the original and sit closer to its neighbours than the original did.
 */
export function shouldReplace(original: Uint8Array, redone: Uint8Array, neighbours: Uint8Array[]): boolean {
  if (sameFrame(original, redone)) return false;
  if (neighbours.length === 0) return true;
  const near = (frame: Uint8Array) => Math.min(...neighbours.map((other) => largestCellChange(frame, other)));
  return near(redone) < near(original);
}
