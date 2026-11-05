import { geoArea, geoContains } from 'd3';
import countriesRaw from './data/countries.json';
import placesRaw from './data/places.json';
import riversRaw from './data/rivers.json';

/**
 * The bundled world data, built from Natural Earth (public domain) by
 * `scripts/map-data/build_map_data.py`:
 *
 * - countries: 1:10m admin-0 countries, simplified so neighbouring borders
 *   still share every vertex, with ISO codes, continent, label point and the
 *   Natural Earth political colour group.
 * - places: 1:50m populated places (cities and capitals).
 * - rivers: 1:50m rivers and lake centrelines.
 *
 * Coordinates are stored as delta-encoded integers (thousandths of a degree)
 * to keep the bundle small; `decodeRing` turns them back into lon/lat pairs.
 */

interface RawCountry {
  id: string;
  name: string;
  long: string;
  admin: string;
  iso3: string;
  iso2: string;
  continent: string;
  region: string;
  sub: string;
  c7: number;
  c9: number;
  lx: number;
  ly: number;
  rank: number;
  alt: string;
  formal: string;
  sov: string;
  p: number[][][];
}

interface RawPlace {
  n: string;
  c: string;
  x: number;
  y: number;
  pop: number;
  cap: number;
}

interface RawRiver {
  n: string;
  r: number;
  l: number[][];
}

export type LonLat = [number, number];

export interface MapCountry {
  id: string;
  name: string;
  longName: string;
  iso3: string;
  iso2: string;
  continent: string;
  region: string;
  subregion: string;
  /** Natural Earth's political colour group (1–7): neighbours never share one. */
  colorGroup: number;
  labelPoint: LonLat;
  labelRank: number;
  /** Alternative names used to match a typed or pasted country. */
  aliases: string[];
  /** GeoJSON MultiPolygon coordinates. */
  polygons: LonLat[][][];
}

export interface MapCity {
  name: string;
  countryId: string;
  lon: number;
  lat: number;
  population: number;
  capital: boolean;
}

export interface MapRiver {
  name: string;
  rank: number;
  lines: LonLat[][];
}

export function decodeRing(encoded: number[]): LonLat[] {
  const ring: LonLat[] = [];
  let x = 0;
  let y = 0;
  for (let index = 0; index + 1 < encoded.length; index += 2) {
    x += encoded[index];
    y += encoded[index + 1];
    ring.push([x / 1000, y / 1000]);
  }
  return ring;
}

/**
 * d3 reads a ring's winding to decide which side is inside. A tiny island that
 * simplification left almost flat can come out wound the wrong way, and d3
 * would then fill the whole globe except that sliver. A real country never
 * covers more than a hemisphere, so such a polygon is turned round.
 */
function withSphericalWinding(polygon: LonLat[][]): LonLat[][] {
  if (geoArea({ type: 'Polygon', coordinates: polygon }) <= 2 * Math.PI) return polygon;
  return polygon.map((ring) => [...ring].reverse());
}

let countryCache: MapCountry[] | null = null;
let countryIndex: Map<string, MapCountry> | null = null;

/** The country a point stands in, or null at sea. */
export function countryAt(lon: number, lat: number): MapCountry | null {
  for (const country of mapCountries()) {
    if (geoContains({ type: 'MultiPolygon', coordinates: country.polygons }, [lon, lat])) return country;
  }
  return null;
}

export function mapCountries(): MapCountry[] {
  if (countryCache) return countryCache;
  countryCache = (countriesRaw as unknown as RawCountry[]).map((raw) => ({
    id: raw.id,
    name: raw.name,
    longName: raw.long,
    iso3: raw.iso3,
    iso2: raw.iso2,
    continent: raw.continent,
    region: raw.region,
    subregion: raw.sub,
    colorGroup: raw.c7,
    labelPoint: [raw.lx, raw.ly],
    labelRank: raw.rank,
    aliases: Array.from(
      new Set(
        [raw.name, raw.long, raw.admin, raw.formal, raw.alt, raw.sov]
          .map((value) => value.trim())
          .filter((value) => value.length > 0),
      ),
    ),
    polygons: raw.p.map((polygon) => withSphericalWinding(polygon.map(decodeRing))),
  }));
  return countryCache;
}

export function countryById(id: string): MapCountry | undefined {
  if (!countryIndex) {
    countryIndex = new Map(mapCountries().map((country) => [country.id, country]));
  }
  return countryIndex.get(id);
}

let cityCache: MapCity[] | null = null;

export function mapCities(): MapCity[] {
  if (cityCache) return cityCache;
  cityCache = (placesRaw as unknown as RawPlace[]).map((raw) => ({
    name: raw.n,
    countryId: raw.c,
    lon: raw.x,
    lat: raw.y,
    population: raw.pop,
    capital: raw.cap === 1,
  }));
  return cityCache;
}

