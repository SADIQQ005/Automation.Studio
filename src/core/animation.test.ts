import { describe, expect, it } from 'vitest';
import {
  EASING_FUNCTIONS,
  clamp,
  counterAt,
  easingFn,
  endFrame,
  fadeAt,
  interpolateKeyframes,
  lerp,
  linearProgressAt,
  offsetAt,
  pathRevealAt,
  progressAt,
  scaleAt,
} from './animation';
import type { EasingName, KeyframeTiming } from './types';

const timing = (patch: Partial<KeyframeTiming> = {}): KeyframeTiming => ({
  startFrame: 10,
  durationInFrames: 20,
  easing: 'linear',
  ...patch,
});

describe('clamp and lerp', () => {
  it('clamps into the range', () => {
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(11, 0, 10)).toBe(10);
  });

  it('lerps linearly, including outside 0..1', () => {
    expect(lerp(0, 10, 0)).toBe(0);
    expect(lerp(0, 10, 0.5)).toBe(5);
    expect(lerp(0, 10, 1)).toBe(10);
    expect(lerp(0, 10, 2)).toBe(20);
  });
});

describe('easing functions', () => {
  it('pins 0 -> 0 and 1 -> 1 for every easing', () => {
    for (const name of Object.keys(EASING_FUNCTIONS) as EasingName[]) {
      const fn = easingFn(name);
      expect(fn(0)).toBeCloseTo(0, 10);
      expect(fn(1)).toBeCloseTo(1, 10);
    }
  });

  it('falls back to linear for an unknown name', () => {
    expect(easingFn('nope' as EasingName)(0.25)).toBe(0.25);
  });

  it('ease-in is slower than linear at the midpoint, ease-out faster', () => {
    expect(easingFn('ease-in')(0.5)).toBeCloseTo(0.25, 10);
    expect(easingFn('ease-out')(0.5)).toBeCloseTo(0.75, 10);
    expect(easingFn('ease-out-cubic')(0.5)).toBeCloseTo(0.875, 10);
  });

  it('ease-in-out is symmetric around the midpoint', () => {
    for (const name of ['ease-in-out', 'ease-in-out-cubic'] as EasingName[]) {
      const fn = easingFn(name);
      expect(fn(0.25)).toBeCloseTo(1 - fn(0.75), 10);
      expect(fn(0.5)).toBeCloseTo(0.5, 10);
    }
  });
});

describe('progressAt', () => {
  it('is 0 before the window and 1 after it', () => {
    expect(progressAt(0, timing())).toBe(0);
    expect(progressAt(30, timing())).toBe(1);
    expect(progressAt(100, timing())).toBe(1);
  });

  it('is linear inside the window with linear easing', () => {
    expect(progressAt(15, timing())).toBeCloseTo(0.25, 10);
    expect(progressAt(20, timing())).toBeCloseTo(0.5, 10);
    expect(progressAt(29, timing())).toBeCloseTo(0.95, 10);
  });

  it('applies the named easing inside the window', () => {
    expect(progressAt(20, timing({ easing: 'ease-in' }))).toBeCloseTo(0.25, 10);
    expect(progressAt(20, timing({ easing: 'ease-out' }))).toBeCloseTo(0.75, 10);
  });

  it('acts as a step at the start frame when the duration is zero', () => {
    const step = timing({ durationInFrames: 0 });
    expect(progressAt(9, step)).toBe(0);
    expect(progressAt(10, step)).toBe(1);
  });
});

describe('linearProgressAt', () => {
  it('ignores easing', () => {
    expect(linearProgressAt(20, timing({ easing: 'ease-in' }))).toBeCloseTo(0.5, 10);
  });

  it('steps with a zero duration', () => {
    const step = timing({ durationInFrames: 0 });
    expect(linearProgressAt(9, step)).toBe(0);
    expect(linearProgressAt(10, step)).toBe(1);
  });
});

describe('endFrame', () => {
  it('sums start and duration, never negative', () => {
    expect(endFrame(timing())).toBe(30);
    expect(endFrame(timing({ durationInFrames: -5 }))).toBe(10);
  });
});

describe('fadeAt, offsetAt, counterAt, scaleAt, pathRevealAt', () => {
  it('fadeAt and pathRevealAt track progressAt', () => {
    expect(fadeAt(20, timing())).toBe(progressAt(20, timing()));
    expect(pathRevealAt(20, timing())).toBe(progressAt(20, timing()));
  });

  it('offsetAt travels from distance to 0', () => {
    expect(offsetAt(10, timing(), 40)).toBe(40);
    expect(offsetAt(20, timing(), 40)).toBe(20);
    expect(offsetAt(30, timing(), 40)).toBe(0);
  });

  it('counterAt and scaleAt interpolate from/to', () => {
    expect(counterAt(20, timing(), 0, 100)).toBe(50);
    expect(scaleAt(20, timing(), 2, 4)).toBe(3);
    expect(scaleAt(0, timing(), 2, 4)).toBe(2);
  });
});

describe('interpolateKeyframes', () => {
  const frames = [
    { frame: 0, zoom: 1, focusX: 0.2 },
    { frame: 30, zoom: 2, focusX: 0.6 },
    { frame: 60, zoom: 3, focusX: 0.4 },
  ];

  it('throws on an empty keyframe list', () => {
    expect(() => interpolateKeyframes(0, [], 'linear')).toThrow();
  });

  it('clamps to the first and last keyframes', () => {
    expect(interpolateKeyframes(-10, frames, 'linear')).toBe(frames[0]);
    expect(interpolateKeyframes(999, frames, 'linear')).toBe(frames[2]);
  });

  it('interpolates every numeric field between neighbours', () => {
    const mid = interpolateKeyframes(15, frames, 'linear');
    expect(mid.frame).toBe(15);
    expect(mid.zoom).toBeCloseTo(1.5, 10);
    expect(mid.focusX).toBeCloseTo(0.4, 10);
  });

  it('interpolates across later segments too', () => {
    const mid = interpolateKeyframes(45, frames, 'linear');
    expect(mid.zoom).toBeCloseTo(2.5, 10);
    expect(mid.focusX).toBeCloseTo(0.5, 10);
  });

  it('accepts unsorted keyframes', () => {
    const unsorted = [frames[2], frames[0], frames[1]];
    const mid = interpolateKeyframes(15, unsorted, 'linear');
    expect(mid.zoom).toBeCloseTo(1.5, 10);
  });

  it('applies easing inside a segment', () => {
    const mid = interpolateKeyframes(15, frames, 'ease-in');
    expect(mid.zoom).toBeCloseTo(1.25, 10);
  });

  it('returns the earlier keyframe exactly on a shared frame, then interpolates from the later one', () => {
    const duplicate = [
      { frame: 0, zoom: 1 },
      { frame: 0, zoom: 5 },
      { frame: 10, zoom: 9 },
    ];
    expect(interpolateKeyframes(0, duplicate, 'linear').zoom).toBe(1);
    expect(interpolateKeyframes(5, duplicate, 'linear').zoom).toBeCloseTo(7, 10);
  });

  it('keeps a single keyframe constant', () => {
    const single = [{ frame: 5, zoom: 2 }];
    expect(interpolateKeyframes(0, single, 'linear').zoom).toBe(2);
    expect(interpolateKeyframes(99, single, 'linear').zoom).toBe(2);
  });

  it('does not mutate the input array', () => {
    const copy = [...frames];
    interpolateKeyframes(15, frames, 'linear');
    expect(frames).toEqual(copy);
  });
});
