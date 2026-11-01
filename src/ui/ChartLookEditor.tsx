import React, { useState } from 'react';
import { Play, Plus, Trash2 } from 'lucide-react';
import { useWorkspace } from '../core/store';
import type { ChartLook, ChartMoment, ChartMomentKind, ChartMomentSide, ChartProject } from '../core/types';
import { CHART_PALETTES, chartPaletteById, defaultChartLook, lookWithPalette, resolvedLook } from '../core/chart/look';
import {
  MOMENT_KIND_LABELS,
  momentScriptFromMoments,
  newChartMoment,
  parseMomentScript,
} from '../core/chart/moments';
import { cn } from '../core/utils';
import {
  ColorField,
  Notice,
  NumberField,
  SegmentedControl,
  SelectField,
  SliderField,
  TextAreaField,
  TextField,
  ToggleRow,
} from './primitives';

const finite = (value: number, fallback: number) => (Number.isFinite(value) ? value : fallback);

const button =
  'flex items-center justify-center gap-1.5 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 py-2 text-[12px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)] disabled:opacity-50';

const SubHeading: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="mb-2 mt-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--studio-ink-muted)] first:mt-0">
    {children}
  </div>
);

/** Palette, colouring and finish of the chart. */
export const ChartLookPanel: React.FC<{ project: ChartProject }> = ({ project }) => {
  const { updateChartContent, updateBackground } = useWorkspace();
  const look = resolvedLook(project.content);
  const palette = chartPaletteById(look.paletteId);
  const set = (patch: Partial<ChartLook>) => updateChartContent({ look: { ...look, ...patch } });
  const setColor = (index: number, color: string) => {
    const colors = [...look.colors];
    colors[index] = color;
    set({ colors, paletteId: 'custom' });
  };
  const { chartType } = project.content;
  const count =
    chartType === 'line' || (chartType === 'bar' && look.colorBy === 'series')
      ? project.content.dataset.series.length
      : project.content.dataset.categories.length;
  const shown = Math.min(Math.max(count, 1), 12);

  return (
    <div>
      <SelectField
        label="Palette"
        value={palette ? look.paletteId : 'custom'}
        options={[...CHART_PALETTES.map((entry) => ({ value: entry.id, label: entry.name })), { value: 'custom', label: 'Custom' }]}
        onChange={(id) => {
          const chosen = chartPaletteById(id);
          if (chosen) updateChartContent({ look: lookWithPalette(look, chosen) });
        }}
      />
      <p className="-mt-1 mb-2 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
        {palette ? palette.description : 'Your own colours. Pick a palette to start again from one.'}
      </p>
      {palette ? (
        <button
          type="button"
          className={cn(button, 'mb-3 w-full')}
          onClick={() => updateBackground({ color: palette.background, texture: Math.min(project.background.texture, 6), particles: 0, vignette: 0 })}
        >
          <span className="h-3.5 w-3.5 rounded-sm border border-[var(--studio-border)]" style={{ background: palette.background }} />
          Use the matching clean background
        </button>
      ) : null}

      {chartType === 'bar' ? (
        <SegmentedControl
          label="Colours follow"
          value={look.colorBy}
          options={[
            { value: 'auto', label: 'Auto' },
            { value: 'category', label: 'Each bar' },
            { value: 'series', label: 'Each series' },
          ]}
          onChange={(colorBy) => set({ colorBy })}
        />
      ) : null}
      <p className="-mt-1 mb-2 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
        {chartType === 'line'
          ? 'Each line takes the next colour.'
          : chartType === 'pie'
            ? 'Each slice takes the next colour.'
            : 'Auto gives every bar its own colour when there is one series, and each series its own colour when there are several.'}
      </p>
      <div className="mb-3 grid grid-cols-2 gap-x-3">
        {Array.from({ length: shown }, (_, index) => (
          <ColorField
            key={index}
            label={
              chartType === 'line' || (chartType === 'bar' && look.colorBy === 'series')
                ? project.content.dataset.series[index]?.name ?? `Colour ${index + 1}`
                : project.content.dataset.categories[index] ?? `Colour ${index + 1}`
            }
            value={look.colors[index % look.colors.length]}
            onChange={(color) => setColor(index % look.colors.length, color)}
          />
        ))}
      </div>
      <ColorField label="Accent (circles, arrows, title tag)" value={look.accentColor} onChange={(accentColor) => set({ accentColor })} />

      <SubHeading>Finish</SubHeading>
      <ToggleRow label="Accent tag above the title" checked={look.accentTag} onChange={(accentTag) => set({ accentTag })} />
      {chartType === 'line' ? (
        <>
          <SliderField label="Line thickness" value={look.lineWidth} min={1} max={20} step={0.5} suffix="px" onChange={(lineWidth) => set({ lineWidth })} />
          <ToggleRow label="Name each line at its end (no legend)" checked={look.endLabelNames} onChange={(endLabelNames) => set({ endLabelNames })} />
          <ToggleRow label="Vertical gridlines" checked={look.verticalGridlines} onChange={(verticalGridlines) => set({ verticalGridlines })} />
        </>
      ) : null}
      {chartType === 'bar' ? (
        <SliderField label="Rounded bar corners" value={look.barRadius} min={0} max={30} suffix="px" onChange={(barRadius) => set({ barRadius })} />
      ) : null}
      {chartType === 'pie' ? (
        <SliderField label="Gap between slices" value={look.sliceGap} min={0} max={20} step={0.5} suffix="px" onChange={(sliceGap) => set({ sliceGap })} />
      ) : null}
      <button type="button" className={cn(button, 'mt-2 w-full')} onClick={() => updateChartContent({ look: defaultChartLook() })}>
        Reset to the newsroom look
      </button>
    </div>
  );
};

