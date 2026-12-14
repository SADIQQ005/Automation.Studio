import { FLAG_DEFINITIONS, findFlag } from '../infographic/flags';
import type {
  AssetRef,
  MapAssetFraming,
  MapBadge,
  MapBadgeKind,
  MapBadgeSide,
  MapConnector,
  MapContent,
  MapPlace,
  MapWatermark,
} from '../types';
import type { MapAccents } from './palettes';

/**
 * Hexagon badges: people, organisations, flags and icons on the map, each
 * with a black label plate. Pictures are found by the upload's name, so a
 * beat script can ask for `[PORTRAIT:kim-il-sung]` and an upload called
 * `portrait__kim-il-sung.jpg` lands in it on its own.
 */

export const BADGE_KINDS: MapBadgeKind[] = ['portrait', 'org', 'flag', 'icon'];

export const BADGE_KIND_LABELS: Record<MapBadgeKind, string> = {
  portrait: 'Portrait',
  org: 'Organisation',
  flag: 'Flag',
  icon: 'Icon',
};

/** Default sizes in pixels at 1080p: people and organisations largest; icons are small tokens. */
export const BADGE_SIZES: Record<MapBadgeKind, number> = { portrait: 166, org: 166, flag: 96, icon: 70 };
/** An archive photo of a place or event stands as a square a little bigger than a flag. */
export const PHOTO_SQUARE_SIZE = 140;

/**
 * Icon tokens: small hexagons standing on the map like counters on a war-game board, a light symbol on a
 * charcoal token for the story's own side and a charcoal symbol on an off-white token for the other side
 * ("side b"). Soldiers, places and things are tokens; vehicles and weapons stand on the map bare.
 */
export const TOKEN_FILL = '#161817';
export const TOKEN_RIM = '#3B3F3C';
export const TOKEN_SYMBOL = '#F2EFE8';
export const TOKEN_OTHER_FILL = '#ECE9E1';
export const TOKEN_OTHER_RIM = '#BDB9AF';
export const TOKEN_OTHER_SYMBOL = '#161817';

export const BADGE_GOLD = '#D9B44A';
export const BADGE_ICON_FILL = '#5A463C';
export const BADGE_ICON_COLOR = '#F2C230';
/** Name plates and words laid on the map: one dark rounded tag, white letters. */
export const PLATE_COLOR = '#26272A';

let badgeCounter = 0;
const nextId = (prefix: string) => {
  badgeCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${badgeCounter}`;
};

/** The colour each side uses for the whole video: side a is the palette's main colour, b and c the next ones. */
export function sideColor(side: MapBadgeSide, accents: MapAccents): string {
  const cycle = accents.cycle.length > 0 ? accents.cycle : [accents.highlight];
  if (side === 'a') return accents.highlight;
  if (side === 'b') return cycle[1] ?? cycle[0];
  if (side === 'c') return cycle[2] ?? cycle[0];
  return BADGE_GOLD;
}

export function newBadge(kind: MapBadgeKind, slug: string, place: MapPlace, overrides: Partial<MapBadge> = {}): MapBadge {
  const icon = kind === 'icon';
  return {
    id: nextId('bg'),
    kind,
    slug,
    assetId: null,
    builtIn: null,
    label: '',
    place,
    offsetX: 0,
    offsetY: 0,
    size: BADGE_SIZES[kind],
    sides: 6,
    side: kind === 'flag' || icon ? 'neutral' : 'a',
    rimColor: kind === 'flag' ? BADGE_GOLD : icon ? '#7A6458' : '#D6453D',
    rimWidth: icon ? 2 : 3,
    fillColor: icon ? BADGE_ICON_FILL : '#D6453D',
    tint: kind === 'portrait' ? 0.32 : 0,
    iconColor: BADGE_ICON_COLOR,
    halo: kind === 'flag',
    country: null,
    flagFallback: true,
    entrance: 'pop',
    plateEntrance: 'slide',
    exit: 'shrink',
    timing: { startFrame: 30, durationInFrames: 14, easing: 'ease-out-cubic' },
    exitFrame: null,
    exitDuration: 12,
    enabled: true,
    ...overrides,
  };
}

export function newConnector(from: string, to: string, overrides: Partial<MapConnector> = {}): MapConnector {
  return {
    id: nextId('cn'),
    from,
    to,
    dash: 'solid',
    color: '#D6453D',
    width: 3,
    bend: 0.18,
    dot: true,
    timing: { startFrame: 40, durationInFrames: 18, easing: 'ease-in-out-cubic' },
    exitFrame: null,
    exitDuration: 12,
    enabled: true,
    ...overrides,
  };
}

export function defaultMapWatermark(): MapWatermark {
  return { enabled: true, assetId: null, corner: 'top-left', width: 0.06, opacity: 0.7 };
}

/* ------------------------------------------------------------------ */
/* Shape                                                               */
/* ------------------------------------------------------------------ */

/** Corner points of a regular polygon with a point at the top, centred on 0,0, as an SVG points list. */
export function badgePoints(width: number, sides: number): string {
  return badgeCorners(width, sides)
    .map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`)
    .join(' ');
}

