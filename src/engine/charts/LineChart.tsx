import React from 'react';
import { useCurrentFrame } from 'remotion';
import { curveMonotoneX, line as lineShape, area as areaShape } from 'd3';
import type { ChartProject } from '../../core/types';
import { lineGeometry, plotLayout, xAt } from '../../core/chart/geometry';
import type { PlotLayout } from '../../core/chart/geometry';
import { clamp, fadeAt, offsetAt, pathRevealAt } from '../animation';
import { ChartFrame } from './ChartFrame';
import { ChartAnnotations } from './ChartAnnotations';
import { ChartMoments, momentPlotTransform, markOpacityAt, resolveMoments, seriesOpacityAt } from './ChartMoments';
import { resolvedLook } from '../../core/chart/look';

/** Show at most about ten category labels, always keeping the last. */
export function categoryLabelStep(count: number, maxLabels = 10): number {
  return count <= maxLabels ? 1 : Math.ceil(count / maxLabels);
}

/** Pushes end labels apart so neighbouring series never print on top of each other. */
export function spreadLabels(ys: number[], minGap: number, top: number, bottom: number): number[] {
  const order = ys.map((y, index) => ({ y, index })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < order.length; i += 1) {
    if (order[i].y - order[i - 1].y < minGap) order[i].y = order[i - 1].y + minGap;
  }
  const overflow = order.length > 0 ? order[order.length - 1].y - bottom : 0;
  if (overflow > 0) {
    for (let i = order.length - 1; i >= 0; i -= 1) {
      const limit = i === order.length - 1 ? bottom : order[i + 1].y - minGap;
      order[i].y = Math.max(top, Math.min(order[i].y, limit));
    }
  }
  const result = new Array<number>(ys.length);
  for (const entry of order) result[entry.index] = entry.y;
  return result;
}

/** The plot with new side margins: the labelled style needs no value axis or end names, but room for a legend. */
function relayout(base: PlotLayout, left: number, right: number, bottom: number): PlotLayout {
  const r = base.width - right;
  const b = base.height - bottom;
  return {
    ...base,
    margins: { ...base.margins, left, right, bottom },
    left,
    right: r,
    bottom: b,
    plotWidth: r - left,
    plotHeight: b - base.top,
    centerX: (left + r) / 2,
    centerY: (base.top + b) / 2,
  };
}

/**
 * Where each point's value sits in the labelled style: above its dot, unless another line's dot sits just
 * above it at the same category, in which case it goes under its own dot so the two never collide.
 */
export function valueLabelBelow(points: { y: number; value: number | null }[][], seriesIndex: number, index: number, gap = 46): boolean {
  const own = points[seriesIndex]?.[index];
  if (!own || own.value === null) return false;
  return points.some((series, other) => {
    const point = series[index];
    return other !== seriesIndex && point && point.value !== null && point.y < own.y && own.y - point.y < gap;
  });
}

interface LinePoint {
  x: number;
  y: number;
  value: number | null;
}

