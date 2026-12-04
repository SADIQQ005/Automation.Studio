import React, { useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Copy, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { useWorkspace } from '../core/store';
import { EASING_OPTIONS } from '../engine/animation';
import type {
  EasingName,
  KeyframeTiming,
  MapCallout,
  MapCamera,
  MapCameraKeyframe,
  MapChoropleth,
  MapColors,
  MapHighlight,
  MapLabelStyle,
  MapMarker,
  MapPlace,
  MapProject,
  MapRoute,
  MapStyle,
  MapText,
} from '../core/types';
import {
  countryById,
  mapCountries,
  searchPlaces,
  type PlaceSearchResult,
} from '../core/map/data';
import {
  MAP_ZOOM_MAX,
  MAP_ZOOM_MIN,
  defaultChoropleth,
  mapItemId,
  newCallout,
  newCameraKeyframe,
  newHighlight,
  newMarker,
  newRoute,
} from '../core/map/defaults';
import { MAP_PALETTES, accentPalette, clonePaletteColors, mapAccentsFor, mapPaletteById, recolorMapContent, shade } from '../core/map/palettes';
import {
  MAP_PROJECTION_OPTIONS,
  RECTANGULAR_PROJECTIONS,
  createMapProjection,
  homeView,
  sortedCameraKeyframes,
} from '../core/map/geometry';
import { parseChoropleth } from '../core/map/choropleth';
import { BUILT_IN_ICONS } from '../core/motion/icons';
import { FLAG_COUNTRIES } from '../core/infographic/flags';
import { mapReliefAsset } from '../core/map/validate';
import {
  DEFAULT_RELIEF_LONG_EDGE,
  RELIEF_SIZE_OPTIONS,
  importReliefFile,
} from '../core/map/importRelief';
import { DropTarget } from './FileDrop';
import { cn } from '../core/utils';
import { IssueList } from './IssueList';
import {
  ColorField,
  FieldRow,
  Notice,
  NumberField,
  SegmentedControl,
  SelectField,
  SliderField,
  TextAreaField,
  TextField,
  ToggleRow,
  inputClass,
} from './primitives';

/* ------------------------------------------------------------------ */
/* Shared pieces                                                       */
/* ------------------------------------------------------------------ */

export const finite = (value: number, fallback: number) => (Number.isFinite(value) ? value : fallback);

export const smallButton =
  'flex items-center justify-center gap-1.5 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 py-2 text-[12px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)]';

const iconButton =
  'text-[var(--studio-ink-muted)] transition-colors hover:text-[var(--studio-ink)] disabled:opacity-30';

export const SubHeading: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="mb-2 mt-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--studio-ink-muted)] first:mt-0">
    {children}
  </div>
);

export const TimingFields: React.FC<{
  timing: KeyframeTiming;
  onChange: (timing: KeyframeTiming) => void;
  startLabel?: string;
  durationLabel?: string;
  allowZero?: boolean;
}> = ({ timing, onChange, startLabel = 'Start frame', durationLabel = 'Duration', allowZero = true }) => (
  <>
    <div className="grid grid-cols-2 gap-3">
      <NumberField
        label={startLabel}
        value={timing.startFrame}
        min={0}
        onChange={(startFrame) => onChange({ ...timing, startFrame: Math.max(0, Math.round(finite(startFrame, 0))) })}
      />
      <NumberField
        label={durationLabel}
        value={timing.durationInFrames}
        min={allowZero ? 0 : 1}
        onChange={(durationInFrames) =>
          onChange({
            ...timing,
            durationInFrames: Math.max(allowZero ? 0 : 1, Math.round(finite(durationInFrames, 0))),
          })
        }
      />
    </div>
    <SelectField
      label="Easing"
      value={timing.easing}
      options={EASING_OPTIONS}
      onChange={(easing) => onChange({ ...timing, easing: easing as EasingName })}
    />
  </>
);

export const ExitFields: React.FC<{
  exitFrame: number | null;
  exitDuration: number;
  suggestedFrame: number;
  onChange: (patch: { exitFrame?: number | null; exitDuration?: number }) => void;
}> = ({ exitFrame, exitDuration, suggestedFrame, onChange }) => (
  <>
    <ToggleRow
      label="Fade out before the end"
      checked={exitFrame !== null}
      onChange={(checked) => onChange({ exitFrame: checked ? suggestedFrame : null })}
    />
    {exitFrame !== null ? (
      <div className="grid grid-cols-2 gap-3">
        <NumberField
          label="Fade out at frame"
          value={exitFrame}
          min={0}
          onChange={(value) => onChange({ exitFrame: Math.max(0, Math.round(finite(value, 0))) })}
        />
        <NumberField
          label="Fade-out length"
          value={exitDuration}
          min={0}
          onChange={(value) => onChange({ exitDuration: Math.max(0, Math.round(finite(value, 0))) })}
        />
      </div>
    ) : null}
  </>
);

const OptionalColorField: React.FC<{
  label: string;
  value: string | null;
  automatic: string;
  onChange: (value: string | null) => void;
}> = ({ label, value, automatic, onChange }) => (
  <div className="mb-3">
    <span className="mb-1.5 block text-[11px] font-medium text-[var(--studio-ink-muted)]">{label}</span>
    <div className="flex items-center gap-2">
      <input
        type="color"
        aria-label={label}
        value={value ?? automatic}
        onChange={(event) => onChange(event.target.value)}
        className="h-8 w-10 shrink-0 cursor-pointer rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] p-0.5"
      />
      <button
        type="button"
        onClick={() => onChange(value === null ? automatic : null)}
        className="text-[11px] text-[var(--studio-ink-muted)] underline decoration-dotted hover:text-[var(--studio-accent)]"
      >
        {value === null ? 'Automatic (map label colour)' : 'Use the automatic colour'}
      </button>
    </div>
  </div>
);

const LABEL_POSITIONS = [
  { value: 'right', label: 'Right' },
  { value: 'left', label: 'Left' },
  { value: 'top', label: 'Above' },
  { value: 'bottom', label: 'Below' },
  { value: 'center', label: 'Centred' },
];

const LabelStyleFields: React.FC<{
  style: MapLabelStyle;
  automaticColor: string;
  onChange: (style: MapLabelStyle) => void;
}> = ({ style, automaticColor, onChange }) => {
  const set = (patch: Partial<MapLabelStyle>) => onChange({ ...style, ...patch });
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Text size" value={style.size} min={4} max={400} onChange={(size) => set({ size: finite(size, 24) })} />
        <NumberField label="Weight" value={style.weight} min={100} max={900} step={100} onChange={(weight) => set({ weight: finite(weight, 600) })} />
      </div>
      <SelectField label="Position" value={style.position} options={LABEL_POSITIONS} onChange={(position) => set({ position: position as MapLabelStyle['position'] })} />
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Nudge across (px)" value={style.offsetX} onChange={(offsetX) => set({ offsetX: finite(offsetX, 0) })} />
        <NumberField label="Nudge down (px)" value={style.offsetY} onChange={(offsetY) => set({ offsetY: finite(offsetY, 0) })} />
      </div>
      <OptionalColorField label="Text colour" value={style.color} automatic={automaticColor} onChange={(color) => set({ color })} />
      <ToggleRow
        label="Colour label background"
        checked={style.backgroundColor !== null}
        onChange={(checked) => set({ backgroundColor: checked ? '#00D45A' : null, halo: checked ? false : style.halo })}
      />
      {style.backgroundColor !== null ? (
        <>
          <ColorField label="Label background" value={style.backgroundColor} onChange={(backgroundColor) => set({ backgroundColor })} />
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Tag padding across" value={style.paddingX} min={0} max={100} onChange={(paddingX) => set({ paddingX: finite(paddingX, 8) })} />
            <NumberField label="Tag padding down" value={style.paddingY} min={0} max={100} onChange={(paddingY) => set({ paddingY: finite(paddingY, 4) })} />
          </div>
        </>
      ) : null}
      <ToggleRow label="Capitals" checked={style.uppercase} onChange={(uppercase) => set({ uppercase })} />
      <ToggleRow label="Halo behind text" checked={style.halo} onChange={(halo) => set({ halo })} />
    </>
  );
};

const COMPASS = ['east', 'north-east', 'north', 'north-west', 'west', 'south-west', 'south', 'south-east'];

function compassName(angle: number): string {
  const normalized = ((angle % 360) + 360) % 360;
  return COMPASS[Math.round(normalized / 45) % 8];
}

