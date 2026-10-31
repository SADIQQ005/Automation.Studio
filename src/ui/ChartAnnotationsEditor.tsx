import React from 'react';
import { Trash2 } from 'lucide-react';
import { useWorkspace } from '../core/store';
import type { ChartAnnotation, ChartAnnotationKind, ChartProject } from '../core/types';
import {
  CHART_ANNOTATION_KIND_HINT,
  CHART_ANNOTATION_KIND_LABEL,
  newChartAnnotation,
} from '../core/chart/annotations';
import { EASING_OPTIONS } from '../engine/animation';
import { ColorField, Notice, NumberField, SelectField, TextField, ToggleRow } from './primitives';

const KIND_OPTIONS: { value: ChartAnnotationKind; label: string }[] = (
  ['label', 'callout', 'marker'] as ChartAnnotationKind[]
).map((value) => ({ value, label: CHART_ANNOTATION_KIND_LABEL[value] }));

const AnnotationCard: React.FC<{
  annotation: ChartAnnotation;
  accentColor: string;
  onUpdate: (patch: Partial<ChartAnnotation>) => void;
  onRemove: () => void;
}> = ({ annotation, accentColor, onUpdate, onRemove }) => (
  <div className="mb-3 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-bg)] p-2.5">
    <div className="mb-2 flex items-center justify-between gap-2">
      <span className="text-[11px] font-semibold text-[var(--studio-ink)]">
        {CHART_ANNOTATION_KIND_LABEL[annotation.kind]}
      </span>
      <div className="flex items-center gap-3">
        <ToggleRow
          label="Show"
          checked={annotation.enabled !== false}
          onChange={(enabled) => onUpdate({ enabled })}
        />
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remove this annotation"
          className="text-[var(--studio-ink-muted)] transition-colors hover:text-[var(--studio-danger)]"
        >
          <Trash2 size={13} strokeWidth={2} />
        </button>
      </div>
    </div>

    <SelectField
      label="Kind"
      value={annotation.kind}
      options={KIND_OPTIONS}
      onChange={(kind) => onUpdate({ kind: kind as ChartAnnotationKind })}
    />
    <p className="mb-2 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
      {CHART_ANNOTATION_KIND_HINT[annotation.kind]}
    </p>

    {annotation.kind !== 'marker' ? (
      <TextField
        label="Text"
        value={annotation.text}
        onChange={(text) => onUpdate({ text })}
      />
    ) : null}

    <div className="grid grid-cols-2 gap-x-3">
      <NumberField
        label="Position X"
        value={annotation.x}
        min={0}
        max={1}
        step={0.01}
        onChange={(x) => onUpdate({ x })}
      />
      <NumberField
        label="Position Y"
        value={annotation.y}
        min={0}
        max={1}
        step={0.01}
        onChange={(y) => onUpdate({ y })}
      />
    </div>

    <div className="grid grid-cols-2 gap-x-3">
      <NumberField
        label="Font size"
        value={annotation.fontSize}
        min={8}
        max={200}
        onChange={(fontSize) => onUpdate({ fontSize })}
      />
      <NumberField
        label="Font weight"
        value={annotation.fontWeight}
        min={100}
        max={900}
        step={100}
        onChange={(fontWeight) => onUpdate({ fontWeight })}
      />
    </div>

    <div className="grid grid-cols-2 gap-x-3">
      <NumberField
        label="Opacity"
        value={annotation.opacity}
        min={0}
        max={1}
        step={0.05}
        onChange={(opacity) => onUpdate({ opacity })}
      />
      <NumberField
        label="Start frame"
        value={annotation.timing.startFrame}
        min={0}
        onChange={(startFrame) => onUpdate({ timing: { ...annotation.timing, startFrame } })}
      />
    </div>
    <div className="grid grid-cols-2 gap-x-3">
      <NumberField
        label="Duration"
        value={annotation.timing.durationInFrames}
        min={1}
        onChange={(durationInFrames) =>
          onUpdate({ timing: { ...annotation.timing, durationInFrames } })
        }
      />
      <div className="-mt-1">
        <SelectField
          label="Easing"
          value={annotation.timing.easing}
          options={EASING_OPTIONS}
          onChange={(easing) =>
            onUpdate({
              timing: { ...annotation.timing, easing: easing as typeof annotation.timing.easing },
            })
          }
        />
      </div>
    </div>

    <ColorField
      label="Colour"
      value={annotation.color ?? accentColor}
      onChange={(color) => onUpdate({ color })}
    />
    {annotation.color !== null ? (
      <button
        type="button"
        onClick={() => onUpdate({ color: null })}
        className="text-[11px] text-[var(--studio-ink-muted)] underline decoration-dotted hover:text-[var(--studio-accent)]"
      >
        Use the theme accent
      </button>
    ) : null}
  </div>
);

export const ChartAnnotationsEditor: React.FC<{ project: ChartProject }> = ({ project }) => {
  const { addChartAnnotation, updateChartAnnotation, removeChartAnnotation } = useWorkspace();
  const annotations = project.content.annotations ?? [];

  return (
    <div className="space-y-3">
      <Notice tone="info">
        Annotations sit on the plot area in normalised coordinates, so they keep their place when the
        canvas size changes.
      </Notice>

      <button
        type="button"
        onClick={() => addChartAnnotation(newChartAnnotation())}
        className="w-full rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 py-2 text-[12px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)]"
      >
        Add an annotation
      </button>

      {annotations.length === 0 ? (
        <p className="text-[11px] leading-snug text-[var(--studio-ink-muted)]">
          No annotations yet. Add a label, a callout or a plain marker to point something out in the
          finished chart.
        </p>
      ) : (
        annotations.map((annotation) => (
          <AnnotationCard
            key={annotation.id}
            annotation={annotation}
            accentColor={project.theme.colors.accent}
            onUpdate={(patch) => updateChartAnnotation(annotation.id, patch)}
            onRemove={() => removeChartAnnotation(annotation.id)}
          />
        ))
      )}
    </div>
  );
};