const KIND_OPTIONS: { value: ChartMomentKind; label: string }[] = (Object.keys(MOMENT_KIND_LABELS) as ChartMomentKind[]).map(
  (value) => ({ value, label: MOMENT_KIND_LABELS[value] }),
);

const SIDE_OPTIONS: { value: ChartMomentSide; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'above', label: 'Above' },
  { value: 'below', label: 'Below' },
  { value: 'left', label: 'Left' },
  { value: 'right', label: 'Right' },
];

const EXAMPLE_FOR = (project: ChartProject): string => {
  const { categories, series } = project.content.dataset;
  const pick = (fraction: number) => categories[Math.min(categories.length - 1, Math.max(0, Math.round((categories.length - 1) * fraction)))] ?? '';
  const second = series[1]?.name;
  const lines = [
    `0:03 circle ${pick(0.35)} | Something happens here`,
    `0:08 arrow ${pick(0.6)}${second ? ` ${second}` : ''} | {series}: {value}`,
  ];
  if (project.content.chartType !== 'pie') lines.push(`0:13 period ${pick(0.7)} to ${pick(0.85)} | A tough stretch`);
  lines.push(`0:18 highlight ${pick(1)} | Today: {value} | zoom 1.5`);
  return lines.join('\n');
};

/**
 * Moments: point things out in time with the narration, then let go so the
 * chart is back to normal before the next fact.
 */