/** A collapsible card for one highlight, marker or route, with show/duplicate/reorder/remove. */
export const ItemCard: React.FC<{
  title: string;
  subtitle?: string;
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
  onRemove: () => void;
  onDuplicate: () => void;
  onMove: (direction: -1 | 1) => void;
  isFirst: boolean;
  isLast: boolean;
  defaultOpen?: boolean;
  children: React.ReactNode;
}> = ({ title, subtitle, enabled, onToggle, onRemove, onDuplicate, onMove, isFirst, isLast, defaultOpen, children }) => {
  const [open, setOpen] = useState(Boolean(defaultOpen));
  return (
    <div className="mb-3 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-bg)]">
      <div className="flex items-center gap-2 px-2.5 py-2">
        <button type="button" onClick={() => setOpen(!open)} className="flex min-w-0 flex-1 items-center gap-1.5 text-left" aria-expanded={open}>
          {open ? <ChevronUp size={13} strokeWidth={2} /> : <ChevronDown size={13} strokeWidth={2} />}
          <span className={cn('truncate text-[12px] font-semibold', enabled ? 'text-[var(--studio-ink)]' : 'text-[var(--studio-ink-muted)] line-through')}>
            {title}
          </span>
          {subtitle ? <span className="truncate text-[11px] text-[var(--studio-ink-muted)]">{subtitle}</span> : null}
        </button>
        <input type="checkbox" aria-label="Show" checked={enabled} onChange={(event) => onToggle(event.target.checked)} className="h-3.5 w-3.5 accent-[var(--studio-accent)]" />
        <button type="button" className={iconButton} aria-label="Move up" disabled={isFirst} onClick={() => onMove(-1)}>
          <ChevronUp size={13} strokeWidth={2} />
        </button>
        <button type="button" className={iconButton} aria-label="Move down" disabled={isLast} onClick={() => onMove(1)}>
          <ChevronDown size={13} strokeWidth={2} />
        </button>
        <button type="button" className={iconButton} aria-label="Duplicate" onClick={onDuplicate}>
          <Copy size={13} strokeWidth={2} />
        </button>
        <button type="button" className="text-[var(--studio-ink-muted)] transition-colors hover:text-[var(--studio-danger)]" aria-label="Remove" onClick={onRemove}>
          <Trash2 size={13} strokeWidth={2} />
        </button>
      </div>
      {open ? <div className="border-t border-[var(--studio-border)] px-2.5 pb-1 pt-3">{children}</div> : null}
    </div>
  );
};

