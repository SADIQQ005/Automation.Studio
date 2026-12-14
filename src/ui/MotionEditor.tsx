import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Copy, Film, Image as ImageIcon, Play, Plus, Trash2, Upload } from 'lucide-react';
import { useWorkspace } from '../core/store';
import type {
  AssetRef,
  EasingName,
  MotionAnchor,
  MotionElement,
  MotionElementKind,
  MotionEnter,
  MotionExit,
  MotionProject,
} from '../core/types';
import { EASING_OPTIONS } from '../core/animation';
import { DEFAULT_BACKGROUND } from '../core/types';
import { anchorAt, anchorTo, defaultMotionPalette, motionId, newCameraKey, newMotionElement } from '../core/motion/defaults';
import { importMotionAsset } from '../core/motion/importAsset';
import { pullFolderFootage, pullFolderPictures } from '../core/motion/folderPictures';
import { importVideoFile } from '../core/vintage/importVideo';
import { videoMimeFor } from '../core/vintage/media';
import { BUILT_IN_ICONS, DEFAULT_ICON_COLORS, iconDataUrl, isBuiltInIcon } from '../core/motion/icons';
import { FLAG_COUNTRIES } from '../core/infographic/flags';
import { buildMotionStory, editMapEras, editMapSteps, withoutStoryElements } from '../core/motion/story';
import { loadStateLabels, loadStateLines, loadStateShapes, loadStoryEras } from '../core/map/eraFiles';
import { EDIT_SAMPLES } from '../core/motion/samples';
import { DropTarget, usePageDrop } from './FileDrop';
import { lastMotionSecond } from '../core/motion/animate';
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
const isHex = (value: string) => /^#[0-9a-fA-F]{6}$/.test(value);

const FLAT_MOTION_BACKGROUND = {
  ...DEFAULT_BACKGROUND,
  color: '#F1F1EB',
  texture: 0,
  particles: 0,
  vignette: 0,
  glow: 0,
  ruled: 0,
  movingTexture: false,
  movingTextureOpacity: 0,
};

const button =
  'flex items-center justify-center gap-1.5 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 py-2 text-[12px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)] disabled:opacity-50';
const iconButton = 'text-[var(--studio-ink-muted)] transition-colors hover:text-[var(--studio-ink)] disabled:opacity-30';

const SubHeading: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="mb-2 mt-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--studio-ink-muted)] first:mt-0">
    {children}
  </div>
);

/** A colour that can be left on the palette's automatic choice. */
const OptionalColor: React.FC<{ label: string; value: string | null; automatic: string; onChange: (value: string | null) => void }> = ({
  label,
  value,
  automatic,
  onChange,
}) => (
  <div>
    <ColorField label={label} value={value ?? automatic} onChange={(next) => isHex(next) && onChange(next.toUpperCase())} />
    {value ? (
      <button type="button" className="-mt-2 mb-2 text-[11px] text-[var(--studio-accent)] underline decoration-dotted" onClick={() => onChange(null)}>
        Use the palette colour
      </button>
    ) : null}
  </div>
);

const KIND_LABEL: Record<MotionElementKind, string> = {
  image: 'Picture',
  text: 'Text',
  stat: 'Stat card',
  meter: 'Meter / gauge',
  flag: 'Country flag',
  pulse: 'Emphasis pulse',
  arrow: 'Arrow',
  flow: 'Flow ribbons',
  line: 'Line',
  shape: 'Shape',
  country: 'Country shape',
  branches: 'Branch tree',
  person: 'Portrait card',
  chain: 'Statement chain',
  node: 'Round badge',
  wire: 'Dashed link',
  tray: 'Coin tray',
  grid: 'Icon grid',
  stack: 'Money stack',
  balance: 'Balance scale',
  parallax: 'Parallax shot',
  compare: 'Size comparison',
  hexagon: 'Hexagon portrait',
};

const ENTER_OPTIONS: { value: MotionEnter; label: string }[] = [
  { value: 'fade', label: 'Fade' },
  { value: 'rise', label: 'Rise up' },
  { value: 'drop', label: 'Drop down' },
  { value: 'from-left', label: 'Slide from left' },
  { value: 'from-right', label: 'Slide from right' },
  { value: 'pop', label: 'Pop' },
  { value: 'zoom', label: 'Zoom in' },
  { value: 'wipe', label: 'Wipe' },
  { value: 'draw', label: 'Draw on (lines)' },
  { value: 'type', label: 'Typewriter (text)' },
  { value: 'blur', label: 'Blur in' },
  { value: 'none', label: 'Cut' },
];

const EXIT_OPTIONS: { value: MotionExit; label: string }[] = [
  { value: 'fade', label: 'Fade' },
  { value: 'sink', label: 'Sink' },
  { value: 'to-left', label: 'Slide left' },
  { value: 'to-right', label: 'Slide right' },
  { value: 'shrink', label: 'Shrink' },
  { value: 'blur', label: 'Blur out' },
  { value: 'none', label: 'Cut' },
];

const EXAMPLE_STORY = `0:00 section 3
0:00.3 kicker "Chapter three · The cost squeeze"
0:00.6 title "Why factories are leaving *Germany*"
0:02 image coins | at 26% 50% | size 300
0:02.6 label "Labour costs" "+38% since 2015" | below coins
0:03.2 note "costs went up first"
0:04 image factory | at 56% 47% | size 360
0:04.6 arrow coins -> factory
0:06 image battery | at 85% 50% | size 300
0:06.6 arrow factory -> battery | pen
0:07.4 tag "Electric era" | below battery
0:09 circle battery
0:10 number "€4.2 bn" "left Germany in 2025"
0:11 source "Destatis, 2025"
0:13 clear
0:13.5 title "What the new plants need"
0:14 image ship | at 26% 52% | size 300
0:14.4 tag "Cheap energy" | below ship
0:15 image power-plant | at 56% 52% | size 300
0:15.4 tag "Fast permits" | below power-plant
0:16 image electric-car | at 85% 52% | size 300
0:16.4 tag "Big markets" | below electric-car
0:17.5 route ship -> power-plant
0:18 brace ship, power-plant, electric-car "Germany struggles with all three" 
0:21 clear
0:21.5 title "Four problems at once"
0:22 callout "Underinvestment in roads and rail"
0:22.8 callout "Slow digital rollout"
0:23.6 callout "Too few skilled workers"
0:24.4 callout "Permits that take years"
0:25.5 note "the list is long"`;

/* ------------------------------------------------------------------ */
/* Assets                                                              */
/* ------------------------------------------------------------------ */

/** What the Edit page takes: pictures, and video clips for shots. */
const PICTURE_ACCEPT = '.png,.jpg,.jpeg,.webp,.gif,.svg,image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.mp4,.m4v,.mov,.webm,video/mp4,video/quicktime,video/webm';

/** Ask the story panel to build, from anywhere (the toolbar over the preview). */
export const requestEditBuild = () => window.dispatchEvent(new CustomEvent('edit:build'));

