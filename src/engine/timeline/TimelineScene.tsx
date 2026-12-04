import { typographyVars } from '../../core/fonts';
import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import type { TimelineProject } from '../../core/types';
import { withAdaptiveTheme } from '../../core/colors';
import { isDarkColor } from '../../core/utils';
import { movingTextureEnabled } from '../../core/background';
import {
  resolveTimelineColors,
  timelineEdgeOpacity,
  timelineEntryOpacity,
  timelineEntryX,
  timelineFocusAt,
  timelineFocusRange,
  timelineFocusedIndex,
  timelineLayout,
} from '../../core/timeline/timeline';
import { BackgroundLayer } from '../background/BackgroundLayer';
import { CounterTimeline, StackTimeline } from './PosterTimeline';

const BAR_GRADIENT_ID = 'timeline-bar-gradient';
const TRACK_GRADIENT_ID = 'timeline-track-gradient';

export const TimelineScene: React.FC<{ project: TimelineProject }> = ({ project }) => {
  // The poster styles; the original scrolling strip is kept as the third.
  if (project.content.style === 'stack') return <StackTimeline project={project} />;
  if (project.content.style === 'counter') return <CounterTimeline project={project} />;
  return <StripTimeline project={project} />;
};

const StripTimeline: React.FC<{ project: TimelineProject }> = ({ project }) => {
  const frame = useCurrentFrame();
  const { canvas, theme, content, animation, background } = project;

  const adaptive = withAdaptiveTheme(theme, background.color);
  const sceneBackground = background.color ?? adaptive.colors.background;
  const tone = isDarkColor(sceneBackground) ? 'dark' : 'light';
  const colors = resolveTimelineColors(
    { ...adaptive, colors: { ...adaptive.colors, background: sceneBackground } },
    content.colors,
  );

  const layout = timelineLayout(canvas, content);
  const range = timelineFocusRange(content.entries, content);
  const focus = timelineFocusAt(frame, animation, range);
  const focusedIndex = timelineFocusedIndex(focus, content.entries.length);

  const fadeRatio =
    layout.edgeFadePx > 0 ? Math.min(0.45, layout.edgeFadePx / Math.max(1, canvas.width)) : 0;

  const entrance = Math.min(1, Math.max(0, frame / 12));
  const showMoving = movingTextureEnabled(background, false);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: sceneBackground,
        fontFamily: theme.typography.body,
        ...typographyVars(theme.typography),
        color: adaptive.colors.ink,
      }}
    >
      <BackgroundLayer
        settings={background}
        width={canvas.width}
        height={canvas.height}
        parts={showMoving ? ['moving', 'texture', 'particles'] : ['texture', 'particles']}
        tone={tone}
      />

      <svg
        width={canvas.width}
        height={canvas.height}
        viewBox={`0 0 ${canvas.width} ${canvas.height}`}
        style={{ display: 'block' }}
      >
        <defs>
          <linearGradient id={BAR_GRADIENT_ID} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor={colors.bar} stopOpacity={0} />
            <stop offset={fadeRatio} stopColor={colors.bar} stopOpacity={1} />
            <stop offset={1 - fadeRatio} stopColor={colors.bar} stopOpacity={1} />
            <stop offset="1" stopColor={colors.bar} stopOpacity={0} />
          </linearGradient>
          <linearGradient id={TRACK_GRADIENT_ID} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor={colors.track} stopOpacity={0} />
            <stop offset={fadeRatio} stopColor={colors.track} stopOpacity={1} />
            <stop offset={1 - fadeRatio} stopColor={colors.track} stopOpacity={1} />
            <stop offset="1" stopColor={colors.track} stopOpacity={0} />
          </linearGradient>
        </defs>

        <g opacity={entrance}>
          <text
            x={layout.anchorX}
            y={layout.titleY}
            fontFamily={theme.typography.display}
            fontSize={62}
            fontWeight={700}
            letterSpacing={-1.4}
            textAnchor="middle"
            fill={colors.title}
          >
            {content.title}
          </text>
          <text
            x={layout.anchorX}
            y={layout.subtitleY}
            fontSize={30}
            fontWeight={500}
            textAnchor="middle"
            fill={colors.subtitle}
          >
            {content.subtitle}
          </text>
        </g>

        <g>
          {content.entries.map((entry, index) => {
            const x = timelineEntryX(index, focus, layout);
            const isFocus = index === focusedIndex;
            const opacity =
              timelineEntryOpacity(index, focus) *
              timelineEdgeOpacity(x, canvas.width, layout.edgeFadePx);
            if (opacity <= 0.004) return null;
            return (
              <text
                key={entry.id}
                x={x}
                y={layout.labelBaseline}
                fontSize={isFocus ? layout.focusLabelSize : layout.mutedLabelSize}
                fontWeight={isFocus ? 700 : 500}
                textAnchor="middle"
                fill={isFocus ? colors.focusLabel : colors.mutedLabel}
                opacity={opacity}
              >
                {entry.label}
              </text>
            );
          })}
        </g>

        {focusedIndex >= 0 ? (
          <g>
            <path
              d={pointerPath(
                layout.anchorX,
                layout.pointerTipY,
                layout.pointerBaseY,
                layout.pointerHalfWidth,
              )}
              fill={colors.pointer}
              opacity={entrance}
            />
          </g>
        ) : null}

        <rect
          x={0}
          y={layout.barY}
          width={canvas.width}
          height={layout.barHeight}
          rx={layout.barHeight / 2}
          fill={`url(#${BAR_GRADIENT_ID})`}
          opacity={entrance}
        />
        <rect
          x={0}
          y={layout.trackY}
          width={canvas.width}
          height={layout.trackHeight}
          fill={`url(#${TRACK_GRADIENT_ID})`}
          opacity={entrance}
        />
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

function pointerPath(x: number, tipY: number, baseY: number, halfWidth: number): string {
  return `M ${x} ${tipY} L ${x - halfWidth} ${baseY} L ${x + halfWidth} ${baseY} Z`;
}