export function moveItem<T>(list: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** Search box over the bundled countries and cities. */
const PlaceSearch: React.FC<{
  placeholder: string;
  countriesOnly?: boolean;
  onPick: (result: PlaceSearchResult) => void;
}> = ({ placeholder, countriesOnly, onPick }) => {
  const [query, setQuery] = useState('');
  const results = useMemo(
    () => searchPlaces(query, 24).filter((result) => !countriesOnly || result.kind === 'country').slice(0, 8),
    [query, countriesOnly],
  );
  return (
    <div className="relative mb-3">
      <div className="relative">
        <Search size={13} strokeWidth={2} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--studio-ink-muted)]" />
        <input
          className={cn(inputClass, 'pl-8')}
          value={query}
          placeholder={placeholder}
          spellCheck={false}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && results[0]) {
              onPick(results[0]);
              setQuery('');
            }
            if (event.key === 'Escape') setQuery('');
          }}
        />
      </div>
      {query.trim().length > 0 ? (
        <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] shadow-sm">
          {results.length === 0 ? (
            <div className="px-2.5 py-2 text-[12px] text-[var(--studio-ink-muted)]">No country or city matches “{query}”.</div>
          ) : (
            results.map((result) => (
              <button
                key={`${result.kind}-${result.countryId}-${result.label}-${result.lon}`}
                type="button"
                className="flex w-full items-baseline justify-between gap-3 px-2.5 py-1.5 text-left text-[12px] hover:bg-[var(--studio-bg)]"
                onClick={() => {
                  onPick(result);
                  setQuery('');
                }}
              >
                <span className="text-[var(--studio-ink)]">{result.label}</span>
                <span className="truncate text-[11px] text-[var(--studio-ink-muted)]">{result.detail}</span>
              </button>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
};

export const PlaceFields: React.FC<{
  heading: string;
  place: MapPlace;
  onChange: (place: MapPlace) => void;
}> = ({ heading, place, onChange }) => (
  <div className="mb-2">
    <SubHeading>{heading}</SubHeading>
    <PlaceSearch
      placeholder="Search a city or country…"
      onPick={(result) => onChange({ label: result.label, lon: result.lon, lat: result.lat })}
    />
    <TextField label="Label" value={place.label} onChange={(label) => onChange({ ...place, label })} />
    <div className="grid grid-cols-2 gap-3">
      <NumberField label="Longitude" value={place.lon} min={-180} max={180} step={0.01} onChange={(lon) => onChange({ ...place, lon: finite(lon, 0) })} />
      <NumberField label="Latitude" value={place.lat} min={-90} max={90} step={0.01} onChange={(lat) => onChange({ ...place, lat: finite(lat, 0) })} />
    </div>
  </div>
);

/* ------------------------------------------------------------------ */
/* Left panel: material                                                */
/* ------------------------------------------------------------------ */

export const MapMaterial: React.FC<{ project: MapProject }> = ({ project }) => {
  const { updateMapContent, updateMapStyle, importMapReliefAsset, clearMapReliefAsset, mapIssues } = useWorkspace();
  const { style, text } = project.content;
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importNote, setImportNote] = useState<string | null>(null);
  const [reliefSize, setReliefSize] = useState(String(DEFAULT_RELIEF_LONG_EDGE));
  const relief = mapReliefAsset(project.content, project.assets);
  const setText = (patch: Partial<MapText>) => updateMapContent({ text: { ...text, ...patch } });

  const handleRelief = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setImportError(null);
    setImportNote(null);
    try {
      const result = await importReliefFile(file, Number(reliefSize));
      if (!result.ok) {
        setImportError(result.problem);
        return;
      }
      importMapReliefAsset(result.asset);
      setImportNote(
        `${result.asset.name} embedded at ${result.asset.width}×${result.asset.height}${
          result.downscaled ? ` (from ${result.sourceWidth}×${result.sourceHeight})` : ''
        }.`,
      );
    } catch (error) {
      setImportError(error instanceof Error ? error.message : `${file.name} could not be read.`);
    } finally {
      setBusy(false);
    }
  };

  const blocking = (mapIssues ?? []).filter((issue) => issue.severity === 'error');
  const warnings = (mapIssues ?? []).filter((issue) => issue.severity === 'warning');

  return (
    <div className="space-y-1">
      <SegmentedControl
        label="Map style"
        value={style.mode}
        options={[
          { value: 'vector', label: 'Clean vector' },
          { value: 'relief', label: 'Relief image' },
        ]}
        onChange={(mode) => updateMapStyle({ mode })}
      />
      {style.mode === 'relief' ? (
        <div className="mb-3 space-y-2">
          <input
            ref={fileInput}
            type="file"
            accept="image/png,image/jpeg,.png,.jpg,.jpeg"
            className="hidden"
            onChange={(event) => {
              void handleRelief(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          {relief ? (
            <div className="rounded-sm border border-[var(--studio-border)] bg-[var(--studio-bg)] px-2.5 py-2 text-[12px]">
              <div className="truncate font-medium text-[var(--studio-ink)]">{relief.name}</div>
              <div className="text-[11px] text-[var(--studio-ink-muted)]">
                {relief.width}×{relief.height} · {((relief.bytes ?? 0) / 1024 / 1024).toFixed(1)} MB embedded
              </div>
            </div>
          ) : (
            <Notice tone="pending">
              Import a world relief image: a 2:1 equirectangular PNG or JPEG, such as Natural Earth
              NE1 / NE2 shaded relief or NASA Blue Marble. It is reprojected to match the map, so the
              borders and routes sit exactly on it.
            </Notice>
          )}
          <SelectField label="Embed size" value={reliefSize} options={RELIEF_SIZE_OPTIONS} onChange={setReliefSize} />
          <div className="flex gap-2">
            <DropTarget accept="image/png,image/jpeg,.png,.jpg,.jpeg" disabled={busy} hint={false} onFiles={(files) => void handleRelief(files[0])} label="Drop the relief image" className="flex-1">
              <button type="button" className={cn(smallButton, 'w-full')} disabled={busy} onClick={() => fileInput.current?.click()}>
                <Upload size={13} strokeWidth={2} />
                {busy ? 'Importing…' : relief ? 'Replace relief image' : 'Import relief image'}
              </button>
            </DropTarget>
            {relief ? (
              <button type="button" className={smallButton} onClick={clearMapReliefAsset}>
                Remove
              </button>
            ) : null}
          </div>
          {importError ? <Notice tone="error">{importError}</Notice> : null}
          {importNote ? <Notice>{importNote}</Notice> : null}
        </div>
      ) : null}

      <SubHeading>Title</SubHeading>
      <TextField label="Title" value={text.title} onChange={(title) => setText({ title })} />
      <TextField label="Subtitle" value={text.subtitle} onChange={(subtitle) => setText({ subtitle })} />
      <TextField label="Source line" value={text.source} onChange={(source) => setText({ source })} />
      <div className="grid grid-cols-3 gap-2">
        <ToggleRow label="Title" checked={text.showTitle} onChange={(showTitle) => setText({ showTitle })} />
        <ToggleRow label="Subtitle" checked={text.showSubtitle} onChange={(showSubtitle) => setText({ showSubtitle })} />
        <ToggleRow label="Source" checked={text.showSource} onChange={(showSource) => setText({ showSource })} />
      </div>

      {blocking.length > 0 || warnings.length > 0 ? (
        <div className="pt-3">
          <IssueList issues={[...blocking, ...warnings]} limit={5} />
        </div>
      ) : null}
    </div>
  );
};

/* ---------------------------- Highlights --------------------------- */

const REGION_OPTIONS = (() => {
  const continents = new Set<string>();
  const subregions = new Set<string>();
  for (const country of mapCountries()) {
    if (country.continent && !country.continent.startsWith('Seven')) continents.add(country.continent);
    if (country.subregion) subregions.add(country.subregion);
  }
  return [
    { value: '', label: 'Add a whole region…' },
    ...Array.from(continents).sort().map((name) => ({ value: `continent:${name}`, label: `Continent · ${name}` })),
    ...Array.from(subregions).sort().map((name) => ({ value: `sub:${name}`, label: `Region · ${name}` })),
  ];
})();

const CountryPicker: React.FC<{ ids: string[]; onChange: (ids: string[]) => void }> = ({ ids, onChange }) => {
  const add = (more: string[]) => onChange(Array.from(new Set([...ids, ...more])));
  return (
    <div className="mb-2">
      <PlaceSearch placeholder="Add a country…" countriesOnly onPick={(result) => add([result.countryId])} />
      <SelectField
        label="Region"
        value=""
        options={REGION_OPTIONS}
        onChange={(value) => {
          if (!value) return;
          const [kind, name] = [value.slice(0, value.indexOf(':')), value.slice(value.indexOf(':') + 1)];
          add(
            mapCountries()
              .filter((country) => (kind === 'continent' ? country.continent === name : country.subregion === name))
              .map((country) => country.id),
          );
        }}
      />
      <div className="flex flex-wrap gap-1.5">
        {ids.map((id, index) => (
          <span key={id} className="flex items-center gap-1 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] py-0.5 pl-2 pr-1 text-[11px] text-[var(--studio-ink)]">
            <span className="font-mono text-[10px] text-[var(--studio-ink-muted)]">{index + 1}</span>
            {countryById(id)?.name ?? `${id} (unknown)`}
            <button type="button" aria-label={`Remove ${id}`} onClick={() => onChange(ids.filter((entry) => entry !== id))} className="text-[var(--studio-ink-muted)] hover:text-[var(--studio-danger)]">
              <X size={11} strokeWidth={2} />
            </button>
          </span>
        ))}
        {ids.length === 0 ? <span className="text-[11px] text-[var(--studio-ink-muted)]">No countries yet.</span> : null}
      </div>
      {ids.length > 1 ? (
        <p className="mt-1.5 text-[11px] text-[var(--studio-ink-muted)]">Countries fill in this order when a stagger is set.</p>
      ) : null}
    </div>
  );
};

export const MapHighlightsEditor: React.FC<{ project: MapProject }> = ({ project }) => {
  const { updateMapContent } = useWorkspace();
  const { highlights, style } = project.content;
  const set = (list: MapHighlight[]) => updateMapContent({ highlights: list });
  const update = (id: string, patch: Partial<MapHighlight>) =>
    set(highlights.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  const lastFrame = project.canvas.durationInFrames;

  return (
    <div>
      {highlights.length === 0 ? (
        <Notice>Highlights fill countries with a colour, one after another, with optional labels.</Notice>
      ) : null}
      {highlights.map((item, index) => (
        <ItemCard
          key={item.id}
          title={item.name || `Highlight ${index + 1}`}
          subtitle={`${item.countryIds.length} ${item.countryIds.length === 1 ? 'country' : 'countries'}`}
          enabled={item.enabled}
          onToggle={(enabled) => update(item.id, { enabled })}
          onRemove={() => set(highlights.filter((entry) => entry.id !== item.id))}
          onDuplicate={() => set([...highlights.slice(0, index + 1), { ...item, id: mapItemId('hl'), name: `${item.name} copy` }, ...highlights.slice(index + 1)])}
          onMove={(direction) => set(moveItem(highlights, index, direction))}
          isFirst={index === 0}
          isLast={index === highlights.length - 1}
          defaultOpen={highlights.length === 1}
        >
          <TextField label="Name (editor only)" value={item.name} onChange={(name) => update(item.id, { name })} />
          <CountryPicker ids={item.countryIds} onChange={(countryIds) => update(item.id, { countryIds })} />

          <SubHeading>Look</SubHeading>
          <SegmentedControl
            label="Style"
            value={item.fill && item.outline ? 'both' : item.fill ? 'fill' : 'outline'}
            options={[
              { value: 'fill', label: 'Fill' },
              { value: 'outline', label: 'Outline' },
              { value: 'both', label: 'Fill + outline' },
            ]}
            onChange={(value) => update(item.id, { fill: value !== 'outline', outline: value !== 'fill' })}
          />
          {item.fill ? (
            <>
              <ColorField label="Fill colour" value={item.color} onChange={(color) => update(item.id, { color })} />
              <SliderField label="Fill opacity" value={Math.round(item.opacity * 100)} min={0} max={100} suffix="%" onChange={(value) => update(item.id, { opacity: value / 100 })} />
            </>
          ) : null}
          {item.outline ? (
            <div className="grid grid-cols-2 gap-3">
              <ColorField label="Outline colour" value={item.outlineColor} onChange={(outlineColor) => update(item.id, { outlineColor })} />
              <NumberField label="Outline width" value={item.outlineWidth} min={0} max={30} step={0.5} onChange={(outlineWidth) => update(item.id, { outlineWidth: finite(outlineWidth, 1) })} />
            </div>
          ) : null}
          {item.outline ? (
            <ToggleRow label="Pulse the outline once shown" checked={item.pulse} onChange={(pulse) => update(item.id, { pulse })} />
          ) : null}
          <SliderField
            label="Fade other countries"
            value={Math.round(item.dimOthers * 100)}
            min={0}
            max={100}
            suffix="%"
            hint="Pushes every other country back while this highlight is on screen."
            onChange={(value) => update(item.id, { dimOthers: value / 100 })}
          />

          <SubHeading>Reveal</SubHeading>
          <SegmentedControl
            label="How it appears"
            value={item.reveal}
            options={[
              { value: 'fade', label: 'Fade in' },
              { value: 'spread', label: 'Spread (invasion)' },
            ]}
            onChange={(reveal) => update(item.id, { reveal })}
          />
          {item.reveal === 'spread' ? (
            <>
              {!item.fill ? (
                <Notice tone="pending">A spread advances the fill colour, so turn the fill on to see it.</Notice>
              ) : null}
              <SegmentedControl
                label="Spread from"
                value={item.spreadShape}
                options={[
                  { value: 'radial', label: 'A point' },
                  { value: 'sweep', label: 'A front line' },
                ]}
                onChange={(spreadShape) => update(item.id, { spreadShape })}
              />
              {item.spreadShape === 'radial' ? (
                <div className="mb-3">
                  <span className="mb-1.5 block text-[11px] font-medium text-[var(--studio-ink-muted)]">Starting point</span>
                  <PlaceSearch
                    placeholder="Search a city or country…"
                    onPick={(result) => update(item.id, { spreadOrigin: { label: result.label, lon: result.lon, lat: result.lat } })}
                  />
                  {item.spreadOrigin ? (
                    <>
                      <div className="grid grid-cols-2 gap-3">
                        <NumberField label="Longitude" value={item.spreadOrigin.lon} min={-180} max={180} step={0.1} onChange={(lon) => update(item.id, { spreadOrigin: { ...item.spreadOrigin!, lon: finite(lon, 0) } })} />
                        <NumberField label="Latitude" value={item.spreadOrigin.lat} min={-90} max={90} step={0.1} onChange={(lat) => update(item.id, { spreadOrigin: { ...item.spreadOrigin!, lat: finite(lat, 0) } })} />
                      </div>
                      <button
                        type="button"
                        className="text-[11px] text-[var(--studio-ink-muted)] underline decoration-dotted hover:text-[var(--studio-accent)]"
                        onClick={() => update(item.id, { spreadOrigin: null })}
                      >
                        Start from the middle of each country instead
                      </button>
                    </>
                  ) : (
                    <p className="text-[11px] text-[var(--studio-ink-muted)]">Starts from the middle of each country. Search a place to start from there, e.g. a border city.</p>
                  )}
                </div>
              ) : (
                <SliderField
                  label="Front moves towards"
                  value={((Math.round(item.spreadAngle) % 360) + 360) % 360}
                  min={0}
                  max={355}
                  step={5}
                  suffix="°"
                  hint={`0° east, 90° north, 180° west, 270° south. Now: ${compassName(item.spreadAngle)}.`}
                  onChange={(spreadAngle) => update(item.id, { spreadAngle })}
                />
              )}
              <SliderField
                label="Ragged edge"
                value={Math.round(item.spreadRoughness * 100)}
                min={0}
                max={100}
                suffix="%"
                hint="0% is a clean line or circle; higher pushes uneven fingers ahead of the front."
                onChange={(value) => update(item.id, { spreadRoughness: value / 100 })}
              />
              <ToggleRow label="Front line" checked={item.showFront} onChange={(showFront) => update(item.id, { showFront })} />
              {item.showFront ? (
                <div className="grid grid-cols-2 gap-3">
                  <ColorField label="Front colour" value={item.frontColor} onChange={(frontColor) => update(item.id, { frontColor })} />
                  <NumberField label="Front width" value={item.frontWidth} min={0} max={30} step={0.5} onChange={(frontWidth) => update(item.id, { frontWidth: finite(frontWidth, 2.5) })} />
                </div>
              ) : null}
            </>
          ) : null}

          <SubHeading>Timing</SubHeading>
          <TimingFields
            timing={item.timing}
            onChange={(timing) => update(item.id, { timing })}
            durationLabel={item.reveal === 'spread' ? 'Spread duration' : 'Fade duration'}
          />
          <NumberField
            label="Stagger between countries (frames)"
            value={item.staggerFrames}
            min={0}
            hint="0 fills them all together."
            onChange={(staggerFrames) => update(item.id, { staggerFrames: Math.max(0, finite(staggerFrames, 0)) })}
          />
          <ExitFields exitFrame={item.exitFrame} exitDuration={item.exitDuration} suggestedFrame={Math.max(0, lastFrame - 30)} onChange={(patch) => update(item.id, patch)} />

          <SubHeading>Labels</SubHeading>
          <SelectField
            label="Labels"
            value={item.labelMode}
            options={[
              { value: 'none', label: 'No labels' },
              { value: 'country-names', label: 'Each country’s name' },
              { value: 'custom', label: 'One custom label' },
            ]}
            onChange={(labelMode) => update(item.id, { labelMode: labelMode as MapHighlight['labelMode'] })}
          />
          {item.labelMode === 'custom' ? (
            <TextField label="Label text" value={item.labelText} onChange={(labelText) => update(item.id, { labelText })} />
          ) : null}
          {item.labelMode !== 'none' ? (
            <>
              <NumberField
                label="Show labels from zoom"
                value={item.labelMinZoom}
                min={0}
                max={MAP_ZOOM_MAX}
                step={0.1}
                hint="0 always shows them. Set it above the wide shot's zoom to keep the world view uncluttered."
                onChange={(labelMinZoom) => update(item.id, { labelMinZoom: Math.max(0, finite(labelMinZoom, 0)) })}
              />
              <LabelStyleFields style={item.label} automaticColor={style.colors.label} onChange={(label) => update(item.id, { label })} />
            </>
          ) : null}
        </ItemCard>
      ))}
      <button type="button" className={cn(smallButton, 'w-full')} onClick={() => {
        const accents = mapAccentsFor(project.content.style.paletteId, project.content.style.colors);
        const labelTag = mapPaletteById(project.content.style.paletteId)?.labelTag;
        const color = highlights.length === 0 ? accents.highlight : accents.cycle[highlights.length % accents.cycle.length];
        const primary = color === accents.highlight;
        const highlight = newHighlight([]);
        set([
          ...highlights,
          {
            ...highlight,
            name: `Highlight ${highlights.length + 1}`,
            color,
            outlineColor: primary ? accents.highlightOutline : shade(color, -0.35),
            frontColor: primary ? accents.front : shade(color, -0.55),
            label: {
              ...highlight.label,
              backgroundColor: labelTag?.backgroundColor ?? null,
              color: labelTag?.color ?? null,
              halo: !labelTag,
            },
          },
        ]);
      }}>
        <Plus size={13} strokeWidth={2} />
        Add a highlight
      </button>
    </div>
  );
};

/* ------------------------------ Markers ---------------------------- */

export const MapMarkersEditor: React.FC<{ project: MapProject }> = ({ project }) => {
  const { updateMapContent } = useWorkspace();
  const { markers, style } = project.content;
  const set = (list: MapMarker[]) => updateMapContent({ markers: list });
  const update = (id: string, patch: Partial<MapMarker>) => set(markers.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  return (
    <div>
      {markers.length === 0 ? <Notice>Markers pin a city or any point, with a label and an optional pulse.</Notice> : null}
      {markers.map((item, index) => (
        <ItemCard
          key={item.id}
          title={item.place.label || `Marker ${index + 1}`}
          subtitle={`${item.place.lat.toFixed(2)}, ${item.place.lon.toFixed(2)}`}
          enabled={item.enabled}
          onToggle={(enabled) => update(item.id, { enabled })}
          onRemove={() => set(markers.filter((entry) => entry.id !== item.id))}
          onDuplicate={() => set([...markers.slice(0, index + 1), { ...item, id: mapItemId('mk') }, ...markers.slice(index + 1)])}
          onMove={(direction) => set(moveItem(markers, index, direction))}
          isFirst={index === 0}
          isLast={index === markers.length - 1}
          defaultOpen={markers.length === 1}
        >
          <PlaceFields heading="Place" place={item.place} onChange={(place) => update(item.id, { place })} />
          <SubHeading>Look</SubHeading>
          <SelectField
            label="Shape"
            value={item.shape}
            options={[
              { value: 'dot', label: 'Dot' },
              { value: 'ring', label: 'Ring' },
              { value: 'pin', label: 'Pin' },
              { value: 'square', label: 'Square' },
              { value: 'hexagon', label: 'Hexagon' },
              { value: 'star', label: 'Star (a named site)' },
              { value: 'none', label: 'None (label or pulse only)' },
            ]}
            onChange={(shape) => update(item.id, { shape: shape as MapMarker['shape'] })}
          />
          <div className="grid grid-cols-2 gap-3">
            <ColorField label="Colour" value={item.color} onChange={(color) => update(item.id, { color })} />
            <NumberField label="Size" value={item.size} min={1} max={200} onChange={(size) => update(item.id, { size: finite(size, 14) })} />
          </div>
          <SelectField
            label="Flag beside it"
            value={item.flag ?? ''}
            options={[{ value: '', label: 'No flag' }, ...FLAG_COUNTRIES.map((flag) => ({ value: flag.iso2, label: flag.name }))]}
            onChange={(flag) => update(item.id, { flag: flag || null })}
          />
          <ToggleRow label="Pulse" checked={item.pulse} onChange={(pulse) => update(item.id, { pulse })} />
          {item.pulse ? (
            <>
              <SegmentedControl
                label="Pulse style"
                value={item.pulseStyle}
                options={[
                  { value: 'ring', label: 'Ring' },
                  { value: 'beacon', label: 'Beacon' },
                  { value: 'glow', label: 'Glow' },
                  { value: 'dashed', label: 'Dashed' },
                  { value: 'burst', label: 'Burst' },
                ]}
                onChange={(pulseStyle) => update(item.id, { pulseStyle: pulseStyle as MapMarker['pulseStyle'] })}
              />
              <div className="grid grid-cols-2 gap-3">
                <NumberField label="Cycles per second" value={item.pulseSpeed} min={0.1} max={5} step={0.1} onChange={(pulseSpeed) => update(item.id, { pulseSpeed: Math.max(0.1, finite(pulseSpeed, 1)) })} />
                <NumberField label="Growth" value={item.pulseScale} min={1} max={6} step={0.1} onChange={(pulseScale) => update(item.id, { pulseScale: Math.max(1, finite(pulseScale, 2.2)) })} />
              </div>
              <ToggleRow label="Pulse in the marker colour" checked={item.pulseColor === null} onChange={(match) => update(item.id, { pulseColor: match ? null : item.color })} />
              {item.pulseColor !== null ? <ColorField label="Pulse colour" value={item.pulseColor} onChange={(pulseColor) => update(item.id, { pulseColor })} /> : null}
            </>
          ) : null}
          <SubHeading>Timing</SubHeading>
          <TimingFields timing={item.timing} onChange={(timing) => update(item.id, { timing })} durationLabel="Pop-in duration" />
          <ExitFields exitFrame={item.exitFrame} exitDuration={item.exitDuration} suggestedFrame={Math.max(0, project.canvas.durationInFrames - 30)} onChange={(patch) => update(item.id, patch)} />
          <SubHeading>Label</SubHeading>
          <ToggleRow label="Show the label" checked={item.showLabel} onChange={(showLabel) => update(item.id, { showLabel })} />
          {item.showLabel ? <LabelStyleFields style={item.label} automaticColor={style.colors.label} onChange={(label) => update(item.id, { label })} /> : null}
        </ItemCard>
      ))}
      <button
        type="button"
        className={cn(smallButton, 'w-full')}
        onClick={() => set([...markers, newMarker({ label: 'New place', lon: 0, lat: 0 }, { color: mapAccentsFor(project.content.style.paletteId, project.content.style.colors).marker })])}
      >
        <Plus size={13} strokeWidth={2} />
        Add a marker
      </button>
    </div>
  );
};


/* ------------------------------ Callouts --------------------------- */

export const MapCalloutsEditor: React.FC<{ project: MapProject }> = ({ project }) => {
  const { updateMapContent } = useWorkspace();
  const callouts = project.content.callouts ?? [];
  const { style } = project.content;
  const set = (list: MapCallout[]) => updateMapContent({ callouts: list });
  const update = (id: string, patch: Partial<MapCallout>) => set(callouts.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  return (
    <div>
      {callouts.length === 0 ? (
        <Notice>Callouts hang a figure, progress meter or country flag beside a place on the map: debt, growth, population, conflict.</Notice>
      ) : null}
      {callouts.map((item, index) => (
        <ItemCard
          key={item.id}
          title={item.text || item.place.label || `Callout ${index + 1}`}
          subtitle={`${item.style === 'meter' ? 'Meter' : item.style === 'flag' ? 'Flag' : 'Figure'} · ${item.place.label}`}
          enabled={item.enabled}
          onToggle={(enabled) => update(item.id, { enabled })}
          onRemove={() => set(callouts.filter((entry) => entry.id !== item.id))}
          onDuplicate={() => set([...callouts.slice(0, index + 1), { ...item, id: mapItemId('cl') }, ...callouts.slice(index + 1)])}
          onMove={(direction) => set(moveItem(callouts, index, direction))}
          isFirst={index === 0}
          isLast={index === callouts.length - 1}
          defaultOpen={callouts.length === 1}
        >
          <PlaceFields heading="Anchor" place={item.place} onChange={(place) => update(item.id, { place })} />
          <SelectField
            label="Style"
            value={item.style}
            options={[
              { value: 'stat', label: 'A figure with a caption' },
              { value: 'meter', label: 'Progress bar or ring gauge' },
              { value: 'flag', label: 'Country flag' },
            ]}
            onChange={(styleValue) => update(item.id, { style: styleValue as MapCallout['style'] })}
          />
          <TextField
            label={item.style === 'flag' ? 'Caption' : item.style === 'meter' ? 'Label above the number' : 'The figure'}
            value={item.text}
            onChange={(text) => update(item.id, { text })}
          />
          {item.style === 'flag' ? (
            <SelectField
              label="Country flag"
              value={item.flag ?? ''}
              options={[{ value: '', label: 'No flag' }, ...FLAG_COUNTRIES.map((flag) => ({ value: flag.iso2, label: flag.name }))]}
              onChange={(flag) => update(item.id, { flag: flag || null })}
            />
          ) : null}
          <TextField label="Under the figure" value={item.subtext} onChange={(subtext) => update(item.id, { subtext })} />
          <TextField label="Small note" value={item.note} onChange={(note) => update(item.id, { note })} />
          {item.style !== 'flag' ? (
            <SelectField
              label="Drawing"
              value={item.icon ?? ''}
              options={[{ value: '', label: 'No icon' }, ...BUILT_IN_ICONS.map((icon) => ({ value: icon.id, label: icon.label }))]}
              onChange={(icon) => update(item.id, { icon: icon || null })}
            />
          ) : null}
          {item.style === 'meter' ? (
            <>
              <SubHeading>Meter</SubHeading>
              <SegmentedControl
                label="Shape"
                value={item.meterStyle}
                options={[
                  { value: 'bar', label: 'Progress bar' },
                  { value: 'ring', label: 'Ring gauge' },
                ]}
                onChange={(meterStyle) => update(item.id, { meterStyle: meterStyle as MapCallout['meterStyle'] })}
              />
              <div className="grid grid-cols-2 gap-3">
                <NumberField label="Value" value={item.value} onChange={(value) => update(item.id, { value: finite(value, 0) })} />
                <NumberField label="Out of (maximum)" value={item.max} min={0.0001} onChange={(max) => update(item.id, { max: Math.max(0.0001, finite(max, 100)) })} />
                <TextField label="Prefix" value={item.prefix} onChange={(prefix) => update(item.id, { prefix })} />
                <TextField label="Suffix" value={item.suffix} onChange={(suffix) => update(item.id, { suffix })} />
                <NumberField label="Decimals" value={item.decimals} min={0} max={6} step={1} onChange={(decimals) => update(item.id, { decimals: Math.round(Math.max(0, Math.min(6, finite(decimals, 0)))) })} />
                <div />
              </div>
              <ToggleRow label="Show the value" checked={item.showValue} onChange={(showValue) => update(item.id, { showValue })} />
            </>
          ) : null}
          <SubHeading>Card</SubHeading>
          <div className="grid grid-cols-2 gap-3">
            <ColorField label="Accent colour" value={item.color} onChange={(color) => update(item.id, { color })} />
            <NumberField label="Width" value={item.width} min={120} max={1200} onChange={(width) => update(item.id, { width: Math.max(120, finite(width, 360)) })} />
          </div>
          <SubHeading>Timing</SubHeading>
          <TimingFields timing={item.timing} onChange={(timing) => update(item.id, { timing })} durationLabel="Card-in duration" />
          <ExitFields exitFrame={item.exitFrame} exitDuration={item.exitDuration} suggestedFrame={Math.max(0, project.canvas.durationInFrames - 30)} onChange={(patch) => update(item.id, patch)} />
        </ItemCard>
      ))}
      <button
        type="button"
        className={cn(smallButton, 'w-full')}
        onClick={() =>
          set([
            ...callouts,
            newCallout(
              { label: 'New place', lon: 0, lat: 0 },
              { color: mapAccentsFor(project.content.style.paletteId, style.colors).highlight },
            ),
          ])
        }
      >
        <Plus size={13} strokeWidth={2} />
        Add a callout
      </button>
    </div>
  );
};

/* ------------------------------- Routes ---------------------------- */

export const MapRoutesEditor: React.FC<{ project: MapProject }> = ({ project }) => {
  const { updateMapContent } = useWorkspace();
  const { routes, style } = project.content;
  const set = (list: MapRoute[]) => updateMapContent({ routes: list });
  const update = (id: string, patch: Partial<MapRoute>) => set(routes.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  return (
    <div>
      {routes.length === 0 ? <Notice>Routes draw a line from one place to another: trade, shipping, migration, flights.</Notice> : null}
      {routes.map((item, index) => (
        <ItemCard
          key={item.id}
          title={item.name || `${item.from.label} → ${item.to.label}`}
          enabled={item.enabled}
          onToggle={(enabled) => update(item.id, { enabled })}
          onRemove={() => set(routes.filter((entry) => entry.id !== item.id))}
          onDuplicate={() => set([...routes.slice(0, index + 1), { ...item, id: mapItemId('rt'), name: `${item.name} copy` }, ...routes.slice(index + 1)])}
          onMove={(direction) => set(moveItem(routes, index, direction))}
          isFirst={index === 0}
          isLast={index === routes.length - 1}
          defaultOpen={routes.length === 1}
        >
          <TextField label="Name (editor only)" value={item.name} onChange={(name) => update(item.id, { name })} />
          <PlaceFields heading="From" place={item.from} onChange={(from) => update(item.id, { from })} />
          <PlaceFields heading="To" place={item.to} onChange={(to) => update(item.id, { to })} />
          <button type="button" className={cn(smallButton, 'mb-3 w-full')} onClick={() => update(item.id, { from: item.to, to: item.from })}>
            Swap direction
          </button>

          <SubHeading>Line</SubHeading>
          <SelectField
            label="Path"
            value={item.curve}
            options={[
              { value: 'great-circle', label: 'Great circle (shortest on the globe)' },
              { value: 'arc', label: 'Arc' },
              { value: 'straight', label: 'Straight' },
            ]}
            onChange={(curve) => update(item.id, { curve: curve as MapRoute['curve'] })}
          />
          {item.curve === 'arc' ? (
            <SliderField
              label="Arc bend"
              value={Math.round(item.arcHeight * 100)}
              min={-80}
              max={80}
              suffix="%"
              hint="Positive bows towards the top of the frame, negative towards the bottom."
              onChange={(value) => update(item.id, { arcHeight: value / 100 })}
            />
          ) : null}
          <div className="grid grid-cols-2 gap-3">
            <ColorField label="Colour" value={item.color} onChange={(color) => update(item.id, { color })} />
            <NumberField label="Width" value={item.width} min={0.5} max={60} step={0.5} onChange={(width) => update(item.id, { width: finite(width, 4) })} />
          </div>
          <SelectField
            label="Dashes"
            value={item.dash}
            options={[
              { value: 'solid', label: 'Solid' },
              { value: 'dashed', label: 'Dashed' },
              { value: 'dotted', label: 'Dotted' },
            ]}
            onChange={(dash) => update(item.id, { dash: dash as MapRoute['dash'] })}
          />
          <ToggleRow label="Arrow head" checked={item.arrowHead} onChange={(arrowHead) => update(item.id, { arrowHead })} />
          {item.arrowHead ? <NumberField label="Arrow size" value={item.arrowSize} min={2} max={200} onChange={(arrowSize) => update(item.id, { arrowSize: finite(arrowSize, 18) })} /> : null}
          <ToggleRow label="Moving dot while drawing" checked={item.traveler} onChange={(traveler) => update(item.id, { traveler })} />
          {item.traveler ? (
            <div className="grid grid-cols-2 gap-3">
              <ColorField label="Dot colour" value={item.travelerColor} onChange={(travelerColor) => update(item.id, { travelerColor })} />
              <NumberField label="Dot size" value={item.travelerSize} min={1} max={100} onChange={(travelerSize) => update(item.id, { travelerSize: finite(travelerSize, 9) })} />
            </div>
          ) : null}
          <ToggleRow label="End-point dots" checked={item.showEndpoints} onChange={(showEndpoints) => update(item.id, { showEndpoints })} />
          {item.showEndpoints ? <NumberField label="End-point size" value={item.endpointSize} min={0} max={100} onChange={(endpointSize) => update(item.id, { endpointSize: finite(endpointSize, 9) })} /> : null}

          <SubHeading>Timing</SubHeading>
          <TimingFields timing={item.timing} onChange={(timing) => update(item.id, { timing })} durationLabel="Draw duration" />
          <ExitFields exitFrame={item.exitFrame} exitDuration={item.exitDuration} suggestedFrame={Math.max(0, project.canvas.durationInFrames - 30)} onChange={(patch) => update(item.id, patch)} />

          <SubHeading>Labels</SubHeading>
          <SelectField
            label="Place names"
            value={item.labelEnds}
            options={[
              { value: 'both', label: 'Both ends' },
              { value: 'start', label: 'Start only' },
              { value: 'end', label: 'End only' },
              { value: 'none', label: 'None' },
            ]}
            onChange={(labelEnds) => update(item.id, { labelEnds: labelEnds as MapRoute['labelEnds'] })}
          />
          {item.labelEnds !== 'none' ? <LabelStyleFields style={item.label} automaticColor={style.colors.label} onChange={(label) => update(item.id, { label })} /> : null}
        </ItemCard>
      ))}
      <button
        type="button"
        className={cn(smallButton, 'w-full')}
        onClick={() =>
          set([
            ...routes,
            newRoute({ label: 'Shanghai', lon: 121.47, lat: 31.23 }, { label: 'Rotterdam', lon: 4.48, lat: 51.92 }, {
              color: mapAccentsFor(project.content.style.paletteId, project.content.style.colors).route,
              travelerColor: mapAccentsFor(project.content.style.paletteId, project.content.style.colors).traveler,
            }),
          ])
        }
      >
        <Plus size={13} strokeWidth={2} />
        Add a route
      </button>
    </div>
  );
};

/* ----------------------------- Data map ---------------------------- */

export const MapDataEditor: React.FC<{ project: MapProject }> = ({ project }) => {
  const { updateMapContent } = useWorkspace();
  const choropleth = project.content.choropleth;
  const set = (patch: Partial<MapChoropleth>) => updateMapContent({ choropleth: { ...choropleth, ...patch } });
  const parsed = useMemo(() => parseChoropleth(choropleth.rawInput), [choropleth.rawInput]);

  return (
    <div>
      <ToggleRow label="Shade countries by a value" checked={choropleth.enabled} onChange={(enabled) => set({ enabled })} />
      {!choropleth.enabled ? (
        <Notice>Turn this on to colour each country from a table, with a legend. A sample table is ready below.</Notice>
      ) : null}
      <TextAreaField
        label="Country and value"
        value={choropleth.rawInput}
        rows={8}
        hint="Two columns, pasted from a spreadsheet or typed: a country name or ISO code, then a number. A header row is optional."
        onChange={(rawInput) => set({ rawInput })}
      />
      <p className="-mt-1 mb-3 text-[11px] text-[var(--studio-ink-muted)]">
        {parsed.rows.length} matched{parsed.unmatched.length > 0 ? ` · ${parsed.unmatched.length} not recognised` : ''}
        {parsed.invalid.length > 0 ? ` · ${parsed.invalid.length} not a number` : ''}
      </p>
      <button type="button" className={cn(smallButton, 'mb-3 w-full')} onClick={() => set({ rawInput: defaultChoropleth().rawInput })}>
        Load the sample table
      </button>

      <SubHeading>Colour scale</SubHeading>
      <SelectField
        label="Scale"
        value={choropleth.scale}
        options={[
          { value: 'linear', label: 'Linear' },
          { value: 'log', label: 'Logarithmic (wide ranges)' },
          { value: 'quantile', label: 'Quantile (equal counts per colour)' },
        ]}
        onChange={(scale) => set({ scale: scale as MapChoropleth['scale'] })}
      />
      <SliderField
        label="Colour steps"
        value={choropleth.steps}
        min={0}
        max={9}
        hint="0 gives a smooth ramp; 2–9 splits the values into that many colours."
        onChange={(steps) => set({ steps: steps === 1 ? 2 : steps })}
      />
      <div className="grid grid-cols-2 gap-3">
        <ColorField label="Low colour" value={choropleth.colorLow} onChange={(colorLow) => set({ colorLow })} />
        <ColorField label="High colour" value={choropleth.colorHigh} onChange={(colorHigh) => set({ colorHigh })} />
      </div>
      <ToggleRow label="Use a middle colour" checked={choropleth.useMid} onChange={(useMid) => set({ useMid })} />
      {choropleth.useMid ? <ColorField label="Middle colour" value={choropleth.colorMid} onChange={(colorMid) => set({ colorMid })} /> : null}
      <ColorField label="Countries with no data" value={choropleth.noDataColor} onChange={(noDataColor) => set({ noDataColor })} />
      <div className="grid grid-cols-2 gap-3">
        <FieldRow label="Scale minimum">
          <input
            type="number"
            className={cn(inputClass, 'font-mono')}
            placeholder="auto"
            value={choropleth.domainMin ?? ''}
            onChange={(event) => set({ domainMin: event.target.value === '' ? null : Number(event.target.value) })}
          />
        </FieldRow>
        <FieldRow label="Scale maximum">
          <input
            type="number"
            className={cn(inputClass, 'font-mono')}
            placeholder="auto"
            value={choropleth.domainMax ?? ''}
            onChange={(event) => set({ domainMax: event.target.value === '' ? null : Number(event.target.value) })}
          />
        </FieldRow>
      </div>

      <SubHeading>Reveal</SubHeading>
      <TimingFields timing={choropleth.timing} onChange={(timing) => set({ timing })} durationLabel="Fill duration" />
      <SelectField
        label="Order"
        value={choropleth.order}
        options={[
          { value: 'together', label: 'All together' },
          { value: 'ascending', label: 'Lowest value first' },
          { value: 'descending', label: 'Highest value first' },
          { value: 'west-to-east', label: 'West to east' },
          { value: 'table', label: 'Table order' },
        ]}
        onChange={(order) => set({ order: order as MapChoropleth['order'] })}
      />
      {choropleth.order !== 'together' ? (
        <NumberField label="Stagger between countries (frames)" value={choropleth.staggerFrames} min={0} onChange={(staggerFrames) => set({ staggerFrames: Math.max(0, finite(staggerFrames, 0)) })} />
      ) : null}

      <SubHeading>Legend and values</SubHeading>
      <ToggleRow label="Show the legend" checked={choropleth.showLegend} onChange={(showLegend) => set({ showLegend })} />
      {choropleth.showLegend ? (
        <>
          <TextField label="Legend title" value={choropleth.legendTitle} onChange={(legendTitle) => set({ legendTitle })} />
          <div className="grid grid-cols-2 gap-3">
            <SelectField
              label="Corner"
              value={choropleth.legendPosition}
              options={[
                { value: 'top-left', label: 'Top left' },
                { value: 'top-right', label: 'Top right' },
                { value: 'bottom-left', label: 'Bottom left' },
                { value: 'bottom-right', label: 'Bottom right' },
              ]}
              onChange={(legendPosition) => set({ legendPosition: legendPosition as MapChoropleth['legendPosition'] })}
            />
            <NumberField label="Width" value={choropleth.legendWidth} min={80} max={1600} step={10} onChange={(legendWidth) => set({ legendWidth: finite(legendWidth, 420) })} />
          </div>
        </>
      ) : null}
      <div className="grid grid-cols-3 gap-2">
        <TextField label="Prefix" value={choropleth.prefix} onChange={(prefix) => set({ prefix })} />
        <TextField label="Unit" value={choropleth.unit} onChange={(unit) => set({ unit })} />
        <NumberField label="Decimals" value={choropleth.decimals} min={0} max={6} onChange={(decimals) => set({ decimals: Math.max(0, Math.min(6, Math.round(finite(decimals, 1)))) })} />
      </div>
      <ToggleRow label="Write each value on its country" checked={choropleth.showValues} onChange={(showValues) => set({ showValues })} />
      {choropleth.showValues ? (
        <LabelStyleFields style={choropleth.valueLabel} automaticColor={project.content.style.colors.label} onChange={(valueLabel) => set({ valueLabel })} />
      ) : null}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Right panel: animation, style, title layout                         */
/* ------------------------------------------------------------------ */

export const MapAnimationPanel: React.FC<{ project: MapProject }> = ({ project }) => {
  const { updateMapContent, setMapAnimation } = useWorkspace();
  const { camera, style } = project.content;
  const setCamera = (patch: Partial<MapCamera>) => updateMapContent({ camera: { ...camera, ...patch } });
  const keyframes = sortedCameraKeyframes(camera);
  const updateKeyframe = (id: string, patch: Partial<MapCameraKeyframe>) =>
    setCamera({ keyframes: camera.keyframes.map((keyframe) => (keyframe.id === id ? { ...keyframe, ...patch } : keyframe)) });
  const home = useMemo(
    () => homeView(createMapProjection(style, project.canvas), project.canvas, style),
    [style, project.canvas],
  );

  const addKeyframe = () => {
    const last = keyframes[keyframes.length - 1];
    const frame = Math.min(project.canvas.durationInFrames - 1, (last?.frame ?? -30) + 30);
    setCamera({
      keyframes: [...camera.keyframes, newCameraKeyframe(Math.max(0, frame), last?.lon ?? home.lon, last?.lat ?? home.lat, last?.zoom ?? 1)],
    });
  };

  return (
    <div>
      <SubHeading>Map fade-in</SubHeading>
      <TimingFields timing={project.animation.intro} onChange={(intro) => setMapAnimation({ intro })} durationLabel="Duration (0 = none)" />
      <SubHeading>Title fade-in</SubHeading>
      <TimingFields timing={project.animation.text} onChange={(text) => setMapAnimation({ text })} durationLabel="Duration (0 = none)" />

      <SubHeading>Camera</SubHeading>
      <ToggleRow label="Move the camera" checked={camera.enabled} onChange={(enabled) => setCamera({ enabled })} />
      {!camera.enabled ? (
        <p className="mb-2 text-[11px] text-[var(--studio-ink-muted)]">The map holds the first keyframe’s view for the whole clip.</p>
      ) : null}
      <SegmentedControl
        label="Between keyframes"
        value={camera.path}
        options={[
          { value: 'fly', label: 'Fly (pull out, then in)' },
          { value: 'direct', label: 'Glide straight' },
        ]}
        onChange={(path) => setCamera({ path })}
      />
      {camera.path === 'fly' ? (
        <SliderField
          label="Flight height"
          value={Math.round(camera.flyCurvature * 100)}
          min={5}
          max={400}
          step={5}
          suffix="%"
          hint="How far the camera pulls out between distant places."
          onChange={(value) => setCamera({ flyCurvature: value / 100 })}
        />
      ) : null}
      <SelectField label="Easing" value={camera.easing} options={EASING_OPTIONS} onChange={(easing) => setCamera({ easing: easing as EasingName })} />

      {keyframes.map((keyframe, index) => (
        <div key={keyframe.id} className="mb-3 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-bg)] p-2.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[var(--studio-ink)]">Keyframe {index + 1}</span>
            <button
              type="button"
              aria-label="Remove keyframe"
              className="text-[var(--studio-ink-muted)] hover:text-[var(--studio-danger)]"
              onClick={() => setCamera({ keyframes: camera.keyframes.filter((entry) => entry.id !== keyframe.id) })}
            >
              <Trash2 size={13} strokeWidth={2} />
            </button>
          </div>
          <PlaceSearch
            placeholder="Aim at a city or country…"
            onPick={(result) => updateKeyframe(keyframe.id, { lon: result.lon, lat: result.lat })}
          />
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Frame" value={keyframe.frame} min={0} onChange={(frame) => updateKeyframe(keyframe.id, { frame: Math.max(0, Math.round(finite(frame, 0))) })} />
            <NumberField label="Zoom" value={keyframe.zoom} min={MAP_ZOOM_MIN} max={MAP_ZOOM_MAX} step={0.1} onChange={(zoom) => updateKeyframe(keyframe.id, { zoom: finite(zoom, 1) })} />
            <NumberField label="Longitude" value={keyframe.lon} min={-180} max={180} step={0.5} onChange={(lon) => updateKeyframe(keyframe.id, { lon: finite(lon, 0) })} />
            <NumberField label="Latitude" value={keyframe.lat} min={-90} max={90} step={0.5} onChange={(lat) => updateKeyframe(keyframe.id, { lat: finite(lat, 0) })} />
          </div>
          <button type="button" className="text-[11px] text-[var(--studio-ink-muted)] underline decoration-dotted hover:text-[var(--studio-accent)]" onClick={() => updateKeyframe(keyframe.id, { lon: home.lon, lat: home.lat, zoom: 1 })}>
            Reset to the whole-world view
          </button>
        </div>
      ))}
      <button type="button" className={cn(smallButton, 'w-full')} onClick={addKeyframe}>
        <Plus size={13} strokeWidth={2} />
        Add a camera keyframe
      </button>
    </div>
  );
};

const COLOR_ROWS: { key: Exclude<keyof MapColors, 'landPalette'>; label: string }[] = [
  { key: 'ocean', label: 'Sea' },
  { key: 'land', label: 'Land' },
  { key: 'border', label: 'Borders' },
  { key: 'coastline', label: 'Coastline' },
  { key: 'background', label: 'Outside the map / space' },
  { key: 'graticule', label: 'Grid lines' },
  { key: 'river', label: 'Rivers' },
  { key: 'label', label: 'Labels' },
  { key: 'labelHalo', label: 'Label halo' },
];

export const MapStylePanel: React.FC<{ project: MapProject }> = ({ project }) => {
  const { updateMapStyle, updateMapContent } = useWorkspace();
  const [recolorItems, setRecolorItems] = useState(true);
  const { style } = project.content;
  const setColors = (patch: Partial<MapColors>) => updateMapStyle({ colors: { ...style.colors, ...patch }, paletteId: 'custom' });
  const palette = style.colors.landPalette;

  const projectionOptions =
    style.shape === 'fill'
      ? MAP_PROJECTION_OPTIONS.filter((option) => RECTANGULAR_PROJECTIONS.includes(option.value))
      : MAP_PROJECTION_OPTIONS;

  return (
    <div>
      <SelectField
        label="Map shape"
        value={style.shape}
        options={[
          { value: 'fill', label: 'Flat — fill the screen' },
          { value: 'oval', label: 'Flat — whole world (oval)' },
          { value: 'globe', label: 'Globe' },
        ]}
        onChange={(value) => {
          const shape = value as MapStyle['shape'];
          // Filling the frame needs a rectangular map; keep the choice valid when switching.
          const projection =
            shape === 'fill' && !RECTANGULAR_PROJECTIONS.includes(style.projection) ? 'mercator' : style.projection;
          updateMapStyle({ shape, projection });
        }}
      />
      <p className="-mt-1 mb-3 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
        {style.shape === 'fill'
          ? 'The map always covers the whole frame: it wraps round sideways and the camera never shows past its top or bottom edge.'
          : style.shape === 'oval'
            ? 'The whole world as one shape, with the “Outside the map” colour around it.'
            : 'A 3D globe. The camera keyframes turn it to face each place; zoom brings it closer.'}
      </p>
      {style.shape !== 'globe' ? (
        <>
          <SelectField
            label="Projection"
            value={projectionOptions.some((option) => option.value === style.projection) ? style.projection : 'equirectangular'}
            options={projectionOptions}
            onChange={(projection) => updateMapStyle({ projection: projection as MapStyle['projection'] })}
          />
          <SliderField
            label="Centre of the world view (longitude)"
            value={style.centralMeridian}
            min={-180}
            max={180}
            step={5}
            suffix="°"
            hint="10° centres Europe and Africa; 150° puts the Pacific in the middle."
            onChange={(centralMeridian) => updateMapStyle({ centralMeridian })}
          />
        </>
      ) : (
        <>
          <SliderField
            label="Globe size"
            value={Math.round(style.globeSize * 100)}
            min={20}
            max={200}
            step={2}
            suffix="%"
            hint="Diameter at zoom 1, as a share of the frame height. Camera zoom enlarges it further."
            onChange={(value) => updateMapStyle({ globeSize: value / 100 })}
          />
          <SliderField
            label="Shading"
            value={Math.round(style.globeShading * 100)}
            min={0}
            max={100}
            suffix="%"
            hint="Light on one side, shadow towards the edge, so it reads as a ball."
            onChange={(value) => updateMapStyle({ globeShading: value / 100 })}
          />
          <SliderField
            label="Glow"
            value={Math.round(style.globeGlow * 100)}
            min={0}
            max={100}
            suffix="%"
            onChange={(value) => updateMapStyle({ globeGlow: value / 100 })}
          />
          {style.globeGlow > 0 ? (
            <ColorField label="Glow colour" value={style.globeGlowColor} onChange={(globeGlowColor) => updateMapStyle({ globeGlowColor })} />
          ) : null}
          <p className="-mt-1 mb-3 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
            The space around the globe uses the “Outside the map” colour below. Routes follow the great
            circle on a globe, whichever path is chosen.
          </p>
        </>
      )}
      <ToggleRow label="Show Antarctica" checked={style.showAntarctica} onChange={(showAntarctica) => updateMapStyle({ showAntarctica })} />

      {style.mode === 'relief' ? (
        <>
          <SubHeading>Relief image</SubHeading>
          <SliderField label="Opacity" value={Math.round(style.reliefOpacity * 100)} min={0} max={100} suffix="%" onChange={(value) => updateMapStyle({ reliefOpacity: value / 100 })} />
          <SliderField label="Brightness" value={Math.round(style.reliefBrightness * 100)} min={20} max={200} suffix="%" onChange={(value) => updateMapStyle({ reliefBrightness: value / 100 })} />
          <SliderField label="Contrast" value={Math.round(style.reliefContrast * 100)} min={20} max={200} suffix="%" onChange={(value) => updateMapStyle({ reliefContrast: value / 100 })} />
          <SliderField label="Saturation" value={Math.round(style.reliefSaturation * 100)} min={0} max={200} suffix="%" onChange={(value) => updateMapStyle({ reliefSaturation: value / 100 })} />
          <SliderField
            label="Land colour over the relief"
            value={Math.round(style.reliefLandTint * 100)}
            min={0}
            max={100}
            suffix="%"
            hint="Tints the land with the vector land colours below."
            onChange={(value) => updateMapStyle({ reliefLandTint: value / 100 })}
          />
        </>
      ) : null}

      <SubHeading>Colours</SubHeading>
      <SelectField
        label="Palette"
        value={mapPaletteById(style.paletteId) ? style.paletteId : 'custom'}
        options={[
          ...MAP_PALETTES.map((entry) => ({ value: entry.id, label: entry.name })),
          { value: 'custom', label: 'Custom' },
        ]}
        onChange={(id) => {
          const preset = mapPaletteById(id);
          if (!preset) return;
          const style = { ...project.content.style, paletteId: id, colors: clonePaletteColors(preset) };
          if (recolorItems) updateMapContent({ ...recolorMapContent(project.content, preset), style });
          else updateMapContent({ style });
        }}
      />
      {mapPaletteById(style.paletteId) ? (
        <p className="-mt-1 mb-3 text-[11px] text-[var(--studio-ink-muted)]">{mapPaletteById(style.paletteId)?.description}</p>
      ) : null}
      <ToggleRow label="Choosing a palette recolours highlights, markers, routes, data and title" checked={recolorItems} onChange={setRecolorItems} />
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        {mapAccentsFor(style.paletteId, style.colors).cycle.map((color, index) => (
          <span key={`${color}-${index}`} title={`Colour ${index + 1}: ${color}`} className="h-5 w-5 rounded-sm border border-[var(--studio-border)]" style={{ background: color }} />
        ))}
        <button
          type="button"
          className={cn(smallButton, 'ml-auto')}
          onClick={() => updateMapContent(recolorMapContent(project.content, accentPalette(style.paletteId, style.colors)))}
        >
          Recolour items to match
        </button>
      </div>
      <SelectField
        label="Land colouring"
        value={style.landColorMode}
        options={[
          { value: 'single', label: 'One colour' },
          { value: 'political', label: 'Political (neighbours always differ)' },
          { value: 'continent', label: 'By continent' },
        ]}
        onChange={(landColorMode) => updateMapStyle({ landColorMode: landColorMode as MapStyle['landColorMode'] })}
      />
      {style.landColorMode !== 'single' ? (
        <div className="mb-3">
          <span className="mb-1.5 block text-[11px] font-medium text-[var(--studio-ink-muted)]">Land palette</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {palette.map((color, index) => (
              <span key={index} className="relative">
                <input
                  type="color"
                  aria-label={`Land colour ${index + 1}`}
                  value={color}
                  onChange={(event) => setColors({ landPalette: palette.map((entry, at) => (at === index ? event.target.value : entry)) })}
                  className="h-7 w-8 cursor-pointer rounded-sm border border-[var(--studio-border)] bg-transparent p-0.5"
                />
                <button
                  type="button"
                  aria-label={`Remove land colour ${index + 1}`}
                  onClick={() => setColors({ landPalette: palette.filter((_, at) => at !== index) })}
                  className="absolute -right-1 -top-1 rounded-full bg-[var(--studio-surface)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-danger)]"
                >
                  <X size={10} strokeWidth={2.5} />
                </button>
              </span>
            ))}
            {palette.length < 24 ? (
              <button type="button" aria-label="Add a land colour" className={cn(smallButton, 'h-7 px-2 py-0')} onClick={() => setColors({ landPalette: [...palette, palette[palette.length - 1] ?? style.colors.land] })}>
                <Plus size={12} strokeWidth={2} />
              </button>
            ) : null}
          </div>
          <p className="mt-1.5 text-[11px] text-[var(--studio-ink-muted)]">
            {style.landColorMode === 'political'
              ? 'Natural Earth sorts countries into 7 groups so neighbours never match; use at least 7 colours for that guarantee.'
              : 'Colours go to Africa, Asia, Europe, North America, South America, Oceania and Antarctica in that order.'}
          </p>
        </div>
      ) : null}
      {COLOR_ROWS.map(({ key, label }) => (
        <ColorField key={key} label={label} value={style.colors[key]} onChange={(value) => setColors({ [key]: value } as Partial<MapColors>)} />
      ))}
      <SliderField label="Land opacity" value={Math.round(style.landOpacity * 100)} min={0} max={100} suffix="%" onChange={(value) => updateMapStyle({ landOpacity: value / 100 })} />

      <SubHeading>Layers</SubHeading>
      <ToggleRow label="Sea fill" checked={style.showOcean} onChange={(showOcean) => updateMapStyle({ showOcean })} />
      <ToggleRow label="Country borders" checked={style.showBorders} onChange={(showBorders) => updateMapStyle({ showBorders })} />
      {style.showBorders ? <NumberField label="Border width" value={style.borderWidth} min={0} max={20} step={0.25} onChange={(borderWidth) => updateMapStyle({ borderWidth: finite(borderWidth, 1) })} /> : null}
      <ToggleRow label="Coastline" checked={style.showCoastline} onChange={(showCoastline) => updateMapStyle({ showCoastline })} />
      {style.showCoastline ? <NumberField label="Coastline width" value={style.coastlineWidth} min={0} max={20} step={0.25} onChange={(coastlineWidth) => updateMapStyle({ coastlineWidth: finite(coastlineWidth, 1) })} /> : null}
      <ToggleRow label="Latitude and longitude grid" checked={style.showGraticule} onChange={(showGraticule) => updateMapStyle({ showGraticule })} />
      {style.showGraticule ? (
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Grid spacing (°)" value={style.graticuleStep} min={2} max={90} onChange={(graticuleStep) => updateMapStyle({ graticuleStep: finite(graticuleStep, 20) })} />
          <NumberField label="Grid line width" value={style.graticuleWidth} min={0} max={20} step={0.25} onChange={(graticuleWidth) => updateMapStyle({ graticuleWidth: finite(graticuleWidth, 0.8) })} />
        </div>
      ) : null}
      <ToggleRow label="Rivers" checked={style.showRivers} onChange={(showRivers) => updateMapStyle({ showRivers })} />
      {style.showRivers ? (
        <>
          <NumberField label="River width" value={style.riverWidth} min={0} max={20} step={0.25} onChange={(riverWidth) => updateMapStyle({ riverWidth: finite(riverWidth, 1) })} />
          <SliderField label="River detail" value={style.riverDetail} min={0} max={10} hint="0 shows only the largest rivers; 10 shows all of them." onChange={(riverDetail) => updateMapStyle({ riverDetail })} />
        </>
      ) : null}
    </div>
  );
};

export const MapTextLayoutPanel: React.FC<{ project: MapProject }> = ({ project }) => {
  const { updateMapContent } = useWorkspace();
  const { text } = project.content;
  const set = (patch: Partial<MapText>) => updateMapContent({ text: { ...text, ...patch } });
  return (
    <div>
      <SelectField
        label="Position"
        value={text.position}
        options={[
          { value: 'top-left', label: 'Top left' },
          { value: 'top-center', label: 'Top centre' },
          { value: 'top-right', label: 'Top right' },
          { value: 'bottom-left', label: 'Bottom left' },
          { value: 'bottom-center', label: 'Bottom centre' },
          { value: 'bottom-right', label: 'Bottom right' },
        ]}
        onChange={(position) => set({ position: position as MapText['position'] })}
      />
      <div className="grid grid-cols-3 gap-2">
        <NumberField label="Title size" value={text.titleSize} min={8} max={400} onChange={(titleSize) => set({ titleSize: finite(titleSize, 64) })} />
        <NumberField label="Subtitle" value={text.subtitleSize} min={6} max={300} onChange={(subtitleSize) => set({ subtitleSize: finite(subtitleSize, 32) })} />
        <NumberField label="Source" value={text.sourceSize} min={6} max={200} onChange={(sourceSize) => set({ sourceSize: finite(sourceSize, 20) })} />
      </div>
      <OptionalColorField label="Text colour" value={text.color} automatic={project.theme.colors.ink} onChange={(color) => set({ color })} />
      <ToggleRow label="Panel behind the title" checked={text.panel} onChange={(panel) => set({ panel })} />
      {text.panel ? (
        <>
          <ColorField label="Panel colour" value={text.panelColor} onChange={(panelColor) => set({ panelColor })} />
          <SliderField label="Panel opacity" value={Math.round(text.panelOpacity * 100)} min={0} max={100} suffix="%" onChange={(value) => set({ panelOpacity: value / 100 })} />
        </>
      ) : null}
    </div>
  );
};
