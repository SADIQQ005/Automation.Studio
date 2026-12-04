import React, { useRef, useState } from 'react';
import { ArrowLeftRight, Crosshair, Shuffle, Upload } from 'lucide-react';
import { useWorkspace } from '../core/store';
import type {
  AssetRef,
  MatchCutFinish,
  MatchCutProject,
  MatchCutRamp,
  MatchCutShot,
  MatchCutStyle,
  MatchCutTexture,
  MatchCutTransition,
  MatchCutWords,
  WordHighlightStyle,
} from '../core/types';
import { importPictureFile } from '../core/picture/importImage';
import { importVideoFile } from '../core/vintage/importVideo';
import { mediaUrl } from '../core/vintage/media';
import { MATCH_CUT_LIMITS, MATCH_CUT_PRESETS, defaultMatchCutShot, matchCutPresetById } from '../core/matchcut/defaults';
import { cutWindow, fitRect, rampAt, rampMidpoint } from '../core/matchcut/transition';
import { shotAsset, validateMatchCut } from '../core/matchcut/validate';
import { DropTarget } from './FileDrop';
import { cn } from '../core/utils';
import { ColorField, Notice, NumberField, SegmentedControl, SliderField, TextAreaField, TextField, ToggleRow } from './primitives';
import { cardStarts, customMatches } from '../core/matchcut/words';

const finite = (value: number, fallback: number) => (Number.isFinite(value) ? value : fallback);
const round2 = (value: number) => Math.round(value * 100) / 100;

const button =
  'flex items-center justify-center gap-1.5 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 py-2 text-[12px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)] disabled:opacity-50';

const SubHeading: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="mb-2 mt-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--studio-ink-muted)] first:mt-0">
    {children}
  </div>
);

type Side = 'shotA' | 'shotB';

/* ------------------------------------------------------------------ */
/* Left panel: the two shots                                           */
/* ------------------------------------------------------------------ */

/** The shot's picture, which you click or drag on to place the matching point. */
const AnchorPicker: React.FC<{
  shot: MatchCutShot;
  asset: AssetRef | null;
  canvas: { width: number; height: number };
  onPick: (x: number, y: number) => void;
}> = ({ shot, asset, canvas, onPick }) => {
  const [dragging, setDragging] = useState(false);
  const mediaW = asset?.width ?? canvas.width;
  const mediaH = asset?.height ?? canvas.height;
  // The ring is the matching thing's size, shown at the scale of the picture as it sits in the frame.
  const rect = fitRect(shot.fit, canvas, mediaW, mediaH);
  const ringPercentOfHeight = ((shot.anchorSize * canvas.height) / rect.height) * 100;

  const pick = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
    const y = Math.max(0, Math.min(1, (event.clientY - box.top) / box.height));
    onPick(round2(x), round2(y));
  };

  let picture: React.ReactNode = null;
  if (asset && shot.kind === 'image' && asset.dataUrl) {
    picture = <img src={asset.dataUrl} alt="" draggable={false} className="block h-full w-full object-fill" />;
  } else if (asset && shot.kind === 'video') {
    const src = mediaUrl(asset.relativePath);
    picture = src ? (
      <video
        src={`${src}#t=${shot.trimStart.toFixed(2)}`}
        muted
        preload="metadata"
        playsInline
        className="block h-full w-full object-fill"
      />
    ) : null;
  }

  return (
    <div
      className="relative w-full cursor-crosshair select-none overflow-hidden rounded-sm border border-[var(--studio-border)] bg-[#141414]"
      style={{ aspectRatio: `${mediaW} / ${mediaH}`, maxHeight: 220 }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        setDragging(true);
        pick(event);
      }}
      onPointerMove={(event) => {
        if (dragging) pick(event);
      }}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
    >
      {picture ?? (
        <div className="flex h-full w-full items-center justify-center text-[11px] text-[#9A948C]">No picture yet</div>
      )}
      <div
        className="pointer-events-none absolute rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.6)]"
        style={{
          left: `${shot.anchorX * 100}%`,
          top: `${shot.anchorY * 100}%`,
          height: `${ringPercentOfHeight}%`,
          aspectRatio: '1 / 1',
          transform: `translate(-50%, -50%) rotate(${shot.rotation}deg)`,
        }}
      >
        <div className="absolute left-1/2 top-0 h-1/4 w-[2px] -translate-x-1/2 bg-white" />
      </div>
      <div
        className="pointer-events-none absolute h-2 w-2 rounded-full bg-[var(--studio-accent)] ring-2 ring-white"
        style={{ left: `${shot.anchorX * 100}%`, top: `${shot.anchorY * 100}%`, transform: 'translate(-50%, -50%)' }}
      />
    </div>
  );
};

