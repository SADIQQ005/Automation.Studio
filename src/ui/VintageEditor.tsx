import React, { useRef, useState } from 'react';
import { ImageDown, Upload } from 'lucide-react';
import { useWorkspace } from '../core/store';
import type { VintageAspect, VintageFilmRate, VintageFocusBox, VintageLook, VintageProject, VintageSourceLabel, VintageText, VintageTvFrame, VintageWatermark } from '../core/types';
import { importPictureFile } from '../core/picture/importImage';
import { importVideoFile } from '../core/vintage/importVideo';
import { VINTAGE_PRESETS, vintagePresetById } from '../core/vintage/presets';
import {
  VINTAGE_PLAYBACK_MAX,
  VINTAGE_PLAYBACK_MIN,
  defaultVintageFocusBox,
  defaultVintageSourceLabel,
  defaultVintageTvFrame,
  defaultVintageWatermark,
} from '../core/vintage/defaults';
import { importMotionAsset } from '../core/motion/importAsset';
import { parseAssetName, watermarkAsset } from '../core/map/badges';
import { vintageAsset, vintageVideoFrames } from '../core/vintage/validate';
import { renderStillFrame } from '../core/renderJob';
import { DropTarget, usePageDrop } from './FileDrop';
import { cn } from '../core/utils';
import { IssueList } from './IssueList';
import {
  ColorField,
  KeyValue,
  Notice,
  NumberField,
  SegmentedControl,
  SelectField,
  SliderField,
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

const percent = (value: number) => Math.round(value * 100);

/* ------------------------------------------------------------------ */
/* Left panel: the source                                              */
/* ------------------------------------------------------------------ */

export const VintageMaterial: React.FC<{ project: VintageProject }> = ({ project }) => {
  const { importVintageAsset, clearVintageAsset, updateVintageContent, updateVintageLook, updateVintage, setDurationInFrames, vintageIssues } = useWorkspace();
  const logoInput = useRef<HTMLInputElement | null>(null);
  const { content, canvas } = project;
  const imageInput = useRef<HTMLInputElement | null>(null);
  const videoInput = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const asset = vintageAsset(content, project.assets);
  const videoFrames = vintageVideoFrames(content, canvas.fps);

  const importImage = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBusy('Reading the image…');
    try {
      const result = await importPictureFile(file, canvas);
      if (!result.ok) setError(result.problem);
      else importVintageAsset(result.result.asset, 'image', null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : `${file.name} could not be read.`);
    } finally {
      setBusy(null);
    }
  };

  const importVideo = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBusy('Copying the video into the project… 0%');
    try {
      const result = await importVideoFile(file, (fraction) =>
        setBusy(`Copying the video into the project… ${Math.round(fraction * 100)}%`),
      );
      if (!result.ok) setError(result.problem);
      else importVintageAsset(result.result.asset, 'video', result.result.duration);
    } finally {
      setBusy(null);
    }
  };

  // An image or a video dropped anywhere on this page becomes the source to age.
  const dropSource = (files: File[]) => { const file = files[0]; if (/^video\/|\.(mp4|m4v|mov|webm)$/i.test(file.type || file.name) || /\.(mp4|m4v|mov|webm)$/i.test(file.name)) void importVideo(file); else void importImage(file); };
  const pageDrop = usePageDrop({ accept: 'image/png,image/jpeg,.png,.jpg,.jpeg,video/mp4,video/quicktime,video/webm,.mp4,.m4v,.mov,.webm', label: 'Drop an image or a video anywhere to age it', disabled: busy !== null, onFiles: dropSource });

  return (
    <div className="space-y-1">
      {pageDrop}
      <input ref={imageInput} type="file" accept="image/png,image/jpeg,.png,.jpg,.jpeg" className="hidden" onChange={(event) => { void importImage(event.target.files?.[0]); event.target.value = ''; }} />
      <input ref={videoInput} type="file" accept="video/mp4,video/quicktime,video/webm,.mp4,.m4v,.mov,.webm" className="hidden" onChange={(event) => { void importVideo(event.target.files?.[0]); event.target.value = ''; }} />
      <DropTarget accept="image/png,image/jpeg,.png,.jpg,.jpeg,video/mp4,video/quicktime,video/webm,.mp4,.m4v,.mov,.webm" disabled={busy !== null} onFiles={dropSource} label="Drop an image or a video">
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={button} disabled={busy !== null} onClick={() => imageInput.current?.click()}>
            <Upload size={13} strokeWidth={2} />
            Import image
          </button>
          <button type="button" className={button} disabled={busy !== null} onClick={() => videoInput.current?.click()}>
            <Upload size={13} strokeWidth={2} />
            Import video
          </button>
        </div>
      </DropTarget>
      {busy ? <Notice tone="pending">{busy}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}

      {asset ? (
        <div className="mt-3 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-bg)] px-2.5 py-2">
          <div className="truncate text-[12px] font-medium text-[var(--studio-ink)]">{asset.name}</div>
          <div className="text-[11px] text-[var(--studio-ink-muted)]">
            {content.sourceKind === 'video' ? 'Video' : 'Image'} · {asset.width}×{asset.height}
            {content.sourceKind === 'video' && content.videoDuration ? ` · ${content.videoDuration.toFixed(2)}s` : ''}
            {content.sourceKind === 'video' ? ` · stored in ${asset.relativePath}` : ' · embedded'}
          </div>
          <button type="button" className="mt-1 text-[11px] text-[var(--studio-ink-muted)] underline decoration-dotted hover:text-[var(--studio-danger)]" onClick={clearVintageAsset}>
            Remove
          </button>
        </div>
      ) : (
        <Notice>
          Import a photo or a video to turn into old film. Images are embedded in the project; videos
          are copied into this project’s <span className="font-mono">media/</span> folder.
        </Notice>
      )}

      <SubHeading>Frame</SubHeading>
      <SegmentedControl
        label="Picture shape"
        value={content.aspect}
        options={[
          { value: '4:3', label: '4:3 film' },
          { value: '1.37:1', label: '1.37 Academy' },
          { value: 'tv', label: 'Old TV' },
          { value: 'full', label: 'Full frame' },
        ]}
        onChange={(aspect) => updateVintageContent({ aspect: aspect as VintageAspect })}
      />
      <button
        type="button"
        className={cn(button, 'mb-3 w-full')}
        onClick={() => {
          const archival = vintagePresetById('archival-television');
          updateVintageContent({ aspect: 'tv', fit: 'cover', tv: { ...defaultVintageTvFrame(), ...(content.tv ?? {}) } });
          if (archival) updateVintageLook({ ...archival.look });
        }}
      >
        Archival TV: old-TV window with the broadcast look
      </button>
      {content.aspect === 'tv' ? <TvFrameFields tv={content.tv ?? defaultVintageTvFrame()} onChange={(patch) => updateVintageContent({ tv: { ...(content.tv ?? defaultVintageTvFrame()), ...patch } })} /> : null}
      <SegmentedControl
        label="Fit"
        value={content.fit}
        options={[
          { value: 'cover', label: 'Fill (crop)' },
          { value: 'contain', label: 'Show all' },
        ]}
        onChange={(fit) => updateVintageContent({ fit })}
      />
      {content.fit === 'contain' ? (
        <SegmentedControl
          label="Around the picture"
          value={content.fillBehind}
          options={[
            { value: 'blur', label: 'Blurred copy' },
            { value: 'black', label: 'Black' },
          ]}
          onChange={(fillBehind) => updateVintageContent({ fillBehind })}
        />
      ) : null}
      <button
        type="button"
        className={cn(button, 'mb-3 w-full')}
        onClick={() => {
          updateVintageContent({ aspect: 'full', fit: 'contain', fillBehind: 'blur' });
          updateVintageLook({ cornerRadius: 0, edgeSoftness: 0 });
        }}
      >
        Full screen, whole picture (no crop)
      </button>

      {content.sourceKind === 'video' ? (
        <>
          <SubHeading>Video</SubHeading>
          <NumberField
            label="Start from (seconds into the video)"
            value={content.trimStart}
            min={0}
            step={0.1}
            onChange={(trimStart) => updateVintageContent({ trimStart: Math.max(0, finite(trimStart, 0)) })}
          />
          <SliderField
            label="Playback speed"
            value={percent(content.playbackRate)}
            min={VINTAGE_PLAYBACK_MIN * 100}
            max={VINTAGE_PLAYBACK_MAX * 100}
            step={5}
            suffix="%"
            hint="Old silent films often look slightly fast; 110–125% gives that hurried feel."
            onChange={(value) => updateVintageContent({ playbackRate: value / 100 })}
          />
          <ToggleRow label="Keep the original sound" checked={content.keepAudio} onChange={(keepAudio) => updateVintageContent({ keepAudio })} />
          {content.keepAudio ? (
            <SliderField label="Volume" value={percent(content.volume)} min={0} max={200} suffix="%" onChange={(value) => updateVintageContent({ volume: value / 100 })} />
          ) : null}
          {videoFrames !== null ? (
            <>
              <KeyValue label="Usable length" value={`${(videoFrames / canvas.fps).toFixed(2)}s`} />
              <button type="button" className={cn(button, 'mt-2 w-full')} onClick={() => setDurationInFrames(videoFrames)}>
                Make the clip as long as the video
              </button>
            </>
          ) : null}
        </>
      ) : (
        <>
          <SubHeading>Camera on the still</SubHeading>
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Zoom at start" value={content.zoomStart} min={0.5} max={5} step={0.01} onChange={(zoomStart) => updateVintageContent({ zoomStart: finite(zoomStart, 1) })} />
            <NumberField label="Zoom at end" value={content.zoomEnd} min={0.5} max={5} step={0.01} onChange={(zoomEnd) => updateVintageContent({ zoomEnd: finite(zoomEnd, 1) })} />
          </div>
          <p className="-mt-1 mb-3 text-[11px] text-[var(--studio-ink-muted)]">Equal values hold still; 1 → 1.08 is a slow push in.</p>
        </>
      )}
      <SliderField label="Focus across" value={percent(content.focusX)} min={0} max={100} suffix="%" hint="Which part stays centred when cropping or zooming." onChange={(value) => updateVintageContent({ focusX: value / 100 })} />
      <SliderField label="Focus down" value={percent(content.focusY)} min={0} max={100} suffix="%" onChange={(value) => updateVintageContent({ focusY: value / 100 })} />

      <FocusBoxFields box={content.focusBox ?? defaultVintageFocusBox()} onChange={(patch) => updateVintageContent({ focusBox: { ...(content.focusBox ?? defaultVintageFocusBox()), ...patch } })} />

      <SubHeading>Source label</SubHeading>
      <SourceLabelFields label={content.sourceLabel ?? defaultVintageSourceLabel()} fps={canvas.fps} onChange={(patch) => updateVintageContent({ sourceLabel: { ...(content.sourceLabel ?? defaultVintageSourceLabel()), ...patch } })} />

      <SubHeading>Channel logo</SubHeading>
      <input
        ref={logoInput}
        type="file"
        accept=".png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          void importMotionAsset(file).then((result) => {
            if (!result.ok) return setError(result.problem);
            const asset = parseAssetName(result.asset.name).kind === 'logo' ? result.asset : { ...result.asset, name: `logo__${result.asset.name}` };
            // A new logo replaces the old one.
            updateVintage((current) => ({
              ...current,
              assets: [...current.assets.filter((entry) => parseAssetName(entry.name).kind !== 'logo' || entry.id === current.content.assetId), asset],
              content: { ...current.content, watermark: { ...(current.content.watermark ?? defaultVintageWatermark()), assetId: null } },
            }));
          });
        }}
      />
      <LogoFields
        logoName={watermarkAsset(project.assets, content.watermark ?? defaultVintageWatermark())?.name ?? null}
        watermark={content.watermark ?? defaultVintageWatermark()}
        onUpload={() => logoInput.current?.click()}
        onRemove={() => {
          const logo = watermarkAsset(project.assets, content.watermark ?? defaultVintageWatermark());
          if (!logo) return;
          updateVintage((current) => ({
            ...current,
            assets: current.assets.filter((entry) => entry.id !== logo.id),
            content: { ...current.content, watermark: { ...(current.content.watermark ?? defaultVintageWatermark()), assetId: null } },
          }));
        }}
        onChange={(patch) => updateVintageContent({ watermark: { ...(content.watermark ?? defaultVintageWatermark()), ...patch } })}
      />

      {vintageIssues && vintageIssues.length > 0 ? (
        <div className="pt-3">
          <IssueList issues={vintageIssues} limit={4} />
        </div>
      ) : null}
    </div>
  );
};

