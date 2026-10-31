import React from 'react';
import { useCurrentFrame } from 'remotion';
import { curveMonotoneX, line as lineShape, area as areaShape } from 'd3';
import type { ChartProject } from '../../core/types';
import { lineGeometry, plotLayout, xAt } from '../../core/chart/geometry';
import { clamp, fadeAt, offsetAt, pathRevealAt } from '../animation';
import { ChartFrame } from './ChartFrame';
import { ChartAnnotations } from './ChartAnnotations';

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

  const layout = plotLayout(canvas, 'line');
  const { axis, points } = lineGeometry(dataset, layout);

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
    <ChartFrame project={project} layout={layout} entranceOpacity={entranceOpacity}>
      <g opacity={entranceOpacity}>
        {content.showGridlines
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
        {content.showGridlines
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

        <line
          x1={layout.left}
          x2={layout.right}
          y1={layout.bottom}
          y2={layout.bottom}
          stroke={colors.border}
          strokeWidth={2}
        />

        {dataset.categories.map((category, index) => (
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
        ))}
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

          return (
            <g key={`series-${series.name}`}>
              <path
                d={pathFor(seriesIndex)}
                fill="none"
                stroke={color}
                strokeWidth={6}
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength={1}
                strokeDasharray={1}
                strokeDashoffset={1 - revealProgress}
              />

              {content.showMarkers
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
                        opacity={opacity}
                      />
                    );
                  })
                : null}

              {content.showEndLabels ? (
                <g opacity={emphasisOpacity} transform={`translate(${emphasisShift}, 0)`}>
                  <circle cx={lastPoint.x} cy={lastPoint.y} r={13} fill={colors.background} />
                  <circle cx={lastPoint.x} cy={lastPoint.y} r={7} fill={color} />
                  <text
                    x={layout.right + 26}
                    y={lastPoint.y - 4}
                    fontSize={34}
                    fontWeight={700}
                    fill={colors.ink}
                  >
                    {axis.format(lastValue)}
                  </text>
                </g>
              ) : null}
            </g>
          );
        })}
      </g>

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

      <ChartAnnotations project={project} layout={layout} frame={frame} />
    </ChartFrame>
  );
};
