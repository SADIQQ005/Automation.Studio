import { afterAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { validateRenderRequest } from './validateRenderRequest';
import lineSample from '../samples/projects/sample-line-chart.json';
import textSample from '../samples/projects/sample-text-card.json';
import pictureSample from '../samples/projects/sample-picture.json';
import articleSample from '../samples/projects/sample-article.json';
import timelineSample from '../samples/projects/sample-timeline.json';
import mapSample from '../samples/projects/sample-map.json';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'render-request-'));
const project = JSON.parse(
  JSON.stringify(lineSample.project),
) as (typeof lineSample)['project'];

const camera = {
  start: { frame: 0, zoom: 1, focusX: 0.5, focusY: 0.5 },
  end: { frame: 60, zoom: 1.2, focusX: 0.5, focusY: 0.5 },
  intermediates: [],
  easing: 'ease-in-out-cubic',
  clampToBounds: true,
};

const pendingArticleSample = (): unknown => ({
  project: {
    ...project,
    id: 'sample-article',
    compositionType: 'article',
    content: {
      layoutMode: 'source-image',
      assetId: null,
      camera,
      annotations: [],
      sourceText: '',
    },
    animation: {
      preset: 'push-in',
      startFrame: 0,
      durationInFrames: 90,
      easing: 'ease-in-out-cubic',
      holdFrames: 30,
    },
  },
});

const withExport = (patch: Partial<typeof project.exportSettings>): unknown => ({
  project: { ...project, exportSettings: { ...project.exportSettings, ...patch } },
});

afterAll(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe('validateRenderRequest', () => {
  it('rejects a body without a project key', () => {
    const result = validateRenderRequest({}, root);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('project');
  });

  it('rejects a null body', () => {
    expect(validateRenderRequest(null, root).ok).toBe(false);
  });

  it('rejects a project that fails the schema', () => {
    const result = validateRenderRequest({ project: { compositionType: 'chart' } }, root);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('cannot be rendered');
  });

  it('accepts the sample project and resolves a project-relative output path', () => {
    const result = validateRenderRequest({ project }, root);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.outputLocation).toBe(path.join(root, 'out', 'sample-line-chart.mp4'));
    }
  });

  it('accepts the timeline and map sample projects', () => {
    const timeline = validateRenderRequest({ project: timelineSample.project }, root);
    expect(timeline.ok).toBe(true);
    const map = validateRenderRequest({ project: mapSample.project }, root);
    expect(map.ok).toBe(true);
    if (map.ok) expect(map.outputLocation).toBe(path.join(root, 'out', 'sample-map.mp4'));
  });

  it('accepts the text card sample project', () => {
    const result = validateRenderRequest({ project: textSample.project }, root);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.outputLocation).toBe(path.join(root, 'out', 'sample-text-card.mp4'));
    }
  });

  it('accepts the article sample project', () => {
    const result = validateRenderRequest({ project: articleSample.project }, root);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.outputLocation).toBe(path.join(root, 'out', 'sample-article.mp4'));
    }
  });

  it('accepts the picture sample project', () => {
    const result = validateRenderRequest({ project: pictureSample.project }, root);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.outputLocation).toBe(path.join(root, 'out', 'sample-picture.mp4'));
    }
  });

  it('keeps an absolute output directory absolute', () => {
    const target = path.join(root, 'absolute');
    const result = validateRenderRequest(withExport({ outputDirectory: target }), root);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.outputLocation).toBe(path.join(target, 'sample-line-chart.mp4'));
    }
  });

  it('rejects a filename without the .mp4 extension', () => {
    const result = validateRenderRequest(withExport({ filename: 'clip.mov' }), root);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('.mp4');
  });

  it('rejects a filename containing a path separator', () => {
    expect(validateRenderRequest(withExport({ filename: 'nested/clip.mp4' }), root).ok).toBe(false);
  });

  it('rejects a bare relative output directory', () => {
    expect(validateRenderRequest(withExport({ outputDirectory: 'out' }), root).ok).toBe(false);
  });

  it('rejects a traversal in the output directory', () => {
    expect(validateRenderRequest(withExport({ outputDirectory: '../../etc' }), root).ok).toBe(false);
    expect(validateRenderRequest(withExport({ outputDirectory: './out/../..' }), root).ok).toBe(false);
  });

  it('rejects an output path where a directory already exists', () => {
    const collide = path.join(root, 'collide');
    fs.mkdirSync(path.join(collide, 'sample-line-chart.mp4'), { recursive: true });
    const result = validateRenderRequest(withExport({ outputDirectory: collide }), root);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('directory');
  });
});