/** The old-television window: size, place, border, screen curve and how it comes on and goes off. */
const TvFrameFields: React.FC<{ tv: VintageTvFrame; onChange: (patch: Partial<VintageTvFrame>) => void }> = ({ tv, onChange }) => (
  <div className="mb-3 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-bg)] px-2.5 pt-2.5">
    <SliderField label="Window height" value={percent(tv.height)} min={50} max={100} suffix="%" onChange={(value) => onChange({ height: value / 100 })} />
    <SliderField label="Window width" value={Math.round(tv.ratio * 100)} min={100} max={180} suffix="% of height" onChange={(value) => onChange({ ratio: value / 100 })} />
    <SliderField label="Shift sideways" value={percent(tv.offsetX)} min={-20} max={20} suffix="%" onChange={(value) => onChange({ offsetX: value / 100 })} />
    <div className="grid grid-cols-2 gap-3">
      <ColorField label="Border" value={tv.borderColor} onChange={(borderColor) => onChange({ borderColor })} />
      <NumberField label="Border width" value={tv.borderWidth} min={0} max={20} step={0.5} onChange={(borderWidth) => onChange({ borderWidth: Math.max(0, finite(borderWidth, 2)) })} />
    </div>
    <SliderField label="Screen curve" value={percent(tv.curvature)} min={0} max={100} suffix="%" hint="Darker corners and a slight bulge, like the glass of a tube." onChange={(value) => onChange({ curvature: value / 100 })} />
    <SegmentedControl
      label="Comes on"
      value={tv.transitionIn}
      options={[
        { value: 'flicker', label: 'Flicker up' },
        { value: 'fade', label: 'Fade' },
      ]}
      onChange={(transitionIn) => onChange({ transitionIn })}
    />
    <SegmentedControl
      label="Goes off"
      value={tv.transitionOut}
      options={[
        { value: 'roll', label: 'Roll and flicker' },
        { value: 'fade', label: 'Fade' },
      ]}
      onChange={(transitionOut) => onChange({ transitionOut })}
    />
  </div>
);

