import { describe, expect, it } from 'vitest';
import { deserializeProject, projectFileName, serializeProject } from './persist';
import { SCHEMA_VERSION, type Project } from './types';
import {
  SAMPLE_ARTICLE_PROJECT,
  SAMPLE_BAR_PROJECT,
  SAMPLE_CHART_PROJECT,
  SAMPLE_PIE_PROJECT,
  SAMPLE_PICTURE_PROJECT,
  SAMPLE_TEXT_CARD_PROJECT,
} from './project';

const SAMPLES: Project[] = [
  SAMPLE_CHART_PROJECT,
  SAMPLE_BAR_PROJECT,
  SAMPLE_PIE_PROJECT,
  SAMPLE_TEXT_CARD_PROJECT,
  SAMPLE_PICTURE_PROJECT,
  SAMPLE_ARTICLE_PROJECT,
];

describe('serializeProject', () => {
  it('writes pretty JSON stamped with the current schema version', () => {
    const result = serializeProject(SAMPLE_CHART_PROJECT);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.text).toContain('\n');
      expect(JSON.parse(result.text).schemaVersion).toBe(SCHEMA_VERSION);
    }
  });
});

describe('deserializeProject', () => {
  it('round-trips every sample project losslessly', () => {
    for (const sample of SAMPLES) {
      const serialized = serializeProject(sample);
      expect(serialized.ok).toBe(true);
      if (!serialized.ok) continue;
      const result = deserializeProject(serialized.text);
      expect(result.ok).toBe(true);
      if (!result.ok) continue;
      expect(result.project).toEqual(sample);
      expect(result.migratedFrom).toBeNull();
    }
  });

  it('rejects text that is not JSON', () => {
    const result = deserializeProject('{ not json');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problems[0]).toContain('not valid JSON');
  });

  it('rejects JSON that is not a project', () => {
    const result = deserializeProject(JSON.stringify({ hello: 'world' }));
    expect(result.ok).toBe(false);
  });

  it('rejects a project with the wrong composition type for its fields', () => {
    const broken = JSON.parse(JSON.stringify(SAMPLE_CHART_PROJECT)) as Record<string, unknown>;
    broken.compositionType = 'picture';
    const result = deserializeProject(JSON.stringify(broken));
    expect(result.ok).toBe(false);
  });

  it('rejects a file from a newer schema version', () => {
    const future = { ...JSON.parse(JSON.stringify(SAMPLE_CHART_PROJECT)), schemaVersion: SCHEMA_VERSION + 1 };
    const result = deserializeProject(JSON.stringify(future));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problems[0]).toContain('newer');
  });

  it('reports migration problems from the file itself', () => {
    const versionless = JSON.parse(JSON.stringify(SAMPLE_CHART_PROJECT)) as Record<string, unknown>;
    delete versionless.schemaVersion;
    const result = deserializeProject(JSON.stringify(versionless));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problems[0]).toContain('schemaVersion');
  });

  it('opens a project wrapped in a { project } envelope, like the sample files', () => {
    const result = deserializeProject(JSON.stringify({ project: SAMPLE_PICTURE_PROJECT }));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.project).toEqual(SAMPLE_PICTURE_PROJECT);
  });

  it('applies migrations to a wrapped file after unwrapping it', () => {
    const future = { ...JSON.parse(JSON.stringify(SAMPLE_ARTICLE_PROJECT)), schemaVersion: SCHEMA_VERSION + 1 };
    const result = deserializeProject(JSON.stringify({ project: future }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problems[0]).toContain('newer');
  });
});

describe('projectFileName', () => {
  it('slugs the project name into a stable file name', () => {
    expect(projectFileName({ ...SAMPLE_CHART_PROJECT, name: 'Q3 Inflation Brief' })).toBe(
      'q3-inflation-brief.automation.json',
    );
  });

  it('falls back to a placeholder when the name is unusable', () => {
    expect(projectFileName({ ...SAMPLE_CHART_PROJECT, name: '///' })).toBe('project.automation.json');
  });
});
