import { geoCircle, geoDistance, geoInterpolate } from 'd3';
import type { MapEra, MapEraFeature, MapPlace, MapOverlayShape, MapShapeKind } from '../types';

/**
 * Areas, lines, range rings and measures drawn in map coordinates, and era
 * overlays (the borders of another year) imported from GeoJSON.
 */

/** Mean earth radius used for distances and rings. */
export const EARTH_RADIUS_KM = 6371.0088;

let shapeCounter = 0;
const nextId = (prefix: string) => {
  shapeCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${shapeCounter}`;
};

export const SHAPE_COLORS: Record<MapShapeKind, string> = {
  area: '#B5655A',
  line: '#1A1A1A',
  ring: '#B5655A',
  measure: '#1A1A1A',
};

export function newShape(kind: MapShapeKind, points: MapPlace[], overrides: Partial<MapOverlayShape> = {}): MapOverlayShape {
  return {
    id: nextId('sh'),
    kind,
    label: '',
    points,
    radiusKm: 0,
    color: SHAPE_COLORS[kind],
    fillOpacity: kind === 'area' ? 0.35 : kind === 'ring' ? 0.08 : 0,
    hatched: false,
    width: kind === 'area' ? 2 : kind === 'line' ? 3.5 : 2.5,
    dash: kind === 'ring' ? 'dashed' : 'solid',
    drawOn: true,
    showLength: kind === 'measure',
    timing: { startFrame: 30, durationInFrames: 24, easing: 'ease-in-out-cubic' },
    exitFrame: null,
    exitDuration: 12,
    enabled: true,
    ...overrides,
  };
}

/* ------------------------------------------------------------------ */
/* Distances and rings                                                 */
/* ------------------------------------------------------------------ */

/** Great-circle distance in kilometres. */
export function distanceKm(a: MapPlace, b: MapPlace): number {
  return geoDistance([a.lon, a.lat], [b.lon, b.lat]) * EARTH_RADIUS_KM;
}

/** "130 KM" (or "1,240 KM"), rounded the way a narrator would say it. */
export function formatKm(km: number): string {
  const rounded = km >= 1000 ? Math.round(km / 10) * 10 : km >= 100 ? Math.round(km / 5) * 5 : Math.round(km);
  return `${rounded.toLocaleString('en-GB')} KM`;
}

/** A true-distance circle on the earth's surface as a GeoJSON polygon ring. */
export function ringPolygon(centre: MapPlace, radiusKm: number, steps = 128): [number, number][] {
  const degrees = (radiusKm / EARTH_RADIUS_KM) * (180 / Math.PI);
  const circle = geoCircle()
    .center([centre.lon, centre.lat])
    .radius(Math.max(0.0001, degrees))
    .precision(360 / steps)();
  return circle.coordinates[0] as [number, number][];
}

/** Reads "50km", "50 km", "300 mi", "120 nm" into kilometres. */
export function parseDistance(text: string): number | null {
  const match = /^\s*(\d+(?:\.\d+)?)\s*(km|kilometres?|kilometers?|mi|miles?|nm|nmi|nautical miles?)?\s*$/i.exec(text);
  if (!match) return null;
  const value = Number(match[1]);
  const unit = (match[2] ?? 'km').toLowerCase();
  if (unit.startsWith('mi')) return value * 1.609344;
  if (unit.startsWith('n')) return value * 1.852;
  return value;
}

/* ------------------------------------------------------------------ */
/* Geometry for drawing                                                */
/* ------------------------------------------------------------------ */

type Geo =
  | { type: 'Polygon'; coordinates: [number, number][][] }
  | { type: 'MultiPolygon'; coordinates: [number, number][][][] }
  | { type: 'LineString'; coordinates: [number, number][] };

/** Closes a ring and puts it in the winding d3 expects for a small area (clockwise on the sphere). */
function closedRing(points: MapPlace[]): [number, number][] {
  const ring = points.map((point) => [point.lon, point.lat] as [number, number]);
  if (ring.length > 0) {
    const [fx, fy] = ring[0];
    const [lx, ly] = ring[ring.length - 1];
    if (fx !== lx || fy !== ly) ring.push([fx, fy]);
  }
  // d3 treats a counter-clockwise ring as "everything but this", so make it clockwise in lon/lat.
  let area = 0;
  for (let index = 0; index < ring.length - 1; index += 1) {
    area += (ring[index + 1][0] - ring[index][0]) * (ring[index + 1][1] + ring[index][1]);
  }
  return area < 0 ? ring.reverse() : ring;
}

/** Adds points along a long straight-looking edge so it follows the map like a parallel does. */
function densify(points: [number, number][], maxStepDegrees = 1): [number, number][] {
  const out: [number, number][] = [];
  for (let index = 0; index < points.length; index += 1) {
    const point = points[index];
    if (index > 0) {
      const previous = points[index - 1];
      const steps = Math.ceil(Math.max(Math.abs(point[0] - previous[0]), Math.abs(point[1] - previous[1])) / maxStepDegrees);
      for (let step = 1; step < steps; step += 1) {
        out.push([previous[0] + ((point[0] - previous[0]) * step) / steps, previous[1] + ((point[1] - previous[1]) * step) / steps]);
      }
    }
    out.push(point);
  }
  return out;
}

/** The shape as GeoJSON, ready for d3's path generator in whatever projection the map uses. */
export function shapeGeometry(shape: MapOverlayShape): Geo | null {
  if (shape.kind === 'area') {
    if (shape.polygons && shape.polygons.length > 0) return { type: 'MultiPolygon', coordinates: shape.polygons };
    if (shape.points.length < 3) return null;
    return { type: 'Polygon', coordinates: [densify(closedRing(shape.points))] };
  }
  if (shape.kind === 'ring') {
    if (!shape.points[0] || shape.radiusKm <= 0) return null;
    return { type: 'Polygon', coordinates: [ringPolygon(shape.points[0], shape.radiusKm)] };
  }
  if (shape.points.length < 2) return null;
  const coordinates = shape.points.map((point) => [point.lon, point.lat] as [number, number]);
  // A measure is the shortest path; a typed line follows its points (a parallel stays a parallel).
  return { type: 'LineString', coordinates: shape.kind === 'line' ? densify(coordinates) : coordinates };
}

/** The ring outline as a line, for drawing it on round its circumference. */
export function ringOutline(shape: MapOverlayShape): Geo | null {
  if (shape.kind !== 'ring' || !shape.points[0] || shape.radiusKm <= 0) return null;
  return { type: 'LineString', coordinates: ringPolygon(shape.points[0], shape.radiusKm) };
}

/** Where a shape's label goes: an area's middle, a line's middle point, a ring's top, a measure's midpoint. */
export function shapeLabelPoint(shape: MapOverlayShape): MapPlace | null {
  if (shape.kind === 'ring' && shape.points[0]) {
    const top = ringPolygon(shape.points[0], shape.radiusKm, 64).reduce((best, point) => (point[1] > best[1] ? point : best));
    return { label: shape.label, lon: top[0], lat: top[1] };
  }
  if (shape.kind === 'area' && shape.polygons && shape.polygons.length > 0) {
    // The middle of the largest piece.
    const largest = shape.polygons.reduce((best, polygon) => (polygon[0].length > best[0].length ? polygon : best));
    const ring = largest[0];
    const lon = ring.reduce((sum, point) => sum + point[0], 0) / ring.length;
    const lat = ring.reduce((sum, point) => sum + point[1], 0) / ring.length;
    return { label: shape.label, lon, lat };
  }
  const points = shape.points;
  if (points.length === 0) return null;
  if (shape.kind === 'area') {
    return {
      label: shape.label,
      lon: points.reduce((sum, point) => sum + point.lon, 0) / points.length,
      lat: points.reduce((sum, point) => sum + point.lat, 0) / points.length,
    };
  }
  const middle = points.length % 2 === 1 ? points[(points.length - 1) / 2] : null;
  if (middle) return { ...middle, label: shape.label };
  const a = points[points.length / 2 - 1];
  const b = points[points.length / 2];
  return { label: shape.label, lon: (a.lon + b.lon) / 2, lat: (a.lat + b.lat) / 2 };
}

/** The text a shape shows: its label, or a measure's length, or nothing. */
export function shapeText(shape: MapOverlayShape): string {
  if (shape.label.trim()) return shape.label.trim();
  if (shape.kind === 'measure' && shape.showLength && shape.points.length >= 2) return formatKm(distanceKm(shape.points[0], shape.points[shape.points.length - 1]));
  return '';
}

/* ------------------------------------------------------------------ */
/* Era overlays from GeoJSON                                           */
/* ------------------------------------------------------------------ */

/** Feature properties that usually hold a country's name in historical GeoJSON sets. */
const NAME_KEYS = ['NAME', 'name', 'Name', 'ABBREVN', 'SUBJECTO', 'NAME_EN', 'name_en', 'ADMIN', 'admin', 'COUNTRY', 'country', 'title'];

type Ring = [number, number][];

/** Perpendicular distance of p from the segment a–b, in degrees. */
function segmentDistance(p: [number, number], a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** Douglas–Peucker simplification of one ring, keeping its ends. */
export function simplifyRing(ring: Ring, tolerance: number): Ring {
  if (ring.length <= 4 || tolerance <= 0) return ring;
  const keep = new Uint8Array(ring.length);
  keep[0] = 1;
  keep[ring.length - 1] = 1;
  const stack: [number, number][] = [[0, ring.length - 1]];
  while (stack.length > 0) {
    const [start, end] = stack.pop()!;
    let worst = -1;
    let index = -1;
    for (let i = start + 1; i < end; i += 1) {
      const d = segmentDistance(ring[i], ring[start], ring[end]);
      if (d > worst) {
        worst = d;
        index = i;
      }
    }
    if (worst > tolerance && index > 0) {
      keep[index] = 1;
      stack.push([start, index], [index, end]);
    }
  }
  const out = ring.filter((_, i) => keep[i]);
  return out.length >= 4 ? out : ring;
}

const round3 = (value: number) => Math.round(value * 1000) / 1000;

/** Signed area of a lon/lat ring (positive is counter-clockwise). */
function ringArea(ring: Ring): number {
  let area = 0;
  for (let index = 0; index < ring.length - 1; index += 1) area += ring[index][0] * ring[index + 1][1] - ring[index + 1][0] * ring[index][1];
  return area / 2;
}

/** d3 wants outer rings clockwise and holes counter-clockwise in lon/lat; GeoJSON files use the opposite. */
function d3Winding(polygon: Ring[]): Ring[] {
  return polygon.map((ring, index) => {
    const ccw = ringArea(ring) > 0;
    const wantClockwise = index === 0;
    return wantClockwise === ccw ? [...ring].reverse() : ring;
  });
}

export interface EraImportResult {
  ok: boolean;
  era?: MapEra;
  problem?: string;
  /** Features skipped because they had no polygon. */
  skipped: number;
}

/**
 * Reads a GeoJSON FeatureCollection of historical countries (for example the
 * historical-basemaps world_1938.geojson) into an era overlay, simplified so
 * it stays small in the project file. Only polygons are kept.
 */
export function eraFromGeoJson(name: string, text: string, tolerance = 0.03): EraImportResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, problem: `${name} is not valid JSON.`, skipped: 0 };
  }
  const collection = data as { type?: string; features?: unknown[] };
  if (collection?.type !== 'FeatureCollection' || !Array.isArray(collection.features)) {
    return { ok: false, problem: `${name} is not a GeoJSON FeatureCollection.`, skipped: 0 };
  }
  const byName = new Map<string, MapEraFeature>();
  let skipped = 0;
  let unnamed = 0;
  for (const raw of collection.features) {
    const feature = raw as { properties?: Record<string, unknown>; geometry?: { type?: string; coordinates?: unknown } };
    const geometry = feature?.geometry;
    let polygons: Ring[][] = [];
    if (geometry?.type === 'Polygon') polygons = [geometry.coordinates as Ring[]];
    else if (geometry?.type === 'MultiPolygon') polygons = geometry.coordinates as Ring[][];
    else {
      skipped += 1;
      continue;
    }
    const props = feature.properties ?? {};
    const key = NAME_KEYS.find((candidate) => typeof props[candidate] === 'string' && String(props[candidate]).trim());
    const label = key ? String(props[key]).trim() : `Unnamed ${(unnamed += 1)}`;
    const cleaned = polygons
      .map((polygon) =>
        d3Winding(
          polygon
            .map((ring) => simplifyRing(ring.map(([lon, lat]) => [round3(lon), round3(lat)] as [number, number]), tolerance))
            .filter((ring) => ring.length >= 4),
        ),
      )
      .filter((polygon) => polygon.length > 0);
    if (cleaned.length === 0) {
      skipped += 1;
      continue;
    }
    const existing = byName.get(label);
    if (existing) existing.polygons.push(...cleaned);
    else byName.set(label, { name: label, polygons: cleaned });
  }
  if (byName.size === 0) return { ok: false, problem: `${name} has no country outlines in it.`, skipped };
  const base = name.replace(/^.*[\\/]/, '').replace(/\.(geo)?json$/i, '');
  const features = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
  return {
    ok: true,
    skipped,
    era: {
      id: nextId('era'),
      name: base,
      features,
      borderLines: eraBorderLines(features),
      borderColor: '#5E4B3C',
      borderWidth: 1.6,
      hideModernBorders: true,
      timing: { startFrame: 0, durationInFrames: 18, easing: 'ease-in-out-cubic' },
      exitFrame: null,
      exitDuration: 15,
      enabled: false,
    },
  };
}

const simple = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '');

/**
 * The year an era name or a beat means: "world_1938" and "1938" are 1938,
 * "world_bc323", "323 BC" and "323bce" are -323. Null when there is no year.
 */
export function eraYear(text: string): number | null {
  const bcFirst = /\bbc[e]?_?\s*(\d+)/i.exec(text) ?? /world_bc(\d+)/i.exec(text);
  if (bcFirst) return -Number(bcFirst[1]);
  const match = /(\d+)\s*(bc|bce|b\.c\.)?/i.exec(text);
  if (!match) return null;
  return match[2] ? -Number(match[1]) : Number(match[1]);
}

/** The year to use from those available: the latest at or before the one asked for, else the earliest after it. */
export function pickEraYear(year: number, available: number[]): number | null {
  if (available.length === 0) return null;
  const before = available.filter((candidate) => candidate <= year);
  if (before.length > 0) return Math.max(...before);
  return Math.min(...available);
}

/** The file name historical-basemaps uses for a year: world_1938, world_bc323. */
export function eraFileName(year: number): string {
  return year < 0 ? `world_bc${-year}.geojson` : `world_${year}.geojson`;
}

/**
 * The era a beat names: "world_1938" exactly, then a name containing it, then
 * by year: "1939" finds world_1938 (the borders in force by then).
 */
export function findEra(eras: MapEra[], query: string): MapEra | null {
  const key = simple(query);
  if (!key) return null;
  const named = eras.find((era) => simple(era.name) === key) ?? eras.find((era) => simple(era.name).includes(key));
  if (named) return named;
  const year = eraYear(query);
  if (year === null) return null;
  const dated = eras.map((era) => ({ era, year: eraYear(era.name) })).filter((entry): entry is { era: MapEra; year: number } => entry.year !== null);
  const chosen = pickEraYear(year, dated.map((entry) => entry.year));
  return chosen === null ? null : (dated.find((entry) => entry.year === chosen)?.era ?? null);
}

/**
 * Names a narrator uses for a country that historical datasets often file
 * under another one (historical-basemaps calls the Reich "Germany" and the
 * Soviet Union "USSR"). Each group is tried in turn.
 */
const ERA_SYNONYMS: string[][] = [
  ['german reich', 'nazi germany', 'third reich', 'reich', 'germany', 'weimar republic', 'german empire'],
  ['soviet union', 'ussr', 'soviet', 'russia', 'russian empire', 'russian sfsr'],
  ['empire of japan', 'imperial japan', 'japan', 'japanese empire'],
  ['united kingdom', 'britain', 'great britain', 'uk', 'england'],
  ['siam', 'thailand'],
  ['iran', 'persia'],
  ['ottoman empire', 'ottoman', 'turkey'],
  ['austria hungary', 'austro hungarian empire', 'austria'],
  ['united states', 'usa', 'united states of america', 'america'],
  ['china', 'republic of china', 'chinese warlords'],
  ['italy', 'kingdom of italy', 'fascist italy'],
  ['british raj', 'india'],
  ['mandatory palestine', 'palestine'],
  ['iraq', 'kingdom of iraq', 'mandatory iraq'],
  ['jordan', 'transjordan', 'emirate of transjordan'],
  ['saudi arabia', 'najd and hejaz', 'sultanate of nejd'],
  ['sri lanka', 'ceylon'],
  ['myanmar', 'burma'],
  ['democratic republic of the congo', 'belgian congo', 'zaire'],
];

/** A historical country in an era, by name: exact first, then a known other name, then the shortest name that contains it. */
export function findEraFeature(era: MapEra, query: string): MapEraFeature | null {
  const direct = findEraFeatureByName(era, query);
  if (direct) return direct;
  const key = simple(query);
  const group = ERA_SYNONYMS.find((names) => names.some((name) => simple(name) === key));
  for (const name of group ?? []) {
    const found = findEraFeatureByName(era, name);
    if (found) return found;
  }
  return null;
}

function findEraFeatureByName(era: MapEra, query: string): MapEraFeature | null {
  const key = simple(query);
  if (!key) return null;
  const exact = era.features.find((feature) => simple(feature.name) === key);
  if (exact) return exact;
  const partial = era.features.filter((feature) => simple(feature.name).includes(key)).sort((a, b) => a.name.length - b.name.length);
  return partial[0] ?? null;
}

/* ------------------------------------------------------------------ */
/* Outlines to draw on, and army arrows                                */
/* ------------------------------------------------------------------ */

/**
 * The lon/lat polylines a shape's outline is drawn along, in drawing order:
 * an area's rings, a line through its points, a ring's circumference, or a
 * measure's great circle.
 */
export function shapeOutline(shape: MapOverlayShape): [number, number][][] {
  if (shape.kind === 'area') {
    if (shape.polygons && shape.polygons.length > 0) return shape.polygons.map((polygon) => polygon[0]);
    if (shape.points.length < 3) return [];
    return [densify(closedRing(shape.points))];
  }
  if (shape.kind === 'ring') {
    if (!shape.points[0] || shape.radiusKm <= 0) return [];
    return [ringPolygon(shape.points[0], shape.radiusKm)];
  }
  if (shape.points.length < 2) return [];
  if (shape.kind === 'line') return [densify(shape.points.map((point) => [point.lon, point.lat] as [number, number]))];
  const a = shape.points[0];
  const b = shape.points[shape.points.length - 1];
  const along = geoInterpolate([a.lon, a.lat], [b.lon, b.lat]);
  const steps = Math.max(2, Math.ceil(distanceKm(a, b) / 40));
  return [Array.from({ length: steps + 1 }, (_, index) => along(index / steps) as [number, number])];
}

type XY = [number, number];

/** Joins revealed polyline pieces into one run, skipping a jump between them. */
function joinRun(segments: XY[][]): XY[] {
  const out: XY[] = [];
  for (const segment of segments) {
    for (const point of segment) {
      const last = out[out.length - 1];
      if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) > 0.5) out.push(point);
    }
  }
  return out;
}

/** Drops points closer than `spacing` so offsets of a dense line stay smooth. */
function thin(points: XY[], spacing: number): XY[] {
  if (points.length <= 2) return points;
  const out: XY[] = [points[0]];
  for (let index = 1; index < points.length - 1; index += 1) {
    const last = out[out.length - 1];
    if (Math.hypot(points[index][0] - last[0], points[index][1] - last[1]) >= spacing) out.push(points[index]);
  }
  out.push(points[points.length - 1]);
  return out;
}

/**
 * The broad tapered arrow of an army's advance, as an SVG path in screen
 * pixels: narrow at the tail, widening to `width` before a head half as wide
 * again. Built from the part of the route drawn so far, so it grows forward.
 */
export function taperedArrowPath(segments: XY[][], width: number): string {
  const run = thin(joinRun(segments), Math.max(2, width * 0.35));
  if (run.length < 2) return '';
  const lengths = [0];
  for (let index = 1; index < run.length; index += 1) {
    lengths.push(lengths[index - 1] + Math.hypot(run[index][0] - run[index - 1][0], run[index][1] - run[index - 1][1]));
  }
  const total = lengths[lengths.length - 1];
  if (total < 1) return '';
  const headLength = Math.min(total * 0.45, width * 2.1);
  const headWidth = width * 1.85;
  const bodyEnd = total - headLength;
  // Where the head starts, and the direction the arrow points there.
  const at = (distance: number): { point: XY; normal: XY; index: number } => {
    let index = 1;
    while (index < run.length - 1 && lengths[index] < distance) index += 1;
    const a = run[index - 1];
    const b = run[index];
    const span = Math.max(1e-6, lengths[index] - lengths[index - 1]);
    const t = Math.max(0, Math.min(1, (distance - lengths[index - 1]) / span));
    const dx = (b[0] - a[0]) / span;
    const dy = (b[1] - a[1]) / span;
    return { point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], normal: [-dy, dx], index };
  };
  const half = (distance: number) => (width / 2) * (0.38 + 0.62 * Math.min(1, distance / Math.max(1, bodyEnd)));
  const left: XY[] = [];
  const right: XY[] = [];
  for (let index = 0; index < run.length && lengths[index] < bodyEnd; index += 1) {
    const previous = run[Math.max(0, index - 1)];
    const following = run[Math.min(run.length - 1, index + 1)];
    const dx = following[0] - previous[0];
    const dy = following[1] - previous[1];
    const length = Math.hypot(dx, dy) || 1;
    const normal: XY = [-dy / length, dx / length];
    const h = half(lengths[index]);
    left.push([run[index][0] + normal[0] * h, run[index][1] + normal[1] * h]);
    right.push([run[index][0] - normal[0] * h, run[index][1] - normal[1] * h]);
  }
  const neck = at(Math.max(0, bodyEnd));
  const h = half(bodyEnd);
  left.push([neck.point[0] + neck.normal[0] * h, neck.point[1] + neck.normal[1] * h]);
  right.push([neck.point[0] - neck.normal[0] * h, neck.point[1] - neck.normal[1] * h]);
  const tip = run[run.length - 1];
  const barbLeft: XY = [neck.point[0] + neck.normal[0] * (headWidth / 2), neck.point[1] + neck.normal[1] * (headWidth / 2)];
  const barbRight: XY = [neck.point[0] - neck.normal[0] * (headWidth / 2), neck.point[1] - neck.normal[1] * (headWidth / 2)];
  const outline = [...left, barbLeft, tip, barbRight, ...right.reverse()];
  return `M${outline.map((point) => `${point[0].toFixed(1)},${point[1].toFixed(1)}`).join('L')}Z`;
}

/**
 * The era country standing where a modern country is, for an era that names it some other way: it must
 * hold the middle of the modern country's main land and be about the same size, so a modern country that
 * was then a province of an empire is never lit as the whole empire.
 */
export function findEraFeatureCovering(era: MapEra, polygons: [number, number][][][]): MapEraFeature | null {
  if (!polygons.length) return null;
  const box = featureBox({ name: '', polygons } as MapEraFeature);
  const middle: [number, number] = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
  const area = (b: Box4) => Math.max(1e-6, (b[2] - b[0]) * (b[3] - b[1]));
  const size = area(box);
  let best: MapEraFeature | null = null;
  let bestGap = Infinity;
  for (const feature of era.features) {
    if (!insideFeature(feature, middle[0], middle[1])) continue;
    const ratio = area(featureBox(feature)) / size;
    if (ratio < 0.55 || ratio > 1.8) continue;
    const gap = Math.abs(Math.log(ratio));
    if (gap < bestGap) {
      best = feature;
      bestGap = gap;
    }
  }
  return best;
}

/* ------------------------------------------------------------------ */
/* Era frontiers without coastlines                                    */
/* ------------------------------------------------------------------ */

type Box4 = [number, number, number, number];

function featureBox(feature: MapEraFeature): Box4 {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const polygon of feature.polygons) {
    for (const [lon, lat] of polygon[0] ?? []) {
      if (lon < x0) x0 = lon;
      if (lon > x1) x1 = lon;
      if (lat < y0) y0 = lat;
      if (lat > y1) y1 = lat;
    }
  }
  return [x0, y0, x1, y1];
}

/** Even-odd test over every ring of a feature (holes included). */
function insideFeature(feature: MapEraFeature, lon: number, lat: number): boolean {
  let inside = false;
  for (const polygon of feature.polygons) {
    for (const ring of polygon) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi || 1e-12) + xi) inside = !inside;
      }
    }
  }
  return inside;
}

/**
 * The era's borders between countries, without its coastlines: an edge of a
 * country is kept when the land just across it belongs to another country of
 * the era; where there is nothing across it, it is a coast, and the map's own
 * (more detailed) coastline is drawn instead. Each shared border is kept once.
 */
export function eraBorderLines(features: MapEraFeature[]): [number, number][][] {
  const boxes = features.map(featureBox);
  const step = 0.03;
  const lines: [number, number][][] = [];
  features.forEach((feature, index) => {
    const across = (lon: number, lat: number): number => {
      for (let other = 0; other < features.length; other += 1) {
        if (other === index) continue;
        const [x0, y0, x1, y1] = boxes[other];
        if (lon < x0 || lon > x1 || lat < y0 || lat > y1) continue;
        if (insideFeature(features[other], lon, lat)) return other;
      }
      return -1;
    };
    for (const polygon of feature.polygons) {
      for (const ring of polygon) {
        let run: [number, number][] = [];
        const flush = () => {
          if (run.length >= 2) lines.push(run);
          run = [];
        };
        for (let k = 1; k < ring.length; k += 1) {
          const a = ring[k - 1];
          const b = ring[k];
          const dx = b[0] - a[0];
          const dy = b[1] - a[1];
          const length = Math.hypot(dx, dy) || 1;
          const mx = (a[0] + b[0]) / 2;
          const my = (a[1] + b[1]) / 2;
          // Look a little way off both sides of the edge's middle.
          const nx = (-dy / length) * step;
          const ny = (dx / length) * step;
          const left = across(mx + nx, my + ny);
          const right = left >= 0 ? left : across(mx - nx, my - ny);
          // A border shared with a country listed earlier was already kept from that side.
          const shared = right >= 0 && right > index;
          if (shared) {
            if (run.length === 0) run.push(a);
            run.push(b);
          } else flush();
        }
        flush();
      }
    }
  });
  return lines;
}

/** Fills in the frontiers of an era imported before they were worked out on import. */
export function withBorderLines(era: MapEra): MapEra {
  return era.borderLines ? era : { ...era, borderLines: eraBorderLines(era.features) };
}