/** A thin rounded box drawn on over a person or detail the narration names. */
const FocusBoxFields: React.FC<{ box: VintageFocusBox; onChange: (patch: Partial<VintageFocusBox>) => void }> = ({ box, onChange }) => (
  <>
    <SubHeading>Focus box</SubHeading>
    <ToggleRow label="Draw a box round a person or detail" checked={box.enabled} onChange={(enabled) => onChange({ enabled })} />
    {box.enabled ? (
      <>
        <div className="grid grid-cols-2 gap-3">
          <SliderField label="Left" value={percent(box.x)} min={0} max={95} suffix="%" onChange={(value) => onChange({ x: value / 100 })} />
          <SliderField label="Top" value={percent(box.y)} min={0} max={95} suffix="%" onChange={(value) => onChange({ y: value / 100 })} />
          <SliderField label="Width" value={percent(box.width)} min={2} max={100} suffix="%" onChange={(value) => onChange({ width: value / 100 })} />
          <SliderField label="Height" value={percent(box.height)} min={2} max={100} suffix="%" onChange={(value) => onChange({ height: value / 100 })} />
        </div>
        <ColorField label="Colour" value={box.color} onChange={(color) => onChange({ color })} />
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Draws on at frame" value={box.startFrame} min={0} onChange={(startFrame) => onChange({ startFrame: Math.max(0, Math.round(finite(startFrame, 0))) })} />
          <NumberField label="Drawing takes (frames)" value={box.drawFrames} min={0} onChange={(drawFrames) => onChange({ drawFrames: Math.max(0, Math.round(finite(drawFrames, 14))) })} />
        </div>
        <ToggleRow label="Fade it out" checked={box.endFrame !== null} onChange={(checked) => onChange({ endFrame: checked ? box.startFrame + 60 : null })} />
        {box.endFrame !== null ? (
          <NumberField label="Fades at frame" value={box.endFrame} min={0} onChange={(endFrame) => onChange({ endFrame: Math.max(0, Math.round(finite(endFrame, 0))) })} />
        ) : null}
      </>
    ) : null}
  </>
);

