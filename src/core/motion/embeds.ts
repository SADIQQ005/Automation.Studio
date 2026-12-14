import type { AssetRef, CanvasSettings, ChartProject, ChartType, MapEra, MapProject, MapStateLabel, MapStateShape, MapStoryStep, MatchCutDirection, MatchCutProject, MatchCutShot, ThemeColors, ThemeSettings, TimelineProject, VintageAspect, VintageProject } from '../types';
import { SAMPLE_MAP_PROJECT, SAMPLE_MATCHCUT_PROJECT, SAMPLE_PROJECTS, SAMPLE_TIMELINE_PROJECT, SAMPLE_VINTAGE_PROJECT } from '../project';
import { VINTAGE_PRESETS } from '../vintage/presets';
import { defaultVintageFocusBox, defaultVintageTvFrame, defaultVintageWatermark } from '../vintage/defaults';
import { MATCH_CUT_PRESETS, defaultMatchCutShot, defaultMatchCutTransition, defaultMatchCutWords, matchCutPresetById } from '../matchcut/defaults';
import { clearedMapContent } from '../map/defaults';
import { EDIT_DANGER, EDIT_MAP_PALETTE, recolorMapContent } from '../map/palettes';

export { EDIT_MAP_PALETTE };
import { buildMapStory, parseStoryScript } from '../map/story';

/**
 * Maps, charts and timelines as shots inside an edit. Each is the full scene from its own
 * page, built from beats and dressed in the edit look: charcoal, off-white and one green.
 */

export const EDIT_CHARCOAL = '#1B1C1E';
export const EDIT_GREEN_HEX = '#00D45A';
export const EDIT_INK = '#F2EFE8';

/** Theme colours for any scene that sits inside an edit. Series run through greens and greys only. */
export const EDIT_THEME_COLORS: ThemeColors = {
  background: EDIT_CHARCOAL,
  surface: '#232427',
  ink: EDIT_INK,
  inkMuted: '#9C9E9A',
  accent: EDIT_GREEN_HEX,
  border: '#3A3C3F',
  grid: '#2E3033',
  highlight: EDIT_GREEN_HEX,
  series: [EDIT_GREEN_HEX, EDIT_INK, '#7FE3A6', '#8E918C', '#1E9E55', '#D3EADB', '#5F6266', '#B7FFD2'],
};

const editTheme = (theme: ThemeSettings): ThemeSettings => ({ ...theme, id: 'edit', name: 'Edit', colors: { ...EDIT_THEME_COLORS } });

const editBackground = <T extends { background: object }>(project: T) => ({
  ...project.background,
  color: EDIT_CHARCOAL,
  // The edit's own texture layer covers every shot, so the scene adds none of its own.
  texture: 0,
  particles: 0,
  vignette: 0,
  glow: 0,
  ruled: 0,
  movingTextureOpacity: 0,
});

const frames = (seconds: number, canvas: CanvasSettings) => Math.max(30, Math.round(seconds * canvas.fps));

/**
 * Colours the map beats set by hand (gold badge rims, brown icon plates, a red strike) and what they become on
 * the atlas edit map: its green, charcoal tokens and the danger red. Dark labels and olive units already read
 * on the pale land, so they stay as built.
 */
const EDIT_ATLAS_GREEN = EDIT_MAP_PALETTE.accents.highlight;
const EDIT_MAP_SWAPS: Record<string, string> = {
  '#D9B44A': EDIT_ATLAS_GREEN,
  '#D6453D': EDIT_ATLAS_GREEN,
  '#F2C230': EDIT_ATLAS_GREEN,
  '#FFC247': EDIT_ATLAS_GREEN,
  '#B3261E': EDIT_DANGER,
  '#5A463C': '#232427',
  '#7A6458': '#3A3C3F',
};

/** Walks what a map build made and swaps those colours, leaving everything else as built. */
export function recolorForEdit<T>(value: T): T {
  if (typeof value === 'string') return ((/^#[0-9a-f]{6}$/i.test(value) && EDIT_MAP_SWAPS[value.toUpperCase()]) || value) as T;
  if (Array.isArray(value)) return value.map((item) => recolorForEdit(item)) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) out[key] = recolorForEdit(item);
    return out as T;
  }
  return value;
}

/**
 * A state by name (or its English name), the one nearest the story when several share it: "Sirte" is
 * Libya's Surt district.
 */
