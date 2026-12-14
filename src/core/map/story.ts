import { geoArea, geoCentroid, geoDistance, geoPath } from 'd3';
import { findBuiltInIcon } from '../motion/icons';
import type { GeoProjection } from 'd3';
import type {
  MapBadge,
  MapBadgeEntrance,
  MapBadgeExit,
  MapBadgeKind,
  MapBadgeRequest,
  MapBadgeSide,
  MapConnector,
  MapPlateEntrance,
  CanvasSettings,
  EasingName,
  MapCameraKeyframe,
  MapContent,
  MapHeadline,
  MapCallout,
  MapHighlight,
  MapMarker,
  MapPlace,
  MapRoute,
  MapRouteStyle,
  MapOverlayShape,
  MapShapeRequest,
  MapEra,
  MapStory,
  MapStoryStep,
  MapStyle,
} from '../types';
import { countryAt, countryById, findCountry, mapCountries, normalizeName, searchPlaces } from './data';
import type { LonLat } from './data';
import { MAP_ZOOM_MAX, defaultLabelStyle, defaultMapStory, newCallout, newHighlight, newMarker, newRoute } from './defaults';
import { findFlag } from '../infographic/flags';
import { parseCounterTarget } from '../text/counter';
import { formatMeterValue } from '../infographic/meters';
import { createMapProjection, globeRadius, homeView } from './geometry';
import { OPENING_SECONDS } from './timing';
import type { Point } from './geometry';
import { mapAccentsFor, mapPaletteById, shade } from './palettes';
import { findEra, findEraFeature, findEraFeatureCovering, newShape, parseDistance, withBorderLines } from './shapes';
import { EDIT_DANGER, EDIT_WAVE } from './palettes';
import { BADGE_SIZES, PHOTO_SQUARE_SIZE, PLATE_COLOR, TOKEN_FILL, TOKEN_OTHER_FILL, TOKEN_OTHER_RIM, TOKEN_OTHER_SYMBOL, TOKEN_RIM, TOKEN_SYMBOL, assetKindFromWord, flagIso, iconIsBare, newBadge, newConnector, normalizeSlug, sideColor } from './badges';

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

/** A place name, or "lat, lon" coordinates such as "39.8, 125.75" or "39.8N 125.75E". */
function resolvePlaceOrPoint(text: string): MapPlace | null {
  const raw = text.trim();
  const point = /^(-?\d+(?:\.\d+)?)\s*°?\s*([NS])?\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*°?\s*([EW])?$/i.exec(raw);
  if (point) {
    let lat = Number(point[1]);
    let lon = Number(point[3]);
    if (point[2]?.toUpperCase() === 'S') lat = -Math.abs(lat);
    if (point[4]?.toUpperCase() === 'W') lon = -Math.abs(lon);
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) return { label: raw, lon, lat };
  }
  // A named point for a town the place list does not have: "Lodz 51.76, 19.46" or "\"Falaise\" 48.9,-0.2".
  const named = /^["“]?([^"”]*?[^\d\s"”.,-][^"”]*?)["”]?\s+(-?\d+(?:\.\d+)?\s*°?\s*[NS]?\s*[, ]\s*-?\d+(?:\.\d+)?\s*°?\s*[EW]?)$/i.exec(raw);
  if (named) {
    const point = resolvePlaceOrPoint(named[2]);
    if (point && point.label === named[2].trim()) return { ...point, label: named[1].trim() };
  }
  return resolvePlace(raw);
}

const BADGE_ENTRANCES: MapBadgeEntrance[] = ['pop', 'draw', 'drop', 'flip'];

/** Size words a badge can take in a beat, against the usual size for its kind. */
const BADGE_SIZE_WORDS: Record<string, number> = { tiny: 0.55, small: 0.75, medium: 1, large: 1.3, big: 1.3, huge: 1.6 };
const SIZE_WORD_FOR: [number, string][] = Object.entries(BADGE_SIZE_WORDS)
  .filter(([word]) => word !== 'big')
  .map(([word, value]) => [value, word]);

/** Several badges in one beat each get smaller, so together they still leave the map readable. */
export function crowdScale(count: number): number {
  if (count <= 2) return 1;
  if (count === 3) return 0.88;
  if (count === 4) return 0.8;
  return 0.72;
}
const PLATE_ENTRANCES: MapPlateEntrance[] = ['slide', 'wipe', 'type'];
const BADGE_EXITS: MapBadgeExit[] = ['shrink', 'fade', 'flip'];

