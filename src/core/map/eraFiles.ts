import type { MapEra, MapStateLabel, MapStateShape, MapStoryStep } from '../types';
import { geoCentroid } from 'd3';
import { eraFileName, eraFromGeoJson, eraYear, pickEraYear } from './shapes';

/**
 * Era borders straight from the project's geojson folder (the
 * historical-basemaps files, world_1938.geojson and so on). The local server
 * lists and serves the folder at /geojson/; a beat's "era 1939" loads the file
 * for the latest year at or before 1939 the first time it is asked for, and
 * the borders are then kept in the project so a render needs no files.
 */
export const ERA_FOLDER_URL = '/geojson/';

export interface EraLoad {
  eras: MapEra[];
  /** One line per era loaded or not found, for the build summary. */
  notes: string[];
}

/** The years the folder has files for. */
export async function availableEraYears(fetcher: typeof fetch = fetch): Promise<number[]> {
  try {
    const response = await fetcher(`${ERA_FOLDER_URL}index.json`);
    if (!response.ok) return [];
    const files = (await response.json()) as string[];
    return files
      .filter((name) => /^world_(bc)?\d+\.geojson$/i.test(name))
      .map((name) => eraYear(name))
      .filter((year): year is number => year !== null);
  } catch {
    return [];
  }
}

/** Loads every era the beats ask for that the project does not have yet. */
export async function loadStoryEras(steps: MapStoryStep[], eras: MapEra[], fetcher: typeof fetch = fetch): Promise<EraLoad> {
  const wanted = Array.from(new Set(steps.map((step) => step.era).filter((era): era is string => Boolean(era) && era !== 'off')));
  if (wanted.length === 0) return { eras, notes: [] };
  const years = await availableEraYears(fetcher);
  const have = new Set(eras.map((era) => era.name.toLowerCase()));
  const out = [...eras];
  const notes: string[] = [];
  for (const query of wanted) {
    const year = eraYear(query);
    if (year === null) continue;
    const chosen = pickEraYear(year, years);
    if (chosen === null) {
      if (!out.some((era) => eraYear(era.name) !== null)) notes.push(`No era files found for "${query}": put the world_<year>.geojson files in the geojson folder.`);
      continue;
    }
    const file = eraFileName(chosen);
    const name = file.replace(/\.geojson$/i, '');
    if (have.has(name.toLowerCase())) continue;
    try {
      const response = await fetcher(`${ERA_FOLDER_URL}${file}`);
      if (!response.ok) throw new Error(String(response.status));
      const result = eraFromGeoJson(file, await response.text());
      if (!result.ok || !result.era) {
        notes.push(result.problem ?? `${file} could not be read.`);
        continue;
      }
      out.push(result.era);
      have.add(name.toLowerCase());
      const year = chosen < 0 ? `${-chosen} BC` : String(chosen);
      notes.push(`Loaded the ${year} borders for "era ${query}" (${result.era.features.length} countries).`);
    } catch {
      notes.push(`Could not load ${file} from the geojson folder.`);
    }
  }
  return { eras: out, notes };
}

/**
 * State and province names from the geojson folder: the first file whose name says admin 1, states
 * or provinces (Natural Earth's ne_10m_admin_1_states_provinces.geojson, for one). Only each name's
 * spot and rank are kept, not the borders, so they are light enough to save with every map shot.
 */
let stateCache: Promise<{ labels: MapStateLabel[]; note: string | null }> | null = null;
export function loadStateLabels(fetcher: typeof fetch = fetch): Promise<{ labels: MapStateLabel[]; note: string | null }> {
  stateCache ??= (async () => {
    try {
      const response = await fetcher(`${ERA_FOLDER_URL}index.json`);
      if (!response.ok) return { labels: [], note: null };
      const files = (await response.json()) as string[];
      const file = files.find((name) => /admin_?1|states|provinces/i.test(name) && !/(lines?|shapes?)\.(geo)?json$/i.test(name) && /\.(geo)?json$/i.test(name));
      if (!file) return { labels: [], note: null };
      const data = await (await fetcher(`${ERA_FOLDER_URL}${file}`)).json();
      const labels: MapStateLabel[] = [];
      for (const feature of data.features ?? []) {
        const props = feature.properties ?? {};
        const name = String(props.name_en ?? props.name ?? props.NAME ?? '').trim();
        if (!name) continue;
        let lon = Number(props.label_x ?? props.longitude ?? NaN);
        let lat = Number(props.label_y ?? props.latitude ?? NaN);
        if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
          if (!feature.geometry) continue;
          [lon, lat] = geoCentroid(feature);
        }
        labels.push({
          name,
          lon: Math.round(lon * 100) / 100,
          lat: Math.round(lat * 100) / 100,
          rank: Number(props.labelrank ?? props.LABELRANK ?? 5),
          country: String(props.adm0_a3 ?? props.admin ?? props.ADM0_A3 ?? ''),
          ...(Array.isArray(props.bbox) && props.bbox.length === 4 ? { bbox: props.bbox.map(Number) as [number, number, number, number] } : {}),
        });
      }
      return { labels, note: `State and province names from ${file} (${labels.length}).` };
    } catch {
      return { labels: [], note: 'The states file in the geojson folder could not be read.' };
    }
  })();
  return stateCache;
}