export function badgeCorners(width: number, sides: number): [number, number][] {
  // Four sides: an upright square (flags and archive photos), a little inside the hexagon's width.
  if (Math.round(sides) === 4) {
    const h = width * 0.42;
    return [[-h, -h], [h, -h], [h, h], [-h, h]];
  }
  const n = Math.max(5, Math.min(8, Math.round(sides)));
  const r = width / 2;
  const points: [number, number][] = [];
  for (let i = 0; i < n; i += 1) {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    points.push([r * Math.cos(angle), r * Math.sin(angle)]);
  }
  return points;
}

/** The perimeter of the badge outline, for drawing the rim on. */
export function badgePerimeter(width: number, sides: number): number {
  if (Math.round(sides) === 4) return width * 0.42 * 8;
  const n = Math.max(5, Math.min(8, Math.round(sides)));
  return n * width * Math.sin(Math.PI / n);
}

/** Lowest point of the outline below the centre (where the plate sits). */
export function badgeBottom(width: number, sides: number): number {
  return Math.max(...badgeCorners(width, sides).map(([, y]) => y));
}

/** "KIM IL SUNG" → "KIS"; "united-nations" → "UN". */
export function badgeInitials(badge: Pick<MapBadge, 'label' | 'slug'>): string {
  const source = (badge.label || badge.slug.replace(/@.*$/, '')).replace(/[-_]+/g, ' ').trim();
  const words = source.split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return words
    .slice(0, 3)
    .map((word) => word[0])
    .join('')
    .toUpperCase();
}

/* ------------------------------------------------------------------ */
/* Names                                                               */
/* ------------------------------------------------------------------ */

/** Asset kinds an upload's name can start with. */
export type AssetNameKind = MapBadgeKind | 'footage' | 'logo';

const KIND_WORDS: Record<string, AssetNameKind> = {
  portrait: 'portrait',
  person: 'portrait',
  people: 'portrait',
  photo: 'portrait',
  org: 'org',
  organisation: 'org',
  organization: 'org',
  logo: 'logo',
  watermark: 'logo',
  flag: 'flag',
  icon: 'icon',
  footage: 'footage',
  clip: 'footage',
  archive: 'footage',
};

/** The kind word typed in a beat tag or a file name, or null. */
export function assetKindFromWord(word: string): AssetNameKind | null {
  return KIND_WORDS[word.trim().toLowerCase()] ?? null;
}

/** Lowercase, no accents, words joined by hyphens: "Kim Il Sung" → "kim-il-sung". Keeps an "@1994" year. */
export function normalizeSlug(text: string): string {
  const [name, year] = text.split('@');
  const clean = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const yearPart = year ? /^\d{3,4}/.exec(year.trim())?.[0] : undefined;
  return yearPart ? `${clean}@${yearPart}` : clean;
}

export interface ParsedAssetName {
  kind: AssetNameKind | null;
  /** The name without its kind, version or year: "kim-il-sung". */
  slug: string;
  year: string | null;
  version: number;
}

/**
 * Reads an upload's name: `portrait__kim-il-sung@1994--v2.jpg` is a portrait
 * of kim-il-sung from 1994, second take. Names without a kind
 * (`Kim Il Sung.jpg`) still give a slug.
 */
