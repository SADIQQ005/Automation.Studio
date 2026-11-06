import type { MapEra, MapStoryStep } from '../types';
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
