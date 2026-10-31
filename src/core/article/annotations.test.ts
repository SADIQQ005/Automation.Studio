import { describe, expect, it } from 'vitest';
import type { ArticleContent, AnnotationShape, CanvasSettings } from '../types';
import { resolveCamera } from '../picture/camera';
import {
  ANNOTATION_MIN_POINTS,
  annotationBoundsPx,
  annotationGeometry,
  annotationId,
  annotationOpacity,
  annotationProgress,
  arrowHeadPath,
  circleGeometry,
  compositionHitTest,
  compositionToDocument,
  defaultAnnotationTiming,
  documentToComposition,
  hitTestAnnotation,
  rectangleGeometry,
  strokeWidthInImagePx,
  timingOverlaps,
} from './annotations';

const canvas: CanvasSettings = { width: 1920, height: 1080, fps: 30, durationInFrames: 150 };
const image = { width: 1600, height: 2200 };
const context = { canvas, image };

const camera = resolveCamera(
  {
    start: { frame: 0, zoom: 1, focusX: 0.5, focusY: 0.5 },
    end: { frame: 150, zoom: 2, focusX: 0.5, focusY: 0.5 },
    intermediates: [],
    easing: 'linear',
    clampToBounds: true,
  },
  75,
  context,
);

function annotation(overrides: Partial<AnnotationShape> = {}): AnnotationShape {
  return {
    id: 'ann-1',
    kind: 'ink',
    points: [
      { x: 0.1, y: 0.1 },
      { x: 0.4, y: 0.12 },
    ],
    style: { color: '#A63D2F', strokeWidth: 6, opacity: 1 },
    timing: { startFrame: 20, durationInFrames: 30, easing: 'ease-out' },
    persistAfter: true,
    enabled: true,
    ...overrides,
  };
}

describe('annotation timing', () => {
  it('reveals from 0 to 1 across the draw window', () => {
    const shape = annotation();
    expect(annotationProgress(0, shape)).toBe(0);
    expect(annotationProgress(20, shape)).toBe(0);
    expect(annotationProgress(50, shape)).toBe(1);
    expect(annotationProgress(120, shape)).toBe(1);
  });

  it('holds the mark on screen when it persists, otherwise fades out', () => {
    const persisting = annotation({ persistAfter: true });
    const fading = annotation({ persistAfter: false });
    expect(annotationOpacity(10, persisting)).toBe(0);
    expect(annotationOpacity(35, persisting)).toBe(1);
    expect(annotationOpacity(140, persisting)).toBe(1);

    expect(annotationOpacity(10, fading)).toBe(0);
    expect(annotationOpacity(35, fading)).toBe(1);
    expect(annotationOpacity(54, fading)).toBeCloseTo(0.5, 5);
    expect(annotationOpacity(58, fading)).toBe(0);
    expect(annotationOpacity(90, fading)).toBe(0);
  });

  it('defaults a new annotation to a 24 frame draw ending at the current frame', () => {
    expect(defaultAnnotationTiming(100, canvas)).toEqual({
      startFrame: 76,
      durationInFrames: 24,
      easing: 'ease-out',
    });
    expect(defaultAnnotationTiming(10, canvas).startFrame).toBe(0);
    expect(defaultAnnotationTiming(149, canvas)).toEqual({
      startFrame: 125,
      durationInFrames: 24,
      easing: 'ease-out',
    });
  });

  it('reports whether a frame falls inside a draw window', () => {
    const shape = annotation();
    expect(timingOverlaps(shape.timing, 19)).toBe(false);
    expect(timingOverlaps(shape.timing, 20)).toBe(true);
    expect(timingOverlaps(shape.timing, 50)).toBe(true);
    expect(timingOverlaps(shape.timing, 51)).toBe(false);
  });

  it('requires at least two points for every mark', () => {
    expect(ANNOTATION_MIN_POINTS).toBe(2);
  });
});

describe('document space conversion', () => {
  it('converts normalized points into page pixels and back', () => {
    const point = { x: 0.25, y: 0.75 };
    const page = { x: point.x * image.width, y: point.y * image.height };
    expect(page).toEqual({ x: 400, y: 1650 });

    const round = documentToComposition(
      compositionToDocument(page, camera, image),
      camera,
      image,
    );
    expect(round.x).toBeCloseTo(page.x, 3);
    expect(round.y).toBeCloseTo(page.y, 3);
  });

  it('keeps the page covering the frame at zoom 1', () => {
    const zoomOne = resolveCamera(
      {
        start: { frame: 0, zoom: 1, focusX: 0.5, focusY: 0.5 },
        end: { frame: 0, zoom: 1, focusX: 0.5, focusY: 0.5 },
        intermediates: [],
        easing: 'linear',
        clampToBounds: true,
      },
      0,
      context,
    );
    expect(zoomOne.rect.width).toBeGreaterThanOrEqual(canvas.width);
    expect(zoomOne.rect.height).toBeGreaterThanOrEqual(canvas.height);
  });
});