export function parseAssetName(fileName: string): ParsedAssetName {
  let base = fileName.replace(/^.*[\\/]/, '').replace(/\.[a-z0-9]{2,5}$/i, '');
  let kind: AssetNameKind | null = null;
  const typed = /^([a-z]+)(?:__|:|\s*-\s+)(.+)$/i.exec(base);
  if (typed && assetKindFromWord(typed[1])) {
    kind = assetKindFromWord(typed[1]);
    base = typed[2];
  }
  let version = 1;
  const versionMatch = /--v(\d+)$/i.exec(base);
  if (versionMatch) {
    version = Number(versionMatch[1]);
    base = base.slice(0, versionMatch.index);
  }
  let year: string | null = null;
  const yearMatch = /@(\d{3,4})$/.exec(base);
  if (yearMatch) {
    year = yearMatch[1];
    base = base.slice(0, yearMatch.index);
  }
  return { kind, slug: normalizeSlug(base), year, version };
}

/** Splits a requested slug into its name and an optional year: "kim-il-sung@1994". */
export function splitSlug(slug: string): { name: string; year: string | null } {
  const normal = normalizeSlug(slug);
  const at = normal.indexOf('@');
  return at < 0 ? { name: normal, year: null } : { name: normal.slice(0, at), year: normal.slice(at + 1) };
}

/** Edit distance between two short names, for "did you mean" suggestions. */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const rows = a.length + 1;
  const cols = b.length + 1;
  let previous = Array.from({ length: cols }, (_, j) => j);
  for (let i = 1; i < rows; i += 1) {
    const current = [i];
    for (let j = 1; j < cols; j += 1) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[cols - 1];
}

/* ------------------------------------------------------------------ */
/* Matching uploads to requests                                        */
/* ------------------------------------------------------------------ */

export interface AssetRequest {
  kind: MapBadgeKind;
  slug: string;
  label: string;
  /** How many badges ask for it. */
  uses: number;
}

/** Every distinct picture the badges ask for. */
export function assetRequests(content: Pick<MapContent, 'badges'>): AssetRequest[] {
  const byKey = new Map<string, AssetRequest>();
  for (const badge of content.badges ?? []) {
    if (!badge.slug) continue;
    const key = `${badge.kind}:${normalizeSlug(badge.slug)}`;
    const found = byKey.get(key);
    if (found) found.uses += 1;
    else byKey.set(key, { kind: badge.kind, slug: normalizeSlug(badge.slug), label: badge.label, uses: 1 });
  }
  return [...byKey.values()];
}

const isPicture = (asset: AssetRef) => asset.kind === 'image' || (asset.mimeType ?? '').startsWith('image/');

/** Pictures that are not the relief image. */
function candidatePictures(assets: AssetRef[], content: Pick<MapContent, 'style'>): AssetRef[] {
  const relief = content.style?.reliefAssetId ?? null;
  return assets.filter((asset) => isPicture(asset) && asset.id !== relief && Boolean(asset.dataUrl));
}

/**
 * The upload that fills a request, or null. In order: the same kind and name;
 * a name with no kind when only one kind asks for that name; a name listed as
 * an alias. A dated request (@1994) only takes that year; otherwise the newest
 * upload wins. Near misses are never placed: they come back as suggestions.
 */
export function matchAsset(
  kind: MapBadgeKind,
  slug: string,
  assets: AssetRef[],
  content: Pick<MapContent, 'badges' | 'assetAliases' | 'style'>,
): AssetRef | null {
  const { name, year } = splitSlug(slug);
  if (!name) return null;
  const pictures = candidatePictures(assets, content);
  const parsed = pictures.map((asset) => ({ asset, name: parseAssetName(asset.name) }));
  const aliases = new Set((content.assetAliases?.[name] ?? []).map((alias) => normalizeSlug(alias)));
  const kindsAsking = new Set(assetRequests(content).filter((request) => splitSlug(request.slug).name === name).map((request) => request.kind));
  const yearOk = (entry: (typeof parsed)[number]) => (year ? entry.name.year === year : true);
  const newestFirst = [...parsed].reverse().sort((a, b) => b.name.version - a.name.version);

  const exact = newestFirst.find((entry) => entry.name.kind === kind && entry.name.slug === name && yearOk(entry));
  if (exact) return exact.asset;
  const untyped = newestFirst.find(
    (entry) => entry.name.kind === null && entry.name.slug === name && yearOk(entry) && kindsAsking.size <= 1,
  );
  if (untyped) return untyped.asset;
  const aliased = newestFirst.find(
    (entry) => (entry.name.kind === kind || entry.name.kind === null) && aliases.has(entry.name.slug) && yearOk(entry),
  );
  if (aliased) return aliased.asset;
  // A dated request falls back to an undated photo of the same person.
  if (year) {
    const undated = newestFirst.find((entry) => entry.name.kind === kind && entry.name.slug === name);
    if (undated) return undated.asset;
  }
  return null;
}

