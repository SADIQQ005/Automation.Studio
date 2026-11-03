import { geoCentroid, geoDistance, geoPath } from 'd3';
import { findBuiltInIcon } from '../motion/icons';
import type { GeoProjection } from 'd3';
import type {
  CanvasSettings,
  MapCameraKeyframe,
  MapContent,
  MapHeadline,
  MapHighlight,
  MapMarker,
  MapPlace,
  MapRoute,
  MapStory,
  MapStoryStep,
  MapStyle,
} from '../types';
import { countryById, findCountry, mapCountries, normalizeName, searchPlaces } from './data';
import type { LonLat } from './data';
import { MAP_ZOOM_MAX, defaultLabelStyle, defaultMapStory, newHighlight, newMarker, newRoute } from './defaults';
import { createMapProjection, globeRadius, homeView } from './geometry';
import type { Point } from './geometry';
import { mapAccentsFor, shade } from './palettes';

/**
 * The story: a list of beats timed to the narration ("at 0:12, go to France
 * and fill it in"). Building the story writes ordinary camera keyframes,
 * highlights, markers and routes, all tagged with STORY_PREFIX so a rebuild
 * replaces only what the story made and leaves hand-made items alone.
 */
export const STORY_PREFIX = 'story-';

export { defaultMapStory };

let stepCounter = 0;
export function newStoryStep(overrides: Partial<MapStoryStep> = {}): MapStoryStep {
  stepCounter += 1;
  return {
    id: `step-${Date.now().toString(36)}-${stepCounter}`,
    at: 0,
    kind: 'countries',
    countryIds: [],
    place: null,
    from: null,
    label: '',
    camera: true,
    zoom: null,
    highlight: true,
    reveal: 'fade',
    // No text on the map unless a beat asks for it (a label, or "names").
    showLabels: false,
    colorIndex: null,
    icon: null,
    ...overrides,
  };
}

/* ------------------------------------------------------------------ */
/* Reading typed lines                                                 */
/* ------------------------------------------------------------------ */

/** Groups people say out loud that are not Natural Earth regions. */
const NAMED_GROUPS: Record<string, string[]> = {
  'middle east': ['BHR', 'CYP', 'EGY', 'IRN', 'IRQ', 'ISR', 'JOR', 'KWT', 'LBN', 'OMN', 'PSX', 'QAT', 'SAU', 'SYR', 'TUR', 'ARE', 'YEM'],
  'gulf states': ['BHR', 'KWT', 'OMN', 'QAT', 'SAU', 'ARE'],
  'european union': ['AUT', 'BEL', 'BGR', 'HRV', 'CYP', 'CZE', 'DNK', 'EST', 'FIN', 'FRA', 'DEU', 'GRC', 'HUN', 'IRL', 'ITA', 'LVA', 'LTU', 'LUX', 'MLT', 'NLD', 'POL', 'PRT', 'ROU', 'SVK', 'SVN', 'ESP', 'SWE'],
  eu: ['AUT', 'BEL', 'BGR', 'HRV', 'CYP', 'CZE', 'DNK', 'EST', 'FIN', 'FRA', 'DEU', 'GRC', 'HUN', 'IRL', 'ITA', 'LVA', 'LTU', 'LUX', 'MLT', 'NLD', 'POL', 'PRT', 'ROU', 'SVK', 'SVN', 'ESP', 'SWE'],
  scandinavia: ['NOR', 'SWE', 'DNK'],
  nordics: ['NOR', 'SWE', 'DNK', 'FIN', 'ISL'],
  benelux: ['BEL', 'NLD', 'LUX'],
  balkans: ['ALB', 'BIH', 'BGR', 'HRV', 'KOS', 'MNE', 'MKD', 'SRB', 'SVN', 'GRC'],
  baltics: ['EST', 'LVA', 'LTU'],
  'baltic states': ['EST', 'LVA', 'LTU'],
  maghreb: ['DZA', 'LBY', 'MAR', 'TUN', 'MRT'],
  sahel: ['MRT', 'MLI', 'BFA', 'NER', 'TCD', 'SDN', 'SEN'],
  'horn of africa': ['ETH', 'ERI', 'DJI', 'SOM', 'SOL'],
  'east asia': ['CHN', 'JPN', 'KOR', 'PRK', 'MNG', 'TWN'],
  'southeast asia': ['BRN', 'KHM', 'IDN', 'LAO', 'MYS', 'MMR', 'PHL', 'SGP', 'THA', 'TLS', 'VNM'],
  'south asia': ['AFG', 'BGD', 'BTN', 'IND', 'MDV', 'NPL', 'PAK', 'LKA'],
  'central asia': ['KAZ', 'KGZ', 'TJK', 'TKM', 'UZB'],
  caucasus: ['ARM', 'AZE', 'GEO'],
  'latin america': [],
  'sub saharan africa': [],
  'g7': ['CAN', 'FRA', 'DEU', 'ITA', 'JPN', 'GBR', 'USA'],
  brics: ['BRA', 'RUS', 'IND', 'CHN', 'ZAF'],
  opec: ['DZA', 'COG', 'GNQ', 'GAB', 'IRN', 'IRQ', 'KWT', 'LBY', 'NGA', 'SAU', 'ARE', 'VEN'],
  'soviet union': ['RUS', 'UKR', 'BLR', 'MDA', 'EST', 'LVA', 'LTU', 'GEO', 'ARM', 'AZE', 'KAZ', 'KGZ', 'TJK', 'TKM', 'UZB'],
  ussr: ['RUS', 'UKR', 'BLR', 'MDA', 'EST', 'LVA', 'LTU', 'GEO', 'ARM', 'AZE', 'KAZ', 'KGZ', 'TJK', 'TKM', 'UZB'],
};