let riverCache: MapRiver[] | null = null;

export function mapRivers(): MapRiver[] {
  if (riverCache) return riverCache;
  riverCache = (riversRaw as unknown as RawRiver[]).map((raw) => ({
    name: raw.n,
    rank: raw.r,
    lines: raw.l.map(decodeRing),
  }));
  return riverCache;
}

/** Folds case, accents and punctuation so "Côte d'Ivoire" matches "cote divoire". */
export function normalizeName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^the /, '');
}

/** Everyday names Natural Earth spells differently. */
const COMMON_NAMES: Record<string, string> = {
  usa: 'USA',
  us: 'USA',
  america: 'USA',
  'united states': 'USA',
  uk: 'GBR',
  britain: 'GBR',
  'great britain': 'GBR',
  england: 'GBR',
  russia: 'RUS',
  'south korea': 'KOR',
  korea: 'KOR',
  'north korea': 'PRK',
  'ivory coast': 'CIV',
  'czech republic': 'CZE',
  czechia: 'CZE',
  drc: 'COD',
  'dr congo': 'COD',
  'democratic republic of congo': 'COD',
  'congo kinshasa': 'COD',
  'congo brazzaville': 'COG',
  'republic of congo': 'COG',
  uae: 'ARE',
  burma: 'MMR',
  eswatini: 'SWZ',
  swaziland: 'SWZ',
  'east timor': 'TLS',
  'cape verde': 'CPV',
  holland: 'NLD',
  vatican: 'VAT',
  'vatican city': 'VAT',
  macedonia: 'MKD',
  turkiye: 'TUR',
  laos: 'LAO',
  vietnam: 'VNM',
  'viet nam': 'VNM',
  palestine: 'PSX',
  'hong kong': 'HKG',
  macau: 'MAC',
  macao: 'MAC',
};

let lookupCache: Map<string, string> | null = null;

function lookupTable(): Map<string, string> {
  if (lookupCache) return lookupCache;
  const table = new Map<string, string>();
  const add = (key: string, id: string) => {
    const normalized = normalizeName(key);
    if (normalized.length > 0 && !table.has(normalized)) table.set(normalized, id);
  };
  const countries = mapCountries();
  // Codes first so a two- or three-letter code always wins over a name.
  for (const country of countries) {
    add(country.id, country.id);
    if (country.iso3) add(country.iso3, country.id);
    if (country.iso2) add(country.iso2, country.id);
  }
  for (const country of countries) {
    for (const alias of country.aliases) add(alias, country.id);
  }
  for (const [name, id] of Object.entries(COMMON_NAMES)) {
    if (countryById(id)) table.set(normalizeName(name), id);
  }
  lookupCache = table;
  return table;
}

/** Resolves a typed or pasted country name or code to a country, or null. */
export function findCountry(query: string): MapCountry | null {
  const normalized = normalizeName(query);
  if (normalized.length === 0) return null;
  const id = lookupTable().get(normalized);
  return id ? (countryById(id) ?? null) : null;
}

export interface PlaceSearchResult {
  kind: 'country' | 'city';
  label: string;
  detail: string;
  lon: number;
  lat: number;
  countryId: string;
}

/** Countries and cities whose names start with or contain the query, best first. */
export function searchPlaces(query: string, limit = 12): PlaceSearchResult[] {
  const normalized = normalizeName(query);
  if (normalized.length === 0) return [];
  const scored: { score: number; result: PlaceSearchResult }[] = [];

  for (const country of mapCountries()) {
    const names = country.aliases.map(normalizeName);
    const codes = [country.iso3, country.iso2, country.id].map((code) => code.toLowerCase());
    let score = -1;
    if (codes.includes(normalized)) score = 0;
    else if (names.some((name) => name === normalized)) score = 0;
    else if (names.some((name) => name.startsWith(normalized))) score = 1;
    else if (names.some((name) => name.includes(normalized))) score = 3;
    if (score >= 0) {
      scored.push({
        score,
        result: {
          kind: 'country',
          label: country.name,
          detail: `Country · ${country.continent}`,
          lon: country.labelPoint[0],
          lat: country.labelPoint[1],
          countryId: country.id,
        },
      });
    }
  }

  for (const city of mapCities()) {
    const name = normalizeName(city.name);
    let score = -1;
    if (name === normalized) score = 0.5;
    else if (name.startsWith(normalized)) score = 2;
    else if (name.includes(normalized)) score = 4;
    if (score >= 0) {
      const country = countryById(city.countryId);
      scored.push({
        score: score - Math.min(0.4, city.population / 1e8),
        result: {
          kind: 'city',
          label: city.name,
          detail: `${city.capital ? 'Capital' : 'City'} · ${country?.name ?? city.countryId}`,
          lon: city.lon,
          lat: city.lat,
          countryId: city.countryId,
        },
      });
    }
  }

  scored.sort((a, b) => a.score - b.score || a.result.label.localeCompare(b.result.label));
  return scored.slice(0, limit).map((entry) => entry.result);
}