/** The picture a badge shows: its pinned upload, a match by name, or null for the built-in or placeholder. */
export function badgeAsset(badge: MapBadge, assets: AssetRef[], content: Pick<MapContent, 'badges' | 'assetAliases' | 'style'>): AssetRef | null {
  if (badge.assetId) {
    const pinned = assets.find((asset) => asset.id === badge.assetId);
    if (pinned) return pinned;
  }
  return badge.slug ? matchAsset(badge.kind, badge.slug, assets, content) : null;
}

/** An upload whose name is close (two letters or fewer off) to a request that has no match. */
export function suggestAsset(
  request: AssetRequest,
  assets: AssetRef[],
  content: Pick<MapContent, 'badges' | 'assetAliases' | 'style'>,
): AssetRef | null {
  const { name } = splitSlug(request.slug);
  let best: { asset: AssetRef; distance: number } | null = null;
  for (const asset of candidatePictures(assets, content)) {
    const parsed = parseAssetName(asset.name);
    if (parsed.kind !== null && parsed.kind !== request.kind) continue;
    const distance = editDistance(parsed.slug, name);
    if (distance > 0 && distance <= 2 && (!best || distance < best.distance)) best = { asset, distance };
  }
  return best?.asset ?? null;
}

export interface AssetReport {
  request: AssetRequest;
  asset: AssetRef | null;
  suggestion: AssetRef | null;
}

/** Each request with what fills it (or the nearest name, for one click to confirm). */
export function assetReport(assets: AssetRef[], content: Pick<MapContent, 'badges' | 'assetAliases' | 'style'>): AssetReport[] {
  return assetRequests(content).map((request) => {
    const pinned = (content.badges ?? []).find(
      (badge) => badge.kind === request.kind && normalizeSlug(badge.slug) === request.slug && badge.assetId,
    );
    const asset = (pinned ? assets.find((entry) => entry.id === pinned.assetId) : null) ?? matchAsset(request.kind, request.slug, assets, content);
    return { request, asset, suggestion: asset ? null : suggestAsset(request, assets, content) };
  });
}

/** Uploaded pictures nothing uses yet (not the relief image or the logo). */
export function unassignedAssets(assets: AssetRef[], content: Pick<MapContent, 'badges' | 'assetAliases' | 'style' | 'watermark'>): AssetRef[] {
  const used = new Set(assetReport(assets, content).map((entry) => entry.asset?.id).filter(Boolean));
  const logo = watermarkAsset(assets, content.watermark ?? defaultMapWatermark());
  if (logo) used.add(logo.id);
  return candidatePictures(assets, content).filter((asset) => !used.has(asset.id));
}

/** The logo for a corner watermark: the pinned upload, or the newest one named logo__…. */
export function watermarkAsset(assets: AssetRef[], watermark: { assetId: string | null }): AssetRef | null {
  if (watermark.assetId) {
    const pinned = assets.find((asset) => asset.id === watermark.assetId);
    if (pinned) return pinned;
  }
  return [...assets].reverse().find((asset) => isPicture(asset) && Boolean(asset.dataUrl) && parseAssetName(asset.name).kind === 'logo') ?? null;
}

/* ------------------------------------------------------------------ */
/* Flags standing in for missing pictures                              */
/* ------------------------------------------------------------------ */

/** Where a flag's emblem sits across a 3:2 flag (0 left, 1 right), for flags whose emblem is not in the middle. */
export const FLAG_EMBLEM_X: Record<string, number> = { KP: 1 / 3, US: 0.2, GR: 0.2, AU: 0.25, LR: 0.2, MY: 0.25, TW: 0.25, CU: 0.2, CL: 0.17 };

