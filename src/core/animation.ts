import type { EasingName, KeyframeTiming } from './types';

const clamp01 = (value: number): number => (value < 0 ? 0 : value > 1 ? 1 : value);

const linear = (t: number): number => t;
const easeIn = (t: number): number => t * t;
const easeOut = (t: number): number => 1 - (1 - t) * (1 - t);
const easeInOut = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);
/** Constant speed in the middle, easing in over the first and out over the last 12%. */
const STEADY_RAMP = 0.12;
const steady = (t: number): number => {
  const a = STEADY_RAMP;
  const v = 1 / (1 - a); // the cruising speed that still ends at 1
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  if (t < a) return (v * t * t) / (2 * a);
  if (t > 1 - a) return 1 - (v * (1 - t) * (1 - t)) / (2 * a);
  return v * (t - a / 2);
};
const easeInOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export const EASING_FUNCTIONS: Record<EasingName, (t: number) => number> = {
  linear,
  'ease-in': easeIn,
  'ease-out': easeOut,
  'ease-in-out': easeInOut,
  'ease-out-cubic': easeOutCubic,
  'ease-in-out-cubic': easeInOutCubic,
  steady,
};

export const EASING_OPTIONS: { value: EasingName; label: string }[] = [
  { value: 'linear', label: 'Linear' },
  { value: 'ease-in', label: 'Ease in' },
  { value: 'ease-out', label: 'Ease out' },
  { value: 'ease-in-out', label: 'Ease in out' },
  { value: 'ease-out-cubic', label: 'Ease out cubic' },
  { value: 'ease-in-out-cubic', label: 'Ease in out cubic' },
  { value: 'steady', label: 'Steady (constant speed)' },
];

export function easingFn(name: EasingName): (t: number) => number {
  return EASING_FUNCTIONS[name] ?? linear;
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

export function progressAt(frame: number, timing: KeyframeTiming): number {
  if (timing.durationInFrames <= 0) {
    return frame >= timing.startFrame ? 1 : 0;
  }
  const t = (frame - timing.startFrame) / timing.durationInFrames;
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return clamp01(easingFn(timing.easing)(t));
}

export function linearProgressAt(frame: number, timing: KeyframeTiming): number {
  if (timing.durationInFrames <= 0) {
    return frame >= timing.startFrame ? 1 : 0;
  }
  return clamp01((frame - timing.startFrame) / timing.durationInFrames);
}

export function endFrame(timing: KeyframeTiming): number {
  return timing.startFrame + Math.max(0, timing.durationInFrames);
}

export function fadeAt(frame: number, timing: KeyframeTiming): number {
  return progressAt(frame, timing);
}

export function offsetAt(frame: number, timing: KeyframeTiming, distance: number): number {
  return lerp(distance, 0, progressAt(frame, timing));
}

export function counterAt(
  frame: number,
  timing: KeyframeTiming,
  from: number,
  to: number,
): number {
  return lerp(from, to, progressAt(frame, timing));
}

export function scaleAt(frame: number, timing: KeyframeTiming, from: number, to: number): number {
  return lerp(from, to, progressAt(frame, timing));
}

export function pathRevealAt(frame: number, timing: KeyframeTiming): number {
  return progressAt(frame, timing);
}

export function interpolateKeyframes<T extends { frame: number }>(
  frame: number,
  keyframes: T[],
  easing: EasingName,
): T {
  if (keyframes.length === 0) {
    throw new Error('interpolateKeyframes() requires at least one keyframe');
  }
  const sorted = [...keyframes].sort((a, b) => a.frame - b.frame);
  if (frame <= sorted[0].frame) return sorted[0];
  const last = sorted[sorted.length - 1];
  if (frame >= last.frame) return last;

  let index = 0;
  while (index < sorted.length - 1 && sorted[index + 1].frame <= frame) {
    index += 1;
  }
  const from = sorted[index];
  const to = sorted[index + 1];
  if (to.frame === from.frame) return to;

  const t = easingFn(easing)(clamp01((frame - from.frame) / (to.frame - from.frame)));
  const fromValues = from as unknown as Record<string, number>;
  const toValues = to as unknown as Record<string, number>;
  const out: Record<string, number> = { frame };

  for (const key of Object.keys(fromValues)) {
    if (key === 'frame') continue;
    const a = fromValues[key];
    const b = toValues[key];
    out[key] = typeof b === 'number' ? lerp(a, b, t) : a;
  }

  return out as unknown as T;
}