export const LineChart: React.FC<{ project: ChartProject }> = ({ project }) => {
  const frame = useCurrentFrame();
  const { canvas, theme, content, animation } = project;
  const areaStyle = content.areaStyle ?? 'none';
  const colors = theme.colors;
  const dataset = content.dataset;

  const look = resolvedLook(content);
  const labelled = (look.lineStyle ?? 'labelled') === 'labelled';
  const multiSeries = dataset.series.length > 1;
  const baseLayout = plotLayout(canvas, 'line');
  const layout = labelled ? relayout(baseLayout, 150, 160, multiSeries ? 220 : 150) : baseLayout;
  const { axis, points } = lineGeometry(dataset, layout);
  const fps = canvas.fps;
  const categoryCount = dataset.categories.length;
  const step = categoryCount > 1 ? layout.plotWidth / (categoryCount - 1) : layout.plotWidth;
  const resolved = resolveMoments(content.moments, dataset, 'line', (target) => {
    const point = points[Math.max(0, target.seriesIndex)]?.[target.categoryIndex];
    if (!point) return null;
    const endX = xAt(layout, categoryCount, target.categoryEndIndex);
    const startX = xAt(layout, categoryCount, target.categoryIndex);
    const half = categoryCount > 1 ? step / 2 : 40;
    return {
      box: { x: point.x - 8, y: point.y - 8, width: 16, height: 16 },
      span: {
        x: Math.max(layout.left, startX - half),
        y: layout.top,
        width: Math.min(layout.right, endX + half) - Math.max(layout.left, startX - half),
        height: layout.plotHeight,
      },
      value: point.value,
      category: dataset.categories[target.categoryIndex] ?? '',
      series: dataset.series[Math.max(0, target.seriesIndex)]?.name ?? '',
    };
  });
  const plotTransform = momentPlotTransform(resolved, frame, fps, layout);
  const labelStep = categoryLabelStep(categoryCount);
  const lastValues = dataset.series.map((series) => {
    const lastIndex = series.values.reduce<number>((acc, value, index) => (value === null ? acc : index), -1);
    return lastIndex < 0 ? null : (points[dataset.series.indexOf(series)]?.[lastIndex] ?? null);
  });
  const endLabelYs = spreadLabels(
    lastValues.map((point) => point?.y ?? layout.top),
    look.endLabelNames ? 64 : 40,
    layout.top,
    layout.bottom,
  );

  const entranceOpacity = fadeAt(frame, animation.entrance);
  const revealProgress = pathRevealAt(frame, animation.reveal);
  const emphasisOpacity = fadeAt(frame, animation.emphasis);
  const emphasisShift = offsetAt(frame, animation.emphasis, 26);

  const pathFor = (seriesIndex: number): string =>
    lineShape<LinePoint>()
      .defined((point) => point.value !== null)
      .x((point) => point.x)
      .y((point) => point.y)
      .curve(curveMonotoneX)(points[seriesIndex]) ?? '';

  const stackedBaseFor = (seriesIndex: number): number[] => {
    const base = new Array<number>(dataset.categories.length).fill(0);
    if (areaStyle !== 'stacked-area') return base;
    for (let s = 0; s < seriesIndex; s += 1) {
      dataset.series[s].values.forEach((value, index) => {
        if (value !== null) base[index] += value;
      });
    }
    return base;
  };

  const areaFor = (seriesIndex: number): string => {
    const base = stackedBaseFor(seriesIndex);
    return (
      areaShape<LinePoint & { base: number }>()
        .defined((point) => point.value !== null)
        .x((point) => point.x)
        .y0((point) => axis.scale(point.base))
        .y1((point) => point.y)
        .curve(curveMonotoneX)(
          points[seriesIndex].map((point, index) => ({ ...point, base: base[index] ?? 0 })),
        ) ?? ''
    );
  };

  const clipWidth = (layout.right - layout.left) * revealProgress;
  const clipId = 'line-area-reveal';

  const callout = content.callout;
  const calloutIndex =
    callout === null ? -1 : dataset.categories.indexOf(callout.category);
  const calloutPoint =
    calloutIndex < 0 ? null : points[0]?.[calloutIndex] ?? null;
  const calloutDirection = calloutIndex >= 0 && calloutIndex > dataset.categories.length / 2 ? -1 : 1;

  return (
    <ChartFrame project={project} layout={layout} entranceOpacity={entranceOpacity} plotTransform={plotTransform}>
      <g opacity={entranceOpacity}>
        {labelled
          ? dataset.categories.map((category, idx) =>
              idx % labelStep !== 0 && idx !== categoryCount - 1 ? null : (
                <line
                  key={`guide-${category}-${idx}`}
                  x1={xAt(layout, categoryCount, idx)}
                  x2={xAt(layout, categoryCount, idx)}
                  y1={layout.top - 30}
                  y2={layout.bottom}
                  stroke={colors.grid}
                  strokeWidth={2}
                  opacity={0.9}
                />
              ),
            )
          : null}
        {content.showGridlines && !labelled
          ? axis.ticks.map((tick) => (
              <g key={`grid-y-${tick}`}>
                <line
                  x1={layout.left}
                  x2={layout.right}
                  y1={axis.scale(tick)}
                  y2={axis.scale(tick)}
                  stroke={colors.grid}
                  strokeWidth={1.5}
                />
                <text
                  x={layout.left - 26}
                  y={axis.scale(tick) + 8}
                  fontSize={24}
                  textAnchor="end"
                  fill={colors.inkMuted}
                >
                  {axis.format(tick)}
                </text>
              </g>
            ))
          : null}
        {content.showGridlines && look.verticalGridlines && !labelled
          ? dataset.categories.map((_, idx) => (
              <line
                key={`grid-x-${idx}`}
                x1={xAt(layout, dataset.categories.length, idx)}
                x2={xAt(layout, dataset.categories.length, idx)}
                y1={layout.top}
                y2={layout.bottom}
                stroke={colors.grid}
                strokeWidth={1}
                opacity={0.6}
              />
            ))
          : null}

        {labelled ? null : (
          <line
            x1={layout.left}
            x2={layout.right}
            y1={layout.bottom}
            y2={layout.bottom}
            stroke={colors.border}
            strokeWidth={2}
          />
        )}

        {dataset.categories.map((category, index) =>
          index % labelStep !== 0 && index !== categoryCount - 1 ? null : (
          <text
            key={`cat-${category}-${index}`}
            x={xAt(layout, dataset.categories.length, index)}
            y={layout.bottom + 46}
            fontSize={26}
            fontWeight={500}
            textAnchor="middle"
            fill={colors.inkMuted}
          >
            {category}
          </text>
          ),
        )}
      </g>

      <g>
        {areaStyle !== 'none' ? (
          <>
            <defs>
              <clipPath id={clipId}>
                <rect
                  x={layout.left}
                  y={layout.top}
                  width={clipWidth}
                  height={layout.bottom - layout.top}
                />
              </clipPath>
            </defs>
            <g clipPath={`url(#${clipId})`}>
              {dataset.series.map((series, seriesIndex) => {
                const color = colors.series[seriesIndex % colors.series.length];
                const areaPath = areaFor(seriesIndex);
                if (!areaPath) return null;
                return (
                  <path
                    key={`area-${series.name}`}
                    d={areaPath}
                    fill={color}
                    opacity={0.28}
                    stroke={areaStyle === 'stacked-area' ? color : 'none'}
                    strokeWidth={areaStyle === 'stacked-area' ? 2 : 0}
                  />
                );
              })}
            </g>
          </>
        ) : null}
        {dataset.series.map((series, seriesIndex) => {
          const color = colors.series[seriesIndex % colors.series.length];
          const seriesPoints = points[seriesIndex] ?? [];
          const lastIndex = series.values.reduce<number>(
            (acc, value, index) => (value === null ? acc : index),
            -1,
          );
          if (lastIndex < 0) return null;

          const lastPoint = seriesPoints[lastIndex];
          const lastValue = series.values[lastIndex] as number;
          const seriesOpacity = seriesOpacityAt(resolved, frame, fps, seriesIndex);
          const labelY = endLabelYs[seriesIndex] ?? lastPoint.y;

          return (
            <g key={`series-${series.name}`} opacity={seriesOpacity}>
              <path
                d={pathFor(seriesIndex)}
                fill="none"
                stroke={color}
                strokeWidth={look.lineWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength={1}
                strokeDasharray={1}
                strokeDashoffset={1 - revealProgress}
              />

              {labelled
                ? seriesPoints.map((point, index) => {
                    if (point.value === null) return null;
                    const opacity = clamp(revealProgress * Math.max(1, seriesPoints.length - 1) - index + 0.5, 0, 1) * markOpacityAt(resolved, frame, fps, index, seriesIndex) / Math.max(0.0001, seriesOpacity);
                    if (opacity <= 0) return null;
                    const ringed = seriesIndex === 0 && index === lastIndex;
                    const showValue = !ringed && (categoryCount <= 12 || index % labelStep === 0 || index === lastIndex);
                    const below = valueLabelBelow(points, seriesIndex, index);
                    return (
                      <g key={`dot-${series.name}-${index}`} opacity={opacity}>
                        <circle cx={point.x} cy={point.y} r={9} fill={color} />
                        {showValue ? (
                          <text
                            x={point.x}
                            y={below ? point.y + 44 : point.y - 24}
                            fontSize={26}
                            fontWeight={800}
                            letterSpacing={0.5}
                            textAnchor="middle"
                            fill={colors.ink}
                            transform={`translate(0, ${((1 - opacity) * 8).toFixed(1)})`}
                          >
                            {axis.format(point.value)}
                          </text>
                        ) : null}
                      </g>
                    );
                  })
                : null}

              {labelled && seriesIndex === 0 ? (() => {
                // The main line's last value, ringed: the ring draws round, then the value settles in.
                const text = axis.format(lastValue);
                const radius = Math.max(44, text.length * 10 + 18);
                const ring = clamp(emphasisOpacity, 0, 1);
                return (
                  <g>
                    <circle cx={lastPoint.x} cy={lastPoint.y} r={radius} fill={colors.background} opacity={ring} />
                    <circle
                      cx={lastPoint.x}
                      cy={lastPoint.y}
                      r={radius}
                      fill="none"
                      stroke={color}
                      strokeWidth={7}
                      pathLength={1}
                      strokeDasharray={1}
                      strokeDashoffset={1 - ring}
                      transform={`rotate(-90 ${lastPoint.x} ${lastPoint.y})`}
                    />
                    <text x={lastPoint.x} y={lastPoint.y + 12} fontSize={34} fontWeight={800} textAnchor="middle" fill={colors.ink} opacity={ring}>
                      {text}
                    </text>
                  </g>
                );
              })() : null}

              {content.showMarkers && !labelled
                ? seriesPoints.map((point, index) => {
                    if (point.value === null) return null;
                    const opacity = clamp(
                      revealProgress * seriesPoints.length - index,
                      0,
                      1,
                    );
                    if (opacity <= 0) return null;
                    return (
                      <circle
                        key={`marker-${series.name}-${index}`}
                        cx={point.x}
                        cy={point.y}
                        r={6}
                        fill={color}
                        stroke={colors.background}
                        strokeWidth={3}
                        opacity={opacity * markOpacityAt(resolved, frame, fps, index, seriesIndex) / Math.max(0.0001, seriesOpacity)}
                      />
                    );
                  })
                : null}

              {content.showEndLabels && !labelled ? (
                <g opacity={emphasisOpacity} transform={`translate(${emphasisShift}, 0)`}>
                  <circle cx={lastPoint.x} cy={lastPoint.y} r={13} fill={colors.background} />
                  <circle cx={lastPoint.x} cy={lastPoint.y} r={7} fill={color} />
                  {look.endLabelNames && dataset.series.length > 0 ? (
                    <>
                      <text x={layout.right + 26} y={labelY - 6} fontSize={26} fontWeight={700} fill={color}>
                        {series.name}
                      </text>
                      <text x={layout.right + 26} y={labelY + 28} fontSize={34} fontWeight={800} fill={color}>
                        {axis.format(lastValue)}
                      </text>
                    </>
                  ) : (
                    <text x={layout.right + 26} y={labelY + 10} fontSize={34} fontWeight={700} fill={colors.ink}>
                      {axis.format(lastValue)}
                    </text>
                  )}
                </g>
              ) : null}
            </g>
          );
        })}
      </g>

      {labelled && multiSeries ? (
        <g opacity={entranceOpacity}>
          {(() => {
            const widths = dataset.series.map((series) => 40 + series.name.length * 15);
            const gap = 56;
            const total = widths.reduce((sum, width) => sum + width, 0) + gap * (widths.length - 1);
            let x = layout.centerX - total / 2;
            return dataset.series.map((series, index) => {
              const start = x;
              x += widths[index] + gap;
              const color = colors.series[index % colors.series.length];
              return (
                <g key={`legend-${series.name}`}>
                  <circle cx={start + 10} cy={layout.bottom + 118} r={10} fill={color} />
                  <text x={start + 32} y={layout.bottom + 127} fontSize={26} fontWeight={600} fill={colors.inkMuted}>
                    {series.name}
                  </text>
                </g>
              );
            });
          })()}
        </g>
      ) : null}

      {callout !== null && calloutPoint !== null && calloutPoint.value !== null ? (
        <g opacity={emphasisOpacity}>
          <line
            x1={calloutPoint.x}
            y1={calloutPoint.y}
            x2={calloutPoint.x + 30 * calloutDirection}
            y2={calloutPoint.y - 54}
            stroke={colors.accent}
            strokeWidth={3}
          />
          <line
            x1={calloutPoint.x + 30 * calloutDirection}
            y1={calloutPoint.y - 54}
            x2={calloutPoint.x + (30 + 220) * calloutDirection}
            y2={calloutPoint.y - 54}
            stroke={colors.accent}
            strokeWidth={3}
          />
          <circle cx={calloutPoint.x} cy={calloutPoint.y} r={9} fill={colors.accent} />
          <text
            x={calloutPoint.x + (40 + (calloutDirection < 0 ? 210 : 0)) * calloutDirection}
            y={calloutPoint.y - 68}
            fontSize={28}
            fontWeight={600}
            textAnchor={calloutDirection < 0 ? 'end' : 'start'}
            fill={colors.ink}
          >
            {callout.text}
          </text>
        </g>
      ) : null}

      <ChartMoments
        resolved={resolved}
        frame={frame}
        fps={fps}
        layout={layout}
        colors={colors}
        accent={look.accentColor}
        orientation="vertical"
        format={axis.format}
        fontFamily={theme.typography.body}
      />

      <ChartAnnotations project={project} layout={layout} frame={frame} />
    </ChartFrame>
  );
};
