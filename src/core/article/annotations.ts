import { clamp, pathRevealAt } from '../animation';
import { coverScale, type FramingContext, type ImageSize, type ResolvedCamera } from '../picture/camera';
import type { AnnotationKind, AnnotationShape, CanvasSettings, KeyframeTiming } from '../types';

export type AnnotationTool = 'select' | AnnotationKind;

export const ANNOTATION_FADE_FRAMES = 8;

export const ANNOTATION_KIND_LABEL: Record<AnnotationKind, string> = {
  ink: 'Freehand underline',
  circle: 'Circle',
  rectangle: 'Rectangle',
  arrow: 'Arrow',
  highlight: 'Highlight band',
};

export const ANNOTATION_KIND_SHORT: Record<AnnotationKind, string> = {
  ink: 'Underline',
  circle: 'Circle',
  rectangle: 'Rectangle',
  arrow: 'Arrow',
  highlight: 'Highlight',
};

export const ANNOTATION_TOOLS: { tool: AnnotationTool; label: string; hint: string }[] = [
  {
    tool: 'select',
    label: 'Select',
    hint: 'Click an annotation to edit it, or drag its timing in the panel.',
  },
  {
    tool: 'ink',
    label: 'Underline',
    hint: 'Draw a freehand line under the text you want to keep on screen.',
  },
  { tool: 'circle', label: 'Circle', hint: 'Drag from the centre of the subject outwards.' },
  { tool: 'rectangle', label: 'Rectangle', hint: 'Drag from one corner of the block to the other.' },
  { tool: 'arrow', label: 'Arrow', hint: 'Drag from where the arrow starts to its tip.' },
  { tool: 'highlight', label: 'Highlight', hint: 'Drag across a line to lay a translucent band over it.' },
];

export const ANNOTATION_DEFAULT_STROKE: Record<AnnotationKind, number> = {
  ink: 6,
  circle: 5,
  rectangle: 5,
  arrow: 6,
  highlight: 4,
};

export const ANNOTATION_DEFAULT_OPACITY: Record<AnnotationKind, number> = {
  ink: 1,
  circle: 1,
  rectangle: 1,
  arrow: 1,
  highlight: 0.55,
};

export const ANNOTATION_DEFAULT_COLOR: Record<AnnotationKind, string> = {
  ink: '#A63D2F',
  circle: '#A63D2F',
  rectangle: '#D97736',
  arrow: '#D97736',
  highlight: '#F2C9A6',
};

export interface AnnotationPoint {
  x: number;
  y: number;
}

export const ANNOTATION_MIN_POINTS = 2;

export function annotationProgress(frame: number, annotation: AnnotationShape): number {
  return pathRevealAt(frame, annotation.timing);
}

export function annotationOpacity(frame: number, annotation: AnnotationShape): number {
  const { startFrame, durationInFrames } = annotation.timing;
  const end = startFrame + durationInFrames;
  if (frame < startFrame) return 0;
  if (frame <= end) return 1;
  if (annotation.persistAfter) return 1;
  return 1 - clamp((frame - end) / ANNOTATION_FADE_FRAMES, 0, 1);
}

export function annotationEndFrame(annotation: AnnotationShape): number {
  return annotation.timing.startFrame + annotation.timing.durationInFrames;
}

export function strokeWidthInImagePx(
  annotation: AnnotationShape,
  context: FramingContext,
): number {
  const scale = coverScale(context.canvas, context.image);
  if (scale <= 0) return annotation.style.strokeWidth;
  return annotation.style.strokeWidth / scale;
}

export function toImagePoint(point: AnnotationPoint, image: ImageSize): AnnotationPoint {
  return { x: point.x * image.width, y: point.y * image.height };
}

export function fromImagePoint(point: AnnotationPoint, image: ImageSize): AnnotationPoint {
  return {
    x: image.width > 0 ? point.x / image.width : 0,
    y: image.height > 0 ? point.y / image.height : 0,
  };
}

export function compositionToDocument(
  point: AnnotationPoint,
  camera: ResolvedCamera,
  image: ImageSize,
): AnnotationPoint {
  const scale = camera.rect.width / image.width;
  if (scale <= 0) return { x: 0, y: 0 };
  const x = (point.x - camera.rect.left) / scale / image.width;
  const y = (point.y - camera.rect.top) / scale / image.height;
  return { x: clamp(x, -0.5, 1.5), y: clamp(y, -0.5, 1.5) };
}

export function documentToComposition(
  point: AnnotationPoint,
  camera: ResolvedCamera,
  image: ImageSize,
): AnnotationPoint {
  const scale = camera.rect.width / image.width;
  return {
    x: camera.rect.left + point.x * image.width * scale,
    y: camera.rect.top + point.y * image.height * scale,
  };
}

export interface CircleGeometry {
  cx: number;
  cy: number;
  r: number;
}

