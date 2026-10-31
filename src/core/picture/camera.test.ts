import { describe, expect, it } from 'vitest';
import {
  MAX_ZOOM,
  MIN_ZOOM,
  cameraKeyframes,
  clampFocus,
  coverScale,
  displayedSize,
  focusRange,
  motionSpan,
  presetCameraMove,
  resolveCamera,
  visibleFractions,
  windowForAnimation,
} from './camera';
import type { CameraMove, CanvasSettings, PictureAnimation } from '../types';

const canvas: CanvasSettings = { width: 1920, height: 1080, fps: 30, durationInFrames: 150 };
const image = { width: 1536, height: 1024 };
const context = { canvas, image };

const animation: PictureAnimation = {
  preset: 'pan-left-to-right',
  startFrame: 15,
  durationInFrames: 90,
  easing: 'ease-in-out',
  holdFrames: 30,
};

const presetContext = {
  ...context,
  focalPoint: { x: 0.32, y: 0.42 },
  window: windowForAnimation(animation),
};

function covers(rect: { left: number; top: number; width: number; height: number }): boolean {
  return (
    rect.left <= 0.001 &&
    rect.top <= 0.001 &&
    rect.left + rect.width >= canvas.width - 0.001 &&
    rect.top + rect.height >= canvas.height - 0.001
  );
}

describe('cover geometry', () => {
  it('scales a landscape still to cover the frame', () => {
    expect(coverScale(canvas, image)).toBeCloseTo(1.25, 6);
    expect(displayedSize(canvas, image, 1)).toEqual({ width: 1920, height: 1280 });
  });

  it('reports the visible fraction of the still', () => {
    const fractions = visibleFractions(canvas, image, 1);
    expect(fractions.x).toBeCloseTo(1, 6);
    expect(fractions.y).toBeCloseTo(0.84375, 6);
  });

  it('collapses the focus axis when the still fills it exactly', () => {
    expect(focusRange(1)).toEqual({ min: 0.5, max: 0.5 });
    expect(focusRange(0.5)).toEqual({ min: 0.25, max: 0.75 });
  });

  it('reports the room a zoom level leaves for movement', () => {
    const span = motionSpan(canvas, image, 1.35);
    expect(span.x).toBeCloseTo(0.2593, 3);
    expect(span.y).toBeCloseTo(0.375, 3);
  });
});

describe('clampFocus', () => {
  it('centres the axis that has no slack at 1x', () => {
    const result = clampFocus({ x: 0.9, y: 0.9 }, canvas, image, 1);
    expect(result.clamped).toBe(true);
    expect(result.focus.x).toBeCloseTo(0.5, 6);
    expect(result.focus.y).toBeCloseTo(0.578125, 6);
  });

  it('leaves a focus point inside the safe area untouched', () => {
    const result = clampFocus({ x: 0.5, y: 0.5 }, canvas, image, 1.2);
    expect(result.clamped).toBe(false);
    expect(result.focus).toEqual({ x: 0.5, y: 0.5 });
  });
});