const SourceLabelFields: React.FC<{ label: VintageSourceLabel; fps: number; onChange: (patch: Partial<VintageSourceLabel>) => void }> = ({ label, fps, onChange }) => (
  <>
    <TextField label="Source (lower left; full credits go in the description)" value={label.text} placeholder="e.g. KCNA via AP, 1998" onChange={(text) => onChange({ text })} />
    {label.text.trim() ? (
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Shows at frame" value={label.startFrame} min={0} onChange={(startFrame) => onChange({ startFrame: Math.max(0, Math.round(finite(startFrame, 0))) })} />
        <NumberField
          label="For seconds (0 = keep)"
          value={label.holdFrames === null ? 0 : Math.round((label.holdFrames / fps) * 10) / 10}
          min={0}
          step={0.5}
          onChange={(seconds) => onChange({ holdFrames: seconds > 0 ? Math.round(finite(seconds, 4) * fps) : null })}
        />
      </div>
    ) : null}
  </>
);

const LogoFields: React.FC<{
  logoName: string | null;
  watermark: VintageWatermark;
  onUpload: () => void;
  onRemove: () => void;
  onChange: (patch: Partial<VintageWatermark>) => void;
}> = ({ logoName, watermark, onUpload, onRemove, onChange }) => (
  <>
    <div className="mb-2 flex items-center gap-2">
      <div className="min-w-0 flex-1 truncate text-[11px] text-[var(--studio-ink-muted)]">{logoName ?? 'None yet. An upload named logo__… is used on its own.'}</div>
      <button type="button" className={button} onClick={onUpload}>
        <Upload size={13} strokeWidth={2} />
        {logoName ? 'Replace' : 'Logo'}
      </button>
      {logoName ? (
        <button type="button" className="text-[11px] text-[var(--studio-ink-muted)] underline decoration-dotted hover:text-[var(--studio-danger)]" onClick={onRemove}>
          Remove
        </button>
      ) : null}
    </div>
    {logoName ? (
      <>
        <ToggleRow label="Show the logo top left" checked={watermark.enabled} onChange={(enabled) => onChange({ enabled })} />
        <SliderField label="Width" value={percent(watermark.width)} min={2} max={25} suffix="%" onChange={(value) => onChange({ width: value / 100 })} />
        <SliderField label="Opacity" value={percent(watermark.opacity)} min={10} max={100} suffix="%" onChange={(value) => onChange({ opacity: value / 100 })} />
      </>
    ) : null}
  </>
);

