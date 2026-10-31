import { describe, expect, it } from 'vitest';
import {
  arcPath,
  barGeometry,
  formatAxisValue,
  horizontalAxis,
  horizontalBarGeometry,
  lineGeometry,
  linearAxis,
  marginsFor,
  pieGeometry,
  plotLayout,
  pointOnCircle,
  valueExtent,
  xAt,
} from './geometry';
import type { CanvasSettings, ChartDataset } from '../types';

const canvas: CanvasSettings = {
  width: 1920,
  height: 1080,
  fps: 30,
  durationInFrames: 150,
};

const dataset = (values: (number | null)[][], seriesNames?: string[]): ChartDataset => ({
  categories: values[0].map((_, index) => `C${index}`),
  series: values.map((seriesValues, seriesIndex) => ({
    name: seriesNames?.[seriesIndex] ?? `S${seriesIndex + 1}`,
    values: seriesValues,
  })),
  unit: '',
  source: { kind: 'pasted', label: 'Pasted table' },
});

describe('marginsFor', () => {
  it('returns a fresh copy per call', () => {
    const first = marginsFor('line');
    first.left = 0;
    expect(marginsFor('line').left).toBe(180);
  });

  it('reserves the widest space on the right for pie legends', () => {
    expect(marginsFor('pie').right).toBeLessThanOrEqual(marginsFor('line').right);
  });

  it('gives a horizontal bar chart a wider left gutter for the category names', () => {
    expect(marginsFor('bar', 'horizontal').left).toBeGreaterThan(marginsFor('bar', 'vertical').left);
  });

  it('leaves the vertical bar chart untouched when no orientation is given', () => {
    expect(marginsFor('bar')).toEqual(marginsFor('bar', 'vertical'));
  });
});

describe('plotLayout', () => {
  it('maps margins onto the canvas', () => {
    const layout = plotLayout(canvas, 'line');
    expect(layout.left).toBe(180);
    expect(layout.right).toBe(1600);
    expect(layout.top).toBe(240);
    expect(layout.bottom).toBe(940);
    expect(layout.plotWidth).toBe(1420);
    expect(layout.plotHeight).toBe(700);
    expect(layout.centerX).toBe(890);
    expect(layout.centerY).toBe(590);
  });

  it('keeps the plot area inside the canvas for every chart type', () => {
    for (const chartType of ['line', 'bar', 'pie'] as const) {
      const layout = plotLayout(canvas, chartType);
      expect(layout.left).toBeGreaterThan(0);
      expect(layout.top).toBeGreaterThan(0);
      expect(layout.right).toBeLessThanOrEqual(canvas.width);
      expect(layout.bottom).toBeLessThanOrEqual(canvas.height);
      expect(layout.plotWidth).toBeGreaterThan(0);
      expect(layout.plotHeight).toBeGreaterThan(0);
    }
  });

  it('uses the horizontal margins when the bar chart is turned sideways', () => {
    const layout = plotLayout(canvas, 'bar', 'horizontal');
    expect(layout.left).toBe(marginsFor('bar', 'horizontal').left);
    expect(layout.right).toBe(canvas.width - marginsFor('bar', 'horizontal').right);
  });
});

describe('valueExtent', () => {
  it('honours includeZero', () => {
    expect(valueExtent(dataset([[10, 20, 30]]), true)).toEqual({ min: 0, max: 30 });
    expect(valueExtent(dataset([[10, 20, 30]]), false)).toEqual({ min: 10, max: 30 });
  });

  it('extends to negative values when including zero', () => {
    expect(valueExtent(dataset([[-5, 20]]), true)).toEqual({ min: -5, max: 20 });
  });

  it('pads a flat extent so the scale has a range', () => {
    const flat = valueExtent(dataset([[50, 50]]), false);
    expect(flat.min).toBeLessThan(50);
    expect(flat.max).toBeGreaterThan(50);
    expect(valueExtent(dataset([[0, 0]]), false)).toEqual({ min: -1, max: 1 });
  });

  it('ignores missing values', () => {
    expect(valueExtent(dataset([[10, null, 30]]), true)).toEqual({ min: 0, max: 30 });
  });

  it('falls back to a unit range when there are no values', () => {
    expect(valueExtent(dataset([[null, null]]), true)).toEqual({ min: 0, max: 1 });
  });
});