const BADGE_TAG = /^\[\s*([a-z]+)\s*:\s*([^\]]+?)\s*\]\s*(.*)$/i;
const BADGE_WORDS = /^(?:badge\s+)?(portrait|person|org|organisation|organization)\s+([^\s"“]+)\s*(.*)$/i;
const BADGE_PLAIN = /^badge\s+(flag|icon)\s+([^\s"“]+)\s*(.*)$/i;

/** The rest of a badge option: `"KIM IL SUNG" at Pyongyang side b flip`. */
function parseBadgeRest(kind: MapBadgeKind, slug: string, rest: string, where: string, problems: string[]): MapBadgeRequest {
  let text = rest.trim();
  const request: MapBadgeRequest = { kind, slug: normalizeSlug(slug), label: '', at: null, place: null, side: null, entrance: null, country: null };
  // Double quotes may hold an apostrophe ("PEOPLE'S LIBERATION ARMY"); single quotes may not.
  const quoted = /^["“]([^"“”]*)["”]\s*(.*)$/u.exec(text) ?? /^'([^']*)'\s*(.*)$/u.exec(text);
  if (quoted) {
    request.label = quoted[1].trim();
    text = quoted[2].trim();
  }
  // Settings at the end, in any order: an entrance word, "side b", "flag north-korea".
  for (let guard = 0; guard < 6; guard += 1) {
    const entrance = /(?:^|\s)(pop|draw|drop|flip)$/i.exec(text);
    const sizeWord = /(?:^|\s)(tiny|small|medium|large|big|huge)$/i.exec(text);
    const sizeNumber = /(?:^|\s)size\s+(\d+(?:\.\d+)?)\s*%?$/i.exec(text);
    const side = /(?:^|\s)side\s+(a|b|c|neutral)$/i.exec(text);
    const flag = /(?:^|\s)(?:flag|country)\s+(?:["“']([^"“”']+)["”']|(\S+))$/iu.exec(text);
    const frame = /(?:^|\s)(bare|plain|no hex|no hexagon|hex|hexagon)$/i.exec(text);
    const waves = /(?:^|\s)(waves|wave|signal)$/i.exec(text);
    const square = /(?:^|\s)(square)$/i.exec(text);
    const replace = /(?:^|\s)(replace|replaces|swap|succeeds)$/i.exec(text);
    const capture = /(?:^|\s)(capture|captures|take|takes|seize|seizes)$/i.exec(text);
    const bar = /(?:^|\s)(?:bar|rising|rise)(?:\s+["“]([^"“”]+)["”])?$/iu.exec(text);
    if (square) {
      request.square = true;
      text = text.slice(0, square.index).trim();
    } else if (capture) {
      request.capture = true;
      text = text.slice(0, capture.index).trim();
    } else if (replace) {
      request.replace = true;
      text = text.slice(0, replace.index).trim();
    } else if (bar) {
      request.bar = true;
      if (bar[1]) request.barLabel = bar[1].trim();
      text = text.slice(0, bar.index).trim();
    } else if (waves) {
      request.waves = true;
      text = text.slice(0, waves.index).trim();
    } else if (frame && kind === 'icon') {
      request.bare = !/^hex/i.test(frame[1]);
      text = text.slice(0, frame.index).trim();
    } else if (entrance) {
      request.entrance = entrance[1].toLowerCase() as MapBadgeEntrance;
      text = text.slice(0, entrance.index).trim();
    } else if (sizeWord) {
      request.scale = BADGE_SIZE_WORDS[sizeWord[1].toLowerCase()];
      text = text.slice(0, sizeWord.index).trim();
    } else if (sizeNumber) {
      const value = Number(sizeNumber[1]) / 100;
      if (value < 0.2 || value > 3) problems.push(`${where}: a badge size runs from 20% to 300%.`);
      else request.scale = value;
      text = text.slice(0, sizeNumber.index).trim();
    } else if (side) {
      request.side = side[1].toLowerCase() as MapBadgeSide;
      text = text.slice(0, side.index).trim();
    } else if (flag && kind !== 'flag' && kind !== 'icon') {
      const name = (flag[1] ?? flag[2]).trim();
      request.country = flagIso(name) ?? normalizeSlug(name);
      text = text.slice(0, flag.index).trim();
    } else break;
  }
  const at = /^at\s+(.+)$/i.exec(text);
  if (at) {
    // "at A -> B": the badge starts at A and moves to B (troops closing in on a target).
    const [fromText, toText] = at[1].split(/\s*(?:->|→)\s*/);
    request.at = fromText.trim();
    request.place = resolvePlaceOrPoint(request.at);
    if (!request.place) problems.push(`${where}: could not find "${request.at}" for the ${kind} badge.`);
    if (toText) {
      request.moveTo = resolvePlaceOrPoint(toText.trim());
      if (!request.moveTo) problems.push(`${where}: could not find "${toText.trim()}" for where the ${kind} badge moves to.`);
    }
    text = '';
  }
  if (text) problems.push(`${where}: did not understand "${text}" after the ${kind} badge.`);
  return request;
}

/** A badge option in any of its spellings, or null if the option is something else. */
function parseBadgeOption(option: string, where: string, problems: string[]): MapBadgeRequest | null | 'footage' {
  const tag = BADGE_TAG.exec(option);
  if (tag && /^(photo|archive|archival|picture|image)$/i.test(tag[1])) {
    // An archive photo of a place or an event: a square, a little bigger than a flag.
    const request = parseBadgeRest('portrait', tag[2], tag[3], where, problems);
    request.square = true;
    return request;
  }
  if (tag) {
    const kind = assetKindFromWord(tag[1]);
    if (kind === 'footage') return 'footage';
    if (!kind || kind === 'logo') {
      problems.push(`${where}: "[${tag[1]}:…]" is not a badge kind; use PORTRAIT, ORG, FLAG or ICON.`);
      return null;
    }
    return parseBadgeRest(kind, tag[2], tag[3], where, problems);
  }
  const words = BADGE_WORDS.exec(option) ?? BADGE_PLAIN.exec(option);
  if (words) {
    const kind = assetKindFromWord(words[1]);
    if (kind && kind !== 'footage' && kind !== 'logo') return parseBadgeRest(kind, words[2], words[3], where, problems);
  }
  return null;
}

const LINK_OPTION = /^(link|linked|connect|line|dashed|reported)\s+(.+?)\s*(?:->|→|=>)\s*(.+?)(?:\s+(dashed|solid))?$/i;

const quotedOrRaw = (text: string) => {
  const quoted = /^["“]([^"“”]*)["”]\s*(.*)$/u.exec(text.trim()) ?? /^'([^']*)'\s*(.*)$/u.exec(text.trim());
  return quoted ? { value: quoted[1].trim(), rest: quoted[2].trim() } : { value: '', rest: text.trim() };
};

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
/* ------------------------------------------------------------------ */
/* Areas, lines, rings and measures                                    */
/* ------------------------------------------------------------------ */

const SHAPE_WORDS = /^(area|zone|box|line|front|parallel|range|radius|measure|distance|historic)\b\s*(.*)$/i;

/** "51.0,2.4; 49.7,-1.9; Paris" (or the same split by "->") into places; null names the one it could not find. */
function placeList(text: string): { places: MapPlace[]; missing: string | null } {
  const parts = text
    .split(/\s*(?:;|->|→|=>)\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  const places: MapPlace[] = [];
  for (const part of parts) {
    const place = resolvePlaceOrPoint(part);
    if (!place) return { places, missing: part };
    places.push(place);
  }
  return { places, missing: null };
}

/**
 * Reads a shape option:
 *   area "OCCUPIED ZONE" 51.0,2.4; 49.7,-1.9; 47.2,6.1 | hatched
 *   box 38.6,124 to 37.4,129.6 "DMZ"
 *   line "FRONT LINE" 49.3,-1.2; 49.1,-0.4 dashed
 *   parallel 38 from 124 to 130 "38TH PARALLEL"
 *   range 50 km from Seoul "ARTILLERY RANGE"
 *   measure Taipei -> Xiamen      (labelled with the distance; "no label" hides it)
 *   historic "German Reich" hatched   (a country from the era overlay)
 * The whole option is kept as typed so the beat writes back out unchanged.
 */
/** Water blue for "water" lines: pipelines, rivers and canals, clear on a green country and on the dark map. */
const WATER_BLUE = '#4FC3F7';

function parseShapeOption(option: string, anchor: MapPlace | null, where: string, problems: string[]): MapShapeRequest | null {
  const match = SHAPE_WORDS.exec(option.trim());
  if (!match) return null;
  const word = match[1].toLowerCase();
  let rest = match[2];
  // The label is the first quoted text; style words can come anywhere after the points.
  const quoted = /["“]([^"“”]*)["”]/u.exec(rest);
  const label = quoted ? quoted[1].trim() : '';
  if (quoted) rest = rest.replace(quoted[0], ' ');
  const flag = (pattern: RegExp) => {
    const found = pattern.test(rest);
    rest = rest.replace(pattern, ' ');
    return found;
  };
  const hatched = flag(/\b(hatched|hatch|striped)\b/gi);
  // "ribbon": a broad soft green band, like the strip of life along a coast.
  const ribbon = flag(/\bribbon\b/gi);
  // "water": drawn in water blue, for pipelines, rivers and canals.
  const water = flag(/\b(water|blue)\b/gi);
  const dotted = flag(/\bdotted\b/gi);
  const dashed = flag(/\bdashed\b/gi);
  const solid = flag(/\bsolid\b/gi);
  const noLabel = flag(/\bno\s+label\b/gi);
  const flowing = flag(/\b(flow|flowing|beam|pulse along)\b/gi);
  const noEnds = flag(/\bno\s+ends?\b/gi);
  const withEnds = flag(/\bends\b/gi);
  // "over 6s" or "for 6 seconds": how long the line takes to grow.
  let drawSeconds: number | null = null;
  rest = rest.replace(/\b(?:over|for)\s+(\d+(?:\.\d+)?)\s*(?:s|sec|secs|seconds?)\b/gi, (_whole, value: string) => {
    drawSeconds = Number(value);
    return ' ';
  });
  rest = rest.replace(/\s+/g, ' ').trim();
  const dash = dotted ? 'dotted' : dashed ? 'dashed' : solid ? 'solid' : null;
  const request: MapShapeRequest = {
    kind: 'area',
    label,
    at: option.trim(),
    points: [],
    radiusKm: 0,
    dash,
    hatched,
    ...(ribbon ? { ribbon: true } : {}),
    ...(water ? { water: true } : {}),
    drawSeconds,
    flow: flowing,
    ends: noEnds ? false : withEnds ? true : null,
  };
  const need = (places: MapPlace[], missing: string | null, count: number, what: string): boolean => {
    if (missing) {
      problems.push(`${where}: could not find "${missing}" for the ${word}.`);
      return false;
    }
    if (places.length < count) {
      problems.push(`${where}: ${what}`);
      return false;
    }
    return true;
  };

  if (word === 'historic') {
    const name = label || rest;
    if (!name) {
      problems.push(`${where}: name the historical country, e.g. historic "German Reich".`);
      return null;
    }
    return { ...request, label: label || name, historic: name };
  }
  if (word === 'area' || word === 'zone') {
    const { places, missing } = placeList(rest);
    if (!need(places, missing, 3, 'an area needs at least three points, e.g. area "ZONE" 51,2; 49,-1; 47,6.')) return null;
    return { ...request, points: places };
  }
  if (word === 'box') {
    const corners = rest.split(/\s+to\s+|\s*(?:;|->|→)\s*/i).map((part) => part.trim()).filter(Boolean);
    const a = corners[0] ? resolvePlaceOrPoint(corners[0]) : null;
    const b = corners[1] ? resolvePlaceOrPoint(corners[1]) : null;
    if (!a || !b) {
      problems.push(`${where}: a box needs two corners, e.g. box 38.6,124 to 37.4,129.6.`);
      return null;
    }
    const points = [
      { label: '', lat: a.lat, lon: a.lon },
      { label: '', lat: a.lat, lon: b.lon },
      { label: '', lat: b.lat, lon: b.lon },
      { label: '', lat: b.lat, lon: a.lon },
    ];
    return { ...request, points };
  }
  if (word === 'line' || word === 'front') {
    const { places, missing } = placeList(rest);
    if (!need(places, missing, 2, 'a line needs at least two points, e.g. line "FRONT" 49.3,-1.2; 49.1,-0.4.')) return null;
    return { ...request, kind: 'line', points: places, dash: dash ?? (word === 'front' ? 'dashed' : null) };
  }
  if (word === 'parallel') {
    const parallel = /^(-?\d+(?:\.\d+)?)\s*°?\s*([NS])?(?:\s+from\s+(-?\d+(?:\.\d+)?)\s*°?\s*([EW])?\s+to\s+(-?\d+(?:\.\d+)?)\s*°?\s*([EW])?)?$/i.exec(rest);
    if (!parallel) {
      problems.push(`${where}: write a parallel as parallel 38 or parallel 17 from 105 to 108.`);
      return null;
    }
    let lat = Number(parallel[1]);
    if (parallel[2]?.toUpperCase() === 'S') lat = -Math.abs(lat);
    const lonOf = (value: string | undefined, side: string | undefined, fallback: number) => {
      if (value === undefined) return fallback;
      const lon = Number(value);
      return side?.toUpperCase() === 'W' ? -Math.abs(lon) : lon;
    };
    const centre = anchor?.lon ?? 0;
    const west = lonOf(parallel[3], parallel[4], Math.max(-180, centre - 12));
    const east = lonOf(parallel[5], parallel[6], Math.min(180, centre + 12));
    return {
      ...request,
      kind: 'line',
      label,
      points: [
        { label: '', lat, lon: west },
        { label: '', lat, lon: east },
      ],
      dash: dash ?? 'dashed',
    };
  }
  if (word === 'range' || word === 'radius') {
    const ring = /^(.+?)\s*(?:from|around|of|at)\s+(.+)$/i.exec(rest);
    const distanceText = ring ? ring[1] : rest;
    const radiusKm = parseDistance(distanceText);
    if (!radiusKm) {
      problems.push(`${where}: give the range a distance, e.g. range 50 km from Seoul.`);
      return null;
    }
    const centre = ring ? resolvePlaceOrPoint(ring[2]) : anchor;
    if (!centre) {
      problems.push(`${where}: ${ring ? `could not find "${ring[2]}" for the range.` : 'a range needs a centre, e.g. range 50 km from Seoul.'}`);
      return null;
    }
    return { ...request, kind: 'ring', points: [centre], radiusKm, dash: dash ?? 'dashed' };
  }
  // measure / distance
  const { places, missing } = placeList(rest);
  if (!need(places, missing, 2, 'a measure needs two places, e.g. measure Taipei -> Xiamen.')) return null;
  return { ...request, kind: 'measure', points: [places[0], places[places.length - 1]], dash: dash ?? 'solid', showLength: !noLabel };
}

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
    } else if (routeParts.length >= 2) {
      // "Normandy -> Paris -> Berlin": one route through every stop.
      const stops = routeParts.map((part) => resolvePlaceOrPoint(part));
      const missingStop = stops.findIndex((stop) => !stop);
      if (missingStop >= 0) {
        problems.push(`${where}: could not find "${routeParts[missingStop]}".`);
        return;
      }
      // A stop typed as bare coordinates is a point on the way, not a town: it gets no name on screen.
      const places = (stops as MapPlace[]).map((stop) => (COORDINATE_LABEL.test(stop.label) ? { ...stop, label: '' } : stop));
      step.kind = 'route';
      step.from = places[0];
      step.place = places[places.length - 1];
      if (places.length > 2) step.via = places.slice(1, -1);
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
      // A town the place list lacks, named with its coordinates: "Kinmen 24.45, 118.38".
      const point = missing.length > 0 ? resolvePlaceOrPoint(body) : null;
      if (point) {
        missing.length = 0;
        ids.length = 0;
        place = point;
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
    let calloutRequest: Partial<MapCallout> | null = null;
    let calloutMax: number | null = null;
    const quotedIn = (text: string) => [...text.matchAll(/["“']([^"“”']*)["”']/g)].map((match) => match[1].trim()).filter(Boolean);
    for (const option of optionParts.map((part) => part.trim()).filter(Boolean)) {
      const key = normalizeName(option);
      // Read from the option as typed: the normalised key drops the dot in "zoom 4.5".
      const zoom = /^zoom\s*(\d+(?:\.\d+)?)$/i.exec(option.trim());
      const color = /^colou?r\s*(\d+)$/.exec(key);
      const label = /^label\s*[:=]?\s*(.*)$/i.exec(option);
      const iconMatch = /^icon\s+(.+)$/i.exec(option.trim());
      const flagMatch = /^flag\s+(.+)$/i.exec(option.trim());
      const calloutMatch = /^(?:callout|stat|figure)\s+(.*)$/i.exec(option.trim());
      const meterMatch = /^(meter|gauge|progress|bar)\s+(.*)$/i.exec(option.trim());
      const maxMatch = /^max\s+([\d.]+)$/i.exec(option.trim());
      const badgeProblems: string[] = [];
      const badge = parseBadgeOption(option.trim(), where, badgeProblems);
      // "at Sirte" on a beat that is itself "Sirte 31.21, 16.59": the badge goes on the beat's own place,
      // even when the name alone is not in the place list.
      if (badge && badge !== 'footage' && badge.at && !badge.place) {
        const own = storyStepAnchor(step);
        if (own && own.label.trim().toLowerCase() === badge.at.trim().toLowerCase()) {
          badge.place = own;
          badgeProblems.splice(0, badgeProblems.length, ...badgeProblems.filter((problem) => !problem.includes(`could not find "${badge.at}"`)));
        }
      }
      problems.push(...badgeProblems);
      const linkMatch = LINK_OPTION.exec(option.trim());
      // "marker" and "pin" are other words for a site: a point and a name for a place.
      const siteMatch = /^(site|marker|pin|location|text|words)\s+(.+)$/i.exec(option.trim());
      const plateMatch = /^plate\s+(.+)$/i.exec(option.trim());
      const pulseAtMatch = /^(pulse|ring|burst)\s+at\s+(.+)$/i.exec(option.trim());
      const eraMatch = /^era\s+(.+)$/i.exec(option.trim());
      // "fade after 5s": the beat's words (a site or map text) fade out that long after they come in.
      const fadeAfterMatch = /^(?:fade|fade out|out|hide|gone)\s+after\s+(\d+(?:\.\d+)?)\s*(?:s|sec|secs|seconds?)?$/i.exec(option.trim());
      // "landed 15.6s ago": a strike that already hit before the map's first frame (a sequence carrying on).
      const landedMatch = /^(?:landed|hit|struck)\s+(\d+(?:\.\d+)?)\s*(?:s|sec|secs|seconds?)?\s+ago$/i.exec(option.trim());
      const wallMatch = /^(?:wall|big name|country name)\s+at\s+(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)(?:\s+size\s+(\d+(?:\.\d+)?))?$/i.exec(option.trim());
      // "marked 42.6s ago": the beat's town marker was already up that long before the first frame.
      const markedMatch = /^(?:marked|shown|on)\s+(\d+(?:\.\d+)?)\s*(?:s|sec|secs|seconds?)?\s+ago$/i.exec(option.trim());
      if (markedMatch) {
        step.markedAgo = Number(markedMatch[1]);
        continue;
      }
      // "pan over 6s": the camera takes that long to reach this beat's view, for a slow, even pan.
      const panMatch = /^(?:pan|move|glide|travel|zoom|camera)\s+over\s+(\d+(?:\.\d+)?)\s*(?:s|sec|secs|seconds?)?$/i.exec(option.trim());
      if (panMatch) {
        step.travelSeconds = Number(panMatch[1]);
        continue;
      }
      // "hits 31.30, 15.55; 31.22, 16.05; 31.15, 16.55": a strike's bombs, one on each spot, all at once.
      const hitsMatch = /^(?:hits|hit|bombs? at|targets?)\s+(.+)$/i.exec(option.trim());
      if (hitsMatch && /\d/.test(hitsMatch[1])) {
        const spots = hitsMatch[1].split(/\s*;\s*/).map((part) => resolvePlaceOrPoint(part)).filter((place): place is MapPlace => Boolean(place));
        if (spots.length === 0) problems.push(`${where}: write the hits as lat, lon pairs split by ";".`);
        else {
          step.hits = spots;
          if (step.routeStyle !== 'strike') step.routeStyle = 'strike';
        }
        continue;
      }
      // "clear badges": the badges, tokens and portraits fade out; the fills, lines and names stay.
      if (/^(?:clear|fade|hide)\s+(?:badges|tokens|icons|hexagons|hexes)$/i.test(option.trim())) {
        step.clearBadges = true;
        continue;
      }
      // "fade borders Libya, Egypt, Syria over 6s": the border lines around those countries fade away.
      const bordersMatch = /^(?:fade|hide|erase|remove)\s+(?:the\s+)?borders?\s+(?:of\s+|around\s+)?(.+?)(?:\s+over\s+(\d+(?:\.\d+)?)\s*(?:s|sec|secs|seconds?)?)?$/i.exec(option.trim());
      if (bordersMatch) {
        const names = bordersMatch[1].split(/\s*(?:,|\band\b|&)\s*/i).map((name) => name.trim()).filter(Boolean);
        const ids: string[] = [];
        for (const name of names) {
          const country = findCountry(name);
          if (country) ids.push(country.id);
          else problems.push(`${where}: no country called "${name}" for its borders.`);
        }
        if (ids.length > 0) step.fadeBorders = { countryIds: ids, seconds: bordersMatch[2] ? Number(bordersMatch[2]) : 4 };
        continue;
      }
      // "lay Italy over Libya": a country's shape lifts off its own place and settles over another.
      const layMatch = /^(?:lay|put|place|drop)\s+(.+?)\s+(?:over|on|onto|on top of)\s+(.+)$/i.exec(option.trim());
      if (layMatch) {
        // "lay the flag of Italy over Libya" (or "lay Italy's flag over Libya", "lay [FLAG:italy] over Libya"):
        // the other country is covered by that flag, cut to its shape, instead of the shape itself.
        const what = layMatch[1].trim();
        const flagged = /\bflag\b/i.test(what);
        const name = what
          .replace(/\[flag:([^\]]+)\]/i, '$1')
          .replace(/^(?:the\s+)?flag\s+of\s+/i, '')
          .replace(/(?:'s|’s)?\s+flag$/i, '')
          .replace(/-/g, ' ')
          .trim();
        const onto = findCountry(layMatch[2].trim());
        // A flag of its own ("the flag of libya-1969", "the flag of jamahiriya") lays that flag, not a country's.
        const ownFlag = flagged ? findFlag(name) : null;
        const country = findCountry(name) ?? (ownFlag && onto ? onto : null);
        if (!country || !onto) problems.push(`${where}: no country called "${!country ? name : layMatch[2].trim()}" to lay over.`);
        else step.overlay = { countryId: country.id, ontoId: onto.id, ...(flagged ? { flag: true } : {}), ...(ownFlag && normalizeName(ownFlag.name) !== normalizeName(country.name) ? { flagName: ownFlag.iso2 } : {}) };
        continue;
      }
      // "outline Sirte": a state's or province's border drawn on the map.
      const outlineMatch = /^(?:outline|border)\s+(?:of\s+)?(.+?)(?:\s+(?:district|province|state|region))?$/i.exec(option.trim());
      if (outlineMatch) {
        step.outline = outlineMatch[1].trim();
        continue;
      }
      // "lift Italy" / "lift Sirte": a laid-over shape or a drawn border fades away.
      const liftMatch = /^(?:lift|remove|take off)\s+(.+)$/i.exec(option.trim());
      if (liftMatch) {
        step.lift = liftMatch[1].split(/\s*(?:,|\band\b|&)\s*/i).map((name) => name.trim()).filter(Boolean);
        continue;
      }
      // "cross 31.0, 16.6" (or "cancel …"): the badge standing on each spot goes grey, drops and fades out.
      const crossMatch = /^(?:cross|cross out|cancel|x)\s+(.+)$/i.exec(option.trim());
      if (crossMatch) {
        const spots = crossMatch[1].split(/\s*;\s*/).map((part) => resolvePlaceOrPoint(part)).filter((place): place is MapPlace => Boolean(place));
        if (spots.length === 0) problems.push(`${where}: write what to cross out as lat, lon pairs split by ";".`);
        else step.cross = spots;
        continue;
      }
      // "label below": the town's name goes on that side of its spot (inland of a town on the coast, say).
      const labelSideMatch = /^(?:label|name)\s+(above|below|top|bottom|left|right)$/i.exec(option.trim());
      if (labelSideMatch) {
        const word = labelSideMatch[1].toLowerCase();
        step.labelSide = word === 'above' ? 'top' : word === 'below' ? 'bottom' : (word as 'top' | 'bottom' | 'left' | 'right');
        continue;
      }
      // "beam": a column of light rises from the beat's town.
      if (/^(?:beam|light beam|spotlight)$/i.test(option.trim())) {
        step.beam = true;
        continue;
      }
      if (wallMatch) {
        step.wall = { lat: Number(wallMatch[1]), lon: Number(wallMatch[2]), ...(wallMatch[3] ? { size: Number(wallMatch[3]) } : {}) };
        continue;
      }
      if (landedMatch) {
        step.landedAgo = Number(landedMatch[1]);
        if (step.routeStyle !== 'strike') step.routeStyle = 'strike';
        continue;
      }
      if (fadeAfterMatch) {
        step.fadeAfter = Number(fadeAfterMatch[1]);
        continue;
      }
      // "for 8s", "over 8 seconds", "takes 1:05": how long an invasion's spread takes (also at the end of "invade ...").
      const DURATION = /(?:^|\s)(?:for|over|takes|lasting)\s+((?:\d+:)?\d+(?:\.\d+)?)\s*(s|sec|secs|seconds?|m|min|mins|minutes?)?$/i;
      let optionText = option.trim();
      // Only on its own ("for 8s") or on an invasion ("invade Poland for 8s"), never inside another setting.
      const durationMatch = /^(for|over|takes|lasting|spread|invade|invasion|occupy|occupation)\b/i.test(optionText) ? DURATION.exec(optionText) : null;
      if (durationMatch) {
        const raw = durationMatch[1];
        const unit = (durationMatch[2] ?? 's').toLowerCase();
        const seconds = raw.includes(':') ? (parseStoryTime(raw) ?? 0) : Number(raw) * (unit.startsWith('m') ? 60 : 1);
        if (seconds > 0) step.spreadSeconds = seconds;
        optionText = optionText.slice(0, durationMatch.index).trim();
        if (!optionText) continue;
      }
      const invadeMatch = /^(spread|invade|invasion|occupy|occupation)(?:\s+(.+))?$/i.exec(optionText);
      const shape = eraMatch || badge ? null : parseShapeOption(option, storyStepAnchor(step), where, problems);
      const shapeWord = SHAPE_WORDS.test(option.trim());
      if (eraMatch) {
        const name = eraMatch[1].trim();
        step.era = /^(off|none|today|modern|now)$/i.test(name) ? 'off' : name;
      } else if (shape) {
        step.shapes = [...(step.shapes ?? []), shape];
      } else if (shapeWord && !badge && !LINK_OPTION.test(option.trim())) {
        // parseShapeOption already said what was wrong.
      } else if (badge === 'footage') {
        problems.push(`${where}: footage plays in the Vintage Film section; name the upload footage__<name>.mp4 there.`);
      } else if (badge) {
        step.badges = [...(step.badges ?? []), badge];
      } else if (linkMatch) {
        const dashed = /^(dashed|reported)$/i.test(linkMatch[1]) || linkMatch[4]?.toLowerCase() === 'dashed';
        step.links = [...(step.links ?? []), { from: normalizeSlug(linkMatch[2]), to: normalizeSlug(linkMatch[3]), dash: dashed ? 'dashed' : 'solid' }];
      } else if (siteMatch) {
        // "text "AROUND FIFTY VEHICLES" at …": map words with no point under them.
        const textOnly = /^(text|words)$/i.test(siteMatch[1]);
        const siteText = siteMatch[2];
        const sideWord = /\s+(left|right|top|bottom|above|below)$/i.exec(siteText);
        const sideName = sideWord ? sideWord[1].toLowerCase() : null;
        const siteSide = sideName === 'above' ? 'top' : sideName === 'below' ? 'bottom' : (sideName as 'left' | 'right' | 'top' | 'bottom' | null);
        const { value, rest: afterFirst } = quotedOrRaw(sideWord ? siteText.slice(0, sideWord.index) : siteText);
        // A second quoted part is set lighter after the first on the plate: text "Fertile Crescent" "Plan".
        const second = value && /^["“']/.test(afterFirst) ? quotedOrRaw(afterFirst) : null;
        const rest = second ? second.rest : afterFirst;
        const at = /^at\s+(.+)$/i.exec(rest);
        const label = value || rest.replace(/\s+at\s+.*$/i, '').trim();
        const where2 = at ? at[1].trim() : value ? null : label;
        const place = where2 ? resolvePlaceOrPoint(where2) : null;
        if (where2 && !place) problems.push(`${where}: could not find "${where2}" for the site.`);
        step.site = { label, at: at ? at[1].trim() : null, place, ...(siteSide ? { side: siteSide } : {}), ...(textOnly ? { textOnly: true } : {}), ...(second?.value ? { light: second.value } : {}) };
      } else if (pulseAtMatch) {
        step.pulse = pulseAtMatch[1].toLowerCase() === 'burst' ? 'burst' : 'ring';
        step.pulseAt = pulseAtMatch[2].trim();
        step.pulsePlace = resolvePlaceOrPoint(step.pulseAt);
        if (!step.pulsePlace) problems.push(`${where}: could not find "${step.pulseAt}" for the ${pulseAtMatch[1].toLowerCase()}.`);
      } else if (plateMatch) {
        const { value, rest } = quotedOrRaw(plateMatch[1]);
        step.plate = value || rest;
      } else if (key === 'pulse' || key === 'ring') step.pulse = 'ring';
      else if (key === 'burst') step.pulse = 'burst';
      else if (iconMatch) {
        const typed = iconMatch[1].trim();
        const icon = findBuiltInIcon(typed);
        if (icon) {
          step.icon = icon.id;
          // "icon tanks" is several tanks; "icon tank" is one.
          const plain = normalizeName(typed);
          const plural = plain.endsWith('s') && plain !== normalizeName(icon.name) && plain !== normalizeName(icon.label) && !normalizeName(icon.label).endsWith('s');
          if (plural) step.iconCount = 3;
        }
        else problems.push(`${where}: there is no built-in icon called "${iconMatch[1].trim()}".`);
      } else if (flagMatch) {
        const raw = flagMatch[1];
        const parts = quotedIn(raw);
        const query = parts.length > 0 && raw.trim().startsWith(parts[0]) ? parts[0] : raw.replace(/["“'].*$/u, '').trim() || parts[0];
        const flag = findFlag(query || raw);
        if (!flag) problems.push(`${where}: "${query || raw}" is not in the built-in flag set.`);
        else calloutRequest = { style: 'flag', flag: flag.iso2, text: parts.length > 1 ? parts.slice(1).join(' ') : flag.name };
      } else if (calloutMatch) {
        const [text = '', subtext = '', note = ''] = quotedIn(calloutMatch[1]);
        if (!text) problems.push(`${where}: a callout needs a figure or word, e.g. callout "4.2M" "GDP".`);
        else calloutRequest = { style: 'stat', text, subtext, note };
      } else if (meterMatch) {
        const valueText = /^\s*["“']?([^"“”'\s]+)["”']?\s*(.*)$/u.exec(meterMatch[2]);
        const parsedValue = parseCounterTarget(valueText?.[1] ?? '');
        if (!parsedValue) problems.push(`${where}: give the meter a number, e.g. meter 72% \"Renewables\".`);
        else {
          const [label = '', note = ''] = quotedIn(valueText?.[2] ?? '');
          calloutRequest = {
            style: 'meter',
            meterStyle: meterMatch[1].toLowerCase() === 'gauge' ? 'ring' : 'bar',
            value: parsedValue.value,
            prefix: parsedValue.prefix.trim(),
            suffix: parsedValue.suffix.trim(),
            decimals: parsedValue.decimals,
            text: label || 'Share',
            note,
          };
        }
      } else if (maxMatch) calloutMax = Number(maxMatch[1]);
      else if (zoom) step.zoom = Number(zoom[1]);
      else if (color) step.colorIndex = Math.max(0, Number(color[1]) - 1);
      else if (label) step.label = label[1].trim();
      else if (invadeMatch) {
        // "invade" on a route takes the countries its stops are in; "invade Poland, Belarus" names them.
        step.reveal = 'spread';
        const named = (invadeMatch[2] ?? '').trim();
        const fromMatch = /^from\s+(.+)$/i.exec(named);
        const areaMatch = /^(?:area|region|zone)\s+(.+)$/i.exec(named);
        if (areaMatch) {
          // A place too small or too joined-up to be a country (an island city): its outline drawn as points.
          const corners = areaMatch[1].split(/\s*;\s*/).filter(Boolean).map((text) => resolvePlaceOrPoint(text));
          if (corners.some((corner) => !corner) || corners.length < 3) problems.push(`${where}: "invade area" needs three or more points, split by ";".`);
          else step.invadeArea = corners as MapPlace[];
          step.invade = [];
        } else if (fromMatch) {
          const from = resolvePlaceOrPoint(fromMatch[1]) ?? (() => {
            const country = findCountry(fromMatch[1]);
            return country ? { label: country.name, lon: country.labelPoint[0], lat: country.labelPoint[1] } : null;
          })();
          if (!from) problems.push(`${where}: could not find "${fromMatch[1]}" for where the invasion comes from.`);
          else step.spreadFrom = from;
        } else if (step.kind === 'route') {
          const ids: string[] = [];
          for (const name of named.split(/\s*,\s*|\s+and\s+/).filter(Boolean)) {
            const country = findCountry(name);
            if (country) ids.push(country.id);
            else problems.push(`${where}: could not find the country "${name}" to invade.`);
          }
          step.invade = ids;
        } else if (named) problems.push(`${where}: write the countries first (Poland | invade from Germany), or put "invade Poland" on a route such as Berlin -> Warsaw.`);
      } else if (['strike', 'strikes', 'missile strike', 'missile', 'missiles', 'hit', 'airstrike', 'air strike'].includes(key)) step.routeStyle = 'strike';
      else if (['blast', 'explodes', 'explode', 'explosion', 'blows up'].includes(key)) {
        // An explosion on the place at the beat's time with no jet flying in (an airliner blown up in the air).
        step.routeStyle = 'strike';
        step.blastOnly = true;
      }
      else if (/^(?:3d|tilt|tilted|perspective|lean)(?:\s+(\d+(?:\.\d+)?))?$/.test(key)) {
        const degrees = /(\d+(?:\.\d+)?)$/.exec(key);
        // Up to about 50 degrees the leaned map still reaches the top of the frame.
        step.pitch = Math.max(0, Math.min(50, degrees ? Number(degrees[1]) : 38));
      } else if (['flat', 'no tilt', '2d', 'top down'].includes(key)) step.pitch = 0;
      else if (['no line', 'no track', 'icon only', 'no route line'].includes(key)) step.routeLine = false;
      else if (['dotted', 'dots', 'dotted line'].includes(key)) step.routeDash = 'dotted';
      else if (['dashed', 'dashes', 'dashed line'].includes(key)) step.routeDash = 'dashed';
      else if (['curved', 'curve', 'arc', 'arced', 'bowed'].includes(key)) step.routeCurved = true;
      else if (key === 'fade') step.reveal = 'fade';
      else if (['advance', 'attack', 'offensive', 'push', 'arrow'].includes(key)) step.routeStyle = 'advance';
      else if (['retreat', 'withdraw', 'withdrawal', 'fall back'].includes(key)) step.routeStyle = 'retreat';
      else if (['clear', 'clear previous', 'clear all', 'new subject'].includes(key)) step.clearPrevious = true;
      else if (['unlight', 'go dark', 'lights off', 'light off'].includes(key)) step.unlight = true;
      else if (['keep previous', 'keep all', 'keep badges', 'add'].includes(key)) step.keepPrevious = true;
      else if (['keep camera', 'stay', 'no camera', 'hold'].includes(key)) step.camera = false;
      else if (['follow', 'go', 'move camera', 'camera'].includes(key)) explicitCamera = true;
      else if (['no highlight', 'no fill', 'camera only', 'look'].includes(key)) step.highlight = false;
      else if (['danger', 'tension', 'threat', 'hostile', 'red', 'enemy'].includes(key)) step.danger = true;
      else if (['no labels', 'no label', 'unlabelled', 'unlabeled', 'no names'].includes(key)) {
        step.showLabels = false;
        step.hideLabels = true;
      } else if (['names', 'labels', 'show names', 'name'].includes(key)) {
        step.showLabels = true;
        step.hideLabels = false;
      }
      else problems.push(`${where}: did not understand "${option}".`);
    }
    if (calloutRequest) {
      const anchor = storyStepAnchor(step);
      if (!anchor) problems.push(`${where}: a callout needs a country, city or route to point at.`);
      else {
        const percent = String(calloutRequest.suffix ?? '').includes('%');
        const value = calloutRequest.value ?? 0;
        step.callout = newCallout(anchor, {
          ...calloutRequest,
          icon: calloutRequest.icon ?? step.icon,
          max: calloutMax ?? (percent ? 100 : Math.max(100, Math.abs(value))),
        });
      }
    }
    const movingBadges = (step.badges ?? []).some((badge) => badge.moveTo);
    if (step.spreadSeconds && step.reveal !== 'spread' && !movingBadges) problems.push(`${where}: "for ${step.spreadSeconds}s" sets how long an invasion takes; add "spread" or "invade" to the beat.`);
    if (step.routeStyle && step.routeStyle !== 'strike' && step.kind !== 'route') problems.push(`${where}: "${step.routeStyle}" draws a route, so write it on a beat like Normandy -> Paris.`);
    // A route over the whole world draws in place rather than zooming in on it.
    // (An invasion, an army's move or a strike is a subject of its own: the camera always goes there.)
    const military = Boolean(step.invade) || step.routeStyle === 'advance' || step.routeStyle === 'retreat' || step.routeStyle === 'strike';
    if (step.kind === 'route' && step.camera && !explicitCamera && !military && lastCameraKind === 'world') step.camera = false;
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
      if (step.reveal === 'spread' && !step.invade && !step.spreadFrom) options.push('spread');
      if (step.spreadFrom) options.push(`spread from ${placeText(step.spreadFrom)}`);
      if (step.invade && step.invadeArea?.length) options.push(`invade area ${step.invadeArea.map((corner) => `${corner.lat}, ${corner.lon}`).join('; ')}`);
      else if (step.invade) options.push(`invade${step.invade.length ? ` ${step.invade.map((id) => countryById(id)?.name ?? id).join(', ')}` : ''}`);
      if (step.spreadSeconds) options.push(`for ${step.spreadSeconds}s`);
      if (step.zoom !== null) options.push(`zoom ${step.zoom}`);
      if (!step.camera) options.push('keep camera');
      if (typeof step.pitch === 'number') options.push(step.pitch === 0 ? 'flat' : `tilt ${step.pitch}`);
      if (step.routeLine === false) options.push('no line');
      if (step.routeDash) options.push(step.routeDash);
      if (step.routeCurved) options.push('curved');
      if (!step.highlight && step.kind !== 'world') options.push('no highlight');
      if (step.showLabels) options.push('names');
      if (step.hideLabels) options.push('no labels');
      if (step.icon) options.push(`icon ${step.icon.replace(/^icon:/, '').replace(/-/g, ' ')}${(step.iconCount ?? 1) > 1 ? 's' : ''}`);
      if (step.label) options.push(`label: ${step.label}`);
      if (step.colorIndex !== null) options.push(`colour ${step.colorIndex + 1}`);
      const callout = step.callout;
      if (callout) {
        if (callout.style === 'flag' && callout.flag) options.push(`flag ${callout.flag}${callout.text ? ` "${callout.text.replace(/"/g, '')}"` : ''}`);
        else if (callout.style === 'stat') {
          const parts = [callout.text, callout.subtext, callout.note];
          while (parts.length > 0 && !parts[parts.length - 1]) parts.pop();
          if (parts.length > 0) options.push(`callout ${parts.map((part) => `"${part.replace(/"/g, '')}"`).join(' ')}`);
        } else {
          const figure = formatMeterValue(callout.value, { prefix: callout.prefix, suffix: callout.suffix, decimals: callout.decimals });
          const label = callout.text ? ` "${callout.text.replace(/"/g, '')}"` : '';
          options.push(`${callout.meterStyle === 'ring' ? 'gauge' : 'meter'} ${figure}${label}`);
        }
      }
      for (const badge of step.badges ?? []) {
        const parts = [`[${badge.kind.toUpperCase()}:${badge.slug}]`];
        if (badge.label) parts.push(`"${badge.label.replace(/"/g, '')}"`);
        if (badge.at) parts.push(`at ${badge.at}`);
        if (badge.country) parts.push(`flag ${badge.country.length === 2 ? badge.country.toLowerCase() : badge.country}`);
        if (badge.side) parts.push(`side ${badge.side}`);
        if (badge.scale && badge.scale !== 1) {
          const word = SIZE_WORD_FOR.find(([value]) => Math.abs(value - badge.scale!) < 1e-6)?.[1];
          parts.push(word ?? `size ${Math.round(badge.scale * 100)}%`);
        }
        if (badge.bare === true) parts.push('bare');
        if (badge.bare === false) parts.push('hex');
        if (badge.waves) parts.push('waves');
        if (badge.replace) parts.push('replace');
        if (badge.capture) parts.push('capture');
        if (badge.bar) parts.push(badge.barLabel ? `bar "${badge.barLabel}"` : 'bar');
        if (badge.entrance) parts.push(badge.entrance);
        options.push(parts.join(' '));
      }
      for (const link of step.links ?? []) options.push(`${link.dash === 'dashed' ? 'dashed' : 'link'} ${link.from} -> ${link.to}`);
      if (step.site) options.push(`${step.site.textOnly ? 'text' : 'site'} "${step.site.label.replace(/"/g, '')}"${step.site.light ? ` "${step.site.light.replace(/"/g, '')}"` : ''}${step.site.at ? ` at ${step.site.at}` : ''}${step.site.side ? ` ${step.site.side}` : ''}`);
      if (step.pulse) options.push(`${step.pulse === 'burst' ? 'burst' : 'pulse'}${step.pulseAt ? ` at ${step.pulseAt}` : ''}`);
      if (step.plate) options.push(`plate "${step.plate.replace(/"/g, '')}"`);
      if (step.routeStyle && step.routeStyle !== 'line') options.push(step.routeStyle);
      for (const shape of step.shapes ?? []) options.push(shape.at);
      if (step.era) options.push(`era ${step.era}`);
      if (step.clearPrevious) options.push('clear');
      if (step.unlight) options.push('unlight');
      if (step.keepPrevious) options.push('keep previous');
      if (step.fadeAfter) options.push(`fade after ${step.fadeAfter}s`);
      if (step.landedAgo != null) options.push(`landed ${step.landedAgo}s ago`);
      if (step.blastOnly) options.push('blast');
      if (step.markedAgo != null) options.push(`marked ${step.markedAgo}s ago`);
      if (step.travelSeconds) options.push(`pan over ${step.travelSeconds}s`);
      if (step.hits?.length) options.push(`hits ${step.hits.map((spot) => `${spot.lat}, ${spot.lon}`).join('; ')}`);
      if (step.clearBadges) options.push('clear badges');
      if (step.fadeBorders) options.push(`fade borders ${step.fadeBorders.countryIds.map((id) => countryById(id)?.name ?? id).join(', ')} over ${step.fadeBorders.seconds}s`);
      if (step.beam) options.push('beam');
      if (step.overlay) options.push(`lay ${step.overlay.flag ? 'the flag of ' : ''}${countryById(step.overlay.countryId)?.name ?? step.overlay.countryId} over ${countryById(step.overlay.ontoId)?.name ?? step.overlay.ontoId}`);
      if (step.outline) options.push(`outline ${step.outline}`);
      if (step.lift?.length) options.push(`lift ${step.lift.join(', ')}`);
      if (step.cross?.length) options.push(`cross ${step.cross.map((spot) => `${spot.lat}, ${spot.lon}`).join('; ')}`);
      if (step.labelSide) options.push(`label ${step.labelSide === 'top' ? 'above' : step.labelSide === 'bottom' ? 'below' : step.labelSide}`);
      if (step.wall) options.push(`wall at ${step.wall.lat}, ${step.wall.lon}${step.wall.size ? ` size ${step.wall.size}` : ''}`);
      return `${time} ${storyStepTarget(step)}${options.length ? ` | ${options.join(' | ')}` : ''}`;
    })
    .map((line, index) => ({ at: steps[index].at, line }));
  for (const headline of headlines) lines.push({ at: headline.at, line: headlineLine(headline) });
  return lines
    .sort((a, b) => a.at - b.at)
    .map((entry) => entry.line)
    .join('\n');
}

/**
 * How a place is written back into the beats: its name when the place list
 * finds it there, else its name with its coordinates ("Poznan 52.41, 16.93"),
 * so a town given by coordinates still reads back after the text is rebuilt.
 */
const COORDINATE_LABEL = /^-?\d+(?:\.\d+)?\s*°?\s*[NS]?\s*[, ]\s*-?\d+(?:\.\d+)?\s*°?\s*[EW]?$/i;

function placeText(place: MapPlace | null | undefined): string {
  if (!place) return '?';
  const label = place.label.trim();
  const round = (value: number) => Math.round(value * 1000) / 1000;
  const coords = `${round(place.lat)}, ${round(place.lon)}`;
  if (!label) return coords;
  // Typed as plain coordinates: already says where it is.
  if (/^-?\d+(?:\.\d+)?\s*°?\s*[NS]?\s*[, ]\s*-?\d+(?:\.\d+)?\s*°?\s*[EW]?$/i.test(label)) return label;
  const found = resolvePlace(label);
  if (found && Math.abs(found.lat - place.lat) < 0.05 && Math.abs(found.lon - place.lon) < 0.05) return label;
  return `${label} ${coords}`;
}

/** A short description of what a step shows. */
export function storyStepTarget(step: MapStoryStep): string {
  switch (step.kind) {
    case 'world':
      return 'world';
    case 'route':
      return [step.from, ...(step.via ?? []), step.place].map(placeText).join(' -> ');
    case 'place':
      return placeText(step.place);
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

/** A country's main landmass in longitude/latitude (its far-flung islands and territories left out). */
export function mainPolygonsLonLat(id: string): LonLat[][][] {
  return mainPolygons([id], (polygon) => {
    const ring = polygon[0];
    if (!ring?.length) return null;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const [x, y] of ring) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    return x1 - x0 > 180 ? null : [[x0, y0], [x1, y1]];
  });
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
  /** Outlines the beat also shows (a historic country, an era's version of a country), to frame whole. */
  extra: LonLat[][][] = [],
): StoryView {
  if (style.shape === 'globe') return globeView(step, style, canvas, story, previous, extra);
  const projection = createMapProjection(style, canvas);
  const home = homeView(projection, canvas, style);
  const path = geoPath(projection);
  const pixelBox = (object: Parameters<typeof path.bounds>[0]): Box | null => {
    const bounds = path.bounds(object);
    if (!bounds.every((corner) => corner.every(Number.isFinite))) return null;
    return bounds as Box;
  };
  let view: StoryView | null = null;
  // Set when the view was fitted to the countries the beat lights: a zoom typed on the beat may then
  // pull back further, never closer than the fit, so every lit country is seen whole with its borders.
  let fitted = false;
  const extraPolygons = extra.filter((polygon) => {
    const box = pixelBox({ type: 'Polygon', coordinates: polygon });
    return box !== null && box[1][0] - box[0][0] < canvas.width * 0.5;
  });
  if (step.kind === 'world') {
    view = { lon: home.lon, lat: home.lat, zoom: 1 };
  } else if (step.kind === 'countries') {
    // A piece cut by the map's edge (Chukotka, the Aleutians) projects to a
    // box spanning the whole map; leave it out of the framing.
    const polygons = [
      ...mainPolygons(step.countryIds, (polygon) => {
        const box = pixelBox({ type: 'Polygon', coordinates: polygon });
        return box && box[1][0] - box[0][0] < canvas.width * 0.5 ? box : null;
      }),
      ...extraPolygons,
    ];
    const box = polygons.length ? pixelBox({ type: 'MultiPolygon', coordinates: polygons }) : null;
    // A box wider than most of the world means the outline crossed the date line.
    const usable = box && box[1][0] - box[0][0] < canvas.width * 0.92 ? box : null;
    view = usable ? flatView(usable, projection, canvas, story.padding) : null;
    fitted = Boolean(view);
  } else if (step.kind === 'route' && step.from && step.place) {
    const projected = [step.from, ...(step.via ?? []), step.place].map((place) => projection([place.lon, place.lat]));
    // An invasion frames the whole country being taken, not just the road in; a drawn area frames itself.
    const taken = step.invadeArea?.length ? [] : invadedCountries(step);
    for (const corner of step.invadeArea ?? []) projected.push(projection([corner.lon, corner.lat]));
    if (taken.length > 0) {
      const polygons = mainPolygons(taken, (polygon) => {
        const box = pixelBox({ type: 'Polygon', coordinates: polygon });
        return box && box[1][0] - box[0][0] < canvas.width * 0.5 ? box : null;
      });
      const box = polygons.length ? pixelBox({ type: 'MultiPolygon', coordinates: polygons }) : null;
      if (box) projected.push(box[0], box[1]);
    }
    if (extraPolygons.length > 0) {
      const box = pixelBox({ type: 'MultiPolygon', coordinates: extraPolygons });
      if (box) projected.push(box[0], box[1]);
    }
    const points = projected.filter((point): point is [number, number] => Boolean(point));
    const xs = points.map((point) => point[0]);
    const ys = points.map((point) => point[1]);
    if (points.length === projected.length && Math.max(...xs) - Math.min(...xs) < canvas.width * 0.92) {
      const box: Box = [
        [Math.min(...xs), Math.min(...ys)],
        [Math.max(...xs), Math.max(...ys)],
      ];
      view = flatView(box, projection, canvas, story.padding + 0.4);
      fitted = Boolean(view) && (taken.length > 0 || extraPolygons.length > 0);
    }
  } else if (step.kind === 'place' && step.place) {
    view = { lon: step.place.lon, lat: step.place.lat, zoom: story.placeZoom };
    // A city beat that also shows a historic country frames that country.
    if (extraPolygons.length > 0) {
      const box = pixelBox({ type: 'MultiPolygon', coordinates: extraPolygons });
      const wide = box ? flatView(box, projection, canvas, story.padding) : null;
      if (wide) {
        view = wide;
        fitted = true;
      }
    }
  }
  if (!view) {
    const anchor = storyStepAnchor(step);
    view = anchor ? { lon: anchor.lon, lat: anchor.lat, zoom: 2 } : previous ?? { ...home, zoom: 1 };
  }
  const zoom = fitted && step.zoom !== null ? Math.min(step.zoom, view.zoom) : (step.zoom ?? view.zoom);
  return { lon: round(view.lon), lat: round(view.lat), zoom: clampZoom(zoom) };
}

function globeView(
  step: MapStoryStep,
  style: MapStyle,
  canvas: CanvasSettings,
  story: Pick<MapStory, 'padding' | 'placeZoom'>,
  previous: StoryView | null,
  extra: LonLat[][][] = [],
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
    polygons.push(...extra);
    if (polygons.length === 0) {
      view = previous ?? { lon: style.centralMeridian, lat: 20, zoom: 1 };
    } else {
      const object = { type: 'MultiPolygon' as const, coordinates: polygons };
      const centre = geoCentroid(object) as LonLat;
      const points = polygons.flatMap((polygon) => polygon[0].filter((_, index) => index % 4 === 0));
      const fit = fitAngle(centre, points);
      // A typed zoom may pull back further than the fit, never closer, so the lit countries are seen whole.
      return { lon: round(centre[0]), lat: round(centre[1]), zoom: clampZoom(step.zoom !== null ? Math.min(step.zoom, fit) : fit) };
    }
  } else if (step.kind === 'route' && step.from && step.place) {
    const stops: LonLat[] = [step.from, ...(step.via ?? []), step.place].map((place) => [place.lon, place.lat]);
    const centre = geoCentroid({ type: 'LineString', coordinates: stops }) as LonLat;
    view = { lon: centre[0], lat: centre[1], zoom: fitAngle(centre, stops) * 0.8 };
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
  content: Pick<MapContent, 'camera' | 'highlights' | 'markers' | 'routes' | 'callouts' | 'badges' | 'connectors' | 'shapes' | 'eras'>;
  /** The frame the last step finishes revealing. */
  lastFrame: number;
  /** A clip length that ends the configured hold after the last step. */
  suggestedDuration: number;
  warnings: string[];
}

const isStoryItem = (item: { id: string }) => item.id.startsWith(STORY_PREFIX);

/** Removes everything a previous build made, keeping hand-made items. */
export function withoutStoryItems(content: MapContent): Pick<MapContent, 'camera' | 'highlights' | 'markers' | 'routes' | 'callouts' | 'badges' | 'connectors' | 'shapes' | 'eras'> {
  return {
    camera: { ...content.camera, keyframes: content.camera.keyframes.filter((keyframe) => !isStoryItem(keyframe)) },
    highlights: content.highlights.filter((item) => !isStoryItem(item)),
    markers: content.markers.filter((item) => !isStoryItem(item)),
    routes: content.routes.filter((item) => !isStoryItem(item)),
    callouts: (content.callouts ?? []).filter((item) => !isStoryItem(item)),
    badges: (content.badges ?? []).filter((item) => !isStoryItem(item)),
    connectors: (content.connectors ?? []).filter((item) => !isStoryItem(item)),
    shapes: (content.shapes ?? []).filter((item) => !isStoryItem(item)),
    eras: content.eras ?? [],
  };
}

/** The countries an "invade" route takes: as named, else those its stops after the first stand in. */
export function invadedCountries(step: MapStoryStep, from: MapPlace | null = step.from): string[] {
  if (!step.invade) return [];
  if (step.invade.length) return step.invade;
  if (step.invadeArea?.length) {
    const ids = step.invadeArea.map((corner) => countryAt(corner.lon, corner.lat)?.id).filter((id): id is string => Boolean(id));
    const under = step.place ? countryAt(step.place.lon, step.place.lat)?.id : undefined;
    return under ? [under] : ids.length ? [ids[0]] : [];
  }
  const startCountry = from ? (countryAt(from.lon, from.lat)?.id ?? null) : null;
  const stops = [...(step.via ?? []), step.place].filter((stop): stop is MapPlace => Boolean(stop));
  return Array.from(new Set(stops.map((stop) => countryAt(stop.lon, stop.lat)?.id).filter((id): id is string => Boolean(id) && id !== startCountry)));
}

/** An invasion's units: always tanks. */
const INVASION_ICON = 'icon:tank';

/** Ships, boats and the like: they move on the water, so they get no line under them. */
function isNavalIcon(icon: string | null | undefined): boolean {
  return Boolean(icon) && /(?:^|:)(ship|warship|boat|ferry|aircraft-carrier|carrier|submarine|destroyer|frigate|landing-craft)s?$/i.test(icon!.trim());
}

function insideRing(point: MapPlace, ring: MapPlace[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const a = ring[i];
    const b = ring[j];
    if ((a.lat > point.lat) !== (b.lat > point.lat) && point.lon < ((b.lon - a.lon) * (point.lat - a.lat)) / (b.lat - a.lat) + a.lon) inside = !inside;
  }
  return inside;
}

/** The red of a missile's trail and its hit. */
const STRIKE_COLOR = '#B3261E';
/** Olive drab, for a tank or ship with no side. */
const UNIT_COLOR = '#6B7044';

/**
 * Where an invasion of these countries starts: the point of their border
 * nearest to where it comes from, so the colour pours in from that side
 * rather than growing out of the middle. Null (the middle) when it comes from
 * nowhere or from inside them.
 */
export function invasionStart(countryIds: string[], from: MapPlace | null): MapPlace | null {
  if (!from) return null;
  const inside = countryAt(from.lon, from.lat);
  if (inside && countryIds.includes(inside.id)) return from;
  let best: { lon: number; lat: number; d: number } | null = null;
  for (const id of countryIds) {
    const country = countryById(id);
    if (!country) continue;
    for (const polygon of country.polygons) {
      const ring = polygon[0];
      const stride = Math.max(1, Math.floor(ring.length / 400));
      for (let index = 0; index < ring.length; index += stride) {
        const [lon, lat] = ring[index];
        const d = geoDistance([from.lon, from.lat], [lon, lat]);
        if (!best || d < best.d) best = { lon, lat, d };
      }
    }
  }
  return best ? { label: from.label, lon: best.lon, lat: best.lat } : null;
}

/**
 * Turns the story into camera keyframes and map items. For each step the
 * camera holds where it is until the step's time, then travels to frame the
 * step; the highlight, marker or route reveals as it lands, and (unless the
 * story keeps them) fades as the next step begins.
 */
export function buildMapStory(content: MapContent, canvas: CanvasSettings, story: MapStory): StoryBuild {
  const fps = canvas.fps;
  const warnings: string[] = [];
  // A beat that says how long its invasion takes ("for 8s") holds back every later beat until the
  // spread has finished, so nothing else starts animating over it.
  const steps: MapStoryStep[] = [];
  {
    let freeAt = -Infinity;
    // Beats after a wait move by the same amount, so they keep their spacing rather than bunching up.
    let shift = 0;
    for (const step of [...story.steps].sort((a, b) => a.at - b.at)) {
      let at = Math.round((step.at + shift) * 10) / 10;
      if (at < freeAt) {
        warnings.push(`The beat at ${formatStoryTime(step.at)} waits until ${formatStoryTime(freeAt)}, when the invasion before it has finished.`);
        shift += freeAt - at;
        at = freeAt;
      }
      steps.push(at === step.at ? step : { ...step, at });
      if (step.spreadSeconds && step.reveal === 'spread') {
        const flight = step.camera ? story.travelSeconds * 0.65 : 0;
        freeAt = Math.max(freeAt, Math.round((at + flight + step.spreadSeconds + 0.1) * 10) / 10);
      }
    }
  }
  const accents = mapAccentsFor(content.style.paletteId, content.style.colors);
  const labelTag = mapPaletteById(content.style.paletteId)?.labelTag;
  const cycle = accents.cycle.length > 0 ? accents.cycle : [accents.highlight];
  // By default a build starts from a clean map: whatever was on it before is cleared.
  const base =
    story.replaceAll !== false
      ? { ...withoutStoryItems(content), highlights: [], markers: [], routes: [], callouts: [], badges: [], connectors: [], shapes: [] }
      : withoutStoryItems(content);
  const keyframes: MapCameraKeyframe[] = [];
  const highlights: MapHighlight[] = [];
  const markers: MapMarker[] = [];
  const routes: MapRoute[] = [];
  const callouts: MapCallout[] = [];
  const badges: MapBadge[] = [];
  const connectors: MapConnector[] = [];
  const shapes: MapOverlayShape[] = [];
  // Invasions so far, so a later leg into the same country keeps the earlier ones on.
  const invasions: { countryIds: string[]; highlight: MapHighlight; chain: MapHighlight[] }[] = [];
  // Places already named on screen, and until when, so the same name is not written twice.
  const namedPlaces: { lon: number; lat: number; until: number }[] = [];
  // The era overlay switched on by the beats so far, for "historic" areas.
  let activeEra: MapEra | null = null;
  // When each era is on: [from, to) in frames, merged into one window per era.
  const eraWindows = new Map<string, { from: number; to: number | null }>();
  const eraList = content.eras ?? [];
  const anyEraBeat = steps.some((step) => step.era);
  // Each beat with badges moves differently from the one before (pop, draw, drop, flip…).
  let badgeTurn = 0;
  // The entrance the last beat with badges used, so the next one never repeats it (even when a beat names its own).
  let lastEntrance: MapBadgeEntrance | null = null;
  const stagger = Math.max(1, Math.round(0.15 * fps));
  const badgeIn = Math.max(6, Math.round(0.5 * fps));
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

  // The era whose borders show at each beat, so its countries are lit in that year's shape.
  const eraAtStep: (MapEra | null)[] = [];
  {
    let current: MapEra | null = null;
    for (const step of steps) {
      if (step.era) current = step.era === 'off' ? null : (findEra(eraList, step.era) ?? current);
      eraAtStep.push(current);
    }
  }
  /** Each country's outline in the beat's era (Poland in 1938 reached further east than today). */
  // A country the era names some other way is taken only when it is the same country by size: an era that
  // merges it with a neighbour (historical-basemaps' 1938 "Mesopotamia (GB)" holds Iraq and Transjordan as one)
  // would light land that was never part of it.
  const sameSizeEraFeature = <T extends { polygons: [number, number][][][] }>(feature: T | null, id: string): T | null => {
    if (!feature) return null;
    const sphereArea = (polygons: [number, number][][][]) => {
      const area = geoArea({ type: 'MultiPolygon', coordinates: polygons } as never);
      return Math.min(area, 4 * Math.PI - area);
    };
    const modern = sphereArea(mainPolygonsLonLat(id) as [number, number][][][]);
    const ratio = sphereArea(feature.polygons) / Math.max(1e-9, modern);
    return ratio > 0.85 && ratio < 1.15 ? feature : null;
  };
  const eraShapesFor = (ids: string[], index: number): Record<string, [number, number][][][]> | undefined => {
    const era = eraAtStep[index];
    if (!era) return undefined;
    const out: Record<string, [number, number][][][]> = {};
    for (const id of ids) {
      const name = countryById(id)?.name;
      // By name first; failing that, the era's country standing in the same place at about the same size
      // (historical-basemaps calls 1938 Iraq "Mesopotamia (GB)"), so the fill always meets that year's border lines.
      const named = name ? findEraFeature(era, name) : null;
      const feature = named ?? sameSizeEraFeature(findEraFeatureCovering(era, mainPolygonsLonLat(id) as [number, number][][][]), id);
      if (feature) out[id] = feature.polygons;
    }
    return Object.keys(out).length > 0 ? out : undefined;
  };

  /** Outlines a beat shows beyond today's countries: its historic countries and its countries in the era's shape. */
  const framingExtra = (step: MapStoryStep, index: number): LonLat[][][] => {
    const out: LonLat[][][] = [];
    for (const request of step.shapes ?? []) {
      if (!request.historic) continue;
      const era = eraAtStep[index] ?? eraList.find((candidate) => findEraFeature(candidate, request.historic!)) ?? null;
      const feature = era ? findEraFeature(era, request.historic) : null;
      if (feature) out.push(...(feature.polygons as LonLat[][][]));
    }
    if (step.kind === 'countries') for (const polygons of Object.values(eraShapesFor(step.countryIds, index) ?? {})) out.push(...(polygons as LonLat[][][]));
    // A route inside a country the story has just lit (Caen to Paris after "France") frames that country
    // whole, rather than zooming so close the country fills the screen.
    // A typed zoom on the route is the writer's own framing ("| zoom 110" for a close crossing): it wins.
    if (step.kind === 'route' && step.zoom == null) {
      // The countries lit most recently: a country beat's, or the ones an invasion took.
      const lit = [...steps.slice(0, index)].reverse().find((earlier) => (earlier.kind === 'countries' && earlier.highlight) || (earlier.kind === 'route' && earlier.invade));
      const litIds = lit ? (lit.kind === 'countries' ? lit.countryIds : invadedCountries(lit)) : [];
      if (litIds.length > 0) {
        const stops = [step.from, ...(step.via ?? []), step.place].filter((stop): stop is MapPlace => Boolean(stop));
        const inside = new Set(stops.map((stop) => countryAt(stop.lon, stop.lat)?.id).filter((id): id is string => Boolean(id) && litIds.includes(id as string)));
        const era = eraShapesFor([...inside], index) ?? {};
        for (const id of inside) {
          const polygons = era[id] ?? (countryById(id)?.polygons as LonLat[][][] | undefined) ?? [];
          // Today's outline: only the main landmass, as the country beat framed it.
          out.push(...(era[id] ? polygons : mainPolygonsLonLat(id)));
        }
      }
    }
    return out;
  };

  // Where the camera frames each step, worked out up front so "auto" can tell
  // whether a later view still shows an earlier item.
  const views: (StoryView | null)[] = [];
  {
    let before: StoryView | null = previousView;
    for (const step of steps) {
      const view = step.camera ? storyStepView(step, content.style, canvas, story, before, framingExtra(step, views.length)) : null;
      views.push(view);
      if (view) before = view;
    }
  }
  const itemPoints = (step: MapStoryStep): MapPlace[] => {
    if (step.kind === 'route') return [step.from ?? null, ...(step.via ?? []), step.place].filter((place): place is MapPlace => Boolean(place));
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
  const outlines = new Map<number, LonLat[]>();
  const outlineShown = (index: number, view: StoryView): boolean => {
    let points = outlines.get(index);
    if (!points) {
      points = steps[index].countryIds.flatMap((id) => mainPolygonsLonLat(id).flatMap((polygon) => polygon[0] ?? []));
      outlines.set(index, points);
    }
    if (points.length === 0) return itemPoints(steps[index]).every((point) => shows(view, point));
    return points.some(([lon, lat]) => shows(view, { label: '', lon, lat }));
  };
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
      // Close-up detail (a cluster of cities) would only crowd a much wider view; a country's fill
      // shrinks with the map, so it stays on while the wider view still shows it.
      // Units on an army line are the story's subject, not clutter: they stay while their spot is on screen.
      const armyUnits = steps[index].kind === 'route' && Boolean(steps[index].icon) && ['advance', 'retreat'].includes(steps[index].routeStyle ?? '');
      // So is a plain named place (Kinmen): one name is not a crowd. Picture cards and icons still are.
      const plainPlace = steps[index].kind === 'place' && !steps[index].icon && (steps[index].badges ?? []).length === 0 && !steps[index].plate;
      const crowded = steps[index].kind !== 'countries' && !armyUnits && !plainPlace && seenZoom[index] / Math.max(0.2, view.zoom) > 3;
      // A lit country stays while any of it is on screen: zooming in on its coast (Kinmen, off China) keeps China lit.
      const seen = steps[index].kind === 'countries' ? outlineShown(index, view) : points.length > 0 && points.every((point) => shows(view, point));
      if (crowded || !seen) {
        return Math.round(steps[j].at * fps) + Math.round(travelFull * 0.2);
      }
    }
    return null;
  };

  // The view in effect after each step: its own camera move, or whatever the camera last framed.
  const inEffect: (StoryView | null)[] = [];
  {
    let current: StoryView | null = previousView;
    views.forEach((view) => {
      if (view) current = view;
      inEffect.push(current);
    });
  }
  const bringsOwn = (step: MapStoryStep) => (step.badges ?? []).length > 0 || Boolean(step.site) || (step.shapes ?? []).length > 0;
  /** The countries a beat is about: its own, or the one its city stands in. Null for the world or a route. */
  const subjectOf = (step: MapStoryStep): string[] | null => {
    if (step.kind === 'countries' && step.countryIds.length > 0) return step.countryIds;
    if (step.kind === 'place' && step.place) {
      const country = countryAt(step.place.lon, step.place.lat);
      return country ? [country.id] : null;
    }
    return null;
  };
  const subjects = steps.map(subjectOf);
  const sameSubject = (a: number, b: number): boolean | null => {
    const first = subjects[a];
    const second = subjects[b];
    if (!first || !second) return null;
    return first.some((id) => second.includes(id));
  };
  /**
   * When a beat's badges, links, site and plate leave. They stay while the
   * story is on the same subject (the same country), and are replaced when a
   * later beat on that subject brings its own. When the story moves to
   * another subject they stay in frame, so North Korea's last elements are
   * still there over a move to China, ready for a return; they clear once two
   * more beats with their own badges have come and gone elsewhere (the story
   * has moved on), when the camera moves somewhere they are not, or pulls
   * back so far they would be specks. "clear" on a beat clears them there;
   * "keep previous" lets them stay alongside.
   */
  // A named marker (a site) is a place on the map, not a card: it stays while the story is on its subject,
  // and only a move away, a "clear" or a much wider view takes it off. Cards still give way to the next card.
  const subjectExit = (index: number, points: MapPlace[], fallback: number | null, placeName = false): number | null => {
    if (story.previous === 'keep') return fallback;
    const nextStep = steps[index + 1];
    if (story.previous === 'fade') return nextStep ? Math.round(nextStep.at * fps) : fallback;
    const seenView = inEffect[index];
    let elsewhere = 0;
    for (let j = index + 1; j < steps.length; j += 1) {
      const later = steps[j];
      const startJ = Math.round(later.at * fps);
      if (later.clearPrevious) return startJ;
      const view = views[j];
      if (view) {
        const leaves = points.length > 0 && !points.every((point) => shows(view, point));
        // A place name seen close up would pile onto its neighbours in a much wider view.
        const specks = seenZoom[index] / Math.max(0.2, view.zoom) > (placeName ? 3 : 5);
        if (leaves || specks) return startJ + Math.round(travelFull * 0.2);
      }
      if (!bringsOwn(later) || later.keepPrevious) continue;
      if (placeName) {
        const there = storyStepAnchor(later) ?? later.badges?.find((badge) => badge.place)?.place ?? later.site?.place ?? null;
        if (!view || !there || !seenView || shows(seenView, there)) continue;
        elsewhere += 1;
        if (elsewhere >= 2) return startJ;
        continue;
      }
      // Without countries to compare (a city at sea, a route), the same shot counts as the same subject.
      const there = storyStepAnchor(later) ?? later.badges?.find((badge) => badge.place)?.place ?? later.site?.place ?? null;
      const same = sameSubject(index, j) ?? (!view || !there || !seenView || shows(seenView, there));
      if (same) return startJ;
      elsewhere += 1;
      if (elsewhere >= 2) return startJ;
    }
    return fallback;
  };

  steps.forEach((step, index) => {
    const start = Math.max(0, Math.round(step.at * fps));
    const next = steps[index + 1];
    const nextStart = next ? Math.round(next.at * fps) : Infinity;
    if (next && nextStart <= start) warnings.push(`Steps at ${step.at}s and ${next.at}s are at the same moment.`);
    const gap = Math.max(1, nextStart - start);
    // An invasion takes the beat's whole length to push across, at a steady pace, so the colour keeps
    // moving while the narrator talks: it finishes just before the next beat (or, on the last beat,
    // over a few seconds), never in a quick flash.
    const spreadSpan = (from: number) => {
      if (step.spreadSeconds) return Math.max(1, Math.round(step.spreadSeconds * fps));
      const until = Number.isFinite(gap) ? start + gap - Math.round(fps * 0.25) : from + Math.round(fps * 5);
      return Math.max(reveal * 2, Math.min(Math.round(fps * 16), until - from));
    };
    // The camera only has to arrive before the next step that moves it again;
    // steps that keep the camera (markers, routes) do not cut its flight short.
    const nextMove = steps.slice(index + 1).find((entry) => entry.camera);
    const moveGap = nextMove ? Math.max(1, Math.round(nextMove.at * fps) - start) : Infinity;
    // "pan over 6s" sets the camera's time to this view outright; otherwise it is quick, and done before
    // the next move.
    const travel = step.travelSeconds ? Math.max(6, Math.round(step.travelSeconds * fps)) : Math.max(6, Math.min(travelFull, Math.round(moveGap * 0.7)));
    let arrive = start;

    if (step.camera) {
      const view = views[index] ?? storyStepView(step, content.style, canvas, story, previousView, framingExtra(step, index));
      if (previousView && start > lastKeyFrame + 1) pushKey(start, previousView, `${index}-hold`);
      if (!previousView && start > 0) pushKey(0, view, `${index}-first`);
      arrive = pushKey(previousView ? start + travel : start, view, `${index}`);
      previousView = view;
    }

    const landing = step.camera ? Math.max(start, arrive - Math.round(travel * 0.35)) : start;
    // Every beat names what it shows (the story can turn that off; a beat can say "no labels").
    const labelsOn = !step.hideLabels && (step.showLabels || story.labelBeats !== false);
    const colorIndex = step.colorIndex ?? (story.colorMode === 'cycle' ? colorTurn : 0);
    // "danger" (or "tension"): the beat's country, town and rings go the pinkish red instead of green.
    const color = step.danger ? EDIT_DANGER : cycle[colorIndex % cycle.length];
    const primary = color === accents.highlight;
    const exitRaw =
      story.previous === 'fade' && next
        ? nextStart + Math.round(travel * 0.2)
        : story.previous === 'auto'
          ? autoExit(index)
          : null;
    // "clear" on a later beat clears everything before it there: fills and routes as well as badges.
    const clearing = steps.slice(index + 1).find((later) => later.clearPrevious);
    const clearAt = clearing ? Math.round(clearing.at * fps) : null;
    const exitBy = exitRaw === null ? clearAt : clearAt === null ? exitRaw : Math.min(exitRaw, clearAt);
    const exitFrame = exitBy === null ? null : Math.max(landing + reveal + 1, exitBy);

    // The same countries already lit (a run of beats on one subject): keep that fill on rather than
    // laying a second one over it, which would darken the country a little more with every beat.
    const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id));
    // "unlight": these countries go dark in the fill an earlier beat lit them in; nothing new is lit.
    if (step.kind === 'countries' && step.unlight) {
      for (const id of step.countryIds) {
        const lit = [...highlights].reverse().find((item) => item.countryIds.includes(id) && (item.exitFrame === null || item.exitFrame > start) && item.countryExits?.[id] === undefined);
        if (lit) lit.countryExits = { ...(lit.countryExits ?? {}), [id]: start };
        else warnings.push(`Beat at ${step.at}s: "unlight" found no lit ${countryById(id)?.name ?? id} to turn off.`);
      }
    }
    const alreadyLit =
      step.kind === 'countries' && step.highlight && !step.label && !step.unlight
        ? highlights.find((item) => sameIds(item.countryIds, step.countryIds) && (item.exitFrame === null || item.exitFrame >= start))
        : undefined;
    if (alreadyLit) {
      alreadyLit.exitFrame = exitFrame === null || alreadyLit.exitFrame === null ? null : Math.max(alreadyLit.exitFrame, exitFrame);
    } else if (step.kind === 'countries' && step.highlight && !step.unlight && step.countryIds.length > 0 && !(step.shapes ?? []).some((shape) => shape.historic)) {
      // (A beat with a "historic" country shows that instead of today's outline.)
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
          eraShapes: eraShapesFor(step.countryIds, index),
          eraId: eraAtStep[index]?.id,
          // An invasion comes from somewhere: where the beat says, else where the story just was.
          spreadOrigin: step.reveal === 'spread' ? invasionStart(step.countryIds, step.spreadFrom ?? previousAnchor) : null,
          // A map that opens close ("map | start close") picks up where the sequence before it left off, so
          // what its opening beat lights is already lit on the first frame.
          timing:
            step.reveal === 'spread'
              ? { startFrame: landing, durationInFrames: spreadSpan(landing), easing: 'steady' }
              : story.startWide === false && step.at <= OPENING_SECONDS
                ? { startFrame: 0, durationInFrames: 0, easing: 'linear' }
                : { startFrame: landing, durationInFrames: reveal, easing: 'ease-in-out-cubic' },
          staggerFrames: single ? 0 : Math.min(4, Math.floor(reveal / Math.max(1, step.countryIds.length))),
          exitFrame,
          exitDuration: fadeOut,
          dimOthers: story.dimOthers,
          // Only the text the beat asks for: its label, or the country names with "names".
          labelMode: step.label ? 'custom' : labelsOn && step.countryIds.length <= 6 ? 'country-names' : 'none',
          // A plain fill: no edge line drawn round the country.
          outline: false,
          labelText: step.label,
          label: defaultLabelStyle({
            position: 'center',
            uppercase: true,
            size: step.countryIds.length > 3 ? 24 : 30,
            weight: 700,
            backgroundColor: labelTag?.backgroundColor ?? null,
            color: labelTag?.color ?? null,
            halo: !labelTag,
          }),
        }),
      );
      colorTurn += 1;
    }

    // A beat with badges, a site, a plate or a pulse shows those instead of the plain marker on its place.
    const placeTaken = (step.badges ?? []).length > 0 || Boolean(step.site && !step.site.at) || Boolean(step.plate) || Boolean(step.pulse && !step.pulseAt);
    // A strike on a place leaves its own scorch mark, so it draws no extra marker there.
    const placeStrikeBeat = step.routeStyle === 'strike' && step.kind !== 'route';
    if (step.kind === 'place' && step.place && step.highlight && !placeTaken && !placeStrikeBeat) {
      // A beam on a town already marked: this marker (with the beam and the name on its plate) takes over,
      // and the earlier one steps aside, so the town is named once and above the glow.
      if (step.beam) {
        for (const earlier of markers) {
          const same = Math.abs(earlier.place.lat - step.place.lat) < 0.05 && Math.abs(earlier.place.lon - step.place.lon) < 0.05;
          if (!same || (earlier.exitFrame !== null && earlier.exitFrame <= start)) continue;
          earlier.exitFrame = start;
          earlier.exitDuration = Math.round(fps * 0.4);
        }
        for (const entry of namedPlaces) {
          if (Math.abs(entry.lat - step.place.lat) < 0.05 && Math.abs(entry.lon - step.place.lon) < 0.05) entry.until = Math.min(entry.until, start);
        }
      }
      markers.push(
        newMarker(
          { ...step.place, label: step.label || step.place.label },
          {
            id: `${STORY_PREFIX}mk-${index}`,
            color: step.danger || step.colorIndex !== null ? color : accents.marker,
            // Rings going out from the town: ink, or the danger red on a tense beat.
            pulseColor: step.danger ? EDIT_DANGER : EDIT_WAVE,
            // A town reads like a wall map: a small dot and its name in italics beside it, printed on the land.
            size: 13,
            pulse: true,
            // Set like the province names on the map (see MapScene): small italics with no halo.
            label: defaultLabelStyle({ size: 17, weight: 400, uppercase: false, italic: true, halo: false, position: 'right', offsetX: 2 }),
            showLabel: (labelsOn || Boolean(step.label)) && !namedPlaces.some((entry) => Math.abs(entry.lat - step.place!.lat) < 0.05 && Math.abs(entry.lon - step.place!.lon) < 0.05 && entry.until > start),
            icon: step.icon ?? null,
            ...(step.markedAgo != null ? { shownAgo: Math.round(step.markedAgo * fps) } : {}),
            ...(step.beam ? { beam: true } : {}),
            ...(step.labelSide ? { labelSide: step.labelSide } : {}),
            // Opening close ("map | start close"), the opening beat's town is already marked on the first frame.
            timing:
              story.startWide === false && step.at <= OPENING_SECONDS
                ? { startFrame: 0, durationInFrames: 0, easing: 'ease-out-cubic' }
                : { startFrame: landing, durationInFrames: Math.max(6, Math.round(reveal * 0.7)), easing: 'ease-out-cubic' },
            exitFrame,
            exitDuration: fadeOut,
          },
        ),
      );
    }
    // A place named once stays named: a later beat on the same place (a strike, a closer look) does not
    // write its name a second time while the first name is still on screen.
    {
      const marker = markers[markers.length - 1];
      if (marker && marker.id === `${STORY_PREFIX}mk-${index}` && marker.showLabel && step.place) {
        namedPlaces.push({ lon: step.place.lon, lat: step.place.lat, until: exitFrame === null ? Infinity : exitFrame + fadeOut });
      }
    }

    if (step.callout) {
      const anchor = storyStepAnchor(step) ?? step.callout.place;
      callouts.push({
        ...step.callout,
        id: `${STORY_PREFIX}cl-${index}`,
        place: anchor,
        color,
        timing: { startFrame: landing, durationInFrames: reveal, easing: 'ease-out-cubic' },
        exitFrame,
        exitDuration: fadeOut,
        enabled: true,
      });
    }

    let stepEnd = 0;
    const anchor = storyStepAnchor(step);
    const requests = step.badges ?? [];
    // Badges, links, a site and a plate stay while the story is on this subject (see subjectExit); a
    // pulse marks a moment, so it ends as the next beat starts. A badge the next beat asks for again
    // at the same spot simply stays.
    const overlayPoints = [
      ...requests.map((request) => request.place ?? anchor),
      step.site ? (step.site.place ?? anchor) : null,
      step.plate ? anchor : null,
    ].filter((place): place is MapPlace => Boolean(place));
    const subjectEnd = subjectExit(index, overlayPoints, null);
    const overlayExit = subjectEnd === null ? null : Math.max(landing + reveal + 1, subjectEnd);
    const siteEnd = step.site ? subjectExit(index, overlayPoints, null, true) : null;
    const siteExitAuto = siteEnd === null ? null : Math.max(landing + reveal + 1, siteEnd);
    // "fade after 5s" takes the beat's words and badges off early, however long the shot stays.
    const siteFade = step.fadeAfter ? landing + Math.round(step.fadeAfter * fps) : null;
    const siteExit = siteFade === null ? siteExitAuto : siteExitAuto === null ? siteFade : Math.min(siteExitAuto, siteFade);
    const pulseExit = next ? Math.max(landing + reveal + 1, nextStart) : exitFrame;

    // An era switch: the borders of another year come in as the camera lands, today's fade.
    if (step.era) {
      const on = landing;
      if (activeEra) {
        const window = eraWindows.get(activeEra.id);
        if (window && window.to === null) window.to = on;
      }
      if (step.era === 'off') activeEra = null;
      else {
        const era = findEra(eraList, step.era);
        if (!era) warnings.push(`No borders found for "era ${step.era}": put the world_<year>.geojson files in the project's geojson folder (or import one under Historical borders).`);
        else {
          activeEra = era;
          const window = eraWindows.get(era.id);
          if (window) {
            if (window.to !== null) warnings.push(`The era "${era.name}" comes back after another; it stays on in between.`);
            window.to = null;
          } else eraWindows.set(era.id, { from: on, to: null });
        }
      }
    }

    // Areas, lines, range rings and measures stay with the subject like badges do.
    (step.shapes ?? []).forEach((request, shapeIndex) => {
      let points = request.points;
      let polygons: [number, number][][][] | undefined;
      let eraId: string | undefined;
      if (request.historic) {
        const era = activeEra ?? eraList.find((candidate) => findEraFeature(candidate, request.historic!)) ?? null;
        const feature = era ? findEraFeature(era, request.historic) : null;
        if (!feature) {
          warnings.push(
            era
              ? `"${request.historic}" is not in the era "${era.name}".`
              : `"${request.historic}" needs an era overlay; import one under Map → Historical borders and add "era <name>" to a beat.`,
          );
          return;
        }
        polygons = feature.polygons;
        eraId = era?.id;
        const ring = feature.polygons[0][0];
        points = [{ label: feature.name, lon: ring.reduce((sum, p) => sum + p[0], 0) / ring.length, lat: ring.reduce((sum, p) => sum + p[1], 0) / ring.length }];
      }
      if (points.length === 0) return;
      const shapeExitRaw = subjectExit(index, points.slice(0, 1).concat(points.length > 1 ? [points[points.length - 1]] : []), null);
      const startFrame = landing + shapeIndex * stagger;
      // A line given "over 6s" grows at an even pace for that long, so it keeps step with the words.
      const timed = request.drawSeconds && request.kind !== 'area' ? Math.round(request.drawSeconds * fps) : null;
      const duration = timed ?? (request.kind === 'area' ? reveal : Math.max(reveal, Math.round(reveal * 1.4)));
      shapes.push(
        newShape(request.kind, points, {
          id: `${STORY_PREFIX}sh-${index}-${shapeIndex}`,
          label: request.label,
          polygons,
          eraId,
          // A historical country is lit as solidly as any other country; a drawn zone sits a little lighter.
          ...(request.historic ? { fillOpacity: 0.9 } : request.kind === 'area' ? { fillOpacity: 0.6 } : {}),
          radiusKm: request.radiusKm,
          // On a danger beat a drawn ring or zone is the pinkish danger red (a cordon closing round a place).
          color: step.danger && (request.kind === 'area' || request.kind === 'ring') && !request.historic ? EDIT_DANGER : step.colorIndex !== null ? color : request.kind === 'area' || request.kind === 'ring' ? (request.historic ? accents.highlight : accents.route) : '#1A1A1A',
          hatched: request.hatched,
          ...(request.ribbon ? { ribbon: true, color: accents.highlight } : {}),
          ...(request.water ? { color: WATER_BLUE, width: 10 } : {}),
          ...(request.dash ? { dash: request.dash } : {}),
          showLength: request.kind === 'measure' ? request.showLength !== false : false,
          ...(request.flow ? { flow: true } : {}),
          ...(request.ends === false || (request.ends == null && request.dash === 'dotted') ? { showEnds: false } : request.ends ? { showEnds: true } : {}),
          timing: { startFrame, durationInFrames: duration, easing: timed ? 'linear' : 'ease-in-out-cubic' },
          exitFrame: shapeExitRaw === null ? null : Math.max(startFrame + duration + 1, shapeExitRaw),
          exitDuration: fadeOut,
        }),
      );
      lastFrame = Math.max(lastFrame, startFrame + duration);
    });
    const samePlace = (a: MapPlace | null, b: MapPlace | null) => Boolean(a && b && Math.abs(a.lon - b.lon) < 1e-6 && Math.abs(a.lat - b.lat) < 1e-6);
    const carried = (request: MapBadgeRequest, place: MapPlace) =>
      badges.find(
        (badge) =>
          badge.kind === request.kind &&
          badge.slug === request.slug &&
          badge.label === request.label &&
          // Found where it stands: its place, or where an earlier move took it.
          (samePlace(badge.place, place) || (badge.moveTo != null && samePlace(badge.moveTo, place))) &&
          (badge.exitFrame === null || badge.exitFrame >= start - 1),
      );
    if (requests.length > 0) {
      const turn = badgeTurn;
      badgeTurn += 1;
      let rotated = BADGE_ENTRANCES[turn % BADGE_ENTRANCES.length];
      if (rotated === lastEntrance) rotated = BADGE_ENTRANCES[(turn + 1) % BADGE_ENTRANCES.length];
      lastEntrance = requests.find((request) => request.entrance)?.entrance ?? rotated;
      const onAnchor = requests.filter((request) => !request.place);
      requests.forEach((request, b) => {
        const place = request.place ?? anchor;
        if (!place) {
          warnings.push(`Step ${index + 1}: the ${request.kind} badge "${request.slug}" has no place; add "at <place>".`);
          return;
        }
        const side: MapBadgeSide = request.side ?? (request.kind === 'portrait' || request.kind === 'org' ? 'a' : 'neutral');
        const sideTone = side === 'neutral' ? null : request.side === null && step.colorIndex !== null ? color : sideColor(side, accents);
        // The usual size for the kind, times the story's badge size, a crowd shrink and the beat's own word.
        const crowd = story.badgeCrowdShrink === false ? 1 : crowdScale(requests.length);
        const size = Math.round((request.square && request.kind !== 'flag' ? PHOTO_SQUARE_SIZE : BADGE_SIZES[request.kind]) * (story.badgeScale ?? 1) * crowd * (request.scale ?? 1));
        // Badges sharing the beat's place stand side by side; a site or plate there pushes them aside.
        const row = onAnchor.indexOf(request);
        const shared = row >= 0 ? onAnchor.length : 1;
        const nudge = row >= 0 && (step.site || step.plate || step.pulse) && !step.site?.at ? size * 0.42 : 0;
        const offsetX = row >= 0 ? (row - (shared - 1) / 2) * size * 1.18 + (shared === 1 ? nudge : 0) : 0;
        const offsetY = row >= 0 && nudge > 0 ? -size * 0.18 : 0;
        const kept = carried(request, place);
        // A badge that moves this beat ("at A -> B") travels on the narration, over "for Ns" or 2.8 s.
        const moveFrames = Math.round((step.spreadSeconds ?? 2.8) * fps);
        // A badge that already moved and moves on again ("at <where it went> -> next") hands over to a copy
        // standing exactly where it stopped, which makes the new move: the same badge carrying on, with no
        // second one showing (the old one goes on that very frame, its earlier trail with it).
        // Found by where it stands, it is the same badge whatever size this beat would give a new one.
        const handover = Boolean(kept && request.moveTo && kept.moveTo && samePlace(kept.moveTo, place) && !samePlace(kept.place, place));
        if (kept && handover) {
          kept.exit = 'fade';
          kept.exitFrame = start;
          kept.exitDuration = 1;
        } else if (kept && (kept.size === size || request.moveTo || request.bar)) {
          kept.exitFrame = overlayExit;
          // "bar" on a badge already standing: its bar rises now.
          if (request.bar) {
            kept.barFrame = start + b * stagger;
            if (request.barLabel) kept.barLabel = request.barLabel;
          }
          if (request.moveTo) {
            kept.moveTo = request.moveTo;
            kept.moveStart = start;
            kept.moveFrames = moveFrames;
          }
          return;
        }
        // "replace": whatever badge stands on this spot goes as this one comes in, a beat later.
        let replaced = false;
        if (request.replace && !handover) {
          for (const other of badges) {
            const there = samePlace(other.moveTo ?? other.place, place) || (Math.abs((other.moveTo ?? other.place).lon - place.lon) < 0.05 && Math.abs((other.moveTo ?? other.place).lat - place.lat) < 0.05);
            if (!there || other.timing.startFrame >= start || (other.exitFrame !== null && other.exitFrame <= start)) continue;
            other.exit = 'flip';
            other.exitFrame = start;
            other.exitDuration = fadeOut;
            replaced = true;
          }
        }
        const startFrame = handover ? start : replaced ? start + fadeOut : landing + b * stagger;
        let builtIn: string | null = null;
        if (request.kind === 'flag') builtIn = flagIso(request.slug);
        if (request.kind === 'icon') builtIn = findBuiltInIcon(request.slug.replace(/-/g, ' '))?.id ?? findBuiltInIcon(request.slug)?.id ?? null;
        // The flag that stands in until the picture arrives: as typed, else the country the badge stands
        // in, else (for the beat's own side) the beat's one country, for a badge out at sea next to it.
        let country: string | null = request.country ?? null;
        if (!country && (request.kind === 'portrait' || request.kind === 'org')) {
          // Only the beat's own side borrows the beat's country; the other side (b, c) at sea gets no flag guessed for it.
          const ownSide = side === 'a';
          const under = countryAt(place.lon, place.lat) ?? (ownSide && step.kind === 'countries' && step.countryIds.length === 1 ? countryById(step.countryIds[0]) ?? null : null);
          country = under ? (under.iso2 && under.iso2 !== '-99' ? under.iso2 : normalizeSlug(under.name)) : null;
        }
        const bare = request.kind === 'icon' && iconIsBare(builtIn, request.bare);
        const other = request.kind === 'icon' && (request.side === 'b' || request.side === 'c');
        badges.push(
          newBadge(request.kind, request.slug, place, {
            id: `${STORY_PREFIX}bg-${index}-${b}`,
            // A badge carrying on from where it moved to keeps its own size.
            size: handover && kept ? kept.size : size,
            baseZoom: seenZoom[index] ?? null,
            country,
            label: request.label,
            builtIn,
            offsetX,
            offsetY,
            side,
            // A portrait's rim is a deeper shade of its side, so it keeps an edge over a country in the same colour.
            rimColor: request.kind === 'org' || request.kind === 'flag' ? '#FFFFFF' : request.kind === 'icon' ? (other ? TOKEN_OTHER_RIM : TOKEN_RIM) : sideTone ? shade(sideTone, -0.3) : '#D9B44A',
            // A bare weapon or vehicle takes its side's colour (olive when it has none); every other icon is a
            // small token: charcoal for the story's own side, off-white for the other side.
            fillColor: request.kind === 'icon' ? (bare ? (sideTone ?? UNIT_COLOR) : other ? TOKEN_OTHER_FILL : TOKEN_FILL) : (sideTone ?? '#D9B44A'),
            bare,
            ...(request.waves ? { waves: true, waveColor: step.danger ? EDIT_DANGER : EDIT_WAVE } : {}),
            // Flags and archive photos stand as squares; people, organisations and tokens stay hexagons.
            ...(request.kind === 'flag' || request.square ? { sides: 4 } : {}),
            // A flag stands clean: a thin white edge, no glow.
            ...(request.kind === 'flag' ? { halo: false, rimWidth: 2 } : {}),
            ...(request.bar ? { barFrame: startFrame + badgeIn, ...(request.barLabel ? { barLabel: request.barLabel } : {}) } : {}),
            iconColor: other ? TOKEN_OTHER_SYMBOL : TOKEN_SYMBOL,
            entrance: request.entrance ?? (replaced ? 'flip' : rotated),
            plateEntrance: PLATE_ENTRANCES[turn % PLATE_ENTRANCES.length],
            exit: siteFade !== null ? 'fade' : BADGE_EXITS[turn % BADGE_EXITS.length],
            // A map that opens close ("map | start close") has its opening badges already standing on the first frame.
            timing:
              story.startWide === false && step.at <= OPENING_SECONDS
                ? { startFrame: 0, durationInFrames: 0, easing: 'ease-out-cubic' }
                : handover
                  ? { startFrame, durationInFrames: 0, easing: 'ease-out-cubic' }
                  : { startFrame, durationInFrames: badgeIn, easing: 'ease-out-cubic' },
            // "fade after 3s" takes the beat's badges off early too.
            exitFrame: siteFade === null ? overlayExit : overlayExit === null ? siteFade : Math.min(overlayExit, siteFade),
            exitDuration: fadeOut,
            // Opening close, a move on the opening beat has already happened: the badge stands where it went,
            // its trail behind it, as the sequence before left it.
            ...(request.moveTo
              ? story.startWide === false && step.at <= OPENING_SECONDS
                ? { moveTo: request.moveTo, moveStart: 0, moveFrames: 0 }
                : { moveTo: request.moveTo, moveStart: handover ? start : startFrame + badgeIn, moveFrames }
              : {}),
          }),
        );
        stepEnd = Math.max(stepEnd, startFrame + badgeIn + (request.moveTo ? moveFrames : 0));
        // "capture": whatever other badge stands where this one is going fades away as it arrives.
        if (request.capture && request.moveTo) {
          const mover = badges[badges.length - 1];
          const arrival = (mover.moveStart ?? startFrame) + (mover.moveFrames ?? 0);
          const dest = request.moveTo;
          for (const other of badges) {
            if (other === mover) continue;
            const spot = other.moveTo ?? other.place;
            if (Math.abs(spot.lat - dest.lat) > 0.08 || Math.abs(spot.lon - dest.lon) > 0.08) continue;
            if (other.timing.startFrame >= arrival || (other.exitFrame !== null && other.exitFrame <= arrival)) continue;
            other.exit = 'fade';
            other.exitFrame = Math.max(other.timing.startFrame + 1, arrival - Math.round(fps * 0.2));
            other.exitDuration = Math.round(fps * 0.7);
          }
        }
      });
    }

    (step.links ?? []).forEach((link, l) => {
      const find = (slug: string) => [...badges].reverse().find((badge) => normalizeSlug(badge.slug) === normalizeSlug(slug));
      const from = find(link.from);
      const to = find(link.to);
      if (!from || !to) {
        warnings.push(`Step ${index + 1}: the link ${link.from} -> ${link.to} needs both badges on the map first.`);
        return;
      }
      const startFrame = Math.max(from.timing.startFrame + from.timing.durationInFrames, to.timing.startFrame + to.timing.durationInFrames) + 2 + l * stagger;
      const duration = Math.max(8, Math.round(0.6 * fps));
      connectors.push(
        newConnector(from.id, to.id, {
          id: `${STORY_PREFIX}cn-${index}-${l}`,
          dash: link.dash,
          color: from.side !== 'neutral' ? shade(from.fillColor, -0.3) : accents.route,
          width: 3.5,
          // Alternate the bow and the travelling dot from beat to beat.
          bend: (index + l) % 2 === 0 ? 0.18 : -0.14,
          dot: (badgeTurn + l) % 2 === 1,
          timing: { startFrame, durationInFrames: duration, easing: 'ease-in-out-cubic' },
          exitFrame: overlayExit === null ? null : Math.max(startFrame + duration + 1, overlayExit),
          exitDuration: fadeOut,
        }),
      );
      stepEnd = Math.max(stepEnd, startFrame + duration);
    });

    if (step.site) {
      const place = step.site.place ?? anchor;
      if (!place) warnings.push(`Step ${index + 1}: the site "${step.site.label}" has no place; add "at <place>".`);
      else {
        markers.push(
          newMarker(
            { ...place, label: step.site.label },
            {
              id: `${STORY_PREFIX}st-${index}`,
              // "text" is the words alone: no star under them, the words centred on the spot.
              shape: step.site.textOnly ? 'none' : 'star',
              color: '#1A1A1A',
              size: step.site.textOnly ? 1 : 18,
              pulse: false,
              showLabel: Boolean(step.site.label),
              // Map words and site names stand on a dark plate above the map, facing the camera.
              plate: true,
              ...(step.site.light ? { plateLight: step.site.light } : {}),
              label: defaultLabelStyle({ size: 22, weight: 700, color: '#1A1A1A', uppercase: true, halo: false, position: step.site.side ?? (step.site.textOnly ? 'center' : 'right'), offsetX: step.site.side === 'left' ? -2 : step.site.side || step.site.textOnly ? 0 : 2 }),
              timing: { startFrame: landing, durationInFrames: Math.max(6, Math.round(reveal * 0.6)), easing: 'ease-out-cubic' },
              exitFrame: siteExit,
              exitDuration: fadeOut,
            },
          ),
        );
        // A badge on the same spot would cover the site's point and name: it stands just above instead.
        const near = (a: MapPlace, b: MapPlace) => Math.abs(a.lat - b.lat) < 0.25 && Math.abs(((a.lon - b.lon + 540) % 360) - 180) < 0.25;
        for (const badge of badges) {
          if (!badge.id.startsWith(`${STORY_PREFIX}bg-${index}-`) || badge.offsetY !== 0 || !near(badge.place, place)) continue;
          badge.offsetY = -Math.round(badge.size * 1.05);
        }
      }
    }

    const pulsePlace = step.pulsePlace ?? anchor;
    if (step.pulse && pulsePlace) {
      markers.push(
        newMarker(
          { ...pulsePlace, label: '' },
          {
            id: `${STORY_PREFIX}pl-${index}`,
            shape: 'none',
            // On a danger beat the ring and its burst are the danger red (gunfire, an attack); otherwise white.
            color: step.danger ? EDIT_DANGER : '#FFFFFF',
            size: 84,
            pulse: true,
            pulseStyle: step.pulse === 'burst' ? 'burst' : 'dashed',
            pulseSpeed: 1.6,
            pulseScale: 2.4,
            pulseColor: step.danger ? EDIT_DANGER : '#FFFFFF',
            showLabel: false,
            timing: { startFrame: landing, durationInFrames: 1, easing: 'linear' },
            exitFrame: pulseExit,
            exitDuration: fadeOut,
          },
        ),
      );
    }

    if (step.plate && anchor) {
      markers.push(
        newMarker(
          { ...anchor, label: step.plate },
          {
            id: `${STORY_PREFIX}pt-${index}`,
            shape: 'none',
            color: PLATE_COLOR,
            size: 1,
            pulse: false,
            showLabel: true,
            label: defaultLabelStyle({
              size: 44,
              weight: 800,
              color: '#FFFFFF',
              backgroundColor: PLATE_COLOR,
              paddingX: 16,
              paddingY: 6,
              uppercase: true,
              halo: false,
              position: 'center',
              offsetY: requests.some((request) => !request.place) ? BADGE_SIZES.flag * 0.75 : 0,
            }),
            timing: { startFrame: landing + Math.round(reveal * 0.3), durationInFrames: Math.max(6, Math.round(reveal * 0.6)), easing: 'ease-out-cubic' },
            exitFrame: overlayExit,
            exitDuration: fadeOut,
          },
        ),
      );
    }

    // "Tokyo | strike" (no route): the jet comes in over the target from where the story just was,
    // or from the west-southwest when there is nowhere before.
    const strikeTarget = step.routeStyle === 'strike' && step.kind !== 'route' ? storyStepAnchor(step) : null;
    const routeTarget = step.kind === 'route' ? step.place : strikeTarget;
    if (routeTarget) {
      const approach = (target: MapPlace): MapPlace => {
        const before = previousAnchor && geoDistance([previousAnchor.lon, previousAnchor.lat], [target.lon, target.lat]) > 0.02 ? previousAnchor : null;
        return before ?? { label: '', lon: target.lon - 7, lat: target.lat - 2.5 };
      };
      // A strike on a place ("Sirte | strike"): no start to name. The jet comes in from off the edge of the
      // frame at whatever zoom the beat uses, and the bomb lands on the beat's own time.
      const placeStrike = Boolean(strikeTarget);
      // The jet starts just past the edge of the frame at the zoom the camera is really at (a beat that
      // keeps the camera has no zoom of its own), so it is seen for its whole run in.
      const viewZoom = step.zoom ?? previousView?.zoom ?? 6;
      const reach = 110 / Math.max(2, viewZoom);
      const from = step.kind === 'route'
        ? (step.from ?? previousAnchor)
        : placeStrike
          ? { label: '', lon: routeTarget.lon - reach, lat: routeTarget.lat - reach * 0.3 }
          : approach(routeTarget);
      if (from) {
        const stops = [from, ...(step.via ?? []), routeTarget];
        const named = (place: MapPlace) =>
          namedPlaces.some((entry) => Math.abs(entry.lat - place.lat) < 0.05 && Math.abs(entry.lon - place.lon) < 0.05 && entry.until > start);
        const startNamed = named(from) || Boolean(previousAnchor && Math.abs(previousAnchor.lat - from.lat) < 0.05 && Math.abs(previousAnchor.lon - from.lon) < 0.05);
        const endNamed = named(routeTarget);
        const style = step.routeStyle ?? (step.invade ? 'invade' : 'line');
        const strike = style === 'strike';
        const army = style === 'advance' || style === 'retreat' || style === 'invade';
        // A place strike's run in and drop come before the beat, so the first hit lands as the narration says
        // it. The jet comes in slowly (about three seconds from the edge of the frame), for the drama of it,
        // and with "hits" it drops its bombs one after another as it passes over each spot.
        const runIn = Math.round(fps * (placeStrike ? STRIKE_RUN_IN_SECONDS : 1.4));
        const bombRun = placeStrike ? strikeBombRun(from, routeTarget, step.hits?.length ? step.hits : [routeTarget], runIn, fps) : null;
        const routeStart = placeStrike
          ? Math.max(0, start - (bombRun ? bombRun.firstLand : runIn + Math.round(fps * 0.6)))
          : step.camera ? Math.max(start, landing - Math.round(travel * 0.3)) : start;
        const invading = style === 'invade' || Boolean(step.invade);
        const routeDuration = placeStrike
          ? runIn
          : strike
          ? // The jet's run in to the target; the drop and the hit follow it.
            Math.max(reveal * 2, Math.round(Math.min(Number.isFinite(gap) ? gap * 0.5 : fps * 2.5, fps * 2.5)))
          : invading
            ? spreadSpan(routeStart)
            : Math.max(reveal, Math.round(Math.min(gap, travelFull * 1.5) * 0.8));
        const routeEasing: EasingName = strike ? 'linear' : invading ? 'steady' : 'ease-in-out-cubic';
        stepEnd = Math.max(stepEnd, routeStart + (bombRun ? bombRun.lastLand : routeDuration) + (strike ? Math.round(fps * 1.4) : 0));
        if (step.invade) {
          // The countries taken: as named, else those the stops after the first stand in.
          const ids = invadedCountries(step, from);
          const area = step.invadeArea ?? [];
          const firstInside = area.length >= 3 ? stops.findIndex((stop) => insideRing(stop, area)) : -1;
          const areaPath = firstInside > 0 ? stops.slice(firstInside) : stops;
          if (ids.length === 0) warnings.push(`Beat at ${step.at}s: "invade" found no country along the route; name it, e.g. invade Poland.`);
          else {
            // A later beat pushing on into the same country carries the front on, so this one only holds a corridor.
            const continued = steps.slice(index + 1).some((later) => later.kind === 'route' && later.invade && (later.invade.length === 0 || later.invade.some((id) => ids.includes(id))));
            const highlight = newHighlight(ids, {
              id: `${STORY_PREFIX}iv-${index}`,
              name: `Story ${index + 1}: invasion ${stops.map((stop) => stop.label).join(' → ')}`.slice(0, 80),
              color,
              outlineColor: primary ? accents.highlightOutline : shade(color, -0.35),
              frontColor: primary ? accents.front : shade(color, -0.55),
              opacity: 0.9,
              reveal: 'spread',
              spreadShape: 'path',
              // A drawn area is taken from where the attack first reaches it (the landing), not from the start of the road in.
              spreadPath: areaPath,
              ...(step.invadeArea?.length
                ? {
                    eraShapes: Object.fromEntries(ids.map((id) => [id, [[[...step.invadeArea!, step.invadeArea![0]].map((corner) => [corner.lon, corner.lat] as LonLat)]]])),
                    areaShape: true,
                  }
                : { eraShapes: eraShapesFor(ids, index), eraId: eraAtStep[index]?.id }),
              spreadReach: continued ? 0.5 : 1,
              spreadOrigin: areaPath[0] ?? from,
              showFront: false,
              outline: false,
              timing: { startFrame: routeStart, durationInFrames: routeDuration, easing: routeEasing },
              staggerFrames: 0,
              exitFrame,
              exitDuration: fadeOut,
              // A drawn area is a small place beside the story's subject: the map around it stays as it is.
              dimOthers: step.invadeArea?.length ? 0 : story.dimOthers,
              // The country taken is named once, on the first push into it.
              labelMode: !step.invadeArea?.length && labelsOn && ids.length <= 6 && !invasions.some((earlier) => earlier.countryIds.some((id) => ids.includes(id))) ? 'country-names' : 'none',
              labelText: '',
              label: defaultLabelStyle({
                position: 'center',
                uppercase: true,
                size: ids.length > 3 ? 24 : 30,
                weight: 700,
                backgroundColor: labelTag?.backgroundColor ?? null,
                color: labelTag?.color ?? null,
                halo: !labelTag,
              }),
            });
            // Earlier legs into the same country stay on until the last one goes.
            for (const earlier of invasions) {
              if (earlier.countryIds.some((id) => ids.includes(id))) earlier.chain.push(highlight);
            }
            invasions.push({ countryIds: ids, highlight, chain: [] });
            highlights.push(highlight);
            colorTurn += 1;
          }
        }
        routes.push(
          newRoute(from, routeTarget, {
            id: `${STORY_PREFIX}rt-${index}`,
            name: `Story ${index + 1}: ${stops.map((place) => place.label).join(' → ')}`,
            via: step.via ?? [],
            style,
            // An army's arrow takes the first side's colour, like a highlighted country; a trade route keeps the route colour.
            color: step.colorIndex !== null ? color : army ? accents.highlight : strike ? STRIKE_COLOR : accents.route,
            travelerColor: accents.traveler,
            // "names" on a route names where it goes; the start is usually named already.
            // The route's start is named unless the beat before already named that place.
            labelEnds: !labelsOn ? 'none' : strike || startNamed ? (endNamed ? 'none' : 'end') : endNamed ? 'start' : 'both',
            labelStops: labelsOn && !strike,
            // Once drawn, goods keep moving along it; an army's arrow or a strike just stands.
            flow: style === 'line',
            ...(style === 'advance' || style === 'retreat' ? { traveler: false } : {}),
            travelerSize: 13,
            // An invasion is always shown with tanks, whatever the beat names.
            travelerIcon: style === 'invade' ? INVASION_ICON : (step.icon ?? null),
            // Boats and ships cross the water with no line under them.
            ...(isNavalIcon(step.icon) && style !== 'invade' ? { hideLine: true, showEndpoints: false } : {}),
            ...(step.routeLine === false ? { hideLine: true, showEndpoints: false } : {}),
            // No arrowheads on story lines: movement reads from the line growing and the light along it.
            ...(style === 'line' ? { arrowHead: false } : {}),
            ...(step.routeDash && style === 'line' ? { dash: step.routeDash, showEndpoints: false } : {}),
            ...(step.routeCurved && style === 'line' ? { curve: 'arc' as const, arcHeight: 0.22 } : {}),
            // "icon trucks" (plural) on a plain line: a convoy, in single file at unit size, that stays where it stops.
            ...(style === 'line' && step.icon && (step.iconCount ?? 1) > 1
              ? { convoy: true, traveler: false, flow: false, travelerCount: step.iconCount ?? 3, travelerSize: 22, travelerColor: UNIT_COLOR, holdTraveler: true }
              : {}),
            // Lines from the story always stay on the visible map.
            stayOnMap: true,
            timing: { startFrame: routeStart, durationInFrames: routeDuration, easing: routeEasing },
            ...(army ? { travelerCount: step.iconCount ?? (style === 'invade' ? 3 : 1), travelerLag: step.invadeArea?.length ? 0.16 : 0.07, holdTraveler: true, travelerSize: 22, travelerColor: UNIT_COLOR, arrowHead: false } : {}),
            ...(style === 'invade' ? { curve: 'straight' as const, arrowHead: false, showEndpoints: false } : {}),
            ...(strike
              ? {
                  // A jet flies in on a straight line over the target and drops the missile.
                  curve: 'straight' as const,
                  arcHeight: 0,
                  width: 3,
                  arrowHead: false,
                  showEndpoints: false,
                  // A strike on a place drops a bomb; a strike along a route fires a missile.
                  travelerIcon: step.icon ?? (placeStrike ? 'icon:aerial-bomb' : 'icon:missile'),
                  ...(placeStrike ? { trackless: true } : {}),
                  // Already landed before the first frame: only the mark and its pulse, in step with the sequence before.
                  ...(placeStrike && step.landedAgo != null ? { landedAgo: Math.round(step.landedAgo * fps) } : {}),
                  ...(placeStrike && step.blastOnly ? { blastOnly: true } : {}),
                  travelerSize: 24,
                  travelerColor: '#8A8F96',
                  travelerCount: step.iconCount ?? 1,
                  // Each bomb's spot and when it lands (frames from the start of the run in).
                  ...(bombRun ? { hits: bombRun.hits } : {}),
                }
              : {}),
            exitFrame,
            exitDuration: fadeOut,
          }),
        );
        const made = routes[routes.length - 1];
        // A strike on a place breaks whatever badge stands there (a leader's portrait, a base): it cracks in
        // two as the bomb lands and the halves fall apart.
        if (placeStrike) {
          // Where a badge stands now: where its last move took it.
          const spotOf = (badge: (typeof badges)[number]) => badge.moveTo ?? badge.place;
          const showingAt = (badge: (typeof badges)[number]) => badge.timing.startFrame < start && (badge.exitFrame === null || badge.exitFrame >= start - fps);
          if (step.hits?.length) {
            // Bombs on several spots ("hits …"): whatever stands on a hit spot (a vehicle of a convoy) burns out
            // and fades away with the blast.
            for (const badge of badges) {
              const spot = spotOf(badge);
              const hit = (bombRun?.hits ?? []).find((h) => Math.abs(spot.lat - h.lat) < 0.06 && Math.abs(spot.lon - h.lon) < 0.06);
              if (!hit || !showingAt(badge)) continue;
              badge.exit = 'fade';
              // Each burns out as its own bomb lands.
              badge.exitFrame = routeStart + (hit.land ?? 0) + 2;
              badge.exitDuration = Math.round(fps * 0.7);
            }
          } else {
            for (const badge of badges) {
              const spot = spotOf(badge);
              const near = Math.abs(spot.lat - routeTarget.lat) < 0.08 && Math.abs(spot.lon - routeTarget.lon) < 0.08;
              if (!near || !showingAt(badge)) continue;
              badge.exit = 'break';
              badge.exitFrame = start;
              badge.exitDuration = Math.round(fps * 1.2);
            }
          }
        }
        // The vehicles of a convoy that reached the struck spot burn out with it.
        if (placeStrike) {
          for (const earlier of routes.slice(0, -1)) {
            if (!earlier.convoy || earlier.timing.startFrame >= start) continue;
            const near = Math.abs(earlier.to.lat - routeTarget.lat) < 0.08 && Math.abs(earlier.to.lon - routeTarget.lon) < 0.08;
            if (near && earlier.unitsUntil == null) earlier.unitsUntil = start + Math.round(fps * 0.3);
          }
        }
        // The same units moving on: a move that starts where an earlier one left its units takes them
        // over, so the earlier ones step aside as these set off rather than showing twice.
        if (made.holdTraveler && made.travelerIcon) {
          for (const earlier of routes.slice(0, -1)) {
            if (!earlier.holdTraveler || earlier.travelerIcon !== made.travelerIcon || earlier.unitsUntil != null) continue;
            if (Math.abs(earlier.to.lat - from.lat) < 0.02 && Math.abs(((earlier.to.lon - from.lon + 540) % 360) - 180) < 0.02) {
              earlier.unitsUntil = made.timing.startFrame;
            }
          }
        }
        const until = made.exitFrame === null ? Infinity : made.exitFrame + made.exitDuration;
        if (made.labelEnds === 'both' || made.labelEnds === 'start') namedPlaces.push({ lon: from.lon, lat: from.lat, until });
        if (made.labelEnds === 'both' || made.labelEnds === 'end') namedPlaces.push({ lon: routeTarget.lon, lat: routeTarget.lat, until });
        if (made.labelStops) for (const stop of step.via ?? []) namedPlaces.push({ lon: stop.lon, lat: stop.lat, until });
      }
    }

    lastFrame = Math.max(lastFrame, landing + (step.reveal === 'spread' && step.kind === 'countries' ? spreadSpan(landing) : reveal), step.callout ? landing + reveal : 0, stepEnd, arrive);
    previousAnchor = storyStepAnchor(step) ?? previousAnchor;
  });

  // "clear badges": every badge, token and portrait still on the map fades out there, with what is left of
  // any strike (its scorch marks and pulse).
  for (const step of steps) {
    if (!step.clearBadges) continue;
    const at = Math.round(step.at * fps);
    for (const badge of badges) {
      if (badge.timing.startFrame >= at) continue;
      if (badge.exitFrame !== null && badge.exitFrame <= at) continue;
      badge.exit = 'fade';
      badge.exitFrame = at;
      badge.exitDuration = Math.round(fps * 0.9);
    }
    for (const route of routes) {
      if (route.style !== 'strike' || route.timing.startFrame >= at) continue;
      if (route.exitFrame !== null && route.exitFrame <= at) continue;
      route.exitFrame = at;
      route.exitDuration = Math.round(fps * 0.9);
    }
  }

  // "cross 31.0, 16.6": the badge standing on each spot is cancelled at the beat (grey, drop, fade out).
  for (const step of steps) {
    if (!step.cross?.length) continue;
    const at = Math.round(step.at * fps);
    for (const spot of step.cross) {
      for (const badge of badges) {
        const where = badge.moveTo ?? badge.place;
        if (Math.abs(where.lat - spot.lat) > 0.08 || Math.abs(where.lon - spot.lon) > 0.08) continue;
        if (badge.timing.startFrame > at || (badge.exitFrame !== null && badge.exitFrame <= at)) continue;
        badge.crossFrame = at;
      }
    }
  }

  // Every leg of an invasion stays until its last leg goes.
  for (const invasion of invasions) {
    for (const later of invasion.chain) {
      if (invasion.highlight.exitFrame !== null) invasion.highlight.exitFrame = later.exitFrame === null ? null : Math.max(invasion.highlight.exitFrame, later.exitFrame);
    }
  }

  // The story drives the camera on its own: mixing its moves with hand-set
  // keyframes would pull the camera between the two.
  const camera =
    keyframes.length > 0
      ? { ...base.camera, enabled: true, keyframes }
      : base.camera;
  const headlineEnd = Math.max(0, ...(story.headlines ?? []).map((headline) => (headline.until ?? headline.at + 4) * fps));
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
      callouts: [...(base.callouts ?? []), ...callouts],
      badges: [...(base.badges ?? []), ...badges],
      connectors: [...(base.connectors ?? []), ...connectors],
      shapes: [...(base.shapes ?? []), ...shapes],
      eras: anyEraBeat
        ? eraList.map((era) => {
            const window = eraWindows.get(era.id);
            if (!window) return { ...era, enabled: false };
            return {
              // Eras saved before their frontiers were worked out get them now.
              ...withBorderLines(era),
              enabled: true,
              timing: { ...era.timing, startFrame: window.from, durationInFrames: Math.max(1, reveal) },
              exitFrame: window.to === null ? null : Math.max(window.from + reveal + 1, window.to),
              exitDuration: Math.max(1, reveal),
            };
          })
        : eraList,
    },
    lastFrame,
    suggestedDuration,
    warnings,
  };
}