/* ------------------------------------------------------------------ */
/* Right panel: the look and the fades                                 */
/* ------------------------------------------------------------------ */

const FILM_RATES: { value: string; label: string }[] = [
  { value: '0', label: 'Smooth (every frame)' },
  { value: '24', label: '24 fps — sound era' },
  { value: '18', label: '18 fps — late silent' },
  { value: '16', label: '16 fps — early silent' },
  { value: '12', label: '12 fps — hand-cranked' },
];

export const VintageLookPanel: React.FC<{ project: VintageProject }> = ({ project }) => {
  const { updateVintageLook } = useWorkspace();
  const look = project.content.look;
  const set = (patch: Partial<VintageLook>) => updateVintageLook(patch);
  const preset = vintagePresetById(look.presetId);

  return (
    <div>
      <SelectField
        label="Preset"
        value={preset ? look.presetId : 'custom'}
        options={[...VINTAGE_PRESETS.map((entry) => ({ value: entry.id, label: entry.name })), { value: 'custom', label: 'Custom' }]}
        onChange={(id) => {
          const chosen = vintagePresetById(id);
          if (chosen) updateVintageLook({ ...chosen.look });
        }}
      />
      <p className="-mt-1 mb-3 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
        {preset ? preset.description : 'Your own settings. Pick a preset to start again from one.'}
      </p>

      <SubHeading>Tone</SubHeading>
      <SliderField label="Black and white" value={percent(look.monochrome)} min={0} max={100} suffix="%" hint="100% removes all colour; lower keeps a hint of it." onChange={(value) => set({ monochrome: value / 100 })} />
      <ColorField label="Tint colour" value={look.tintColor} onChange={(tintColor) => set({ tintColor })} />
      <SliderField label="Tint strength" value={percent(look.tintStrength)} min={0} max={100} suffix="%" hint="0% is neutral grey; a brown tint at 30–60% gives sepia." onChange={(value) => set({ tintStrength: value / 100 })} />
      <SliderField label="Brightness" value={percent(look.brightness)} min={30} max={200} suffix="%" onChange={(value) => set({ brightness: value / 100 })} />
      <SliderField label="Contrast" value={percent(look.contrast)} min={30} max={250} suffix="%" onChange={(value) => set({ contrast: value / 100 })} />
      <SliderField label="Faded blacks" value={percent(look.fade)} min={0} max={100} suffix="%" hint="Lifts the darkest parts towards grey, like old print stock." onChange={(value) => set({ fade: value / 100 })} />
      <SliderField label="Softness" value={look.blur} min={0} max={6} step={0.1} suffix="px" onChange={(blur) => set({ blur })} />

      <SubHeading>Shadow box</SubHeading>
      <SegmentedControl
        label="Shape"
        value={look.vignetteShape}
        options={[
          { value: 'box', label: 'Box (film gate)' },
          { value: 'oval', label: 'Oval' },
        ]}
        onChange={(vignetteShape) => set({ vignetteShape })}
      />
      <SliderField label="Darkness" value={percent(look.vignetteAmount)} min={0} max={100} suffix="%" onChange={(value) => set({ vignetteAmount: value / 100 })} />
      <SliderField label="Reach into the picture" value={percent(look.vignetteSize)} min={0} max={100} suffix="%" onChange={(value) => set({ vignetteSize: value / 100 })} />
      <SliderField label="Fade softness" value={percent(look.vignetteSoftness)} min={0} max={100} suffix="%" onChange={(value) => set({ vignetteSoftness: value / 100 })} />
      <NumberField label="Rounded corners (px)" value={look.cornerRadius} min={0} max={400} onChange={(cornerRadius) => set({ cornerRadius: Math.max(0, finite(cornerRadius, 0)) })} />
      <SliderField label="Soft edges" value={look.edgeSoftness} min={0} max={150} suffix="px" hint="Feathers the picture's edges into the black so nothing looks cut out. 0 keeps a hard edge." onChange={(edgeSoftness) => set({ edgeSoftness })} />

      <SubHeading>Film</SubHeading>
      <SliderField label="Grain" value={percent(look.grainAmount)} min={0} max={100} suffix="%" onChange={(value) => set({ grainAmount: value / 100 })} />
      <SliderField label="Grain size" value={look.grainSize} min={0.5} max={3} step={0.1} onChange={(grainSize) => set({ grainSize })} />
      <SliderField label="Flicker" value={percent(look.flicker)} min={0} max={100} suffix="%" hint="Unsteady exposure from frame to frame." onChange={(value) => set({ flicker: value / 100 })} />
      <SliderField label="Gate weave" value={look.weave} min={0} max={10} step={0.1} suffix="px" hint="The picture wandering slightly in the projector." onChange={(weave) => set({ weave })} />
      <SliderField label="Scratches" value={percent(look.scratches)} min={0} max={100} suffix="%" onChange={(value) => set({ scratches: value / 100 })} />
      <SliderField label="Dust and hairs" value={percent(look.dust)} min={0} max={100} suffix="%" onChange={(value) => set({ dust: value / 100 })} />
      <SelectField
        label="Film speed"
        value={String(look.filmRate)}
        options={FILM_RATES}
        onChange={(value) => set({ filmRate: Number(value) as VintageFilmRate })}
      />
      <p className="-mt-1 mb-1 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
        Lower film speeds hold each picture for a few frames, giving the jerky motion of early projectors.
      </p>
    </div>
  );
};