/** The countries in a continent, Natural Earth region or named group, or null if the name is none of those. */
export function regionCountryIds(name: string): string[] | null {
  const key = normalizeName(name);
  const countries = mapCountries();
  if (key === 'latin america') {
    return countries
      .filter((country) => ['South America', 'Central America', 'Caribbean'].includes(country.subregion))
      .map((country) => country.id);
  }
  if (key === 'sub saharan africa') {
    return countries
      .filter((country) => country.continent === 'Africa' && country.subregion !== 'Northern Africa')
      .map((country) => country.id);
  }
  const group = NAMED_GROUPS[key];
  if (group) return group.filter((id) => countryById(id));
  const byContinent = countries.filter((country) => normalizeName(country.continent) === key);
  if (byContinent.length > 0) return byContinent.map((country) => country.id);
  const bySub = countries.filter((country) => normalizeName(country.subregion) === key);
  if (bySub.length > 0) return bySub.map((country) => country.id);
  return null;
}

const WORLD_WORDS = new Set(['world', 'the world', 'whole world', 'globe', 'wide', 'zoom out', 'everything']);

/** Reads "1:05", "65", "65.5", "1:05.5", "65s" or "1m05s" into seconds, or null. */
export function parseStoryTime(raw: string): number | null {
  const text = raw.trim().toLowerCase();
  let match = /^(\d+):(\d{1,2}(?:\.\d+)?)$/.exec(text);
  if (match) return Number(match[1]) * 60 + Number(match[2]);
  match = /^(\d+):(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/.exec(text);
  if (match) return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
  match = /^(?:(\d+)m)?\s*(\d+(?:\.\d+)?)s?$/.exec(text);
  if (match) return Number(match[1] ?? 0) * 60 + Number(match[2]);
  return null;
}

function resolvePlace(name: string): MapPlace | null {
  const trimmed = name.trim();
  const country = findCountry(trimmed);
  if (country) return { label: country.name, lon: country.labelPoint[0], lat: country.labelPoint[1] };
  const result = searchPlaces(trimmed, 1)[0];
  if (result && normalizeName(result.label).startsWith(normalizeName(trimmed))) {
    return { label: result.label, lon: result.lon, lat: result.lat };
  }
  return null;
}

export interface StoryParseResult {
  steps: MapStoryStep[];
  headlines: MapHeadline[];
  problems: string[];
}

const HEADLINE_WORDS = /^(?:headline|big title|big text|emphasis)\s+(.*)$/i;

/**
 * A headline line: `0:08 headline "an entire" "industrial system"`. One quoted
 * text is the main line; two give a small accent line above the main one. A
 * "/" inside the main text breaks it onto two lines. Options: `until 0:12`,
 * `at 50% 30%`.
 */
function parseHeadline(body: string, options: string[], at: number, where: string, problems: string[]): MapHeadline | null {
  const quoted = [...body.matchAll(/["“”]([^"“”]*)["“”]/g)].map((match) => match[1].trim()).filter(Boolean);
  const texts = quoted.length > 0 ? quoted : [body.trim()].filter(Boolean);
  if (texts.length === 0) {
    problems.push(`${where}: a headline needs some text, e.g. headline "industrial system".`);
    return null;
  }
  const headline: MapHeadline = {
    id: `story-headline-${Math.round(at * 1000)}`,
    at,
    until: null,
    top: texts.length > 1 ? texts[0] : '',
    main: texts.length > 1 ? texts.slice(1).join(' / ') : texts[0],
    x: 0.5,
    y: 0.22,
  };
  for (const option of options.map((part) => part.trim()).filter(Boolean)) {
    const until = /^(?:until|till|to|for)\s+(.+)$/i.exec(option);
    const place = /^at\s+([\d.]+)%?\s*[, ]\s*([\d.]+)%?$/i.exec(option);
    if (until) {
      const isDuration = /^for\s/i.test(option);
      const time = parseStoryTime(until[1].trim().replace(/s$/, ''));
      if (time === null) problems.push(`${where}: did not understand "${option}".`);
      else headline.until = isDuration ? at + time : time;
    } else if (place) {
      headline.x = Math.min(1, Math.max(0, Number(place[1]) / 100));
      headline.y = Math.min(1, Math.max(0, Number(place[2]) / 100));
    } else problems.push(`${where}: did not understand "${option}".`);
  }
  return headline;
}

const headlineLine = (headline: MapHeadline): string => {
  const quote = (value: string) => `"${value}"`;
  const texts = headline.top ? [quote(headline.top), quote(headline.main)] : [quote(headline.main)];
  const options: string[] = [];
  if (headline.until !== null) options.push(`until ${formatStoryTime(headline.until)}`);
  if (headline.x !== 0.5 || headline.y !== 0.22) options.push(`at ${Math.round(headline.x * 100)}% ${Math.round(headline.y * 100)}%`);
  return `${formatStoryTime(headline.at)} headline ${texts.join(' ')}${options.length ? ` | ${options.join(' | ')}` : ''}`;
};

function formatStoryTime(at: number): string {
  const minutes = Math.floor(at / 60);
  const seconds = at - minutes * 60;
  return `${minutes}:${seconds < 10 ? '0' : ''}${Number.isInteger(seconds) ? seconds : seconds.toFixed(1)}`;
}

/**
 * Reads one beat per line: a time, what to show, and optional settings after a
 * bar. Examples:
 *
 *   0:00 world
 *   0:04 Germany
 *   0:09 France, Belgium | spread
 *   0:15 Berlin -> Moscow
 *   0:21 Moscow | zoom 5
 *   0:26 Middle East | label: The oil states | keep camera
 *
 * A line without a time comes four seconds after the one before it.
 */
export function parseStoryScript(text: string): StoryParseResult {
  const steps: MapStoryStep[] = [];
  const headlines: MapHeadline[] = [];
  const problems: string[] = [];
  let lastTime = -4;
  // What the camera last framed, so a route drawn over a whole-world view keeps that view.
  let lastCameraKind: MapStoryStep['kind'] | null = null;
  text.split(/\r?\n/).forEach((rawLine, lineIndex) => {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) return;
    const where = `Line ${lineIndex + 1}`;
    const [main, ...optionParts] = line.split('|');
    let body = main.trim();
    let at: number | null = null;
    const timeMatch = /^\[?((?:\d+:)?\d+:\d{1,2}(?:\.\d+)?|\d+(?:\.\d+)?s?|\d+m\s*\d+(?:\.\d+)?s?)\]?\s*[-–—:]?\s+(.*)$/.exec(body);
    if (timeMatch) {
      at = parseStoryTime(timeMatch[1]);
      body = timeMatch[2].trim();
    }
    if (at === null) at = lastTime + 4;
    lastTime = at;

    const headlineMatch = HEADLINE_WORDS.exec(body);
    if (headlineMatch) {
      const headline = parseHeadline(headlineMatch[1], optionParts, at, where, problems);
      if (headline) headlines.push(headline);
      return;
    }

    const step = newStoryStep({ at });
    const routeParts = body.split(/\s*(?:->|→|=>)\s*|\s+to\s+(?=[A-Z])/);
    if (WORLD_WORDS.has(normalizeName(body))) {
      step.kind = 'world';
      step.highlight = false;
    } else if (routeParts.length === 2) {
      const from = resolvePlace(routeParts[0]);
      const to = resolvePlace(routeParts[1]);
      if (!from || !to) {
        problems.push(`${where}: could not find ${!from ? `"${routeParts[0]}"` : `"${routeParts[1]}"`}.`);
        return;
      }
      step.kind = 'route';
      step.from = from;
      step.place = to;
    } else {
      const names = body.split(/\s*,\s*|\s+and\s+|\s*&\s*|\s*\+\s*/).filter(Boolean);
      const ids: string[] = [];
      const missing: string[] = [];
      let place: MapPlace | null = null;
      for (const name of names) {
        const region = regionCountryIds(name);
        if (region) {
          ids.push(...region);
          continue;
        }
        const country = findCountry(name);
        if (country) {
          ids.push(country.id);
          continue;
        }
        const city = names.length === 1 ? resolvePlace(name) : null;
        if (city) {
          place = city;
          continue;
        }
        missing.push(name);
      }
      if (missing.length > 0) problems.push(`${where}: could not find ${missing.map((name) => `"${name}"`).join(', ')}.`);
      if (place) {
        step.kind = 'place';
        step.place = place;
      } else if (ids.length > 0) {
        step.kind = 'countries';
        step.countryIds = Array.from(new Set(ids));
      } else {
        return;
      }
    }

    let explicitCamera = false;
    for (const option of optionParts.map((part) => part.trim()).filter(Boolean)) {
      const key = normalizeName(option);
      const zoom = /^zoom\s*([\d.]+)$/.exec(key);
      const color = /^colou?r\s*(\d+)$/.exec(key);
      const label = /^label\s*[:=]?\s*(.*)$/i.exec(option);
      const iconMatch = /^icon\s+(.+)$/i.exec(option.trim());
      if (iconMatch) {
        const icon = findBuiltInIcon(iconMatch[1].trim());
        if (icon) step.icon = icon.id;
        else problems.push(`${where}: there is no built-in icon called "${iconMatch[1].trim()}".`);
      } else if (zoom) step.zoom = Number(zoom[1]);
      else if (color) step.colorIndex = Math.max(0, Number(color[1]) - 1);
      else if (label) step.label = label[1].trim();
      else if (key === 'spread' || key === 'invade' || key === 'invasion') step.reveal = 'spread';
      else if (key === 'fade') step.reveal = 'fade';
      else if (['keep camera', 'stay', 'no camera', 'hold'].includes(key)) step.camera = false;
      else if (['follow', 'go', 'move camera', 'camera'].includes(key)) explicitCamera = true;
      else if (['no highlight', 'no fill', 'camera only', 'look'].includes(key)) step.highlight = false;
      else if (['no labels', 'no label', 'unlabelled', 'unlabeled'].includes(key)) step.showLabels = false;
      else if (['names', 'labels', 'show names', 'name'].includes(key)) step.showLabels = true;
      else problems.push(`${where}: did not understand "${option}".`);
    }
    // A route over the whole world draws in place rather than zooming in on it.
    if (step.kind === 'route' && step.camera && !explicitCamera && lastCameraKind === 'world') step.camera = false;
    if (step.camera) lastCameraKind = step.kind;
    steps.push(step);
  });
  steps.sort((a, b) => a.at - b.at);
  headlines.sort((a, b) => a.at - b.at);
  return { steps, headlines, problems };
}

/** Writes steps back out as lines, so the list and the typed text stay interchangeable. */
export function storyScriptFromSteps(steps: MapStoryStep[], headlines: MapHeadline[] = []): string {
  const lines = steps
    .map((step) => {
      const minutes = Math.floor(step.at / 60);
      const seconds = step.at - minutes * 60;
      const time = `${minutes}:${seconds < 10 ? '0' : ''}${Number.isInteger(seconds) ? seconds : seconds.toFixed(1)}`;
      const options: string[] = [];
      if (step.reveal === 'spread') options.push('spread');
      if (step.zoom !== null) options.push(`zoom ${step.zoom}`);
      if (!step.camera) options.push('keep camera');
      if (!step.highlight && step.kind !== 'world') options.push('no highlight');
      if (step.showLabels) options.push('names');
      if (step.icon) options.push(`icon ${step.icon.replace(/^icon:/, '')}`);
      if (step.label) options.push(`label: ${step.label}`);
      if (step.colorIndex !== null) options.push(`colour ${step.colorIndex + 1}`);
      return `${time} ${storyStepTarget(step)}${options.length ? ` | ${options.join(' | ')}` : ''}`;
    })
    .map((line, index) => ({ at: steps[index].at, line }));
  for (const headline of headlines) lines.push({ at: headline.at, line: headlineLine(headline) });
  return lines
    .sort((a, b) => a.at - b.at)
    .map((entry) => entry.line)
    .join('\n');
}

/** A short description of what a step shows. */
export function storyStepTarget(step: MapStoryStep): string {
  switch (step.kind) {
    case 'world':
      return 'world';
    case 'route':
      return `${step.from?.label ?? '?'} -> ${step.place?.label ?? '?'}`;
    case 'place':
      return step.place?.label ?? '?';
    case 'countries':
    default:
      return step.countryIds.map((id) => countryById(id)?.name ?? id).join(', ');
  }
}

/* ------------------------------------------------------------------ */
/* Framing                                                             */
/* ------------------------------------------------------------------ */

export interface StoryView {
  lon: number;
  lat: number;
  zoom: number;
}

type Box = [Point, Point];

const boxGap = (a: Box, b: Box): number => {
  const dx = Math.max(0, a[0][0] - b[1][0], b[0][0] - a[1][0]);
  const dy = Math.max(0, a[0][1] - b[1][1], b[0][1] - a[1][1]);
  return Math.hypot(dx, dy);
};
const boxUnion = (a: Box, b: Box): Box => [
  [Math.min(a[0][0], b[0][0]), Math.min(a[0][1], b[0][1])],
  [Math.max(a[1][0], b[1][0]), Math.max(a[1][1], b[1][1])],
];

/**
 * The polygons worth framing for a set of countries: starting from the largest
 * landmass, nearby islands are added in turn, while far-flung territories
 * (French Guiana for France, Hawaii for the US) are left out so the camera
 * frames the country people picture.
 */
/** Where people expect the camera to frame a country whose outline includes far-off states. */
const FRAME_AREAS: Record<string, [number, number, number, number]> = {
  // Contiguous United States: Alaska and Hawaii are framed only when asked for by zoom.
  USA: [-126, 23, -65, 50],
};

function mainPolygons(countryIds: string[], measure: (polygon: LonLat[][]) => Box | null): LonLat[][][] {
  // Several countries: each one's own mainland is framed (its far-flung
  // territories left out as usual), so a distant country such as Japan next
  // to Germany is never dropped as an outlying island of the biggest.
  if (countryIds.length > 1) return countryIds.flatMap((id) => mainPolygons([id], measure));
  const items: { polygon: LonLat[][]; box: Box; size: number }[] = [];
  for (const id of countryIds) {
    const country = countryById(id);
    if (!country) continue;
    const area = FRAME_AREAS[id];
    for (const polygon of country.polygons) {
      if (area && countryIds.length === 1) {
        const ring = polygon[0] ?? [];
        const [lon, lat] = ring.reduce<[number, number]>((sum, point) => [sum[0] + point[0] / ring.length, sum[1] + point[1] / ring.length], [0, 0]);
        if (lon < area[0] || lon > area[2] || lat < area[1] || lat > area[3]) continue;
      }
      const box = measure(polygon);
      if (!box) continue;
      const size = (box[1][0] - box[0][0]) * (box[1][1] - box[0][1]);
      if (Number.isFinite(size)) items.push({ polygon, box, size });
    }
  }
  if (items.length === 0) return [];
  items.sort((a, b) => b.size - a.size);
  const largest = items[0];
  const diagonal = Math.hypot(largest.box[1][0] - largest.box[0][0], largest.box[1][1] - largest.box[0][1]);
  let cluster: Box = largest.box;
  const chosen = new Set([0]);
  let grew = true;
  while (grew) {
    grew = false;
    items.forEach((item, index) => {
      if (chosen.has(index)) return;
      const reach = Math.max(diagonal * 0.22, Math.hypot(cluster[1][0] - cluster[0][0], cluster[1][1] - cluster[0][1]) * 0.12);
      // Big neighbours always join (a region made of several countries).
      if (boxGap(cluster, item.box) <= reach || (countryIds.length > 1 && item.size > largest.size * 0.02 && boxGap(cluster, item.box) <= diagonal * 0.6)) {
        chosen.add(index);
        cluster = boxUnion(cluster, item.box);
        grew = true;
      }
    });
  }
  return items.filter((_, index) => chosen.has(index)).map((item) => item.polygon);
}

function flatView(box: Box, projection: GeoProjection, canvas: CanvasSettings, padding: number): StoryView | null {
  const width = Math.max(1, box[1][0] - box[0][0]);
  const height = Math.max(1, box[1][1] - box[0][1]);
  const pad = 1 + Math.max(0, padding);
  const zoom = Math.min(canvas.width / (width * pad), canvas.height / (height * pad));
  const centre = projection.invert?.([(box[0][0] + box[1][0]) / 2, (box[0][1] + box[1][1]) / 2]);
  if (!centre) return null;
  return { lon: centre[0], lat: centre[1], zoom };
}

const clampZoom = (zoom: number) => Math.round(Math.min(MAP_ZOOM_MAX * 0.9, Math.max(1, zoom)) * 100) / 100;

/** Points to frame for a step: its countries' main outlines, its place, or both ends of its route. */
export function storyStepView(
  step: MapStoryStep,
  style: MapStyle,
  canvas: CanvasSettings,
  story: Pick<MapStory, 'padding' | 'placeZoom'>,
  previous: StoryView | null,
): StoryView {
  if (style.shape === 'globe') return globeView(step, style, canvas, story, previous);
  const projection = createMapProjection(style, canvas);
  const home = homeView(projection, canvas, style);
  const path = geoPath(projection);
  const pixelBox = (object: Parameters<typeof path.bounds>[0]): Box | null => {
    const bounds = path.bounds(object);
    if (!bounds.every((corner) => corner.every(Number.isFinite))) return null;
    return bounds as Box;
  };
  let view: StoryView | null = null;
  if (step.kind === 'world') {
    view = { lon: home.lon, lat: home.lat, zoom: 1 };
  } else if (step.kind === 'countries') {
    // A piece cut by the map's edge (Chukotka, the Aleutians) projects to a
    // box spanning the whole map; leave it out of the framing.
    const polygons = mainPolygons(step.countryIds, (polygon) => {
      const box = pixelBox({ type: 'Polygon', coordinates: polygon });
      return box && box[1][0] - box[0][0] < canvas.width * 0.5 ? box : null;
    });
    const box = polygons.length ? pixelBox({ type: 'MultiPolygon', coordinates: polygons }) : null;
    // A box wider than most of the world means the outline crossed the date line.
    const usable = box && box[1][0] - box[0][0] < canvas.width * 0.92 ? box : null;
    view = usable ? flatView(usable, projection, canvas, story.padding) : null;
  } else if (step.kind === 'route' && step.from && step.place) {
    const a = projection([step.from.lon, step.from.lat]);
    const b = projection([step.place.lon, step.place.lat]);
    if (a && b && Math.abs(a[0] - b[0]) < canvas.width * 0.92) {
      const box: Box = [
        [Math.min(a[0], b[0]), Math.min(a[1], b[1])],
        [Math.max(a[0], b[0]), Math.max(a[1], b[1])],
      ];
      view = flatView(box, projection, canvas, story.padding + 0.4);
    }
  } else if (step.kind === 'place' && step.place) {
    view = { lon: step.place.lon, lat: step.place.lat, zoom: story.placeZoom };
  }
  if (!view) {
    const anchor = storyStepAnchor(step);
    view = anchor ? { lon: anchor.lon, lat: anchor.lat, zoom: 2 } : previous ?? { ...home, zoom: 1 };
  }
  return { lon: round(view.lon), lat: round(view.lat), zoom: clampZoom(step.zoom ?? view.zoom) };
}

function globeView(
  step: MapStoryStep,
  style: MapStyle,
  canvas: CanvasSettings,
  story: Pick<MapStory, 'padding' | 'placeZoom'>,
  previous: StoryView | null,
): StoryView {
  const unit = globeRadius(style, canvas, 1);
  const half = Math.min(canvas.width, canvas.height) / 2;
  const fitAngle = (centre: LonLat, points: LonLat[]): number => {
    let radius = 0;
    for (const point of points) radius = Math.max(radius, geoDistance(centre, point));
    if (radius >= Math.PI / 2 - 0.05) return 1;
    return half / ((1 + story.padding) * unit * Math.max(0.01, Math.sin(radius)));
  };
  let view: StoryView;
  if (step.kind === 'world') {
    view = { lon: previous?.lon ?? style.centralMeridian, lat: Math.max(-30, Math.min(30, previous?.lat ?? 20)), zoom: 1 };
  } else if (step.kind === 'countries') {
    const polygons = mainPolygons(step.countryIds, (polygon) => {
      const ring = polygon[0];
      if (!ring?.length) return null;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const [x, y] of ring) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
      return [
        [minX, minY],
        [maxX, maxY],
      ];
    });
    if (polygons.length === 0) {
      view = previous ?? { lon: style.centralMeridian, lat: 20, zoom: 1 };
    } else {
      const object = { type: 'MultiPolygon' as const, coordinates: polygons };
      const centre = geoCentroid(object) as LonLat;
      const points = polygons.flatMap((polygon) => polygon[0].filter((_, index) => index % 4 === 0));
      view = { lon: centre[0], lat: centre[1], zoom: fitAngle(centre, points) };
    }
  } else if (step.kind === 'route' && step.from && step.place) {
    const a: LonLat = [step.from.lon, step.from.lat];
    const b: LonLat = [step.place.lon, step.place.lat];
    const centre = geoCentroid({ type: 'LineString', coordinates: [a, b] }) as LonLat;
    view = { lon: centre[0], lat: centre[1], zoom: fitAngle(centre, [a, b]) * 0.8 };
  } else if (step.place) {
    view = { lon: step.place.lon, lat: step.place.lat, zoom: story.placeZoom };
  } else {
    view = previous ?? { lon: style.centralMeridian, lat: 20, zoom: 1 };
  }
  return { lon: round(view.lon), lat: round(view.lat), zoom: clampZoom(step.zoom ?? view.zoom) };
}

const round = (value: number) => Math.round(value * 100) / 100;

/** The point a route from this step would leave from. */
export function storyStepAnchor(step: MapStoryStep): MapPlace | null {
  if (step.kind === 'place' || step.kind === 'route') return step.place;
  if (step.kind === 'countries' && step.countryIds.length > 0) {
    if (step.countryIds.length === 1) {
      const country = countryById(step.countryIds[0]);
      return country ? { label: country.name, lon: country.labelPoint[0], lat: country.labelPoint[1] } : null;
    }
    const points = step.countryIds
      .map((id) => countryById(id)?.labelPoint)
      .filter((point): point is LonLat => Boolean(point));
    if (points.length === 0) return null;
    const centre = geoCentroid({ type: 'MultiPoint', coordinates: points });
    return { label: step.label || 'Region', lon: centre[0], lat: centre[1] };
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Building                                                            */
/* ------------------------------------------------------------------ */

export interface StoryBuild {
  content: Pick<MapContent, 'camera' | 'highlights' | 'markers' | 'routes'>;
  /** The frame the last step finishes revealing. */
  lastFrame: number;
  /** A clip length that ends the configured hold after the last step. */
  suggestedDuration: number;
  warnings: string[];
}

const isStoryItem = (item: { id: string }) => item.id.startsWith(STORY_PREFIX);

/** Removes everything a previous build made, keeping hand-made items. */
export function withoutStoryItems(content: MapContent): Pick<MapContent, 'camera' | 'highlights' | 'markers' | 'routes'> {
  return {
    camera: { ...content.camera, keyframes: content.camera.keyframes.filter((keyframe) => !isStoryItem(keyframe)) },
    highlights: content.highlights.filter((item) => !isStoryItem(item)),
    markers: content.markers.filter((item) => !isStoryItem(item)),
    routes: content.routes.filter((item) => !isStoryItem(item)),
  };
}

/**
 * Turns the story into camera keyframes and map items. For each step the
 * camera holds where it is until the step's time, then travels to frame the
 * step; the highlight, marker or route reveals as it lands, and (unless the
 * story keeps them) fades as the next step begins.
 */
export function buildMapStory(content: MapContent, canvas: CanvasSettings, story: MapStory): StoryBuild {
  const fps = canvas.fps;
  const steps = [...story.steps].sort((a, b) => a.at - b.at);
  const accents = mapAccentsFor(content.style.paletteId, content.style.colors);
  const cycle = accents.cycle.length > 0 ? accents.cycle : [accents.highlight];
  // By default a build starts from a clean map: whatever was on it before is cleared.
  const base =
    story.replaceAll !== false ? { ...withoutStoryItems(content), highlights: [], markers: [], routes: [] } : withoutStoryItems(content);
  const warnings: string[] = [];
  const keyframes: MapCameraKeyframe[] = [];
  const highlights: MapHighlight[] = [];
  const markers: MapMarker[] = [];
  const routes: MapRoute[] = [];
  const travelFull = Math.max(1, Math.round(story.travelSeconds * fps));
  const reveal = Math.max(1, Math.round(story.revealSeconds * fps));
  const fadeOut = Math.max(1, Math.round(Math.min(story.revealSeconds, 0.6) * fps));

  let previousView: StoryView | null = null;
  let lastKeyFrame = -1;
  let lastFrame = 0;
  let colorTurn = 0;
  let previousAnchor: MapPlace | null = null;

  const pushKey = (frame: number, view: StoryView, tag: string) => {
    const at = Math.max(lastKeyFrame + 1, Math.round(frame));
    keyframes.push({ id: `${STORY_PREFIX}cam-${tag}`, frame: at, lon: view.lon, lat: view.lat, zoom: view.zoom });
    lastKeyFrame = at;
    return at;
  };

  const firstCamera = steps.find((step) => step.camera);
  if (firstCamera && story.startWide && firstCamera.kind !== 'world') {
    const wide = storyStepView(newStoryStep({ kind: 'world' }), content.style, canvas, story, null);
    previousView = wide;
    pushKey(0, wide, 'open');
  }

  // Where the camera frames each step, worked out up front so "auto" can tell
  // whether a later view still shows an earlier item.
  const views: (StoryView | null)[] = [];
  {
    let before: StoryView | null = previousView;
    for (const step of steps) {
      const view = step.camera ? storyStepView(step, content.style, canvas, story, before) : null;
      views.push(view);
      if (view) before = view;
    }
  }
  const itemPoints = (step: MapStoryStep): MapPlace[] => {
    if (step.kind === 'route') return [step.from ?? null, step.place].filter((place): place is MapPlace => Boolean(place));
    const anchor = storyStepAnchor(step);
    return anchor ? [anchor] : [];
  };
  /** Roughly what a view shows: a 16:9 frame of the world at zoom 1, narrowing as it zooms in. */
  const shows = (view: StoryView, place: MapPlace) => {
    const halfLon = 165 / Math.max(0.2, view.zoom);
    const halfLat = 80 / Math.max(0.2, view.zoom);
    const dLon = Math.abs(((place.lon - view.lon + 540) % 360) - 180);
    return dLon <= halfLon && Math.abs(place.lat - view.lat) <= halfLat;
  };
  // The zoom each step was seen at: its own view, or the view it appeared in.
  const seenZoom: number[] = [];
  {
    let current = previousView?.zoom ?? 1;
    views.forEach((view) => {
      if (view) current = view.zoom;
      seenZoom.push(current);
    });
  }
  const autoExit = (index: number): number | null => {
    const points = itemPoints(steps[index]);
    for (let j = index + 1; j < steps.length; j += 1) {
      const view = views[j];
      if (!view || steps[j].kind === 'route') continue;
      if (steps[j].kind === 'world') {
        // Pulling back to the world keeps countries and routes, but city
        // markers with picture cards placed close up would pile into one spot.
        if (steps[index].kind === 'place' && steps[index].icon && seenZoom[index] / Math.max(0.2, view.zoom) > 2.5) {
          return Math.round(steps[j].at * fps) + Math.round(travelFull * 0.2);
        }
        continue;
      }
      // Close-up detail (a cluster of cities) would only crowd a much wider view.
      const crowded = seenZoom[index] / Math.max(0.2, view.zoom) > 3;
      if (crowded || points.length === 0 || !points.every((point) => shows(view, point))) {
        return Math.round(steps[j].at * fps) + Math.round(travelFull * 0.2);
      }
    }
    return null;
  };

  steps.forEach((step, index) => {
    const start = Math.max(0, Math.round(step.at * fps));
    const next = steps[index + 1];
    const nextStart = next ? Math.round(next.at * fps) : Infinity;
    if (next && nextStart <= start) warnings.push(`Steps at ${step.at}s and ${next.at}s are at the same moment.`);
    const gap = Math.max(1, nextStart - start);
    // The camera only has to arrive before the next step that moves it again;
    // steps that keep the camera (markers, routes) do not cut its flight short.
    const nextMove = steps.slice(index + 1).find((entry) => entry.camera);
    const moveGap = nextMove ? Math.max(1, Math.round(nextMove.at * fps) - start) : Infinity;
    const travel = Math.max(6, Math.min(travelFull, Math.round(moveGap * 0.7)));
    let arrive = start;

    if (step.camera) {
      const view = views[index] ?? storyStepView(step, content.style, canvas, story, previousView);
      if (previousView && start > lastKeyFrame + 1) pushKey(start, previousView, `${index}-hold`);
      if (!previousView && start > 0) pushKey(0, view, `${index}-first`);
      arrive = pushKey(previousView ? start + travel : start, view, `${index}`);
      previousView = view;
    }

    const landing = step.camera ? Math.max(start, arrive - Math.round(travel * 0.35)) : start;
    const colorIndex = step.colorIndex ?? (story.colorMode === 'cycle' ? colorTurn : 0);
    const color = cycle[colorIndex % cycle.length];
    const primary = color === accents.highlight;
    const exitRaw =
      story.previous === 'fade' && next
        ? nextStart + Math.round(travel * 0.2)
        : story.previous === 'auto'
          ? autoExit(index)
          : null;
    const exitFrame = exitRaw === null ? null : Math.max(landing + reveal + 1, exitRaw);

    if (step.kind === 'countries' && step.highlight && step.countryIds.length > 0) {
      const single = step.countryIds.length === 1;
      highlights.push(
        newHighlight(step.countryIds, {
          id: `${STORY_PREFIX}hl-${index}`,
          name: `Story ${index + 1}: ${storyStepTarget(step)}`.slice(0, 80),
          color,
          outlineColor: primary ? accents.highlightOutline : shade(color, -0.35),
          frontColor: primary ? accents.front : shade(color, -0.55),
          opacity: 0.9,
          reveal: step.reveal,
          spreadShape: 'radial',
          timing: { startFrame: landing, durationInFrames: step.reveal === 'spread' ? reveal * 3 : reveal, easing: 'ease-in-out-cubic' },
          staggerFrames: single ? 0 : Math.min(4, Math.floor(reveal / Math.max(1, step.countryIds.length))),
          exitFrame,
          exitDuration: fadeOut,
          dimOthers: story.dimOthers,
          // Only the text the beat asks for: its label, or the country names with "names".
          labelMode: step.label ? 'custom' : step.showLabels && step.countryIds.length <= 6 ? 'country-names' : 'none',
          labelText: step.label,
          label: defaultLabelStyle({ position: 'center', size: step.countryIds.length > 3 ? 24 : 30, weight: 700 }),
        }),
      );
      colorTurn += 1;
    }

    if (step.kind === 'place' && step.place && step.highlight) {
      markers.push(
        newMarker(
          { ...step.place, label: step.label || step.place.label },
          {
            id: `${STORY_PREFIX}mk-${index}`,
            color: step.colorIndex !== null ? color : accents.marker,
            size: 18,
            pulse: true,
            showLabel: step.showLabels || Boolean(step.label),
            icon: step.icon ?? null,
            timing: { startFrame: landing, durationInFrames: Math.max(6, Math.round(reveal * 0.7)), easing: 'ease-out-cubic' },
            exitFrame,
            exitDuration: fadeOut,
          },
        ),
      );
    }

    if (step.kind === 'route' && step.place) {
      const from = step.from ?? previousAnchor;
      if (from) {
        routes.push(
          newRoute(from, step.place, {
            id: `${STORY_PREFIX}rt-${index}`,
            name: `Story ${index + 1}: ${from.label} → ${step.place.label}`,
            color: step.colorIndex !== null ? color : accents.route,
            travelerColor: accents.traveler,
            // "names" on a route names where it goes; the start is usually named already.
            labelEnds: step.showLabels ? 'end' : 'none',
            // Once drawn, goods keep moving along it.
            flow: true,
            travelerSize: 13,
            travelerIcon: step.icon ?? null,
            // Lines from the story always stay on the visible map.
            stayOnMap: true,
            timing: {
              startFrame: step.camera ? Math.max(start, landing - Math.round(travel * 0.3)) : start,
              durationInFrames: Math.max(reveal, Math.round(Math.min(gap, travelFull * 1.5) * 0.8)),
              easing: 'ease-in-out-cubic',
            },
            exitFrame,
            exitDuration: fadeOut,
          }),
        );
      }
    }

    lastFrame = Math.max(lastFrame, landing + reveal * (step.reveal === 'spread' ? 3 : 1), arrive);
    previousAnchor = storyStepAnchor(step) ?? previousAnchor;
  });

  // The story drives the camera on its own: mixing its moves with hand-set
  // keyframes would pull the camera between the two.
  const camera =
    keyframes.length > 0
      ? { ...base.camera, enabled: true, keyframes }
      : base.camera;
  const headlineEnd = Math.max(0, ...(story.headlines ?? []).map((headline) => (headline.until ?? headline.at + 2) * fps));
  const fitted = Math.max(1, Math.round(Math.max(lastFrame, headlineEnd) + Math.max(0, story.endHoldSeconds) * fps));
  // A length typed for the clip (to match the narration) wins over the fitted one.
  const suggestedDuration = story.clipSeconds ? Math.max(1, Math.round(story.clipSeconds * fps)) : fitted;
  if (lastFrame >= canvas.durationInFrames) {
    warnings.push(
      `The last step finishes at ${(lastFrame / fps).toFixed(1)}s, after the clip ends at ${(canvas.durationInFrames / fps).toFixed(1)}s. Tick "Set the clip length from the story" or lengthen the clip.`,
    );
  }
  return {
    content: {
      camera,
      highlights: [...base.highlights, ...highlights],
      markers: [...base.markers, ...markers],
      routes: [...base.routes, ...routes],
    },
    lastFrame,
    suggestedDuration,
    warnings,
  };
}
