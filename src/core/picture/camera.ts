import { clamp, interpolateKeyframes } from '../animation';
import type {
  CameraKeyframe,
  CameraMove,
  CanvasSettings,
  EasingName,
  PictureAnimation,
  PictureCameraPreset,
} from '../types';

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 8;

const PAN_TARGET_SPAN = 0.15;
const PAN_ZOOM_CANDIDATES = [1.1, 1.2, 1.35, 1.6, 2, 3, 4, 6, MAX_ZOOM];

export interface ImageSize {
  width: number;
  height: number;
}

export interface FramingRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ResolvedCamera {
  zoom: number;
  focusX: number;
  focusY: number;
  clamped: boolean;
  rect: FramingRect;
}

export interface FramingContext {
  canvas: CanvasSettings;
  image: ImageSize;
}

export interface AxisRange {
  min: number;
  max: number;
}

export function coverScale(canvas: CanvasSettings, image: ImageSize): number {
  if (image.width <= 0 || image.height <= 0) return 1;
  return Math.max(canvas.width / image.width, canvas.height / image.height);
}

export function displayedSize(
  canvas: CanvasSettings,
  image: ImageSize,
  zoom: number,
): { width: number; height: number } {
  const scale = coverScale(canvas, image) * zoom;
  return { width: image.width * scale, height: image.height * scale };
}

export function visibleFractions(
  canvas: CanvasSettings,
  image: ImageSize,
  zoom: number,
): { x: number; y: number } {
  const size = displayedSize(canvas, image, zoom);
  if (size.width <= 0 || size.height <= 0) return { x: 1, y: 1 };
  return { x: clamp(canvas.width / size.width, 0, 1), y: clamp(canvas.height / size.height, 0, 1) };
}

export function focusRange(fraction: number): AxisRange {
  if (fraction >= 1) return { min: 0.5, max: 0.5 };
  const half = fraction / 2;
  return { min: half, max: 1 - half };
}

export function clampFocus(
  focus: { x: number; y: number },
  canvas: CanvasSettings,
  image: ImageSize,
  zoom: number,
): { focus: { x: number; y: number }; clamped: boolean } {
  const fractions = visibleFractions(canvas, image, zoom);
  const xRange = focusRange(fractions.x);
  const yRange = focusRange(fractions.y);
  const x = clamp(focus.x, xRange.min, xRange.max);
  const y = clamp(focus.y, yRange.min, yRange.max);
  return { focus: { x, y }, clamped: x !== focus.x || y !== focus.y };
}

export function rectForFocus(
  canvas: CanvasSettings,
  image: ImageSize,
  zoom: number,
  focus: { x: number; y: number },
): FramingRect {
  const size = displayedSize(canvas, image, zoom);
  return {
    left: canvas.width / 2 - focus.x * size.width,
    top: canvas.height / 2 - focus.y * size.height,
    width: size.width,
    height: size.height,
  };
}

export function cameraKeyframes(move: CameraMove): CameraKeyframe[] {
  return [move.start, ...move.intermediates, move.end].sort((a, b) => a.frame - b.frame);
}

export function resolveCamera(
  move: CameraMove,
  frame: number,
  context: FramingContext,
): ResolvedCamera {
  const keyframe = interpolateKeyframes(frame, cameraKeyframes(move), move.easing);
  const zoom = clamp(keyframe.zoom, MIN_ZOOM, MAX_ZOOM);
  const { focus, clamped } = clampFocus(
    { x: keyframe.focusX, y: keyframe.focusY },
    context.canvas,
    context.image,
    zoom,
  );
  return {
    zoom,
    focusX: focus.x,
    focusY: focus.y,
    clamped,
    rect: rectForFocus(context.canvas, context.image, zoom, focus),
  };
}

export function framingAt(
  move: CameraMove,
  frame: number,
  context: FramingContext,
): ResolvedCamera {
  return resolveCamera(move, frame, context);
}

export function moveFraming(
  move: CameraMove,
  context: FramingContext,
): { start: ResolvedCamera; end: ResolvedCamera } {
  return {
    start: resolveCamera(move, move.start.frame, context),
    end: resolveCamera(move, move.end.frame, context),
  };
}

export function motionSpan(
  canvas: CanvasSettings,
  image: ImageSize,
  zoom: number,
): { x: number; y: number } {
  const fractions = visibleFractions(canvas, image, zoom);
  const xRange = focusRange(fractions.x);
  const yRange = focusRange(fractions.y);
  return { x: xRange.max - xRange.min, y: yRange.max - yRange.min };
}

function zoomForSpan(
  canvas: CanvasSettings,
  image: ImageSize,
  axis: 'x' | 'y',
  target: number,
): number {
  for (const zoom of PAN_ZOOM_CANDIDATES) {
    const span = motionSpan(canvas, image, zoom);
    if ((axis === 'x' ? span.x : span.y) >= target) return zoom;
  }
  return MAX_ZOOM;
}

function keyframe(frame: number, zoom: number, focusX: number, focusY: number): CameraKeyframe {
  return { frame, zoom, focusX, focusY };
}