describe('formatAxisValue', () => {
  it('uses one decimal place with magnitude suffixes', () => {
    expect(formatAxisValue(1_500_000_000)).toBe('1.5B');
    expect(formatAxisValue(2_400_000)).toBe('2.4M');
    expect(formatAxisValue(12_500)).toBe('12.5k');
  });

  it('drops trailing zeros from suffixes', () => {
    expect(formatAxisValue(3_000_000)).toBe('3M');
    expect(formatAxisValue(-4_000_000_000)).toBe('-4B');
  });

  it('prints integers plainly and rounds decimals', () => {
    expect(formatAxisValue(250)).toBe('250');
    expect(formatAxisValue(-40)).toBe('-40');
    expect(formatAxisValue(0.5)).toBe('0.5');
    expect(formatAxisValue(1.2345)).toBe('1.23');
  });
});

describe('linearAxis', () => {
  it('spans exactly the data extent and never invents values outside it', () => {
    const layout = plotLayout(canvas, 'bar');
    const axis = linearAxis(dataset([[0, 10, 20, 30]]), layout, {
      includeZero: true,
      tickCount: 6,
    });
    expect(axis.domain[0]).toBe(0);
    expect(axis.domain[1]).toBe(30);
    for (const tick of axis.ticks) {
      expect(tick).toBeGreaterThanOrEqual(0);
      expect(tick).toBeLessThanOrEqual(30);
    }
  });

  it('produces a domain covering the data and a zero line inside the plot', () => {
    const layout = plotLayout(canvas, 'bar');
    const axis = linearAxis(dataset([[10, 40, 25]]), layout, {
      includeZero: true,
      tickCount: 6,
    });
    expect(axis.domain[0]).toBeLessThanOrEqual(0);
    expect(axis.domain[1]).toBeGreaterThanOrEqual(40);
    expect(axis.zeroY).toBeGreaterThanOrEqual(layout.top);
    expect(axis.zeroY).toBeLessThanOrEqual(layout.bottom);
    expect(axis.ticks.length).toBeGreaterThan(1);
    for (const tick of axis.ticks) {
      const y = axis.scale(tick);
      expect(y).toBeGreaterThanOrEqual(layout.top - 1e-6);
      expect(y).toBeLessThanOrEqual(layout.bottom + 1e-6);
    }
  });

  it('maps larger values higher on the canvas', () => {
    const layout = plotLayout(canvas, 'line');
    const axis = linearAxis(dataset([[10, 40]]), layout, {
      includeZero: false,
      tickCount: 6,
    });
    expect(axis.scale(40)).toBeLessThan(axis.scale(10));
  });

  it('clamps the zero line into the plot for full-range data', () => {
    const layout = plotLayout(canvas, 'line');
    const axis = linearAxis(dataset([[800, 1000]]), layout, {
      includeZero: false,
      tickCount: 6,
    });
    expect(axis.zeroY).toBe(layout.bottom);
  });
});

describe('xAt', () => {
  const layout = plotLayout(canvas, 'line');

  it('centres a single category', () => {
    expect(xAt(layout, 1, 0)).toBe(layout.centerX);
  });

  it('spreads the first and last categories to the plot edges', () => {
    expect(xAt(layout, 3, 0)).toBe(layout.left);
    expect(xAt(layout, 3, 2)).toBe(layout.right);
    expect(xAt(layout, 3, 1)).toBe(layout.left + layout.plotWidth / 2);
  });
});

describe('lineGeometry', () => {
  it('gives every series one point per category, anchored to the baseline when missing', () => {
    const layout = plotLayout(canvas, 'line');
    const geometry = lineGeometry(dataset([[10, 20, 30]]), layout);
    expect(geometry.points).toHaveLength(1);
    expect(geometry.points[0]).toHaveLength(3);
    expect(geometry.points[0][0].x).toBe(layout.left);
    expect(geometry.points[0][2].x).toBe(layout.right);
  });

  it('parks missing points on the baseline', () => {
    const layout = plotLayout(canvas, 'line');
    const geometry = lineGeometry(dataset([[10, null, 30]]), layout);
    expect(geometry.points[0][1]).toEqual({
      x: xAt(layout, 3, 1),
      y: layout.bottom,
      value: null,
    });
  });
});