export function circleGeometry(
  center: AnnotationPoint,
  edge: AnnotationPoint,
  image: ImageSize,
): CircleGeometry {
  const a = toImagePoint(center, image);
  const b = toImagePoint(edge, image);
  const radius = Math.hypot(b.x - a.x, b.y - a.y);
  return { cx: a.x, cy: a.y, r: radius };
}

export interface RectangleGeometry {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function rectangleGeometry(
  cornerA: AnnotationPoint,
  cornerB: AnnotationPoint,
  image: ImageSize,
): RectangleGeometry {
  const a = toImagePoint(cornerA, image);
  const b = toImagePoint(cornerB, image);
  const left = Math.min(a.x, b.x);
  const top = Math.min(a.y, b.y);
  return { left, top, width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
}

export interface ArrowGeometry {
  from: AnnotationPoint;
  to: AnnotationPoint;
  headLength: number;
  headHalfWidth: number;
}

export function arrowGeometry(
  annotation: AnnotationShape,
  context: FramingContext,
): ArrowGeometry {
  const from = toImagePoint(annotation.points[0], context.image);
  const to = toImagePoint(annotation.points[1], context.image);
  const stroke = strokeWidthInImagePx(annotation, context);
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const headLength = Math.min(Math.max(stroke * 4, 10), Math.max(distance * 0.5, 1));
  return {
    from,
    to,
    headLength,
    headHalfWidth: headLength * 0.45,
  };
}

function smoothedPath(points: AnnotationPoint[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  if (points.length === 2) {
    return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)} L ${points[1].x.toFixed(
      2,
    )} ${points[1].y.toFixed(2)}`;
  }
  const head = points[0];
  let path = `M ${head.x.toFixed(2)} ${head.y.toFixed(2)}`;
  for (let index = 1; index < points.length - 1; index += 1) {
    const current = points[index];
    const next = points[index + 1];
    const midX = (current.x + next.x) / 2;
    const midY = (current.y + next.y) / 2;
    path += ` Q ${current.x.toFixed(2)} ${current.y.toFixed(2)} ${midX.toFixed(2)} ${midY.toFixed(
      2,
    )}`;
  }
  const last = points[points.length - 1];
  path += ` L ${last.x.toFixed(2)} ${last.y.toFixed(2)}`;
  return path;
}

function circlePath(geometry: CircleGeometry, startAngle: number): string {
  const { cx, cy, r } = geometry;
  const n = (value: number) => value.toFixed(2);
  if (r <= 0) return `M ${n(cx)} ${n(cy)}`;
  const point = (turn: number) => {
    const angle = startAngle + (turn * Math.PI) / 2;
    return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
  };
  const start = point(0);
  const second = point(1);
  const third = point(2);
  const fourth = point(3);
  return [
    `M ${n(start.x)} ${n(start.y)}`,
    `A ${n(r)} ${n(r)} 0 0 1 ${n(second.x)} ${n(second.y)}`,
    `A ${n(r)} ${n(r)} 0 0 1 ${n(third.x)} ${n(third.y)}`,
    `A ${n(r)} ${n(r)} 0 0 1 ${n(fourth.x)} ${n(fourth.y)}`,
    `A ${n(r)} ${n(r)} 0 0 1 ${n(start.x)} ${n(start.y)}`,
  ].join(' ');
}

function orderedCorners(
  geometry: RectangleGeometry,
  start: AnnotationPoint,
  image: ImageSize,
): AnnotationPoint[] {
  const { left, top, width, height } = geometry;
  const corners: AnnotationPoint[] = [
    { x: left, y: top },
    { x: left + width, y: top },
    { x: left + width, y: top + height },
    { x: left, y: top + height },
  ];
  const origin = toImagePoint(start, image);
  let bestIndex = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  corners.forEach((corner, index) => {
    const distance = Math.hypot(corner.x - origin.x, corner.y - origin.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = index;
    }
  });
  return [...corners.slice(bestIndex), ...corners.slice(0, bestIndex), corners[bestIndex]];
}

function rectanglePath(geometry: RectangleGeometry, start: AnnotationPoint, image: ImageSize): string {
  const corners = orderedCorners(geometry, start, image);
  return corners
    .map((corner, index) => `${index === 0 ? 'M' : 'L'} ${corner.x.toFixed(2)} ${corner.y.toFixed(2)}`)
    .join(' ');
}

export function arrowShaftPath(geometry: ArrowGeometry): string {
  return `M ${geometry.from.x.toFixed(2)} ${geometry.from.y.toFixed(2)} L ${geometry.to.x.toFixed(
    2,
  )} ${geometry.to.y.toFixed(2)}`;
}

export function arrowHeadPath(geometry: ArrowGeometry): string {
  const { from, to, headLength, headHalfWidth } = geometry;
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const back = { x: Math.cos(angle) * headLength, y: Math.sin(angle) * headLength };
  const side = { x: -Math.sin(angle) * headHalfWidth, y: Math.cos(angle) * headHalfWidth };
  const base = { x: to.x - back.x, y: to.y - back.y };
  const left = { x: base.x + side.x, y: base.y + side.y };
  const right = { x: base.x - side.x, y: base.y - side.y };
  const n = (value: number) => value.toFixed(2);
  return `M ${n(left.x)} ${n(left.y)} L ${n(to.x)} ${n(to.y)} L ${n(right.x)} ${n(right.y)}`;
}

export interface AnnotationGeometry {
  kind: AnnotationKind;
  strokePath: string;
  headPath: string | null;
  band: RectangleGeometry | null;
}

export function annotationGeometry(
  annotation: AnnotationShape,
  context: FramingContext,
): AnnotationGeometry {
  const image = context.image;
  const points = annotation.points;
  const empty: AnnotationGeometry = { kind: annotation.kind, strokePath: '', headPath: null, band: null };

  if (points.length < 2) return empty;

  if (annotation.kind === 'ink') {
    return {
      kind: annotation.kind,
      strokePath: smoothedPath(points.map((point) => toImagePoint(point, image))),
      headPath: null,
      band: null,
    };
  }

  if (annotation.kind === 'circle') {
    const geometry = circleGeometry(points[0], points[1], image);
    const edge = toImagePoint(points[1], image);
    const startAngle = Math.atan2(edge.y - geometry.cy, edge.x - geometry.cx);
    return {
      kind: annotation.kind,
      strokePath: circlePath(geometry, startAngle),
      headPath: null,
      band: null,
    };
  }

  if (annotation.kind === 'rectangle') {
    const geometry = rectangleGeometry(points[0], points[1], image);
    return {
      kind: annotation.kind,
      strokePath: rectanglePath(geometry, points[0], image),
      headPath: null,
      band: null,
    };
  }

  if (annotation.kind === 'arrow') {
    const geometry = arrowGeometry(annotation, context);
    return {
      kind: annotation.kind,
      strokePath: arrowShaftPath(geometry),
      headPath: arrowHeadPath(geometry),
      band: null,
    };
  }

  const band = rectangleGeometry(points[0], points[1], image);
  return { kind: annotation.kind, strokePath: '', headPath: null, band };
}

export function annotationBoundsPx(
  annotation: AnnotationShape,
  context: FramingContext,
): RectangleGeometry {
  const image = context.image;
  const points = annotation.points.map((point) => toImagePoint(point, image));
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const stroke = strokeWidthInImagePx(annotation, context);
  const left = Math.min(...xs) - stroke;
  const top = Math.min(...ys) - stroke;
  const right = Math.max(...xs) + stroke;
  const bottom = Math.max(...ys) + stroke;
  return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

export function hitTestAnnotation(
  annotation: AnnotationShape,
  context: FramingContext,
  imagePoint: AnnotationPoint,
  tolerance: number,
): boolean {
  if (annotation.kind === 'circle' && annotation.points.length >= 2) {
    const geometry = circleGeometry(annotation.points[0], annotation.points[1], context.image);
    const distance = Math.hypot(imagePoint.x - geometry.cx, imagePoint.y - geometry.cy);
    const stroke = strokeWidthInImagePx(annotation, context);
    return Math.abs(distance - geometry.r) <= tolerance + stroke;
  }
  const bounds = annotationBoundsPx(annotation, context);
  return (
    imagePoint.x >= bounds.left - tolerance &&
    imagePoint.x <= bounds.left + bounds.width + tolerance &&
    imagePoint.y >= bounds.top - tolerance &&
    imagePoint.y <= bounds.top + bounds.height + tolerance
  );
}

export function compositionHitTest(
  annotations: AnnotationShape[],
  context: FramingContext,
  camera: ResolvedCamera,
  point: AnnotationPoint,
): AnnotationShape | null {
  const scale = camera.rect.width / context.image.width;
  if (scale <= 0) return null;
  const imagePoint = {
    x: (point.x - camera.rect.left) / scale,
    y: (point.y - camera.rect.top) / scale,
  };
  const tolerance = 10 / Math.max(scale, 0.0001);
  for (let index = annotations.length - 1; index >= 0; index -= 1) {
    const annotation = annotations[index];
    if (hitTestAnnotation(annotation, context, imagePoint, tolerance)) return annotation;
  }
  return null;
}

export function timingOverlaps(timing: KeyframeTiming, frame: number): boolean {
  return frame >= timing.startFrame && frame <= timing.startFrame + timing.durationInFrames;
}

export function defaultAnnotationTiming(
  frame: number,
  canvas: CanvasSettings,
): KeyframeTiming {
  const durationInFrames = 24;
  const startFrame = clamp(
    frame - durationInFrames,
    0,
    Math.max(0, canvas.durationInFrames - durationInFrames),
  );
  return { startFrame, durationInFrames, easing: 'ease-out' };
}

let annotationCounter = 0;

export function annotationId(): string {
  annotationCounter += 1;
  return `ann-${Date.now().toString(36)}-${annotationCounter}`;
}