export const CONTINENTS = [
  'Africa',
  'Asia',
  'Europe',
  'North America',
  'South America',
  'Oceania',
  'Antarctica',
  'Seven seas (open ocean)',
] as const;

export interface MapBorderLine {
  /** The two countries the border separates. */
  countries: [string, string];
  line: LonLat[];
}

export interface MapCoastLine {
  countryId: string;
  line: LonLat[];
}

let lineCache: { borders: MapBorderLine[]; coast: MapCoastLine[] } | null = null;

/**
 * Splits every country outline into land borders (edges two countries share,
 * kept once) and coastline (edges only one country has). Because the bundled
 * outlines share their border vertices exactly, this needs no tolerance.
 */
export function mapLines(): { borders: MapBorderLine[]; coast: MapCoastLine[] } {
  if (lineCache) return lineCache;
  const rings: { id: string; points: number[] }[] = [];
  for (const raw of countriesRaw as unknown as RawCountry[]) {
    for (const polygon of raw.p) {
      for (const encoded of polygon) {
        const points: number[] = [];
        let x = 0;
        let y = 0;
        for (let index = 0; index + 1 < encoded.length; index += 2) {
          x += encoded[index];
          y += encoded[index + 1];
          points.push(x, y);
        }
        rings.push({ id: raw.id, points });
      }
    }
  }
  const edgeKey = (ax: number, ay: number, bx: number, by: number) =>
    ax < bx || (ax === bx && ay < by) ? `${ax},${ay},${bx},${by}` : `${bx},${by},${ax},${ay}`;
  const owners = new Map<string, string[]>();
  for (const ring of rings) {
    const p = ring.points;
    for (let index = 0; index + 3 < p.length; index += 2) {
      if (p[index] === p[index + 2] && p[index + 1] === p[index + 3]) continue;
      const key = edgeKey(p[index], p[index + 1], p[index + 2], p[index + 3]);
      const list = owners.get(key);
      if (list) {
        if (!list.includes(ring.id)) list.push(ring.id);
      } else owners.set(key, [ring.id]);
    }
  }
  const borders: MapBorderLine[] = [];
  const coast: MapCoastLine[] = [];
  for (const ring of rings) {
    const p = ring.points;
    let current: LonLat[] | null = null;
    let currentKind: string | null = null;
    let currentOther: string | null = null;
    const flush = () => {
      if (current && current.length >= 2) {
        if (currentKind === 'coast') coast.push({ countryId: ring.id, line: current });
        else if (currentKind === 'border' && currentOther)
          borders.push({ countries: [ring.id, currentOther], line: current });
      }
      current = null;
      currentKind = null;
      currentOther = null;
    };
    for (let index = 0; index + 3 < p.length; index += 2) {
      if (p[index] === p[index + 2] && p[index + 1] === p[index + 3]) continue;
      const list = owners.get(edgeKey(p[index], p[index + 1], p[index + 2], p[index + 3])) ?? [];
      const others = list.filter((id) => id !== ring.id).sort();
      let kind: string;
      let other: string | null = null;
      if (others.length === 0) kind = 'coast';
      else if (ring.id > others[0]) kind = 'skip';
      else {
        kind = 'border';
        other = others[0];
      }
      if (kind !== currentKind || other !== currentOther) {
        flush();
        if (kind !== 'skip') {
          current = [
            [p[index] / 1000, p[index + 1] / 1000],
            [p[index + 2] / 1000, p[index + 3] / 1000],
          ];
          currentKind = kind;
          currentOther = other;
        }
      } else if (current) {
        (current as LonLat[]).push([p[index + 2] / 1000, p[index + 3] / 1000]);
      }
    }
    flush();
  }
  lineCache = { borders, coast };
  return lineCache;
}