export interface FlagSource {
  /** An uploaded flag picture, when there is one. */
  asset: AssetRef | null;
  /** The built-in flag's ISO alpha-2 code, when the set has it. */
  iso2: string | null;
}

/** "KP", "north-korea" or "North Korea" → the ISO alpha-2 code if the built-in set knows it. */
export function flagIso(country: string | null): string | null {
  if (!country) return null;
  // Exact matches only (code, name or alias), so "n" or "korea-north" never lands on the wrong flag.
  const key = country.toLowerCase().replace(/[^a-z0-9]+/g, '');
  if (!key) return null;
  const flag = FLAG_DEFINITIONS.find(
    (entry) =>
      entry.iso2.toLowerCase() === key ||
      entry.name.toLowerCase().replace(/[^a-z0-9]+/g, '') === key ||
      entry.aliases.some((alias) => alias.toLowerCase().replace(/[^a-z0-9]+/g, '') === key),
  );
  return flag?.iso2 ?? null;
}

/**
 * The flag a badge shows: a flag badge's own upload or built-in drawing, or,
 * for a person or organisation with no picture yet, their country's flag
 * (an uploaded flag__<country> first, then the built-in one).
 */
export function badgeFlag(badge: MapBadge, assets: AssetRef[], content: Pick<MapContent, 'badges' | 'assetAliases' | 'style'>): FlagSource | null {
  if (badge.kind === 'flag') {
    const asset = badgeAsset(badge, assets, content);
    const iso2 = badge.builtIn ?? flagIso(badge.slug);
    return asset || iso2 ? { asset, iso2 } : null;
  }
  if ((badge.kind !== 'portrait' && badge.kind !== 'org') || !badge.flagFallback || !badge.country) return null;
  const iso2 = flagIso(badge.country);
  const names = [normalizeSlug(badge.country)];
  const known = iso2 ? findFlag(iso2) : null;
  if (known) names.push(normalizeSlug(known.name), iso2!.toLowerCase());
  let asset: AssetRef | null = null;
  for (const name of names) {
    asset = matchAsset('flag', name, assets, content);
    if (asset) break;
  }
  return asset || iso2 ? { asset, iso2 } : null;
}

/* ------------------------------------------------------------------ */
/* Framing an upload inside the badge                                  */
/* ------------------------------------------------------------------ */

/** Faces sit in the upper part of most portraits; logos and flags are centred. */
export function defaultFraming(asset: AssetRef | null, kind: MapBadgeKind): MapAssetFraming {
  if (kind === 'portrait') return { x: 0.5, y: 0.32, zoom: 1 };
  if (kind === 'flag' && asset) {
    const iso2 = flagIso(parseAssetName(asset.name).slug);
    return { x: iso2 ? (FLAG_EMBLEM_X[iso2] ?? 0.5) : 0.5, y: 0.5, zoom: 1 };
  }
  return { x: 0.5, y: 0.5, zoom: 1 };
}

export function framingFor(asset: AssetRef | null, kind: MapBadgeKind, content: Pick<MapContent, 'assetFraming'>): MapAssetFraming {
  return (asset ? content.assetFraming?.[asset.id] : undefined) ?? defaultFraming(asset, kind);
}

/**
 * Where to draw a picture so it covers a square box of side `box` centred on
 * 0,0 (the badge's bounds), with the framing point in the middle and no edge
 * of the picture ever showing inside the badge, whatever its size or shape.
 */
export function coverRect(
  box: number,
  imageWidth: number | null,
  imageHeight: number | null,
  framing: MapAssetFraming,
): { x: number; y: number; width: number; height: number } {
  const w = Math.max(1, imageWidth ?? box);
  const h = Math.max(1, imageHeight ?? box);
  const scale = Math.max(box / w, box / h) * Math.max(1, framing.zoom);
  const width = w * scale;
  const height = h * scale;
  const half = box / 2;
  const clampAxis = (start: number, size: number) => Math.min(-half, Math.max(half - size, start));
  return {
    x: clampAxis(-width * Math.min(1, Math.max(0, framing.x)), width),
    y: clampAxis(-height * Math.min(1, Math.max(0, framing.y)), height),
    width,
    height,
  };
}

/* ------------------------------------------------------------------ */
/* Cutting a portrait out of a plain background                        */
/* ------------------------------------------------------------------ */