describe('resolveCamera', () => {
  const pan = presetCameraMove('pan-left-to-right', presetContext);

  it('keeps the still covering the frame for every frame of a move', () => {
    for (let frame = 0; frame <= canvas.durationInFrames; frame += 5) {
      expect(covers(resolveCamera(pan, frame, context).rect)).toBe(true);
    }
  });

  it('lifts a zoom below 1x back to the minimum and still covers the frame', () => {
    const move: CameraMove = {
      start: { frame: 0, zoom: 0.4, focusX: 0.5, focusY: 0.5 },
      end: { frame: 30, zoom: 0.4, focusX: 0.5, focusY: 0.5 },
      intermediates: [],
      easing: 'linear',
      clampToBounds: true,
    };
    const resolved = resolveCamera(move, 15, context);
    expect(resolved.zoom).toBe(MIN_ZOOM);
    expect(covers(resolved.rect)).toBe(true);
  });

  it('caps runaway zoom at the studio maximum', () => {
    const move: CameraMove = {
      start: { frame: 0, zoom: 25, focusX: 0.5, focusY: 0.5 },
      end: { frame: 30, zoom: 25, focusX: 0.5, focusY: 0.5 },
      intermediates: [],
      easing: 'linear',
      clampToBounds: true,
    };
    expect(resolveCamera(move, 0, context).zoom).toBe(MAX_ZOOM);
  });

  it('moves between the start and end keyframes', () => {
    const first = resolveCamera(pan, 15, context);
    const middle = resolveCamera(pan, 60, context);
    const last = resolveCamera(pan, 105, context);
    expect(first.focusX).toBeCloseTo(0.4167, 3);
    expect(last.focusX).toBeCloseTo(0.5833, 3);
    expect(middle.focusX).toBeGreaterThan(first.focusX);
    expect(middle.focusX).toBeLessThan(last.focusX);
  });

  it('holds the final framing after the move ends', () => {
    const last = resolveCamera(pan, 105, context);
    const held = resolveCamera(pan, 149, context);
    expect(held.focusX).toBeCloseTo(last.focusX, 6);
    expect(held.zoom).toBeCloseTo(last.zoom, 6);
  });
});

describe('camera presets', () => {
  it('pushes in toward the focal point', () => {
    const move = presetCameraMove('push-in', presetContext);
    expect(move.start.zoom).toBeCloseTo(1, 6);
    expect(move.end.zoom).toBeCloseTo(1.25, 6);
    expect(move.start.frame).toBe(15);
    expect(move.end.frame).toBe(105);
    expect(move.end.focusY).toBeCloseTo(0.42, 6);
    for (let frame = 15; frame <= 105; frame += 3) {
      expect(covers(resolveCamera(move, frame, context).rect)).toBe(true);
    }
  });

  it('pulls back to the wide shot', () => {
    const push = presetCameraMove('push-in', presetContext);
    const pull = presetCameraMove('pull-back', presetContext);
    expect(pull.start).toEqual(push.end);
    expect(pull.end).toEqual(push.start);
  });

  it('pans left to right inside the safe bounds', () => {
    const move = presetCameraMove('pan-left-to-right', presetContext);
    const span = motionSpan(canvas, image, move.start.zoom);
    expect(move.start.focusX).toBeCloseTo((1 - span.x) / 2, 6);
    expect(move.end.focusX).toBeCloseTo((1 + span.x) / 2, 6);
    expect(move.start.focusY).toBeCloseTo(move.end.focusY, 6);
  });

  it('pans right to left as the mirror of left to right', () => {
    const left = presetCameraMove('pan-left-to-right', presetContext);
    const right = presetCameraMove('pan-right-to-left', presetContext);
    expect(right.start.focusX).toBeCloseTo(left.end.focusX, 6);
    expect(right.end.focusX).toBeCloseTo(left.start.focusX, 6);
  });

  it('tilts vertically with the horizontal axis locked to the focal point', () => {
    const up = presetCameraMove('tilt-up', presetContext);
    expect(up.start.focusY).toBeGreaterThan(up.end.focusY);
    expect(up.start.focusX).toBeCloseTo(up.end.focusX, 6);
    const down = presetCameraMove('tilt-down', presetContext);
    expect(down.start.focusY).toBeCloseTo(up.end.focusY, 6);
    expect(down.end.focusY).toBeCloseTo(up.start.focusY, 6);
    for (let frame = 15; frame <= 105; frame += 5) {
      expect(covers(resolveCamera(up, frame, context).rect)).toBe(true);
    }
  });

  it('keeps the keyframes ordered and inside the animation window', () => {
    const move = presetCameraMove('pan-left-to-right', presetContext);
    const frames = cameraKeyframes(move).map((keyframe) => keyframe.frame);
    expect(frames).toEqual([...frames].sort((a, b) => a - b));
    expect(frames[0]).toBe(animation.startFrame);
    expect(frames[frames.length - 1]).toBe(animation.startFrame + animation.durationInFrames);
  });
});
