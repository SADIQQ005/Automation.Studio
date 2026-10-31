import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useWorkspace } from '../core/store';
import { EASING_OPTIONS } from '../engine/animation';
import { clamp } from '../core/animation';
import type { TimelineEntry, TimelineProject } from '../core/types';
import {
  TIMELINE_DIRECTION_LABEL,
  TIMELINE_SPEED_MAX,
  TIMELINE_SPEED_MIN,
  timelineDirectionFor,
  timelineEntryId,
  timelineFocusRange,
  timelineScrollEnd,
  timelineScrollFrames,
  timelineSpeed,
} from '../core/timeline/timeline';
import { Notice, NumberField, PanelSection, SelectField, SliderField, TextField } from './primitives';

const EntryRow: React.FC<{
  entry: TimelineEntry;
  role: 'start' | 'stop' | null;
  onRename: (label: string) => void;
  onRemove: () => void;
}> = ({ entry, role, onRename, onRemove }) => (
  <div className="mb-2 flex items-end gap-2">
    <div className="flex-1">
      <TextField label="Year" value={entry.label} onChange={onRename} />
    </div>
    {role ? (
      <span className="mb-2 rounded-sm border border-[var(--studio-accent)] px-1.5 py-[3px] text-[10px] uppercase tracking-[0.1em] text-[var(--studio-accent)]">
        {role === 'start' ? 'Start' : 'Stop'}
      </span>
    ) : null}
    <button
      type="button"
      onClick={onRemove}
      aria-label={`Remove ${entry.label}`}
      className="mb-2 text-[var(--studio-ink-muted)] transition-colors hover:text-[var(--studio-danger)]"
    >
      <Trash2 size={13} strokeWidth={2} />
    </button>
  </div>
);

/**
 * Keeps a stale selection visible in the dropdown instead of showing a year
 * the project no longer holds.
 */
const yearOptions = (
  entries: TimelineEntry[],
  selected: string | null,
): { value: string; label: string }[] => {
  const options = entries.map((entry) => ({ value: entry.id, label: entry.label }));
  if (selected && !options.some((option) => option.value === selected)) {
    return [{ value: selected, label: 'Missing year' }, ...options];
  }
  return options;
};

export const TimelineMaterial: React.FC<{ project: TimelineProject }> = ({ project }) => {
  const { setTimelineContent, setTimelineEntries } = useWorkspace();
  const { content } = project;

  const updateEntry = (id: string, label: string) => {
    setTimelineEntries(
      content.entries.map((entry) => (entry.id === id ? { ...entry, label } : entry)),
    );
  };

  const removeEntry = (id: string) => {
    setTimelineEntries(content.entries.filter((entry) => entry.id !== id));
  };

  const addEntry = () => {
    const next = content.entries.length + 1;
    setTimelineEntries([...content.entries, { id: timelineEntryId(), label: `Year ${next}` }]);
  };

  const range = timelineFocusRange(content.entries, content);
  const steps = Math.abs(range.to - range.from);
  const direction = timelineDirectionFor(content.entries, content);
  const startLabel = content.entries.find((entry) => entry.id === content.startEntryId)?.label;
  const stopLabel = content.entries.find((entry) => entry.id === content.stopEntryId)?.label;
  // The dropdowns always show the year the strip really starts and stops on,
  // even when the project has not pinned one down yet.
  const startId = content.startEntryId ?? content.entries[range.from]?.id ?? '';
  const stopId = content.stopEntryId ?? content.entries[range.to]?.id ?? '';

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <TextField
          label="Title"
          value={content.title}
          onChange={(title) => setTimelineContent({ title })}
        />
        <TextField
          label="Subtitle"
          value={content.subtitle}
          onChange={(subtitle) => setTimelineContent({ subtitle })}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <SelectField
          label="Start year"
          value={startId}
          options={yearOptions(content.entries, content.startEntryId)}
          onChange={(startEntryId) => setTimelineContent({ startEntryId })}
        />
        <SelectField
          label="Stop year"
          value={stopId}
          options={yearOptions(content.entries, content.stopEntryId)}
          onChange={(stopEntryId) => setTimelineContent({ stopEntryId })}
        />
      </div>

      {steps === 0 ? (
        <Notice tone="pending">
          The start and stop years are the same, so the strip has nowhere to travel. Pick a
          different stop year.
        </Notice>
      ) : (
        <p className="-mt-2 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
          {TIMELINE_DIRECTION_LABEL[direction]} · {startLabel ?? 'the first year'} to{' '}
          {stopLabel ?? 'the last year'} · {steps} {steps === 1 ? 'step' : 'steps'}
        </p>
      )}

      <NumberField
        label="Spacing between years"
        value={content.yearSpacing}
        min={80}
        max={2000}
        step={10}
        onChange={(yearSpacing) => setTimelineContent({ yearSpacing })}
      />

      <div>
        <div className="mb-1 flex items-baseline justify-between text-[11px] uppercase tracking-[0.14em] text-[var(--studio-ink-muted)]">
          <span>Years</span>
          <span>{content.entries.length} entries</span>
        </div>
        {content.entries.map((entry) => (
          <EntryRow
            key={entry.id}
            entry={entry}
            role={
              entry.id === content.startEntryId
                ? 'start'
                : entry.id === content.stopEntryId
                  ? 'stop'
                  : null
            }
            onRename={(label) => updateEntry(entry.id, label)}
            onRemove={() => removeEntry(entry.id)}
          />
        ))}
        <button
          type="button"
          onClick={addEntry}
          className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 py-2 text-[12px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)]"
        >
          <Plus size={13} strokeWidth={2} />
          Add a year
        </button>
        {content.entries.length < 2 ? (
          <Notice tone="pending">
            A timeline needs at least two years before it can scroll.
          </Notice>
        ) : null}
      </div>
    </div>
  );
};