export const VintageTitlePanel: React.FC<{ project: VintageProject }> = ({ project }) => {
  const { updateVintageContent } = useWorkspace();
  const text = project.content.text;
  const set = (patch: Partial<VintageText>) => updateVintageContent({ text: { ...text, ...patch } });

  return (
    <div>
      <ToggleRow label="Show title" checked={text.show} onChange={(show) => set({ show })} />
      {text.show ? (
        <>
          <TextField label="Title" value={text.text} onChange={(value) => set({ text: value })} />
          <TextField label="Second line (leave empty for none)" value={text.subtext} onChange={(subtext) => set({ subtext })} />
          <SegmentedControl
            label="Position"
            value={text.position}
            options={[
              { value: 'top', label: 'Top' },
              { value: 'bottom', label: 'Bottom' },
            ]}
            onChange={(position) => set({ position })}
          />
          <SegmentedControl
            label="Typeface"
            value={text.font}
            options={[
              { value: 'serif', label: 'Classic serif' },
              { value: 'sans', label: 'Plain sans' },
            ]}
            onChange={(font) => set({ font })}
          />
          <SegmentedControl
            label="Decoration"
            value={text.frame}
            options={[
              { value: 'none', label: 'None' },
              { value: 'lines', label: 'Lines' },
              { value: 'box', label: 'Box' },
            ]}
            onChange={(frame) => set({ frame })}
          />
          <SegmentedControl
            label="Backing"
            value={text.backing}
            options={[
              { value: 'none', label: 'None' },
              { value: 'shade', label: 'Soft shade' },
              { value: 'band', label: 'Dark band' },
            ]}
            onChange={(backing) => set({ backing })}
          />
          {text.backing !== 'none' ? (
            <SliderField label="Backing darkness" value={percent(text.backingOpacity)} min={0} max={100} suffix="%" hint="Keeps the title readable over bright footage." onChange={(value) => set({ backingOpacity: value / 100 })} />
          ) : null}
          <ColorField label="Colour" value={text.color} onChange={(color) => set({ color })} />
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Title size (px)" value={text.size} min={8} max={400} onChange={(size) => set({ size: Math.max(8, finite(size, 58)) })} />
            <NumberField label="Second line size (px)" value={text.subSize} min={6} max={300} onChange={(subSize) => set({ subSize: Math.max(6, finite(subSize, 30)) })} />
            <NumberField label="Distance from edge (px)" value={text.margin} min={0} max={1000} onChange={(margin) => set({ margin: Math.max(0, finite(margin, 70)) })} />
          </div>
          <SliderField label="Letter spacing" value={percent(text.letterSpacing)} min={0} max={60} suffix="%" onChange={(value) => set({ letterSpacing: value / 100 })} />
          <ToggleRow label="Capital letters" checked={text.uppercase} onChange={(uppercase) => set({ uppercase })} />
          <ToggleRow label="Printed on the film" checked={text.onFilm} onChange={(onFilm) => set({ onFilm })} />
          <p className="-mt-1 mb-3 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
            On: the title shakes, flickers and gets grain with the picture. Off: it sits steady on top.
          </p>

          <SubHeading>Timing</SubHeading>
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Appears at frame" value={text.startFrame} min={0} onChange={(value) => set({ startFrame: Math.max(0, Math.round(finite(value, 0))) })} />
            <NumberField label="Fade length (frames)" value={text.fadeFrames} min={0} onChange={(value) => set({ fadeFrames: Math.max(0, Math.round(finite(value, 0))) })} />
          </div>
          <ToggleRow
            label="Fade the title out"
            checked={text.endFrame !== null}
            onChange={(on) => set({ endFrame: on ? Math.max(text.startFrame + text.fadeFrames + 1, project.canvas.durationInFrames - 30) : null })}
          />
          {text.endFrame !== null ? (
            <NumberField label="Starts fading out at frame" value={text.endFrame} min={0} onChange={(value) => set({ endFrame: Math.max(0, Math.round(finite(value, 0))) })} />
          ) : null}
        </>
      ) : null}
    </div>
  );
};

