import React from 'react';
import type { ChartMoment, ChartMomentSide, ThemeColors } from '../../core/types';
import type { PlotLayout } from '../../core/chart/geometry';
import {
  arrowLayout,
  handDrawnEllipse,
  momentLabel,
  momentStateAt,
  momentTarget,
  momentZoomTransform,
  resolveSide,
  type Box,
  type MomentTarget,
} from '../../core/chart/moments';
import type { ChartDataset } from '../../core/types';

export interface MomentPlacement {
  /** The mark being pointed at, in chart pixels. */
  box: Box;
  /** For a period: the stretch of the plot it covers. */
  span: Box | null;
  value: number | null;
  category: string;
  series: string;
  /** Where the label goes when the moment leaves it on "auto" (a pie slice points outwards). */
  side?: Exclude<ChartMomentSide, 'auto'>;
}

export type MomentResolver = (target: MomentTarget, moment: ChartMoment) => MomentPlacement | null;

export interface ResolvedMoment {
  moment: ChartMoment;
  target: MomentTarget;
  placement: MomentPlacement;
}

/** Works out where each enabled moment points, dropping any whose category is not in the data. */
export function resolveMoments(
  moments: ChartMoment[] | undefined,
  dataset: ChartDataset,
  chartType: 'line' | 'bar' | 'pie',
  resolve: MomentResolver,
): ResolvedMoment[] {
  const resolved: ResolvedMoment[] = [];
  for (const moment of moments ?? []) {
    if (!moment.enabled) continue;
    const target = momentTarget(moment, dataset, chartType);
    if (!target) continue;
    const placement = resolve(target, moment);
    if (placement) resolved.push({ moment, target, placement });
  }
  return resolved;
}

/**
 * How visible a mark is while moments are on: marks a circle, arrow or
 * highlight is not pointing at fade back by the moment's "dim others".
 */
export function markOpacityAt(
  resolved: ResolvedMoment[],
  frame: number,
  fps: number,
  categoryIndex: number,
  seriesIndex: number,
): number {
  let opacity = 1;
  for (const { moment, target } of resolved) {
    if (moment.kind === 'period') continue;
    const { presence } = momentStateAt(moment, frame, fps);
    if (presence <= 0) continue;
    const inCategory = categoryIndex < 0 || (categoryIndex >= target.categoryIndex && categoryIndex <= target.categoryEndIndex);
    const inSeries = target.seriesIndex < 0 || seriesIndex < 0 || seriesIndex === target.seriesIndex;
    // A mark any active moment points at stays at full strength, even when two moments overlap.
    if (inCategory && inSeries) return 1;
    opacity = Math.min(opacity, 1 - moment.dimOthers * presence);
  }
  return opacity;
}

/** Whether a whole series (a line) is the one any active moment points at. */
export function seriesOpacityAt(resolved: ResolvedMoment[], frame: number, fps: number, seriesIndex: number): number {
  return markOpacityAt(resolved, frame, fps, -1, seriesIndex);
}

