import React from 'react';
import type { ChartAnnotation, ChartProject } from '../../core/types';
import type { PlotLayout } from '../../core/chart/geometry';
import { chartAnnotationPlacements } from '../../core/chart/annotations';

/**
 * Annotations are drawn over any chart, so the same marks work on a line, a
 * bar or a pie without the chart having to know about them.
 */
export const ChartAnnotations: React.FC<{
  project: ChartProject;
  layout: PlotLayout;
  frame: number;
}> = ({ project, layout, frame }) => {
  const annotations: ChartAnnotation[] = project.content.annotations ?? [];
  if (annotations.length === 0) return null;

  const placements = chartAnnotationPlacements(
    annotations,
    layout,
    project.theme.colors,
    frame,
  );
  if (placements.length === 0) return null;

  return (
    <g>
      {placements.map((placement) => {
        if (placement.kind === 'marker') {
          return (
            <g key={placement.id} opacity={placement.opacity}>
              <circle
                cx={placement.x}
                cy={placement.y}
                r={9}
                fill={placement.color}
                stroke={project.theme.colors.background}
                strokeWidth={3}
              />
            </g>
          );
        }

        if (placement.kind === 'callout') {
          const direction = placement.x > layout.centerX ? -1 : 1;
          const elbowX = placement.x + 34 * direction;
          const elbowY = placement.y - 58;
          const textX = elbowX + 196 * direction;
          return (
            <g key={placement.id} opacity={placement.opacity}>
              <circle cx={placement.x} cy={placement.y} r={8} fill={placement.color} />
              <line
                x1={placement.x}
                y1={placement.y}
                x2={elbowX}
                y2={elbowY}
                stroke={placement.color}
                strokeWidth={3}
              />
              <line
                x1={elbowX}
                y1={elbowY}
                x2={textX}
                y2={elbowY}
                stroke={placement.color}
                strokeWidth={3}
              />
              <text
                x={textX + 12 * direction}
                y={elbowY + 10}
                fontSize={placement.fontSize}
                fontWeight={placement.fontWeight}
                textAnchor={direction < 0 ? 'end' : 'start'}
                fill={placement.color}
              >
                {placement.text}
              </text>
            </g>
          );
        }

        return (
          <g key={placement.id} opacity={placement.opacity}>
            <text
              x={placement.x}
              y={placement.y}
              fontSize={placement.fontSize}
              fontWeight={placement.fontWeight}
              textAnchor="middle"
              fill={placement.color}
            >
              {placement.text}
            </text>
          </g>
        );
      })}
    </g>
  );
};