/** The pictures, icons and vectors this video uses; beats refer to them by name. */
export const MotionAssetsPanel: React.FC<{ project: MotionProject }> = ({ project }) => {
  const { updateMotion } = useWorkspace();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const images = project.assets.filter((asset) => asset.kind === 'image' || asset.kind === 'video');
  const used = new Set(project.content.elements.flatMap((element) => [element.assetId, element.iconAssetId]));

  const importFiles = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    const added: AssetRef[] = [];
    const errors: string[] = [];
    for (const file of Array.from(files)) {
      // A clip is copied into the project's media/ folder and played from there.
      if (videoMimeFor(file.name)) {
        const video = await importVideoFile(file);
        if (video.ok) added.push({ ...video.result.asset, duration: video.result.duration });
        else errors.push(video.problem);
        continue;
      }
      const result = await importMotionAsset(file);
      if (result.ok) added.push(result.asset);
      else errors.push(result.problem);
    }
    setProblems(errors);
    setBusy(false);
    if (added.length) updateMotion((current) => ({ ...current, assets: [...current.assets, ...added] }));
  };

  const rename = (id: string, name: string) =>
    updateMotion((current) => ({ ...current, assets: current.assets.map((asset) => (asset.id === id ? { ...asset, name } : asset)) }));

  // Pictures dropped anywhere on the Edit page land here.
  const pageDrop = usePageDrop({ accept: PICTURE_ACCEPT, multiple: true, disabled: busy, label: 'Drop pictures or clips anywhere to add them to this edit', onFiles: (files) => void importFiles(files) });

  return (
    <div>
      {pageDrop}
      <p className="mb-3 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
        Drag pictures or video clips onto the page, or choose them (PNG, JPEG, WebP, GIF, SVG, MP4, MOV or WebM; several at once). Beats use
        them by name, so <span className="font-mono"> factory.png</span> is <span className="font-mono">shot "factory"</span> and
        <span className="font-mono"> port.mp4</span> is <span className="font-mono">shot "port"</span>. Clips in the project's
        <span className="font-mono"> footage/</span> folder come in on their own when a beat names them.
      </p>
      <input
        ref={input}
        type="file"
        multiple
        accept={PICTURE_ACCEPT}
        className="hidden"
        onChange={(event) => {
          void importFiles(event.target.files);
          event.target.value = '';
        }}
      />
      <DropTarget accept={PICTURE_ACCEPT} multiple disabled={busy} label="Drop pictures or clips to add them" onFiles={(files) => void importFiles(files)} className="mb-3">
        <button
          type="button"
          className="flex w-full flex-col items-center justify-center gap-1 rounded-sm border border-dashed border-[var(--studio-border)] bg-[var(--studio-bg)] px-3 py-4 text-[12px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)] disabled:opacity-60"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          <Upload size={16} strokeWidth={2} />
          {busy ? 'Importing…' : 'Drop pictures or clips here, or click to choose'}
        </button>
      </DropTarget>
      {problems.length ? (
        <Notice tone="error">
          {problems.map((problem) => (
            <div key={problem}>{problem}</div>
          ))}
        </Notice>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        {images.map((asset) => (
          <div key={asset.id} className="rounded-sm border border-[var(--studio-border)] bg-[var(--studio-bg)] p-1.5">
            <div className="mb-1 flex h-20 items-center justify-center overflow-hidden bg-white">
              {asset.kind === 'video' ? (
                <div className="flex flex-col items-center gap-1 text-[10px] text-[var(--studio-ink-muted)]">
                  <Film size={18} />
                  {asset.duration ? `${asset.duration.toFixed(1)} s clip` : 'clip'}
                </div>
              ) : asset.dataUrl ? (
                <img src={asset.dataUrl} alt="" className="max-h-full max-w-full object-contain" />
              ) : (
                <ImageIcon size={18} />
              )}
            </div>
            <input
              className="w-full bg-transparent font-mono text-[11px] text-[var(--studio-ink)] outline-none"
              value={asset.name}
              aria-label="Name"
              onChange={(event) => rename(asset.id, event.target.value)}
            />
            <div className="flex items-center justify-between text-[10px] text-[var(--studio-ink-muted)]">
              <span>{used.has(asset.id) ? 'in use' : 'unused'}</span>
              <button
                type="button"
                className="hover:text-[var(--studio-danger)]"
                aria-label={`Remove ${asset.name}`}
                onClick={() =>
                  updateMotion((current) => ({
                    ...current,
                    assets: current.assets.filter((entry) => entry.id !== asset.id),
                    content: {
                      ...current.content,
                      elements: current.content.elements.map((element) => ({
                        ...element,
                        assetId: element.assetId === asset.id ? null : element.assetId,
                        iconAssetId: element.iconAssetId === asset.id ? null : element.iconAssetId,
                      })),
                    },
                  }))
                }
              >
                <Trash2 size={12} strokeWidth={2} />
              </button>
            </div>
          </div>
        ))}
      </div>
      {images.length === 0 ? <p className="text-[11px] text-[var(--studio-ink-muted)]">No uploads — the built-in icons below need none.</p> : null}

      <details className="mt-3">
      <summary className="cursor-pointer text-[11px] uppercase tracking-[0.14em] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]">Built-in icons ({BUILT_IN_ICONS.length})</summary>
      <p className="mb-2 mt-2 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
        Drawn by the app in the scene's colours, so nothing has to be imported. Use them in beats by name or by a related word —
        <span className="font-mono"> image bank</span>, <span className="font-mono">image tariffs</span> (shield), <span className="font-mono">icon ev</span>.
      </p>
      <div className="grid grid-cols-4 gap-1.5">
        {BUILT_IN_ICONS.map((icon) => (
          <div key={icon.id} className="rounded-sm border border-[var(--studio-border)] bg-[var(--studio-bg)] p-1 text-center" title={`${icon.label} — also: ${icon.aliases.join(', ')}`}>
            <img src={iconDataUrl(icon.id, { ink: project.content.palette.ink, accent: project.content.palette.accent, alternate: project.content.palette.highlight, light: project.content.palette.card, mid: DEFAULT_ICON_COLORS.mid }) ?? ''} alt="" className="mx-auto h-11 w-11" />
            <div className="truncate font-mono text-[9px] text-[var(--studio-ink-muted)]">{icon.name}</div>
          </div>
        ))}
      </div>
      </details>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Story                                                               */
/* ------------------------------------------------------------------ */

export const MotionStoryPanel: React.FC<{ project: MotionProject }> = ({ project }) => {
  const { updateMotion, setDurationKeepTiming } = useWorkspace();
  const [script, setScript] = useState(project.content.story);
  const [problems, setProblems] = useState<string[]>([]);
  const [result, setResult] = useState<string | null>(null);
  const [fit, setFit] = useState(true);
  const [building, setBuilding] = useState(false);
  const build = async () => {
    setBuilding(true);
    try {
      await buildNow();
    } finally {
      setBuilding(false);
    }
  };
  // The Build button over the preview asks for a build through this event.
  const buildRef = useRef(build);
  buildRef.current = build;
  useEffect(() => {
    const onBuild = () => {
      if (script.trim()) void buildRef.current();
    };
    window.addEventListener('edit:build', onBuild);
    return () => window.removeEventListener('edit:build', onBuild);
  }, [script]);
  const buildNow = async () => {
    // Map shots with "era 1938" beats need that year's borders from the geojson folder: build once to
    // see which eras the beats name, load the ones not already kept in the edit, then build with them.
    // Pictures the beats name that sit in the project's pictures/ folder come in first, so badges and
    // photo cards find them without uploading each one.
    const pulledPictures = await pullFolderPictures(script, project.assets);
    // Clips the beats name that sit in the project's footage/ folder come in the same way.
    const pulledFootage = await pullFolderFootage(script, [...project.assets, ...pulledPictures.added]);
    const pulled = { added: [...pulledPictures.added, ...pulledFootage.added], problems: [...pulledPictures.problems, ...pulledFootage.problems] };
    const assets = pulled.added.length ? [...project.assets, ...pulled.added] : project.assets;
    const kept0 = editMapEras(project.content.elements);
    let built = buildMotionStory(script, assets, project.canvas, project.content, { eras: kept0 });
    const steps = editMapSteps(built.elements);
    let eraNotes: string[] = [];
    let eras = kept0;
    if (steps.some((step) => step.era && step.era !== 'off')) {
      const load = await loadStoryEras(steps, kept0);
      eraNotes = load.notes;
      eras = load.eras;
    }
    // Maps name states and provinces when a states file sits in the geojson folder.
    const hasMaps = built.elements.some((element) => element.parallax?.layout === 'map');
    const states = hasMaps ? await loadStateLabels() : { labels: [], note: null };
    // ...and draws their borders when a states lines file sits there too.
    const stateLines = hasMaps ? await loadStateLines() : { lines: [], note: null };
    // ...and the states' own shapes, for a beat that outlines a district or compares a state with a country.
    const wantsShapes = /\boutline\b|\bborder\s+(?!lines)|^\s*[\d:.\-]+\s+compare\b/im.test(script);
    const stateShapes = wantsShapes ? await loadStateShapes() : { shapes: [], note: null };
    if (stateShapes.note) eraNotes = [...eraNotes, stateShapes.note];
    if (eras !== kept0 || states.labels.length || stateLines.lines.length || stateShapes.shapes.length)
      built = buildMotionStory(script, assets, project.canvas, project.content, { eras, states: states.labels, stateLines: stateLines.lines, stateShapes: stateShapes.shapes });
    // Once borders have loaded, the "no borders found" warnings from the first pass no longer apply.
    setProblems([...pulled.problems, ...eraNotes.filter((note) => !note.startsWith('Loaded ')), ...built.problems]);
    const kept = withoutStoryElements(project.content);
    updateMotion((current) => ({
      ...current,
      ...(pulled.added.length
        ? { assets: [...current.assets, ...pulled.added.filter((asset) => !current.assets.some((entry) => entry.name.toLowerCase() === asset.name.toLowerCase()))] }
        : {}),
      ...(built.background ? { background: { ...current.background, ...built.background } } : {}),
      content: { ...current.content, ...(built.palette ? { palette: { ...current.content.palette, ...built.palette } } : {}), story: script, elements: [...kept.elements, ...built.elements], camera: [...kept.camera, ...built.camera] },
    }));
    // An "end" beat cuts the clip exactly there; otherwise it runs a moment past the last thing.
    const seconds = built.endSecond ?? Math.max(built.lastSecond, lastMotionSecond(kept.elements)) + 1.5;
    if (fit) setDurationKeepTiming(Math.ceil(seconds * project.canvas.fps));
    setResult(
      [
        `Built ${built.elements.length} elements and ${built.camera.length} camera moves${fit ? `; the clip now runs ${seconds.toFixed(1)}s` : ''}.`,
        ...(pulled.added.length ? [`Added ${pulled.added.length} picture${pulled.added.length === 1 ? '' : 's'} from the pictures folder.`] : []),
        ...eraNotes.filter((note) => note.startsWith('Loaded '))].join(' '),
    );
  };

  return (
    <div>
      <p className="mb-2 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
        One beat per line: the time it is said, what to do, then settings after bars. Add a style beat such as
        (<span className="font-mono">0:00 style share-strips</span>), a second time (<span className="font-mono">0:04-0:09</span>) for when it leaves; <span className="font-mono">clear</span> empties the screen for
        the next scene.
      </p>
      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--studio-ink-muted)]">
        <span>Load a sample:</span>
        {EDIT_SAMPLES.map((sample) => (
          <button
            key={sample.id}
            type="button"
            title={sample.note}
            className="text-[var(--studio-accent)] underline decoration-dotted"
            onClick={() => {
              // Never throws away beats without asking.
              if (script.trim() && script.trim() !== sample.script.trim() && !window.confirm(`Replace your beats with the "${sample.name}" sample?`)) return;
              setScript(sample.script);
            }}
          >
            {sample.name}
          </button>
        ))}
      </div>
      <TextAreaField
        label="Beats"
        value={script}
        rows={12}
        onChange={setScript}
        onKeyDown={(event) => {
          // Ctrl or ⌘ + Enter builds without leaving the beats.
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            if (script.trim()) void build();
          }
        }}
      />
      <div className="flex gap-2">
        <button
          type="button"
          className="flex flex-1 items-center justify-center gap-1.5 rounded-sm px-3 py-2 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          style={{ backgroundColor: 'var(--studio-accent)' }}
          disabled={script.trim() === '' || building}
          onClick={() => void build()}
          title="Ctrl or ⌘ + Enter in the beats does the same"
        >
          <Play size={13} strokeWidth={2} />
          {building ? 'Building…' : 'Build the edit'}
          <span className="ml-1 font-mono text-[10px] opacity-75">⌘↵</span>
        </button>
        <button
          type="button"
          className={button}
          title="Removes everything the beats made; elements you added by hand stay"
          onClick={() => {
            const kept = withoutStoryElements(project.content);
            updateMotion((current) => ({ ...current, content: { ...current.content, ...kept } }));
            setResult('Removed everything the story made.');
            setProblems([]);
          }}
        >
          <Trash2 size={13} strokeWidth={2} />
          Clear
        </button>
      </div>
      {problems.length ? (
        <Notice tone="error">
          {problems.map((problem) => (
            <div key={problem}>{problem}</div>
          ))}
        </Notice>
      ) : null}
      {result ? <Notice tone="info">{result}</Notice> : null}
      {script.trim() === '' ? (
        <button type="button" className="-mt-2 mb-3 text-[11px] text-[var(--studio-accent)] underline decoration-dotted" onClick={() => setScript(EXAMPLE_STORY)}>
          Fill in the older explainer example
        </button>
      ) : null}
      <details className="mt-3">
        <summary className="cursor-pointer text-[11px] uppercase tracking-[0.14em] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]">Build settings</summary>
        <div className="mt-2">
      <ToggleRow label="Set the clip length from the story" checked={fit} onChange={setFit} />
      <div className="grid grid-cols-2 gap-2">
        <SelectField
          label="Default entrance"
          value={project.content.storyEnter}
          options={ENTER_OPTIONS}
          onChange={(value) => updateMotion((current) => ({ ...current, content: { ...current.content, storyEnter: value as MotionEnter } }))}
        />
        <NumberField
          label="Entrance length (s)"
          value={project.content.storyEnterSeconds}
          min={0}
          step={0.1}
          onChange={(value) => updateMotion((current) => ({ ...current, content: { ...current.content, storyEnterSeconds: Math.max(0, finite(value, 0.6)) } }))}
        />
      </div>
          <p className="mt-2 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
            Building replaces only what an earlier build made; elements you added by hand stay. Everything it makes appears under Elements to fine-tune.
          </p>
        </div>
      </details>
      <details className="mt-3 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
        <summary className="cursor-pointer font-semibold text-[var(--studio-ink)]">What the story understands</summary>
        <div className="mt-2 space-y-1.5">
          <div>
            <b>Pictures</b> — <span className="font-mono">image NAME</span> (or <span className="font-mono">icon NAME</span> for a small one).
          </div>
          <div>
            <b>Styles</b> — set the palette inside your beat story with <span className="font-mono">0:00 style share-strips</span>, <span className="font-mono">human-statistic</span>, <span className="font-mono">editorial-diagram</span>, <span className="font-mono">balance-comparison</span>, <span className="font-mono">people-count</span>, <span className="font-mono">population-through-time</span>, <span className="font-mono">pictogram-comparison</span>, <span className="font-mono">orbital-route</span>, <span className="font-mono">paired-stat-bubbles</span>, or <span className="font-mono">clean</span> (the clean explainer look, with its own paper page).
          </div>
          <div>
            <b>Clean explainer</b> — <span className="font-mono">style clean</span>, then <span className="font-mono">box "Central bank" | above bank</span>,{' '}
            <span className="font-mono">country France</span>, <span className="font-mono">figure "€3.5 trillion"</span> + <span className="font-mono">chip "69% of GDP" | below …</span>,{' '}
            <span className="font-mono">link bank -&gt; france | carry "Government bond"</span>, <span className="font-mono">conditions "Condition 1" "Condition 2" | right of bank</span>,{' '}
            <span className="font-mono">fill conditions 1 "…"</span>, <span className="font-mono">check conditions</span>, <span className="font-mono">strike conditions 2</span>,{' '}
            <span className="font-mono">person "Name" "Start – End"</span> (asks for a picture called Name), <span className="font-mono">cross NAME</span>, <span className="font-mono">dim NAME</span>,{' '}
            <span className="font-mono">typed "…"</span>, <span className="font-mono">chain "…" "…"</span> and <span className="font-mono">add chain "…"</span>.
          </div>
          <div>
            <b>Colour, fills and flow</b> — mark words in any text: <span className="font-mono">*attention*</span> gets a yellow highlighter,{' '}
            <span className="font-mono">!!danger!!</span> turns red. <span className="font-mono">portion china 31% "of world manufacturing"</span> fills a real object
            (or <span className="font-mono">portion people 8 in 10</span>). In the same context make room instead of cutting: <span className="font-mono">push back</span>,{' '}
            <span className="font-mono">push up</span>, <span className="font-mono">slide left</span>, <span className="font-mono">slide right</span>; for a new context{' '}
            <span className="font-mono">next</span> glides on and <span className="font-mono">clear</span> starts over. Photo cards:{' '}
            <span className="font-mono">person "Name" "description"</span> or <span className="font-mono">subject "Place" "description"</span>.
          </div>
          <div>
            <b>Fonts</b> — <span className="font-mono">fonts bebas/montserrat</span> switches the pair from that beat on (
            <span className="font-mono">fonts project</span> goes back); <span className="font-mono">| font bebas</span> sets one face on one element. Pairs: inter/tempting,
            avant garde/cooper, impact/poppins, helvetica/courier, bebas/montserrat.
          </div>
          <div>
            <b>Shots (stills)</b> — <span className="font-mono">0:04 shot "Dock worker" | dissolve</span>. Cuts: <span className="font-mono">cut, dissolve, dip, whip left/right/up/down, push …, slide …, glide …, zoom through, flash, burn</span>, with an optional length like{' '}
            <span className="font-mono">dissolve 1.2s</span>. Moves change by themselves from shot to shot; name one with <span className="font-mono">push in, pull out, punch in, drift left/right, rise, sink, hold</span>.{' '}
            <span className="font-mono">focus 30% 40%</span> aims the push, <span className="font-mono">handheld</span> adds a slight shake, <span className="font-mono">archival</span> or{' '}
            <span className="font-mono">bw</span> grades it. <span className="font-mono">lower "Name" "Who they are"</span> is a lower third; <span className="font-mono">dateline "Place" "Year"</span> a stamp top left. <span className="font-mono">end | dip</span> stops the edit there (the MP4 is exactly that long), fading to black. The full list is in docs/EDIT_BEAT_GUIDE.md.
          </div>
          <div>
            <b>Layouts</b> — <span className="font-mono">split "A" "B"</span> (<span className="font-mono">| across</span> to stack), <span className="font-mono">grid "A" "B" "C" "D"</span>,{' '}
            <span className="font-mono">inset "A" | left</span>, <span className="font-mono">letterbox</span> … <span className="font-mono">letterbox off</span>. Reveals:{' '}
            <span className="font-mono">wipe left, iris, blinds</span>. Finish: <span className="font-mono">focus pull, defocus, sweep</span>. Grades:{' '}
            <span className="font-mono">neutral, archival, faded, punchy, night, bleach, emerald, bw, sepia</span>; <span className="font-mono">grade faded</span> on its own line sets it for every shot after.
          </div>
          <div>
            <b>Articles</b> — <span className="font-mono">article "The New York Times" "Headline" | by "Name" | date "Feb. 1, 2002" | section "World" | tilt up</span>, then{' '}
            <span className="font-mono">0:05 &gt; the paragraph exactly as printed, with *words in context*</span> and <span className="font-mono">0:08 highlight "a phrase"</span>. Tilts: up, down, left, right, flat;{' '}
            <span className="font-mono">| paper</span> for cream newsprint.
          </div>
          <div>
            <b>Maps, charts, timelines</b> — <span className="font-mono">map | dissolve</span> then lines like <span className="font-mono">0:05 &gt; China | names</span>,{' '}
            <span className="font-mono">0:08 &gt; Shenzhen -&gt; Hong Kong</span> (any map beat: invade, strike, badges, areas, eras…);{' '}
            <span className="font-mono">chart line "GDP" "trillion $" 1980=0.19 2000=1.2 2020=14.7</span> (also bar, pie; <span className="font-mono">| series "A" "B"</span> with 1980=1/2);{' '}
            <span className="font-mono">timeline 1978 "Reform" 1980 "Shenzhen zone" 1992 | stop 1992</span>. They cut in and out like shots.
          </div>
          <div>
            <b>Parallax shots</b> — <span className="font-mono">parallax "Background" + "Cut-out" right | push in | title "…" | caption "…"</span>; moves{' '}
            <span className="font-mono">push in, pull out, pan left/right, rise, sink, orbit, drift</span>; <span className="font-mono">grade film/bw/sepia/warm/cold</span>,{' '}
            <span className="font-mono">depth 1.5</span>, <span className="font-mono">fog</span>, <span className="font-mono">leak</span>. Cut-outs are PNGs with the background removed.
          </div>
          <div>
            <b>Networks and money</b> — <span className="font-mono">node "Commercial bank"</span> (round badge), <span className="font-mono">spokes pboc 6 | icon bank</span>,{' '}
            <span className="font-mono">send bank -&gt; pboc "¥7 billion"</span>, <span className="font-mono">exchange bank &lt;-&gt; pboc "¥7 billion" "$1 billion"</span>, <span className="font-mono">send all -&gt; pboc</span>,{' '}
            <span className="font-mono">tray | below pboc | token $ | as reserves</span> + <span className="font-mono">deposit reserves 5</span>, <span className="font-mono">grid 19 bank | as banks</span>,{' '}
            <span className="font-mono">stamp banks</span>, <span className="font-mono">stack 9 | behind eu | as fund</span>, <span className="font-mono">take fund 4 | right of fund</span>,{' '}
            <span className="font-mono">flag France on treasury</span>, <span className="font-mono">spotlight NAME</span>, <span className="font-mono">corner "Simplified explanation"</span>.
          </div>
          <div>
            <b>Page</b> — <span className="font-mono">section 3</span> (red §3 at the top left), <span className="font-mono">kicker "Chapter three · …"</span>,{' '}
            <span className="font-mono">title "Why factories are leaving *Germany*"</span> (starred words get a red-pen underline),{' '}
            <span className="font-mono">note "costs went up first"</span> (red italic, at the left edge), <span className="font-mono">source "Destatis, 2025"</span> (footnote).
          </div>
          <div>
            <b>Words</b> — <span className="font-mono">tag "…"</span> (highlighter), <span className="font-mono">label "…" "caption"</span> (small caps),{' '}
            <span className="font-mono">underline "…"</span>, <span className="font-mono">number "€4.2 bn" "note beside it"</span> (ledger figure),{' '}
            <span className="font-mono">callout "…"</span> (numbered), <span className="font-mono">text "…"</span>, <span className="font-mono">caption "Title" "Body"</span>,{' '}
            <span className="font-mono">stat "VALUE" "LABEL" "NOTE"</span>, <span className="font-mono">pins "A" "B" "C"</span>. Add <span className="font-mono">| box</span> to a tag or number for the older boxed look.
          </div>
          <div>
            <b>Infographics</b> — <span className="font-mono">meter "72%" "Renewables" | icon wind-turbine | segments 10</span> (progress bar),{' '}
            <span className="font-mono">gauge "63%" "Debt"</span> (ring), <span className="font-mono">meter 4.2 "Jobs" | max 10</span>,{' '}
            <span className="font-mono">flag DE "Germany"</span> (40 built-in countries; add <span className="font-mono">| round</span> or <span className="font-mono">| pole</span>),{' '}
            <span className="font-mono">pulse factory</span> to make a tense beat breathe, with <span className="font-mono">| beacon</span> or <span className="font-mono">| glow</span>,{' '}
            <span className="font-mono">| speed 1.4</span>, <span className="font-mono">| strength 1.8</span>.
          </div>
          <div>
            <b>Balance scale</b> — <span className="font-mono">balance worker bank | size 900 | center</span> (a two-pan scale, the left pan taking the first drawing and the right the second);{' '}
            <span className="font-mono">load scale</span> fills both pans, <span className="font-mono">tip scale right</span> drops the right pan while the left lifts (<span className="font-mono">left</span>, or degrees such as{' '}
            <span className="font-mono">tip scale 7</span>): add <span className="font-mono">| over 1.4</span> for a slower tip, and{' '}
            <span className="font-mono">swap scale left money-bag</span> to change a pan's drawing part-way through. The flat character drawings are built in too (<span className="font-mono">illustrated-man</span>).
          </div>
          <div>
            <b>Marks</b> — <span className="font-mono">arrow A -&gt; B</span> (dot, thin curve, small head; <span className="font-mono">| pen</span> for the red pen,{' '}
            <span className="font-mono">| bold</span>, <span className="font-mono">| dashed</span>), <span className="font-mono">route A -&gt; B</span> (a token makes one trip to its target; add <span className="font-mono">| speed 1.2</span>),{' '}
            <span className="font-mono">brace A, B, C "note"</span>, <span className="font-mono">circle NAME</span>, <span className="font-mono">line A -&gt; B</span>,{' '}
            <span className="font-mono">flow A, B, C -&gt; D</span> (weaving ribbons).
          </div>
          <div>
            <b>Camera and scenes</b> — <span className="font-mono">focus NAME | zoom 1.4</span>, <span className="font-mono">wide</span>,{' '}
            <span className="font-mono">hide NAME</span>, <span className="font-mono">clear</span>, <span className="font-mono">disc NAME</span>.
          </div>
          <div>
            <b>Settings</b> — place: <span className="font-mono">center, left, right, top, bottom, top left…, below X, above X, left of X, right of X, at 30% 60%</span>; size:{' '}
            <span className="font-mono">size 400, height 300, big, huge, giant, small</span>; entrance: <span className="font-mono">fade, rise, drop, pop, zoom, wipe, draw, type, blur, from left, from right, over 1.2</span>; while on:{' '}
            <span className="font-mono">float, pulse, drift, still</span>; look: <span className="font-mono">disc, gray, shadow, no blend, condensed, colour #C8402B</span>; arrows:{' '}
            <span className="font-mono">pen, route, thin, bold, dashed, straight, curve 0.4, dots</span>; numbers: <span className="font-mono">count</span>; names: <span className="font-mono">as NAME</span>, <span className="font-mono">icon NAME</span>; <span className="font-mono">keep</span> stays through clears.
          </div>
          <div>Anything without a place is laid out for you: titles sit top left, pictures share a row across the page, words sit under the picture before them, notes go at the left edge beside it, callouts stack, stat cards and meters form a grid, and flags share a row.</div>
        </div>
      </details>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Elements                                                            */
/* ------------------------------------------------------------------ */

const POSITION_PRESETS: { label: string; x: number; y: number }[] = [
  { label: '↖', x: 0.2, y: 0.25 },
  { label: '↑', x: 0.5, y: 0.22 },
  { label: '↗', x: 0.8, y: 0.25 },
  { label: '←', x: 0.2, y: 0.5 },
  { label: '•', x: 0.5, y: 0.5 },
  { label: '→', x: 0.8, y: 0.5 },
  { label: '↙', x: 0.2, y: 0.78 },
  { label: '↓', x: 0.5, y: 0.8 },
  { label: '↘', x: 0.8, y: 0.78 },
];

const AnchorEditor: React.FC<{
  label: string;
  anchor: MotionAnchor;
  elements: MotionElement[];
  selfId: string;
  onChange: (anchor: MotionAnchor) => void;
}> = ({ label, anchor, elements, selfId, onChange }) => {
  const options = [
    { value: '', label: 'A point (x, y)' },
    ...elements
      .filter((element) => element.id !== selfId && element.kind !== 'arrow' && element.kind !== 'flow' && element.kind !== 'line')
      .map((element) => ({ value: element.id, label: `${KIND_LABEL[element.kind]}: ${element.name || element.text || element.id}` })),
  ];
  return (
    <div className="mb-2 rounded-sm border border-[var(--studio-border)] p-2">
      <SelectField
        label={label}
        value={anchor.elementId ?? ''}
        options={options}
        onChange={(value) => onChange(value ? anchorTo(value, anchor.side) : anchorAt(anchor.x || 960, anchor.y || 540))}
      />
      {anchor.elementId ? (
        <SelectField
          label="Which side"
          value={anchor.side}
          options={[
            { value: 'auto', label: 'Facing the other end' },
            { value: 'top', label: 'Top' },
            { value: 'bottom', label: 'Bottom' },
            { value: 'left', label: 'Left' },
            { value: 'right', label: 'Right' },
            { value: 'center', label: 'Centre' },
          ]}
          onChange={(side) => onChange({ ...anchor, side: side as MotionAnchor['side'] })}
        />
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <NumberField label={anchor.elementId ? 'Nudge x' : 'x (px)'} value={anchor.x} onChange={(x) => onChange({ ...anchor, x: finite(x, 0) })} />
        <NumberField label={anchor.elementId ? 'Nudge y' : 'y (px)'} value={anchor.y} onChange={(y) => onChange({ ...anchor, y: finite(y, 0) })} />
      </div>
    </div>
  );
};

const ElementFields: React.FC<{ project: MotionProject; element: MotionElement; update: (patch: Partial<MotionElement>) => void }> = ({
  project,
  element,
  update,
}) => {
  const { palette, elements } = project.content;
  const { width: W, height: H } = project.canvas;
  const images = project.assets.filter((asset) => asset.kind === 'image');
  const assetOptions = [
    { value: '', label: 'None' },
    ...images.map((asset) => ({ value: asset.id, label: asset.name })),
    ...BUILT_IN_ICONS.map((icon) => ({ value: icon.id, label: `Built-in: ${icon.label}` })),
  ];
  const connector = element.kind === 'arrow' || element.kind === 'flow' || element.kind === 'line';

  return (
    <div>
      <TextField label="Name (beats use it)" value={element.name} onChange={(name) => update({ name })} />

      {element.kind === 'image' ? (
        <>
          <SelectField label="Picture" value={element.assetId ?? ''} options={assetOptions} onChange={(value) => update({ assetId: value || null })} />
          <SegmentedControl label="Fit" value={element.fit} options={[{ value: 'contain', label: 'Whole picture' }, { value: 'cover', label: 'Fill the box' }]} onChange={(fit) => update({ fit })} />
          <ToggleRow label="Blend white paper into the background" checked={element.blendWhite} onChange={(blendWhite) => update({ blendWhite })} />
          {isBuiltInIcon(element.assetId ?? '') ? <OptionalColor label="Pictogram colour" value={element.color} automatic={palette.accent} onChange={(color) => update({ color })} /> : null}
          <SliderField label="Black and white" value={Math.round(element.grayscale * 100)} min={0} max={100} suffix="%" onChange={(value) => update({ grayscale: value / 100 })} />
          <NumberField label="Rounded corners (px)" value={element.cornerRadius} min={0} onChange={(cornerRadius) => update({ cornerRadius: Math.max(0, finite(cornerRadius, 0)) })} />
        </>
      ) : null}

      {element.kind === 'text' || element.kind === 'stat' ? (
        <>
          {element.kind === 'text' ? (
            <SelectField
              label="Style"
              value={element.textStyle}
              options={[
                { value: 'highlight', label: 'Highlighter' },
                { value: 'underline', label: 'Red-pen underline' },
                { value: 'smallcaps', label: 'Small caps + caption' },
                { value: 'note', label: 'Margin note (red italic)' },
                { value: 'callout', label: 'Numbered callout' },
                { value: 'ledger', label: 'Ledger figure (double rule)' },
                { value: 'heading', label: 'Heading (*word* = underlined)' },
                { value: 'kicker', label: 'Kicker (red small caps)' },
                { value: 'section', label: 'Section mark (§3)' },
                { value: 'footnote', label: 'Footnote / source' },
                { value: 'plain', label: 'Plain text' },
                { value: 'caption', label: 'Caption box (title and body)' },
                { value: 'tag', label: 'Tag (accent box)' },
                { value: 'label', label: 'Label with a rule under it' },
                { value: 'number', label: 'Big accent number' },
              ]}
              onChange={(value) => update({ textStyle: value as MotionElement['textStyle'] })}
            />
          ) : null}
          <TextAreaField label={element.kind === 'stat' ? 'Number' : 'Text'} value={element.text} rows={2} onChange={(text) => update({ text })} />
          {element.kind === 'stat' || ['caption', 'number', 'smallcaps', 'kicker', 'ledger', 'highlight', 'underline'].includes(element.textStyle) ? (
            <TextAreaField
              label={element.kind === 'stat' ? 'Label' : element.textStyle === 'ledger' ? 'Note beside it' : element.textStyle === 'highlight' || element.textStyle === 'underline' ? 'Red note under it' : 'Second line'}
              value={element.subtext}
              rows={2}
              onChange={(subtext) => update({ subtext })}
            />
          ) : null}
          {element.textStyle === 'callout' && element.kind === 'text' ? <TextField label="Number in the circle" value={element.note} onChange={(note) => update({ note })} /> : null}
          {element.kind === 'stat' ? (
            <>
              <TextField label="Small note" value={element.note} onChange={(note) => update({ note })} />
              <SelectField label="Icon" value={element.iconAssetId ?? ''} options={assetOptions} onChange={(value) => update({ iconAssetId: value || null })} />
            </>
          ) : null}
          <div className="grid grid-cols-2 gap-x-3">
            <SelectField
              label="Typeface"
              value={element.font === 'serif' ? 'sans' : element.font}
              options={[
                { value: 'sans', label: 'Sans' },
                { value: 'condensed', label: 'Condensed' },
              ]}
              onChange={(value) => update({ font: value as MotionElement['font'] })}
            />
            <NumberField label="Size (px)" value={element.fontSize} min={4} max={600} onChange={(fontSize) => update({ fontSize: Math.max(4, finite(fontSize, 40)) })} />
            <NumberField label="Weight" value={element.fontWeight} min={100} max={900} step={100} onChange={(value) => update({ fontWeight: Math.round(Math.max(100, Math.min(900, finite(value, 600))) / 100) * 100 })} />
            <NumberField label="Letter spacing" value={element.letterSpacing} step={0.5} onChange={(letterSpacing) => update({ letterSpacing: finite(letterSpacing, 0) })} />
          </div>
          <SegmentedControl
            label="Align"
            value={element.align}
            options={[
              { value: 'left', label: 'Left' },
              { value: 'center', label: 'Centre' },
              { value: 'right', label: 'Right' },
            ]}
            onChange={(align) => update({ align })}
          />
          <ToggleRow label="Capital letters" checked={element.uppercase} onChange={(uppercase) => update({ uppercase })} />
          <ToggleRow label="Count the number up as it enters" checked={element.countUp} onChange={(countUp) => update({ countUp })} />
          <OptionalColor
            label="Text colour"
            value={element.color}
            automatic={
              element.textStyle === 'tag'
                ? palette.onAccent
                : element.textStyle === 'number' || element.kind === 'stat'
                  ? palette.accent
                  : element.textStyle === 'note' || element.textStyle === 'kicker' || element.textStyle === 'section'
                    ? palette.pen
                    : element.textStyle === 'footnote'
                      ? palette.muted
                      : palette.ink
            }
            onChange={(color) => update({ color })}
          />
          {element.kind === 'stat' || ['tag', 'label', 'caption', 'highlight', 'underline', 'callout'].includes(element.textStyle) ? (
            <OptionalColor
              label={element.textStyle === 'label' ? 'Rule colour' : element.textStyle === 'highlight' ? 'Highlighter colour' : element.textStyle === 'underline' ? 'Pen colour' : element.textStyle === 'callout' ? 'Circle colour' : 'Box colour'}
              value={element.fill}
              automatic={
                element.kind === 'stat' || element.textStyle === 'caption'
                  ? palette.card
                  : element.textStyle === 'highlight'
                    ? palette.highlight
                    : element.textStyle === 'underline' || element.textStyle === 'callout'
                      ? palette.pen
                      : palette.accent
              }
              onChange={(fill) => update({ fill })}
            />
          ) : null}
        </>
      ) : null}

      {element.kind === 'meter' ? (
        <>
          <SegmentedControl
            label="Meter"
            value={element.meterStyle}
            options={[
              { value: 'bar', label: 'Progress bar' },
              { value: 'ring', label: 'Ring gauge' },
            ]}
            onChange={(meterStyle) => update({ meterStyle })}
          />
          <TextField label="Label" value={element.text} onChange={(text) => update({ text })} />
          <TextField label="Note under it" value={element.note} onChange={(note) => update({ note })} />
          <div className="grid grid-cols-2 gap-x-3">
            <NumberField label="Value" value={element.value} onChange={(value) => update({ value: finite(value, 0) })} />
            <NumberField label="Out of (maximum)" value={element.valueMax} min={0.0001} onChange={(valueMax) => update({ valueMax: Math.max(0.0001, finite(valueMax, 100)) })} />
            <NumberField label="Decimals" value={element.valueDecimals} min={0} max={6} step={1} onChange={(valueDecimals) => update({ valueDecimals: Math.round(Math.max(0, Math.min(6, finite(valueDecimals, 0)))) })} />
            <NumberField label="Segments (0 = smooth)" value={element.segments} min={0} max={100} step={1} onChange={(segments) => update({ segments: Math.round(Math.max(0, Math.min(100, finite(segments, 0)))) })} />
            <TextField label="Prefix" value={element.valuePrefix} onChange={(valuePrefix) => update({ valuePrefix })} />
            <TextField label="Suffix" value={element.valueSuffix} onChange={(valueSuffix) => update({ valueSuffix })} />
            <NumberField label="Bar / ring thickness" value={element.strokeWidth} min={0.5} max={200} step={0.5} onChange={(strokeWidth) => update({ strokeWidth: Math.max(0.5, finite(strokeWidth, 18)) })} />
            <div />
          </div>
          <ToggleRow label="Show the value" checked={element.showValue} onChange={(showValue) => update({ showValue })} />
          <ToggleRow label="Count the value up as it enters" checked={element.countUp} onChange={(countUp) => update({ countUp })} />
          <SelectField label="Icon" value={element.iconAssetId ?? ''} options={assetOptions} onChange={(value) => update({ iconAssetId: value || null })} />
          <OptionalColor label="Filled part" value={element.fill} automatic={palette.accent} onChange={(fill) => update({ fill })} />
          <OptionalColor label="Unfilled track" value={element.trackColor} automatic={palette.muted} onChange={(trackColor) => update({ trackColor })} />
          <OptionalColor label="Value colour" value={element.color} automatic={palette.accent} onChange={(color) => update({ color })} />
          <div className="grid grid-cols-2 gap-x-3">
            <NumberField label="Value size (px)" value={element.fontSize} min={4} max={600} onChange={(fontSize) => update({ fontSize: Math.max(4, finite(fontSize, 46)) })} />
            <NumberField label="Weight" value={element.fontWeight} min={100} max={900} step={100} onChange={(value) => update({ fontWeight: Math.round(Math.max(100, Math.min(900, finite(value, 700))) / 100) * 100 })} />
          </div>
        </>
      ) : null}

      {element.kind === 'flag' ? (
        <>
          <SelectField
            label="Country"
            value={element.flagCode}
            options={FLAG_COUNTRIES.map((flag) => ({ value: flag.iso2, label: flag.name }))}
            onChange={(flagCode) => update({ flagCode })}
          />
          <SegmentedControl
            label="Flag shape"
            value={element.flagShape}
            options={[
              { value: 'rect', label: 'Rectangle' },
              { value: 'round', label: 'Round badge' },
            ]}
            onChange={(flagShape) => update({ flagShape })}
          />
          <ToggleRow label="Hang it from a pole" checked={element.flagPole} onChange={(flagPole) => update({ flagPole })} />
          <TextField label="Caption" value={element.text} onChange={(text) => update({ text })} />
          <TextField label="Under the caption" value={element.subtext} onChange={(subtext) => update({ subtext })} />
          <NumberField label="Flag width (px)" value={element.width} min={40} onChange={(width) => update({ width: Math.max(40, finite(width, 300)) })} />
          <NumberField label="Rounded corners (px)" value={element.cornerRadius} min={0} onChange={(cornerRadius) => update({ cornerRadius: Math.max(0, finite(cornerRadius, 0)) })} />
          <div className="grid grid-cols-2 gap-x-3">
            <NumberField label="Caption size (px)" value={element.fontSize} min={4} max={600} onChange={(fontSize) => update({ fontSize: Math.max(4, finite(fontSize, 30)) })} />
            <NumberField label="Weight" value={element.fontWeight} min={100} max={900} step={100} onChange={(value) => update({ fontWeight: Math.round(Math.max(100, Math.min(900, finite(value, 600))) / 100) * 100 })} />
          </div>
          <OptionalColor label="Caption colour" value={element.color} automatic={palette.ink} onChange={(color) => update({ color })} />
        </>
      ) : null}

      {element.kind === 'pulse' ? (
        <>
          <SelectField
            label="Pulse style"
            value={element.pulseStyle}
            options={[
              { value: 'ring', label: 'Expanding ring' },
              { value: 'beacon', label: 'Beacon of rings' },
              { value: 'glow', label: 'Soft glow' },
            ]}
            onChange={(pulseStyle) => update({ pulseStyle: pulseStyle as MotionElement['pulseStyle'] })}
          />
          <SelectField
            label="Pulse around"
            value={element.pulseTarget ?? ''}
            options={[
              { value: '', label: 'Its own box' },
              ...elements.filter((entry) => entry.id !== element.id).map((entry) => ({ value: entry.id, label: entry.name || entry.kind })),
            ]}
            onChange={(value) => update({ pulseTarget: value || null })}
          />
          <SliderField label="Speed" value={Math.round(element.pulseSpeed * 100)} min={10} max={500} suffix="%" onChange={(value) => update({ pulseSpeed: value / 100 })} />
          <SliderField label="Strength" value={Math.round(element.pulseIntensity * 100)} min={10} max={400} suffix="%" onChange={(value) => update({ pulseIntensity: value / 100 })} />
          <NumberField label="Ring thickness (px)" value={element.strokeWidth} min={0.5} onChange={(strokeWidth) => update({ strokeWidth: Math.max(0.5, finite(strokeWidth, 4)) })} />
          <OptionalColor label="Colour" value={element.pulseColor} automatic={palette.pen} onChange={(pulseColor) => update({ pulseColor })} />
        </>
      ) : null}

      {element.kind === 'shape' ? (
        <>
          <SelectField
            label="Shape"
            value={element.shape}
            options={[
              { value: 'disc', label: 'Soft disc' },
              { value: 'ring', label: 'Ring' },
              { value: 'rect', label: 'Rectangle' },
              { value: 'rounded', label: 'Rounded box' },
              { value: 'pen-circle', label: 'Hand-drawn circle (red pen)' },
            ]}
            onChange={(value) => update({ shape: value as MotionElement['shape'] })}
          />
          {element.shape === 'pen-circle' ? (
            <OptionalColor label="Pen colour" value={element.strokeColor} automatic={palette.pen} onChange={(strokeColor) => update({ strokeColor })} />
          ) : (
            <>
              <OptionalColor label="Colour" value={element.fill} automatic={palette.accent} onChange={(fill) => update({ fill })} />
              <SliderField label="Soft edge" value={element.softness} min={0} max={120} suffix="px" onChange={(softness) => update({ softness })} />
            </>
          )}
          {element.shape === 'ring' || element.shape === 'pen-circle' ? <NumberField label="Ring thickness" value={element.strokeWidth} min={1} onChange={(strokeWidth) => update({ strokeWidth: Math.max(1, finite(strokeWidth, 6)) })} /> : null}
        </>
      ) : null}

      {connector ? (
        <>
          {element.kind === 'flow' ? (
            <>
              {(element.sources.length ? element.sources : [element.from]).map((source, index) => (
                <div key={index} className="relative">
                  <AnchorEditor
                    label={`From ${index + 1}`}
                    anchor={source}
                    elements={elements}
                    selfId={element.id}
                    onChange={(anchor) => {
                      const sources = [...(element.sources.length ? element.sources : [element.from])];
                      sources[index] = anchor;
                      update({ sources });
                    }}
                  />
                  {element.sources.length > 1 ? (
                    <button type="button" className="absolute right-2 top-2 text-[var(--studio-ink-muted)] hover:text-[var(--studio-danger)]" aria-label="Remove start" onClick={() => update({ sources: element.sources.filter((_, i) => i !== index) })}>
                      <Trash2 size={12} strokeWidth={2} />
                    </button>
                  ) : null}
                </div>
              ))}
              <button type="button" className={cn(button, 'mb-2 w-full')} onClick={() => update({ sources: [...(element.sources.length ? element.sources : [element.from]), anchorAt(200, 300 + element.sources.length * 120)] })}>
                <Plus size={13} strokeWidth={2} /> Add a starting point
              </button>
            </>
          ) : (
            <AnchorEditor label="From" anchor={element.from} elements={elements} selfId={element.id} onChange={(from) => update({ from })} />
          )}
          <AnchorEditor label="To" anchor={element.to} elements={elements} selfId={element.id} onChange={(to) => update({ to })} />
          {element.kind !== 'flow' ? (
            <SelectField
              label="Line"
              value={element.arrowStyle}
              options={[
                { value: 'editorial', label: 'Editorial (dot, thin curve, small head)' },
                { value: 'pen', label: 'Red pen (tapered, hooked head)' },
                { value: 'route', label: 'Route (dashes and a moving token)' },
                { value: 'brace', label: 'Brace (groups things)' },
                { value: 'thin', label: 'Thin' },
                { value: 'dashed', label: 'Dashed' },
                { value: 'bold', label: 'Bold' },
              ]}
              onChange={(value) => {
                const arrowStyle = value as MotionElement['arrowStyle'];
                update({ arrowStyle, strokeWidth: arrowStyle === 'bold' ? Math.max(element.strokeWidth, 14) : arrowStyle === 'brace' ? 5 : Math.min(element.strokeWidth, 5) });
              }}
            />
          ) : null}
          <SliderField label="Thickness" value={element.strokeWidth} min={1} max={60} step={0.5} suffix="px" onChange={(strokeWidth) => update({ strokeWidth })} />
          {element.kind === 'flow' ? (
            <SliderField label="Weave" value={Math.round(element.waviness * 100)} min={0} max={100} suffix="%" onChange={(value) => update({ waviness: value / 100 })} />
          ) : (
            <SliderField label="Bend" value={Math.round(element.curve * 100)} min={-100} max={100} suffix="%" onChange={(value) => update({ curve: value / 100 })} />
          )}
          <ToggleRow label="Arrow head" checked={element.head} onChange={(head) => update({ head })} />
          {element.kind === 'line' ? (
            <div className="flex gap-4">
              <ToggleRow label="Dot at start" checked={element.dotStart} onChange={(dotStart) => update({ dotStart })} />
              <ToggleRow label="Dot at end" checked={element.dotEnd} onChange={(dotEnd) => update({ dotEnd })} />
            </div>
          ) : null}
          <OptionalColor
            label="Colour"
            value={element.strokeColor}
            automatic={element.arrowStyle === 'pen' || element.arrowStyle === 'brace' ? palette.pen : element.arrowStyle === 'bold' && element.kind !== 'flow' ? palette.accent : palette.ink}
            onChange={(strokeColor) => update({ strokeColor })}
          />
        </>
      ) : null}

      {!connector ? (
        <>
          <SubHeading>Place</SubHeading>
          <div className="mb-2 grid w-28 grid-cols-3 gap-1">
            {POSITION_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                className="h-7 rounded-sm border border-[var(--studio-border)] text-[12px] hover:border-[var(--studio-accent)]"
                onClick={() => update({ x: Math.round(preset.x * W), y: Math.round(preset.y * H) })}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-x-3">
            <NumberField label="Across (px)" value={element.x} onChange={(x) => update({ x: Math.round(finite(x, 960)) })} />
            <NumberField label="Down (px)" value={element.y} onChange={(y) => update({ y: Math.round(finite(y, 540)) })} />
            <NumberField label={element.kind === 'text' ? 'Max width' : 'Width'} value={element.width} min={1} onChange={(width) => update({ width: Math.max(1, finite(width, 400)) })} />
            {element.kind !== 'text' ? <NumberField label="Height" value={element.height} min={1} onChange={(height) => update({ height: Math.max(1, finite(height, 300)) })} /> : <div />}
            <NumberField label="Rotation (°)" value={element.rotation} min={-360} max={360} onChange={(rotation) => update({ rotation: finite(rotation, 0) })} />
          </div>
          {element.kind !== 'shape' ? (
            <>
              <ToggleRow label="Soft circle behind" checked={element.disc} onChange={(disc) => update({ disc })} />
              {element.disc ? (
                <>
                  <SliderField label="Circle size" value={Math.round(element.discScale * 100)} min={10} max={300} suffix="%" onChange={(value) => update({ discScale: value / 100 })} />
                  <OptionalColor label="Circle colour" value={element.discColor} automatic={palette.accent} onChange={(discColor) => update({ discColor })} />
                </>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}
      <SliderField label="Opacity" value={Math.round(element.opacity * 100)} min={0} max={100} suffix="%" onChange={(value) => update({ opacity: value / 100 })} />

      <SubHeading>Timing (seconds)</SubHeading>
      <div className="grid grid-cols-2 gap-x-3">
        <SelectField label="Comes in" value={element.enter} options={ENTER_OPTIONS} onChange={(value) => update({ enter: value as MotionEnter })} />
        <NumberField label="At (s)" value={element.enterAt} min={0} step={0.1} onChange={(enterAt) => update({ enterAt: Math.max(0, finite(enterAt, 0)) })} />
        <NumberField label="Taking (s)" value={element.enterDuration} min={0} step={0.1} onChange={(enterDuration) => update({ enterDuration: Math.max(0, finite(enterDuration, 0.6)) })} />
        <SelectField label="Easing" value={element.easing} options={EASING_OPTIONS} onChange={(value) => update({ easing: value as EasingName })} />
        <SelectField label="Leaves" value={element.exit} options={EXIT_OPTIONS} onChange={(value) => update({ exit: value as MotionExit })} />
        <NumberField label="At (s, 0 = stays)" value={element.exitAt ?? 0} min={0} step={0.1} onChange={(value) => update({ exitAt: value > 0 ? Math.max(element.enterAt + 0.1, finite(value, element.enterAt + 3)) : null })} />
        <NumberField label="Taking (s)" value={element.exitDuration} min={0} step={0.1} onChange={(exitDuration) => update({ exitDuration: Math.max(0, finite(exitDuration, 0.4)) })} />
        <SelectField
          label="While on screen"
          value={element.loop}
          options={[
            { value: 'none', label: 'Still' },
            { value: 'drift', label: 'Slow push-in' },
            { value: 'float', label: 'Gentle float' },
            { value: 'pulse', label: 'Pulse' },
          ]}
          onChange={(value) => update({ loop: value as MotionElement['loop'] })}
        />
      </div>
      {element.loop !== 'none' ? (
        <SliderField label="How much" value={Math.round(element.loopAmount * 100)} min={0} max={300} suffix="%" onChange={(value) => update({ loopAmount: value / 100 })} />
      ) : null}
    </div>
  );
};

export const MotionElementsPanel: React.FC<{ project: MotionProject }> = ({ project }) => {
  const { updateMotion } = useWorkspace();
  const [open, setOpen] = useState<string | null>(null);
  const elements = project.content.elements;
  const setElements = (next: MotionElement[]) => updateMotion((current) => ({ ...current, content: { ...current.content, elements: next } }));
  const update = (id: string, patch: Partial<MotionElement>) =>
    updateMotion((current) => ({
      ...current,
      content: { ...current.content, elements: current.content.elements.map((element) => (element.id === id ? { ...element, ...patch } : element)) },
    }));
  const add = (kind: MotionElementKind) => {
    const last = elements[elements.length - 1];
    const at = last ? Math.round((last.enterAt + 1) * 10) / 10 : 0.5;
    const element = newMotionElement(kind, { name: `${KIND_LABEL[kind].toLowerCase()} ${elements.length + 1}`, enterAt: at });
    setElements([...elements, element]);
    setOpen(element.id);
  };

  return (
    <div>
      <p className="mb-2 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
        Everything on screen, back to front. Open one to change its look, place and timing.
      </p>
      {elements.map((element, index) => {
        const isOpen = open === element.id;
        return (
          <div key={element.id} className="mb-2 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-bg)]">
            <div className="flex items-center gap-2 px-2.5 py-2">
              <button type="button" className="flex min-w-0 flex-1 items-center gap-1.5 text-left" onClick={() => setOpen(isOpen ? null : element.id)}>
                {isOpen ? <ChevronUp size={13} strokeWidth={2} /> : <ChevronDown size={13} strokeWidth={2} />}
                <span className={cn('truncate text-[12px] font-semibold', element.enabled ? 'text-[var(--studio-ink)]' : 'text-[var(--studio-ink-muted)] line-through')}>
                  {element.name || element.text || KIND_LABEL[element.kind]}
                </span>
                <span className="shrink-0 text-[10px] text-[var(--studio-ink-muted)]">
                  {KIND_LABEL[element.kind]} · {element.enterAt.toFixed(1)}s
                </span>
              </button>
              <input type="checkbox" aria-label="Show" checked={element.enabled} onChange={(event) => update(element.id, { enabled: event.target.checked })} className="h-3.5 w-3.5 accent-[var(--studio-accent)]" />
              <button type="button" className={iconButton} aria-label="Move back" disabled={index === 0} onClick={() => {
                const next = [...elements];
                [next[index - 1], next[index]] = [next[index], next[index - 1]];
                setElements(next);
              }}>
                <ChevronUp size={13} strokeWidth={2} />
              </button>
              <button type="button" className={iconButton} aria-label="Move forward" disabled={index === elements.length - 1} onClick={() => {
                const next = [...elements];
                [next[index + 1], next[index]] = [next[index], next[index + 1]];
                setElements(next);
              }}>
                <ChevronDown size={13} strokeWidth={2} />
              </button>
              <button type="button" className={iconButton} aria-label="Duplicate" onClick={() => {
                const copy = { ...element, id: motionId(element.kind), name: `${element.name} copy`, x: element.x + 40, y: element.y + 40 };
                setElements([...elements.slice(0, index + 1), copy, ...elements.slice(index + 1)]);
              }}>
                <Copy size={13} strokeWidth={2} />
              </button>
              <button type="button" className="text-[var(--studio-ink-muted)] hover:text-[var(--studio-danger)]" aria-label="Remove" onClick={() => setElements(elements.filter((entry) => entry.id !== element.id))}>
                <Trash2 size={13} strokeWidth={2} />
              </button>
            </div>
            {isOpen ? (
              <div className="border-t border-[var(--studio-border)] px-2.5 pb-1 pt-3">
                <ElementFields project={project} element={element} update={(patch) => update(element.id, patch)} />
              </div>
            ) : null}
          </div>
        );
      })}
      <SubHeading>Add</SubHeading>
      <div className="grid grid-cols-2 gap-2">
        {(Object.keys(KIND_LABEL) as MotionElementKind[]).map((kind) => (
          <button key={kind} type="button" className={button} onClick={() => add(kind)}>
            <Plus size={13} strokeWidth={2} />
            {KIND_LABEL[kind]}
          </button>
        ))}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Scene (right panel)                                                 */
/* ------------------------------------------------------------------ */

export const MotionScenePanel: React.FC<{ project: MotionProject }> = ({ project }) => {
  const { updateMotion } = useWorkspace();
  const { content, animation } = project;
  const set = (patch: Partial<MotionProject['content']>) => updateMotion((current) => ({ ...current, content: { ...current.content, ...patch } }));
  const setPalette = (patch: Partial<MotionProject['content']['palette']>) => set({ palette: { ...content.palette, ...patch } });
  const keys = [...content.camera].sort((a, b) => a.at - b.at);
  const setKey = (id: string, patch: Partial<(typeof keys)[number]>) => set({ camera: content.camera.map((key) => (key.id === id ? { ...key, ...patch } : key)) });

  return (
    <div>
      <SubHeading>Colours</SubHeading>
      <div className="grid grid-cols-2 gap-x-3">
        <ColorField label="Accent" value={content.palette.accent} onChange={(accent) => isHex(accent) && setPalette({ accent })} />
        <ColorField label="Red pen" value={content.palette.pen} onChange={(pen) => isHex(pen) && setPalette({ pen })} />
        <ColorField label="Highlighter" value={content.palette.highlight} onChange={(highlight) => isHex(highlight) && setPalette({ highlight })} />
        <ColorField label="Ink" value={content.palette.ink} onChange={(ink) => isHex(ink) && setPalette({ ink })} />
        <ColorField label="Muted text" value={content.palette.muted} onChange={(muted) => isHex(muted) && setPalette({ muted })} />
        <ColorField label="Cards" value={content.palette.card} onChange={(card) => isHex(card) && setPalette({ card })} />
        <ColorField label="Text on accent" value={content.palette.onAccent} onChange={(onAccent) => isHex(onAccent) && setPalette({ onAccent })} />
      </div>
      <button
        type="button"
        className="mb-3 text-[11px] text-[var(--studio-accent)] underline decoration-dotted"
        onClick={() =>
          updateMotion((current) => ({
            ...current,
            background: { ...FLAT_MOTION_BACKGROUND },
            content: { ...current.content, palette: defaultMotionPalette(), echo: { ...current.content.echo, enabled: false } },
          }))
        }
      >
        Use the Flat Infographic look (colours, clean background, no echo)
      </button>

      <SubHeading>Echo behind the scene</SubHeading>
      <ToggleRow label="Faded, blurred copy of the scene behind it" checked={content.echo.enabled} onChange={(enabled) => set({ echo: { ...content.echo, enabled } })} />
      {content.echo.enabled ? (
        <>
          <SliderField label="Strength" value={Math.round(content.echo.opacity * 100)} min={0} max={60} suffix="%" onChange={(value) => set({ echo: { ...content.echo, opacity: value / 100 } })} />
          <SliderField label="Blur" value={content.echo.blur} min={0} max={40} suffix="px" onChange={(blur) => set({ echo: { ...content.echo, blur } })} />
          <SliderField label="Enlarged" value={Math.round(content.echo.scale * 100)} min={100} max={250} suffix="%" onChange={(value) => set({ echo: { ...content.echo, scale: value / 100 } })} />
        </>
      ) : null}

      <SubHeading>Camera</SubHeading>
      <SliderField label="Slow push-in over the clip" value={Math.round(content.drift * 100)} min={0} max={20} suffix="%" onChange={(value) => set({ drift: value / 100 })} />
      <SelectField label="Camera easing" value={content.cameraEasing} options={EASING_OPTIONS} onChange={(value) => set({ cameraEasing: value as EasingName })} />
      <p className="mb-2 text-[11px] leading-snug text-[var(--studio-ink-muted)]">Each move arrives at its time, travelling over the 1.2 seconds before it.</p>
      {keys.map((key) => (
        <div key={key.id} className="mb-2 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-bg)] p-2">
          <div className="mb-1 flex justify-end">
            <button type="button" aria-label="Remove camera move" className="text-[var(--studio-ink-muted)] hover:text-[var(--studio-danger)]" onClick={() => set({ camera: content.camera.filter((entry) => entry.id !== key.id) })}>
              <Trash2 size={12} strokeWidth={2} />
            </button>
          </div>
          <SelectField
            label="Look at"
            value=""
            options={[{ value: '', label: 'Pick an element to centre on…' }, ...content.elements.filter((element) => element.kind !== 'arrow' && element.kind !== 'flow' && element.kind !== 'line').map((element) => ({ value: element.id, label: element.name || element.text || element.id }))]}
            onChange={(id) => {
              const element = content.elements.find((entry) => entry.id === id);
              if (element) setKey(key.id, { x: element.x, y: element.y });
            }}
          />
          <div className="grid grid-cols-2 gap-x-3">
            <NumberField label="Arrives at (s)" value={key.at} min={0} step={0.1} onChange={(at) => setKey(key.id, { at: Math.max(0, finite(at, key.at)) })} />
            <NumberField label="Zoom" value={key.zoom} min={0.2} max={20} step={0.05} onChange={(zoom) => setKey(key.id, { zoom: Math.max(0.2, finite(zoom, 1)) })} />
            <NumberField label="Centre x" value={key.x} onChange={(x) => setKey(key.id, { x: finite(x, 960) })} />
            <NumberField label="Centre y" value={key.y} onChange={(y) => setKey(key.id, { y: finite(y, 540) })} />
          </div>
        </div>
      ))}
      <button
        type="button"
        className={cn(button, 'w-full')}
        onClick={() => set({ camera: [...content.camera, newCameraKey((keys[keys.length - 1]?.at ?? 0) + 2, project.canvas.width / 2, project.canvas.height / 2, 1)] })}
      >
        <Plus size={13} strokeWidth={2} /> Add a camera move
      </button>

      <SubHeading>Start and end</SubHeading>
      <div className="grid grid-cols-2 gap-x-3">
        <NumberField label="Fade up (s)" value={animation.fadeIn} min={0} step={0.1} onChange={(fadeIn) => updateMotion((current) => ({ ...current, animation: { ...current.animation, fadeIn: Math.max(0, finite(fadeIn, 0.3)) } }))} />
        <NumberField label="Fade down (s)" value={animation.fadeOut} min={0} step={0.1} onChange={(fadeOut) => updateMotion((current) => ({ ...current, animation: { ...current.animation, fadeOut: Math.max(0, finite(fadeOut, 0.4)) } }))} />
      </div>
    </div>
  );
};
