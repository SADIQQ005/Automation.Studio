import React, { useRef, useState } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';
import { useWorkspace } from '../core/store';
import { EASING_OPTIONS } from '../engine/animation';
import { clamp } from '../core/animation';
import type { AssetRef, TimelineEntry, TimelinePoster, TimelineProject, TimelineStyle } from '../core/types';
import { BUILT_IN_ICONS, iconDataUrl, isBuiltInIcon } from '../core/motion/icons';
import { importMotionAsset } from '../core/motion/importAsset';
import { entryMoment, entryYear } from '../core/timeline/poster';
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
import { DropTarget } from './FileDrop';
import { ColorField, Notice, NumberField, PanelSection, SegmentedControl, SelectField, SliderField, TextField, ToggleRow } from './primitives';
import { DEFAULT_TIMELINE_POSTER } from '../core/timeline/timeline';

const thumbnail = (assets: AssetRef[], id: string): string | null => {
  if (isBuiltInIcon(id)) return iconDataUrl(id, { ink: '#262626', light: '#F7F7F5', mid: '#ABABA6', accent: '#77776F' });
  const asset = assets.find((entry) => entry.id === id);
  return asset?.dataUrl ?? (asset?.relativePath ? `/api/media?path=${encodeURIComponent(asset.relativePath)}` : null);
};

const EntryRow: React.FC<{
  entry: TimelineEntry;
  role: 'start' | 'stop' | null;
  assets: AssetRef[];
  poster: boolean;
  onChange: (patch: Partial<TimelineEntry>) => void;
  onRemove: () => void;
}> = ({ entry, role, assets, poster, onChange, onRemove }) => {
  const moment = entryMoment(entry);
  const src = thumbnail(assets, moment.image);
  const automatic =
    moment.source === 'random' ? 'Automatic (a random picture — nothing listed for this year)' : `Automatic (${moment.caption || 'memorable moment'})`;
  const options = [
    { value: '', label: automatic },
    ...assets.filter((asset) => asset.kind === 'image').map((asset) => ({ value: asset.id, label: `Upload: ${asset.name}` })),
    ...BUILT_IN_ICONS.map((icon) => ({ value: icon.id, label: `Drawing: ${icon.label}` })),
  ];
  return (
    <div className="mb-3 rounded-sm border border-[var(--studio-border)] p-2">
      <div className="flex items-end gap-2">
        {poster ? (
          <div className="mb-2 flex h-[34px] w-[54px] shrink-0 items-center justify-center overflow-hidden rounded-sm bg-[#ECEBE7]">
            {src ? <img src={src} alt="" className="h-full w-full object-contain grayscale" /> : null}
          </div>
        ) : null}
        <div className="flex-1">
          <TextField label="Year" value={entry.label} onChange={(label) => onChange({ label })} />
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
      {poster ? (
        <>
          <SelectField label="Picture" value={entry.image ?? ''} options={options} onChange={(value) => onChange({ image: value || null })} />
          <TextField
            label="What happened (caption)"
            value={entry.caption ?? ''}
            placeholder={moment.caption || 'Optional'}
            onChange={(caption) => onChange({ caption: caption.trim() ? caption : null })}
          />
        </>
      ) : null}
    </div>
  );
};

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
  const { setTimelineContent, setTimelineEntries, updateTimeline } = useWorkspace();
  const { content } = project;
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploadNote, setUploadNote] = useState<string | null>(null);
  const poster = content.style !== 'strip';

  const updateEntry = (id: string, patch: Partial<TimelineEntry>) => {
    setTimelineEntries(
      content.entries.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)),
    );
  };

  /** Adds pictures; one named after a year ("1956.jpg") goes straight onto that year's card. */
  const upload = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    const added: AssetRef[] = [];
    const problems: string[] = [];
    for (const file of Array.from(files)) {
      const result = await importMotionAsset(file);
      if (result.ok) added.push(result.asset);
      else problems.push(result.problem);
    }
    let placed = 0;
    updateTimeline((current) => {
      const entries = current.content.entries.map((entry) => {
        const year = entryYear(entry.label);
        const match = year !== null ? added.find((asset) => entryYear(asset.name) === year) : undefined;
        if (!match) return entry;
        placed += 1;
        return { ...entry, image: match.id };
      });
      return { ...current, assets: [...current.assets, ...added], content: { ...current.content, entries } };
    });
    setUploadNote(
      [
        added.length ? `Added ${added.length} picture${added.length === 1 ? '' : 's'}${placed ? `; ${placed} went onto the card for the year in its name` : ''}.` : '',
        ...problems,
      ]
        .filter(Boolean)
        .join(' '),
    );
  };

  const removeEntry = (id: string) => {
    setTimelineEntries(content.entries.filter((entry) => entry.id !== id));
  };

  const addEntry = () => {
    const next = content.entries.length + 1;
    // A new card follows on from the last year in the list.
    const lastYear = entryYear(content.entries[content.entries.length - 1]?.label ?? '');
    const label = lastYear !== null ? String(lastYear + 1) : `Year ${next}`;
    setTimelineEntries([...content.entries, { id: timelineEntryId(), label, image: null, caption: null }]);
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
      <SegmentedControl
        label="Style"
        value={content.style}
        options={[
          { value: 'stack', label: 'Falling cards' },
          { value: 'counter', label: 'Big counter' },
          { value: 'strip', label: 'Strip' },
        ]}
        onChange={(style) => setTimelineContent({ style: style as TimelineStyle })}
      />
      <p className="-mt-2 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
        {content.style === 'stack'
          ? 'Each year card falls onto the pile, from the start year up to the stop year. Leave the title empty for the clean poster look.'
          : content.style === 'counter'
            ? "One huge year rolls from year to year in the background; when it reaches the stop year, that year's card drops in front."
            : 'The original strip that scrolls under a pointer.'}
      </p>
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
          {poster ? `${steps + 1} cards` : TIMELINE_DIRECTION_LABEL[direction]} · {startLabel ?? 'the first year'} to{' '}
          {stopLabel ?? 'the last year'}{poster ? '' : ` · ${steps} ${steps === 1 ? 'step' : 'steps'}`}
        </p>
      )}

      {poster ? null : (
      <NumberField
        label="Spacing between years"
        value={content.yearSpacing}
        min={80}
        max={2000}
        step={10}
        onChange={(yearSpacing) => setTimelineContent({ yearSpacing })}
      />
      )}

      <div>
        <div className="mb-1 flex items-baseline justify-between text-[11px] uppercase tracking-[0.14em] text-[var(--studio-ink-muted)]">
          <span>Years</span>
          <span>{content.entries.length} entries</span>
        </div>
        {poster ? (
          <div className="mb-3">
            <p className="mb-2 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
              Each card shows something memorable from its year, drawn by the app; years with nothing listed get a random picture. Upload your own
              photos to replace them — name a file after its year (<span className="font-mono">1956.jpg</span>) and it goes straight onto that card.
            </p>
            <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" multiple className="hidden" onChange={(event) => { void upload(event.target.files); event.target.value = ''; }} />
            <DropTarget accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.png,.jpg,.jpeg,.webp,.gif,.svg" multiple onFiles={(files) => void upload(files)} label="Drop photos named after their years">
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className="flex w-full items-center justify-center gap-1.5 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 py-2 text-[12px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)]"
              >
                <Upload size={13} strokeWidth={2} />
                Upload photos
              </button>
            </DropTarget>
            {uploadNote ? <Notice tone="info">{uploadNote}</Notice> : null}
          </div>
        ) : null}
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
            assets={project.assets}
            poster={poster}
            onChange={(patch) => updateEntry(entry.id, patch)}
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
        {project.content.style === 'stack'
          ? `The cards fall between frames ${animation.startFrame} and ${scrollEnd} (${scrollFrames} frames at ${speedPercent}%), one after another at an even pace, then the pile holds. Speed makes them fall faster.`
          : project.content.style === 'counter'
            ? `The big year runs from frame ${animation.startFrame} to ${scrollEnd}. Each year holds for the dwell share of its slot, then the figures roll on to the next. The stop year's card drops in when the count lands on it.`
            : `The scroll runs frames ${animation.startFrame}–${scrollEnd}, ${scrollFrames} frames at ${speedPercent}%. Each year holds still for the dwell share of its slot, then the strip travels to the next one. The pointer stays in the middle, so the year in focus is parked under it while it waits.`}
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