/** The push-in of whichever zooming moment is on, as an SVG transform, or ''. */
export function momentPlotTransform(resolved: ResolvedMoment[], frame: number, fps: number, layout: PlotLayout): string {
  let best: { transform: string; presence: number } | null = null;
  for (const { moment, placement } of resolved) {
    if (moment.zoom <= 1) continue;
    const { presence } = momentStateAt(moment, frame, fps);
    if (presence <= 0 || (best && best.presence >= presence)) continue;
    const box = moment.kind === 'period' && placement.span ? placement.span : placement.box;
    // A long bar is zoomed at its end, where its value and label are.
    const focus =
      moment.kind !== 'period' && box.height > box.width * 1.5
        ? { x: box.x + box.width / 2, y: box.y + Math.min(box.height / 2, 40) }
        : moment.kind !== 'period' && box.width > box.height * 1.5
          ? { x: box.x + box.width - Math.min(box.width / 2, 60), y: box.y + box.height / 2 }
          : { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    best = {
      presence,
      transform: momentZoomTransform(
        focus,
        { x: layout.centerX, y: layout.centerY },
        moment.zoom,
        presence,
      ),
    };
  }
  return best?.transform ?? '';
}

const LINE_BREAK = /\s*\/\/\s*|\n/;

/** Where an arrow's path begins, for the dot that marks its origin. */
const arrowStart = (path: string): { x: number; y: number } | null => {
  const match = /^M\s*(-?[\d.]+)[ ,]\s*(-?[\d.]+)/.exec(path.trim());
  return match ? { x: Number(match[1]), y: Number(match[2]) } : null;
};

const Label: React.FC<{
  text: string;
  x: number;
  y: number;
  anchor: 'start' | 'middle' | 'end';
  color: string;
  halo: string;
  opacity: number;
  size?: number;
  badge?: boolean;
  fontFamily?: string;
}> = ({ text, x, y, anchor, color, halo, opacity, size = 32, badge = false, fontFamily }) => {
  const lines = text.split(LINE_BREAK).filter((line) => line.length > 0);
  if (lines.length === 0 || opacity <= 0) return null;
  const lineHeight = size * 1.2;
  if (badge) {
    const width = Math.max(...lines.map((line) => line.length)) * size * 0.56 + 36;
    const height = lines.length * lineHeight + 18;
    const left = anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x;
    return (
      <g opacity={opacity}>
        <rect x={left} y={y - size - 6} width={width} height={height} rx={8} fill={color} />
        {lines.map((line, index) => (
          <text
            key={index}
            x={left + width / 2}
            y={y + index * lineHeight}
            fontSize={size}
            fontWeight={700}
            textAnchor="middle"
            fill={halo}
            fontFamily={fontFamily}
          >
            {line}
          </text>
        ))}
      </g>
    );
  }
  return (
    <g opacity={opacity}>
      {lines.map((line, index) => (
        <text
          key={index}
          x={x}
          y={y + index * lineHeight}
          fontSize={size * 1.08}
          fontWeight={600}
          fontStyle="italic"
          textAnchor={anchor}
          fill={color}
          stroke={halo}
          strokeWidth={8}
          strokeLinejoin="round"
          paintOrder="stroke"
          // Call-outs read as notes written on the chart, in the font pair's accent face.
          style={{ fontFamily: 'var(--font-accent, var(--font-display))' }}
        >
          {line}
        </text>
      ))}
    </g>
  );
};

/**
 * Draws the moments over a chart: hand-drawn circles, curved arrows,
 * highlight rings with a label badge, and shaded periods with everything
 * outside them faded back.
 */
export const ChartMoments: React.FC<{
  resolved: ResolvedMoment[];
  frame: number;
  fps: number;
  layout: PlotLayout;
  colors: ThemeColors;
  accent: string;
  orientation: 'vertical' | 'horizontal';
  format: (value: number) => string;
  fontFamily?: string;
}> = ({ resolved, frame, fps, layout, colors, accent, orientation, format, fontFamily }) => {
  const plot: Box = { x: layout.left, y: layout.top, width: layout.plotWidth, height: layout.plotHeight };
  return (
    <g>
      {resolved.map(({ moment, placement }, index) => {
        const state = momentStateAt(moment, frame, fps);
        if (state.presence <= 0) return null;
        const color = moment.color ?? accent;
        const text = momentLabel(moment.text, {
          value: placement.value === null ? '' : format(placement.value),
          category: placement.category,
          series: placement.series,
        });
        const { box } = placement;
        const cx = box.x + box.width / 2;
        const cy = box.y + box.height / 2;
        const key = moment.id;

        if (moment.kind === 'period' && placement.span) {
          const span = placement.span;
          const dim = moment.dimOthers * 0.6 * state.presence;
          const vertical = orientation === 'vertical';
          const reveal = state.draw;
          return (
            <g key={key}>
              {dim > 0 ? (
                vertical ? (
                  <>
                    <rect x={plot.x} y={plot.y} width={Math.max(0, span.x - plot.x)} height={plot.height} fill={colors.background} opacity={dim} />
                    <rect x={span.x + span.width} y={plot.y} width={Math.max(0, plot.x + plot.width - span.x - span.width)} height={plot.height} fill={colors.background} opacity={dim} />
                  </>
                ) : (
                  <>
                    <rect x={plot.x} y={plot.y} width={plot.width} height={Math.max(0, span.y - plot.y)} fill={colors.background} opacity={dim} />
                    <rect x={plot.x} y={span.y + span.height} width={plot.width} height={Math.max(0, plot.y + plot.height - span.y - span.height)} fill={colors.background} opacity={dim} />
                  </>
                )
              ) : null}
              <g opacity={state.presence}>
                {vertical ? (
                  <>
                    <rect x={span.x} y={span.y + span.height * (1 - reveal)} width={span.width} height={span.height * reveal} fill={color} opacity={0.13} />
                    <line x1={span.x} x2={span.x} y1={span.y} y2={span.y + span.height} stroke={color} strokeWidth={2.5} strokeDasharray="8 8" />
                    <line x1={span.x + span.width} x2={span.x + span.width} y1={span.y} y2={span.y + span.height} stroke={color} strokeWidth={2.5} strokeDasharray="8 8" />
                  </>
                ) : (
                  <>
                    <rect x={span.x} y={span.y} width={span.width * reveal} height={span.height} fill={color} opacity={0.13} />
                    <line x1={span.x} x2={span.x + span.width} y1={span.y} y2={span.y} stroke={color} strokeWidth={2.5} strokeDasharray="8 8" />
                    <line x1={span.x} x2={span.x + span.width} y1={span.y + span.height} y2={span.y + span.height} stroke={color} strokeWidth={2.5} strokeDasharray="8 8" />
                  </>
                )}
              </g>
              <Label
                text={text}
                x={vertical ? span.x + span.width / 2 : span.x + span.width - 16}
                y={vertical ? span.y + 44 : span.y + span.height / 2 + 11}
                anchor={vertical ? 'middle' : 'end'}
                color={color}
                halo={colors.background}
                opacity={state.label}
                fontFamily={fontFamily}
              />
            </g>
          );
        }

        if (moment.kind === 'circle') {
          // A tall bar is circled at its end, where its value is, not along its whole length.
          if (orientation === 'vertical' && box.height > 140) {
            const top = { x: box.x, y: box.y - 46, width: box.width, height: 100 };
            return renderCircle(top);
          }
          if (orientation === 'horizontal' && box.width > 180) {
            return renderCircle({ x: box.x + box.width - 70, y: box.y, width: 150, height: box.height });
          }
          return renderCircle(box);
        }

        function renderCircle(box: Box) {
          const cx = box.x + box.width / 2;
          const cy = box.y + box.height / 2;
          const rx = Math.max(52, box.width / 2 + 34);
          const ry = Math.max(44, box.height / 2 + 28);
          const side = resolveSide(moment.labelSide === 'auto' && placement.side ? placement.side : moment.labelSide, { x: cx - rx, y: cy - ry, width: rx * 2, height: ry * 2 }, plot);
          const labelPos =
            side === 'above'
              ? { x: cx, y: cy - ry - 26, anchor: 'middle' as const }
              : side === 'below'
                ? { x: cx, y: cy + ry + 48, anchor: 'middle' as const }
                : side === 'left'
                  ? { x: cx - rx - 22, y: cy + 11, anchor: 'end' as const }
                  : { x: cx + rx + 22, y: cy + 11, anchor: 'start' as const };
          return (
            <g key={key}>
              <path
                d={handDrawnEllipse(cx, cy, rx, ry, index + 3)}
                fill="none"
                stroke={color}
                strokeWidth={6}
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength={1}
                strokeDasharray={1}
                strokeDashoffset={1 - state.draw}
                opacity={Math.min(1, state.presence * 1.5)}
              />
              <Label text={text} {...labelPos} color={color} halo={colors.background} opacity={state.label} fontFamily={fontFamily} />
            </g>
          );
        }

        if (moment.kind === 'arrow') {
          const arrow = arrowLayout(box, plot, moment.labelSide === 'auto' && placement.side ? placement.side : moment.labelSide);
          return (
            <g key={key} opacity={Math.min(1, state.presence * 1.5)}>
              <path
                d={arrow.path}
                fill="none"
                stroke={color}
                strokeWidth={5}
                strokeLinecap="round"
                pathLength={1}
                strokeDasharray={1}
                strokeDashoffset={1 - state.draw}
              />
              <path d={arrow.head} fill={color} opacity={state.draw > 0.92 ? 1 : 0} />
              {arrowStart(arrow.path) ? <circle cx={arrowStart(arrow.path)!.x} cy={arrowStart(arrow.path)!.y} r={6} fill={color} opacity={state.draw > 0 ? 1 : 0} /> : null}
              <Label text={text} x={arrow.labelX} y={arrow.labelY} anchor={arrow.anchor} color={color} halo={colors.background} opacity={state.label} fontFamily={fontFamily} />
            </g>
          );
        }

        return renderHighlight();

        function renderHighlight() {
        // Highlight: a soft halo and ring on the mark, and a label badge beside it.
        const isPoint = box.width < 30 && box.height < 30;
        const side = resolveSide(moment.labelSide === 'auto' && placement.side ? placement.side : moment.labelSide, box, plot);
        const badgeY = side === 'below' ? box.y + box.height + 70 : box.y - (isPoint ? 40 : 76);
        const pulse = 1 + 0.08 * Math.sin((frame / fps) * Math.PI * 2 * 0.8);
        return (
          <g key={key}>
            <g opacity={state.presence}>
              {isPoint ? (
                <>
                  <circle cx={cx} cy={cy} r={34 * pulse * state.draw} fill={color} opacity={0.18} />
                  <circle cx={cx} cy={cy} r={18 * state.draw} fill="none" stroke={color} strokeWidth={5} />
                  <circle cx={cx} cy={cy} r={9} fill={color} stroke={colors.background} strokeWidth={3} />
                </>
              ) : (
                <rect
                  x={box.x - 8}
                  y={box.y - 8}
                  width={box.width + 16}
                  height={box.height + 16}
                  rx={8}
                  fill="none"
                  stroke={color}
                  strokeWidth={5}
                  pathLength={1}
                  strokeDasharray={1}
                  strokeDashoffset={1 - state.draw}
                />
              )}
            </g>
            <Label
              text={text}
              x={Math.min(plot.x + plot.width - 20, Math.max(plot.x + 20, cx))}
              y={badgeY}
              anchor="middle"
              color={color}
              halo={colors.background}
              opacity={state.label}
              size={30}
              badge
              fontFamily={fontFamily}
            />
          </g>
        );
        }
      })}
    </g>
  );
};