export function findStateShape(shapes: MapStateShape[], name: string, near?: [number, number, number, number] | null): MapStateShape | null {
  const wanted = name.trim().toLowerCase();
  const matches = shapes.filter((shape) => shape.name.toLowerCase() === wanted || shape.nameEn.toLowerCase() === wanted);
  if (matches.length <= 1 || !near) return matches[0] ?? null;
  const cx = (near[0] + near[2]) / 2;
  const cy = (near[1] + near[3]) / 2;
  const distance = (shape: MapStateShape) => {
    const ring = shape.polygons[0]?.[0] ?? [];
    const [x, y] = ring[0] ?? [0, 0];
    return (x - cx) ** 2 + (y - cy) ** 2;
  };
  return [...matches].sort((a, b) => distance(a) - distance(b))[0];
}

/** The part of the world a map's beats look at: around each place, wider the further out the camera is. */
function storyRegion(steps: MapStoryStep[]): [number, number, number, number] | null {
  let box: [number, number, number, number] | null = null;
  for (const step of steps) {
    const lat = step.place?.lat;
    const lon = step.place?.lon;
    if (typeof lat !== 'number' || typeof lon !== 'number') continue;
    const zoom = Math.max(1, step.zoom ?? 4);
    const dx = Math.max(4, 240 / zoom);
    const dy = Math.max(3, 140 / zoom);
    const next: [number, number, number, number] = [lon - dx, lat - dy, lon + dx, lat + dy];
    box = box ? [Math.min(box[0], next[0]), Math.min(box[1], next[1]), Math.max(box[2], next[2]), Math.max(box[3], next[3])] : next;
  }
  return box;
}

/** Whether a flat longitude, latitude line has any point inside a box. */
function lineNear(line: number[], [w, s, e, n]: [number, number, number, number]): boolean {
  for (let i = 0; i + 1 < line.length; i += 2) if (line[i] >= w && line[i] <= e && line[i + 1] >= s && line[i + 1] <= n) return true;
  return false;
}

/** A map shot: map beats with their times counted from the start of the shot. */
export function editMapProject(
  script: string,
  seconds: number,
  canvas: CanvasSettings,
  title: string,
  problems: string[],
  where: string,
  eras: MapEra[] = [],
  /** State and province names loaded from the geojson folder, shown once the camera is in close. */
  stateLabels: MapStateLabel[] = [],
  /** Open framed on the first place rather than flying in from the whole world ("map | start close"). */
  startClose = false,
  /** State and province border lines from the geojson folder (all of them: only those near the story are kept). */
  stateLines: number[][] = [],
  /** State and province shapes from the geojson folder, for beats that outline one ("outline Sirte"). */
  stateShapes: MapStateShape[] = [],
): MapProject {
  const parsed = parseStoryScript(script);
  for (const problem of parsed.problems) problems.push(`${where} (map): ${problem}`);
  const base = SAMPLE_MAP_PROJECT;
  const blank = recolorMapContent(clearedMapContent(base.content), EDIT_MAP_PALETTE);
  const content = {
    ...blank,
    // Historical borders for "era 1938" beats, loaded from the geojson folder before the build.
    eras: [...(blank.eras ?? []), ...eras],
    stateLabels,
    style: {
      ...blank.style,
      paletteId: EDIT_MAP_PALETTE.id,
      colors: { ...EDIT_MAP_PALETTE.colors },
      // Every country in view is named quietly on the map, and states and provinces once in close.
      basemapLabels: { countries: true, states: stateLabels.length > 0 },
      // Faint shaded relief on the land, so long full-screen map shots keep some texture.
      terrain: true,
      // The relief reads as warm shading on the pale atlas land, not a grey wash over it.
      terrainStrength: 0.8,
    },
    text: { ...blank.text, title, subtitle: '', source: '', showTitle: !!title, showSubtitle: false, showSource: false, color: EDIT_MAP_PALETTE.accents.title, panel: false },
  };
  const story = { ...(content.story ?? base.content.story!), steps: parsed.steps, headlines: parsed.headlines, ...(startClose ? { startWide: false } : {}) };
  const sized = { ...canvas, durationInFrames: frames(seconds, canvas) };
  const built = buildMapStory(content, sized, story);
  // Only the state lines near the places this map visits are kept with the shot: the whole world's would
  // make every saved edit several megabytes.
  if (stateLines.length) {
    const near = storyRegion(parsed.steps);
    const kept = near ? stateLines.filter((line) => lineNear(line, near)) : [];
    if (kept.length) (content as typeof content & { stateLines?: number[][] }).stateLines = kept;
  }
  // The shapes of the states the beats outline, kept with the shot under the name the beat used.
  const outlined = [...new Set(parsed.steps.map((step) => step.outline).filter((name): name is string => Boolean(name)))];
  if (outlined.length) {
    const near = storyRegion(parsed.steps);
    const kept: { name: string; polygons: number[][][][] }[] = [];
    for (const name of outlined) {
      const shape = findStateShape(stateShapes, name, near);
      if (shape) kept.push({ name, polygons: shape.polygons });
      else problems.push(`${where}: no state or province called "${name}" in the states shapes file (geojson/ne_10m_admin_1_states_provinces_shapes.geojson).`);
    }
    if (kept.length) (content as typeof content & { stateOutlines?: typeof kept }).stateOutlines = kept;
  }
  for (const warning of built.warnings) if (!warning.startsWith('The last step')) problems.push(`${where} (map): ${warning}`);
  const recolored = recolorForEdit(built.content);
  // On the pale atlas, the land around a highlighted country keeps its own parchment colour: dimming it
  // toward the sea only turned it grey.
  recolored.highlights = recolored.highlights.map((highlight) => ({ ...highlight, dimOthers: 0 }));
  return {
    ...base,
    canvas: sized,
    theme: editTheme(base.theme),
    // Around the world's edge the atlas sea carries on, not the edit's charcoal.
    background: { ...editBackground(base), color: EDIT_MAP_PALETTE.colors.background } as MapProject['background'],
    content: { ...content, ...recolored, story },
    animation: { ...base.animation, intro: { ...base.animation.intro, durationInFrames: 0 } },
  };
}