export const VintageAnimationPanel: React.FC<{ project: VintageProject }> = ({ project }) => {
  const { setVintageAnimation } = useWorkspace();
  const { animation } = project;
  return (
    <div className="grid grid-cols-2 gap-3">
      <NumberField label="Fade up from black (frames)" value={animation.fadeInFrames} min={0} onChange={(value) => setVintageAnimation({ fadeInFrames: Math.max(0, Math.round(finite(value, 0))) })} />
      <NumberField label="Fade down to black (frames)" value={animation.fadeOutFrames} min={0} onChange={(value) => setVintageAnimation({ fadeOutFrames: Math.max(0, Math.round(finite(value, 0))) })} />
    </div>
  );
};

/** Saves one frame as a PNG through the local render server — the still version of a converted photo. */
export const VintageStillExport: React.FC<{ project: VintageProject; disabled: boolean }> = ({ project, disabled }) => {
  const [frame, setFrame] = useState(() => Math.floor(project.canvas.durationInFrames / 2));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setResult(await renderStillFrame(project, frame));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-3 space-y-2 border-t border-dashed border-[var(--studio-border)] pt-3">
      <NumberField
        label="Frame to save as an image"
        value={frame}
        min={0}
        max={project.canvas.durationInFrames - 1}
        hint="Grain, scratches and dust change every frame, so different frames give slightly different prints."
        onChange={(value) => setFrame(Math.max(0, Math.min(project.canvas.durationInFrames - 1, Math.round(finite(value, 0)))))}
      />
      <button type="button" className={cn(button, 'w-full')} disabled={disabled || busy} onClick={() => void save()}>
        <ImageDown size={13} strokeWidth={2} />
        {busy ? 'Saving…' : 'Save this frame as PNG'}
      </button>
      {result ? <Notice>Saved {result} (opened in Finder).</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  );
};