const ShotCard: React.FC<{ project: MatchCutProject; side: Side; title: string; note: string }> = ({ project, side, title, note }) => {
  const { updateMatchCut } = useWorkspace();
  const imageInput = useRef<HTMLInputElement | null>(null);
  const videoInput = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shot = project.content[side];
  const asset = shotAsset(shot, project.assets);

  const setShot = (patch: Partial<MatchCutShot>) =>
    updateMatchCut((current) => ({ ...current, content: { ...current.content, [side]: { ...current.content[side], ...patch } } }));

  const attachAsset = (next: AssetRef, kind: 'image' | 'video', videoDuration: number | null) =>
    updateMatchCut((current) => {
      const previous = current.content[side].assetId;
      const other = current.content[side === 'shotA' ? 'shotB' : 'shotA'].assetId;
      // Keep a file the other shot still uses.
      const keep = (entry: AssetRef) => entry.id !== next.id && (entry.id !== previous || entry.id === other);
      return {
        ...current,
        assets: [...current.assets.filter(keep), next],
        content: {
          ...current.content,
          [side]: { ...current.content[side], kind, assetId: next.id, videoDuration, trimStart: 0 },
        },
      };
    });

  const importImage = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBusy('Reading the image…');
    try {
      const result = await importPictureFile(file, project.canvas);
      if (!result.ok) setError(result.problem);
      else attachAsset(result.result.asset, 'image', null);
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
      const result = await importVideoFile(file, (fraction) => setBusy(`Copying the video into the project… ${Math.round(fraction * 100)}%`));
      if (!result.ok) setError(result.problem);
      else attachAsset(result.result.asset, 'video', result.result.duration);
    } finally {
      setBusy(null);
    }
  };

  const remove = () =>
    updateMatchCut((current) => {
      const previous = current.content[side].assetId;
      const other = current.content[side === 'shotA' ? 'shotB' : 'shotA'].assetId;
      return {
        ...current,
        assets: current.assets.filter((entry) => entry.id !== previous || entry.id === other),
        content: { ...current.content, [side]: { ...current.content[side], assetId: null, videoDuration: null, kind: 'image' } },
      };
    });

  return (
    <div className="mb-5 last:mb-0">
      <div className="mb-1 flex items-baseline justify-between">
        <span className="text-[12px] font-semibold text-[var(--studio-ink)]">{title}</span>
        <span className="text-[10px] uppercase tracking-[0.12em] text-[var(--studio-ink-muted)]">{asset ? (shot.kind === 'video' ? 'Video' : 'Image') : 'Empty'}</span>
      </div>
      <p className="mb-2 text-[11px] leading-snug text-[var(--studio-ink-muted)]">{note}</p>
      <input ref={imageInput} type="file" accept="image/png,image/jpeg,.png,.jpg,.jpeg" className="hidden" onChange={(event) => { void importImage(event.target.files?.[0]); event.target.value = ''; }} />
      <input ref={videoInput} type="file" accept="video/mp4,video/quicktime,video/webm,.mp4,.m4v,.mov,.webm" className="hidden" onChange={(event) => { void importVideo(event.target.files?.[0]); event.target.value = ''; }} />
      <DropTarget accept="image/png,image/jpeg,.png,.jpg,.jpeg,video/mp4,video/quicktime,video/webm,.mp4,.m4v,.mov,.webm" disabled={busy !== null} onFiles={(files) => { const file = files[0]; if (/^video\/|\.(mp4|m4v|mov|webm)$/i.test(file.type || file.name) || /\.(mp4|m4v|mov|webm)$/i.test(file.name)) void importVideo(file); else void importImage(file); }} label={`Drop the image or video for ${title.toLowerCase()}`} className="mb-2">
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={button} disabled={busy !== null} onClick={() => imageInput.current?.click()}>
            <Upload size={13} strokeWidth={2} /> Image
          </button>
          <button type="button" className={button} disabled={busy !== null} onClick={() => videoInput.current?.click()}>
            <Upload size={13} strokeWidth={2} /> Video
          </button>
        </div>
      </DropTarget>
      {busy ? <Notice tone="pending">{busy}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}

      <AnchorPicker shot={shot} asset={asset} canvas={project.canvas} onPick={(anchorX, anchorY) => setShot({ anchorX, anchorY })} />
      <p className="mb-2 mt-1 flex items-center gap-1 text-[11px] text-[var(--studio-ink-muted)]">
        <Crosshair size={11} strokeWidth={2} /> Click or drag on the picture to put the ring on the thing that matches.
      </p>
      {asset ? (
        <div className="mb-2 flex items-center justify-between text-[11px] text-[var(--studio-ink-muted)]">
          <span className="truncate">
            {asset.name}
            {shot.kind === 'video' && shot.videoDuration ? ` · ${shot.videoDuration.toFixed(2)}s` : ''}
          </span>
          <button type="button" className="ml-2 shrink-0 underline decoration-dotted hover:text-[var(--studio-danger)]" onClick={remove}>
            Remove
          </button>
        </div>
      ) : null}

      <SliderField label="Size of the matching thing" value={Math.round(shot.anchorSize * 100)} min={2} max={120} suffix="% of height" onChange={(value) => setShot({ anchorSize: value / 100 })} />
      <SliderField label="Turn to line up" value={shot.rotation} min={-180} max={180} suffix="°" onChange={(rotation) => setShot({ rotation })} />
      <SliderField
        label="Drift while held"
        value={Math.round((shot.drift - 1) * 100)}
        min={-20}
        max={30}
        suffix="%"
        hint={side === 'shotA' ? 'A slow push in (or pull out) before the move starts.' : 'A slow push in (or pull out) after the move lands.'}
        onChange={(value) => setShot({ drift: 1 + value / 100 })}
      />
      <SegmentedControl
        label="Fit"
        value={shot.fit}
        options={[
          { value: 'cover', label: 'Fill (crop)' },
          { value: 'contain', label: 'Show all' },
        ]}
        onChange={(fit) => setShot({ fit })}
      />
      {shot.kind === 'video' && asset ? (
        <NumberField
          label="Start the video at (s)"
          value={shot.trimStart}
          min={0}
          max={shot.videoDuration ?? undefined}
          step={0.1}
          onChange={(value) => setShot({ trimStart: Math.max(0, Math.min(shot.videoDuration ?? 9999, finite(value, 0))) })}
        />
      ) : null}
    </div>
  );
};

