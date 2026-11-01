import React from 'react';
import { useCurrentFrame } from 'remotion';
import type { ChartProject, KeyframeTiming } from '../../core/types';
import {
  barGeometry,
  horizontalBarGeometry,
  plotLayout,
} from '../../core/chart/geometry';
import { clamp, fadeAt, counterAt, progressAt } from '../animation';
import { ChartFrame } from './ChartFrame';
import { ChartAnnotations } from './ChartAnnotations';
import { ChartMoments, markOpacityAt, momentPlotTransform, resolveMoments } from './ChartMoments';
import { colorsByCategory, lookColor, resolvedLook } from '../../core/chart/look';

const growthTimings = (
  animation: ChartProject['animation'],
  categoryCount: number,
): ((categoryIndex: number) => KeyframeTiming) => {
  const growDuration = Math.max(1, Math.round(animation.reveal.durationInFrames * 0.55));
  const stagger =
    categoryCount > 1
      ? (animation.reveal.durationInFrames - growDuration) / (categoryCount - 1)
      : 0;

  return (categoryIndex: number): KeyframeTiming => ({
    startFrame: Math.round(animation.reveal.startFrame + categoryIndex * stagger),
    durationInFrames: growDuration,
    easing: animation.reveal.easing,
  });
};

const SeriesLegend: React.FC<{
  project: ChartProject;
  top: number;
  right: number;
}> = ({ project, top, right }) => {
  const colors = project.theme.colors;
  const series = project.content.dataset.series;
  if (series.length <= 1) return null;
  if (colorsByCategory(resolvedLook(project.content), 'bar', series.length)) return null;

  const nodes = series
    .map((entry, seriesIndex) => ({ entry, seriesIndex }))
    .reverse()
    .reduce<{ nodes: React.ReactNode[]; offset: number }>(
      (acc, { entry, seriesIndex }) => {
        const color = colors.series[seriesIndex % colors.series.length];
        const width = entry.name.length * 13 + 46;
        acc.nodes.push(
          <g
            key={`legend-${entry.name}`}
            transform={`translate(${right - acc.offset - width}, ${top})`}
          >
            <rect width={20} height={20} rx={3} y={0} fill={color} />
            <text x={30} y={18} fontSize={24} fontWeight={500} fill={colors.inkMuted}>
              {entry.name}
            </text>
          </g>,
        );
        return { nodes: acc.nodes, offset: acc.offset + width + 40 };
      },
      { nodes: [], offset: 0 },
    ).nodes;

  return <g>{nodes}</g>;
};