/** A chart shot: chart line "China's economy" "trillion $" | 1980 0.19, 1990 0.36, 2000 1.2. */
export function editChartProject(
  type: ChartType,
  title: string,
  unit: string,
  rows: { label: string; values: (number | null)[] }[],
  seriesNames: string[],
  seconds: number,
  canvas: CanvasSettings,
  source: string,
  lineStyle: 'labelled' | 'classic' = 'labelled',
): ChartProject {
  const base = SAMPLE_PROJECTS[type];
  const count = Math.max(1, ...rows.map((row) => row.values.length));
  const names = Array.from({ length: count }, (_, i) => seriesNames[i] ?? (count === 1 ? title || 'Value' : `Series ${i + 1}`));
  const dataset = {
    categories: rows.map((row) => row.label),
    unit,
    source: { kind: 'pasted' as const, label: source || '' },
    series: names.map((name, i) => ({ name, values: rows.map((row) => row.values[i] ?? null) })),
  };
  const rawInput = [['Category', ...names].join('\t'), ...rows.map((row) => [row.label, ...names.map((_, i) => row.values[i] ?? '')].join('\t'))].join('\n');
  const total = frames(seconds, canvas);
  // The line draws or the bars grow over most of the shot, then hold.
  const reveal = Math.max(30, Math.min(Math.round(total * 0.55), 150));
  return {
    ...base,
    canvas: { ...canvas, durationInFrames: total },
    theme: editTheme(base.theme),
    background: editBackground(base) as ChartProject['background'],
    animation: {
      ...base.animation,
      entrance: { ...base.animation.entrance, startFrame: 0, durationInFrames: 18 },
      reveal: { ...base.animation.reveal, startFrame: 10, durationInFrames: reveal },
      emphasis: { ...base.animation.emphasis, startFrame: 10 + reveal, durationInFrames: 18 },
      holdFrames: Math.max(0, total - reveal - 28),
    },
    content: {
      ...base.content,
      chartType: type,
      title,
      subtitle: '',
      dataset,
      rawInput,
      xAxisLabel: '',
      showSource: !!source,
      sourceText: source,
      callout: null,
      annotations: [],
      moments: [],
      highlightCategory: null,
      showEndLabels: type === 'line',
      look: {
        ...(base.content.look ?? {}),
        paletteId: 'edit',
        colors: [...EDIT_THEME_COLORS.series],
        // One green for bars and lines; a pie needs its slices told apart.
        colorBy: type === 'pie' ? 'category' : 'series',
        accentColor: EDIT_GREEN_HEX,
        accentTag: false,
        lineWidth: base.content.look?.lineWidth ?? 5,
        endLabelNames: count > 1,
        verticalGridlines: false,
        lineStyle,
        barRadius: base.content.look?.barRadius ?? 2,
        sliceGap: base.content.look?.sliceGap ?? 3,
      },
    },
  };
}

