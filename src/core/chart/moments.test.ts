import { describe, expect, it } from 'vitest';
import { SAMPLE_BAR_PROJECT, SAMPLE_LINE_PROJECT } from '../project';
import { parseProject } from '../schema';
import type { ChartDataset, ChartProject } from '../types';
import {
  CHART_PALETTES,
  colorsByCategory,
  defaultChartLook,
  lookColor,
  lookWithPalette,
} from './look';
import {
  activeMomentAt,
  arrowLayout,
  handDrawnEllipse,
  isMomentTarget,
  momentLabel,
  momentScriptFromMoments,
  momentStateAt,
  momentTarget,
  momentZoomTransform,
  newChartMoment,
  parseMomentScript,
} from './moments';

const dataset: ChartDataset = {
  categories: ['2006', '2007', '2008', '2009', '2010', '2011', 'Q1 2012'],
  series: [
    { name: 'United States', values: [13.8, 14.5, 14.7, 14.4, 15, 15.5, 16] },
    { name: 'China', values: [2.8, 3.6, 4.6, 5.1, 6.1, 7.6, 8] },
  ],
  unit: '$tn',
  source: { kind: 'pasted', label: 'test' },
};

describe('chart look', () => {
  it('ships distinct, valid palettes', () => {
    expect(CHART_PALETTES.length).toBeGreaterThanOrEqual(5);
    for (const palette of CHART_PALETTES) {
      expect(palette.colors.length).toBeGreaterThanOrEqual(6);
      expect(new Set(palette.colors).size).toBe(palette.colors.length);
      for (const color of [...palette.colors, palette.accent, palette.background]) expect(color).toMatch(/^#[0-9A-F]{6}$/i);
    }
  });

  it('gives each bar its own colour when there is one series, and each series otherwise', () => {
    const look = defaultChartLook();
    expect(colorsByCategory(look, 'bar', 1)).toBe(true);
    expect(colorsByCategory(look, 'bar', 3)).toBe(false);
    expect(colorsByCategory({ colorBy: 'category' }, 'bar', 3)).toBe(true);
    expect(colorsByCategory({ colorBy: 'series' }, 'bar', 1)).toBe(false);
    expect(colorsByCategory(look, 'pie', 1)).toBe(true);
    expect(colorsByCategory({ colorBy: 'category' }, 'line', 1)).toBe(false);
  });

  it('repeats colours past the end of the list and keeps finish settings across palettes', () => {
    const look = { ...defaultChartLook(), lineWidth: 9 };
    expect(lookColor(look, look.colors.length)).toBe(look.colors[0]);
    const next = lookWithPalette(look, CHART_PALETTES[1]);
    expect(next.lineWidth).toBe(9);
    expect(next.colors).toEqual(CHART_PALETTES[1].colors);
    expect(next.accentColor).toBe(CHART_PALETTES[1].accent);
  });

  it('fills in the look and moments for older chart projects', () => {
    const raw = JSON.parse(JSON.stringify(SAMPLE_LINE_PROJECT));
    delete raw.content.look;
    delete raw.content.moments;
    const result = parseProject(raw);
    if (!result.ok) throw new Error(result.problems.join('; '));
    const project = result.project as ChartProject;
    expect(project.content.look).toEqual(defaultChartLook());
    expect(project.content.moments).toEqual([]);
    expect((SAMPLE_BAR_PROJECT as ChartProject).content.look?.paletteId).toBe('marginal');
  });
});

describe('chart moments', () => {
  it('draws on, holds and lets go', () => {
    const moment = newChartMoment({ at: 2, until: 5, drawSeconds: 1, fadeSeconds: 0.5 });
    expect(momentStateAt(moment, 59, 30).presence).toBe(0);
    const drawing = momentStateAt(moment, 75, 30);
    expect(drawing.draw).toBeGreaterThan(0.5);
    expect(drawing.draw).toBeLessThan(1);
    const held = momentStateAt(moment, 120, 30);
    expect(held).toEqual({ presence: 1, draw: 1, label: 1 });
    const letting = momentStateAt(moment, 146, 30);
    expect(letting.presence).toBeGreaterThan(0);
    expect(letting.presence).toBeLessThan(1);
    expect(momentStateAt(moment, 151, 30).presence).toBe(0);
    expect(momentStateAt({ ...moment, until: null }, 3000, 30).presence).toBe(1);
    expect(momentStateAt({ ...moment, enabled: false }, 120, 30).presence).toBe(0);
  });

  it('picks the moment that is most on', () => {
    const a = newChartMoment({ at: 1, until: 3 });
    const b = newChartMoment({ at: 2.5, until: 6 });
    expect(activeMomentAt([a, b], 60, 30)?.moment.id).toBe(a.id);
    expect(activeMomentAt([a, b], 120, 30)?.moment.id).toBe(b.id);
    expect(activeMomentAt([a, b], 600, 30)).toBeNull();
  });

  it('finds its category and series, case-insensitively, and periods in either order', () => {
    const target = momentTarget(newChartMoment({ category: '2009', series: 'china' }), dataset, 'line');
    expect(target).toEqual({ categoryIndex: 3, categoryEndIndex: 3, seriesIndex: 1 });
    const period = momentTarget(newChartMoment({ kind: 'period', category: '2010', categoryEnd: '2007' }), dataset, 'bar');
    expect(period).toEqual({ categoryIndex: 1, categoryEndIndex: 4, seriesIndex: -1 });
    expect(isMomentTarget(period!, 2, 0)).toBe(true);
    expect(isMomentTarget(period!, 5, 0)).toBe(false);
    expect(momentTarget(newChartMoment({ category: '1999' }), dataset, 'line')).toBeNull();
    // A line moment with no series points at the first line.
    expect(momentTarget(newChartMoment({ category: '2008' }), dataset, 'line')?.seriesIndex).toBe(0);
  });

  it('fills label placeholders', () => {
    expect(momentLabel('{series} hit {value} in {category}', { value: '5.1', category: '2009', series: 'China' })).toBe('China hit 5.1 in 2009');
  });

  it('draws a closed-looking loop and an arrow that ends at the target', () => {
    const loop = handDrawnEllipse(500, 400, 60, 40, 3);
    expect(loop.startsWith('M')).toBe(true);
    expect(loop.split('L').length).toBeGreaterThan(60);
    const plot = { x: 180, y: 240, width: 1420, height: 700 };
    const arrow = arrowLayout({ x: 900, y: 600, width: 16, height: 16 }, plot, 'auto');
    expect(arrow.path).toMatch(/^M[\d.-]+,[\d.-]+ Q/);
    const end = arrow.path.split(' ').pop()!.split(',').map(Number);
    expect(Math.abs(end[0] - 908)).toBeLessThan(1);
    expect(end[1]).toBeLessThan(600);
    // Near the bottom edge the label is kept on screen.
    const low = arrowLayout({ x: 900, y: 920, width: 16, height: 16 }, plot, 'below');
    expect(low.labelY).toBeLessThan(plot.y + plot.height + 140);
  });

  it('zooms by sliding the target towards the middle', () => {
    expect(momentZoomTransform({ x: 100, y: 100 }, { x: 500, y: 500 }, 1, 1)).toBe('');
    expect(momentZoomTransform({ x: 100, y: 100 }, { x: 500, y: 500 }, 2, 0)).toBe('');
    expect(momentZoomTransform({ x: 100, y: 100 }, { x: 500, y: 500 }, 2, 1)).toBe(
      'translate(500.00 500.00) scale(2.0000) translate(-100.00 -100.00)',
    );
  });
});

describe('moment lines', () => {
  it('reads circles, arrows, highlights and periods with their settings', () => {
    const { moments, problems } = parseMomentScript(
      [
        '0:03 circle 2008 | The crash',
        '0:08-0:12 arrow 2010 China | {series}: {value} | zoom 1.5 | below',
        '0:14 period 2009 to 2011 | Recovery | dim 30',
        '0:20 highlight Q1 2012 United States | Today',
        '0:25 sparkle 2008',
        '0:30 circle 1999',
      ].join('\n'),
      dataset,
    );
    expect(problems).toEqual([
      'Line 5: "sparkle 2008" does not start with a category in the data (2006, 2007, 2008, 2009, 2010, 2011…).',
      'Line 6: "1999" does not start with a category in the data (2006, 2007, 2008, 2009, 2010, 2011…).',
    ]);
    expect(moments.map((moment) => moment.kind)).toEqual(['circle', 'arrow', 'period', 'highlight']);
    expect(moments[0]).toMatchObject({ category: '2008', text: 'The crash', at: 3 });
    // No end time: it holds for four seconds, or lets go just before the next moment.
    expect(moments[0].until).toBe(7);
    expect(moments[1]).toMatchObject({ series: 'China', until: 12, zoom: 1.5, labelSide: 'below' });
    expect(moments[2]).toMatchObject({ category: '2009', categoryEnd: '2011', dimOthers: 0.3 });
    expect(moments[3]).toMatchObject({ category: 'Q1 2012', series: 'United States', until: 24 });
    expect(moments[2].until).toBeCloseTo(18, 5);
  });

  it('writes moments back as lines that read the same', () => {
    const { moments } = parseMomentScript('0:03 circle 2008 | The crash\n0:09 period 2009 to 2011 | Recovery | zoom 1.4', dataset);
    const again = parseMomentScript(momentScriptFromMoments(moments), dataset);
    expect(again.problems).toEqual([]);
    expect(again.moments.map(({ id: _id, ...rest }) => rest)).toEqual(moments.map(({ id: _id, ...rest }) => rest));
  });
});
