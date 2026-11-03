/**
 * Pure helpers for finding broken frames in a finished render. A broken
 * frame (a grey block, or the corner of the picture repeated across the
 * screen) differs sharply from the frame before it, while the frame after it
 * looks like the frame before it again. A real cut never comes back, so it is
 * not mistaken for a broken frame; and every suspect is re-rendered and
 * compared before anything is replaced, so a false alarm changes nothing.
 */

/** Mean absolute difference between two thumbnails (0–255). */
export function frameDistance(a: Uint8Array, b: Uint8Array): number {
  const length = Math.min(a.length, b.length);
  if (length === 0) return 0;
  let total = 0;
  for (let i = 0; i < length; i += 1) total += Math.abs(a[i] - b[i]);
  return total / length;
}

/** A jump smaller than this is ordinary movement. */
export const JUMP = 4;
/** After a broken run, the picture must come back this close to where it was. */
const RETURN = 0.35;
/** The longest run of broken frames looked for. */
const MAX_RUN = 3;

/**
 * Frames that look broken: they jump away from the frame before and the
 * picture returns within a few frames. The first and last frames are checked
 * against the two frames next to them.
 */
export function suspectFrames(thumbs: Uint8Array[]): number[] {
  const count = thumbs.length;
  const found = new Set<number>();
  if (count < 3) return [];
  const d = (i: number, j: number) => frameDistance(thumbs[i], thumbs[j]);

  for (let i = 1; i < count; i += 1) {
    const jump = d(i - 1, i);
    if (jump <= JUMP) continue;
    for (let run = 1; run <= MAX_RUN && i + run < count; run += 1) {
      if (d(i - 1, i + run) < jump * RETURN) {
        for (let k = i; k < i + run; k += 1) found.add(k);
        break;
      }
    }
  }
  // The ends have only one side to compare with.
  const first = d(0, 1);
  if (first > JUMP && d(1, 2) < first * RETURN) found.add(0);
  const last = d(count - 1, count - 2);
  if (last > JUMP && d(count - 2, count - 3) < last * RETURN) found.add(count - 1);

  return [...found].sort((a, b) => a - b);
}

/**
 * Whether a re-rendered frame should replace the original: it must differ
 * from the original (otherwise the original was fine) and sit closer to its
 * neighbours than the original did.
 */
export function shouldReplace(original: Uint8Array, redone: Uint8Array, neighbours: Uint8Array[]): boolean {
  if (frameDistance(original, redone) <= 2) return false;
  if (neighbours.length === 0) return true;
  const near = (frame: Uint8Array) => Math.min(...neighbours.map((other) => frameDistance(frame, other)));
  return near(redone) < near(original);
}