/** The poster look: colours of the page, the year blocks and figures, and how the cards behave. */
export const TimelinePosterPanel: React.FC<{ project: TimelineProject }> = ({ project }) => {
  const { setTimelineContent } = useWorkspace();
  const poster = project.content.poster;
  const set = (patch: Partial<TimelinePoster>) => setTimelineContent({ poster: { ...poster, ...patch } });
  const hex = (value: string) => /^#[0-9a-f]{6}$/i.test(value);
  return (
    <div className="space-y-1">
      <div className="grid grid-cols-2 gap-x-3">
        <ColorField label="Page" value={poster.background} onChange={(background) => hex(background) && set({ background })} />
        <ColorField label="Year block" value={poster.card} onChange={(card) => hex(card) && set({ card })} />
        <ColorField label="Figures" value={poster.number} onChange={(number) => hex(number) && set({ number })} />
        <ColorField label="Photo paper" value={poster.photoPaper} onChange={(photoPaper) => hex(photoPaper) && set({ photoPaper })} />
        {project.content.style === 'counter' ? (
          <ColorField label="Big year" value={poster.counterColor} onChange={(counterColor) => hex(counterColor) && set({ counterColor })} />
        ) : null}
      </div>
      <SliderField label="Card size" value={poster.cardHeight} min={60} max={220} suffix="px" onChange={(cardHeight) => set({ cardHeight })} />
      <ToggleRow label="Pictures in black and white" checked={poster.grayscale} onChange={(grayscale) => set({ grayscale })} />
      <ToggleRow label="Show what happened under each picture" checked={poster.showCaptions} onChange={(showCaptions) => set({ showCaptions })} />
      {project.content.style === 'stack' ? (
        <ToggleRow label="Last card lands at a tilt" checked={poster.tiltLast} onChange={(tiltLast) => set({ tiltLast })} />
      ) : (
        <ToggleRow label="Count through every year in between" checked={poster.countBetween} onChange={(countBetween) => set({ countBetween })} />
      )}
      <button
        type="button"
        onClick={() => setTimelineContent({ poster: { ...DEFAULT_TIMELINE_POSTER } })}
        className="text-[11px] text-[var(--studio-accent)] underline decoration-dotted"
      >
        Back to the poster colours
      </button>
    </div>
  );
};
