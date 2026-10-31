import { describe, expect, it } from 'vitest';
import {
  CHART_ANNOTATION_FADE_FRAMES,
  annotationAnchor,
  annotationEndFrame,
  annotationOpacityAt,
  chartAnnotationPlacements,
  newChartAnnotation,
} from './annotations';
import { plotLayout } from './geometry';
import type { CanvasSettings, ThemeColors } from '../types';

const canvas: CanvasSettings = {
  width: 1920,
  height: 1080,
  fps: 30,
  durationInFrames: 150,
};

const layout = plotLayout(canvas, 'line');

const colors: ThemeColors = {
  background: '#F7F5F0',
  surface: '#FCFBF8',
  ink: '#202020',
  inkMuted: '#6B6862',
  accent: '#D97736',
  border: '#E4DFD5',
  grid: '#DEDAD0',
  highlight: '#F2C9A6',
  series: ['#202020', '#D97736'],
};

describe('annotationAnchor', () => {
  it('maps normalised coordinates onto the plot area', () => {
    const anchor = annotationAnchor(newChartAnnotation({ x: 0, y: 0 }), layout);
    expect(anchor.x).toBeCloseTo(layout.left, 5);
    expect(anchor.y).toBeCloseTo(layout.top, 5);
  });

  it('maps the opposite corner onto the far side of the plot area', () => {
    const anchor = annotationAnchor(newChartAnnotation({ x: 1, y: 1 }), layout);
    expect(anchor.x).toBeCloseTo(layout.right, 5);
    expect(anchor.y).toBeCloseTo(layout.bottom, 5);
  });

  it('clamps a coordinate that sits outside the plot area', () => {
    const anchor = annotationAnchor(newChartAnnotation({ x: 2, y: -1 }), layout);
    expect(anchor.x).toBeCloseTo(layout.right, 5);
    expect(anchor.y).toBeCloseTo(layout.top, 5);
  });
});

describe('annotationOpacityAt', () => {
  it('is invisible before the annotation starts', () => {
    const annotation = newChartAnnotation({ timing: { startFrame: 20, durationInFrames: 18, easing: 'linear' } });
    expect(annotationOpacityAt(0, annotation)).toBe(0);
  });

  it('fades in over the opening frames', () => {
    const annotation = newChartAnnotation({ timing: { startFrame: 0, durationInFrames: 18, easing: 'linear' } });
    const opacity = annotationOpacityAt(CHART_ANNOTATION_FADE_FRAMES, annotation);
    expect(opacity).toBeGreaterThan(0);
    expect(opacity).toBeLessThan(1);
  });

  it('is fully visible once the animation has run', () => {
    const annotation = newChartAnnotation({ timing: { startFrame: 0, durationInFrames: 18, easing: 'linear' } });
    expect(annotationOpacityAt(30, annotation)).toBe(1);
  });

  it('scales the opacity the annotation asks for', () => {
    const annotation = newChartAnnotation({
      opacity: 0.5,
      timing: { startFrame: 0, durationInFrames: 18, easing: 'linear' },
    });
    expect(annotationOpacityAt(30, annotation)).toBeCloseTo(0.5, 5);
  });
});

describe('annotationEndFrame', () => {
  it('is the start frame plus the duration', () => {
    const annotation = newChartAnnotation({
      timing: { startFrame: 12, durationInFrames: 20, easing: 'linear' },
    });
    expect(annotationEndFrame(annotation)).toBe(32);
  });
});

describe('chartAnnotationPlacements', () => {
  it('skips an annotation that is switched off', () => {
    const annotation = newChartAnnotation({ enabled: false });
    const placements = chartAnnotationPlacements([annotation], layout, colors, 30);
    expect(placements).toHaveLength(0);
  });

  it('skips an annotation that has not appeared yet', () => {
    const annotation = newChartAnnotation({
      timing: { startFrame: 100, durationInFrames: 10, easing: 'linear' },
    });
    const placements = chartAnnotationPlacements([annotation], layout, colors, 0);
    expect(placements).toHaveLength(0);
  });

  it('uses the theme accent when no colour is set', () => {
    const annotation = newChartAnnotation({ color: null });
    const placements = chartAnnotationPlacements([annotation], layout, colors, 30);
    expect(placements[0].color).toBe(colors.accent);
  });

  it('keeps a colour that was chosen for the annotation', () => {
    const annotation = newChartAnnotation({ color: '#123456' });
    const placements = chartAnnotationPlacements([annotation], layout, colors, 30);
    expect(placements[0].color).toBe('#123456');
  });
});

describe('newChartAnnotation', () => {
  it('starts as a label in the middle of the plot', () => {
    const annotation = newChartAnnotation();
    expect(annotation.kind).toBe('label');
    expect(annotation.x).toBe(0.5);
    expect(annotation.y).toBe(0.5);
    expect(annotation.enabled).toBe(true);
  });

  it('takes a patch', () => {
    const annotation = newChartAnnotation({ kind: 'marker', text: 'Here' });
    expect(annotation.kind).toBe('marker');
    expect(annotation.text).toBe('Here');
  });
});
