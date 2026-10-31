import { arc as d3Arc, pie as d3Pie, scaleBand, scaleLinear } from 'd3';
import type { BarOrientation, ChartDataset, ChartType, CanvasSettings } from '../types';
import { flattenValues } from './validate';

export interface Margins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface PlotLayout {
  width: number;
  height: number;
  margins: Margins;
  left: number;
  right: number;
  top: number;
  bottom: number;
  plotWidth: number;
  plotHeight: number;
  centerX: number;
  centerY: number;
}

const BASE_MARGINS: Record<ChartType, Margins> = {
  line: { top: 240, right: 320, bottom: 140, left: 180 },
  bar: { top: 240, right: 100, bottom: 170, left: 180 },
  pie: { top: 250, right: 120, bottom: 170, left: 120 },
};

/**
 * Horizontal bars read the category names down the left edge, so they need a
 * wider gutter than the vertical layout.
 */
const HORIZONTAL_BAR_MARGINS: Margins = { top: 240, right: 150, bottom: 170, left: 320 };

export function marginsFor(
  chartType: ChartType,
  barOrientation: BarOrientation = 'vertical',
): Margins {
  if (chartType === 'bar' && barOrientation === 'horizontal') {
    return { ...HORIZONTAL_BAR_MARGINS };
  }
  return { ...BASE_MARGINS[chartType] };
}

export function plotLayout(
  canvas: CanvasSettings,
  chartType: ChartType,
  barOrientation: BarOrientation = 'vertical',
): PlotLayout {
  const margins = marginsFor(chartType, barOrientation);
  const left = margins.left;
  const right = canvas.width - margins.right;
  const top = margins.top;
  const bottom = canvas.height - margins.bottom;
  return {
    width: canvas.width,
    height: canvas.height,
    margins,
    left,
    right,
    top,
    bottom,
    plotWidth: right - left,
    plotHeight: bottom - top,
    centerX: (left + right) / 2,
    centerY: (top + bottom) / 2,
  };
}

export interface NumericExtent {
  min: number;
  max: number;
}

export function valueExtent(dataset: ChartDataset, includeZero: boolean): NumericExtent {
  const values = flattenValues(dataset);
  if (values.length === 0) {
    return { min: 0, max: 1 };
  }
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (includeZero) {
    min = Math.min(0, min);
    max = Math.max(0, max);
  }
  if (min === max) {
    const pad = min === 0 ? 1 : Math.abs(min) * 0.1;
    return { min: min - pad, max: max + pad };
  }
  return { min, max };
}

export interface LinearAxis {
  scale: (value: number) => number;
  domain: [number, number];
  ticks: number[];
  zeroY: number;
  format: (value: number) => string;
}

export interface LinearAxisOptions {
  includeZero: boolean;
  tickCount: number;
}