/** Douglas–Peucker on one line or ring, in degrees. Endpoints are always kept. */
export function simplifyLine(points: LonLat[], tolerance: number): LonLat[] {
  const n = points.length;
  if (n < 3 || tolerance <= 0) return points;
  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  const t2 = tolerance * tolerance;
  while (stack.length > 0) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = points[a];
    const [bx, by] = points[b];
    const dx = bx - ax;
    const dy = by - ay;
    const length2 = dx * dx + dy * dy;
    let best = -1;
    let bestIndex = -1;
    for (let index = a + 1; index < b; index += 1) {
      const [px, py] = points[index];
      let d: number;
      if (length2 === 0) d = (px - ax) ** 2 + (py - ay) ** 2;
      else {
        let t = ((px - ax) * dx + (py - ay) * dy) / length2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        d = (px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2;
      }
      if (d > best) {
        best = d;
        bestIndex = index;
      }
    }
    if (best > t2) {
      keep[bestIndex] = 1;
      stack.push([a, bestIndex], [bestIndex, b]);
    }
  }
  const out: LonLat[] = [];
  for (let index = 0; index < n; index += 1) if (keep[index]) out.push(points[index]);
  return out;
}

export interface MapDetailLevel {
  /** Douglas–Peucker tolerance in degrees; 0 is the full bundled detail. */
  tolerance: number;
  countries: { id: string; polygons: LonLat[][][] }[];
  borders: MapBorderLine[];
  coast: MapCoastLine[];
}

/** The tolerances the globe switches between as it grows on screen. */
export const MAP_DETAIL_TOLERANCES = [0.12, 0.05, 0.02, 0];

const detailCache = new Map<number, MapDetailLevel>();

/**
 * The world at a coarser detail, for views where the full detail is far below
 * a pixel (a whole globe on screen). Neighbouring outlines are simplified
 * separately, so they can differ by up to the tolerance, which callers keep
 * under half a pixel.
 */
export function mapDetailLevel(tolerance: number): MapDetailLevel {
  const cached = detailCache.get(tolerance);
  if (cached) return cached;
  const lines = mapLines();
  const level: MapDetailLevel =
    tolerance <= 0
      ? {
          tolerance,
          countries: mapCountries().map((country) => ({ id: country.id, polygons: country.polygons })),
          borders: lines.borders,
          coast: lines.coast,
        }
      : {
          tolerance,
          countries: mapCountries().map((country) => ({
            id: country.id,
            // Simplifying can leave a sliver wound the wrong way; turn it round as on load.
            polygons: country.polygons.map((polygon) =>
              withSphericalWinding(
                polygon.map((ring) => {
                  const simple = simplifyLine(ring, tolerance);
                  return simple.length >= 4 ? simple : ring;
                }),
              ),
            ),
          })),
          borders: lines.borders.map((border) => ({ ...border, line: simplifyLine(border.line, tolerance) })),
          coast: lines.coast.map((line) => ({ ...line, line: simplifyLine(line.line, tolerance) })),
        };
  detailCache.set(tolerance, level);
  return level;
}

/** The coarsest level whose tolerance stays under half a pixel at this many pixels per degree. */
export function detailForPixelsPerDegree(pixelsPerDegree: number): number {
  for (const tolerance of MAP_DETAIL_TOLERANCES) {
    if (tolerance * pixelsPerDegree <= 0.5) return tolerance;
  }
  return 0;
}

/** A circle on the globe that contains a shape: its centre and angular radius in radians. */
export interface SphericalCap {
  center: LonLat;
  radius: number;
}

const RAD = Math.PI / 180;

function capOf(points: LonLat[]): SphericalCap {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const [lon, lat] of points) {
    const cosLat = Math.cos(lat * RAD);
    x += cosLat * Math.cos(lon * RAD);
    y += cosLat * Math.sin(lon * RAD);
    z += Math.sin(lat * RAD);
  }
  const length = Math.hypot(x, y, z);
  if (length < 1e-9) return { center: [0, 0], radius: Math.PI };
  x /= length;
  y /= length;
  z /= length;
  let radius = 0;
  for (const [lon, lat] of points) {
    const cosLat = Math.cos(lat * RAD);
    const dot = x * cosLat * Math.cos(lon * RAD) + y * cosLat * Math.sin(lon * RAD) + z * Math.sin(lat * RAD);
    radius = Math.max(radius, Math.acos(Math.max(-1, Math.min(1, dot))));
  }
  return { center: [Math.atan2(y, x) / RAD, Math.asin(z) / RAD], radius };
}

const capCache = new Map<number, { countries: SphericalCap[]; borders: SphericalCap[]; coast: SphericalCap[] }>();

/** Bounding caps for every shape of a detail level, so a globe can skip what is out of sight. */
export function mapDetailCaps(level: MapDetailLevel) {
  const cached = capCache.get(level.tolerance);
  if (cached) return cached;
  const caps = {
    countries: level.countries.map((country) => capOf(country.polygons.flatMap((polygon) => polygon[0] ?? []))),
    borders: level.borders.map((border) => capOf(border.line)),
    coast: level.coast.map((line) => capOf(line.line)),
  };
  capCache.set(level.tolerance, caps);
  return caps;
}
