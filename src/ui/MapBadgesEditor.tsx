import React, { useRef, useState } from 'react';
import { Check, Image as ImageIcon, Plus, Trash2, Upload } from 'lucide-react';
import { useWorkspace } from '../core/store';
import type { AssetRef, MapAssetFraming, MapBadge, MapBadgeKind, MapConnector, MapCorner, MapProject } from '../core/types';
import {
  BADGE_KIND_LABELS,
  assetReport,
  badgeFlag,
  badgePoints,
  coverRect,
  cutOutPlainBackground,
  flagIso,
  framingFor,
  badgeAsset,
  defaultMapWatermark,
  newBadge,
  newConnector,
  normalizeSlug,
  parseAssetName,
  sideColor,
  splitSlug,
  unassignedAssets,
  watermarkAsset,
} from '../core/map/badges';
import { mapAccentsFor, shade } from '../core/map/palettes';
import { importMotionAsset, processImageData } from '../core/motion/importAsset';
import { findFlag, flagDataUrl } from '../core/infographic/flags';
import { DropTarget } from './FileDrop';
import { cn } from '../core/utils';
import { ColorField, Notice, NumberField, SegmentedControl, SelectField, SliderField, TextField, ToggleRow } from './primitives';
import { ExitFields, ItemCard, PlaceFields, SubHeading, TimingFields, finite, moveItem, smallButton } from './MapEditor';

/* ------------------------------------------------------------------ */
/* Badge pictures: upload, auto-match by name, missing and unassigned  */
/* ------------------------------------------------------------------ */

const ACCEPT = '.png,.jpg,.jpeg,.webp,.gif,.svg,image/png,image/jpeg,image/webp,image/gif,image/svg+xml';

/** Two uploads carry the same name: kind, name, year and take all agree (a name with no kind never replaces). */
function sameUploadName(a: AssetRef, b: AssetRef): boolean {
  const first = parseAssetName(a.name);
  const second = parseAssetName(b.name);
  return first.kind !== null && first.kind === second.kind && first.slug === second.slug && first.year === second.year && first.version === second.version;
}

/** The project without these uploads, and without anything pointing at them (pinned badges, framing, the logo). */
function withoutAssets(project: MapProject, ids: string[]): MapProject {
  if (ids.length === 0) return project;
  const gone = new Set(ids);
  const framing = { ...(project.content.assetFraming ?? {}) };
  for (const id of ids) delete framing[id];
  return {
    ...project,
    assets: project.assets.filter((asset) => !gone.has(asset.id)),
    content: {
      ...project.content,
      badges: (project.content.badges ?? []).map((badge) => (badge.assetId && gone.has(badge.assetId) ? { ...badge, assetId: null } : badge)),
      assetFraming: framing,
      watermark:
        project.content.watermark?.assetId && gone.has(project.content.watermark.assetId)
          ? { ...project.content.watermark, assetId: null }
          : project.content.watermark,
    },
  };
}

/** Badge pictures are kept at this long edge: sharp in a badge zoomed in twice on a 4K frame, small in the project file. */
const BADGE_LONG_EDGE = 1200;

/** The badge as it will look: the hexagon with the picture at its framing. */
const HexPreview: React.FC<{ asset: AssetRef; kind: MapBadgeKind; framing: MapAssetFraming; fill: string; size?: number }> = ({ asset, kind, framing, fill, size = 112 }) => {
  const id = `hex-${asset.id}`.replace(/[^a-zA-Z0-9_-]/g, '-');
  const points = badgePoints(size, 6);
  const rect = coverRect(size, asset.width, asset.height, framing);
  const inner = size * 0.7 * framing.zoom;
  return (
    <svg width={size + 8} height={size + 8} viewBox={`${-size / 2 - 4} ${-size / 2 - 4} ${size + 8} ${size + 8}`} className="flex-shrink-0">
      <defs>
        <clipPath id={id}>
          <polygon points={points} />
        </clipPath>
      </defs>
      <polygon points={points} fill={fill} />
      {kind === 'org' ? (
        <image href={asset.dataUrl ?? ''} x={-inner / 2 + (0.5 - framing.x) * inner} y={-inner / 2 + (0.5 - framing.y) * inner} width={inner} height={inner} clipPath={`url(#${id})`} preserveAspectRatio="xMidYMid meet" />
      ) : (
        <image href={asset.dataUrl ?? ''} x={rect.x} y={rect.y} width={rect.width} height={rect.height} clipPath={`url(#${id})`} preserveAspectRatio="none" />
      )}
      <polygon points={points} fill="none" stroke="#FFFFFF" strokeOpacity={0.7} strokeWidth={2} />
    </svg>
  );
};