/** How long a jet striking a place takes from the edge of the frame to its target. */
export const STRIKE_RUN_IN_SECONDS = 2.8;
/** How far ahead of a spot (as a share of the run in) a bomb is let go, so it falls forward onto it. */
const STRIKE_DRIFT = 0.05;

/**
 * A bombing run: the jet flies straight from `from` through `target` at a steady speed and lets a bomb go
 * just before it passes over each spot, so the bombs land one after another along its path. Each hit gets
 * the frame it lands on, counted from the start of the run in; the run in itself is `runIn` frames long.
 */
export function strikeBombRun(from: MapPlace, target: MapPlace, spots: { lon: number; lat: number }[], runIn: number, fps: number) {
  const cos = Math.cos((target.lat * Math.PI) / 180);
  const dx = (target.lon - from.lon) * cos;
  const dy = target.lat - from.lat;
  const length2 = Math.max(1e-9, dx * dx + dy * dy);
  const fall = Math.round(fps * 0.6);
  const hits = spots
    .map((spot) => {
      // How far along the jet's path the spot lies (0 where it starts, 1 at the target).
      const k = ((spot.lon - from.lon) * cos * dx + (spot.lat - from.lat) * dy) / length2;
      return { lon: spot.lon, lat: spot.lat, land: Math.max(fall + 1, Math.round(runIn * (k - STRIKE_DRIFT)) + fall) };
    })
    .sort((a, b) => a.land - b.land);
  return { hits, firstLand: hits[0].land, lastLand: hits[hits.length - 1].land };
}