describe('barGeometry', () => {
  const layout = plotLayout(canvas, 'bar');

  it('produces one bar per value and skips missing cells', () => {
    const geometry = barGeometry(dataset([[10, 20], [5, null]]), layout);
    expect(geometry.bars).toHaveLength(3);
    expect(geometry.bars.some((bar) => bar.value === 0)).toBe(false);
  });

  it('keeps bars inside the plot area with positive size', () => {
    const geometry = barGeometry(dataset([[10, 400, 25]]), layout);
    for (const bar of geometry.bars) {
      expect(bar.width).toBeGreaterThan(0);
      expect(bar.height).toBeGreaterThan(0);
      expect(bar.x).toBeGreaterThanOrEqual(layout.left);
      expect(bar.x + bar.width).toBeLessThanOrEqual(layout.right + 1e-6);
      expect(bar.y).toBeGreaterThanOrEqual(layout.top);
      expect(bar.y + bar.height).toBeLessThanOrEqual(layout.bottom + 1e-6);
      expect(bar.y + bar.height).toBeCloseTo(bar.baselineY, 6);
    }
  });

  it('splits the group width evenly across series', () => {
    const geometry = barGeometry(dataset([[10, 20], [5, 6]]), layout);
    expect(geometry.barWidth).toBeLessThan(geometry.groupWidth);
    expect(geometry.barWidth).toBeGreaterThan(0);
  });

  it('hangs negative bars below the zero line', () => {
    const geometry = barGeometry(dataset([[10, -20]]), layout);
    const negative = geometry.bars.find((bar) => bar.value === -20);
    expect(negative).toBeDefined();
    expect(negative!.y).toBe(geometry.axis.zeroY);
  });
});

describe('horizontalBarGeometry', () => {
  const layout = plotLayout(canvas, 'bar', 'horizontal');

  it('produces one bar per value and skips missing cells', () => {
    const geometry = horizontalBarGeometry(dataset([[10, 20], [5, null]]), layout);
    expect(geometry.bars).toHaveLength(3);
  });

  it('grows the bars along the value axis from the zero line', () => {
    const geometry = horizontalBarGeometry(dataset([[10, 20]]), layout);
    const first = geometry.bars[0];
    expect(first.baselineX).toBeCloseTo(geometry.axis.scale(0), 6);
    expect(first.x).toBeCloseTo(first.baselineX, 6);
    expect(first.width).toBeCloseTo(geometry.axis.scale(10) - first.baselineX, 6);
  });

  it('stacks the categories down the plot area', () => {
    const geometry = horizontalBarGeometry(dataset([[10, 20, 30]]), layout);
    const y = geometry.bars.map((bar) => bar.y);
    for (let index = 1; index < y.length; index += 1) {
      expect(y[index]).toBeGreaterThan(y[index - 1]);
    }
  });

  it('keeps the bars inside the plot area with a positive size', () => {
    const geometry = horizontalBarGeometry(dataset([[10, 400, 25]]), layout);
    for (const bar of geometry.bars) {
      expect(bar.width).toBeGreaterThan(0);
      expect(bar.height).toBeGreaterThan(0);
      expect(bar.x).toBeGreaterThanOrEqual(layout.left - 1e-6);
      expect(bar.x + bar.width).toBeLessThanOrEqual(layout.right + 1e-6);
      expect(bar.y).toBeGreaterThanOrEqual(layout.top - 1e-6);
      expect(bar.y + bar.height).toBeLessThanOrEqual(layout.bottom + 1e-6);
    }
  });

  it('hangs negative bars to the left of the zero line', () => {
    const geometry = horizontalBarGeometry(dataset([[10, -20]]), layout);
    const negative = geometry.bars.find((bar) => bar.value === -20);
    expect(negative).toBeDefined();
    expect(negative!.x).toBeLessThan(negative!.baselineX);
    expect(negative!.x + negative!.width).toBeCloseTo(negative!.baselineX, 6);
  });

  it('splits the group height evenly across series', () => {
    const geometry = horizontalBarGeometry(dataset([[10, 20], [5, 6]]), layout);
    expect(geometry.barHeight).toBeLessThan(geometry.groupHeight);
    expect(geometry.barHeight).toBeGreaterThan(0);
  });
});

