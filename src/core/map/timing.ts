import { clamp, progressAt } from '../animation';
import type { KeyframeTiming } from '../types';

/**
 * A map that opens close ("map | start close") carries on from the sequence before: the beats in its first
 * half second set the scene it opens on, already in place on the first frame.
 */
export const OPENING_SECONDS = 0.5;

/** Entrance progress (0 to 1) of an item, optionally delayed by a stagger offset. */
export function entranceAt(frame: number, timing: KeyframeTiming, offsetFrames = 0): number {
  return progressAt(frame, { ...timing, startFrame: timing.startFrame + offsetFrames });
}

/** 1 until the exit frame, then fades to 0 over the exit duration. A null exit never fades. */
export function exitFactorAt(
  frame: number,
  exitFrame: number | null,
  exitDuration: number,
  timing: KeyframeTiming,
): number {
  if (exitFrame === null || !Number.isFinite(exitFrame)) return 1;
  return (
    1 -
    progressAt(frame, {
      startFrame: exitFrame,
      durationInFrames: Math.max(0, exitDuration),
      easing: timing.easing,
    })
  );
}

/** How visible an item is on a frame: its entrance multiplied by its exit fade. */
export function visibilityAt(
  frame: number,
  timing: KeyframeTiming,
  exitFrame: number | null,
  exitDuration: number,
  offsetFrames = 0,
): number {
  return entranceAt(frame, timing, offsetFrames) * exitFactorAt(frame, exitFrame, exitDuration, timing);
}

/** A smooth 0..1..0 pulse, one cycle every `periodFrames`. Frame based, so renders repeat exactly. */
export function pulseAt(frame: number, periodFrames = 45): number {
  const period = Math.max(2, periodFrames);
  return 0.5 - 0.5 * Math.cos(((frame % period) / period) * Math.PI * 2);
}

/** The last frame an item is still changing on (its staggered entrance, or its exit). */
export function itemEndFrame(
  timing: KeyframeTiming,
  count: number,
  staggerFrames: number,
  exitFrame: number | null,
  exitDuration: number,
): number {
  const entranceEnd =
    timing.startFrame + Math.max(0, count - 1) * Math.max(0, staggerFrames) + Math.max(0, timing.durationInFrames);
  if (exitFrame === null) return entranceEnd;
  return Math.max(entranceEnd, exitFrame + Math.max(0, exitDuration));
}

export const clamp01 = (value: number): number => clamp(value, 0, 1);