export const TimelineColorOverrides: React.FC<{ project: TimelineProject }> = ({ project }) => {
  const { setTimelineContent } = useWorkspace();
  const overrides = project.content.colors;

  const set = (key: keyof typeof overrides, value: string | null) => {
    setTimelineContent({ colors: { ...overrides, [key]: value } });
  };

  const rows: { key: keyof typeof overrides; label: string }[] = [
    { key: 'bar', label: 'Bar' },
    { key: 'track', label: 'Track' },
    { key: 'pointer', label: 'Pointer' },
    { key: 'focusLabel', label: 'Year in focus' },
    { key: 'mutedLabel', label: 'Faded years' },
    { key: 'title', label: 'Title' },
    { key: 'subtitle', label: 'Subtitle' },
  ];

  return (
    <div className="space-y-3">
      <Notice tone="info">
        Every colour follows the theme and the background on its own. Set one here only if you want
        that element to ignore the background and keep this exact colour.
      </Notice>
      {rows.map(({ key, label }) => (
        <div key={key}>
          <span className="mb-1 block text-[11px] font-medium text-[var(--studio-ink-muted)]">
            {label}
          </span>
          <div className="flex items-center gap-2">
            <input
              type="color"
              aria-label={`${label} colour`}
              value={overrides[key] ?? project.theme.colors.accent}
              onChange={(event) => set(key, event.target.value)}
              className="h-[30px] w-[46px] cursor-pointer rounded-sm border border-[var(--studio-border)] bg-transparent"
            />
            <button
              type="button"
              onClick={() => set(key, overrides[key] === null ? project.theme.colors.accent : null)}
              className="text-[11px] text-[var(--studio-ink-muted)] underline decoration-dotted hover:text-[var(--studio-accent)]"
            >
              {overrides[key] === null ? 'Follows the background' : 'Use the automatic colour'}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};

export const TimelineAnimationPanel: React.FC<{ project: TimelineProject }> = ({ project }) => {
  const { setTimelineAnimation } = useWorkspace();
  const { animation } = project;

  const speed = timelineSpeed(animation);
  const speedPercent = Math.round(speed * 100);
  const scrollFrames = timelineScrollFrames(animation);
  const scrollEnd = timelineScrollEnd(animation);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <NumberField
          label="Start frame"
          value={animation.startFrame}
          min={0}
          onChange={(startFrame) => setTimelineAnimation({ startFrame })}
        />
        <NumberField
          label="Duration at 1×"
          value={animation.durationInFrames}
          min={1}
          hint="The length of the scroll at the normal pace."
          onChange={(durationInFrames) => setTimelineAnimation({ durationInFrames })}
        />
      </div>
      <SliderField
        label="Scroll speed"
        value={speedPercent}
        min={TIMELINE_SPEED_MIN * 100}
        max={TIMELINE_SPEED_MAX * 100}
        step={25}
        suffix="%"
        hint="How fast the strip travels. 100% is the normal pace, 200% runs the whole scroll twice as fast."
        onChange={(value) =>
          setTimelineAnimation({ speed: clamp(value / 100, TIMELINE_SPEED_MIN, TIMELINE_SPEED_MAX) })
        }
      />
      <SelectField
        label="Travel easing"
        value={animation.easing}
        options={EASING_OPTIONS}
        onChange={(easing) =>
          setTimelineAnimation({ easing: easing as typeof animation.easing })
        }
      />
      <SliderField
        label="Dwell"
        value={Math.round(animation.dwellRatio * 100)}
        min={0}
        max={90}
        step={5}
        suffix="%"
        hint="Share of every year slot spent holding still before the strip travels on."
        onChange={(value) => setTimelineAnimation({ dwellRatio: clamp(value / 100, 0, 0.9) })}
      />
      <NumberField
        label="Hold after the scroll"
        value={animation.holdFrames}
        min={0}
        onChange={(holdFrames) => setTimelineAnimation({ holdFrames })}
      />
      <Notice tone="info">
        The scroll runs frames {animation.startFrame}–{scrollEnd}, {scrollFrames} frames at{' '}
        {speedPercent}%. Each year holds still for the dwell share of its slot, then the strip
        travels to the next one. The pointer stays in the middle, so the year in focus is parked
        under it while it waits.
      </Notice>
    </div>
  );
};

export const TimelinePanelSection: React.FC<{
  title: string;
  hint: string;
  children: React.ReactNode;
}> = ({ title, hint, children }) => (
  <PanelSection title={title} hint={hint}>
    {children}
  </PanelSection>
);
