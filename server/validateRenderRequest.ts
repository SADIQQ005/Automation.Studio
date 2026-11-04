import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseProject } from '../src/core/schema';
import { joinOutputPath, validateFilename, validateOutputDirectory } from '../src/core/utils';
import { COMPOSITION_LABEL, MODULE_PHASE } from '../src/core/types';
import type { CompositionType, Project } from '../src/core/types';

export type RenderRequestValidation =
  | { ok: true; project: Project; outputLocation: string }
  | { ok: false; error: string };

const RENDERABLE_TYPES: CompositionType[] = [
  'chart',
  'text-card',
  'picture',
  'article',
  'timeline',
  'map',
  'vintage',
  'motion',
  'screenshot',
  'matchcut',
];

export function validateRenderRequest(input: unknown, projectRoot: string): RenderRequestValidation {
  if (input === null || typeof input !== 'object' || !('project' in input)) {
    return { ok: false, error: 'Send the project as JSON under a "project" key.' };
  }

  const parsed = parseProject((input as { project: unknown }).project);
  if (!parsed.ok) {
    return {
      ok: false,
      error: `This project cannot be rendered: ${parsed.problems.join('; ')}`,
    };
  }

  const { compositionType } = parsed.project;
  if (!RENDERABLE_TYPES.includes(compositionType)) {
    return {
      ok: false,
      error: `${COMPOSITION_LABEL[compositionType]} has no renderable composition yet; it arrives with Phase ${MODULE_PHASE[compositionType]}.`,
    };
  }

  const { exportSettings } = parsed.project;
  const filenameProblem = validateFilename(exportSettings.filename);
  if (filenameProblem !== null) return { ok: false, error: filenameProblem };

  const directoryProblem = validateOutputDirectory(exportSettings.outputDirectory);
  if (directoryProblem !== null) return { ok: false, error: directoryProblem };

  // "~/Downloads/…" means the user's home folder on this computer.
  const directory = exportSettings.outputDirectory.trim().replace(/^~(?=\/)/, os.homedir());
  const joined = joinOutputPath(directory, exportSettings.filename);
  const outputLocation = path.resolve(projectRoot, joined);

  if (outputLocation === path.resolve(projectRoot)) {
    return { ok: false, error: 'The output path resolves to a directory, not a file.' };
  }
  if (fs.existsSync(outputLocation) && fs.statSync(outputLocation).isDirectory()) {
    return { ok: false, error: 'A directory already exists at the output path. Choose another name.' };
  }

  return { ok: true, project: parsed.project, outputLocation };
}