/**
 * State and province border lines from the geojson folder: a file whose name says admin 1 (or states,
 * provinces) and lines, such as Natural Earth's ne_10m_admin_1_states_provinces_lines.geojson. Each line
 * comes back flat (longitude, latitude, longitude, latitude...), rounded to about a hundred metres.
 */
let stateLineCache: Promise<{ lines: number[][]; note: string | null }> | null = null;
export function loadStateLines(fetcher: typeof fetch = fetch): Promise<{ lines: number[][]; note: string | null }> {
  stateLineCache ??= (async () => {
    try {
      const response = await fetcher(`${ERA_FOLDER_URL}index.json`);
      if (!response.ok) return { lines: [], note: null };
      const files = (await response.json()) as string[];
      const file = files.find((name) => /(admin_?1|states|provinces).*lines?\.(geo)?json$/i.test(name));
      if (!file) return { lines: [], note: null };
      const data = await (await fetcher(`${ERA_FOLDER_URL}${file}`)).json();
      const lines: number[][] = [];
      const add = (coords: unknown) => {
        if (!Array.isArray(coords) || coords.length < 2) return;
        const flat: number[] = [];
        for (const point of coords as number[][]) {
          const lon = Math.round(Number(point[0]) * 1000) / 1000;
          const lat = Math.round(Number(point[1]) * 1000) / 1000;
          if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
          if (flat.length && flat[flat.length - 2] === lon && flat[flat.length - 1] === lat) continue;
          flat.push(lon, lat);
        }
        if (flat.length >= 4) lines.push(flat);
      };
      for (const feature of data.features ?? []) {
        const geometry = feature.geometry;
        if (!geometry) continue;
        if (geometry.type === 'LineString') add(geometry.coordinates);
        else if (geometry.type === 'MultiLineString') for (const part of geometry.coordinates ?? []) add(part);
      }
      return { lines, note: `State and province borders from ${file} (${lines.length} lines).` };
    } catch {
      return { lines: [], note: 'The state borders file in the geojson folder could not be read.' };
    }
  })();
  return stateLineCache;
}

/**
 * Every state's and province's own shape, from the states shapes file in the geojson folder
 * (ne_10m_admin_1_states_provinces_shapes.geojson, made by scripts/state_lines.py), for beats that draw a
 * state: a district's border on a map ("outline Sirte"), or Alaska beside Libya ("compare").
 */
let stateShapeCache: Promise<{ shapes: MapStateShape[]; note: string | null }> | null = null;
export function loadStateShapes(fetcher: typeof fetch = fetch): Promise<{ shapes: MapStateShape[]; note: string | null }> {
  stateShapeCache ??= (async () => {
    try {
      const response = await fetcher(`${ERA_FOLDER_URL}index.json`);
      if (!response.ok) return { shapes: [], note: null };
      const files = (await response.json()) as string[];
      const file = files.find((name) => /(admin_?1|states|provinces).*shapes?\.(geo)?json$/i.test(name));
      if (!file) return { shapes: [], note: 'No states shapes file in the geojson folder: run scripts/state_lines.py on the Natural Earth states zip.' };
      const data = await (await fetcher(`${ERA_FOLDER_URL}${file}`)).json();
      const shapes: MapStateShape[] = [];
      for (const feature of data.features ?? []) {
        const geometry = feature.geometry;
        const props = feature.properties ?? {};
        if (!geometry) continue;
        const polygons: number[][][][] = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.type === 'MultiPolygon' ? geometry.coordinates : [];
        if (!polygons.length) continue;
        shapes.push({ name: String(props.name ?? ''), nameEn: String(props.name_en ?? props.name ?? ''), country: String(props.adm0_a3 ?? ''), polygons });
      }
      return { shapes, note: null };
    } catch {
      return { shapes: [], note: 'The states shapes file in the geojson folder could not be read.' };
    }
  })();
  return stateShapeCache;
}
