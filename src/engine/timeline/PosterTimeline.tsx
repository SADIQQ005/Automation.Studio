import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import type { AssetRef, TimelinePoster, TimelineProject } from '../../core/types';
import { iconDataUrl, iconMarkup, isBuiltInIcon } from '../../core/motion/icons';
import {
  cardMotionAt,
  counterAt,
  entryMoment,
  entryYear,
  odometerDigits,
  stackCameraAt,
  stackLayout,
  stackTiming,
  timelineSequence,
  yearBlockWidth,
  type StackCard,
} from '../../core/timeline/poster';
import { BackgroundLayer } from '../background/BackgroundLayer';

/** Heavy figures squeezed narrow, like the condensed black type on the poster. */
const SQUEEZE = 0.78;
const GRAY_FILTER = 'timeline-poster-gray';

const PHOTO_ICON_COLORS = { ink: '#262626', light: '#F7F7F5', mid: '#ABABA6', accent: '#77776F' };

function pictureSource(assets: AssetRef[], id: string, poster: TimelinePoster): string | null {
  if (isBuiltInIcon(id)) return iconDataUrl(id, poster.grayscale ? PHOTO_ICON_COLORS : undefined);
  const asset = assets.find((entry) => entry.id === id);
  if (!asset) return null;
  if (asset.dataUrl) return asset.dataUrl;
  return asset.relativePath ? `/api/media?path=${encodeURIComponent(asset.relativePath)}` : null;
}

/** The year in heavy condensed figures, centred in its block. */
const YearFigures: React.FC<{ label: string; x: number; y: number; width: number; height: number; color: string }> = ({ label, x, y, width, height, color }) => {
  const size = height * 0.8;
  // Narrow the type, then shrink if a long label still would not fit.
  const natural = Array.from(label).length * size * 0.62 * SQUEEZE;
  const fit = Math.min(1, (width - height * 0.22) / Math.max(1, natural));
  const cx = x + width / 2;
  const baseline = y + height / 2 + size * 0.36 * fit;
  return (
    <text
      x={0}
      y={0}
      transform={`translate(${cx} ${baseline}) scale(${SQUEEZE * fit} ${fit})`}
      textAnchor="middle"
      fontWeight={900}
      fontSize={size}
      letterSpacing={-size * 0.02}
      fill={color}
      style={{ fontFamily: 'var(--font-display, "Inter Variable", sans-serif)', fontVariantNumeric: 'tabular-nums' }}
    >
      {label}
    </text>
  );
};

/** The picture panel: a print on pale paper, in black and white by default, with an optional caption. */
const PhotoPanel: React.FC<{ src: string | null; image: string; icon: boolean; x: number; y: number; width: number; height: number; poster: TimelinePoster; caption: string; clipId: string }> = ({
  src,
  image,
  icon,
  x,
  y,
  width,
  height,
  poster,
  caption,
  clipId,
}) => {
  const captionSize = height * 0.12;
  const showCaption = poster.showCaptions && caption.trim().length > 0;
  // Built-in drawings have room around them; draw them larger so they fill the print like a photo.
  const pad = icon ? -height * 0.06 : 0;
  const imageHeight = height - pad * 2 - (showCaption ? captionSize * 1.6 : 0);
  return (
    <g>
      <defs>
        <clipPath id={clipId}>
          <rect x={x} y={y} width={width} height={height} />
        </clipPath>
      </defs>
      <rect x={x} y={y} width={width} height={height} fill={poster.photoPaper} />
      {icon && isBuiltInIcon(image) ? (
        // Built-in drawings go inline so no rendered frame shows an empty print.
        <g clipPath={`url(#${clipId})`} filter={poster.grayscale ? `url(#${GRAY_FILTER})` : undefined}>
          <svg
            x={x + pad}
            y={y + pad}
            width={width - pad * 2}
            height={Math.max(1, imageHeight)}
            viewBox="0 0 200 200"
            preserveAspectRatio="xMidYMid meet"
            dangerouslySetInnerHTML={{ __html: iconMarkup(image, poster.grayscale ? PHOTO_ICON_COLORS : undefined) ?? '' }}
          />
        </g>
      ) : src ? (
        <image
          href={src}
          x={x + pad}
          y={y + pad}
          width={width - pad * 2}
          height={Math.max(1, imageHeight)}
          preserveAspectRatio={icon ? 'xMidYMid meet' : 'xMidYMid slice'}
          clipPath={`url(#${clipId})`}
          filter={poster.grayscale ? `url(#${GRAY_FILTER})` : undefined}
        />
      ) : null}
      {showCaption ? (
        <text x={x + width / 2} y={y + height - captionSize * 0.55} textAnchor="middle" style={{ fontFamily: 'var(--font-display, "Inter Variable", sans-serif)' }} fontWeight={700} fontSize={captionSize} fill="#333333" letterSpacing={0.3}>
          {caption.length > 34 ? `${caption.slice(0, 32)}…` : caption}
        </text>
      ) : null}
    </g>
  );
};

