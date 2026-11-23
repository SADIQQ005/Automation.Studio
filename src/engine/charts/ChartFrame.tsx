import { typographyVars } from '../../core/fonts';
import React from 'react';
import { AbsoluteFill } from 'remotion';
import type { ChartProject } from '../../core/types';
import type { PlotLayout } from '../../core/chart/geometry';
import { isDarkColor } from '../../core/utils';
import { movingTextureEnabled } from '../../core/background';
import { BackgroundLayer } from '../background/BackgroundLayer';
import { resolvedLook } from '../../core/chart/look';

export const ChartFrame: React.FC<{
  project: ChartProject;
  layout: PlotLayout;
  entranceOpacity: number;
  /** A push-in on the plot while a moment zooms; the titles stay put. */
  plotTransform?: string;
  children: React.ReactNode;
}> = ({ project, layout, entranceOpacity, plotTransform = '', children }) => {
  const look = resolvedLook(project.content);
  const clipTop = Math.max(0, layout.top - 70);
  const { canvas, theme, content, background } = project;
  const colors = theme.colors;
  const unit = content.dataset.unit;
  const sceneBackground = background.color ?? colors.background;
  const tone = isDarkColor(sceneBackground) ? 'dark' : 'light';
  const showMoving = movingTextureEnabled(background, false);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: sceneBackground,
        fontFamily: theme.typography.body,
        ...typographyVars(theme.typography),
        color: colors.ink,
      }}
    >
      <BackgroundLayer
        settings={background}
        width={canvas.width}
        height={canvas.height}
        parts={showMoving ? ['paper', 'moving', 'texture', 'particles'] : ['paper', 'texture', 'particles']}
        tone={tone}
      />
      <svg
        width={canvas.width}
        height={canvas.height}
        viewBox={`0 0 ${canvas.width} ${canvas.height}`}
        style={{ display: 'block' }}
      >
        {plotTransform ? (
          <defs>
            <clipPath id="chart-plot-clip">
              <rect x={0} y={clipTop} width={canvas.width} height={Math.max(0, canvas.height - clipTop - 70)} />
            </clipPath>
          </defs>
        ) : null}
        <g opacity={entranceOpacity}>
          {look.accentTag ? <rect x={layout.left} y={40} width={72} height={11} fill={look.accentColor} /> : null}
          <text
            x={layout.left}
            y={110}
            fontFamily={theme.typography.display}
            fontSize={62}
            fontWeight={700}
            letterSpacing={-1.4}
            fill={colors.ink}
          >
            {content.title}
          </text>
          <text x={layout.left} y={164} fontSize={30} fontWeight={500} fill={colors.inkMuted}>
            {content.subtitle}
          </text>
          {unit.length > 0 ? (
            <text
              x={layout.left}
              y={layout.top - 30}
              fontSize={24}
              fontWeight={500}
              fill={colors.inkMuted}
            >
              {unit}
            </text>
          ) : null}
        </g>

        {plotTransform ? (
          <g clipPath="url(#chart-plot-clip)">
            <g transform={plotTransform}>{children}</g>
          </g>
        ) : (
          children
        )}

        <g opacity={entranceOpacity}>
          {content.xAxisLabel.length > 0 && project.content.chartType !== 'pie' ? (
            <text
              x={layout.centerX}
              y={layout.bottom + 104}
              fontSize={24}
              fontWeight={500}
              textAnchor="middle"
              fill={colors.inkMuted}
            >
              {content.xAxisLabel}
            </text>
          ) : null}
          {content.showSource && content.sourceText.trim().length > 0 ? (
            // Set as a footnote, in the title's typeface.
            <text x={layout.left} y={layout.height - 44} fontSize={23} fill={colors.inkMuted} fontFamily={theme.typography.display}>
              {`Source: ${content.sourceText}`}
            </text>
          ) : null}
        </g>
      </svg>
      <BackgroundLayer
        settings={background}
        width={canvas.width}
        height={canvas.height}
        parts={['vignette']}
        tone={tone}
      />
    </AbsoluteFill>
  );
};