export function formatAxisValue(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${Number((value / 1_000_000_000).toFixed(1))}B`;
  if (abs >= 1_000_000) return `${Number((value / 1_000_000).toFixed(1))}M`;
  if (abs >= 10_000) return `${Number((value / 1_000).toFixed(1))}k`;
  if (Number.isInteger(value)) return String(value);
  return String(Number(value.toFixed(2)));
}

export function linearAxis(
  dataset: ChartDataset,
  layout: PlotLayout,
  options: LinearAxisOptions,
): LinearAxis {
  const extent = valueExtent(dataset, options.includeZero);

  const scale = scaleLinear()
    .domain([extent.min, extent.max])
    .range([layout.bottom, layout.top]);

  const [domainMin, domainMax] = scale.domain() as [number, number];
  const zeroY = Math.min(layout.bottom, Math.max(layout.top, scale(0)));

  return {
    scale,
    domain: [domainMin, domainMax],
    ticks: scale.ticks(options.tickCount),
    zeroY,
    format: formatAxisValue,
  };
}

export function xAt(layout: PlotLayout, categoryCount: number, index: number): number {
  if (categoryCount <= 1) return layout.centerX;
  return layout.left + (layout.plotWidth * index) / (categoryCount - 1);
}

export interface HorizontalAxis {
  scale: (value: number) => number;
  domain: [number, number];
  ticks: number[];
  zeroX: number;
  format: (value: number) => string;
}

export interface HorizontalAxisOptions {
  includeZero: boolean;
  tickCount: number;
}

/**
 * A value axis that runs left to right, for charts whose bars grow sideways.
 */
export function horizontalAxis(
  dataset: ChartDataset,
  layout: PlotLayout,
  options: HorizontalAxisOptions,
): HorizontalAxis {
  const extent = valueExtent(dataset, options.includeZero);

  const scale = scaleLinear()
    .domain([extent.min, extent.max])
    .range([layout.left, layout.right]);

  const [domainMin, domainMax] = scale.domain() as [number, number];
  const zeroX = Math.min(layout.right, Math.max(layout.left, scale(0)));

  return {
    scale,
    domain: [domainMin, domainMax],
    ticks: scale.ticks(options.tickCount),
    zeroX,
    format: formatAxisValue,
  };
}

export interface LineGeometry {
  axis: LinearAxis;
  points: Array<Array<{ x: number; y: number; value: number | null }>>;
}

export function lineGeometry(dataset: ChartDataset, layout: PlotLayout): LineGeometry {
  const axis = linearAxis(dataset, layout, {
    includeZero: false,
    tickCount: 6,
  });

  const points = dataset.series.map((series) =>
    series.values.map((value, index) => ({
      x: xAt(layout, dataset.categories.length, index),
      y: value === null ? layout.bottom : axis.scale(value),
      value,
    })),
  );

  return { axis, points };
}

export interface BarDatum {
  category: string;
  categoryIndex: number;
  seriesIndex: number;
  seriesName: string;
  value: number;
  x: number;
  y: number;
  width: number;
  height: number;
  baselineY: number;
}

export interface BarGeometry {
  axis: LinearAxis;
  bars: BarDatum[];
  groupWidth: number;
  barWidth: number;
}

export function barGeometry(dataset: ChartDataset, layout: PlotLayout): BarGeometry {
  const axis = linearAxis(dataset, layout, {
    includeZero: true,
    tickCount: 6,
  });

  const seriesNames = dataset.series.map((series) => series.name);
  const groups = scaleBand<string>()
    .domain(dataset.categories)
    .range([layout.left, layout.right])
    .paddingInner(0.3)
    .paddingOuter(0.12);

  const inner = scaleBand<string>()
    .domain(seriesNames)
    .range([0, groups.bandwidth()])
    .paddingInner(0.14);

  const zeroY = axis.scale(0);
  const bars: BarDatum[] = [];

  dataset.categories.forEach((category, categoryIndex) => {
    const groupX = groups(category) ?? layout.left;
    dataset.series.forEach((series, seriesIndex) => {
      const value = series.values[categoryIndex];
      if (value === null || value === undefined) return;
      const x = groupX + (inner(series.name) ?? 0);
      const valueY = axis.scale(value);
      bars.push({
        category,
        categoryIndex,
        seriesIndex,
        seriesName: series.name,
        value,
        x,
        y: Math.min(valueY, zeroY),
        width: inner.bandwidth(),
        height: Math.abs(valueY - zeroY),
        baselineY: zeroY,
      });
    });
  });

  return {
    axis,
    bars,
    groupWidth: groups.bandwidth(),
    barWidth: inner.bandwidth(),
  };
}

export interface HorizontalBarDatum {
  category: string;
  categoryIndex: number;
  seriesIndex: number;
  seriesName: string;
  value: number;
  x: number;
  y: number;
  width: number;
  height: number;
  baselineX: number;
}

export interface HorizontalBarGeometry {
  axis: HorizontalAxis;
  bars: HorizontalBarDatum[];
  groupHeight: number;
  barHeight: number;
}

/**
 * The sideways twin of {@link barGeometry}: categories stack down the left
 * edge and values grow along the value axis.
 */
export function horizontalBarGeometry(
  dataset: ChartDataset,
  layout: PlotLayout,
): HorizontalBarGeometry {
  const axis = horizontalAxis(dataset, layout, {
    includeZero: true,
    tickCount: 6,
  });

  const seriesNames = dataset.series.map((series) => series.name);
  const groups = scaleBand<string>()
    .domain(dataset.categories)
    .range([layout.top, layout.bottom])
    .paddingInner(0.3)
    .paddingOuter(0.12);

  const inner = scaleBand<string>()
    .domain(seriesNames)
    .range([0, groups.bandwidth()])
    .paddingInner(0.14);

  const zeroX = axis.scale(0);
  const bars: HorizontalBarDatum[] = [];

  dataset.categories.forEach((category, categoryIndex) => {
    const groupY = groups(category) ?? layout.top;
    dataset.series.forEach((series, seriesIndex) => {
      const value = series.values[categoryIndex];
      if (value === null || value === undefined) return;
      const valueX = axis.scale(value);
      bars.push({
        category,
        categoryIndex,
        seriesIndex,
        seriesName: series.name,
        value,
        x: Math.min(zeroX, valueX),
        y: groupY + (inner(series.name) ?? 0),
        width: Math.abs(valueX - zeroX),
        height: inner.bandwidth(),
        baselineX: zeroX,
      });
    });
  });

  return {
    axis,
    bars,
    groupHeight: groups.bandwidth(),
    barHeight: inner.bandwidth(),
  };
}

export interface PieSegment {
  category: string;
  categoryIndex: number;
  value: number;
  share: number;
  startAngle: number;
  endAngle: number;
  midAngle: number;
}

export interface PieGeometry {
  centerX: number;
  centerY: number;
  radius: number;
  total: number;
  segments: PieSegment[];
  legendX: number;
  legendNameX: number;
  legendValueX: number;
  legendY: number;
  legendRowHeight: number;
}

export function pieGeometry(dataset: ChartDataset, layout: PlotLayout): PieGeometry {
  const values = dataset.categories.map((_, index) => {
    const value = dataset.series[0]?.values[index];
    return value === null || value === undefined ? 0 : Math.max(0, value);
  });

  const total = values.reduce((sum, value) => sum + value, 0);
  const radius = Math.max(0, Math.min(layout.plotWidth, layout.plotHeight) / 2) * 0.94;

  const arcs = d3Pie<number>()
    .value((value) => value)
    .sort(null)
    .startAngle(0)
    .endAngle(Math.PI * 2)(values);

  const segments: PieSegment[] = arcs.map((slice, index) => ({
    category: dataset.categories[index] ?? `Category ${index + 1}`,
    categoryIndex: index,
    value: values[index],
    share: total > 0 ? values[index] / total : 0,
    startAngle: slice.startAngle,
    endAngle: slice.endAngle,
    midAngle: (slice.startAngle + slice.endAngle) / 2,
  }));

  const legendX = layout.centerX + radius + 90;
  const legendNameX = legendX + 38;
  const legendValueX = legendX + 320;
  const legendY = layout.centerY - (segments.length * 74) / 2;

  return {
    centerX: layout.centerX,
    centerY: layout.centerY,
    radius,
    total,
    segments,
    legendX,
    legendNameX,
    legendValueX,
    legendY,
    legendRowHeight: 74,
  };
}

export function arcPath(
  radius: number,
  startAngle: number,
  endAngle: number,
  innerRadius = 0,
): string {
  const generate = d3Arc<unknown>()
    .innerRadius(innerRadius)
    .outerRadius(radius)
    .startAngle(startAngle)
    .endAngle(endAngle);
  return generate(null) ?? '';
}

export function pointOnCircle(
  centerX: number,
  centerY: number,
  radius: number,
  angle: number,
): { x: number; y: number } {
  return {
    x: centerX + radius * Math.sin(angle),
    y: centerY - radius * Math.cos(angle),
  };
}

export function cubicFlowingPath(
  centerX: number,
  centerY: number,
  radius: number,
  innerRadius: number,
  startAngle: number,
  endAngle: number,
): string {
  const startOuter = pointOnCircle(centerX, centerY, radius, startAngle);
  const endOuter = pointOnCircle(centerX, centerY, radius, endAngle);
  const startInner = pointOnCircle(centerX, centerY, innerRadius, startAngle);
  const endInner = pointOnCircle(centerX, centerY, innerRadius, endAngle);
  const sweep = endAngle - startAngle;
  const c = 0.18 * radius * sweep;
  const sx1 = startOuter.x + Math.cos(startAngle + Math.PI / 2) * c * 0.6;
  const sy1 = startOuter.y + Math.sin(startAngle + Math.PI / 2) * c * 0.6;
  const sx2 = endOuter.x - Math.cos(endAngle + Math.PI / 2) * c * 0.6;
  const sy2 = endOuter.y - Math.sin(endAngle + Math.PI / 2) * c * 0.6;
  const ix1 = startInner.x + Math.cos(startAngle + Math.PI / 2) * c * 0.4;
  const iy1 = startInner.y + Math.sin(startAngle + Math.PI / 2) * c * 0.4;
  const ix2 = endInner.x - Math.cos(endAngle + Math.PI / 2) * c * 0.4;
  const iy2 = endInner.y - Math.sin(endAngle + Math.PI / 2) * c * 0.4;
  if (innerRadius <= 0) {
    return `M ${startOuter.x},${startOuter.y} C ${sx1},${sy1} ${sx2},${sy2} ${endOuter.x},${endOuter.y} L ${centerX},${centerY} Z`;
  }
  return `M ${startOuter.x},${startOuter.y} C ${sx1},${sy1} ${sx2},${sy2} ${endOuter.x},${endOuter.y} L ${endInner.x},${endInner.y} C ${ix2},${iy2} ${ix1},${iy1} ${startInner.x},${startInner.y} Z`;
}