/** One card of the poster: the picture and the orange year block, side by side. */
const YearCard: React.FC<{ card: StackCard; poster: TimelinePoster; assets: AssetRef[] }> = ({ card, poster, assets }) => {
  const moment = entryMoment(card.entry);
  const src = pictureSource(assets, moment.image, poster);
  const photoX = card.photoLeft ? 0 : card.yearWidth;
  const yearX = card.photoLeft ? card.photoWidth : 0;
  return (
    <g>
      <PhotoPanel
        src={src}
        image={moment.image}
        icon={isBuiltInIcon(moment.image)}
        x={photoX}
        y={0}
        width={card.photoWidth}
        height={card.height}
        poster={poster}
        caption={moment.caption}
        clipId={`timeline-photo-${card.entry.id}`}
      />
      <rect x={yearX} y={0} width={card.yearWidth} height={card.height} fill={poster.card} />
      <YearFigures label={card.entry.label} x={yearX} y={0} width={card.yearWidth} height={card.height} color={poster.number} />
    </g>
  );
};

const Defs: React.FC = () => (
  <defs>
    <filter id={GRAY_FILTER} colorInterpolationFilters="sRGB">
      <feColorMatrix type="saturate" values="0" />
      <feComponentTransfer>
        <feFuncR type="linear" slope={1.08} intercept={-0.03} />
        <feFuncG type="linear" slope={1.08} intercept={-0.03} />
        <feFuncB type="linear" slope={1.08} intercept={-0.03} />
      </feComponentTransfer>
    </filter>
  </defs>
);

const Title: React.FC<{ project: TimelineProject; opacity: number }> = ({ project, opacity }) => {
  const { content, canvas } = project;
  if (!content.title.trim() && !content.subtitle.trim()) return null;
  const s = canvas.height / 1080;
  return (
    <g opacity={opacity}>
      <text x={0} y={0} transform={`translate(${90 * s} ${118 * s}) scale(${SQUEEZE} 1)`} style={{ fontFamily: 'var(--font-display, "Inter Variable", sans-serif)' }} fontWeight={900} fontSize={76 * s} fill="#FFFFFF" letterSpacing={-1}>
        {content.title}
      </text>
      <text x={90 * s} y={168 * s} style={{ fontFamily: 'var(--font-display, "Inter Variable", sans-serif)' }} fontWeight={500} fontSize={30 * s} fill="#A7A7A2">
        {content.subtitle}
      </text>
    </g>
  );
};

/** Cards fall one at a time and pile up, oldest at the bottom, to the stop year. */
/** The studio's centre light and ruled lines belong to the paper look; the poster is plain black. */
const posterBackground = (background: TimelineProject['background']) => ({ ...background, glow: 0, ruled: 0 });

export const StackTimeline: React.FC<{ project: TimelineProject }> = ({ project }) => {
  const frame = useCurrentFrame();
  const { canvas, content, animation, assets } = project;
  const background = posterBackground(project.background);
  const poster = content.poster;
  const sequence = timelineSequence(content);
  const hasTitle = Boolean(content.title.trim() || content.subtitle.trim());
  const layout = stackLayout(sequence, canvas, poster.cardHeight, poster.tiltLast, hasTitle);
  const timing = stackTiming(animation, sequence.length, canvas.fps);
  const shift = stackCameraAt(layout, frame, timing);
  return (
    <AbsoluteFill style={{ backgroundColor: poster.background, overflow: 'hidden' }}>
      <BackgroundLayer settings={background} width={canvas.width} height={canvas.height} parts={['texture', 'particles']} tone="dark" />
      <svg width={canvas.width} height={canvas.height} viewBox={`0 0 ${canvas.width} ${canvas.height}`} style={{ position: 'absolute', inset: 0 }}>
        <Defs />
        <Title project={project} opacity={Math.min(1, frame / 12)} />
        <g transform={`translate(0 ${shift.toFixed(2)})`}>
          {layout.cards.map((card, index) => {
            const motion = cardMotionAt(card, index, frame, timing, canvas.height);
            if (!motion.visible) return null;
            const cx = card.x + card.width / 2;
            const cy = card.y + card.height / 2;
            return (
              <g key={card.entry.id} transform={`translate(${card.x.toFixed(2)} ${(card.y + motion.dy).toFixed(2)}) rotate(${motion.rotation.toFixed(3)} ${(cx - card.x).toFixed(2)} ${(cy - card.y).toFixed(2)})`}>
                <YearCard card={card} poster={poster} assets={assets} />
              </g>
            );
          })}
        </g>
      </svg>
      <BackgroundLayer settings={background} width={canvas.width} height={canvas.height} parts={['vignette']} tone="dark" />
    </AbsoluteFill>
  );
};