/**
 * Makes a plain backdrop (studio grey, a white wall, a flat colour)
 * transparent, in place, so the person sits on the badge's side colour.
 * The backdrop colour is read from the picture's edges and removed only
 * where it touches the edge, so a white shirt or collar inside the figure
 * stays. Pixels a little further from the colour fade, keeping hair and
 * shoulders soft. Busy backgrounds (rooms, crowds) are left alone: the
 * function returns false when the edges do not agree on one colour.
 */
export function cutOutPlainBackground(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  tolerance = 5,
  backdrop: [number, number, number] | null = null,
): boolean {
  const at = (x: number, y: number) => (y * width + x) * 4;
  const edge: [number, number, number][] = [];
  const stepX = Math.max(1, Math.floor(width / 120));
  const stepY = Math.max(1, Math.floor(height / 120));
  for (let x = 0; x < width; x += stepX) {
    for (const y of [0, height - 1]) {
      const i = at(x, y);
      edge.push([data[i], data[i + 1], data[i + 2]]);
    }
  }
  for (let y = 0; y < height; y += stepY) {
    for (const x of [0, width - 1]) {
      const i = at(x, y);
      edge.push([data[i], data[i + 1], data[i + 2]]);
    }
  }
  const distance = (a: [number, number, number], b: [number, number, number]) => {
    const rMean = (a[0] + b[0]) / 2;
    const dr = a[0] - b[0];
    const dg = a[1] - b[1];
    const db = a[2] - b[2];
    return (Math.sqrt((2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db) / 764.8) * 100;
  };
  let colour = backdrop;
  if (!colour) {
    const sorted = (index: 0 | 1 | 2) => edge.map((pixel) => pixel[index]).sort((a, b) => a - b);
    const median = (values: number[]) => values[Math.floor(values.length / 2)];
    colour = [median(sorted(0)), median(sorted(1)), median(sorted(2))];
  }
  // The edges have to be mostly that one colour, or this is not a plain backdrop. The bottom edge is
  // left out of the vote: a portrait's shoulders usually run off the bottom of the picture.
  const sides = edge.filter((_, index) => index % 2 === 0 || index >= Math.ceil(width / stepX) * 2);
  const agree = sides.filter((pixel) => distance(pixel, colour!) <= tolerance * 2).length / Math.max(1, sides.length);
  if (agree < 0.6) return false;

  // Kept narrow: light skin against a light grey wall is only about ten units away.
  const soft = tolerance * 1.6;
  const seen = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;
  const push = (x: number, y: number) => {
    const n = y * width + x;
    if (seen[n]) return;
    seen[n] = 1;
    queue[tail++] = n;
  };
  for (let x = 0; x < width; x += 1) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y += 1) {
    push(0, y);
    push(width - 1, y);
  }
  while (head < tail) {
    const n = queue[head++];
    const i = n * 4;
    const d = distance([data[i], data[i + 1], data[i + 2]], colour);
    if (d > soft) continue;
    // Within the tolerance: gone. Between it and the soft edge: fades, and the fill stops there.
    const alpha = d <= tolerance ? 0 : Math.round(((d - tolerance) / (soft - tolerance)) * 255);
    data[i + 3] = Math.min(data[i + 3], alpha);
    if (alpha > 0) continue;
    const x = n % width;
    const y = (n - x) / width;
    if (x > 0) push(x - 1, y);
    if (x < width - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < height - 1) push(x, y + 1);
  }
  return true;
}

/**
 * Weapons, vehicles and units stand on the map as drawings on their own, with
 * no hexagon around them; other icons (a factory, sanctions) keep the hexagon.
 */
export const BARE_ICON_IDS = new Set(
  [
    'tank', 'warship', 'aircraft-carrier', 'submarine', 'fighter-jet', 'helicopter', 'drone', 'artillery', 'missile', 'warhead',
    'satellite', 'ship', 'truck', 'car', 'electric-car', 'train', 'plane',
  ].map((name) => `icon:${name}`),
);

/** Whether an icon badge is drawn without a hexagon: as the beat says, else by what the icon shows. */
export function iconIsBare(builtIn: string | null, asked: boolean | null | undefined): boolean {
  if (asked === true || asked === false) return asked;
  return builtIn !== null && BARE_ICON_IDS.has(builtIn);
}
