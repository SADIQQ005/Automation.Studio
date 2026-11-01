import React from 'react';
import { useCurrentFrame } from 'remotion';
import type { ChartProject } from '../../core/types';
import { arcPath, pieGeometry, plotLayout, pointOnCircle, cubicFlowingPath } from '../../core/chart/geometry';
import { clamp, fadeAt, pathRevealAt } from '../animation';
import { ChartFrame } from './ChartFrame';
import { ChartAnnotations } from './ChartAnnotations';
import { ChartMoments, markOpacityAt, momentPlotTransform, resolveMoments } from './ChartMoments';
import { resolvedLook } from '../../core/chart/look';

export const PieChart: React.FC<{ project: ChartProject }> = ({ project }) => {
  const frame = useCurrentFrame();
  const { canvas, theme, content, animation } = project;
  const colors = theme.colors;
  const dataset = content.dataset;

  const layout = plotLayout(canvas, 'pie');
  const geometry = pieGeometry(dataset, layout);

  const entranceOpacity = fadeAt(frame, animation.entrance);
  const revealProgress = pathRevealAt(frame, animation.reveal);
  const emphasisOpacity = fadeAt(frame, animation.emphasis);

  const sweepAngle = Math.PI * 2 * revealProgress;
  const highlight = content.highlightCategory;
  const donutInner = 0.58 * geometry.radius;
  const total = geometry.segments.reduce((sum, segment) => sum + segment.value, 0);
  const centerTotalOpacity = clamp(revealProgress * 1.6 - 0.8, 0, 1);
  const totalStyle = content.pieTotal;
  const totalNumberY = geometry.centerY + totalStyle.fontSize * 0.1875;
  const totalLabelY = totalNumberY + totalStyle.labelSize + 20;
  const look = resolvedLook(content);
  const fps = canvas.fps;
  const resolved = resolveMoments(content.moments, dataset, 'pie', (target) => {
    const segment = geometry.segments[target.categoryIndex];
    if (!segment) return null;
    const extent = segment.endAngle - segment.startAngle;
    const size = Math.min(geometry.radius * 0.5, Math.max(80, extent * geometry.radius * 0.45));
    const centre = pointOnCircle(geometry.centerX, geometry.centerY, geometry.radius * 0.72, segment.midAngle);
    // Labels point outwards from the slice, so they never sit on the pie.
    const dx = Math.sin(segment.midAngle);
    const dy = -Math.cos(segment.midAngle);
    const side = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'below' : 'above';
    return {
      box: { x: centre.x - size / 2, y: centre.y - size / 2, width: size, height: size },
      side,
      span: null,
      value: segment.value,
      category: segment.category,
      series: dataset.series[0]?.name ?? '',
    };
  });
  const plotTransform = momentPlotTransform(resolved, frame, fps, layout);

  return (
    <ChartFrame project={project} layout={layout} entranceOpacity={entranceOpacity} plotTransform={plotTransform}>
      <g>
        {geometry.segments.map((segment, index) => {
          const extent = segment.endAngle - segment.startAngle;
          const swept = clamp(sweepAngle - segment.startAngle, 0, extent);
          if (swept <= 0 || extent <= 0) return null;

          const progress = swept / extent;
          const color = colors.series[index % colors.series.length];
          const isHighlighted = highlight !== null && segment.category === highlight;
          const explode = isHighlighted ? 18 * emphasisOpacity : 0;
          const direction =
            directionFromCenter(geometry.centerX, geometry.centerY, segment.midAngle, geometry.radius);

          const midpoint = pointOnCircle(
            geometry.centerX,
            geometry.centerY,
            geometry.radius * 0.66,
            segment.midAngle,
          );

          return (
            <g
              key={`segment-${segment.category}`}
              transform={`translate(${direction.x * explode}, ${direction.y * explode})`}
              opacity={markOpacityAt(resolved, frame, fps, index, -1)}
            >
              <path
                transform={`translate(${geometry.centerX}, ${geometry.centerY})`}
                d={arcPath(
                  geometry.radius,
                  segment.startAngle,
                  segment.startAngle + swept,
                )}
                fill={color}
                stroke={look.sliceGap > 0 ? colors.background : 'none'}
                strokeWidth={look.sliceGap}
                strokeLinejoin="round"
              />
              {isHighlighted ? (
                <path
                  d={cubicFlowingPath(
                    geometry.centerX,
                    geometry.centerY,
                    geometry.radius,
                    0,
                    segment.startAngle,
                    segment.startAngle + swept,
                  )}
                  fill="none"
                  stroke={colors.accent}
                  strokeWidth={4}
                />
              ) : null}
              {segment.share >= 0.07 ? (
                <text
                  x={midpoint.x}
                  y={midpoint.y + 10}
                  fontSize={30}
                  fontWeight={700}
                  textAnchor="middle"
                  fill={index % colors.series.length === 0 ? colors.background : colors.ink}
                  opacity={clamp(progress * 1.3 - 0.3, 0, 1)}
                >
                  {`${Math.round(segment.share * 100)}%`}
                </text>
              ) : null}
            </g>
          );
        })}
      </g>

      {totalStyle.enabled ? (
        <g opacity={centerTotalOpacity}>
          <text
            x={geometry.centerX}
            y={totalNumberY}
            fontFamily={totalStyle.fontFamily || undefined}
            fontSize={totalStyle.fontSize}
            fontWeight={totalStyle.fontWeight}
            textAnchor="middle"
            fill={totalStyle.color ?? colors.ink}
          >
            {Math.round(total)}
          </text>
          <text
            x={geometry.centerX}
            y={totalLabelY}
            fontFamily={totalStyle.fontFamily || undefined}
            fontSize={totalStyle.labelSize}
            fontWeight={totalStyle.labelWeight}
            textAnchor="middle"
            fill={totalStyle.labelColor ?? colors.inkMuted}
          >
            {totalStyle.label}
          </text>
        </g>
      ) : null}

      <g>
        {geometry.segments.map((segment, index) => {
          const extent = segment.endAngle - segment.startAngle;
          const swept = clamp(sweepAngle - segment.startAngle, 0, extent);
          const progress = extent > 0 ? swept / extent : 0;
          const color = colors.series[index % colors.series.length];
          const y = geometry.legendY + index * geometry.legendRowHeight;
          const isHighlighted = highlight !== null && segment.category === highlight;

          const segmentReveal = clamp(revealProgress * (geometry.segments.length + 1) - index, 0, 1);
          return (
            <g key={`legend-${segment.category}`} opacity={segmentReveal}>
              <rect x={geometry.legendX} y={y} width={22} height={22} rx={3} fill={color} />
              <text
                x={geometry.legendNameX}
                y={y + 21}
                fontSize={30}
                fontWeight={isHighlighted ? 700 : 500}
                fill={colors.ink}
              >
                {segment.category}
              </text>
              <text
                x={geometry.legendValueX}
                y={y + 21}
                fontSize={30}
                fontWeight={700}
                textAnchor="end"
                fill={colors.inkMuted}
              >
                {`${Math.round(segment.share * 100)}%`}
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
        format={(value) => `${Math.round((value / Math.max(1e-9, total)) * 100)}%`}
        fontFamily={theme.typography.body}
      />

      <ChartAnnotations project={project} layout={layout} frame={frame} />
    </ChartFrame>
  );
};

function directionFromCenter(
  centerX: number,
  centerY: number,
  angle: number,
  radius: number,
): { x: number; y: number } {
  const point = pointOnCircle(centerX, centerY, radius, angle);
  const dx = point.x - centerX;
  const dy = point.y - centerY;
  const length = Math.hypot(dx, dy) || 1;
  return { x: dx / length, y: dy / length };
}
