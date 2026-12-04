import type { CanvasSettings, ChartProject, ChartType, MapEra, MapProject, MapStateLabel, MapStateShape, MapStoryStep, ThemeColors, ThemeSettings, TimelineProject } from '../types';
import { SAMPLE_MAP_PROJECT, SAMPLE_PROJECTS, SAMPLE_TIMELINE_PROJECT } from '../project';
import { clearedMapContent } from '../map/defaults';
import { EDIT_MAP_PALETTE, recolorMapContent } from '../map/palettes';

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
 * Colours the map beats set by hand (gold badge rims, brown icon plates, black labels made for a pale map,
 * a red strike, olive units) and what they become on the charcoal edit map: green, charcoal or off-white.
 */
const EDIT_MAP_SWAPS: Record<string, string> = {
  '#D9B44A': EDIT_GREEN_HEX,
  '#D6453D': EDIT_GREEN_HEX,
  '#F2C230': EDIT_GREEN_HEX,
  '#B3261E': EDIT_GREEN_HEX,
  '#FFC247': EDIT_GREEN_HEX,
  '#5A463C': '#232427',
  '#7A6458': '#3A3C3F',
  '#1A1A1A': EDIT_INK,
  // Olive units become the cream of the old map's boats and tanks, so their dark linework still reads.
  '#6B7044': '#D8CCAA',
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
    },
    text: { ...blank.text, title, subtitle: '', source: '', showTitle: !!title, showSubtitle: false, showSource: false, color: EDIT_INK, panel: false },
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
  return {
    ...base,
    canvas: sized,
    theme: editTheme(base.theme),
    background: editBackground(base) as MapProject['background'],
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