/** A timeline shot: timeline 1978 "Reform" 1980 "Shenzhen" 1992 | stop 1992. Green cards on charcoal. */
export function editTimelineProject(
  entries: { year: string; caption: string | null }[],
  seconds: number,
  canvas: CanvasSettings,
  title: string,
  style: 'stack' | 'counter' | 'strip',
  stopYear: string | null,
): TimelineProject {
  const base = SAMPLE_TIMELINE_PROJECT;
  const total = frames(seconds, canvas);
  const list = entries.map((entry) => ({ id: `year-${entry.year}`, label: entry.year, caption: entry.caption }));
  const stop = list.find((entry) => entry.label === stopYear) ?? list[list.length - 1];
  return {
    ...base,
    canvas: { ...canvas, durationInFrames: total },
    theme: editTheme(base.theme),
    background: editBackground(base) as TimelineProject['background'],
    animation: { ...base.animation, startFrame: 8, durationInFrames: Math.max(30, Math.round(total * 0.7)), holdFrames: Math.max(0, Math.round(total * 0.3) - 8) },
    content: {
      ...base.content,
      title,
      subtitle: '',
      entries: list,
      startEntryId: list[0]?.id ?? null,
      stopEntryId: stop?.id ?? null,
      style: style === 'strip' ? ('strip' as TimelineProject['content']['style']) : style,
      colors: { bar: EDIT_GREEN_HEX, track: '#2E3033', pointer: EDIT_GREEN_HEX, focusLabel: EDIT_INK, mutedLabel: '#6F726E', title: EDIT_INK, subtitle: '#9C9E9A' },
      poster: {
        ...base.content.poster,
        background: EDIT_CHARCOAL,
        card: EDIT_GREEN_HEX,
        number: '#0F1110',
        counterColor: EDIT_GREEN_HEX,
        showCaptions: list.some((entry) => !!entry.caption),
        // Fewer years get bigger cards, so a short run still fills the frame.
        cardHeight: Math.round(Math.max(112, Math.min(200, 236 - list.length * 14))),
      },
    },
  };
}

/* ------------------------------------------------------------------ */
/* Vintage film and match cuts as shots (they used to be their own pages)  */
/* ------------------------------------------------------------------ */

/** What a "vintage" beat asks for. */
export interface EditVintageOptions {
  asset: AssetRef | null;
  preset: string;
  aspect: VintageAspect;
  /** Video: where in the clip the shot starts; and its speed. */
  from: number;
  speed: number;
  /** Still: the slow push, from and to. */
  zoomStart: number;
  zoomEnd: number;
  focusX: number;
  focusY: number;
  title: string;
  subtitle: string;
  source: string;
  box: { x: number; y: number; width: number; height: number; at: number } | null;
}

/** An old-film shot: a still or a clip with a period finish (grain, flicker, gate weave, the old-TV window). */
export function editVintageProject(options: EditVintageOptions, seconds: number, canvas: CanvasSettings): VintageProject {
  const base = SAMPLE_VINTAGE_PROJECT;
  const fps = canvas.fps;
  const preset = VINTAGE_PRESETS.find((entry) => entry.id === options.preset) ?? VINTAGE_PRESETS.find((entry) => entry.id === 'newsreel-1940s') ?? VINTAGE_PRESETS[0];
  const asset = options.asset;
  const video = asset?.kind === 'video';
  return {
    ...base,
    canvas: { ...canvas, durationInFrames: frames(seconds, canvas) },
    assets: asset ? [asset] : [],
    content: {
      ...base.content,
      sourceKind: video ? 'video' : 'image',
      assetId: asset?.id ?? null,
      fit: 'cover',
      aspect: options.aspect,
      trimStart: video ? options.from : 0,
      videoDuration: video ? (asset?.duration ?? null) : null,
      playbackRate: options.speed,
      // Renders carry no sound.
      keepAudio: false,
      volume: 0,
      zoomStart: options.zoomStart,
      zoomEnd: options.zoomEnd,
      focusX: options.focusX,
      focusY: options.focusY,
      fillBehind: 'black',
      look: { ...preset.look },
      text: {
        ...base.content.text,
        show: !!(options.title || options.subtitle),
        text: options.title,
        subtext: options.subtitle,
        uppercase: true,
        startFrame: 8,
        endFrame: null,
      },
      tv: { ...(base.content.tv ?? defaultVintageTvFrame()), transitionIn: 'flicker', transitionOut: 'fade' },
      focusBox: options.box
        ? { ...defaultVintageFocusBox(), enabled: true, color: EDIT_GREEN_HEX, x: options.box.x, y: options.box.y, width: options.box.width, height: options.box.height, startFrame: Math.round(options.box.at * fps), endFrame: null }
        : { ...defaultVintageFocusBox(), enabled: false },
      sourceLabel: { text: options.source, startFrame: 12, holdFrames: options.source ? 120 : null },
      // The edit carries its own logo, if any.
      watermark: { ...(base.content.watermark ?? defaultVintageWatermark()), enabled: false },
    },
    // The cut into and out of the shot is the edit's; the scene adds no fade of its own.
    animation: { fadeInFrames: 0, fadeOutFrames: 0 },
  } as VintageProject;
}