export const BarChart: React.FC<{ project: ChartProject }> = ({ project }) => {
  const frame = useCurrentFrame();
  const { canvas, theme, content, animation } = project;
  const colors = theme.colors;
  const dataset = content.dataset;
  const horizontal = content.barOrientation === 'horizontal';

  const layout = plotLayout(canvas, 'bar', content.barOrientation);
  const entranceOpacity = fadeAt(frame, animation.entrance);
  const emphasisOpacity = fadeAt(frame, animation.emphasis);

  const categoryCount = dataset.categories.length;
  const timingFor = growthTimings(animation, categoryCount);

  const highlight = content.highlightCategory;
  const look = resolvedLook(content);
  const fps = canvas.fps;
  const byCategory = colorsByCategory(look, 'bar', dataset.series.length);
  const barColor = (categoryIndex: number, seriesIndex: number) =>
    lookColor(look, byCategory ? categoryIndex : seriesIndex);

  if (horizontal) {
    const geometry = horizontalBarGeometry(dataset, layout);
    const { axis } = geometry;
    const hasNegative = geometry.bars.some((bar) => bar.value < 0);
    const resolved = resolveMoments(content.moments, dataset, 'bar', (target) => {
      const hits = geometry.bars.filter(
        (bar) =>
          bar.categoryIndex === target.categoryIndex && (target.seriesIndex < 0 || bar.seriesIndex === target.seriesIndex),
      );
      if (hits.length === 0) return null;
      const boxOf = (bar: (typeof geometry.bars)[number]) => ({
        x0: bar.value >= 0 ? bar.baselineX : bar.baselineX - bar.width,
        x1: bar.value >= 0 ? bar.baselineX + bar.width : bar.baselineX,
        y0: bar.y,
        y1: bar.y + bar.height,
      });
      const boxes = hits.map(boxOf);
      const x0 = Math.min(...boxes.map((b) => b.x0));
      const x1 = Math.max(...boxes.map((b) => b.x1));
      const y0 = Math.min(...boxes.map((b) => b.y0));
      const y1 = Math.max(...boxes.map((b) => b.y1));
      const spanBars = geometry.bars.filter(
        (bar) => bar.categoryIndex >= target.categoryIndex && bar.categoryIndex <= target.categoryEndIndex,
      );
      const sy0 = Math.min(...spanBars.map((bar) => bar.y)) - geometry.barHeight * 0.4;
      const sy1 = Math.max(...spanBars.map((bar) => bar.y + bar.height)) + geometry.barHeight * 0.4;
      return {
        box: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 },
        span: { x: layout.left, y: sy0, width: layout.plotWidth, height: sy1 - sy0 },
        value: hits[0].value,
        category: hits[0].category,
        series: hits[0].seriesName,
      };
    });
    const plotTransform = momentPlotTransform(resolved, frame, fps, layout);

    return (
      <ChartFrame project={project} layout={layout} entranceOpacity={entranceOpacity} plotTransform={plotTransform}>
        <g opacity={entranceOpacity}>
          {content.showGridlines
            ? axis.ticks
                .filter((tick) => (hasNegative ? true : tick >= 0))
                .map((tick) => (
                  <g key={`grid-${tick}`}>
                    <line
                      x1={axis.scale(tick)}
                      x2={axis.scale(tick)}
                      y1={layout.top}
                      y2={layout.bottom}
                      stroke={colors.grid}
                      strokeWidth={1.5}
                    />
                    <text
                      x={axis.scale(tick)}
                      y={layout.bottom + 46}
                      fontSize={24}
                      textAnchor="middle"
                      fill={colors.inkMuted}
                    >
                      {axis.format(tick)}
                    </text>
                  </g>
                ))
            : null}

          <line
            x1={axis.zeroX}
            x2={axis.zeroX}
            y1={layout.top}
            y2={layout.bottom}
            stroke={colors.border}
            strokeWidth={2}
          />

          {dataset.categories.map((category, index) => {
            const group = geometry.bars.find((bar) => bar.categoryIndex === index);
            const y = group ? group.y + group.height / 2 : layout.top;
            return (
              <text
                key={`cat-${category}-${index}`}
                x={layout.left - 26}
                y={y + 9}
                fontSize={26}
                fontWeight={500}
                textAnchor="end"
                fill={colors.inkMuted}
              >
                {category}
              </text>
            );
          })}

          <SeriesLegend project={project} top={layout.top - 38} right={layout.right} />
        </g>

        <g>
          {geometry.bars.map((bar) => {
            const timing = timingFor(bar.categoryIndex);
            const growth = progressAt(frame, timing);
            if (growth <= 0) return null;

            const isPositive = bar.value >= 0;
            const grown = bar.width * growth;
            const x = isPositive ? bar.baselineX : bar.baselineX - grown;
            const color = barColor(bar.categoryIndex, bar.seriesIndex);
            const isHighlighted = highlight !== null && bar.category === highlight;
            const opacity =
              (highlight === null || isHighlighted ? 1 : 1 - 0.55 * emphasisOpacity) *
              markOpacityAt(resolved, frame, fps, bar.categoryIndex, bar.seriesIndex);
            const current = counterAt(frame, timing, 0, bar.value);
            const labelOpacity = clamp(growth * 1.4 - 0.2, 0, 1);

            return (
              <g key={`bar-${bar.category}-${bar.seriesName}`} opacity={opacity}>
                <rect
                  x={x}
                  y={bar.y}
                  width={Math.max(0, grown)}
                  height={bar.height}
                  rx={Math.min(look.barRadius, bar.height / 2, Math.max(0, grown) / 2)}
                  fill={color}
                />
                <text
                  x={isPositive ? x + grown + 18 : x - 18}
                  y={bar.y + bar.height / 2 + 10}
                  fontSize={26}
                  fontWeight={700}
                  textAnchor={isPositive ? 'start' : 'end'}
                  fill={colors.ink}
                  opacity={labelOpacity}
                >
                  {axis.format(current)}
                </text>
              </g>
            );
          })}
        </g>

        <ChartMoments
          resolved={resolved}
          frame={frame}
          fps={fps}
          layout={layout}
          colors={colors}
          accent={look.accentColor}
          orientation="horizontal"
          format={axis.format}
          fontFamily={theme.typography.body}
        />

        <ChartAnnotations project={project} layout={layout} frame={frame} />
      </ChartFrame>
    );
  }

  const geometry = barGeometry(dataset, layout);
  const { axis, bars } = geometry;
  const hasNegative = bars.some((bar) => bar.value < 0);
  const resolved = resolveMoments(content.moments, dataset, 'bar', (target) => {
    const hits = bars.filter(
      (bar) => bar.categoryIndex === target.categoryIndex && (target.seriesIndex < 0 || bar.seriesIndex === target.seriesIndex),
    );
    if (hits.length === 0) return null;
    const tops = hits.map((bar) => (bar.value >= 0 ? bar.baselineY - bar.height : bar.baselineY));
    const bottoms = hits.map((bar) => (bar.value >= 0 ? bar.baselineY : bar.baselineY + bar.height));
    const x0 = Math.min(...hits.map((bar) => bar.x));
    const x1 = Math.max(...hits.map((bar) => bar.x + bar.width));
    const spanBars = bars.filter(
      (bar) => bar.categoryIndex >= target.categoryIndex && bar.categoryIndex <= target.categoryEndIndex,
    );
    const pad = geometry.groupWidth * 0.12;
    const sx0 = Math.min(...spanBars.map((bar) => bar.x)) - pad;
    const sx1 = Math.max(...spanBars.map((bar) => bar.x + bar.width)) + pad;
    return {
      box: { x: x0, y: Math.min(...tops), width: x1 - x0, height: Math.max(...bottoms) - Math.min(...tops) },
      span: { x: sx0, y: layout.top, width: sx1 - sx0, height: layout.plotHeight },
      value: hits[0].value,
      category: hits[0].category,
      series: hits[0].seriesName,
    };
  });
  const plotTransform = momentPlotTransform(resolved, frame, fps, layout);

  return (
    <ChartFrame project={project} layout={layout} entranceOpacity={entranceOpacity} plotTransform={plotTransform}>
      <g opacity={entranceOpacity}>
        {content.showGridlines
          ? axis.ticks
              .filter((tick) => (hasNegative ? true : tick >= 0))
              .map((tick) => (
                <g key={`grid-${tick}`}>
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

        <line
          x1={layout.left}
          x2={layout.right}
          y1={axis.scale(0)}
          y2={axis.scale(0)}
          stroke={colors.border}
          strokeWidth={2}
        />

        {dataset.categories.map((category, index) => (
          <text
            key={`cat-${category}-${index}`}
            x={layout.left + layout.plotWidth * ((index + 0.5) / categoryCount)}
            y={layout.bottom + 46}
            fontSize={26}
            fontWeight={500}
            textAnchor="middle"
            fill={colors.inkMuted}
          >
            {category}
          </text>
        ))}

        <SeriesLegend project={project} top={layout.top - 38} right={layout.right} />
      </g>

      <g>
        {bars.map((bar) => {
          const timing = timingFor(bar.categoryIndex);
          const growth = progressAt(frame, timing);
          if (growth <= 0) return null;

          const isPositive = bar.value >= 0;
          const height = bar.height * growth;
          const top = isPositive ? bar.baselineY - height : bar.baselineY;
          const color = barColor(bar.categoryIndex, bar.seriesIndex);
          const isHighlighted = highlight !== null && bar.category === highlight;
          const opacity =
            (highlight === null || isHighlighted ? 1 : 1 - 0.55 * emphasisOpacity) *
            markOpacityAt(resolved, frame, fps, bar.categoryIndex, bar.seriesIndex);
          const current = counterAt(frame, timing, 0, bar.value);
          const labelOpacity = clamp(growth * 1.4 - 0.2, 0, 1);

          return (
            <g key={`bar-${bar.category}-${bar.seriesName}`} opacity={opacity}>
              <rect
                x={bar.x}
                y={top}
                width={bar.width}
                height={Math.max(0, height)}
                rx={Math.min(look.barRadius, bar.width / 2, Math.max(0, height) / 2)}
                fill={color}
              />
              <text
                x={bar.x + bar.width / 2}
                y={isPositive ? top - 18 : top + height + 40}
                fontSize={26}
                fontWeight={700}
                textAnchor="middle"
                fill={colors.ink}
                opacity={labelOpacity}
              >
                {axis.format(current)}
              </text>
            </g>
          );
        })}
      </g>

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
