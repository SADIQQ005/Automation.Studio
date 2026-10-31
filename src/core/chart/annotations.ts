import { clamp, progressAt } from '../animation';
import type { ChartAnnotation, ChartAnnotationKind, ThemeColors } from '../types';
import type { PlotLayout } from './geometry';

export const CHART_ANNOTATION_FADE_FRAMES = 8;

export const CHART_ANNOTATION_KIND_LABEL: Record<ChartAnnotationKind, string> = {
  label: 'Label',
  callout: 'Callout',
  marker: 'Marker',
};

export const CHART_ANNOTATION_KIND_HINT: Record<ChartAnnotationKind, string> = {
  label: 'A line of text placed anywhere in the plot area.',
  callout: 'A dot on the data with a leader line and a label beside it.',
  marker: 'A dot on the data with no text.',
};

export function annotationOpacityAt(frame: number, annotation: ChartAnnotation): number {
  const progress = progressAt(frame, annotation.timing);
  return progress * clamp(annotation.opacity, 0, 1);
}

export function annotationEndFrame(annotation: ChartAnnotation): number {
  return annotation.timing.startFrame + annotation.timing.durationInFrames;
}

/**
 * Annotations are placed with normalised plot coordinates so the same setting
 * survives a change of canvas size.
 */
export function annotationAnchor(
  annotation: ChartAnnotation,
  layout: PlotLayout,
): { x: number; y: number } {
  return {
    x: layout.left + clamp(annotation.x, 0, 1) * layout.plotWidth,
    y: layout.top + clamp(annotation.y, 0, 1) * layout.plotHeight,
  };
}

export interface ChartAnnotationPlacement {
  id: string;
  kind: ChartAnnotationKind;
  text: string;
  x: number;
  y: number;
  color: string;
  opacity: number;
  fontSize: number;
  fontWeight: number;
}

export function chartAnnotationPlacements(
  annotations: ChartAnnotation[],
  layout: PlotLayout,
  colors: ThemeColors,
  frame: number,
): ChartAnnotationPlacement[] {
  const placements: ChartAnnotationPlacement[] = [];
  for (const annotation of annotations) {
    if (annotation.enabled === false) continue;
    const opacity = annotationOpacityAt(frame, annotation);
    if (opacity <= 0) continue;
    const anchor = annotationAnchor(annotation, layout);
    placements.push({
      id: annotation.id,
      kind: annotation.kind,
      text: annotation.text,
      x: anchor.x,
      y: anchor.y,
      color: annotation.color ?? colors.accent,
      opacity,
      fontSize: annotation.fontSize,
      fontWeight: annotation.fontWeight,
    });
  }
  return placements;
}

let annotationCounter = 0;

export function chartAnnotationId(): string {
  annotationCounter += 1;
  return `chart-annotation-${annotationCounter}`;
}

export function newChartAnnotation(patch: Partial<ChartAnnotation> = {}): ChartAnnotation {
  return {
    id: chartAnnotationId(),
    kind: 'label',
    text: 'Annotation',
    x: 0.5,
    y: 0.5,
    color: null,
    opacity: 1,
    fontSize: 28,
    fontWeight: 600,
    timing: { startFrame: 0, durationInFrames: 18, easing: 'ease-out' },
    enabled: true,
    ...patch,
  };
}