describe('geometry', () => {
  it('measures a circle from its centre to its edge point', () => {
    const geometry = circleGeometry({ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.25 }, image);
    expect(geometry).toEqual({ cx: 800, cy: 1100, r: 550 });
  });

  it('normalises a rectangle regardless of the drag direction', () => {
    const forward = rectangleGeometry({ x: 0.2, y: 0.3 }, { x: 0.6, y: 0.8 }, image);
    const backward = rectangleGeometry({ x: 0.6, y: 0.8 }, { x: 0.2, y: 0.3 }, image);
    expect(forward).toEqual(backward);
    expect(forward).toEqual({ left: 320, top: 660, width: 640, height: 1100 });
  });

  it('draws an arrow shaft and a head that meet at the tip', () => {
    const geometry = annotationGeometry(annotation({ kind: 'arrow' }), context);
    expect(geometry.headPath).not.toBeNull();
    const head = arrowHeadPath({
      from: { x: 0, y: 0 },
      to: { x: 100, y: 0 },
      headLength: 20,
      headHalfWidth: 9,
    });
    expect(head).toContain('L 100.00 0.00');
    expect(head.split('L').length).toBe(3);
    expect(geometry.strokePath.startsWith('M')).toBe(true);
  });

  it('builds a closed path for a rectangle and an arc chain for a circle', () => {
    const rectangle = annotationGeometry(annotation({ kind: 'rectangle' }), context);
    const corners = [...rectangle.strokePath.matchAll(/(-?\d+\.\d{2}) (-?\d+\.\d{2})/g)].map(
      (match) => match.slice(1),
    );
    expect(corners.length).toBe(5);
    expect(corners[0]).toEqual(corners[4]);

    const circle = annotationGeometry(annotation({ kind: 'circle' }), context);
    expect(circle.strokePath.split('A').length - 1).toBe(4);
  });

  it('draws a highlight as a filled band with no stroke path', () => {
    const geometry = annotationGeometry(annotation({ kind: 'highlight' }), context);
    expect(geometry.strokePath).toBe('');
    expect(geometry.headPath).toBeNull();
    expect(geometry.band).toEqual({ left: 160, top: 220, width: 480, height: 44 });
  });

  it('scales the stroke so it stays the same on-screen weight', () => {
    expect(strokeWidthInImagePx(annotation(), context)).toBeCloseTo(6 / 1.2, 5);
  });
});

describe('hit testing', () => {
  it('selects a circle on its ring, not inside it', () => {
    const shape = annotation({
      kind: 'circle',
      points: [
        { x: 0.5, y: 0.5 },
        { x: 0.5, y: 0.4 },
      ],
    });
    expect(hitTestAnnotation(shape, context, { x: 800, y: 880 }, 12)).toBe(true);
    expect(hitTestAnnotation(shape, context, { x: 800, y: 1100 }, 12)).toBe(false);
    expect(hitTestAnnotation(shape, context, { x: 5000, y: 5000 }, 12)).toBe(false);
  });

  it('hits a rectangle inside its padded bounds', () => {
    const shape = annotation({
      kind: 'rectangle',
      points: [
        { x: 0.2, y: 0.3 },
        { x: 0.6, y: 0.8 },
      ],
    });
    expect(hitTestAnnotation(shape, context, { x: 640, y: 1210 }, 10)).toBe(true);
    expect(hitTestAnnotation(shape, context, { x: 100, y: 100 }, 10)).toBe(false);
  });

  it('returns the topmost mark under the pointer', () => {
    const below = annotation({ id: 'a', points: [{ x: 0.3, y: 0.3 }, { x: 0.5, y: 0.3 }] });
    const above = annotation({ id: 'b', points: [{ x: 0.3, y: 0.3 }, { x: 0.5, y: 0.32 }] });
    const target = documentToComposition({ x: 0.4, y: 0.3 }, camera, image);
    const hit = compositionHitTest([below, above], context, camera, target);
    expect(hit?.id).toBe('b');
    expect(compositionHitTest([below], context, camera, { x: 20, y: 20 })).toBeNull();
  });

  it('grows the bounds by the stroke weight', () => {
    const bounds = annotationBoundsPx(annotation(), context);
    expect(bounds.left).toBeCloseTo(160 - 5, 5);
    expect(bounds.height).toBeGreaterThan(44);
  });
});

describe('annotation ids', () => {
  it('never repeats', () => {
    const ids = new Set(Array.from({ length: 200 }, () => annotationId()));
    expect(ids.size).toBe(200);
  });
});