function centredKeyframe(
  frame: number,
  zoom: number,
  focus: { x: number; y: number },
  context: FramingContext,
): CameraKeyframe {
  const resolved = clampFocus(focus, context.canvas, context.image, zoom);
  return keyframe(frame, zoom, resolved.focus.x, resolved.focus.y);
}

function axisExtremes(
  canvas: CanvasSettings,
  image: ImageSize,
  zoom: number,
  axis: 'x' | 'y',
): AxisRange {
  const fractions = visibleFractions(canvas, image, zoom);
  return focusRange(axis === 'x' ? fractions.x : fractions.y);
}

function lockAxis(
  canvas: CanvasSettings,
  image: ImageSize,
  zoom: number,
  axis: 'x' | 'y',
  value: number,
): number {
  const range = axisExtremes(canvas, image, zoom, axis);
  return clamp(value, range.min, range.max);
}

export interface PresetContext extends FramingContext {
  focalPoint: { x: number; y: number };
  window: { startFrame: number; endFrame: number; easing: EasingName };
}

export function presetCameraMove(
  preset: PictureCameraPreset,
  context: PresetContext,
): CameraMove {
  const { canvas, image, focalPoint, window } = context;
  const start = window.startFrame;
  const end = Math.max(start + 1, window.endFrame);
  const focus = {
    x: clamp(focalPoint.x, 0, 1),
    y: clamp(focalPoint.y, 0, 1),
  };
  const base: CameraMove = {
    start: centredKeyframe(start, 1, focus, context),
    end: centredKeyframe(end, 1, focus, context),
    intermediates: [],
    easing: 'ease-in-out',
    clampToBounds: true,
  };

  if (preset === 'custom') {
    return base;
  }

  if (preset === 'push-in' || preset === 'pull-back') {
    const wide = centredKeyframe(start, 1, focus, context);
    const tight = centredKeyframe(end, 1.25, focus, context);
    return preset === 'push-in'
      ? { ...base, start: wide, end: tight }
      : { ...base, start: tight, end: wide };
  }

  if (preset === 'pan-left-to-right' || preset === 'pan-right-to-left') {
    const zoom = zoomForSpan(canvas, image, 'x', PAN_TARGET_SPAN);
    const range = axisExtremes(canvas, image, zoom, 'x');
    const focusY = lockAxis(canvas, image, zoom, 'y', focus.y);
    const left = keyframe(start, zoom, range.min, focusY);
    const right = keyframe(end, zoom, range.max, focusY);
    return preset === 'pan-left-to-right'
      ? { ...base, start: left, end: right }
      : { ...base, start: right, end: left };
  }

  if (preset === 'tilt-up' || preset === 'tilt-down') {
    const zoom = zoomForSpan(canvas, image, 'y', PAN_TARGET_SPAN);
    const range = axisExtremes(canvas, image, zoom, 'y');
    const focusX = lockAxis(canvas, image, zoom, 'x', focus.x);
    const bottom = keyframe(start, zoom, focusX, range.max);
    const top = keyframe(end, zoom, focusX, range.min);
    return preset === 'tilt-up'
      ? { ...base, start: bottom, end: top }
      : { ...base, start: top, end: bottom };
  }

  return base;
}

export function applyCameraPreset(
  move: CameraMove,
  preset: PictureCameraPreset,
  context: PresetContext,
): CameraMove {
  if (preset === 'custom') {
    return { ...move, easing: context.window.easing, clampToBounds: true };
  }
  const next = presetCameraMove(preset, context);
  return { ...next, easing: context.window.easing };
}

export function withEasing(move: CameraMove, easing: EasingName): CameraMove {
  return { ...move, easing };
}

export const PICTURE_PRESET_OPTIONS: { value: PictureCameraPreset; label: string }[] = [
  { value: 'push-in', label: 'Push in' },
  { value: 'pull-back', label: 'Pull back' },
  { value: 'pan-left-to-right', label: 'Pan left to right' },
  { value: 'pan-right-to-left', label: 'Pan right to left' },
  { value: 'tilt-up', label: 'Tilt up' },
  { value: 'tilt-down', label: 'Tilt down' },
  { value: 'custom', label: 'Custom keyframes' },
];

export const PICTURE_PRESET_HINTS: Record<PictureCameraPreset, string> = {
  'push-in': 'Starts on the whole frame and moves in to the focal point.',
  'pull-back': 'Starts tight on the focal point and opens out to the whole frame.',
  'pan-left-to-right': 'Slides across the still left to right, holding the subject row.',
  'pan-right-to-left': 'The mirror move, right to left, holding the subject row.',
  'tilt-up': 'Rises up the still, holding the subject column.',
  'tilt-down': 'Descends the still, holding the subject column.',
  custom: 'Keyframes you set by hand. Changing any value switches the move to this preset.',
};

export function picturePresetLabel(preset: PictureCameraPreset): string {
  return PICTURE_PRESET_OPTIONS.find((option) => option.value === preset)?.label ?? 'Custom keyframes';
}

export function windowForAnimation(animation: PictureAnimation): {
  startFrame: number;
  endFrame: number;
  easing: EasingName;
} {
  return {
    startFrame: animation.startFrame,
    endFrame: animation.startFrame + animation.durationInFrames,
    easing: animation.easing,
  };
}
