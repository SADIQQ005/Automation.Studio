import { migrateProjectInput, MIGRATIONS, type MigrationMap } from './migrate';
import { parseProject } from './schema';
import { clearMapSample, upgradeLook } from './lookUpgrade';
import { SCHEMA_VERSION, type Project } from './types';

export type SerializeResult =
  | { ok: true; text: string }
  | { ok: false; problem: string };

export type DeserializeResult =
  | { ok: true; project: Project; migratedFrom: number | null }
  | { ok: false; problems: string[] };

export function serializeProject(project: Project): SerializeResult {
  try {
    const text = JSON.stringify({ ...project, schemaVersion: SCHEMA_VERSION }, null, 2);
    return { ok: true, text };
  } catch (error) {
    return {
      ok: false,
      problem: `The project could not be written as JSON: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

export function deserializeProject(
  text: string,
  migrations: MigrationMap = MIGRATIONS,
): DeserializeResult {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(text);
  } catch (error) {
    return {
      ok: false,
      problems: [
        `The file is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
      ],
    };
  }
  const input =
    parsedJson !== null &&
    typeof parsedJson === 'object' &&
    'project' in parsedJson &&
    !('compositionType' in parsedJson)
      ? (parsedJson as { project: unknown }).project
      : parsedJson;
  const migrated = migrateProjectInput(input, migrations);
  if (!migrated.ok) {
    return { ok: false, problems: [migrated.problem] };
  }
  const parsed = parseProject(migrated.raw);
  if (!parsed.ok) {
    return { ok: false, problems: parsed.problems };
  }
  return { ok: true, project: parsed.project, migratedFrom: migrated.migratedFrom };
}

const SLUG = /[^a-z0-9]+/gi;

export function projectFileName(project: Project): string {
  const slug =
    project.name
      .replace(SLUG, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase()
      .slice(0, 60) || 'project';
  return `${slug}.automation.json`;
}

export function downloadProjectFile(project: Project): SerializeResult {
  const serialized = serializeProject(project);
  if (!serialized.ok) return serialized;
  const blob = new Blob([serialized.text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = projectFileName(project);
  anchor.click();
  URL.revokeObjectURL(url);
  return serialized;
}

const WORKSPACE_KEY = 'automation-studio.workspace.v1';

export interface PersistedWorkspace {
  view: string;
  module: string;
  chart: Project | null;
  textCard: Project | null;
  picture: Project | null;
  article: Project | null;
  timeline: Project | null;
  map: Project | null;
  vintage: Project | null;
  motion?: Project | null;
  screenshot?: Project | null;
  matchcut?: Project | null;
}

export function saveWorkspace(workspace: PersistedWorkspace): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      WORKSPACE_KEY,
      JSON.stringify({ version: SCHEMA_VERSION, ...workspace }),
    );
  } catch {
    // Storage can be unavailable or full (e.g. large embedded images); keep working in memory.
  }
}

export function loadWorkspace(): PersistedWorkspace | null {
  if (typeof window === 'undefined') return null;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(WORKSPACE_KEY);
  } catch {
    return null;
  }
  if (raw === null) return null;

  let parsed: Record<string, unknown>;
  try {
    const json = JSON.parse(raw);
    if (json === null || typeof json !== 'object') return null;
    parsed = json as Record<string, unknown>;
  } catch {
    return null;
  }

  const readProject = (key: string): Project | null => {
    const value = parsed[key];
    if (value === undefined || value === null) return null;
    try {
      const result = deserializeProject(JSON.stringify(value));
      // Work left open from before the Marginal Notes look reopens in it.
      return result.ok ? clearMapSample(upgradeLook(result.project)) : null;
    } catch {
      return null;
    }
  };

  return {
    view: typeof parsed.view === 'string' ? parsed.view : 'editor',
    module: typeof parsed.module === 'string' ? parsed.module : 'chart',
    chart: readProject('chart'),
    textCard: readProject('textCard'),
    picture: readProject('picture'),
    article: readProject('article'),
    timeline: readProject('timeline'),
    map: readProject('map'),
    vintage: readProject('vintage'),
    motion: readProject('motion'),
    screenshot: readProject('screenshot'),
    matchcut: readProject('matchcut'),
  };
}