/** What a "matchcut" beat asks for. */
export interface EditMatchCutOptions {
  mode: 'shots' | 'words';
  a: AssetRef | null;
  b: AssetRef | null;
  fromA: number;
  fromB: number;
  anchorA: { x: number; y: number };
  anchorB: { x: number; y: number };
  anchorSize: number;
  turn: number;
  style: string;
  direction: MatchCutDirection;
  /** Seconds from the shot's start; null puts the cut in the middle. */
  cutAt: number | null;
  /** How long the move lasts (shots), or the whole run of cards (words). */
  over: number | null;
  word: string;
  cards: number;
  lines: string;
  related: string;
}

/** The match-cut styles a beat can name, and the preset each one starts from. */
export const MATCH_CUT_STYLE_WORDS: Record<string, string> = {
  zoom: 'clean-zoom',
  'clean zoom': 'clean-zoom',
  punch: 'punch-in',
  'punch in': 'punch-in',
  'punch-in': 'punch-in',
  whip: 'whip-pan',
  'whip pan': 'whip-pan',
  spin: 'spin-through',
  iris: 'iris-open',
  dissolve: 'archive-film',
  archive: 'archive-film',
  'archive film': 'archive-film',
  dreamy: 'dreamy',
};

const matchShot = (asset: AssetRef | null, from: number, anchor: { x: number; y: number }, size: number, turn: number): MatchCutShot => ({
  ...defaultMatchCutShot(anchor.x, anchor.y),
  kind: asset?.kind === 'video' ? 'video' : 'image',
  assetId: asset?.id ?? null,
  videoDuration: asset?.kind === 'video' ? (asset.duration ?? null) : null,
  trimStart: asset?.kind === 'video' ? from : 0,
  anchorSize: size,
  rotation: turn,
});

/**
 * Two shots joined on a shape they share, or one word held still while the page around it changes.
 * In the edit look: no grain or vignette of its own (the edit's texture layer covers every shot), and
 * a word match cut is off-white text on charcoal with the held word under a green marker.
 */
export function editMatchCutProject(options: EditMatchCutOptions, seconds: number, canvas: CanvasSettings): MatchCutProject {
  const base = SAMPLE_MATCHCUT_PROJECT;
  const preset = matchCutPresetById(MATCH_CUT_STYLE_WORDS[options.style] ?? options.style) ?? MATCH_CUT_PRESETS[0];
  const move = Math.max(0.2, Math.min(6, options.over ?? preset.transition.duration ?? 1.2));
  const cutAt = Math.max(move / 2, Math.min(seconds - move / 2, options.cutAt ?? seconds / 2));
  const finish = { ...preset.finish(), grain: 0, vignette: preset.id === 'archive-film' ? preset.finish().vignette : 0 };
  const words = defaultMatchCutWords();
  return {
    ...base,
    canvas: { ...canvas, durationInFrames: frames(seconds, canvas) },
    assets: [options.a, options.b].filter((asset): asset is AssetRef => !!asset),
    content: {
      ...base.content,
      mode: options.mode,
      shotA: matchShot(options.a, options.fromA, options.anchorA, options.anchorSize, 0),
      shotB: matchShot(options.b, options.fromB, options.anchorB, options.anchorSize, options.turn),
      transition: {
        ...defaultMatchCutTransition(),
        ...preset.transition,
        style: preset.style,
        cutAt,
        duration: move,
        direction: options.direction,
      },
      finish,
      words: {
        ...words,
        word: options.word || words.word,
        highlightStyle: 'marker',
        highlightColor: EDIT_GREEN_HEX,
        wordColor: '#111111',
        textColor: EDIT_INK,
        pageColor: EDIT_CHARCOAL,
        pageTone: 'dark',
        cards: Math.max(2, Math.min(40, options.cards || words.cards)),
        sequenceSeconds: Math.max(0.5, Math.min(seconds, options.over ?? words.sequenceSeconds)),
        source: options.lines.trim() ? 'custom' : 'random',
        customText: options.lines,
        relatedWords: options.related,
      },
    },
    animation: { fadeIn: 0, fadeOut: 0 },
  } as MatchCutProject;
}
