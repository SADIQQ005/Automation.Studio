import { describe, expect, it } from 'vitest';
import { formatIssues, parseChartContent, parseProject, parseTimeline } from './schema';
import { SAMPLE_PROJECTS, SAMPLE_TIMELINE_PROJECT } from './project';
import barSample from '../../samples/projects/sample-bar-chart.json';
import lineSample from '../../samples/projects/sample-line-chart.json';
import pieSample from '../../samples/projects/sample-pie-chart.json';
import timelineSample from '../../samples/projects/sample-timeline.json';
import type { ChartType } from './types';

const samples: Record<string, unknown> = {
  line: lineSample,
  bar: barSample,
  pie: pieSample,
};

describe('sample project files', () => {
  it('are wrapped in a props object with the project under "project"', () => {
    for (const sample of Object.values(samples)) {
      expect(sample).toHaveProperty('project');
    }
  });

  it('validate against the project schema', () => {
    for (const [name, sample] of Object.entries(samples)) {
      const result = parseProject((sample as { project: unknown }).project);
      if (!result.ok) {
        throw new Error(`${name} sample failed: ${result.problems.join('; ')}`);
      }
      expect(result.ok).toBe(true);
    }
  });

  it('are re-exported by the project module for every chart type', () => {
    for (const chartType of Object.keys(samples) as ChartType[]) {
      expect(SAMPLE_PROJECTS[chartType].content.chartType).toBe(chartType);
    }
  });

  it('carry a provenance label and a raw input the parser can read', () => {
    for (const chartType of Object.keys(samples) as ChartType[]) {
      const project = SAMPLE_PROJECTS[chartType];
      expect(project.content.dataset.source.label.length).toBeGreaterThan(0);
      expect(project.content.rawInput.trim().length).toBeGreaterThan(0);
    }
  });
});

describe('parseProject', () => {
  it('rejects an unknown composition type', () => {
    const result = parseProject({ ...SAMPLE_PROJECTS.line, compositionType: 'screenshot' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.problems.join(' ')).toContain('compositionType');
    }
  });

  it('rejects a project with a missing required field', () => {
    const { canvas, ...rest } = SAMPLE_PROJECTS.line;
    expect(canvas.width).toBe(1920);
    const result = parseProject(rest);
    expect(result.ok).toBe(false);
  });

  it('reports readable location strings', () => {
    const result = parseProject({ ...SAMPLE_PROJECTS.line, canvas: { width: 'wide' } });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.problems.some((problem) => problem.startsWith('canvas.'))).toBe(true);
    }
  });

  it('leaves the moving background undecided when the project does not say', () => {
    const { movingTexture: _ignored, ...background } = SAMPLE_PROJECTS.line.background;
    const result = parseProject({ ...SAMPLE_PROJECTS.line, background });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.project.background.movingTexture).toBeUndefined();
  });

  it('fills in the moving texture defaults', () => {
    const result = parseProject({
      ...SAMPLE_PROJECTS.line,
      background: { ...SAMPLE_PROJECTS.line.background, movingTexture: true },
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.project.background.movingTexture).toBe(true);
      expect(result.project.background.movingTextureStyle).toBe('dotted-motion');
      expect(result.project.background.movingTextureOpacity).toBe(30);
      expect(result.project.background.movingTextureSpeed).toBe(30);
    }
  });

  it('accepts the bundled image textures', () => {
    for (const textureStyle of ['dust-paper', 'paper-sheet'] as const) {
      const result = parseProject({
        ...SAMPLE_PROJECTS.line,
        background: { ...SAMPLE_PROJECTS.line.background, textureStyle },
      });
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.project.background.textureStyle).toBe(textureStyle);
    }
  });
});

describe('parseChartContent', () => {
  it('accepts the sample chart content', () => {
    const result = parseChartContent(SAMPLE_PROJECTS.line.content);
    expect(result.ok).toBe(true);
  });

  it('rejects an unknown chart type', () => {
    const result = parseChartContent({ ...SAMPLE_PROJECTS.line.content, chartType: 'donut' });
    expect(result.ok).toBe(false);
  });

  it('fills pie total defaults when the field is missing', () => {
    const result = parseChartContent(SAMPLE_PROJECTS.line.content);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.content.pieTotal).toEqual({
        enabled: true,
        label: 'TOTAL',
        color: null,
        labelColor: null,
        fontFamily: '',
        fontSize: 96,
        fontWeight: 800,
        labelSize: 30,
        labelWeight: 600,
      });
    }
  });
});

describe('the timeline project', () => {
  it('validates the sample timeline file', () => {
    const result = parseProject((timelineSample as { project: unknown }).project);
    if (!result.ok) {
      throw new Error(`timeline sample failed: ${result.problems.join('; ')}`);
    }
    expect(result.ok).toBe(true);
  });

  it('keeps the entries, the start year and the stop year of the sample', () => {
    expect(SAMPLE_TIMELINE_PROJECT.compositionType).toBe('timeline');
    expect(SAMPLE_TIMELINE_PROJECT.content.entries.length).toBeGreaterThan(1);
    expect(
      SAMPLE_TIMELINE_PROJECT.content.entries.some(
        (entry) => entry.id === SAMPLE_TIMELINE_PROJECT.content.startEntryId,
      ),
    ).toBe(true);
    expect(
      SAMPLE_TIMELINE_PROJECT.content.entries.some(
        (entry) => entry.id === SAMPLE_TIMELINE_PROJECT.content.stopEntryId,
      ),
    ).toBe(true);
  });

  it('fills in the colour overrides when they are missing', () => {
    const result = parseTimeline({
      content: {
        title: 'A title',
        subtitle: 'A subtitle',
        entries: [{ id: 'year-1', label: '1999' }],
      },
      animation: {
        startFrame: 0,
        durationInFrames: 30,
        easing: 'linear',
        holdFrames: 0,
      },
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.content.yearSpacing).toBe(420);
      expect(result.content.startEntryId).toBeNull();
      expect(result.content.stopEntryId).toBeNull();
      expect(result.content.colors.bar).toBeNull();
    }
  });

  it('falls back to the normal scroll speed when none is given', () => {
    const result = parseTimeline({
      content: {
        title: 'A title',
        subtitle: 'A subtitle',
        entries: [{ id: 'year-1', label: '1999' }],
      },
      animation: {
        startFrame: 0,
        durationInFrames: 30,
        easing: 'linear',
        holdFrames: 0,
      },
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.animation.speed).toBe(1);
    }
  });

  it('rejects a timeline with no entries', () => {
    const result = parseTimeline({
      content: { title: 'A', subtitle: 'B', entries: [] },
      animation: { startFrame: 0, durationInFrames: 30, easing: 'linear', holdFrames: 0 },
    });
    expect(result.ok).toBe(false);
  });

  it('rejects a speed outside the range the editor offers', () => {
    const result = parseTimeline({
      content: {
        title: 'A',
        subtitle: 'B',
        entries: [{ id: 'year-1', label: '1999' }],
      },
      animation: {
        startFrame: 0,
        durationInFrames: 30,
        easing: 'linear',
        holdFrames: 0,
        speed: 12,
      },
    });
    expect(result.ok).toBe(false);
  });
});

describe('formatIssues', () => {
  it('prefixes messages with their path', () => {
    const result = parseChartContent({ chartType: 'line' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.problems.length).toBeGreaterThan(0);
      expect(result.problems.every((problem) => problem.includes(':'))).toBe(true);
    }
  });

  it('is exported for reuse in the UI', () => {
    expect(typeof formatIssues).toBe('function');
  });
});