const Thumb: React.FC<{ asset: AssetRef | null; label: string }> = ({ asset, label }) => (
  <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center overflow-hidden rounded-sm bg-[var(--studio-surface)]" title={label}>
    {asset?.dataUrl ? <img src={asset.dataUrl} alt="" className="h-full w-full object-cover" /> : <ImageIcon size={14} className="text-[var(--studio-ink-muted)]" />}
  </div>
);

/**
 * Every picture the story's badges ask for, and the uploads that fill them.
 * Uploads named `portrait__kim-il-sung.jpg` (or with the same name the beat
 * used) land on their own; near misses are offered for one click.
 */
export const MapBadgeAssetsPanel: React.FC<{ project: MapProject }> = ({ project }) => {
  const { updateMap } = useWorkspace();
  const input = useRef<HTMLInputElement>(null);
  const logoInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [framingOpen, setFramingOpen] = useState<string | null>(null);
  const [originals, setOriginals] = useState<Record<string, Pick<AssetRef, 'dataUrl' | 'mimeType' | 'bytes'>>>({});
  const [cutNote, setCutNote] = useState<Record<string, string>>({});
  const [replaced, setReplaced] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);
  const { content } = project;
  const accents = mapAccentsFor(content.style.paletteId, content.style.colors);
  const report = assetReport(project.assets, content);
  const unassigned = unassignedAssets(project.assets, content);
  const watermark = content.watermark ?? defaultMapWatermark();
  const logo = watermarkAsset(project.assets, watermark);
  const missing = report.filter((entry) => !entry.asset).length;

  const importFiles = async (files: FileList | File[] | null, asLogo = false) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setReplaced(0);
    const added: AssetRef[] = [];
    const errors: string[] = [];
    for (const file of Array.from(files)) {
      const result = await importMotionAsset(file, BADGE_LONG_EDGE);
      if (result.ok) {
        // A logo picked with its own button is named so it is found as the logo.
        added.push(asLogo && parseAssetName(result.asset.name).kind !== 'logo' ? { ...result.asset, name: `logo__${result.asset.name}` } : result.asset);
      } else errors.push(result.problem);
    }
    setProblems(errors);
    setBusy(false);
    if (!added.length) return;
    // A new upload with the same name as an old one replaces it, so swapping a photo never leaves the old one in the project.
    const relief = content.style.reliefAssetId;
    const older = project.assets.filter(
      (asset) =>
        asset.id !== relief &&
        (added.some((fresh) => sameUploadName(asset, fresh)) ||
          // A new logo replaces the old one, whatever either is called.
          (asLogo && parseAssetName(asset.name).kind === 'logo')),
    );
    setReplaced(older.length);
    updateMap((current) => withoutAssets({ ...current, assets: [...current.assets, ...added] }, older.map((asset) => asset.id)));
  };

  /** Confirms a near miss: the upload's name becomes another name for the slug. */
  const accept = (slug: string, asset: AssetRef) =>
    updateMap((current) => {
      const name = splitSlug(slug).name;
      const aliases = { ...(current.content.assetAliases ?? {}) };
      aliases[name] = Array.from(new Set([...(aliases[name] ?? []), parseAssetName(asset.name).slug]));
      return { ...current, content: { ...current.content, assetAliases: aliases } };
    });

  /** Puts an unassigned upload into every badge with this kind and slug. */
  const assign = (assetId: string, key: string) => {
    const [kind, slug] = key.split(':');
    updateMap((current) => ({
      ...current,
      content: {
        ...current.content,
        badges: (current.content.badges ?? []).map((badge) =>
          badge.kind === kind && normalizeSlug(badge.slug) === slug ? { ...badge, assetId } : badge,
        ),
      },
    }));
  };

  const remove = (assetId: string) => updateMap((current) => withoutAssets(current, [assetId]));

  /** Every uploaded badge picture (people, logos, flags, icons, and ones that match nothing), not the logo or the relief image. */
  const badgePictures = project.assets.filter(
    (asset) =>
      asset.id !== content.style.reliefAssetId &&
      asset.id !== logo?.id &&
      (asset.kind === 'image' || (asset.mimeType ?? '').startsWith('image/')),
  );
  const clearAll = () => {
    updateMap((current) => withoutAssets(current, badgePictures.map((asset) => asset.id)));
    setConfirmClear(false);
    setOriginals({});
  };

  const setFraming = (asset: AssetRef, kind: MapBadgeKind, patch: Partial<MapAssetFraming> | null) =>
    updateMap((current) => {
      const all = { ...(current.content.assetFraming ?? {}) };
      if (patch === null) delete all[asset.id];
      else all[asset.id] = { ...framingFor(asset, kind, current.content), ...patch };
      return { ...current, content: { ...current.content, assetFraming: all } };
    });

  /** Takes a plain backdrop out of a portrait so the person sits on the side colour; the original is kept for undo. */
  const cutOut = async (asset: AssetRef) => {
    if (!asset.dataUrl) return;
    let worked = false;
    try {
      const result = await processImageData(asset.dataUrl, (data, width, height) => {
        worked = cutOutPlainBackground(data, width, height);
      }, BADGE_LONG_EDGE);
      if (!worked) {
        setCutNote((notes) => ({ ...notes, [asset.id]: 'The background is not one plain colour, so it was left as it is. Frame the face closer instead.' }));
        return;
      }
      setOriginals((saved) => ({ ...saved, [asset.id]: saved[asset.id] ?? { dataUrl: asset.dataUrl, mimeType: asset.mimeType, bytes: asset.bytes } }));
      setCutNote((notes) => ({ ...notes, [asset.id]: '' }));
      updateMap((current) => ({
        ...current,
        assets: current.assets.map((entry) =>
          entry.id === asset.id ? { ...entry, dataUrl: result.dataUrl, mimeType: 'image/png', width: result.width, height: result.height, bytes: result.dataUrl.length } : entry,
        ),
      }));
    } catch {
      setCutNote((notes) => ({ ...notes, [asset.id]: 'This picture could not be processed.' }));
    }
  };

  const undoCut = (asset: AssetRef) => {
    const original = originals[asset.id];
    if (!original) return;
    updateMap((current) => ({ ...current, assets: current.assets.map((entry) => (entry.id === asset.id ? { ...entry, ...original } : entry)) }));
    setOriginals((saved) => {
      const next = { ...saved };
      delete next[asset.id];
      return next;
    });
  };

  const setWatermark = (patch: Partial<typeof watermark>) =>
    updateMap((current) => ({ ...current, content: { ...current.content, watermark: { ...(current.content.watermark ?? defaultMapWatermark()), ...patch } } }));

  return (
    <div>
      <p className="mb-3 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
        Name each file <span className="font-mono">kind__name</span> with the name the beat used, and it lands in every badge that asked for it:
        <span className="font-mono"> portrait__kim-il-sung.jpg</span>, <span className="font-mono">org__united-nations.png</span>,
        <span className="font-mono"> flag__north-korea.png</span>, <span className="font-mono">icon__uranium-ore.svg</span>. Add
        <span className="font-mono"> @1994</span> for a dated photo or <span className="font-mono">--v2</span> for another take; the newest upload wins.
      </p>
      <input
        ref={input}
        type="file"
        multiple
        accept={ACCEPT}
        className="hidden"
        onChange={(event) => {
          void importFiles(event.target.files);
          event.target.value = '';
        }}
      />
      <DropTarget accept={ACCEPT} multiple disabled={busy} onFiles={(files) => void importFiles(files)} label="Drop badge pictures (kind__name)" className="mb-3">
        <button type="button" className={cn(smallButton, 'w-full')} disabled={busy} onClick={() => input.current?.click()}>
          <Upload size={13} strokeWidth={2} />
          {busy ? 'Importing…' : 'Upload badge pictures'}
        </button>
      </DropTarget>
      {replaced > 0 ? (
        <Notice>
          Replaced {replaced} older {replaced === 1 ? 'picture' : 'pictures'} with the same name.
        </Notice>
      ) : null}
      {badgePictures.length > 0 ? (
        confirmClear ? (
          <div className="mb-3 grid grid-cols-2 gap-2">
            <button type="button" className={cn(smallButton, 'border-[var(--studio-danger)] text-[var(--studio-danger)]')} onClick={clearAll}>
              <Trash2 size={13} strokeWidth={2} />
              Remove all {badgePictures.length}
            </button>
            <button type="button" className={smallButton} onClick={() => setConfirmClear(false)}>
              Keep them
            </button>
          </div>
        ) : (
          <button type="button" className={cn(smallButton, 'mb-3 w-full')} onClick={() => setConfirmClear(true)}>
            <Trash2 size={13} strokeWidth={2} />
            Clear all badge pictures ({badgePictures.length})
          </button>
        )
      ) : null}
      {problems.length ? (
        <Notice tone="error">
          {problems.map((problem) => (
            <div key={problem}>{problem}</div>
          ))}
        </Notice>
      ) : null}

      <SubHeading>{report.length === 0 ? 'Requested by the story' : `Requested by the story — ${missing} missing`}</SubHeading>
      {report.length === 0 ? (
        <Notice>
          No badges yet. In the story, add <span className="font-mono">| [PORTRAIT:kim-il-sung] "KIM IL SUNG"</span> to a beat.
        </Notice>
      ) : null}
      {report.map(({ request, asset, suggestion }) => {
        const key = `${request.kind}:${request.slug}`;
        const first = (content.badges ?? []).find((badge) => badge.kind === request.kind && normalizeSlug(badge.slug) === request.slug);
        const builtIn = first?.builtIn;
        const standIn = !asset && first ? badgeFlag(first, project.assets, content) : null;
        const standInName = standIn ? (standIn.asset ? standIn.asset.name : findFlag(standIn.iso2 ?? '')?.name ?? standIn.iso2) : null;
        const standInThumb = standIn?.asset ?? (standIn?.iso2 ? ({ id: `flag-${standIn.iso2}`, kind: 'image', name: standIn.iso2, relativePath: '', mimeType: 'image/svg+xml', width: 60, height: 40, dataUrl: flagDataUrl(standIn.iso2), bytes: null } as AssetRef) : null);
        const framing = asset ? framingFor(asset, request.kind, content) : null;
        const open = framingOpen === key && asset && framing;
        const fill = first?.fillColor ?? accents.highlight;
        return (
          <div key={key} className="mb-2 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-bg)] p-1.5">
            <div className="flex items-center gap-2">
              {asset && framing && request.kind !== 'icon' ? (
                <HexPreview asset={asset} kind={request.kind} framing={framing} fill={fill} size={40} />
              ) : (
                <Thumb asset={asset ?? standInThumb} label={request.slug} />
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate font-mono text-[11px] text-[var(--studio-ink)]">
                  {request.kind}__{request.slug}
                </div>
                <div className="truncate text-[10px] text-[var(--studio-ink-muted)]">
                  {asset
                    ? `from ${asset.name}`
                    : standInName
                      ? `showing the ${standInName} flag until the picture arrives`
                      : builtIn
                        ? 'using the built-in drawing until one is uploaded'
                        : 'missing — shows initials for now'}
                  {request.uses > 1 ? ` · ${request.uses} badges` : ''}
                </div>
                {!asset && suggestion ? (
                  <button type="button" className="mt-0.5 flex items-center gap-1 text-[10px] text-[var(--studio-accent)] hover:underline" onClick={() => accept(request.slug, suggestion)}>
                    <Check size={11} strokeWidth={2} /> Use {suggestion.name}?
                  </button>
                ) : null}
              </div>
              {asset && request.kind !== 'icon' ? (
                <button type="button" className="text-[10px] text-[var(--studio-accent)] hover:underline" onClick={() => setFramingOpen(open ? null : key)}>
                  {open ? 'Done' : 'Frame'}
                </button>
              ) : null}
              {asset ? (
                <button
                  type="button"
                  className="text-[var(--studio-ink-muted)] hover:text-[var(--studio-danger)]"
                  aria-label={`Remove ${asset.name}`}
                  title="Remove this picture (the badge falls back to an older upload, the flag or initials)"
                  onClick={() => remove(asset.id)}
                >
                  <Trash2 size={13} strokeWidth={2} />
                </button>
              ) : null}
            </div>
            {open && asset && framing ? (
              <div className="mt-2 border-t border-[var(--studio-border)] pt-2">
                <div className="mb-2 flex justify-center">
                  <HexPreview asset={asset} kind={request.kind} framing={framing} fill={fill} size={132} />
                </div>
                <SliderField label="Across" value={Math.round(framing.x * 100)} min={0} max={100} suffix="%" onChange={(value) => setFraming(asset, request.kind, { x: value / 100 })} />
                <SliderField label="Down" value={Math.round(framing.y * 100)} min={0} max={100} suffix="%" hint={request.kind === 'portrait' ? 'Which point stays in the middle; faces usually sit about a third of the way down.' : undefined} onChange={(value) => setFraming(asset, request.kind, { y: value / 100 })} />
                <SliderField label="Zoom" value={Math.round(framing.zoom * 100)} min={100} max={500} step={5} suffix="%" hint="For a wide or full-length photo, zoom in until the head and shoulders fill the badge." onChange={(value) => setFraming(asset, request.kind, { zoom: value / 100 })} />
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={smallButton} onClick={() => setFraming(asset, request.kind, null)}>
                    Reset framing
                  </button>
                  {request.kind === 'portrait' ? (
                    originals[asset.id] ? (
                      <button type="button" className={smallButton} onClick={() => undoCut(asset)}>
                        Put the background back
                      </button>
                    ) : (
                      <button type="button" className={smallButton} onClick={() => void cutOut(asset)}>
                        Remove plain background
                      </button>
                    )
                  ) : null}
                </div>
                {cutNote[asset.id] ? <p className="mt-2 text-[11px] leading-snug text-[var(--studio-ink-muted)]">{cutNote[asset.id]}</p> : null}
                <p className="mt-2 text-[10px] leading-snug text-[var(--studio-ink-muted)]">The framing is saved with the picture, so every badge that uses it, now and after a rebuild, looks the same.</p>
              </div>
            ) : null}
          </div>
        );
      })}

      {unassigned.length > 0 ? (
        <>
          <SubHeading>Unassigned uploads</SubHeading>
          <p className="mb-2 text-[11px] leading-snug text-[var(--studio-ink-muted)]">These names match no request. Rename the file, or put it in a badge here.</p>
          {unassigned.map((asset) => (
            <div key={asset.id} className="mb-2 flex items-center gap-2 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-bg)] p-1.5">
              <Thumb asset={asset} label={asset.name} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-mono text-[11px] text-[var(--studio-ink)]">{asset.name}</div>
                {report.length > 0 ? (
                  <select
                    className="mt-1 w-full bg-transparent text-[11px] text-[var(--studio-ink-muted)] outline-none"
                    value=""
                    aria-label={`Use ${asset.name} for`}
                    onChange={(event) => event.target.value && assign(asset.id, event.target.value)}
                  >
                    <option value="">Use for…</option>
                    {report.map(({ request }) => (
                      <option key={`${request.kind}:${request.slug}`} value={`${request.kind}:${request.slug}`}>
                        {request.kind}__{request.slug}
                      </option>
                    ))}
                  </select>
                ) : null}
              </div>
              <button type="button" className="text-[var(--studio-ink-muted)] hover:text-[var(--studio-danger)]" aria-label={`Remove ${asset.name}`} onClick={() => remove(asset.id)}>
                <Trash2 size={13} strokeWidth={2} />
              </button>
            </div>
          ))}
        </>
      ) : null}

      <SubHeading>Channel logo</SubHeading>
      <input
        ref={logoInput}
        type="file"
        accept={ACCEPT}
        className="hidden"
        onChange={(event) => {
          void importFiles(event.target.files, true);
          event.target.value = '';
        }}
      />
      <div className="mb-2 flex items-center gap-2">
        <Thumb asset={logo} label="Logo" />
        <div className="min-w-0 flex-1 text-[11px] text-[var(--studio-ink-muted)]">
          {logo ? logo.name : 'None yet. An upload named logo__… is used on its own.'}
        </div>
        <DropTarget accept={ACCEPT} disabled={busy} hint={false} onFiles={(files) => void importFiles(files, true)} label="Drop the logo">
          <button type="button" className={smallButton} disabled={busy} onClick={() => logoInput.current?.click()}>
            <Upload size={13} strokeWidth={2} />
            {logo ? 'Replace' : 'Logo'}
          </button>
        </DropTarget>
        {logo ? (
          <button type="button" className="text-[var(--studio-ink-muted)] hover:text-[var(--studio-danger)]" aria-label="Remove the logo" onClick={() => remove(logo.id)}>
            <Trash2 size={13} strokeWidth={2} />
          </button>
        ) : null}
      </div>
      {logo ? (
        <>
          <ToggleRow label="Show the logo" checked={watermark.enabled} onChange={(enabled) => setWatermark({ enabled })} />
          <SelectField
            label="Corner"
            value={watermark.corner}
            options={[
              { value: 'top-left', label: 'Top left' },
              { value: 'top-right', label: 'Top right' },
              { value: 'bottom-left', label: 'Bottom left' },
              { value: 'bottom-right', label: 'Bottom right' },
            ]}
            onChange={(corner) => setWatermark({ corner: corner as MapCorner })}
          />
          <SliderField label="Width" value={Math.round(watermark.width * 100)} min={2} max={25} suffix="%" onChange={(width) => setWatermark({ width: width / 100 })} />
          <SliderField label="Opacity" value={Math.round(watermark.opacity * 100)} min={10} max={100} suffix="%" onChange={(opacity) => setWatermark({ opacity: opacity / 100 })} />
        </>
      ) : null}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Badges and links by hand                                            */
/* ------------------------------------------------------------------ */

const KIND_OPTIONS = (Object.keys(BADGE_KIND_LABELS) as MapBadgeKind[]).map((value) => ({ value, label: BADGE_KIND_LABELS[value] }));

export const MapBadgesEditor: React.FC<{ project: MapProject }> = ({ project }) => {
  const { updateMapContent } = useWorkspace();
  const badges = project.content.badges ?? [];
  const accents = mapAccentsFor(project.content.style.paletteId, project.content.style.colors);
  const set = (list: MapBadge[]) => updateMapContent({ badges: list });
  const update = (id: string, patch: Partial<MapBadge>) => set(badges.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  const end = Math.max(0, project.canvas.durationInFrames - 30);

  return (
    <div>
      {badges.length === 0 ? <Notice>Badges hold a person's photo, a logo, a flag or an icon, with a black name plate. The story makes them from tags like [PORTRAIT:name].</Notice> : null}
      {badges.map((item, index) => {
        const asset = badgeAsset(item, project.assets, project.content);
        return (
          <ItemCard
            key={item.id}
            title={item.label || item.slug || `Badge ${index + 1}`}
            subtitle={`${BADGE_KIND_LABELS[item.kind]}${asset ? '' : ' · no picture yet'}`}
            enabled={item.enabled}
            onToggle={(enabled) => update(item.id, { enabled })}
            onRemove={() => set(badges.filter((entry) => entry.id !== item.id))}
            onDuplicate={() => set([...badges.slice(0, index + 1), { ...item, id: `${item.id}-copy-${Date.now().toString(36)}` }, ...badges.slice(index + 1)])}
            onMove={(direction) => set(moveItem(badges, index, direction))}
            isFirst={index === 0}
            isLast={index === badges.length - 1}
            defaultOpen={badges.length === 1}
          >
            <div className="grid grid-cols-2 gap-3">
              <SelectField label="Kind" value={item.kind} options={KIND_OPTIONS} onChange={(kind) => update(item.id, { kind: kind as MapBadgeKind })} />
              <TextField label="Picture name" value={item.slug} monospace onChange={(slug) => update(item.id, { slug: normalizeSlug(slug), assetId: null })} />
            </div>
            <TextField label="Plate text (empty for none)" value={item.label} onChange={(label) => update(item.id, { label })} />
            <PlaceFields heading="Place" place={item.place} onChange={(place) => update(item.id, { place })} />
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Nudge right (px)" value={item.offsetX} step={5} onChange={(offsetX) => update(item.id, { offsetX: finite(offsetX, 0) })} />
              <NumberField label="Nudge down (px)" value={item.offsetY} step={5} onChange={(offsetY) => update(item.id, { offsetY: finite(offsetY, 0) })} />
            </div>
            <SubHeading>Look</SubHeading>
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Size (px)" value={item.size} min={20} max={600} onChange={(size) => update(item.id, { size: Math.max(20, finite(size, 160)) })} />
              <SelectField
                label="Shape"
                value={String(item.sides)}
                options={[
                  { value: '6', label: 'Hexagon' },
                  { value: '7', label: 'Heptagon' },
                ]}
                onChange={(sides) => update(item.id, { sides: Number(sides) })}
              />
            </div>
            <SegmentedControl
              label="Side"
              value={item.side}
              options={[
                { value: 'a', label: 'A' },
                { value: 'b', label: 'B' },
                { value: 'c', label: 'C' },
                { value: 'neutral', label: 'None' },
              ]}
              onChange={(side) => {
                if (side === 'neutral') return update(item.id, { side });
                const color = sideColor(side, accents);
                update(item.id, { side, rimColor: item.kind === 'org' ? '#FFFFFF' : shade(color, -0.3), fillColor: color });
              }}
            />
            <div className="grid grid-cols-2 gap-3">
              <ColorField label="Rim" value={item.rimColor} onChange={(rimColor) => update(item.id, { rimColor })} />
              <ColorField label={item.kind === 'portrait' ? 'Tint' : 'Fill'} value={item.fillColor} onChange={(fillColor) => update(item.id, { fillColor })} />
            </div>
            {item.kind === 'portrait' ? (
              <SliderField label="Tint strength" value={Math.round(item.tint * 100)} min={0} max={70} suffix="%" onChange={(tint) => update(item.id, { tint: tint / 100 })} />
            ) : null}
            {item.kind === 'icon' ? <ColorField label="Icon colour" value={item.iconColor} onChange={(iconColor) => update(item.id, { iconColor })} /> : null}
            <ToggleRow label="Soft white halo behind" checked={item.halo} onChange={(halo) => update(item.id, { halo })} />
            {item.kind === 'portrait' || item.kind === 'org' ? (
              <>
                <ToggleRow label="Show the country's flag until the picture arrives" checked={item.flagFallback} onChange={(flagFallback) => update(item.id, { flagFallback })} />
                {item.flagFallback ? (
                  <TextField
                    label="Country for the flag (code or name)"
                    value={item.country ?? ''}
                    placeholder="e.g. KP or north-korea"
                    error={item.country && !flagIso(item.country) ? 'Not in the built-in flags: upload flag__' + normalizeSlug(item.country) + '.png' : null}
                    onChange={(value) => update(item.id, { country: value.trim() ? (value.trim().length === 2 ? value.trim().toUpperCase() : normalizeSlug(value)) : null })}
                  />
                ) : null}
              </>
            ) : null}
            <SubHeading>Motion</SubHeading>
            <SegmentedControl
              label="Comes in"
              value={item.entrance}
              options={[
                { value: 'pop', label: 'Pop' },
                { value: 'draw', label: 'Draw' },
                { value: 'drop', label: 'Drop' },
                { value: 'flip', label: 'Flip' },
              ]}
              onChange={(entrance) => update(item.id, { entrance })}
            />
            <SegmentedControl
              label="Plate"
              value={item.plateEntrance}
              options={[
                { value: 'slide', label: 'Slide' },
                { value: 'wipe', label: 'Wipe' },
                { value: 'type', label: 'Type' },
              ]}
              onChange={(plateEntrance) => update(item.id, { plateEntrance })}
            />
            <SegmentedControl
              label="Leaves"
              value={item.exit}
              options={[
                { value: 'shrink', label: 'Shrink' },
                { value: 'fade', label: 'Fade' },
                { value: 'flip', label: 'Flip' },
              ]}
              onChange={(exit) => update(item.id, { exit })}
            />
            <TimingFields timing={item.timing} onChange={(timing) => update(item.id, { timing })} durationLabel="Entrance duration" />
            <ExitFields exitFrame={item.exitFrame} exitDuration={item.exitDuration} suggestedFrame={end} onChange={(patch) => update(item.id, patch)} />
          </ItemCard>
        );
      })}
      <button
        type="button"
        className={cn(smallButton, 'w-full')}
        onClick={() => set([...badges, newBadge('portrait', 'new-person', { label: 'New place', lon: 0, lat: 0 }, { rimColor: accents.highlight, fillColor: accents.highlight })])}
      >
        <Plus size={13} strokeWidth={2} />
        Add a badge
      </button>
    </div>
  );
};

export const MapConnectorsEditor: React.FC<{ project: MapProject }> = ({ project }) => {
  const { updateMapContent } = useWorkspace();
  const connectors = project.content.connectors ?? [];
  const badges = project.content.badges ?? [];
  const set = (list: MapConnector[]) => updateMapContent({ connectors: list });
  const update = (id: string, patch: Partial<MapConnector>) => set(connectors.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  const options = badges.map((badge) => ({ value: badge.id, label: badge.label || badge.slug || badge.id }));
  const nameOf = (key: string) => {
    const badge = badges.find((entry) => entry.id === key || entry.slug === key);
    return badge ? badge.label || badge.slug : key;
  };

  return (
    <div>
      {connectors.length === 0 ? <Notice>Links join two badges: solid for a documented link, dashed for a reported or uncertain one.</Notice> : null}
      {connectors.map((item, index) => (
        <ItemCard
          key={item.id}
          title={`${nameOf(item.from)} → ${nameOf(item.to)}`}
          subtitle={item.dash === 'dashed' ? 'dashed' : 'solid'}
          enabled={item.enabled}
          onToggle={(enabled) => update(item.id, { enabled })}
          onRemove={() => set(connectors.filter((entry) => entry.id !== item.id))}
          onDuplicate={() => set([...connectors.slice(0, index + 1), { ...item, id: `${item.id}-copy-${Date.now().toString(36)}` }, ...connectors.slice(index + 1)])}
          onMove={(direction) => set(moveItem(connectors, index, direction))}
          isFirst={index === 0}
          isLast={index === connectors.length - 1}
        >
          <div className="grid grid-cols-2 gap-3">
            <SelectField label="From" value={badges.find((badge) => badge.id === item.from || badge.slug === item.from)?.id ?? ''} options={options} onChange={(from) => update(item.id, { from })} />
            <SelectField label="To" value={badges.find((badge) => badge.id === item.to || badge.slug === item.to)?.id ?? ''} options={options} onChange={(to) => update(item.id, { to })} />
          </div>
          <SegmentedControl
            label="Line"
            value={item.dash}
            options={[
              { value: 'solid', label: 'Solid (documented)' },
              { value: 'dashed', label: 'Dashed (reported)' },
            ]}
            onChange={(dash) => update(item.id, { dash })}
          />
          <div className="grid grid-cols-2 gap-3">
            <ColorField label="Colour" value={item.color} onChange={(color) => update(item.id, { color })} />
            <NumberField label="Width" value={item.width} min={0.5} max={30} step={0.5} onChange={(width) => update(item.id, { width: Math.max(0.5, finite(width, 3)) })} />
          </div>
          <SliderField label="Bow" value={Math.round(item.bend * 100)} min={-60} max={60} suffix="%" onChange={(bend) => update(item.id, { bend: bend / 100 })} />
          <ToggleRow label="Dot runs along while it draws" checked={item.dot} onChange={(dot) => update(item.id, { dot })} />
          <TimingFields timing={item.timing} onChange={(timing) => update(item.id, { timing })} durationLabel="Draw duration" />
          <ExitFields exitFrame={item.exitFrame} exitDuration={item.exitDuration} suggestedFrame={Math.max(0, project.canvas.durationInFrames - 30)} onChange={(patch) => update(item.id, patch)} />
        </ItemCard>
      ))}
      {badges.length >= 2 ? (
        <button
          type="button"
          className={cn(smallButton, 'w-full')}
          onClick={() => {
            const last = badges[badges.length - 1];
            set([...connectors, newConnector(badges[badges.length - 2].id, last.id, { color: last.rimColor })]);
          }}
        >
          <Plus size={13} strokeWidth={2} />
          Link the last two badges
        </button>
      ) : null}
    </div>
  );
};