export const ChartMomentsPanel: React.FC<{ project: ChartProject }> = ({ project }) => {
  const { updateChartContent, setDurationKeepTiming } = useWorkspace();
  const moments = project.content.moments ?? [];
  const { categories, series } = project.content.dataset;
  const [script, setScript] = useState(() => momentScriptFromMoments(moments));
  const [problems, setProblems] = useState<string[]>([]);
  const fps = project.canvas.fps;
  const clipSeconds = project.canvas.durationInFrames / fps;
  const setMoments = (next: ChartMoment[]) => updateChartContent({ moments: [...next].sort((a, b) => a.at - b.at) });
  const update = (id: string, patch: Partial<ChartMoment>) =>
    setMoments(moments.map((moment) => (moment.id === id ? { ...moment, ...patch } : moment)));
  const late = moments.filter((moment) => moment.at >= clipSeconds);

  return (
    <div>
      <p className="mb-3 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
        Point something out while the narration talks about it, then let go before the next fact. One line each:
        the time it is said (add <span className="font-mono">-0:09</span> for when to let go), what to do —{' '}
        <span className="font-mono">circle</span>, <span className="font-mono">arrow</span>,{' '}
        <span className="font-mono">highlight</span> or <span className="font-mono">period A to B</span> — the
        category, optionally the series, then the label after a bar. Labels can use{' '}
        <span className="font-mono">{'{value}'}</span>, <span className="font-mono">{'{category}'}</span> and{' '}
        <span className="font-mono">{'{series}'}</span>; <span className="font-mono">//</span> starts a new line.
        Extras: <span className="font-mono">zoom 1.5</span>, <span className="font-mono">dim 40</span>,{' '}
        <span className="font-mono">above</span>/<span className="font-mono">below</span>/<span className="font-mono">left</span>/<span className="font-mono">right</span>.
      </p>
      <TextAreaField label="Moments" value={script} rows={6} onChange={setScript} />
      {script.trim() === '' ? (
        <button type="button" className="-mt-2 mb-3 text-[11px] text-[var(--studio-accent)] underline decoration-dotted" onClick={() => setScript(EXAMPLE_FOR(project))}>
          Fill in an example for this data
        </button>
      ) : null}
      <button
        type="button"
        className={cn(button, 'mb-3 w-full border-[var(--studio-accent)]')}
        disabled={script.trim() === ''}
        onClick={() => {
          const parsed = parseMomentScript(script, project.content.dataset);
          setProblems(parsed.problems);
          setMoments(parsed.moments);
        }}
      >
        <Play size={13} strokeWidth={2} />
        Read the lines
      </button>
      {problems.length > 0 ? (
        <Notice tone="error">
          {problems.map((problem) => (
            <div key={problem}>{problem}</div>
          ))}
        </Notice>
      ) : null}
      {late.length > 0 ? (
        <Notice tone="error">
          {late.length === 1 ? 'One moment starts' : `${late.length} moments start`} after the clip ends at {clipSeconds.toFixed(1)}s.
          <button
            type="button"
            className="mt-1 block font-semibold underline decoration-dotted"
            onClick={() => {
              const last = Math.max(...moments.map((moment) => moment.until ?? moment.at + 3));
              setDurationKeepTiming(Math.ceil((last + 1) * fps));
            }}
          >
            Make the clip long enough (the chart's own timing stays the same)
          </button>
        </Notice>
      ) : null}

      {moments.map((moment, index) => (
        <div key={moment.id} className="mb-2 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-bg)] p-2.5">
          <div className="mb-2 flex items-center gap-2">
            <input
              type="checkbox"
              aria-label="Show"
              checked={moment.enabled}
              onChange={(event) => update(moment.id, { enabled: event.target.checked })}
              className="h-3.5 w-3.5 accent-[var(--studio-accent)]"
            />
            <span className="flex-1 truncate text-[12px] font-semibold text-[var(--studio-ink)]">
              {index + 1}. {MOMENT_KIND_LABELS[moment.kind]} · {moment.category}
              {moment.kind === 'period' && moment.categoryEnd ? ` – ${moment.categoryEnd}` : ''}
            </span>
            <button
              type="button"
              aria-label="Remove moment"
              className="text-[var(--studio-ink-muted)] hover:text-[var(--studio-danger)]"
              onClick={() => setMoments(moments.filter((entry) => entry.id !== moment.id))}
            >
              <Trash2 size={13} strokeWidth={2} />
            </button>
          </div>
          <SelectField label="What it does" value={moment.kind} options={KIND_OPTIONS} onChange={(kind) => update(moment.id, { kind: kind as ChartMomentKind })} />
          <div className="grid grid-cols-2 gap-x-3">
            <SelectField
              label={moment.kind === 'period' ? 'From' : 'Category'}
              value={moment.category}
              options={[...(categories.includes(moment.category) ? [] : [{ value: moment.category, label: `${moment.category} (not in data)` }]), ...categories.map((category) => ({ value: category, label: category }))]}
              onChange={(category) => update(moment.id, { category })}
            />
            {moment.kind === 'period' ? (
              <SelectField
                label="To"
                value={moment.categoryEnd ?? moment.category}
                options={categories.map((category) => ({ value: category, label: category }))}
                onChange={(categoryEnd) => update(moment.id, { categoryEnd })}
              />
            ) : series.length > 1 ? (
              <SelectField
                label="Series"
                value={moment.series ?? ''}
                options={[{ value: '', label: project.content.chartType === 'line' ? `First (${series[0]?.name})` : 'All in this category' }, ...series.map((entry) => ({ value: entry.name, label: entry.name }))]}
                onChange={(value) => update(moment.id, { series: value || null })}
              />
            ) : null}
          </div>
          <TextField label="Label ({value}, {category}, {series}, // for a new line)" value={moment.text} onChange={(text) => update(moment.id, { text })} />
          <div className="grid grid-cols-2 gap-x-3">
            <NumberField label="Starts at (s)" value={moment.at} min={0} step={0.1} onChange={(at) => update(moment.id, { at: Math.max(0, finite(at, moment.at)) })} />
            <NumberField
              label="Lets go at (s, 0 = end)"
              value={moment.until ?? 0}
              min={0}
              step={0.1}
              onChange={(until) => update(moment.id, { until: until > 0 ? Math.max(moment.at + 0.1, finite(until, moment.at + 3)) : null })}
            />
            <NumberField label="Draw time (s)" value={moment.drawSeconds} min={0} max={20} step={0.1} onChange={(drawSeconds) => update(moment.id, { drawSeconds: Math.max(0, finite(drawSeconds, 0.7)) })} />
            <NumberField label="Let-go time (s)" value={moment.fadeSeconds} min={0} max={20} step={0.1} onChange={(fadeSeconds) => update(moment.id, { fadeSeconds: Math.max(0, finite(fadeSeconds, 0.5)) })} />
          </div>
          <SliderField label="Fade everything else" value={Math.round(moment.dimOthers * 100)} min={0} max={100} suffix="%" onChange={(value) => update(moment.id, { dimOthers: value / 100 })} />
          <SliderField label="Push in" value={Math.round(moment.zoom * 100)} min={100} max={300} step={5} suffix="%" hint="100% keeps the whole chart in view." onChange={(value) => update(moment.id, { zoom: value / 100 })} />
          <div className="grid grid-cols-2 gap-x-3">
            <SelectField label="Label side" value={moment.labelSide} options={SIDE_OPTIONS} onChange={(labelSide) => update(moment.id, { labelSide: labelSide as ChartMomentSide })} />
            <ColorField label="Colour" value={moment.color ?? resolvedLook(project.content).accentColor} onChange={(color) => update(moment.id, { color })} />
          </div>
        </div>
      ))}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className={button}
          onClick={() => {
            const last = moments[moments.length - 1];
            const at = last ? (last.until ?? last.at + 3) + 0.5 : 2;
            setMoments([...moments, newChartMoment({ category: categories[Math.floor(categories.length / 2)] ?? '', at, until: at + 3 })]);
          }}
        >
          <Plus size={13} strokeWidth={2} />
          Add a moment
        </button>
        <button type="button" className={button} onClick={() => setScript(momentScriptFromMoments(moments))}>
          Copy the list into the box
        </button>
      </div>
    </div>
  );
};
