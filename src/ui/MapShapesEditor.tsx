import React, { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { useWorkspace } from '../core/store';
import type { MapEra, MapProject, MapOverlayShape } from '../core/types';
import { distanceKm, eraFromGeoJson, formatKm, shapeText } from '../core/map/shapes';
import { DropTarget } from './FileDrop';
import { cn } from '../core/utils';
import { ColorField, Notice, NumberField, SegmentedControl, SliderField, TextField, ToggleRow } from './primitives';
import { ExitFields, ItemCard, TimingFields, finite, moveItem, smallButton } from './MapEditor';

/* ------------------------------------------------------------------ */
/* Historical borders: era overlays imported from GeoJSON              */
/* ------------------------------------------------------------------ */

/** Imported eras: a GeoJSON file of another year's borders, switched on by "era <name>" in a beat. */
export const MapErasEditor: React.FC<{ project: MapProject }> = ({ project }) => {
  const { updateMapContent } = useWorkspace();
  const eras = project.content.eras ?? [];
  const input = useRef<HTMLInputElement | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const set = (list: MapEra[]) => updateMapContent({ eras: list });
  const update = (id: string, patch: Partial<MapEra>) => set(eras.map((era) => (era.id === id ? { ...era, ...patch } : era)));

  const importFiles = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    const added: MapEra[] = [];
    const notes: string[] = [];
    for (const file of Array.from(files)) {
      const result = eraFromGeoJson(file.name, await file.text());
      if (!result.ok || !result.era) {
        notes.push(result.problem ?? `${file.name} could not be read.`);
        continue;
      }
      const era = result.era;
      notes.push(`${era.name}: ${era.features.length} countries${result.skipped ? `, ${result.skipped} skipped (no outline)` : ''}.`);
      added.push(era);
    }
    // A file with the same name replaces the one imported before.
    const names = new Set(added.map((era) => era.name));
    set([...eras.filter((era) => !names.has(era.name)), ...added]);
    setMessage(notes.join(' '));
    if (input.current) input.current.value = '';
  };

  return (
    <div>
      <Notice>
        A beat with "| era 1938" loads that year's borders straight from the project's geojson folder (the nearest earlier year if
        there is no file for it), brings them in and fades today's; "| era off" goes back. "| historic &quot;German Reich&quot;" fills
        one of its countries. Importing here is only needed for a file kept somewhere else.
      </Notice>
      <input ref={input} type="file" accept=".geojson,.json,application/geo+json,application/json" multiple className="hidden" onChange={(event) => void importFiles(event.target.files)} />
      <DropTarget accept=".geojson,.json,application/geo+json,application/json" multiple onFiles={(files) => void importFiles(files)} label="Drop GeoJSON borders" className="mb-3">
        <button type="button" className={cn(smallButton, 'w-full')} onClick={() => input.current?.click()}>
          <Upload size={13} strokeWidth={2} />
          Import GeoJSON borders
        </button>
      </DropTarget>
      {message ? <p className="mb-3 text-[11px] leading-relaxed text-[var(--studio-ink-muted)]">{message}</p> : null}
      {eras.map((era, index) => (
        <ItemCard
          key={era.id}
          title={era.name}
          subtitle={`${era.features.length} countries · "era ${era.name.replace(/^world_?/i, '')}"`}
          enabled={era.enabled}
          onToggle={(enabled) => update(era.id, { enabled })}
          onRemove={() => set(eras.filter((entry) => entry.id !== era.id))}
          onDuplicate={() => set([...eras.slice(0, index + 1), { ...era, id: `${era.id}-copy-${Date.now().toString(36)}`, name: `${era.name} copy` }, ...eras.slice(index + 1)])}
          onMove={(direction) => set(moveItem(eras, index, direction))}
          isFirst={index === 0}
          isLast={index === eras.length - 1}
        >
          <TextField label="Name beats use" value={era.name} onChange={(name) => update(era.id, { name })} />
          <div className="grid grid-cols-2 gap-3">
            <ColorField label="Border colour" value={era.borderColor} onChange={(borderColor) => update(era.id, { borderColor })} />
            <NumberField label="Border width" value={era.borderWidth} min={0.2} max={8} step={0.1} onChange={(borderWidth) => update(era.id, { borderWidth: Math.max(0.2, finite(borderWidth, 1.6)) })} />
          </div>
          <ToggleRow label="Fade today's borders while it shows" checked={era.hideModernBorders} onChange={(hideModernBorders) => update(era.id, { hideModernBorders })} />
          <TimingFields timing={era.timing} onChange={(timing) => update(era.id, { timing })} durationLabel="Fade in" />
          <ExitFields exitFrame={era.exitFrame} exitDuration={era.exitDuration} suggestedFrame={Math.max(0, project.canvas.durationInFrames - 30)} onChange={(patch) => update(era.id, patch)} />
        </ItemCard>
      ))}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Areas, lines, range rings and measures                              */
/* ------------------------------------------------------------------ */

const KIND_NAMES: Record<MapOverlayShape['kind'], string> = { area: 'Area', line: 'Line', ring: 'Range ring', measure: 'Measure' };

export const MapShapesEditor: React.FC<{ project: MapProject }> = ({ project }) => {
  const { updateMapContent } = useWorkspace();
  const shapes = project.content.shapes ?? [];
  const set = (list: MapOverlayShape[]) => updateMapContent({ shapes: list });
  const update = (id: string, patch: Partial<MapOverlayShape>) => set(shapes.map((shape) => (shape.id === id ? { ...shape, ...patch } : shape)));

  return (
    <div>
      {shapes.length === 0 ? (
        <Notice>
          Beats draw these: "| area &quot;ZONE&quot; 51,2; 49,-1; 47,6 | hatched", "| line &quot;FRONT&quot; 49.3,-1.2; 49.1,-0.4 dashed",
          "| parallel 38", "| range 50 km from Seoul", "| measure Taipei -&gt; Xiamen".
        </Notice>
      ) : null}
      {shapes.map((shape, index) => {
        const length =
          shape.kind === 'measure' && shape.points.length >= 2 ? formatKm(distanceKm(shape.points[0], shape.points[shape.points.length - 1])) : null;
        return (
          <ItemCard
            key={shape.id}
            title={shapeText(shape) || KIND_NAMES[shape.kind]}
            subtitle={`${KIND_NAMES[shape.kind]}${shape.kind === 'ring' ? ` · ${Math.round(shape.radiusKm)} km` : ''}${length ? ` · ${length}` : ''}`}
            enabled={shape.enabled}
            onToggle={(enabled) => update(shape.id, { enabled })}
            onRemove={() => set(shapes.filter((entry) => entry.id !== shape.id))}
            onDuplicate={() => set([...shapes.slice(0, index + 1), { ...shape, id: `${shape.id}-copy-${Date.now().toString(36)}` }, ...shapes.slice(index + 1)])}
            onMove={(direction) => set(moveItem(shapes, index, direction))}
            isFirst={index === 0}
            isLast={index === shapes.length - 1}
          >
            <TextField label={shape.kind === 'measure' ? 'Label (blank shows the distance)' : 'Label'} value={shape.label} onChange={(label) => update(shape.id, { label })} />
            {shape.kind === 'ring' ? (
              <NumberField label="Radius (km)" value={shape.radiusKm} min={1} max={20000} step={5} onChange={(radiusKm) => update(shape.id, { radiusKm: Math.max(1, finite(radiusKm, 50)) })} />
            ) : null}
            <div className="grid grid-cols-2 gap-3">
              <ColorField label="Colour" value={shape.color} onChange={(color) => update(shape.id, { color })} />
              <NumberField label="Line width" value={shape.width} min={0.5} max={20} step={0.5} onChange={(width) => update(shape.id, { width: Math.max(0.5, finite(width, 2.5)) })} />
            </div>
            <SegmentedControl
              label="Line"
              value={shape.dash}
              options={[
                { value: 'solid', label: 'Solid' },
                { value: 'dashed', label: 'Dashed' },
                { value: 'dotted', label: 'Dotted' },
              ]}
              onChange={(dash) => update(shape.id, { dash })}
            />
            {shape.kind === 'area' || shape.kind === 'ring' ? (
              <>
                <SliderField label="Fill" value={Math.round(shape.fillOpacity * 100)} min={0} max={100} suffix="%" onChange={(fill) => update(shape.id, { fillOpacity: fill / 100 })} />
                <ToggleRow label="Hatched (occupied or contested)" checked={shape.hatched} onChange={(hatched) => update(shape.id, { hatched })} />
              </>
            ) : null}
            <ToggleRow label="Draw on along its length" checked={shape.drawOn} onChange={(drawOn) => update(shape.id, { drawOn })} />
            <TimingFields timing={shape.timing} onChange={(timing) => update(shape.id, { timing })} durationLabel="Draw duration" />
            <ExitFields exitFrame={shape.exitFrame} exitDuration={shape.exitDuration} suggestedFrame={Math.max(0, project.canvas.durationInFrames - 30)} onChange={(patch) => update(shape.id, patch)} />
          </ItemCard>
        );
      })}
    </div>
  );
};
