import React, { useRef, useState } from 'react';
import { useWorkspace } from '../core/store';
import type { AnnotationKind, AnnotationShape, ArticleProject } from '../core/types';
import {
  ANNOTATION_DEFAULT_COLOR,
  ANNOTATION_DEFAULT_OPACITY,
  ANNOTATION_DEFAULT_STROKE,
  ANNOTATION_TOOLS,
  annotationBoundsPx,
  annotationGeometry,
  annotationId,
  compositionHitTest,
  defaultAnnotationTiming,
  type AnnotationPoint,
} from '../core/article/annotations';
import { articleFramingContext } from '../core/article/state';
import { resolveCamera } from '../core/picture/camera';
import { highlightWashGradientStops } from '../core/highlight';

const DRAFT_HIGHLIGHT_GRADIENT_ID = 'article-draft-highlight-wash';

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export const ArticleToolbar: React.FC = () => {
  const { articleTool, setArticleTool } = useWorkspace();
  const active = ANNOTATION_TOOLS.find((entry) => entry.tool === articleTool);

  return (
    <div className="flex flex-wrap items-center gap-2 px-6 pb-2">
      {ANNOTATION_TOOLS.map(({ tool, label }) => {
        const selected = tool === articleTool;
        return (
          <button
            key={tool}
            type="button"
            aria-pressed={selected}
            onClick={() => setArticleTool(tool)}
            className={`rounded-sm border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
              selected
                ? 'border-[var(--studio-accent)] bg-[var(--studio-accent)] text-white'
                : 'border-[var(--studio-border)] bg-[var(--studio-surface)] text-[var(--studio-ink)] hover:border-[var(--studio-accent)]'
            }`}
          >
            {label}
          </button>
        );
      })}
      {active ? (
        <span className="truncate text-[11px] text-[var(--studio-ink-muted)]">{active.hint}</span>
      ) : null}
    </div>
  );
};

interface Draft {
  kind: AnnotationKind;
  points: AnnotationPoint[];
}

export const ArticleDrawingLayer: React.FC<{
  project: ArticleProject;
  frame: number;
  width: number;
  height: number;
  onPause: () => void;
}> = ({ project, frame, width, height, onPause }) => {
  const { articleTool, addAnnotation, selectAnnotation, selectedAnnotationId } = useWorkspace();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const { canvas, content } = project;
  const context = articleFramingContext(project);
  const camera = resolveCamera(content.camera, frame, context);
  const scale =
    context.image.width > 0 ? camera.rect.width / context.image.width : 1;
  const canDraw = articleTool !== 'select';

  const toComposition = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  const toDocument = (point: { x: number; y: number }): AnnotationPoint => ({
    x: clamp01((point.x - camera.rect.left) / Math.max(1e-6, camera.rect.width)),
    y: clamp01((point.y - camera.rect.top) / Math.max(1e-6, camera.rect.height)),
  });

  const onPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    const compositionPoint = toComposition(event);
    if (!canDraw) {
      const hit = compositionHitTest(content.annotations, context, camera, compositionPoint);
      selectAnnotation(hit?.id ?? null);
      return;
    }
    onPause();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraft({ kind: articleTool, points: [toDocument(compositionPoint)] });
  };

  const onPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!draft) return;
    const point = toDocument(toComposition(event));
    setDraft((current) => {
      if (!current) return current;
      if (current.kind === 'ink') {
        const last = current.points[current.points.length - 1];
        if (Math.hypot(point.x - last.x, point.y - last.y) < 0.0025) return current;
        return { ...current, points: [...current.points, point] };
      }
      return { ...current, points: [current.points[0], point] };
    });
  };

  const endDraft = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!draft) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    const { points, kind } = draft;
    const first = points[0];
    const last = points[points.length - 1];
    const drag = Math.hypot(last.x - first.x, last.y - first.y);
    const valid = points.length >= 2 && (kind === 'ink' ? drag > 0.004 : drag > 0.01);
    if (valid) {
      addAnnotation({
        id: annotationId(),
        kind,
        points,
        style: {
          color: ANNOTATION_DEFAULT_COLOR[kind],
          strokeWidth: ANNOTATION_DEFAULT_STROKE[kind],
          opacity: ANNOTATION_DEFAULT_OPACITY[kind],
        },
        timing: defaultAnnotationTiming(frame, canvas),
        persistAfter: true,
        enabled: true,
      });
    }
    setDraft(null);
  };

  const selected =
    content.annotations.find((annotation) => annotation.id === selectedAnnotationId) ?? null;
  const draftShape: AnnotationShape | null =
    draft && draft.points.length >= 2
      ? {
          id: 'draft',
          kind: draft.kind,
          points: draft.points,
          style: {
            color: ANNOTATION_DEFAULT_COLOR[draft.kind],
            strokeWidth: ANNOTATION_DEFAULT_STROKE[draft.kind],
            opacity: ANNOTATION_DEFAULT_OPACITY[draft.kind],
          },
          timing: { startFrame: 0, durationInFrames: 1, easing: 'ease-out' },
          persistAfter: true,
          enabled: true,
        }
      : null;
  const draftGeometry = draftShape ? annotationGeometry(draftShape, context) : null;
  const selectionBounds = selected ? annotationBoundsPx(selected, context) : null;
  const onScreen = (pixels: number) => pixels / Math.max(scale, 1e-6);

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${canvas.width} ${canvas.height}`}
      width={width}
      height={height}
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        touchAction: 'none',
        cursor: canDraw ? 'crosshair' : 'default',
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDraft}
      onPointerCancel={endDraft}
    >
      <defs>
        <linearGradient id={DRAFT_HIGHLIGHT_GRADIENT_ID} x1="0" y1="0" x2="0" y2="1">
          {draftShape
            ? highlightWashGradientStops(draftShape.style.color, draftShape.style.opacity).map(
                (stop) => (
                  <stop key={stop.offset} offset={stop.offset} stopColor={stop.color} />
                ),
              )
            : null}
        </linearGradient>
      </defs>
      <g
        transform={`translate(${camera.rect.left} ${camera.rect.top}) scale(${scale})`}
        style={{ pointerEvents: 'none' }}
      >
        {selectionBounds ? (
          <rect
            x={selectionBounds.left}
            y={selectionBounds.top}
            width={selectionBounds.width}
            height={selectionBounds.height}
            fill="none"
            stroke="var(--studio-accent)"
            strokeWidth={onScreen(1.5)}
            strokeDasharray={`${onScreen(6)} ${onScreen(4)}`}
          />
        ) : null}
        {draftGeometry && draftShape ? (
          draftGeometry.kind === 'highlight' && draftGeometry.band ? (
            <rect
              x={draftGeometry.band.left}
              y={draftGeometry.band.top}
              width={Math.max(0, draftGeometry.band.width)}
              height={draftGeometry.band.height}
              fill={`url(#${DRAFT_HIGHLIGHT_GRADIENT_ID})`}
              style={{ mixBlendMode: 'multiply' }}
            />
          ) : draftGeometry.strokePath ? (
            <path
              d={draftGeometry.strokePath}
              fill="none"
              stroke={draftShape.style.color}
              strokeWidth={draftShape.style.strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={draftShape.style.opacity}
            />
          ) : null
        ) : null}
      </g>
    </svg>
  );
};