const ShotsMaterial: React.FC<{ project: MatchCutProject }> = ({ project }) => {
  const { updateMatchCut } = useWorkspace();
  const issues = validateMatchCut({ content: project.content, canvas: project.canvas, assets: project.assets });
  return (
    <div>
      <p className="mb-3 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
        A match cut joins two shots on something they share — a shape, a position, a movement. Put the ring on the matching thing in each
        shot and size it; at the cut both are drawn in the same place at the same size.
      </p>
      <ShotCard project={project} side="shotA" title="Shot A — before the cut" note="The shot you start on." />
      <button
        type="button"
        className={cn(button, 'mb-5 w-full')}
        onClick={() =>
          updateMatchCut((current) => ({
            ...current,
            content: { ...current.content, shotA: current.content.shotB, shotB: current.content.shotA },
          }))
        }
      >
        <ArrowLeftRight size={13} strokeWidth={2} /> Swap the shots
      </button>
      <ShotCard project={project} side="shotB" title="Shot B — after the cut" note="The shot you land on." />
      {issues.length > 0 ? (
        <div className="mt-4 space-y-2">
          {issues.map((issue) => (
            <Notice key={issue.code} tone={issue.severity === 'error' ? 'error' : 'info'}>
              {issue.message}
              {issue.hint ? <span className="block opacity-80">{issue.hint}</span> : null}
            </Notice>
          ))}
        </div>
      ) : null}
      <button
        type="button"
        className="mt-3 text-[11px] text-[var(--studio-ink-muted)] underline decoration-dotted"
        onClick={() =>
          updateMatchCut((current) => ({
            ...current,
            content: {
              ...current.content,
              shotA: { ...defaultMatchCutShot(), kind: current.content.shotA.kind, assetId: current.content.shotA.assetId, videoDuration: current.content.shotA.videoDuration },
              shotB: { ...defaultMatchCutShot(), kind: current.content.shotB.kind, assetId: current.content.shotB.assetId, videoDuration: current.content.shotB.videoDuration },
            },
          }))
        }
      >
        Reset both matching points
      </button>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Right panel: the move                                               */
/* ------------------------------------------------------------------ */

const RAMP_OPTIONS: { value: MatchCutRamp; label: string; note: string }[] = [
  { value: 'slow-fast', label: 'Slow → fast', note: 'Eases away and accelerates into the cut, landing hard.' },
  { value: 'fast-slow', label: 'Fast → slow', note: 'Bursts off the first shot and glides gently into the second.' },
  { value: 'slow-fast-slow', label: 'Slow → fast → slow', note: 'Eases in, is fastest exactly on the cut, eases out.' },
  { value: 'even', label: 'Even', note: 'The same speed all the way through.' },
];

/** A small drawing of the speed ramp, with the cut marked. */
const RampPreview: React.FC<{ ramp: MatchCutRamp; strength: number }> = ({ ramp, strength }) => {
  const width = 260;
  const height = 56;
  const points = Array.from({ length: 41 }, (_, index) => {
    const p = index / 40;
    const h = 0.01;
    const speed = (rampAt(ramp, strength, Math.min(1, p + h)) - rampAt(ramp, strength, Math.max(0, p - h))) / (Math.min(1, p + h) - Math.max(0, p - h));
    return { x: p * width, speed };
  });
  const peak = Math.max(...points.map((point) => point.speed), 1);
  const path = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)},${(height - 4 - (point.speed / peak) * (height - 10)).toFixed(1)}`).join(' ');
  const cutX = rampMidpoint(ramp, strength) * width;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="mb-1 w-full" role="img" aria-label="Speed through the move">
      <line x1={0} y1={height - 4} x2={width} y2={height - 4} stroke="var(--studio-border)" />
      <path d={`${path} L${width},${height - 4} L0,${height - 4} Z`} fill="var(--studio-accent)" opacity={0.15} />
      <path d={path} fill="none" stroke="var(--studio-accent)" strokeWidth={2} />
      <line x1={cutX} y1={2} x2={cutX} y2={height - 4} stroke="var(--studio-ink)" strokeDasharray="3 3" />
      <text x={Math.min(width - 22, cutX + 4)} y={11} fontSize={10} fill="var(--studio-ink-muted)">
        cut
      </text>
    </svg>
  );
};

const ShotsMovePanel: React.FC<{ project: MatchCutProject }> = ({ project }) => {
  const { updateMatchCut } = useWorkspace();
  const { transition } = project.content;
  const { animation, canvas } = project;
  const clipSeconds = canvas.durationInFrames / canvas.fps;
  const win = cutWindow(project.content);

  const setMove = (patch: Partial<MatchCutTransition>) =>
    updateMatchCut((current) => ({ ...current, content: { ...current.content, transition: { ...current.content.transition, ...patch } } }));

  const applyPreset = (id: string) => {
    const preset = matchCutPresetById(id);
    if (!preset) return;
    updateMatchCut((current) => ({
      ...current,
      content: {
        ...current.content,
        transition: { ...current.content.transition, ...preset.transition, style: preset.style },
        finish: preset.finish(),
      },
    }));
  };

  const intensityLabel =
    transition.style === 'whip'
      ? 'Smear length'
      : transition.style === 'dissolve'
        ? 'Push at the cut'
        : transition.style === 'iris'
          ? 'Push into the shape'
          : 'Zoom at the cut';

  return (
    <div>
      <SubHeading>Presets</SubHeading>
      <div className="mb-3 grid grid-cols-2 gap-1.5">
        {MATCH_CUT_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            title={preset.description}
            onClick={() => applyPreset(preset.id)}
            className={cn(
              'rounded-sm border px-2 py-1.5 text-left text-[11px] transition-colors',
              project.content.finish.presetId === preset.id
                ? 'border-[var(--studio-accent)] text-[var(--studio-ink)]'
                : 'border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]',
            )}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <SubHeading>The move</SubHeading>
      <SegmentedControl<MatchCutStyle>
        label="Style"
        value={transition.style}
        options={[
          { value: 'zoom', label: 'Zoom' },
          { value: 'whip', label: 'Whip' },
          { value: 'spin', label: 'Spin' },
          { value: 'iris', label: 'Iris' },
          { value: 'dissolve', label: 'Dissolve' },
        ]}
        onChange={(style) => setMove({ style })}
      />
      <div className="grid grid-cols-2 gap-x-3">
        <NumberField
          label="Cut at (s)"
          value={transition.cutAt}
          min={0.1}
          max={round2(clipSeconds - 0.1)}
          step={0.05}
          onChange={(value) => setMove({ cutAt: Math.max(0.05, Math.min(clipSeconds - 0.05, finite(value, transition.cutAt))) })}
        />
        <NumberField
          label="Move length (s)"
          value={transition.duration}
          min={MATCH_CUT_LIMITS.durationMin}
          max={MATCH_CUT_LIMITS.durationMax}
          step={0.05}
          onChange={(value) =>
            setMove({ duration: Math.max(MATCH_CUT_LIMITS.durationMin, Math.min(MATCH_CUT_LIMITS.durationMax, finite(value, transition.duration))) })
          }
        />
      </div>
      <p className="-mt-1 mb-3 text-[11px] text-[var(--studio-ink-muted)]">
        The move runs {Math.max(0, win.start).toFixed(2)}s → {Math.min(clipSeconds, win.end).toFixed(2)}s of a {clipSeconds.toFixed(2)}s clip.
      </p>

      <SubHeading>Speed ramp</SubHeading>
      <div className="mb-2 grid grid-cols-2 gap-1.5">
        {RAMP_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setMove({ ramp: option.value })}
            className={cn(
              'rounded-sm border px-2 py-1.5 text-[11px] transition-colors',
              transition.ramp === option.value
                ? 'border-[var(--studio-ink)] bg-[var(--studio-ink)] text-[var(--studio-surface)]'
                : 'border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]',
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
      <RampPreview ramp={transition.ramp} strength={transition.rampStrength} />
      <p className="mb-3 text-[11px] text-[var(--studio-ink-muted)]">{RAMP_OPTIONS.find((option) => option.value === transition.ramp)?.note}</p>
      {transition.ramp !== 'even' ? (
        <SliderField
          label="Ramp strength"
          value={transition.rampStrength}
          min={MATCH_CUT_LIMITS.rampMin}
          max={MATCH_CUT_LIMITS.rampMax}
          step={0.1}
          hint="Higher holds back longer, then snaps."
          onChange={(rampStrength) => setMove({ rampStrength })}
        />
      ) : null}
      <SliderField
        label={intensityLabel}
        value={transition.intensity}
        min={MATCH_CUT_LIMITS.intensityMin}
        max={transition.style === 'whip' ? 3 : MATCH_CUT_LIMITS.intensityMax}
        step={0.1}
        suffix="×"
        onChange={(intensity) => setMove({ intensity })}
      />
      {transition.style === 'whip' ? (
        <SegmentedControl
          label="Whip direction"
          value={transition.direction}
          options={[
            { value: 'left', label: '← Left' },
            { value: 'right', label: 'Right →' },
            { value: 'up', label: '↑ Up' },
            { value: 'down', label: 'Down ↓' },
          ]}
          onChange={(direction) => setMove({ direction })}
        />
      ) : null}
      {transition.style === 'spin' ? (
        <SliderField
          label="Turn through the cut"
          value={transition.spinDegrees}
          min={-360}
          max={360}
          step={5}
          suffix="°"
          onChange={(spinDegrees) => setMove({ spinDegrees })}
        />
      ) : null}

      <SubHeading>Fades</SubHeading>
      <div className="grid grid-cols-2 gap-x-3">
        <NumberField
          label="Fade up (s)"
          value={animation.fadeIn}
          min={0}
          step={0.1}
          onChange={(fadeIn) => updateMatchCut((current) => ({ ...current, animation: { ...current.animation, fadeIn: Math.max(0, finite(fadeIn, 0.3)) } }))}
        />
        <NumberField
          label="Fade down (s)"
          value={animation.fadeOut}
          min={0}
          step={0.1}
          onChange={(fadeOut) => updateMatchCut((current) => ({ ...current, animation: { ...current.animation, fadeOut: Math.max(0, finite(fadeOut, 0.4)) } }))}
        />
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Right panel: the finish                                             */
/* ------------------------------------------------------------------ */

export const MatchCutFinishPanel: React.FC<{ project: MatchCutProject }> = ({ project }) => {
  const { updateMatchCut } = useWorkspace();
  const { finish } = project.content;
  const words = project.content.mode === 'words';
  const set = (patch: Partial<MatchCutFinish>) =>
    updateMatchCut((current) => ({
      ...current,
      content: { ...current.content, finish: { ...current.content.finish, ...patch, presetId: 'custom' } },
    }));
  const pct = (value: number) => Math.round(value * 100);
  const colour = (value: string, apply: (hex: string) => void) => {
    if (/^#[0-9a-fA-F]{6}$/.test(value)) apply(value.toUpperCase());
  };

  return (
    <div>
      <SubHeading>{words ? 'Each cut' : 'Speed'}</SubHeading>
      {words ? null : (
        <>
      <SliderField label="Motion blur" value={pct(finish.motionBlur)} min={0} max={100} suffix="%" hint="Follows the speed: none while still, most at the fastest point." onChange={(value) => set({ motionBlur: value / 100 })} />
      <SliderField label="Colour fringes" value={pct(finish.chromatic)} min={0} max={100} suffix="%" hint="Red and blue pull apart at speed, like a lens straining." onChange={(value) => set({ chromatic: value / 100 })} />
        </>
      )}
      <SliderField label={words ? 'Jolt on each cut' : 'Shake on landing'} value={pct(finish.shake)} min={0} max={100} suffix="%" onChange={(value) => set({ shake: value / 100 })} />

      <SubHeading>Light</SubHeading>
      <SliderField label={words ? 'Flash on each cut' : 'Flash on the cut'} value={pct(finish.flash)} min={0} max={100} suffix="%" onChange={(value) => set({ flash: value / 100 })} />
      {finish.flash > 0 ? <ColorField label="Flash colour" value={finish.flashColor} onChange={(value) => colour(value, (flashColor) => set({ flashColor }))} /> : null}
      <SliderField label="Light leak" value={pct(finish.lightLeak)} min={0} max={100} suffix="%" hint="A warm wash that sweeps across as the cut passes." onChange={(value) => set({ lightLeak: value / 100 })} />
      {finish.lightLeak > 0 ? <ColorField label="Leak colour" value={finish.lightLeakColor} onChange={(value) => colour(value, (lightLeakColor) => set({ lightLeakColor }))} /> : null}
      <SliderField label="Vignette" value={pct(finish.vignette)} min={0} max={100} suffix="%" onChange={(value) => set({ vignette: value / 100 })} />

      <SubHeading>Texture</SubHeading>
      <SliderField label="Film grain" value={pct(finish.grain)} min={0} max={100} suffix="%" onChange={(value) => set({ grain: value / 100 })} />
      {finish.grain > 0 ? (
        <SliderField label="Grain size" value={finish.grainSize} min={0.5} max={3} step={0.1} onChange={(grainSize) => set({ grainSize })} />
      ) : null}
      <SegmentedControl<MatchCutTexture>
        label="Surface"
        value={finish.texture}
        options={[
          { value: 'none', label: 'None' },
          { value: 'paper', label: 'Paper' },
          { value: 'dust', label: 'Dust' },
          { value: 'dots', label: 'Dots' },
        ]}
        onChange={(texture) => set({ texture })}
      />
      {finish.texture !== 'none' ? (
        <SliderField label="Surface strength" value={pct(finish.textureAmount)} min={0} max={100} suffix="%" onChange={(value) => set({ textureAmount: value / 100 })} />
      ) : null}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Word match cut                                                       */
/* ------------------------------------------------------------------ */

const HIGHLIGHT_SWATCHES = ['#FFD23F', '#FF6B6B', '#7CE0A3', '#6EC6FF', '#C792EA', '#FF9A4A'];

const IssueNotices: React.FC<{ project: MatchCutProject }> = ({ project }) => {
  const issues = validateMatchCut({ content: project.content, canvas: project.canvas, assets: project.assets });
  if (issues.length === 0) return null;
  return (
    <div className="mt-4 space-y-2">
      {issues.map((issue) => (
        <Notice key={issue.code} tone={issue.severity === 'error' ? 'error' : 'info'}>
          {issue.message}
          {issue.hint ? <span className="block opacity-80">{issue.hint}</span> : null}
        </Notice>
      ))}
    </div>
  );
};

const WordsMaterial: React.FC<{ project: MatchCutProject }> = ({ project }) => {
  const { updateMatchCut } = useWorkspace();
  const { words } = project.content;
  const set = (patch: Partial<MatchCutWords>) =>
    updateMatchCut((current) => ({ ...current, content: { ...current.content, words: { ...current.content.words, ...patch } } }));
  const colour = (value: string, apply: (hex: string) => void) => {
    if (/^#[0-9a-fA-F]{6}$/.test(value)) apply(value.toUpperCase());
  };
  const matches = words.source === 'custom' ? customMatches(words).length : 0;

  return (
    <div>
      <p className="mb-3 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
        One word stays fixed in the middle of the frame while the page around it cuts from one to the next — new text, new font, new
        paper — so the word seems to jump through a stack of documents.
      </p>
      <TextField label="The word" value={words.word} onChange={(word) => set({ word: word.slice(0, 60) })} />

      <SubHeading>Highlight</SubHeading>
      <SegmentedControl<WordHighlightStyle>
        label="Style"
        value={words.highlightStyle}
        options={[
          { value: 'marker', label: 'Marker' },
          { value: 'box', label: 'Box' },
          { value: 'underline', label: 'Underline' },
          { value: 'colour', label: 'Colour' },
        ]}
        onChange={(highlightStyle) => set({ highlightStyle })}
      />
      <ColorField label={words.highlightStyle === 'colour' ? 'Word colour' : 'Highlight colour'} value={words.highlightColor} onChange={(value) => colour(value, (highlightColor) => set({ highlightColor }))} />
      <div className="-mt-1 mb-3 flex gap-1.5">
        {HIGHLIGHT_SWATCHES.map((swatch) => (
          <button
            key={swatch}
            type="button"
            aria-label={`Use ${swatch}`}
            onClick={() => set({ highlightColor: swatch })}
            className={cn('h-5 w-5 rounded-full border', words.highlightColor === swatch ? 'border-[var(--studio-ink)]' : 'border-[var(--studio-border)]')}
            style={{ backgroundColor: swatch }}
          />
        ))}
      </div>
      {words.highlightStyle !== 'colour' ? (
        <ColorField label="Word colour" value={words.wordColor} onChange={(value) => colour(value, (wordColor) => set({ wordColor }))} />
      ) : null}
      {words.highlightStyle !== 'colour' ? (
        <>
          <SliderField
            label="Hand-drawn roughness"
            value={Math.round(words.roughness * 100)}
            min={0}
            max={100}
            suffix="%"
            hint="0 is a clean edge; higher makes the mark wobble and fray like a pen or marker."
            onChange={(value) => set({ roughness: value / 100 })}
          />
          {words.roughness > 0 ? (
            <ToggleRow label="Boil the edge (redraw it a few times a second)" checked={words.boil} onChange={(boil) => set({ boil })} />
          ) : null}
        </>
      ) : null}
      <SliderField label="Word size" value={words.wordSize} min={40} max={300} suffix="px" onChange={(wordSize) => set({ wordSize })} />

      <SubHeading>Focus</SubHeading>
      <SliderField
        label="Blur around the word"
        value={words.blur}
        min={0}
        max={30}
        step={0.5}
        suffix="px"
        hint="The text around the word goes soft while the word stays sharp. 0 turns it off."
        onChange={(blur) => set({ blur })}
      />
      {words.blur > 0 ? (
        <>
          <SegmentedControl
            label="What stays sharp"
            value={words.focusShape}
            options={[
              { value: 'spot', label: 'A spot around the word' },
              { value: 'line', label: 'Its whole line' },
            ]}
            onChange={(focusShape) => set({ focusShape })}
          />
          <SliderField
            label="Sharp area"
            value={Math.round(words.focusSize * 100)}
            min={0}
            max={100}
            suffix="%"
            hint="0 keeps only the word sharp; higher lets more of the text around it stay in focus."
            onChange={(value) => set({ focusSize: value / 100 })}
          />
          <SliderField
            label="Edge softness"
            value={Math.round(words.focusSoftness * 100)}
            min={0}
            max={100}
            suffix="%"
            hint="How gradually sharp turns into soft."
            onChange={(value) => set({ focusSoftness: value / 100 })}
          />
        </>
      ) : null}
      <SliderField
        label="Blur burst on each cut"
        value={Math.round(words.cutBlur * 100)}
        min={0}
        max={100}
        suffix="%"
        hint="A quick blur over everything, word included, as each new card lands."
        onChange={(value) => set({ cutBlur: value / 100 })}
      />

      <SubHeading>Text around it</SubHeading>
      <SegmentedControl
        label="Source"
        value={words.source}
        options={[
          { value: 'random', label: 'Written for the word' },
          { value: 'custom', label: 'My text' },
        ]}
        onChange={(source) => set({ source })}
      />
      {words.source === 'random' ? (
        <>
          <TextField
            label="Related words (optional)"
            value={words.relatedWords}
            placeholder="e.g. factories, exports, Shenzhen, yuan"
            onChange={(relatedWords) => set({ relatedWords: relatedWords.slice(0, 2000) })}
          />
          <p className="-mt-1 mb-3 text-[11px] text-[var(--studio-ink-muted)]">
            The text is written around “{words.word.trim() || 'your word'}”: the words just before lead into it and the words after finish
            the sentence. The lines around it talk about the same subject — these related words, or general economics if left empty.
          </p>
        </>
      ) : null}
      {words.source === 'custom' ? (
        <>
          <TextAreaField
            label="Sentences or headlines"
            value={words.customText}
            onChange={(customText) => set({ customText: customText.slice(0, 20000) })}
          />
          <p className="-mt-1 mb-3 text-[11px] text-[var(--studio-ink-muted)]">
            {matches > 0
              ? `${matches} ${matches === 1 ? 'line uses' : 'lines use'} “${words.word.trim()}”; each card picks one. The rest of your text fills the lines around it.`
              : 'Paste lines that use the word. Until then the text around it is random.'}
          </p>
        </>
      ) : null}
      <button type="button" className={cn(button, 'mb-3 w-full')} onClick={() => set({ seed: (words.seed % 999983) + 1 + Math.floor(Math.random() * 1000) })}>
        <Shuffle size={13} strokeWidth={2} /> Shuffle the text, fonts and pages
      </button>
      <SliderField label="Text size" value={Math.round(words.textScale * 100)} min={25} max={120} suffix="% of the word" onChange={(value) => set({ textScale: value / 100 })} />
      <ColorField label="Text colour" value={words.textColor} onChange={(value) => colour(value, (textColor) => set({ textColor }))} />

      <SubHeading>Pages</SubHeading>
      <SegmentedControl
        label="Paper"
        value={words.pageTone}
        options={[
          { value: 'fixed', label: 'One colour' },
          { value: 'mixed', label: 'Mixed papers' },
          { value: 'dark', label: 'Dark' },
        ]}
        onChange={(pageTone) => set({ pageTone })}
      />
      {words.pageTone !== 'dark' ? (
        <ColorField label={words.pageTone === 'mixed' ? 'First page colour' : 'Page colour'} value={words.pageColor} onChange={(value) => colour(value, (pageColor) => set({ pageColor }))} />
      ) : null}
      <ToggleRow label="Change the font on every card" checked={words.mixFonts} onChange={(mixFonts) => set({ mixFonts })} />
      {words.mixFonts ? <ToggleRow label="Keep the word in one font" checked={words.lockWordFont} onChange={(lockWordFont) => set({ lockWordFont })} /> : null}
      <SliderField
        label="Variation"
        value={Math.round(words.variation * 100)}
        min={0}
        max={100}
        suffix="%"
        hint="How much each card differs: tilt, text size, line spacing, the odd headline in capitals."
        onChange={(value) => set({ variation: value / 100 })}
      />
      <IssueNotices project={project} />
    </div>
  );
};

/** The two kinds of match cut share one section. */
export const MatchCutMaterial: React.FC<{ project: MatchCutProject }> = ({ project }) => {
  const { updateMatchCut } = useWorkspace();
  return (
    <div>
      <SegmentedControl
        label="Kind"
        value={project.content.mode}
        options={[
          { value: 'shots', label: 'Two shots' },
          { value: 'words', label: 'Word match cut' },
        ]}
        onChange={(mode) => updateMatchCut((current) => ({ ...current, content: { ...current.content, mode } }))}
      />
      {project.content.mode === 'words' ? <WordsMaterial project={project} /> : <ShotsMaterial project={project} />}
    </div>
  );
};

const WordsMovePanel: React.FC<{ project: MatchCutProject }> = ({ project }) => {
  const { updateMatchCut } = useWorkspace();
  const { words, transition } = project.content;
  const { animation, canvas } = project;
  const clipSeconds = canvas.durationInFrames / canvas.fps;
  const setWords = (patch: Partial<MatchCutWords>) =>
    updateMatchCut((current) => ({ ...current, content: { ...current.content, words: { ...current.content.words, ...patch } } }));
  const setMove = (patch: Partial<MatchCutTransition>) =>
    updateMatchCut((current) => ({ ...current, content: { ...current.content, transition: { ...current.content.transition, ...patch } } }));
  const starts = cardStarts(words, transition.ramp, transition.rampStrength);
  const gaps = starts.slice(1).map((start, index) => start - starts[index]);
  const first = gaps[0] ?? 0;
  const last = gaps[gaps.length - 1] ?? 0;

  return (
    <div>
      <SubHeading>The cuts</SubHeading>
      <div className="grid grid-cols-2 gap-x-3">
        <NumberField label="Cards" value={words.cards} min={2} max={60} step={1} onChange={(value) => setWords({ cards: Math.max(2, Math.min(60, Math.round(finite(value, words.cards)))) })} />
        <NumberField
          label="Over (s)"
          value={words.sequenceSeconds}
          min={0.2}
          max={round2(clipSeconds)}
          step={0.1}
          onChange={(value) => setWords({ sequenceSeconds: Math.max(0.2, Math.min(120, finite(value, words.sequenceSeconds))) })}
        />
      </div>
      <p className="-mt-1 mb-3 text-[11px] text-[var(--studio-ink-muted)]">
        First card {first.toFixed(2)}s, last cut {last.toFixed(2)}s apart; the final card holds to the end of the {clipSeconds.toFixed(2)}s clip.
      </p>

      <SubHeading>Speed ramp</SubHeading>
      <div className="mb-2 grid grid-cols-2 gap-1.5">
        {RAMP_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setMove({ ramp: option.value })}
            className={cn(
              'rounded-sm border px-2 py-1.5 text-[11px] transition-colors',
              transition.ramp === option.value
                ? 'border-[var(--studio-ink)] bg-[var(--studio-ink)] text-[var(--studio-surface)]'
                : 'border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]',
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
      <svg viewBox="0 0 260 28" className="mb-1 w-full" role="img" aria-label="Where the cuts fall">
        <line x1={0} y1={22} x2={260} y2={22} stroke="var(--studio-border)" />
        {starts.map((start, index) => (
          <line key={index} x1={(start / Math.max(0.1, words.sequenceSeconds)) * 258 + 1} y1={4} x2={(start / Math.max(0.1, words.sequenceSeconds)) * 258 + 1} y2={22} stroke="var(--studio-accent)" strokeWidth={2} />
        ))}
      </svg>
      <p className="mb-3 text-[11px] text-[var(--studio-ink-muted)]">
        {transition.ramp === 'slow-fast'
          ? 'Cuts start slow and come faster and faster.'
          : transition.ramp === 'fast-slow'
            ? 'Cuts start rapid-fire and slow down onto the last card.'
            : transition.ramp === 'slow-fast-slow'
              ? 'Slow, fastest in the middle, then slowing onto the last card.'
              : 'Evenly spaced cuts.'}
      </p>
      {transition.ramp !== 'even' ? (
        <SliderField label="Ramp strength" value={transition.rampStrength} min={MATCH_CUT_LIMITS.rampMin} max={MATCH_CUT_LIMITS.rampMax} step={0.1} onChange={(rampStrength) => setMove({ rampStrength })} />
      ) : null}
      <SliderField label="Push in on each card" value={Math.round((words.push - 1) * 100)} min={0} max={30} suffix="%" onChange={(value) => setWords({ push: 1 + value / 100 })} />

      <SubHeading>Fades</SubHeading>
      <div className="grid grid-cols-2 gap-x-3">
        <NumberField label="Fade up (s)" value={animation.fadeIn} min={0} step={0.1} onChange={(fadeIn) => updateMatchCut((current) => ({ ...current, animation: { ...current.animation, fadeIn: Math.max(0, finite(fadeIn, 0.3)) } }))} />
        <NumberField label="Fade down (s)" value={animation.fadeOut} min={0} step={0.1} onChange={(fadeOut) => updateMatchCut((current) => ({ ...current, animation: { ...current.animation, fadeOut: Math.max(0, finite(fadeOut, 0.4)) } }))} />
      </div>
    </div>
  );
};

export const MatchCutMovePanel: React.FC<{ project: MatchCutProject }> = ({ project }) =>
  project.content.mode === 'words' ? <WordsMovePanel project={project} /> : <ShotsMovePanel project={project} />;