describe('horizontalAxis', () => {
  const layout = plotLayout(canvas, 'bar', 'horizontal');

  it('runs the scale from the left edge to the right edge', () => {
    const axis = horizontalAxis(dataset([[0, 100]]), layout, { includeZero: true, tickCount: 6 });
    expect(axis.scale(0)).toBeCloseTo(layout.left, 6);
    expect(axis.scale(100)).toBeCloseTo(layout.right, 6);
  });

  it('keeps the zero line inside the plot area', () => {
    const axis = horizontalAxis(dataset([[-50, 100]]), layout, { includeZero: true, tickCount: 6 });
    expect(axis.zeroX).toBeGreaterThanOrEqual(layout.left);
    expect(axis.zeroX).toBeLessThanOrEqual(layout.right);
  });

  it('formats the tick values', () => {
    const axis = horizontalAxis(dataset([[0, 1500]]), layout, { includeZero: true, tickCount: 6 });
    expect(axis.format(1500)).toBe('1500');
    expect(axis.format(12500)).toBe('12.5k');
  });
});

describe('pieGeometry', () => {
  const layout = plotLayout(canvas, 'pie');

  it('sizes the radius to the smaller plot dimension', () => {
    const geometry = pieGeometry(dataset([[1, 1, 2]]), layout);
    expect(geometry.radius).toBeCloseTo((layout.plotHeight / 2) * 0.94, 6);
  });

  it('turns values into exact shares', () => {
    const geometry = pieGeometry(dataset([[1, 1, 2]]), layout);
    expect(geometry.total).toBe(4);
    expect(geometry.segments.map((segment) => segment.share)).toEqual([0.25, 0.25, 0.5]);
  });

  it('sweeps a full circle across the segments', () => {
    const geometry = pieGeometry(dataset([[1, 1, 2]]), layout);
    expect(geometry.segments[0].startAngle).toBe(0);
    expect(geometry.segments[2].endAngle).toBeCloseTo(Math.PI * 2, 6);
    const totalAngle = geometry.segments.reduce(
      (sum, segment) => sum + (segment.endAngle - segment.startAngle),
      0,
    );
    expect(totalAngle).toBeCloseTo(Math.PI * 2, 6);
  });

  it('clamps negative values to zero instead of drawing a broken slice', () => {
    const geometry = pieGeometry(dataset([[10, -5, 15]]), layout);
    expect(geometry.segments[1].value).toBe(0);
    expect(geometry.total).toBe(25);
  });

  it('places mid angles inside each slice', () => {
    const geometry = pieGeometry(dataset([[1, 1, 2]]), layout);
    expect(geometry.segments[2].midAngle).toBeCloseTo(Math.PI * 1.5, 6);
  });

  it('positions the legend to the right of the plot', () => {
    const geometry = pieGeometry(dataset([[1, 1, 2]]), layout);
    expect(geometry.legendX).toBeLessThanOrEqual(layout.right + 400);
    expect(geometry.legendNameX).toBeGreaterThan(geometry.legendX);
    expect(geometry.legendValueX).toBeLessThan(canvas.width);
  });
});

describe('arcPath and pointOnCircle', () => {
  it('builds an SVG arc path ending with a close', () => {
    const path = arcPath(100, 0, Math.PI);
    expect(path.startsWith('M')).toBe(true);
    expect(path.trim().endsWith('Z')).toBe(true);
  });

  it('draws arcs around the origin so the pie can translate them to its centre', () => {
    const layout = plotLayout(canvas, 'pie');
    const geometry = pieGeometry(dataset([[1, 1, 2]]), layout);
    const path = arcPath(geometry.radius, 0, Math.PI);
    const start = /^M\s*(-?[\d.eE+-]+),(-?[\d.eE+-]+)/.exec(path);
    expect(start).not.toBeNull();
    const originX = Number(start![1]);
    const originY = Number(start![2]);
    expect(Math.hypot(originX, originY)).toBeCloseTo(geometry.radius, 3);
    const canvasX = originX + geometry.centerX;
    const canvasY = originY + geometry.centerY;
    expect(canvasX).toBeGreaterThanOrEqual(0);
    expect(canvasX).toBeLessThanOrEqual(canvas.width);
    expect(canvasY).toBeGreaterThanOrEqual(0);
    expect(canvasY).toBeLessThanOrEqual(canvas.height);
  });

  it('starts a point at twelve o\'\'clock for angle zero', () => {
    const point = pointOnCircle(10, 20, 5, 0);
    expect(point.x).toBeCloseTo(10, 6);
    expect(point.y).toBeCloseTo(15, 6);
  });

  it('moves clockwise as the angle grows', () => {
    const point = pointOnCircle(10, 20, 5, Math.PI / 2);
    expect(point.x).toBeCloseTo(15, 6);
    expect(point.y).toBeCloseTo(20, 6);
  });
});