/** One figure of the big counter, rolling up to the next like an odometer wheel. */
const DigitWheel: React.FC<{ x: number; baseline: number; width: number; size: number; current: number; next: number; roll: number; color: string; clipId: string; top: number; height: number }> = ({
  x,
  baseline,
  width,
  size,
  current,
  next,
  roll,
  color,
  clipId,
  top,
  height,
}) => {
  const travel = size * 0.8;
  const glyph = (digit: number, offset: number) => (
    <text
      x={0}
      y={0}
      transform={`translate(${(x + width / 2).toFixed(2)} ${(baseline + offset).toFixed(2)}) scale(${SQUEEZE} 1)`}
      textAnchor="middle"
      style={{ fontFamily: 'var(--font-display, "Inter Variable", sans-serif)' }}
      fontWeight={900}
      fontSize={size}
      fill={color}
    >
      {digit}
    </text>
  );
  return (
    <g>
      <defs>
        <clipPath id={clipId}>
          <rect x={x - width * 0.1} y={top} width={width * 1.2} height={height} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        {roll < 1 ? glyph(current, -roll * travel) : null}
        {roll > 0 ? glyph(next, (1 - roll) * travel) : null}
      </g>
    </g>
  );
};

/** One huge year in the background, rolling from year to year; the stop year's card drops in front at the end. */
export const CounterTimeline: React.FC<{ project: TimelineProject }> = ({ project }) => {
  const frame = useCurrentFrame();
  const { canvas, content, animation, assets } = project;
  const background = posterBackground(project.background);
  const poster = content.poster;
  const W = canvas.width;
  const H = canvas.height;
  const sequence = timelineSequence(content);
  const state = counterAt(sequence, animation, frame);
  const entry = sequence[Math.min(sequence.length - 1, state.index)];
  // Only the stop year gets its card, dropping in once the figures land on it.
  const atStop = state.index >= sequence.length - 1;
  const size = H * 0.72;
  // Centred in the frame: the figures' cap height is about 0.73 of the size.
  const baseline = H / 2 + size * 0.365;
  const cellWidth = size * 0.67 * SQUEEZE;
  const numeric = state.value !== null && state.from !== null && state.to !== null;
  const digitCount = numeric ? Math.max(String(Math.round(Math.max(state.from!, state.to!))).length, 1) : 0;
  const numberLeft = W / 2 - (digitCount * cellWidth) / 2;
  const digits = numeric ? odometerDigits(state.value!, digitCount, poster.countBetween, state.from!, state.to!, state.roll) : [];

  // The year's card: a picture with the year block, dropping in at the lower right.
  const h = poster.cardHeight * (H / 1080) * 1.3;
  const card: StackCard | null = entry && atStop
    ? {
        entry,
        x: W * 0.94 - (h * 1.6 + yearBlockWidth(entry.label, h)),
        y: H * 0.95 - h,
        width: h * 1.6 + yearBlockWidth(entry.label, h),
        height: h,
        photoWidth: h * 1.6,
        yearWidth: yearBlockWidth(entry.label, h),
        photoLeft: true,
        rotation: -3 + (entryYear(entry.label) ?? 0) % 3 * 2.5,
        row: 0,
      }
    : null;
  const p = state.cardProgress;
  const drop = (1 - p * p) * -(H * 0.9);
  return (
    <AbsoluteFill style={{ backgroundColor: poster.background, overflow: 'hidden' }}>
      <BackgroundLayer settings={background} width={W} height={H} parts={['texture', 'particles']} tone="dark" />
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute', inset: 0 }}>
        <Defs />
        <g opacity={Math.min(1, frame / 10)}>
          {numeric
            ? digits.map((digit, index) => (
                <DigitWheel
                  key={index}
                  x={numberLeft + index * cellWidth}
                  baseline={baseline}
                  width={cellWidth}
                  size={size}
                  current={digit.current}
                  next={digit.next}
                  roll={digit.roll}
                  color={poster.counterColor}
                  clipId={`timeline-digit-${index}`}
                  top={baseline - size * 0.745}
                  height={size * 0.76}
                />
              ))
            : entry
              ? (
                  <text x={0} y={0} transform={`translate(${W / 2} ${baseline}) scale(${SQUEEZE} 1)`} textAnchor="middle" style={{ fontFamily: 'var(--font-display, "Inter Variable", sans-serif)' }} fontWeight={900} fontSize={size * 0.6} fill={poster.counterColor}>
                    {entry.label}
                  </text>
                )
              : null}
        </g>
        <Title project={project} opacity={Math.min(1, frame / 12)} />
        {card ? (
          <g transform={`translate(${card.x.toFixed(2)} ${(card.y + drop).toFixed(2)}) rotate(${card.rotation} ${card.width / 2} ${card.height / 2})`}>
            <YearCard card={card} poster={poster} assets={assets} />
          </g>
        ) : null}
      </svg>
      <BackgroundLayer settings={background} width={W} height={H} parts={['vignette']} tone="dark" />
    </AbsoluteFill>
  );
};
