import React from 'react';
import { geoAzimuthalEqualArea, geoCentroid, geoMercator, geoPath } from 'd3';
import { AbsoluteFill, Freeze, Img, OffthreadVideo, Sequence, getRemotionEnvironment, useCurrentFrame, useVideoConfig } from 'remotion';
import { MapScene } from '../maps/MapScene';
import { ChartScene } from '../charts/ChartScene';
import { TimelineScene } from '../timeline/TimelineScene';
import { VintageScene } from '../vintage/VintageScene';
import { MatchCutScene } from '../matchcut/MatchCutScene';
import { mediaUrl } from '../../core/vintage/media';
import type { AssetRef, ChartProject, MapProject, MatchCutProject, MotionElement, MotionPalette, MotionParallaxLayer, MotionProject, ThemeTypography, TimelineProject, VintageProject } from '../../core/types';
import { parseProject } from '../../core/schema';
import {
  arrowGeometry,
  cameraAt,
  type CameraView,
  displayText,
  elementBox,
  elementStateAt,
  flowGeometry,
  anchorPoint,
  anchorCentre,
  type ElementState,
} from '../../core/motion/animate';
import { isDarkColor } from '../../core/utils';
import { BackgroundLayer } from '../background/BackgroundLayer';
import { fontFace, fontPair, pairStacks } from '../../core/fonts';
import { DEFAULT_ICON_COLORS, findBuiltInIcon, iconDataUrl, iconMarkup, isBuiltInIcon, type IconColors } from '../../core/motion/icons';
import { refinedLook, cardCaptionWidth, cardNameSize, cardNoteSize, gridColumns, TRAY_COLUMNS, trayGeometry } from '../../core/motion/story';
import { bracePath, quadAtDistance, quadLength } from '../../core/motion/marks';
import { findFlag, flagMarkup } from '../../core/infographic/flags';
import { countryById, findCountry } from '../../core/map/data';
import { mainPolygonsLonLat } from '../../core/map/story';
import { filledSegments, formatMeterValue, gaugeDash, meterFraction } from '../../core/infographic/meters';

/**
 * Faces come from the project's font pair through CSS variables set at the scene root, so one
 * element (or one stretch of the story) can switch pair or face by setting them on itself.
 */
const FONTS: Record<MotionElement['font'], string> = {
  sans: 'var(--font-body)',
  serif: 'var(--font-display)',
  condensed: 'var(--font-display)',
  mono: 'var(--font-accent)',
};

/** The colours built-in icons are drawn in, taken from the scene so they always match. */
const iconColors = (palette: MotionPalette, tint?: string | null): IconColors =>
  refinedLook(palette)
    ? {
        // Flat tonal drawings: pale faces, mid-tone bodies, deep shading and fine deep lines.
        ink: palette.deep ?? palette.accent,
        light: palette.pale ?? palette.card,
        mid: tint ?? palette.tone ?? palette.accent,
        accent: tint ?? palette.accent,
        alternate: palette.pen,
        line: 1.6,
      }
    : {
        ...DEFAULT_ICON_COLORS,
        ink: tint ?? palette.ink,
        light: palette.card,
        mid: tint ?? DEFAULT_ICON_COLORS.mid,
        accent: tint ?? palette.accent,
        alternate: tint ?? palette.highlight,
      };

/** A soft shadow that seats an object on the page, as a real edit would. */
const softShadow = (size: number, strength = 1) => `0 ${(size * 0.035).toFixed(1)}px ${(size * 0.09).toFixed(1)}px rgba(22, 32, 36, ${(0.16 * strength).toFixed(3)}), 0 ${(size * 0.008).toFixed(1)}px ${(size * 0.018).toFixed(1)}px rgba(22, 32, 36, ${(0.12 * strength).toFixed(3)})`;

const clamp01 = (value: number) => (value < 0 ? 0 : value > 1 ? 1 : value);

/** Words wrapped in a red-pen double underline that draws itself in. */
const Underlined: React.FC<{ children: React.ReactNode; color: string; progress: number; seed: string; size: number }> = ({
  children,
  color,
  progress,
  seed,
  size,
}) => {
  void seed;
  const paths = ['M 1 8 L 99 8', 'M 5 17 L 95 17'];
  return (
    <span style={{ position: 'relative', display: 'inline-block' }}>
      {children}
      <svg
        viewBox="0 0 100 24"
        preserveAspectRatio="none"
        style={{
          position: 'absolute',
          left: '-3%',
          width: '106%',
          top: '100%',
          marginTop: -size * 0.1,
          height: size * 0.34,
          overflow: 'visible',
          // Revealed left to right like a pen stroke (a dash reveal breaks up on a stretched path).
          clipPath: `inset(-50% ${((1 - clamp01(progress)) * 100).toFixed(2)}% -50% -2%)`,
        }}
      >
        {paths.map((d, index) => (
          <path
            key={index}
            d={d}
            fill="none"
            stroke={color}
            strokeWidth={index ? Math.max(2, size * 0.05) : Math.max(3, size * 0.075)}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            opacity={index ? (progress > 0.45 ? 0.7 : 0) : 1}
          />
        ))}
      </svg>
    </span>
  );
};

/** Text on a flat highlight block that sweeps in from the left. */
const Highlighted: React.FC<{ children: React.ReactNode; color: string; progress: number; seed: string; size: number }> = ({
  children,
  color,
  progress,
  seed,
  size,
}) => {
  void seed;
  return (
  <span style={{ position: 'relative', display: 'inline-block', padding: `0 ${size * 0.08}px` }}>
    {/* A real highlighter stroke: a little uneven, a touch tilted, and see-through so the ink shows. */}
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      style={{
        position: 'absolute',
        left: -size * 0.04,
        right: -size * 0.04,
        top: '22%',
        width: `calc(100% + ${size * 0.08}px)`,
        height: '72%',
        overflow: 'visible',
        mixBlendMode: 'multiply',
        transform: 'rotate(-0.8deg)',
        clipPath: `inset(-10% ${((1 - clamp01(progress)) * 100).toFixed(2)}% -10% -2%)`,
      }}
    >
      <path d="M1 14 Q30 6 60 10 T99 8 L100 90 Q70 96 40 92 T0 94 Z" fill={color} opacity={0.88} />
    </svg>
    <span style={{ position: 'relative' }}>{children}</span>
  </span>
  );
};


/** Text colours a beat can ask for: a yellow highlighter for attention, red for heavy words. */
const markerColor = (palette: MotionPalette) => palette.marker ?? '#F7DC4A';
const alarmColor = (palette: MotionPalette) => palette.alarm ?? '#C1121F';

type RichPart = { text: string; mark: 'none' | 'attention' | 'heavy' };

/** "The *price* of rice fell !!overnight!!" → plain, highlighted and red parts. */
export const richParts = (text: string): RichPart[] =>
  text
    .split(/(!![^!]+!!|\*[^*]+\*)/)
    .filter(Boolean)
    .map((part) =>
      part.startsWith('!!') && part.endsWith('!!') && part.length > 4
        ? { text: part.slice(2, -2), mark: 'heavy' as const }
        : part.startsWith('*') && part.endsWith('*') && part.length > 2
          ? { text: part.slice(1, -1), mark: 'attention' as const }
          : { text: part.replace(/\*|!!/g, ''), mark: 'none' as const },
    );

/** The text a beat wrote, without its colour marks. */
export const plainText = (text: string) => richParts(text).map((part) => part.text).join('');

/**
 * Text with its colour marks drawn: highlighted words get a yellow highlighter swipe behind them
 * (drawn on as the text lands), heavy words turn red. `limit` shows only the first characters
 * (for typed captions).
 */
const RichText: React.FC<{ text: string; palette: MotionPalette; progress?: number; limit?: number; seed?: string; size: number; onDark?: boolean }> = ({
  text,
  palette,
  progress = 1,
  limit,
  seed = '',
  size,
  onDark = false,
}) => {
  let left = limit ?? Number.POSITIVE_INFINITY;
  // On charcoal (the edit look) and over photos, marked words take the colour themselves.
  const dark = onDark || palette.look === 'edit';
  return (
    <>
      {richParts(text).map((part, index) => {
        if (left <= 0) return null;
        const shown = part.text.slice(0, Math.max(0, left));
        left -= part.text.length;
        if (part.mark === 'heavy') return <span key={index} style={{ color: dark && !palette.alarm ? '#FF4D4D' : alarmColor(palette), fontWeight: 'bolder' }}>{shown}</span>;
        // Over a dark photo a highlighter would turn muddy, so the words themselves take the colour.
        if (part.mark === 'attention' && dark) return <span key={index} style={{ color: markerColor(palette) }}>{shown}</span>;
        if (part.mark === 'attention')
          return (
            <Highlighted key={index} color={markerColor(palette)} progress={progress} seed={`${seed}-${index}`} size={size}>
              {shown}
            </Highlighted>
          );
        return <React.Fragment key={index}>{shown}</React.Fragment>;
      })}
    </>
  );
};

/** Splits "Why factories are leaving *Germany*" into plain and marked parts. */
const markedParts = (text: string): { text: string; marked: boolean }[] =>
  text
    .split(/(\*[^*]+\*)/)
    .filter(Boolean)
    .map((part) =>
      part.startsWith('*') && part.endsWith('*') && part.length > 2 ? { text: part.slice(1, -1), marked: true } : { text: part.replace(/\*/g, ''), marked: false },
    );


const assetSource = (assets: AssetRef[], id: string | null, palette?: MotionPalette, tint?: string | null): string | null => {
  if (!id) return null;
  if (isBuiltInIcon(id)) return iconDataUrl(id, palette ? iconColors(palette, tint) : DEFAULT_ICON_COLORS);
  const asset = assets.find((entry) => entry.id === id);
  if (!asset) return null;
  if (asset.dataUrl) return asset.dataUrl;
  return asset.relativePath ? `/api/media?path=${encodeURIComponent(asset.relativePath)}` : null;
};

/** Where renders reach video clips (the render server says; CLI renders fall back to the dev server). */
const DEFAULT_MEDIA_ORIGIN = 'http://localhost:3000';
const MediaOriginContext = React.createContext<string | null>(null);

/** A video clip that plays from when its shot comes in, muted, holding its last frame if it runs out. */
const ClipFrames: React.FC<{ src: string; from: number; speed: number; available: number; fit: 'cover' | 'contain'; position: string }> = ({ src, from, speed, available, fit, position }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <Freeze frame={Math.max(0, Math.min(frame, available - 1))} active={frame >= available}>
      <OffthreadVideo src={src} muted trimBefore={Math.round(from * fps)} playbackRate={speed} style={{ width: '100%', height: '100%', objectFit: fit, objectPosition: position }} />
    </Freeze>
  );
};

const ClipMedia: React.FC<{ asset: AssetRef; layer?: Pick<MotionParallaxLayer, 'from' | 'speed'> | null; startAt: number; fit?: 'cover' | 'contain'; position?: string }> = ({ asset, layer, startAt, fit = 'cover', position = '50% 50%' }) => {
  const origin = React.useContext(MediaOriginContext);
  const { fps } = useVideoConfig();
  const src = mediaUrl(asset.relativePath, origin ?? (getRemotionEnvironment().isRendering ? DEFAULT_MEDIA_ORIGIN : null));
  if (!src) return null;
  const from = Math.max(0, layer?.from ?? 0);
  const speed = layer?.speed ?? 1;
  // Frames of the shot the clip can fill before it runs out, played at its speed.
  const available = asset.duration ? Math.max(1, Math.floor(((asset.duration - from) * fps) / speed)) : Number.POSITIVE_INFINITY;
  return (
    <Sequence from={Math.round(startAt * fps)} layout="none">
      <ClipFrames src={src} from={from} speed={speed} available={available} fit={fit} position={position} />
    </Sequence>
  );
};

/** The wrapper every boxed element shares: position, entrance transform, blur and wipe. */
/** Where the camera is looking; elements are placed through it one by one (see CameraContext). */
const CameraContext = React.createContext<{ view: CameraView; width: number; height: number; fade: number }>({
  view: { x: 960, y: 540, zoom: 1 },
  width: 1920,
  height: 1080,
  fade: 1,
});

const Frame: React.FC<{
  element: MotionElement;
  state: ElementState;
  width?: number | 'auto';
  height?: number | 'auto';
  children: React.ReactNode;
}> = ({ element, state, width = element.width, height = element.height, children }) => {
  const { view, width: frameWidth, height: frameHeight, fade } = React.useContext(CameraContext);
  // The camera is applied to each element rather than to a wrapper, so a
  // picture can still multiply onto the background (a transformed wrapper
  // would isolate it and bring back the white paper).
  const left = frameWidth / 2 + (element.x - view.x) * view.zoom;
  const top = frameHeight / 2 + (element.y - view.y) * view.zoom;
  // Faded back to grey once the story has moved past it.
  const dim = element.dimAt === null || element.dimAt === undefined ? 0 : dimAmount(element, element.enterAt + state.since);
  const filters = [state.blur > 0.05 ? `blur(${state.blur.toFixed(2)}px)` : '', dim > 0.01 ? `grayscale(${(dim * 0.9).toFixed(2)})` : ''].filter(Boolean).join(' ');
  // Text that sits still over a moving picture (the year in the corner, a card, a pinned note) is kept on a
  // layer of its own, at whole pixels. Otherwise Chrome folds it in and out of the layers of whatever moves
  // under it (the leaned map, badges, a zoom) from one frame to the next, redrawing it each time, and on a
  // graphics card it can be shown a frame before it is redrawn: the text blinks, in the preview and in
  // renders alike.
  const steady = element.pinned || element.textStyle === 'year' || element.textStyle === 'card';
  // ...and that layer is made new on every frame. In a render the leaned map is a new, very large layer on
  // every frame; to make room for it the browser can drop the picture it kept of a small layer that did not
  // change, and the frame is then taken without it (the year in the corner vanishing for single frames).
  // A layer made new on the frame is always drawn before the frame is taken.
  const frame = useCurrentFrame();
  return (
  <div
    key={steady && element.kind === 'text' ? `steady-${frame}` : undefined}
    style={{
      position: 'absolute',
      left: steady ? Math.round(left) : left,
      top: steady ? Math.round(top) : top,
      // 'opacity' (not 'transform'): a layer marked for transform keeps the sharpness it was first drawn at,
      // so text that scaled in would stay soft.
      willChange: steady ? 'opacity' : undefined,
      width: width === 'auto' ? undefined : width,
      height: height === 'auto' ? undefined : height,
      transform: `translate(-50%, -50%) translate(${state.dx * view.zoom}px, ${state.dy * view.zoom}px) rotate(${element.rotation}deg) scale(${state.scale * view.zoom})`,
      opacity: state.opacity * fade * (1 - dim * 0.55),
      // Built-in drawings have no white to hide, and a blend mode makes the
      // browser recomposite everything under the element on every frame.
      mixBlendMode: element.kind === 'image' && element.blendWhite && !isBuiltInIcon(element.assetId ?? '') ? 'multiply' : undefined,
      filter: filters || undefined,
      clipPath: state.wipe < 1 ? `inset(-20% ${((1 - state.wipe) * 100).toFixed(2)}% -20% -20%)` : undefined,
      display: 'flex',
      alignItems: 'center',
      justifyContent: element.align === 'left' ? 'flex-start' : element.align === 'right' ? 'flex-end' : 'center',
    }}
  >
    {children}
  </div>
  );
};

const Disc: React.FC<{ element: MotionElement; palette: MotionPalette }> = ({ element, palette }) => {
  if (!element.disc) return null;
  const size = Math.min(element.width, element.height) * element.discScale;
  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        top: '50%',
        width: size,
        height: size,
        transform: 'translate(-50%, -50%)',
        borderRadius: '50%',
        background: element.discColor ?? palette.accent,
        opacity: 0.24,
      }}
    />
  );
};

/** How full an object is at this moment (0 to its level), rising smoothly over about 1.6 s. */
const levelNow = (element: MotionElement, t: number) => {
  if (element.level === undefined || element.level === null) return null;
  const from = element.levelFrom ?? 0;
  return from + (element.level - from) * smooth(progressFrom(element.levelAt ?? element.enterAt, t, 1.6));
};

/** Built-in drawings leave a margin in their square; the fill runs over the drawing itself. */
const drawingSpan = (element: MotionElement) => (isBuiltInIcon(element.assetId ?? '') ? { top: 0.1, bottom: 0.9 } : { top: 0, bottom: 1 });

/**
 * The figure riding the fill line: a short tick at the line and the amount beside it, counting up
 * as the object fills ("72%"), in the display face, ink-coloured, no box.
 */
const LevelLabel: React.FC<{ element: MotionElement; level: number; top: number; left: number; palette: MotionPalette }> = ({ element, level, top, left, palette }) => {
  const full = element.level ?? 0;
  const done = full > 0 ? level / full : 1;
  const raw = element.levelLabel ?? '';
  const number = /^(\d+(?:\.\d+)?)%$/.exec(raw);
  const shown = number ? `${Math.round(level * 100)}%` : raw;
  const size = Math.max(30, Math.min(64, element.width * 0.12));
  return (
    <div style={{ position: 'absolute', left, top, transform: 'translateY(-50%)', display: 'flex', alignItems: 'center', gap: size * 0.3, opacity: clamp01(done * 4), pointerEvents: 'none' }}>
      <div style={{ width: size * 0.9, height: 2, background: palette.ink, opacity: 0.55 }} />
      <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: size, color: palette.ink, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{shown}</span>
    </div>
  );
};

const ImageElement: React.FC<{ element: MotionElement; state: ElementState; assets: AssetRef[]; palette: MotionPalette }> = ({
  element,
  state,
  assets,
  palette,
}) => {
  const src = assetSource(assets, element.assetId, palette, element.color);
  const level = levelNow(element, sceneSecond(element, state));
  if (src && level !== null) {
    // Filling a real object: the empty part is a pale grey ghost of it, the full part its own colours.
    const span = drawingSpan(element);
    const line = span.bottom - (span.bottom - span.top) * level;
    const picture = (style: React.CSSProperties) => (
      <Img src={src} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: element.fit, borderRadius: element.cornerRadius, ...style }} />
    );
    return (
      <Frame element={element} state={state}>
        {picture({ filter: 'grayscale(1) brightness(1.18) contrast(0.7)', opacity: 0.45 })}
        {picture({ clipPath: `inset(${(line * 100).toFixed(2)}% 0 0 0)` })}
        {/* A tinted wash inside the object's own outline, below the fill line, so it reads like it is filling up. */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: palette.tone ?? palette.accent,
            opacity: 0.38,
            mixBlendMode: 'multiply',
            WebkitMaskImage: `url("${src}")`,
            maskImage: `url("${src}")`,
            WebkitMaskSize: 'contain',
            maskSize: 'contain',
            WebkitMaskRepeat: 'no-repeat',
            maskRepeat: 'no-repeat',
            WebkitMaskPosition: 'center',
            maskPosition: 'center',
            clipPath: `inset(${(line * 100).toFixed(2)}% 0 0 0)`,
          }}
        />
        {element.levelLabel ? <LevelLabel element={element} level={level} top={line * element.height} left={element.width * (isBuiltInIcon(element.assetId ?? '') ? 0.86 : 1.02)} palette={palette} /> : null}
      </Frame>
    );
  }
  return (
    <Frame element={element} state={state}>
      <Disc element={element} palette={palette} />
      {src ? (
        <Img
          src={src}
          style={{
            position: 'relative',
            width: '100%',
            height: '100%',
            objectFit: element.fit,
            borderRadius: element.cornerRadius,
            // Over its own disc too, not just over the background.
            mixBlendMode: element.blendWhite && element.disc && !isBuiltInIcon(element.assetId ?? '') ? 'multiply' : undefined,
            filter: element.grayscale > 0 ? `grayscale(${element.grayscale})` : undefined,
          }}
        />
      ) : (
        <div
          style={{
            position: 'relative',
            width: '100%',
            height: '100%',
            border: `3px dashed ${palette.muted}`,
            borderRadius: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: palette.muted,
            fontFamily: 'var(--font-body)',
            fontSize: 28,
          }}
        >
          {element.name || 'Image'} — no picture yet
        </div>
      )}
    </Frame>
  );
};

const lines = (text: string) => text.split('\n');

const TextElement: React.FC<{ element: MotionElement; state: ElementState; palette: MotionPalette }> = ({ element, state, palette }) => {
  const text = displayText(element.text, state, element.countUp);
  const font = FONTS[element.font];
  const color = element.color ?? palette.ink;
  // Highlighter swipes draw on once the words have landed.
  const swipe = clamp01((state.since - element.enterDuration * 0.7) / 0.55);
  const rich = (value: string, extra: { limit?: number; seed?: string } = {}) => (
    <RichText text={value} palette={palette} progress={swipe} size={element.fontSize} seed={extra.seed ?? element.id} limit={extra.limit} />
  );
  const base: React.CSSProperties = {
    fontFamily: font,
    fontSize: element.fontSize,
    fontWeight: element.fontWeight,
    letterSpacing: element.letterSpacing,
    textTransform: element.uppercase ? 'uppercase' : undefined,
    textAlign: element.align,
    lineHeight: 1.18,
    whiteSpace: 'pre-wrap',
    // In the edit look text often sits on photos: a soft shadow keeps it readable without a box.
    textShadow: palette.look === 'edit' ? '0 2px 14px rgba(0,0,0,0.55), 0 1px 3px rgba(0,0,0,0.45)' : undefined,
  };
  const blockAlign = element.align === 'center' ? 'center' : element.align === 'right' ? 'flex-end' : 'flex-start';
  const subtext = element.subtext ? (
    <span style={{ fontFamily: 'var(--font-body)', fontSize: element.fontSize * 0.5, fontWeight: 500, color: palette.muted, textAlign: element.align, marginTop: element.fontSize * 0.12, lineHeight: 1.25, whiteSpace: 'pre-wrap' }}>
      {rich(element.subtext, { seed: `${element.id}-sub` })}
    </span>
  ) : null;

  // Tags, chips and label boxes are plain words now: no pill, strip or box behind them.
  if (element.textStyle === 'tag' || element.textStyle === 'box') {
    return (
      <Frame element={element} state={state} height="auto">
        <div
          style={{
            ...base,
            fontFamily: element.textStyle === 'box' ? 'var(--font-display)' : FONTS[element.font],
            fontWeight: Math.max(element.fontWeight, 600),
            color: element.color && element.color !== palette.onAccent ? element.color : palette.ink,
            whiteSpace: element.textStyle === 'box' ? 'pre' : 'pre-wrap',
            textAlign: element.textStyle === 'box' ? 'center' : element.align,
            lineHeight: 1.16,
            maxWidth: element.textStyle === 'box' ? undefined : element.width,
          }}
        >
          {rich(text)}
        </div>
      </Frame>
    );
  }

  if (element.textStyle === 'lower') {
    // A lower third: a short green rule draws, the name slides in after it, the description under.
    const rule = smooth(clamp01(state.since / 0.45));
    const words = smooth(clamp01((state.since - 0.12) / 0.6));
    return (
      <Frame element={element} state={{ ...state, dx: 0, opacity: state.opacity }} height="auto">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', maxWidth: element.width }}>
          <div style={{ width: 72 * rule, height: 5, background: palette.accent, marginBottom: element.fontSize * 0.22 }} />
          <div style={{ overflow: 'hidden', paddingBottom: 6 }}>
            <div style={{ ...base, fontFamily: 'var(--font-display)', color, lineHeight: 1.04, textAlign: 'left', transform: `translateX(${((1 - words) * -40).toFixed(1)}px)`, opacity: words }}>
              {rich(text)}
            </div>
          </div>
          {element.subtext ? (
            <div style={{ ...base, fontFamily: 'var(--font-body)', fontSize: element.fontSize * 0.52, fontWeight: 500, color: palette.muted, textAlign: 'left', marginTop: element.fontSize * 0.1, opacity: smooth(clamp01((state.since - 0.35) / 0.6)) }}>
              {rich(element.subtext, { seed: `${element.id}-sub` })}
            </div>
          ) : null}
        </div>
      </Frame>
    );
  }

  if (element.textStyle === 'card') {
    // A short statement on a dark card; "danger" edges it in a soft blood red, a warning that something
    // has gone badly wrong, never gore.
    const size = element.fontSize;
    const danger = element.subtext === 'danger';
    return (
      <Frame element={element} state={state} height="auto">
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <span
            style={{
              fontFamily: '"Montserrat Variable", "Montserrat", "Inter Variable", sans-serif',
              fontWeight: element.fontWeight,
              fontSize: size,
              lineHeight: 1.18,
              color: '#F4F1EA',
              background: danger
                ? 'radial-gradient(ellipse at 50% 50%, rgba(24,20,20,0.96) 55%, rgba(70,10,10,0.96) 100%)'
                : 'rgba(20, 22, 21, 0.94)',
              // The same plate as the year in the corner.
              borderRadius: size * 0.3,
              padding: `${size * 0.42}px ${size * 0.72}px`,
              border: danger ? `${Math.max(2, size * 0.035)}px solid rgba(150, 18, 18, 0.9)` : 'none',
              boxShadow: danger
                ? `0 0 ${size * 0.5}px ${size * 0.12}px rgba(140, 12, 12, 0.6), 0 0 ${size * 1.2}px ${size * 0.3}px rgba(110, 0, 0, 0.35), inset 0 0 ${size * 0.45}px rgba(120, 0, 0, 0.55)`
                : `0 ${size * 0.12}px ${size * 0.3}px rgba(0,0,0,0.35)`,
              whiteSpace: 'nowrap',
            }}
          >
            {plainText(element.text)}
          </span>
        </div>
      </Frame>
    );
  }

  if (element.textStyle === 'year') {
    // The year being talked about, alone on a dark rounded plate in the top right corner, set like the
    // plates on the map.
    const size = element.fontSize;
    return (
      <Frame element={element} state={state} height="auto">
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <span
            style={{
              fontFamily: '"Montserrat Variable", "Montserrat", "Inter Variable", sans-serif',
              fontWeight: 700,
              fontSize: size,
              lineHeight: 1.18,
              color: '#F4F1EA',
              background: 'rgba(20, 22, 21, 0.94)',
              borderRadius: size * 0.3,
              padding: `${size * 0.42}px ${size * 0.72}px`,
              boxShadow: `0 ${size * 0.12}px ${size * 0.3}px rgba(0,0,0,0.35)`,
              fontVariantNumeric: 'tabular-nums',
              whiteSpace: 'nowrap',
            }}
          >
            {plainText(element.text)}
          </span>
        </div>
      </Frame>
    );
  }

  if (element.textStyle === 'dateline') {
    // A dateline: the place in letter-spaced capitals, the year after it in green.
    return (
      <Frame element={element} state={state} height="auto">
        <div style={{ ...base, fontFamily: 'var(--font-body)', textTransform: 'uppercase', letterSpacing: element.fontSize * 0.22, textAlign: 'left', color, display: 'flex', alignItems: 'center', gap: element.fontSize * 0.7 }}>
          <span>{plainText(text)}</span>
          {element.subtext ? (
            <>
              <span style={{ width: element.fontSize * 1.2, height: 2, background: palette.accent, opacity: 0.9 }} />
              <span style={{ color: palette.accent }}>{plainText(element.subtext)}</span>
            </>
          ) : null}
        </div>
      </Frame>
    );
  }

  if (element.textStyle === 'mono') {
    // Typewritten words; the full text stays in place, invisible, so lines never jump while typing.
    const typed = plainText(text).length;
    return (
      <Frame element={element} state={state} height="auto">
        {/* The story sets the line breaks, so the words never re-wrap: a one-line phrase stays on one line. */}
        <div
          style={{
            ...base,
            // "| serif": an engraved display serif, spaced out a little, in one even colour.
            ...(element.font === 'serif'
              ? { fontFamily: "'Bodoni 72', 'Didot', 'Playfair Display', 'EB Garamond', Georgia, serif", letterSpacing: '0.08em' }
              : element.font === 'mono'
                ? { fontFamily: 'var(--font-accent)' }
                : element.font === 'condensed'
                  ? // Typed captions in short, heavy capitals, whatever the edit's display face is.
                    { fontFamily: '"Montserrat Variable", "Montserrat", "Arial Black", sans-serif', letterSpacing: '0.03em', fontWeight: 800 }
                  : { fontFamily: font }),
            color,
            position: 'relative',
            lineHeight: 1.22,
            whiteSpace: 'pre',
          }}
        >
          <span style={{ opacity: 0 }}>{plainText(element.text)}</span>
          <span style={{ position: 'absolute', left: 0, right: 0, top: 0 }}>{rich(element.text, { limit: typed })}</span>
        </div>
      </Frame>
    );
  }

  if (element.textStyle === 'number' || element.textStyle === 'ledger') {
    return (
      <Frame element={element} state={state} height="auto">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: blockAlign, maxWidth: element.width }}>
          <span style={{ ...base, color, fontFamily: 'var(--font-display)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', letterSpacing: -element.fontSize * 0.02 }}>{rich(text)}</span>
          {subtext}
        </div>
      </Frame>
    );
  }

  if ((element.textStyle === 'highlight' || element.textStyle === 'underline') && palette.look === 'edit') {
    return (
      <Frame element={element} state={state} height="auto">
        <div style={{ ...base, color: markerColor(palette), maxWidth: element.width }}>
          {lines(text).map((line, index) => (
            <div key={index}>{line ? rich(line.replace(/\*/g, ''), { seed: `${element.id}-${index}` }) : ' '}</div>
          ))}
          {subtext}
        </div>
      </Frame>
    );
  }

  if (element.textStyle === 'highlight' || element.textStyle === 'underline') {
    // The whole line gets the yellow highlighter (underlines are not used any more).
    return (
      <Frame element={element} state={state} height="auto">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: blockAlign, gap: element.fontSize * 0.28, maxWidth: element.width }}>
          {lines(text).map((line, index) => (
            <Highlighted key={index} color={element.fill ?? markerColor(palette)} progress={clamp01(state.mark * 1.15 - index * 0.15)} seed={`${element.id}-${index}`} size={element.fontSize}>
              <span style={{ ...base, color, whiteSpace: 'pre' }}>{line ? rich(line.replace(/\*/g, ''), { seed: `${element.id}-${index}` }) : ' '}</span>
            </Highlighted>
          ))}
          {subtext}
        </div>
      </Frame>
    );
  }

  if (element.textStyle === 'smallcaps' || element.textStyle === 'kicker' || element.textStyle === 'label') {
    return (
      <Frame element={element} state={state} height="auto">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: blockAlign, maxWidth: element.width }}>
          <span
            style={{
              ...base,
              fontVariantCaps: 'all-small-caps',
              letterSpacing: `${(0.08 + element.letterSpacing / 100).toFixed(3)}em`,
              textTransform: undefined,
              color: element.color ?? palette.muted,
            }}
          >
            {rich(text)}
          </span>
          {subtext}
        </div>
      </Frame>
    );
  }

  if (element.textStyle === 'note' || element.textStyle === 'footnote' || element.textStyle === 'section' || element.textStyle === 'caption') {
    const style: React.CSSProperties =
      element.textStyle === 'note'
        ? { fontFamily: 'var(--font-accent)', fontWeight: Math.min(element.fontWeight, 500), color: element.color ?? palette.ink, lineHeight: 1.15 }
        : element.textStyle === 'section'
          ? { fontFamily: 'var(--font-display)', fontWeight: 700, color: element.color ?? palette.ink, lineHeight: 1 }
          : element.textStyle === 'caption'
            ? { fontFamily: FONTS[element.font], color, lineHeight: 1.25 }
            : { fontFamily: 'var(--font-body)', fontWeight: 400, color: element.color ?? palette.muted };
    return (
      <Frame element={element} state={state} height="auto">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: blockAlign, maxWidth: element.width }}>
          <div style={{ ...base, ...style }}>{rich(text)}</div>
          {subtext}
        </div>
      </Frame>
    );
  }

  if (element.textStyle === 'callout') {
    // A small numbered point: the number in muted ink, then the words. No coloured disc.
    return (
      <Frame element={element} state={state} height="auto">
        <div style={{ display: 'flex', alignItems: 'baseline', gap: element.fontSize * 0.4, maxWidth: element.width }}>
          <span style={{ flexShrink: 0, fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: element.fontSize * 0.9, color: palette.muted, opacity: clamp01(state.mark * 1.4) }}>
            {element.note || '1'}
          </span>
          <span style={{ ...base, color, textAlign: 'left' }}>{rich(text)}</span>
        </div>
      </Frame>
    );
  }

  return (
    <Frame element={element} state={state} height="auto">
      <div style={{ ...base, color, maxWidth: element.width, fontFamily: element.textStyle === 'heading' && element.font === 'sans' ? 'var(--font-display)' : font }}>
        {lines(text).map((line, index) => (
          <div key={index}>{line ? rich(line, { seed: `${element.id}-${index}` }) : ' '}</div>
        ))}
        {subtext}
      </div>
    </Frame>
  );
};

/** A stat card: icon with a part ring, a big number, its label, a rule and a small note. */
const StatElement: React.FC<{ element: MotionElement; state: ElementState; assets: AssetRef[]; palette: MotionPalette }> = ({
  element,
  state,
  assets,
  palette,
}) => {
  const icon = assetSource(assets, element.iconAssetId, palette);
  const number = displayText(element.text, state, element.countUp);
  const pad = element.height * 0.1;
  const iconSize = element.height * 0.62;
  const ring = Math.max(0, Math.min(1, state.draw)) * 0.62;
  const r = iconSize * 0.5;
  const circumference = 2 * Math.PI * r;
  // Shrink a long number to fit beside the icon rather than spill out of the card.
  const room = element.width - pad * 2 - (icon || element.iconAssetId ? iconSize + pad * 0.9 : 0);
  const numberSize = Math.min(element.fontSize, room / Math.max(1, Array.from(element.text).length * 0.6));
  return (
    <Frame element={element} state={state}>
      <div
        style={{
          width: '100%',
          height: '100%',
          background: element.fill ?? palette.card,
          opacity: 1,
          border: `1.5px solid ${palette.muted}33`,
          borderRadius: 0,
          boxShadow: 'none',
          display: 'flex',
          alignItems: 'center',
          padding: pad,
          gap: pad * 0.9,
          boxSizing: 'border-box',
        }}
      >
        {icon || element.iconAssetId ? (
          <div style={{ position: 'relative', width: iconSize, height: iconSize, flexShrink: 0 }}>
            <svg width={iconSize + 24} height={iconSize + 24} style={{ position: 'absolute', left: -12, top: -12 }}>
              <circle
                cx={(iconSize + 24) / 2}
                cy={(iconSize + 24) / 2}
                r={r}
                fill="none"
                stroke={palette.accent}
                strokeWidth={5}
                strokeDasharray={`${circumference * ring} ${circumference}`}
                transform={`rotate(-90 ${(iconSize + 24) / 2} ${(iconSize + 24) / 2})`}
                opacity={0.55}
              />
            </svg>
            {icon ? <Img src={icon} style={{ position: 'relative', width: '100%', height: '100%', objectFit: 'contain', mixBlendMode: icon.startsWith('data:image/svg') ? undefined : 'multiply' }} /> : null}
          </div>
        ) : null}
        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
          <span style={{ fontFamily: FONTS[element.font === 'sans' ? 'condensed' : element.font], fontSize: numberSize, fontWeight: element.fontWeight, color: element.color ?? palette.accent, lineHeight: 1.05, whiteSpace: 'nowrap' }}>
            {number}
          </span>
          {element.subtext ? (
            <span style={{ fontFamily: 'var(--font-body)', fontSize: element.fontSize * 0.42, fontWeight: 500, color: palette.ink, lineHeight: 1.2, marginTop: element.fontSize * 0.14, whiteSpace: 'pre-wrap' }}>
              {element.subtext}
            </span>
          ) : null}
          {element.note ? (
            <>
              <span style={{ height: 1.5, background: `${palette.muted}55`, margin: `${element.fontSize * 0.2}px 0 ${element.fontSize * 0.12}px` }} />
              <span style={{ fontFamily: 'var(--font-body)', fontSize: element.fontSize * 0.26, color: palette.muted }}>{element.note}</span>
            </>
          ) : null}
        </div>
      </div>
    </Frame>
  );
};


/** A clean editor-style progress bar or ring gauge, filled from its value. */
const MeterElement: React.FC<{ element: MotionElement; state: ElementState; assets: AssetRef[]; palette: MotionPalette }> = ({
  element,
  state,
  assets,
  palette,
}) => {
  const value = element.value * state.count;
  const fraction = meterFraction(value, element.valueMax);
  const shown = formatMeterValue(value, {
    prefix: element.valuePrefix,
    suffix: element.valueSuffix,
    decimals: element.valueDecimals,
  });
  const color = element.color ?? palette.accent;
  const fill = element.fill ?? palette.accent;
  const track = element.trackColor ?? `${palette.muted}2E`;
  const icon = assetSource(assets, element.iconAssetId, palette);
  const labelSize = Math.max(10, element.fontSize * 0.33);
  const noteSize = Math.max(9, element.fontSize * 0.27);
  const barHeight = Math.max(5, Math.min(element.strokeWidth, 40));
  const segments = Math.max(0, Math.round(element.segments));
  const filled = filledSegments(fraction, segments);

  if (element.meterStyle === 'ring') {
    const size = Math.max(80, Math.min(element.width, element.height));
    const stroke = Math.max(3, Math.min(element.strokeWidth, size * 0.18));
    const radius = size / 2 - stroke / 2 - 2;
    const { circumference, dash } = gaugeDash(fraction, radius);
    return (
      <Frame element={element} state={state} width={size} height={size}>
        <div style={{ position: 'relative', width: '100%', height: '100%' }}>
          <svg width="100%" height="100%" viewBox={`0 0 ${size} ${size}`} style={{ overflow: 'visible' }}>
            <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={track} strokeWidth={stroke} />
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={fill}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={`${dash} ${circumference}`}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          </svg>
          <div
            style={{
              position: 'absolute',
              inset: stroke * 1.6,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: size * 0.025,
              textAlign: 'center',
            }}
          >
            {icon ? <Img src={icon} style={{ width: size * 0.22, height: size * 0.22, objectFit: 'contain' }} /> : null}
            {element.showValue ? (
              <span
                style={{
                  fontFamily: FONTS[element.font],
                  fontSize: Math.min(element.fontSize, size * 0.24),
                  fontWeight: element.fontWeight,
                  color,
                  lineHeight: 1,
                  fontVariantNumeric: 'tabular-nums',
                  whiteSpace: 'nowrap',
                }}
              >
                {shown}
              </span>
            ) : null}
            {element.text ? (
              <span style={{ fontFamily: 'var(--font-body)', fontSize: labelSize, fontWeight: 600, color: palette.ink, lineHeight: 1.1, maxWidth: size * 0.7 }}>
                {element.text}
              </span>
            ) : null}
            {element.subtext ? (
              <span style={{ fontFamily: 'var(--font-body)', fontSize: noteSize, color: palette.muted, lineHeight: 1.1, maxWidth: size * 0.7 }}>{element.subtext}</span>
            ) : null}
          </div>
        </div>
      </Frame>
    );
  }

  return (
    <Frame element={element} state={state} height="auto">
      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: Math.max(6, element.fontSize * 0.12), textAlign: element.align }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: element.fontSize * 0.3, textAlign: 'left' }}>
          {icon ? <Img src={icon} style={{ width: element.fontSize * 1.15, height: element.fontSize * 1.15, objectFit: 'contain', flexShrink: 0 }} /> : null}
          <div style={{ flex: 1, minWidth: 0 }}>
            {element.text ? (
              <div
                style={{
                  fontFamily: 'var(--font-body)',
                  fontSize: labelSize,
                  fontWeight: 700,
                  letterSpacing: '0.05em',
                  textTransform: 'uppercase',
                  color: palette.muted,
                  lineHeight: 1.1,
                }}
              >
                {element.text}
              </div>
            ) : null}
            {element.showValue ? (
              <div
                style={{
                  fontFamily: FONTS[element.font],
                  fontSize: element.fontSize,
                  fontWeight: element.fontWeight,
                  color,
                  lineHeight: 1.02,
                  fontVariantNumeric: 'tabular-nums',
                  whiteSpace: 'nowrap',
                }}
              >
                {shown}
              </div>
            ) : null}
          </div>
          {element.subtext ? (
            <div style={{ fontFamily: 'var(--font-body)', fontSize: noteSize, color: palette.muted, textAlign: 'right', maxWidth: element.width * 0.38, lineHeight: 1.2 }}>
              {element.subtext}
            </div>
          ) : null}
        </div>
        <div
          style={{
            position: 'relative',
            height: barHeight,
            borderRadius: 0,
            background: track,
            overflow: 'hidden',
            display: segments > 1 ? 'flex' : 'block',
            gap: segments > 1 ? Math.max(2, barHeight * 0.22) : 0,
          }}
        >
          {segments > 1
            ? Array.from({ length: segments }, (_, index) => (
                <div
                  key={index}
                  style={{
                    flex: 1,
                    height: '100%',
                    borderRadius: 0,
                    background: index < filled ? fill : 'transparent',
                    opacity: index < filled ? 1 : 0,
                  }}
                />
              ))
            : (
              <div
                style={{
                  width: `${(fraction * 100).toFixed(3)}%`,
                  height: '100%',
                  borderRadius: 0,
                  background: fill,
                }}
              />
            )}
        </div>
        {element.note ? (
          <div style={{ fontFamily: 'var(--font-body)', fontSize: noteSize, color: palette.muted, lineHeight: 1.25 }}>{element.note}</div>
        ) : null}
      </div>
    </Frame>
  );
};

/** A country flag from the built-in set, with an optional caption and pole. */
const FlagElement: React.FC<{ element: MotionElement; state: ElementState; palette: MotionPalette }> = ({ element, state, palette }) => {
  const markup = flagMarkup(element.flagCode);
  const width = Math.max(40, element.width);
  const flagWidth = width;
  const flagHeight = element.flagShape === 'round' ? width : width * (2 / 3);
  const pole = element.flagPole;
  const poleWidth = Math.max(3, width * 0.018);
  const align = element.align === 'left' ? 'flex-start' : element.align === 'right' ? 'flex-end' : 'center';
  return (
    <Frame element={element} state={state} height="auto">
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: align, gap: Math.max(4, element.fontSize * 0.22) }}>
        <div style={{ position: 'relative', width: pole ? width + poleWidth * 2 : width, height: pole ? flagHeight * 1.3 : flagHeight }}>
          {pole ? (
            <div
              style={{
                position: 'absolute',
                left: 0,
                top: -flagHeight * 0.16,
                width: poleWidth,
                height: '100%',
                borderRadius: poleWidth / 2,
                background: palette.ink,
              }}
            />
          ) : null}
          <div
            style={{
              position: 'absolute',
              left: pole ? poleWidth * 1.4 : 0,
              top: 0,
              width: flagWidth,
              height: flagHeight,
              borderRadius: element.flagShape === 'round' ? '50%' : Math.max(2, element.cornerRadius),
              overflow: 'hidden',
              border: `1.5px solid ${palette.muted}66`,
              boxShadow: 'none',
              background: palette.card,
            }}
          >
            {markup ? (
              <svg viewBox="0 0 60 40" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" dangerouslySetInnerHTML={{ __html: markup }} />
            ) : (
              <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: palette.muted, fontFamily: 'var(--font-body)', fontSize: flagHeight * 0.22 }}>
                Flag
              </div>
            )}
          </div>
        </div>
        {element.text ? (
          <span style={{ fontFamily: 'var(--font-body)', fontSize: element.fontSize, fontWeight: element.fontWeight, color: element.color ?? palette.ink, lineHeight: 1.1, textAlign: element.align }}>
            {element.text}
          </span>
        ) : null}
        {element.subtext ? (
          <span style={{ fontFamily: 'var(--font-body)', fontSize: element.fontSize * 0.6, fontWeight: 500, color: palette.muted, lineHeight: 1.2, textAlign: element.align }}>
            {element.subtext}
          </span>
        ) : null}
      </div>
    </Frame>
  );
};

/** An emphasis ring, beacon or glow for tense moments, optionally around another element. */
const PulseElement: React.FC<{ element: MotionElement; state: ElementState; elements: MotionElement[]; palette: MotionPalette }> = ({
  element,
  state,
  elements,
  palette,
}) => {
  const target = element.pulseTarget ? elements.find((entry) => entry.id === element.pulseTarget) ?? null : null;
  const box = target ? elementBox(target) : null;
  const size = box
    ? Math.max(box.x1 - box.x0, box.y1 - box.y0) * (1.1 + element.pulseIntensity * 0.35)
    : Math.max(40, Math.min(element.width, element.height));
  const pseudo: MotionElement = box
    ? {
        ...element,
        x: (box.x0 + box.x1) / 2,
        y: (box.y0 + box.y1) / 2,
        width: size,
        height: size,
      }
    : { ...element, width: size, height: size };
  const color = element.pulseColor ?? palette.pen;
  const period = 1 / Math.max(0.15, element.pulseSpeed);
  const cycle = ((state.since / period) % 1 + 1) % 1;
  const strength = Math.max(0.1, element.pulseIntensity);
  const stroke = Math.max(0.7, (element.strokeWidth * 100) / Math.max(40, size));
  const rings =
    element.pulseStyle === 'beacon'
      ? [0, 1 / 3, 2 / 3].map((offset) => (cycle + offset) % 1)
      : [cycle];
  return (
    <Frame element={pseudo} state={state} width={size} height={size}>
      <svg width="100%" height="100%" viewBox="0 0 100 100" style={{ overflow: 'visible' }}>
        {element.pulseStyle === 'glow' ? (
          <>
            {[0.32, 0.44, 0.56].map((radius, index) => (
              <circle key={index} cx={50} cy={50} r={radius * 100 * (0.72 + (1 - cycle) * 0.28) * Math.max(1, strength * 0.8)} fill={color} opacity={(1 - cycle) * (0.2 - index * 0.045)} />
            ))}
          </>
        ) : (
          rings.map((phase, index) => {
            const radius = 26 + phase * 24 * strength;
            return (
              <circle
                key={index}
                cx={50}
                cy={50}
                r={radius}
                fill="none"
                stroke={color}
                strokeWidth={stroke}
                opacity={(1 - phase) * (0.9 - index * 0.16)}
              />
            );
          })
        )}
        {element.pulseStyle !== 'glow' ? <circle cx={50} cy={50} r={2.2} fill={color} opacity={0.6} /> : null}
      </svg>
    </Frame>
  );
};

const ShapeElement: React.FC<{ element: MotionElement; state: ElementState; palette: MotionPalette }> = ({ element, state, palette }) => {
  if (element.shape === 'pen-circle') {
    const stroke = element.strokeColor ?? element.color ?? palette.pen;
    const pad = element.strokeWidth * 2;
    const w = element.width;
    const h = element.height;
    return (
      // The loop draws itself; it is never wiped.
      <Frame element={element} state={{ ...state, wipe: 1 }}>
        <svg width={w} height={h} style={{ overflow: 'visible' }}>
          <ellipse
            cx={w / 2}
            cy={h / 2}
            rx={Math.max(4, w / 2 - pad)}
            ry={Math.max(4, h / 2 - pad)}
            fill="none"
            stroke={stroke}
            strokeWidth={element.strokeWidth}
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1 - clamp01(state.draw)}
          />
        </svg>
      </Frame>
    );
  }
  const color = element.fill ?? element.color ?? palette.accent;

  const common: React.CSSProperties = {
    width: '100%',
    height: '100%',
    filter: element.softness > 0 ? `blur(${element.softness}px)` : undefined,
  };
  const style: React.CSSProperties =
    element.shape === 'ring'
      ? { ...common, borderRadius: '50%', border: `${element.strokeWidth}px solid ${element.strokeColor ?? color}` }
      : element.shape === 'rect'
        ? { ...common, background: color }
        : element.shape === 'rounded'
          ? { ...common, background: color, borderRadius: Math.max(8, element.cornerRadius || 24) }
          : { ...common, borderRadius: '50%', background: color };
  return (
    <Frame element={element} state={state}>
      <div style={style} />
    </Frame>
  );
};

/** Arrows, flows and lines share one full-frame SVG each, drawn in frame pixels. */
const LineElement: React.FC<{ element: MotionElement; state: ElementState; elements: MotionElement[]; palette: MotionPalette; width: number; height: number }> = ({
  element,
  state,
  elements,
  palette,
  width,
  height,
}) => {
  // Red for the bold and red-pen marks; navy ink for everything else.
  const style = element.arrowStyle;
  const color = element.strokeColor ?? (style === 'pen' || style === 'brace' ? palette.pen : style === 'bold' && element.kind !== 'flow' ? palette.accent : palette.ink);
  const draw = clamp01(state.draw);
  const maskId = `motion-mask-${element.id}`;
  const { view, fade } = React.useContext(CameraContext);
  const transform = `translate(${width / 2} ${height / 2}) scale(${view.zoom}) translate(${-view.x} ${-view.y}) translate(${state.dx} ${state.dy})`;
  const opacity = state.opacity * fade;

  if (element.kind === 'flow') {
    const flow = flowGeometry(element, elements);
    const count = flow.paths.length;
    return (
      <svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', opacity }}>
        <g transform={transform}>
          {flow.paths.map((path, index) => {
            const own = Math.max(0, Math.min(1, draw * (1 + 0.15 * (count - 1)) - (index * 0.15)));
            return (
              <path
                key={index}
                d={path}
                fill="none"
                stroke={color}
                strokeWidth={element.strokeWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.88}
                pathLength={1}
                strokeDasharray={1}
                strokeDashoffset={1 - own}
              />
            );
          })}
          {flow.head ? <path d={flow.head} fill={color} opacity={draw > 0.96 ? 1 : 0} /> : null}
        </g>
      </svg>
    );
  }

  // One path for every arrow and line: start, a control point and the tip.
  let start = { x: 0, y: 0 };
  let tip = { x: 0, y: 0 };
  let control = { x: 0, y: 0 };
  let path: string;
  let head = '';
  if (element.kind === 'arrow') {
    const arrow = arrowGeometry(element, elements);
    path = arrow.path;
    head = arrow.head;
    start = arrow.start;
    tip = arrow.end;
    control = arrow.control;
  } else {
    const toCentre = anchorCentre(element.to, elements);
    const fromCentre = anchorCentre(element.from, elements);
    start = anchorPoint(element.from, elements, toCentre);
    tip = anchorPoint(element.to, elements, fromCentre);
    control = { x: (start.x + tip.x) / 2, y: (start.y + tip.y) / 2 };
    path = `M${start.x},${start.y} L${tip.x},${tip.y}`;
  }
  const sw = element.strokeWidth;
  const svg = (children: React.ReactNode) => (
    <svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', opacity }}>
      <g transform={transform}>{children}</g>
    </svg>
  );
  const reveal = (d: string, strokeWidth: number) => (
    <defs>
      <mask id={maskId} maskUnits="userSpaceOnUse" x={-width} y={-height} width={width * 3} height={height * 3}>
        <path d={d} fill="none" stroke="white" strokeWidth={strokeWidth} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} />
      </mask>
    </defs>
  );

  if (element.arrowStyle === 'brace') {
    // A curly bracket; a positive curve points it down for a left-to-right brace.
    const d = bracePath(start, tip, Math.max(16, sw * 5), element.curve >= 0 ? -1 : 1);
    return svg(
      <path d={d} fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} />,
    );
  }

  if (element.arrowStyle === 'route') {
    // Dashes draw in as the token follows them once, then the token holds at the destination.
    const length = quadLength(start, control, tip);
    const speed = Math.max(0.1, element.loopAmount || 1);
    const travel = Math.max(0.2, element.enterDuration, length / (380 * speed));
    const u = clamp01(state.since / travel);
    const token = quadAtDistance(start, control, tip, u);
    const shaft = `M${start.x.toFixed(1)},${start.y.toFixed(1)} Q${control.x.toFixed(1)},${control.y.toFixed(1)} ${tip.x.toFixed(1)},${tip.y.toFixed(1)}`;
    const tokenColor = palette.pen;
    return svg(
      <>
        {reveal(shaft, sw + 12)}
        <path d={shaft} fill="none" stroke={color} strokeWidth={sw} strokeDasharray={`${sw * 3.5} ${sw * 3}`} strokeLinecap="round" opacity={0.8} mask={`url(#${maskId})`} />
        {element.head ? <circle cx={tip.x} cy={tip.y} r={sw * 2.4} fill="none" stroke={color} strokeWidth={sw * 0.9} opacity={draw > 0.97 ? 1 : 0} /> : null}
        <circle cx={token.x} cy={token.y} r={sw * 6.5} fill={tokenColor} opacity={0.15} />
        <circle cx={token.x} cy={token.y} r={sw * 3.1} fill={tokenColor} />
      </>,
    );
  }

  if (element.arrowStyle === 'rail') {
    // A solid bar with white dashes along it; a document can ride along it to the far end.
    const bar = Math.max(14, sw * 3.6);
    // Nearly level ends make a level rail, as a connector between two things side by side should be.
    if (Math.abs(tip.y - start.y) < Math.abs(tip.x - start.x) * 0.35) {
      const level = (start.y + tip.y) / 2;
      start = { ...start, y: level };
      tip = { ...tip, y: level };
      control = { x: (start.x + tip.x) / 2, y: level };
    }
    const shaft = `M${start.x.toFixed(1)},${start.y.toFixed(1)} Q${control.x.toFixed(1)},${control.y.toFixed(1)} ${tip.x.toFixed(1)},${tip.y.toFixed(1)}`;
    const railColor = element.strokeColor ?? palette.accent;
    const carryAt = element.enterDuration;
    const ride = smooth(clamp01((state.since - carryAt) / 1.6));
    const doc = quadAtDistance(start, control, tip, 0.12 + ride * 0.76);
    const docW = 168;
    const docH = 118;
    return svg(
      <>
        {reveal(shaft, bar + 12)}
        {refinedLook(palette) ? (
          // The clean look: a light rounded channel with a slow drift of dots along it.
          <g mask={`url(#${maskId})`} style={{ filter: 'drop-shadow(0 4px 6px rgba(22,32,36,0.14))' }}>
            <path d={shaft} fill="none" stroke={palette.tone ?? railColor} strokeWidth={bar} strokeLinecap="round" />
            <path d={shaft} fill="none" stroke={palette.pale ?? '#FFFFFF'} strokeWidth={bar * 0.62} strokeLinecap="round" />
            <path d={shaft} fill="none" stroke={palette.tone ?? railColor} strokeWidth={bar * 0.22} strokeLinecap="round" strokeDasharray={`0.01 ${bar * 0.9}`} strokeDashoffset={-state.since * bar * 1.4} />
          </g>
        ) : (
          <g mask={`url(#${maskId})`}>
            <path d={shaft} fill="none" stroke={railColor} strokeWidth={bar} strokeLinecap="butt" />
            <path d={shaft} fill="none" stroke="#FFFFFF" strokeWidth={bar * 0.32} strokeDasharray={`${bar * 1.3} ${bar * 0.9}`} opacity={0.9} />
          </g>
        )}
        {element.carry && state.since > carryAt && refinedLook(palette) ? (
          // A white certificate with a teal header and an amber seal, sitting on its own shadow.
          <g transform={`translate(${doc.x - docW / 2} ${doc.y - docH / 2 - bar * 0.2})`} opacity={clamp01((state.since - carryAt) / 0.3)} style={{ filter: 'drop-shadow(0 8px 10px rgba(22,32,36,0.2))' }}>
            <rect x={0} y={0} width={docW} height={docH} rx={6} fill={palette.card} />
            <path d={`M0 6 Q0 0 6 0 H${docW - 6} Q${docW} 0 ${docW} 6 V30 H0 Z`} fill={palette.accent} />
            <text x={docW / 2} y={20.5} textAnchor="middle" style={{ fontFamily: 'var(--font-body)' }} fontSize={Math.min(14, (docW - 22) / Math.max(1, element.carry.length * 0.62))} fontWeight={700} fill={palette.onAccent} letterSpacing={0.4}>
              {element.carry.toUpperCase()}
            </text>
            {[46, 57, 68].map((y, index) => (
              <line key={y} x1={16} x2={index === 2 ? docW * 0.55 : docW - 16} y1={y} y2={y} stroke={`${palette.muted}99`} strokeWidth={2} strokeLinecap="round" />
            ))}
            <circle cx={docW - 30} cy={docH - 26} r={13} fill={palette.highlight} />
            <circle cx={docW - 30} cy={docH - 26} r={8} fill="none" stroke="#FFFFFF" strokeOpacity={0.7} strokeWidth={1.5} />
          </g>
        ) : element.carry && state.since > carryAt ? (
          <g transform={`translate(${doc.x - docW / 2} ${doc.y - docH / 2})`} opacity={clamp01((state.since - carryAt) / 0.3)}>
            <rect x={0} y={0} width={docW} height={docH} fill="#FBF6EC" stroke={palette.pen} strokeWidth={2} />
            <rect x={5} y={5} width={docW - 10} height={docH - 10} fill="none" stroke={`${palette.pen}88`} strokeWidth={1} />
            <text x={docW / 2} y={28} textAnchor="middle" style={{ fontFamily: 'var(--font-display)' }} fontSize={Math.min(17, (docW - 22) / Math.max(1, element.carry.length * 0.7))} fontWeight={700} fill={palette.pen} letterSpacing={0.3}>
              {element.carry.toUpperCase()}
            </text>
            {[44, 55, 66, 77].map((y) => (
              <line key={y} x1={18} x2={docW - 18} y1={y} y2={y} stroke={`${palette.muted}88`} strokeWidth={1.2} />
            ))}
            <circle cx={docW / 2} cy={docH - 15} r={9} fill={palette.pen} />
          </g>
        ) : null}
      </>,
    );
  }

  const dashed = element.arrowStyle === 'dashed';
  const editorial = element.arrowStyle === 'editorial';
  const dotRadius = editorial ? Math.max(5, sw * 1.8) : Math.max(5, sw * 3.5);
  const showDotStart = element.dotStart || editorial;
  return svg(
    <>
      {dashed ? (
        <>
          {reveal(path, sw + 10)}
          <path d={path} fill="none" stroke={color} strokeWidth={sw} strokeDasharray={`${sw * 3} ${sw * 3}`} mask={`url(#${maskId})`} />
        </>
      ) : (
        <path d={path} fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} />
      )}
      {head ? <path d={head} fill={color} opacity={draw > 0.95 ? 1 : 0} /> : null}
      {showDotStart ? <circle cx={start.x} cy={start.y} r={dotRadius} fill={color} opacity={draw > 0 ? 1 : 0} /> : null}
      {element.dotEnd ? <circle cx={tip.x} cy={tip.y} r={dotRadius} fill={color} opacity={draw > 0.97 ? 1 : 0} /> : null}
    </>,
  );
};


/* ------------------------------------------------------------------ */
/* Clean explainer pieces: country shapes, branch trees, portrait      */
/* cards, statement chains, crosses and fades                          */
/* ------------------------------------------------------------------ */

/** Seconds into the scene for an element, from its state. */
const sceneSecond = (element: MotionElement, state: ElementState) => element.enterAt + state.since;

/** 0 → 1 over `seconds` starting at `at` (null never starts). */
const progressFrom = (at: number | null | undefined, t: number, seconds: number) => (at === null || at === undefined ? 0 : clamp01((t - at) / Math.max(0.01, seconds)));

/** Eases a 0–1 progress gently in and out. */
const smooth = (u: number) => u * u * (3 - 2 * u);

/** A group laid out in the element's own box (0..width, 0..height) that follows the camera. */
const WorldBox: React.FC<{ element: MotionElement; state: ElementState; children: React.ReactNode; dim?: number }> = ({ element, state, children, dim = 0 }) => {
  const { view, width: frameWidth, height: frameHeight, fade } = React.useContext(CameraContext);
  const x0 = element.x - element.width / 2;
  const y0 = element.y - element.height / 2;
  return (
    <div
      style={{
        position: 'absolute',
        left: frameWidth / 2 + (x0 - view.x) * view.zoom,
        top: frameHeight / 2 + (y0 - view.y) * view.zoom,
        width: element.width,
        height: element.height,
        transformOrigin: '0 0',
        transform: `scale(${view.zoom}) translate(${state.dx}px, ${state.dy}px)`,
        opacity: state.opacity * fade * (1 - dim * 0.55),
        filter: dim > 0.01 ? `grayscale(${(dim * 0.9).toFixed(2)})` : undefined,
      }}
    >
      {children}
    </div>
  );
};

/** How far an element has faded back to grey (the story has moved past it). */
const dimAmount = (element: MotionElement, t: number) => smooth(progressFrom(element.dimAt, t, 0.6));

/** A red pen X drawn over a box, one stroke after the other. */
const PenCross: React.FC<{ width: number; height: number; color: string; progress: number }> = ({ width, height, color, progress }) => {
  if (progress <= 0) return null;
  const first = clamp01(progress * 2);
  const second = clamp01(progress * 2 - 1);
  const w = width;
  const h = height;
  const stroke = Math.max(5, Math.min(w, h) * 0.035);
  // Slightly bowed strokes that overshoot the corners a little, as a pen would.
  const a = `M ${w * 0.1} ${h * 0.08} Q ${w * 0.52} ${h * 0.46} ${w * 0.9} ${h * 0.94}`;
  const b = `M ${w * 0.9} ${h * 0.06} Q ${w * 0.47} ${h * 0.5} ${w * 0.12} ${h * 0.92}`;
  return (
    <svg width={w} height={h} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }}>
      <path d={a} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" opacity={0.9} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - first} />
      <path d={b} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" opacity={0.9} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - second} />
    </svg>
  );
};

/** A tick that draws itself. */
const Tick: React.FC<{ size: number; color: string; progress: number }> = ({ size, color, progress }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{ display: 'inline-block', verticalAlign: 'middle', marginLeft: size * 0.35, overflow: 'visible', flexShrink: 0 }}>
    <path d="M3 13 L9.5 19 L21.5 5" fill="none" stroke={color} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - progress} />
  </svg>
);

/**
 * Places side by side at their true sizes ("compare Libya ... vs Alaska ..."): each drawn in its own
 * equal-area projection, centred on itself, at one shared scale, so the areas compare fairly (a world map
 * would swell Alaska). The map behind darkens; the first shape is green, the others off-white, each named
 * under it in spaced capitals with its size beneath. They come in one after the other.
 */
/** The map's own lettering, so the names read like the country names on the map behind. */
const COMPARE_FONT = "'Montserrat Variable', Montserrat, sans-serif";

const CompareElement: React.FC<{ element: MotionElement; state: ElementState; width: number; height: number }> = ({ element, state, width, height }) => {
  const items = element.compareItems ?? [];
  const drawn = React.useMemo(() => {
    const shapes = items.map((item) => {
      const polygons = item.polygons ?? (item.countryId ? mainPolygonsLonLat(item.countryId) : []);
      const feature = { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: polygons } } as const;
      const [lon, lat] = geoCentroid(feature as never);
      const projection = geoAzimuthalEqualArea().rotate([-lon, -lat]).scale(1).translate([0, 0]);
      const bounds = geoPath(projection).bounds(feature as never);
      return { feature, projection, bounds };
    });
    // One scale for all: the biggest that fits every shape in its own slot.
    const slotW = (width * 0.8) / Math.max(1, items.length);
    const slotH = height * 0.5;
    const scale = Math.min(
      ...shapes.map(({ bounds }) => {
        const w = Math.max(1e-9, bounds[1][0] - bounds[0][0]);
        const h = Math.max(1e-9, bounds[1][1] - bounds[0][1]);
        return Math.min((slotW * 0.86) / w, slotH / h);
      }),
    );
    const baseline = height * 0.66;
    return shapes.map(({ feature, projection, bounds }, index) => {
      const cx = width * 0.1 + slotW * (index + 0.5);
      const w = (bounds[1][0] - bounds[0][0]) * scale;
      const h = (bounds[1][1] - bounds[0][1]) * scale;
      // Centred in its slot, standing on a shared baseline.
      const left = cx - w / 2;
      const top = baseline - h;
      projection.scale(scale).translate([left - bounds[0][0] * scale, top - bounds[0][1] * scale]);
      return { d: geoPath(projection)(feature as never) ?? '', cx, top, bottom: baseline };
    });
  }, [items, width, height]);
  const since = state.since;
  const ease = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width, height, opacity: state.opacity, pointerEvents: 'none' }}>
      <div style={{ position: 'absolute', inset: 0, background: '#0E0F10', opacity: 0.84 }} />
      <svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
        {drawn.map((shape, index) => {
          const t = ease((since - index * 0.7) / 0.6);
          if (t <= 0) return null;
          const fill = index === 0 ? '#1FCB64' : '#ECE9E1';
          return (
            <g key={index} opacity={t} transform={`translate(${shape.cx} ${shape.bottom}) scale(${0.9 + 0.1 * t}) translate(${-shape.cx} ${-shape.bottom})`}>
              <path d={shape.d} fill={fill} fillOpacity={index === 0 ? 0.95 : 0.9} strokeLinejoin="round" />
            </g>
          );
        })}
      </svg>
      {drawn.map((shape, index) => {
        const t = ease((since - index * 0.7 - 0.35) / 0.5);
        if (t <= 0) return null;
        const item = items[index];
        return (
          <div key={index} style={{ position: 'absolute', left: shape.cx, top: shape.bottom + 34, transform: `translate(-50%, ${(1 - t) * 10}px)`, opacity: t, textAlign: 'center', whiteSpace: 'nowrap' }}>
            <div style={{ fontFamily: COMPARE_FONT, fontSize: 42, fontWeight: 800, letterSpacing: '0.2em', color: '#F2EFE8', textTransform: 'uppercase', marginRight: '-0.2em' }}>{item.name}</div>
            {item.size ? <div style={{ fontFamily: COMPARE_FONT, fontSize: 27, fontWeight: 500, letterSpacing: '0.12em', color: '#F2EFE8', opacity: 0.68, marginTop: 10, textTransform: 'uppercase' }}>{item.size}</div> : null}
          </div>
        );
      })}
    </div>
  );
};

/**
 * "cutoff": icons in a row over the blurred shot, each in a dark hexagon with its name under it; at its own
 * second a red pen line crosses it out (two strokes drawn on) and it dims, as the narration names it.
 */
/** Words broken onto lines of about `width` letters, for a name under an icon. */
const wrapWords = (text: string, width: number): string[] => {
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last && (last + ' ' + word).length <= width) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
};

const CrossedIcons: React.FC<{ element: MotionElement; since: number; width: number; height: number }> = ({ element, since, width, height }) => {
  const items = element.hexIcons ?? [];
  const ease = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
  const count = items.length;
  const size = Math.min(230, (width * 0.8) / Math.max(1, count) - 40);
  const gap = Math.min((width * 0.84) / Math.max(1, count), size + 170);
  const startX = width / 2 - (gap * (count - 1)) / 2;
  const cy = height * 0.45;
  const hex = (r: number) =>
    Array.from({ length: 6 }, (_, i) => {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      return `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`;
    }).join(' ');
  return (
    <svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
      {items.map((item, index) => {
        const x = startX + gap * index;
        const appear = Boolean(element.hexIconsAppear);
        // "icons": each comes in at its own second (or one after another) and is never crossed out.
        const shown = ease((since - (appear && item.at != null ? item.at : 0.2 + index * 0.22)) / 0.5);
        const cross = appear || item.at == null ? 0 : Math.max(0, Math.min(1, (since - item.at) / 0.4));
        const labelLines = wrapWords(item.label.toUpperCase(), 13);
        const noteLines = item.note ? wrapWords(item.note.toUpperCase(), 20) : [];
        const noteIn = appear ? ease((since - (item.at ?? 0.2 + index * 0.22) - 0.35) / 0.5) : 1;
        // A slow breath on the hexagon while it stands, so the row never sits dead still.
        const breath = appear ? 1 + 0.018 * Math.sin((since - (item.at ?? 0)) * 2.1 + index) : 1;
        // Crossed out: the icon and its name flicker like a failing light for about 0.8 s, then settle a little dimmer
        // and stay on screen to the end of the row.
        const sinceCross = item.at == null || appear ? -1 : since - item.at;
        const FLICKER = [1, 0.2, 0.85, 0.15, 1, 0.35, 0.9, 0.3, 0.8, 0.5, 0.75];
        const flicker = sinceCross >= 0.15 && sinceCross < 0.15 + FLICKER.length * 0.07 ? FLICKER[Math.floor((sinceCross - 0.15) / 0.07)] : 1;
        const settled = sinceCross >= 0.15 + FLICKER.length * 0.07 ? 0.7 : 1;
        const dim = sinceCross < 0 ? 1 : Math.min(flicker, settled);
        // Off-white shapes with their inner details (a note's $, a coin's rim) cut in charcoal, so a thing reads as what it is.
        const markup = iconMarkup(item.icon, { ...DEFAULT_ICON_COLORS, ink: '#F2EFE8', light: '#F2EFE8', mid: '#B8B2A6', accent: '#1A1B1D', alternate: '#D9D3C6', hole: '#1A1B1D', line: 5 } as IconColors);
        const r = size / 2;
        const arm = r * 0.78;
        const stroke = (x1: number, y1: number, x2: number, y2: number, k: number) => {
          const length = Math.hypot(x2 - x1, y2 - y1);
          return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#E5322D" strokeWidth={Math.max(10, size * 0.07)} strokeLinecap="round" strokeDasharray={length} strokeDashoffset={length * (1 - k)} />;
        };
        return (
          <g key={index} transform={`translate(${x.toFixed(1)} ${(cy + (1 - shown) * 18).toFixed(1)})`} opacity={shown}>
            <g opacity={dim}>
              <g transform={`scale(${breath.toFixed(4)})`}>
                <polygon points={hex(r)} fill="#1A1B1D" fillOpacity={0.88} stroke="#F2EFE8" strokeOpacity={0.5} strokeWidth={3} />
                {markup ? <svg x={-r * 0.62} y={-r * 0.62} width={r * 1.24} height={r * 1.24} viewBox="0 0 200 200" dangerouslySetInnerHTML={{ __html: markup }} /> : null}
              </g>
              <text x={0} y={r + 54} textAnchor="middle" fontFamily={COMPARE_FONT} fontWeight={800} fontSize={28} letterSpacing="0.14em" fill="#F2EFE8">
                {labelLines.map((line, lineIndex) => (
                  <tspan key={lineIndex} x={0} dy={lineIndex === 0 ? 0 : 36}>
                    {line}
                  </tspan>
                ))}
              </text>
              {noteLines.length ? (
                <text x={0} y={r + 54 + labelLines.length * 36 + 12} textAnchor="middle" fontFamily={COMPARE_FONT} fontWeight={600} fontStyle="italic" fontSize={21} letterSpacing="0.1em" fill="#F2EFE8" opacity={0.72 * noteIn}>
                  {noteLines.map((line, lineIndex) => (
                    <tspan key={lineIndex} x={0} dy={lineIndex === 0 ? 0 : 28}>
                      {line}
                    </tspan>
                  ))}
                </text>
              ) : null}
            </g>
            {cross > 0 ? (
              <>
                {stroke(-arm, -arm, arm, arm, Math.min(1, cross * 2))}
                {stroke(arm, -arm, -arm, arm, Math.max(0, cross * 2 - 1))}
              </>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
};

/**
 * "hierarchy": rows of small postcards joined by thin lines over the blurred shot, built from the top down.
 * Suspects get a green border; at the replace time they flip over to new members; at the cells time everything
 * under the top card breaks up into separate cells of five, and the lines up to the top fade and break.
 */
const TreeFigure: React.FC<{ size: number; fresh: boolean }> = ({ size, fresh }) => (
  <svg width={size} height={size} viewBox="0 0 100 100" style={{ position: 'absolute', left: 0, top: 0 }}>
    <rect width={100} height={100} fill={fresh ? '#3B3E3B' : '#2A2C2B'} />
    <circle cx={50} cy={38} r={17} fill={fresh ? '#C9C3B6' : '#8E8A82'} />
    <path d="M14 100 C16 70 32 60 50 60 C68 60 84 70 86 100 Z" fill={fresh ? '#C9C3B6' : '#8E8A82'} />
  </svg>
);

const TallyChart: React.FC<{ element: MotionElement; since: number; width: number; height: number }> = ({ element, since, width, height }) => {
  const tally = element.hexTally!;
  const ease = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
  const smooth = (t: number) => {
    const x = Math.max(0, Math.min(1, t));
    return x * x * (3 - 2 * x);
  };
  const total = tally.total;
  // The crowd on the left, as a block of rows.
  const leftCols = Math.max(6, Math.round(Math.sqrt(total * 1.5)));
  const leftRows = Math.ceil(total / leftCols);
  const cell = Math.min(44, (width * 0.46) / leftCols, (height * 0.56) / leftRows);
  const leftX = width * 0.3 - ((leftCols - 1) * cell) / 2;
  const topY = height * 0.5 - ((leftRows - 1) * cell) / 2;
  // Those who walk out, as their own block on the right.
  const out = tally.out;
  const rightCols = Math.max(1, Math.round(Math.sqrt(out * 1.8)));
  const rightRows = Math.ceil(out / Math.max(1, rightCols));
  const rcell = Math.min(cell * 1.15, (width * 0.3) / Math.max(1, rightCols));
  const rightX = width * 0.76 - ((rightCols - 1) * rcell) / 2;
  const rightY = height * 0.5 - ((rightRows - 1) * rcell) / 2;
  // Who walks out and who is picked: spread through the crowd, the same every render.
  const pickSpread = (pool: number[], n: number, seed0: number) => {
    const chosen: number[] = [];
    let seed = seed0;
    const left = [...pool];
    while (chosen.length < n && left.length) {
      seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
      chosen.push(left.splice((seed >>> 8) % left.length, 1)[0]);
    }
    return chosen;
  };
  const all = Array.from({ length: total }, (_, i) => i);
  const outList = pickSpread(all, out, 11);
  const slotOf = new Map<number, number>();
  // Reading order in the right block follows where they sat, so the walk is tidy.
  [...outList].sort((a, b) => a - b).forEach((index, slot) => slotOf.set(index, slot));
  // The red ones: spread through the right block.
  const redSlots = new Set(pickSpread(Array.from({ length: out }, (_, i) => i), tally.red, 23));
  const stayed = all.filter((i) => !slotOf.has(i));
  const greenSet = new Set(pickSpread(stayed, tally.green, 37));
  const outAt = tally.outAt ?? Infinity;
  const grey = ease((since - outAt) / 0.4);
  const figure = (key: string, x: number, y: number, size: number, fill: string, opacity: number, fall = 0, glow = 0) => {
    const h = size * 0.86;
    return (
      <g key={key} transform={`translate(${x.toFixed(1)} ${(y + h * 0.42).toFixed(1)}) scale(1 ${(1 - fall * 0.82).toFixed(3)}) translate(0 ${(-h * 0.42).toFixed(1)})`} opacity={opacity}>
        {glow > 0 ? <circle cx={0} cy={0} r={size * 0.62} fill="#1FCB64" opacity={0.22 * glow} /> : null}
        <circle cx={0} cy={-h * 0.2} r={size * 0.15} fill={fill} />
        <path d={`M${-size * 0.27} ${h * 0.4} C${-size * 0.26} ${h * 0.06} ${-size * 0.14} ${-h * 0.02} 0 ${-h * 0.02} C${size * 0.14} ${-h * 0.02} ${size * 0.26} ${h * 0.06} ${size * 0.27} ${h * 0.4} Z`} fill={fill} />
      </g>
    );
  };
  const mix = (a: string, b: string, t: number) => {
    const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
    const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
    return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * Math.max(0, Math.min(1, t)))).join(',')})`;
  };
  const people: React.ReactNode[] = [];
  for (let i = 0; i < total; i++) {
    const appear = ease((since - 0.2 - (Math.floor(i / leftCols) / leftRows) * 0.6) / 0.4);
    const sx = leftX + (i % leftCols) * cell;
    const sy = topY + Math.floor(i / leftCols) * cell;
    const slot = slotOf.get(i);
    if (slot == null) {
      const green = greenSet.has(i) && tally.greenAt != null ? ease((since - tally.greenAt - (i % 7) * 0.04) / 0.5) : 0;
      people.push(figure(`p${i}`, sx, sy, cell, mix('#F2EFE8', '#1FCB64', green), 0.9 * appear, 0, green));
      continue;
    }
    const tx = rightX + (slot % rightCols) * rcell;
    const ty = rightY + Math.floor(slot / rightCols) * rcell;
    const walk = smooth((since - outAt - 0.5 - (slot / Math.max(1, out)) * 0.6) / 1.3);
    // A small arc as they cross, so the walk reads as being led out rather than sliding.
    const x = sx + (tx - sx) * walk;
    const y = sy + (ty - sy) * walk - Math.sin(walk * Math.PI) * height * 0.05;
    const size = cell + (rcell - cell) * walk;
    const red = redSlots.has(slot) && tally.redAt != null ? ease((since - tally.redAt - (slot / Math.max(1, out)) * 0.5) / 0.4) : 0;
    const fall = redSlots.has(slot) && tally.fallAt != null ? smooth((since - tally.fallAt - (slot / Math.max(1, out)) * 0.8) / 0.6) : 0;
    const fill = red > 0 ? mix('#7A7670', '#E5322D', red) : mix('#F2EFE8', '#7A7670', grey);
    people.push(figure(`p${i}`, x, y, size, fill, (0.9 - fall * 0.6) * appear, fall));
  }
  // Words under each group; a later line takes the place of the one before.
  const label = (key: string, text: string | undefined, x: number, y: number, inAt: number | null, outAt2: number | null, maxWidth: number, color = '#F2EFE8') => {
    if (!text || inAt == null) return null;
    const show = ease((since - inAt) / 0.6) * (outAt2 != null ? 1 - ease((since - outAt2) / 0.4) : 1);
    if (show <= 0) return null;
    return (
      <div key={key} style={{ position: 'absolute', left: x - maxWidth / 2, width: maxWidth, top: y, textAlign: 'center', opacity: show, transform: `translateY(${((1 - show) * 10).toFixed(1)}px)`, fontFamily: COMPARE_FONT, fontSize: Math.min(28, (maxWidth * 1.7) / Math.max(1, text.length)), lineHeight: 1.3, fontWeight: 700, fontStyle: 'italic', letterSpacing: '0.14em', color, textTransform: 'uppercase' }}>
        {text.split(/(\*[^*]+\*)/).map((part, index) => (part.startsWith('*') && part.endsWith('*') ? <span key={index} style={{ color: '#1FCB64' }}>{part.slice(1, -1)}</span> : <React.Fragment key={index}>{part}</React.Fragment>))}
      </div>
    );
  };
  const leftBottom = topY + (leftRows - 1) * cell + cell * 0.75;
  const rightBottom = Math.max(rightY + (rightRows - 1) * rcell + rcell * 0.75, leftBottom);
  const titleIn = ease((since - 0.1) / 0.7);
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width, height }}>
      {tally.title ? (
        <div style={{ position: 'absolute', left: 0, width, top: height * 0.07, textAlign: 'center', opacity: titleIn * 0.92, fontFamily: COMPARE_FONT, fontSize: 34, fontWeight: 800, fontStyle: 'italic', letterSpacing: '0.18em', color: '#F2EFE8', textTransform: 'uppercase' }}>{tally.title}</div>
      ) : null}
      <svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }}>
        {people}
      </svg>
      {label('total', tally.totalLabel, width * 0.3, leftBottom + 18, 0.5, tally.greenAt, width * 0.5)}
      {label('green', tally.greenLabel, width * 0.3, leftBottom + 18, tally.greenAt, null, width * 0.52)}
      {label('out', tally.outLabel, width * 0.76, rightBottom + 18, tally.outAt != null ? tally.outAt + 1.2 : null, tally.redAt, width * 0.34)}
      {label('red', tally.redLabel, width * 0.76, rightBottom + 18, tally.redAt, null, width * 0.34)}
    </div>
  );
};

const HallChart: React.FC<{ element: MotionElement; since: number; assets: AssetRef[]; width: number; height: number }> = ({ element, since, assets, width, height }) => {
  const hall = element.hexHall!;
  const ease = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
  const clamp = (t: number) => Math.max(0, Math.min(1, t));
  // The fan of seats opens downward from a point just above the stage.
  const cx = width / 2;
  const cy = height * 0.17;
  const r0 = height * 0.25;
  const r1 = height * 0.74;
  const span = (52 * Math.PI) / 180;
  const aisle = (17 * Math.PI) / 180;
  const aisleGap = (2.6 * Math.PI) / 180;
  const rowCount = Math.max(5, Math.min(14, Math.round(Math.sqrt(hall.seats / 3))));
  const rowGap = (r1 - r0) / Math.max(1, rowCount - 1);
  // Seats per row follow the row's length, scaled so the total comes close to the count asked for.
  const lengths = Array.from({ length: rowCount }, (_, r) => (r0 + rowGap * r) * (2 * span - 2 * aisleGap));
  const total = lengths.reduce((a, b) => a + b, 0);
  type Seat = { x: number; y: number; r: number; angle: number; row: number };
  const seats: Seat[] = [];
  lengths.forEach((length, row) => {
    const radius = r0 + rowGap * row;
    const n = Math.max(6, Math.round((length / total) * hall.seats));
    // Three blocks of seats split by two aisles.
    const blocks: [number, number][] = [[-span, -aisle - aisleGap], [-aisle + aisleGap, aisle - aisleGap], [aisle + aisleGap, span]];
    const widthAll = blocks.reduce((sum, [a, b]) => sum + (b - a), 0);
    for (const [a, b] of blocks) {
      const m = Math.max(2, Math.round((n * (b - a)) / widthAll));
      for (let k = 0; k < m; k++) {
        const angle = a + ((k + 0.5) / m) * (b - a);
        seats.push({ x: cx + radius * Math.sin(angle), y: cy + radius * Math.cos(angle), r: radius, angle, row });
      }
    }
  });
  const dot = Math.max(5, Math.min(11, rowGap * 0.26, (Math.PI * 2 * r0 * (span / Math.PI)) / Math.max(1, (lengths[0] / total) * hall.seats) * 0.3));
  // Who is called: spread across the hall, the same every render.
  const picked: number[] = [];
  let seed = 7;
  let tries = 0;
  while (picked.length < Math.min(hall.calls.length, seats.length)) {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    const index = (seed >>> 8) % seats.length;
    tries++;
    const near = tries < 4000 && picked.some((other) => Math.hypot(seats[other].x - seats[index].x, seats[other].y - seats[index].y) < dot * 9);
    if (!picked.includes(index) && !near) picked.push(index);
    if (tries > 20000) break;
  }
  const callOf = new Map<number, number>();
  picked.forEach((index, k) => callOf.set(index, hall.calls[k]));
  const dread = hall.dreadAt != null ? ease((since - hall.dreadAt) / 1.2) : 0;
  const rowIn = (row: number) => ease((since - 0.3 - row * 0.07) / 0.5);
  const exitY = cy + r1 + rowGap * 0.9;
  // The walk out: along the row to the nearest aisle, then down the aisle and out at the back.
  const walk = (seat: Seat, t: number) => {
    const side = seat.angle >= 0 ? 1 : -1;
    const aisleAngle = Math.abs(seat.angle) > aisle * 2.2 ? side * (span + aisleGap * 1.2) : side * aisle;
    const ax = cx + seat.r * Math.sin(aisleAngle);
    const ay = cy + seat.r * Math.cos(aisleAngle);
    const ex = cx + (r1 + rowGap * 0.9) * Math.sin(aisleAngle);
    const ey = cy + (r1 + rowGap * 0.9) * Math.cos(aisleAngle);
    const first = Math.hypot(ax - seat.x, ay - seat.y);
    const second = Math.hypot(ex - ax, ey - ay);
    const along = t * (first + second);
    if (along <= first) {
      const f = first ? along / first : 1;
      return { x: seat.x + (ax - seat.x) * f, y: seat.y + (ay - seat.y) * f };
    }
    const f = second ? (along - first) / second : 1;
    return { x: ax + (ex - ax) * f, y: ay + (ey - ay) * f };
  };
  const titleIn = ease((since - 0.1) / 0.7);
  const stageIn = ease((since - 0.2) / 0.6);
  const asset = hall.picture ? assets.find((entry) => entry.id === hall.picture) ?? null : null;
  const card = 92;
  const edge = 5;
  const stageY = cy + r0 * 0.42;
  const stageW = width * 0.3;
  const label = (text: string, y: number, size: number, opacity: number, weight = 700) => (
    <div style={{ position: 'absolute', left: 0, width, top: y, textAlign: 'center', opacity, fontFamily: COMPARE_FONT, fontSize: size, fontWeight: weight, fontStyle: 'italic', letterSpacing: '0.18em', color: '#F2EFE8', textTransform: 'uppercase' }}>{text}</div>
  );
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width, height }}>
      {hall.title ? label(hall.title, height * 0.035, 34, titleIn * 0.92, 800) : null}
      {hall.note ? label(hall.note, height * 0.035 + 46, 22, titleIn * 0.75, 600) : null}
      <svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }}>
        {/* The stage: a shallow curved front edge. */}
        <path d={`M${cx - stageW / 2} ${stageY - 30} L${cx + stageW / 2} ${stageY - 30} L${cx + stageW / 2} ${stageY} Q${cx} ${stageY + 34} ${cx - stageW / 2} ${stageY} Z`} fill="#F2EFE8" fillOpacity={0.08 * stageIn} stroke="#F2EFE8" strokeOpacity={0.5 * stageIn} strokeWidth={2.5} />
        {/* The back wall with its two doors where the aisles end. */}
        <path d={`M${cx - (r1 + rowGap * 0.9) * Math.sin(span + aisleGap * 2.4)} ${cy + (r1 + rowGap * 0.9) * Math.cos(span + aisleGap * 2.4)} A${r1 + rowGap * 0.9} ${r1 + rowGap * 0.9} 0 0 0 ${cx + (r1 + rowGap * 0.9) * Math.sin(span + aisleGap * 2.4)} ${cy + (r1 + rowGap * 0.9) * Math.cos(span + aisleGap * 2.4)}`} fill="none" stroke="#F2EFE8" strokeOpacity={0.28 * stageIn} strokeWidth={2} strokeDasharray="16 10" />
        {hall.camera
          ? (() => {
              // A film camera on its tripod at the back, facing the stage.
              const x = cx;
              const y = exitY + 6;
              const o = stageIn * 0.85;
              return (
                <g opacity={o} transform={`translate(${x} ${y})`}>
                  <rect x={-17} y={-30} width={34} height={22} rx={3} fill="#F2EFE8" />
                  <path d="M-8 -30 L-14 -42 L14 -42 L8 -30 Z" fill="#F2EFE8" />
                  <circle cx={-8} cy={-40} r={0} />
                  <path d="M0 -8 L-12 14 M0 -8 L12 14 M0 -8 L0 14" stroke="#F2EFE8" strokeWidth={2.5} />
                </g>
              );
            })()
          : null}
        {seats.map((seat, index) => {
          const call = callOf.get(index);
          const appear = rowIn(seat.row);
          if (appear <= 0) return null;
          const shake = dread > 0 && call == null ? Math.sin(since * 9 + index * 1.7) * 0.6 * dread : 0;
          const pulse = dread > 0 ? (0.5 + 0.5 * Math.sin(since * 3.2 + seat.row * 0.6)) * dread : 0;
          const filled = call == null || since < call;
          const red = call != null ? ease((since - call) / 0.25) : 0;
          const leave = call != null ? clamp((since - call - 0.55) / 1.5) : 0;
          // The seat itself: filled while someone sits in it, an empty ring once they are gone.
          const seatFill = call != null && leave > 0 ? 0 : 1;
          const tint = `rgb(${Math.round(242 - (242 - 222) * pulse * 0.6)},${Math.round(239 - (239 - 120) * pulse * 0.6)},${Math.round(232 - (232 - 110) * pulse * 0.6)})`;
          const pieces: React.ReactNode[] = [
            <circle key={`s${index}`} cx={seat.x + shake} cy={seat.y} r={dot * (0.75 + 0.25 * appear)} fill={filled && seatFill ? tint : 'none'} fillOpacity={0.82 * appear} stroke="#F2EFE8" strokeOpacity={filled && seatFill ? 0 : 0.4} strokeWidth={1.6} />,
          ];
          if (call != null && since >= call) {
            const at = walk(seat, ease(leave));
            const gone = clamp((leave - 0.82) / 0.18);
            const ring = clamp((since - call) / 0.6);
            pieces.push(
              <g key={`c${index}`}>
                {ring < 1 ? <circle cx={seat.x} cy={seat.y} r={dot * (1 + ring * 2.6)} fill="none" stroke="#E5322D" strokeOpacity={0.8 * (1 - ring)} strokeWidth={3} /> : null}
                <circle cx={at.x} cy={at.y} r={dot * 1.1} fill="#E5322D" fillOpacity={red * (1 - gone)} />
              </g>,
            );
          }
          return <React.Fragment key={index}>{pieces}</React.Fragment>;
        })}
      </svg>
      {asset?.dataUrl ? (
        <div style={{ position: 'absolute', left: cx - card / 2 - edge, top: stageY - 30 - card - edge * 2 + 14, width: card + edge * 2, height: card + edge * 2, background: '#ECE8DF', opacity: stageIn, boxShadow: '0 14px 26px rgba(0,0,0,0.5)', transform: 'rotate(-1.5deg)' }}>
          <img src={asset.dataUrl} alt="" style={{ position: 'absolute', left: edge, top: edge, width: card, height: card, objectFit: 'cover', objectPosition: '50% 25%', filter: 'grayscale(0.3) contrast(1.05)' }} />
        </div>
      ) : null}
    </div>
  );
};

const TreeChart: React.FC<{ element: MotionElement; since: number; assets: AssetRef[]; width: number; height: number }> = ({ element, since, assets, width, height }) => {
  const tree = element.hexTree!;
  const ease = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
  const rows = tree.rows;
  const count = rows.length;
  const maxRow = Math.max(...rows);
  const size = Math.round(Math.min(150, (width * 0.62) / Math.max(1, maxRow) - 34, (height * 0.62) / count - 70));
  const border = Math.max(5, Math.round(size * 0.05));
  const card = size + border * 2;
  const gapX = Math.min(card + 70, (width * 0.66) / Math.max(1, maxRow - 1 || 1));
  const topY = height * 0.27;
  const bottomY = height * 0.8;
  const gapY = count > 1 ? (bottomY - topY) / (count - 1) : 0;
  const rowY = (r: number) => (count > 1 ? topY + gapY * r : height * 0.5);
  const cardX = (r: number, c: number) => width / 2 + (c - (rows[r] - 1) / 2) * gapX;
  const cells = tree.cellsAt != null ? ease((since - tree.cellsAt) / 1.2) : 0;
  const cellsIn = tree.cellsAt != null ? ease((since - tree.cellsAt - 0.8) / 1.0) : 0;
  const suspectIn = tree.suspectAt != null ? ease((since - tree.suspectAt) / 0.5) : 0;
  const flip = tree.replaceAt != null ? Math.max(0, Math.min(1, (since - tree.replaceAt) / 0.7)) : 0;
  const isSuspect = (r: number, c: number) => tree.suspects.some(([row, card]) => row === r + 1 && card === c + 1);
  let pictureIndex = 0;
  const pictureFor: (string | null)[][] = rows.map((n) => Array.from({ length: n }, () => tree.pictures[pictureIndex++] ?? null));
  const rowIn = (r: number) => ease((since - 0.3 - r * 0.55) / 0.7);
  let nameIndex = 0;
  const nameFor: string[][] = rows.map((n) => Array.from({ length: n }, () => tree.names?.[nameIndex++] ?? ''));
  const named = Boolean(tree.names?.some(Boolean));
  // A name under a card: small spaced italic capitals, on two lines when long.
  const cardName = (key: string, text: string, x: number, y: number, opacity: number) =>
    text ? (
      <div key={key} style={{ position: 'absolute', left: x - 110, top: y, width: 220, textAlign: 'center', opacity, fontFamily: COMPARE_FONT, fontSize: 17, lineHeight: '21px', fontWeight: 700, fontStyle: 'italic', letterSpacing: '0.1em', color: '#F2EFE8', textTransform: 'uppercase' }}>
        {wrapWords(text.toUpperCase(), 16).map((line, index) => (
          <div key={index}>{line}</div>
        ))}
      </div>
    ) : null;
  const lines: React.ReactNode[] = [];
  for (let r = 1; r < count; r++) {
    for (let c = 0; c < rows[r]; c++) {
      // Each card hangs from the card above it in the same share of the row.
      const parent = Math.min(rows[r - 1] - 1, Math.floor(((c + 0.5) / rows[r]) * rows[r - 1]));
      const x1 = cardX(r - 1, parent);
      const y1 = rowY(r - 1) + card / 2;
      const x2 = cardX(r, c);
      const y2 = rowY(r) - card / 2;
      const mid = (y1 + y2) / 2;
      const grow = ease((since - 0.55 - r * 0.55) / 0.6);
      const d = `M${x1.toFixed(1)} ${y1.toFixed(1)} V${mid.toFixed(1)} H${x2.toFixed(1)} V${y2.toFixed(1)}`;
      lines.push(<path key={`l${r}-${c}`} d={d} fill="none" stroke="#F2EFE8" strokeOpacity={0.55 * (1 - cells)} strokeWidth={2.5} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - grow} />);
    }
  }
  // Cells of five: everything under the top card regroups into separate clusters, each with its own outline.
  const cellCount = tree.cells;
  const cellCard = Math.round(size * 0.62);
  const cellGap = cellCard + 16;
  const cellWidth = cellGap * 5 - 16 + 40;
  const cellSpacing = Math.min(cellWidth + 70, (width * 0.92) / cellCount);
  const cellY = height * 0.66;
  const cellX = (k: number) => width / 2 + (k - (cellCount - 1) / 2) * cellSpacing;
  const label = (text: string, x: number, y: number, opacity: number, sizePx = 26) => (
    <div style={{ position: 'absolute', left: x, top: y, transform: 'translate(-50%, 0)', opacity, whiteSpace: 'nowrap', fontFamily: COMPARE_FONT, fontSize: sizePx, fontWeight: 700, fontStyle: 'italic', letterSpacing: '0.16em', marginRight: '-0.16em', color: '#F2EFE8', textTransform: 'uppercase' }}>{text}</div>
  );
  const postcard = (key: string, x: number, y: number, side: number, opacity: number, lean: number, inner: React.ReactNode, green: number, scaleX = 1) => {
    const edge = Math.max(4, Math.round(side * 0.05));
    const total = side + edge * 2;
    return (
      <div key={key} style={{ position: 'absolute', left: x - total / 2, top: y - total / 2, width: total, height: total, background: '#ECE8DF', opacity, boxShadow: green > 0 ? `0 0 0 ${(6 * green).toFixed(1)}px #1FCB64, 0 14px 26px rgba(0,0,0,0.45)` : '0 14px 26px rgba(0,0,0,0.45)', transform: `rotate(${lean.toFixed(2)}deg) scaleX(${scaleX.toFixed(3)})` }}>
        <div style={{ position: 'absolute', left: edge, top: edge, width: side, height: side, overflow: 'hidden', background: '#2A2C2B' }}>{inner}</div>
      </div>
    );
  };
  const picture = (assetId: string | null, side: number, fresh: boolean) => {
    const asset = assetId ? assets.find((entry) => entry.id === assetId) ?? null : null;
    return asset?.dataUrl ? <img src={asset.dataUrl} alt="" style={{ width: side, height: side, objectFit: 'cover', objectPosition: '50% 30%', filter: 'grayscale(0.3) contrast(1.05)' }} /> : <TreeFigure size={side} fresh={fresh} />;
  };
  const titleIn = ease((since - 0.1) / 0.7);
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width, height }}>
      {tree.title ? label(tree.title, width / 2, height * 0.07, titleIn * 0.9, 34) : null}
      <svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }}>
        {lines}
        {/* After the break-up, each cell's line up to the top is cut short: it fades out halfway, so nobody sees above. */}
        {cellsIn > 0
          ? Array.from({ length: cellCount }, (_, k) => {
              const x = cellX(k);
              const yTop = rowY(0) + card / 2 + 24;
              const yBottom = cellY - cellCard / 2 - 28;
              const mid = yTop + (yBottom - yTop) * 0.55;
              return (
                <g key={`cut${k}`} opacity={cellsIn}>
                  <line x1={x} y1={yBottom} x2={x} y2={mid} stroke="#F2EFE8" strokeOpacity={0.5} strokeWidth={2.5} strokeDasharray="7 9" />
                  <text x={x} y={mid - 14} textAnchor="middle" fontFamily={COMPARE_FONT} fontWeight={800} fontSize={40} fill="#1FCB64">?</text>
                </g>
              );
            })
          : null}
        {cellsIn > 0
          ? Array.from({ length: cellCount }, (_, k) => (
              <rect key={`box${k}`} x={cellX(k) - cellWidth / 2} y={cellY - cellCard / 2 - 20} width={cellWidth} height={cellCard + 40} rx={18} fill="none" stroke="#F2EFE8" strokeOpacity={0.45 * cellsIn} strokeWidth={2.5} strokeDasharray="10 8" />
            ))
          : null}
      </svg>
      {rows.map((n, r) => {
        // Rows under the top fade away as the party breaks up into cells.
        const fade = r === 0 ? 1 : 1 - cells;
        if (fade <= 0) return null;
        return (
          <React.Fragment key={`row${r}`}>
            {tree.labels[r] && count > 1 && (r > 0 || named) ? label(tree.labels[r], cardX(r, 0) - card / 2 - 40 - tree.labels[r].length * 9, rowY(r) - 16, rowIn(r) * 0.8 * fade, 24) : null}
            {Array.from({ length: n }, (_, c) => {
              const suspect = isSuspect(r, c);
              // The flip: the old card turns edge-on, and the new member turns face-on in its place.
              const turning = suspect && flip > 0 ? Math.abs(Math.cos(flip * Math.PI)) : 1;
              const fresh = suspect && flip >= 0.5;
              const green = suspect ? suspectIn * (fresh ? 1 - ease((since - (tree.replaceAt ?? 0) - 0.6) / 0.8) : 0.75 + 0.25 * Math.sin(since * 4)) : 0;
              const lean = ((r * 7 + c * 3) % 5) - 2;
              const shownName = fresh ? tree.fresh ?? '' : nameFor[r][c];
              const nameShown = rowIn(r) * fade * (suspect && flip > 0 ? Math.abs(Math.cos(flip * Math.PI)) : 1);
              return (
                <React.Fragment key={`f${r}-${c}`}>
                  {postcard(`c${r}-${c}`, cardX(r, c), rowY(r) + (1 - rowIn(r)) * 16, size, rowIn(r) * fade, lean * 0.6, picture(fresh ? null : pictureFor[r][c], size, fresh), green, Math.max(0.02, turning))}
                  {cardName(`n${r}-${c}`, shownName, cardX(r, c), rowY(r) + card / 2 + 12, nameShown)}
                </React.Fragment>
              );
            })}
          </React.Fragment>
        );
      })}
      {!named && (tree.labels[0] || tree.top) ? label(tree.top ?? tree.labels[0], cardX(0, 0), rowY(0) + card / 2 + 14, rowIn(0) * 0.9, 28) : null}
      {cellsIn > 0
        ? Array.from({ length: cellCount }, (_, k) => (
            <React.Fragment key={`cell${k}`}>
              {Array.from({ length: 5 }, (_, m) => {
                const x = cellX(k) + (m - 2) * cellGap;
                const pop = ease((since - (tree.cellsAt ?? 0) - 0.8 - m * 0.08 - k * 0.15) / 0.6);
                return postcard(`k${k}-${m}`, x, cellY + (1 - pop) * 14, cellCard - 8, pop, ((k + m) % 3) - 1, <TreeFigure size={cellCard - 8} fresh={false} />, 0);
              })}
            </React.Fragment>
          ))
        : null}
      {tree.cellsLabel && cellsIn > 0 ? label(tree.cellsLabel, width / 2, cellY + cellCard / 2 + 40, cellsIn * 0.9, 30) : null}
    </div>
  );
};

/**
 * "split": a country's shape and a company's logo side by side over the blurred shot, each filled from the
 * bottom to its share, the figure under each counting with it. A later share ("then 55% at 3s") moves both.
 */
const SplitShares: React.FC<{ element: MotionElement; since: number; assets: AssetRef[]; width: number; height: number }> = ({ element, since, assets, width, height }) => {
  const split = element.hexSplit!;
  const ease = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
  const smoothStep = (t: number) => {
    const c = Math.max(0, Math.min(1, t));
    return c * c * (3 - 2 * c);
  };
  const box = Math.min(height * 0.46, width * 0.26);
  const cy = height * 0.5;
  const leftX = width * 0.33;
  const rightX = width * 0.67;
  const shape = React.useMemo(() => {
    const polygons = mainPolygonsLonLat(split.countryId);
    const feature = { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: polygons } } as const;
    const [lon, lat] = geoCentroid(feature as never);
    const projection = geoAzimuthalEqualArea().rotate([-lon, -lat]).scale(1).translate([0, 0]);
    const bounds = geoPath(projection).bounds(feature as never);
    const w = Math.max(1e-9, bounds[1][0] - bounds[0][0]);
    const h = Math.max(1e-9, bounds[1][1] - bounds[0][1]);
    const scale = Math.min(box / w, box / h);
    const left = leftX - (w * scale) / 2;
    const top = cy - (h * scale) / 2;
    projection.scale(scale).translate([left - bounds[0][0] * scale, top - bounds[0][1] * scale]);
    return { d: geoPath(projection)(feature as never) ?? '', top, bottom: top + h * scale, left, right: left + w * scale };
  }, [split.countryId, box, leftX, cy]);
  const asset = split.assetId ? assets.find((entry) => entry.id === split.assetId) ?? null : null;
  const aspect = asset?.width && asset?.height ? asset.width / asset.height : 1;
  const logoW = aspect >= 1 ? box : box * aspect;
  const logoH = aspect >= 1 ? box / aspect : box;
  const logoTop = cy - logoH / 2;
  // Shares: they fill up together from nothing, then move on to the later share if one is given.
  const fillIn = smoothStep((since - 0.9) / 1.4);
  const move = split.to != null ? smoothStep((since - (split.at ?? 2.5)) / 1.2) : 0;
  const share = (split.share + ((split.to ?? split.share) - split.share) * move) * fillIn;
  const other = (1 - split.share + ((1 - (split.to ?? split.share)) - (1 - split.share)) * move) * fillIn;
  const shownL = ease((since - 0.3) / 0.6);
  const shownR = ease((since - 0.55) / 0.6);
  const titleIn = ease((since - 0.1) / 0.6);
  const clipL = `${element.id}-split-l`;
  const clipR = `${element.id}-split-r`;
  const shapeH = shape.bottom - shape.top;
  const font = COMPARE_FONT;
  const figure = (value: number, x: number, y: number, shown: number, green: boolean, label: string) => (
    <div style={{ position: 'absolute', left: x, top: y, transform: `translate(-50%, ${(1 - shown) * 12}px)`, opacity: shown, textAlign: 'center', whiteSpace: 'nowrap' }}>
      <div style={{ fontFamily: font, fontSize: 84, fontWeight: 800, color: green ? '#1FCB64' : '#F2EFE8', fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{Math.round(value * 100)}%</div>
      <div style={{ fontFamily: font, fontSize: 40, fontWeight: 800, letterSpacing: '0.22em', marginRight: '-0.22em', color: '#F2EFE8', marginTop: 14 }}>{label}</div>
    </div>
  );
  return (
    <>
      {element.text ? (
        <div style={{ position: 'absolute', left: 0, width, top: height * 0.1, textAlign: 'center', opacity: titleIn, transform: `translateY(${(1 - titleIn) * 12}px)`, fontFamily: font, fontSize: 52, fontWeight: 800, letterSpacing: '0.2em', marginRight: '-0.2em', color: '#F2EFE8', textTransform: 'uppercase' }}>
          {element.text}
        </div>
      ) : null}
      <svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
        <defs>
          <clipPath id={clipL}>
            <rect x={shape.left - 20} y={shape.bottom - shapeH * share} width={shape.right - shape.left + 40} height={shapeH * share + 4} />
          </clipPath>
          <clipPath id={clipR}>
            <rect x={rightX - logoW / 2 - 20} y={logoTop + logoH * (1 - other)} width={logoW + 40} height={logoH * other + 4} />
          </clipPath>
        </defs>
        <g opacity={shownL}>
          <path d={shape.d} fill="#F2EFE8" fillOpacity={0.14} stroke="#F2EFE8" strokeOpacity={0.45} strokeWidth={2} strokeLinejoin="round" />
          <path d={shape.d} fill="#1FCB64" clipPath={`url(#${clipL})`} />
        </g>
        {asset?.dataUrl ? (
          <g opacity={shownR}>
            <image href={asset.dataUrl} x={rightX - logoW / 2} y={logoTop} width={logoW} height={logoH} preserveAspectRatio="xMidYMid meet" opacity={0.22} style={{ filter: 'grayscale(1) brightness(1.6)' }} />
            <image href={asset.dataUrl} x={rightX - logoW / 2} y={logoTop} width={logoW} height={logoH} preserveAspectRatio="xMidYMid meet" clipPath={`url(#${clipR})`} />
          </g>
        ) : null}
      </svg>
      {figure(share, leftX, Math.max(shape.bottom, logoTop + logoH) + 40, shownL, true, split.label)}
      {figure(other, rightX, Math.max(shape.bottom, logoTop + logoH) + 40, shownR, false, split.otherLabel)}
    </>
  );
};

/**
 * One portrait in the middle of the frame ("hexagon", or "postcard"): the shot behind darkens so it is only
 * faintly seen, a square print like a postcard settles in with a slight lean, the photo inside creeps in and
 * drifts slowly, and the name rises in under it in large spaced italic capitals a moment later.
 */
// Chapter titles: Aref Ruqaa, a calligraphic face drawn from Arabic Ruqʿah lettering (SIL Open Font License, bundled in src/assets/fonts).
const CHAPTER_FONT = '"Aref Ruqaa", "Source Serif 4 Variable", Georgia, serif';

// Chapter titles stay on one line: a long title is set smaller so it keeps a clear margin on both sides.
let chapterMeasure: CanvasRenderingContext2D | null = null;
const chapterTitleSize = (text: string, width: number, base = 104, spacing = 0.05): number => {
  if (typeof document === 'undefined') return base;
  chapterMeasure = chapterMeasure ?? document.createElement('canvas').getContext('2d');
  if (!chapterMeasure) return base;
  chapterMeasure.font = `700 ${base}px ${CHAPTER_FONT}`;
  const natural = chapterMeasure.measureText(text).width + text.length * base * spacing;
  const room = width * 0.84;
  return natural > room ? Math.floor((base * room) / natural) : base;
};

const HexagonElement: React.FC<{ element: MotionElement; state: ElementState; assets: AssetRef[]; width: number; height: number }> = ({ element, state, assets, width, height }) => {
  const since = state.since;
  const ease = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
  // "statement": words alone over the blurred shot, no picture.
  const wordsOnly = Array.isArray(element.hexItems) && element.hexItems.length === 0;
  const items = wordsOnly ? [] : element.hexItems?.length ? element.hexItems : [{ assetId: element.assetId, label: element.text ?? '', delay: 0 }];
  // Each picture is a square portrait like a postcard: a print with a light border, a slight lean and a soft
  // shadow, standing in the middle of the frame; its name, and any note (an age, a rank changing), sit under it.
  const single = items.length === 1;
  const noted = single && Boolean(element.hexNote || element.hexRank || element.hexTitles?.length);
  const size = element.hexSize ?? (items.length > 1 ? 380 : (element.hexTitles?.length ?? 0) > 1 ? 340 : noted ? 400 : 440);
  const border = Math.round(size * 0.045);
  const card = size + border * 2;
  // With notes under the name the postcard sits higher, so name, note and rank all keep inside the frame.
  const titlesCount = element.hexTitles?.length ?? 0;
  const cy = height * (titlesCount > 1 ? 0.29 : element.hexRank ? 0.33 : noted ? 0.37 : 0.4);
  // With two, the first stands alone in the middle until the second arrives, then slides aside for it.
  // Two cards stand far enough apart that two long names (and notes under them) never touch.
  const gap = card * (element.hexItems?.some((item) => item.note || item.label.length > 14) ? 0.8 : 0.66);
  const second = items.length > 1 ? ease((since - items[1].delay) / 0.9) : 0;
  const centres = items.length > 1 ? [width / 2 - gap * (items[1].delay > 0 ? second : 1), width / 2 + gap] : [width / 2];
  const greenWords = (text: string) =>
    text.split(/(\*[^*]+\*)/).map((part, index) =>
      part.startsWith('*') && part.endsWith('*') ? (
        <span key={index} style={{ color: '#1FCB64' }}>
          {part.slice(1, -1)}
        </span>
      ) : (
        <React.Fragment key={index}>{part}</React.Fragment>
      ),
    );
  const textStyle: React.CSSProperties = { fontFamily: COMPARE_FONT, fontWeight: 800, color: '#F2EFE8', textTransform: 'uppercase', whiteSpace: 'nowrap' };
  const below = cy + card / 2 + 46;
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width, height, opacity: state.opacity, pointerEvents: 'none' }}>
      {/* The shot behind softens and darkens, so it is still faintly seen. */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          // Chapter cards blur the shot heavily and darken it more, so the title stands well clear of it.
          background: `rgba(14, 15, 16, ${(element.hexChapter ? (element.hexBlur !== undefined && element.hexBlur < 15 ? 0.5 : 0.72) : 0.62) * ease(since / 0.8)})`,
          transform: 'translateZ(0)',
          backdropFilter: `blur(${((element.hexChapter ? element.hexBlur ?? 28 : 9) * ease(since / 0.8)).toFixed(2)}px)`,
          WebkitBackdropFilter: `blur(${((element.hexChapter ? element.hexBlur ?? 28 : 9) * ease(since / 0.8)).toFixed(2)}px)`,
        }}
      />
      {/* Everything over the softened shot sits on its own layer, so the names and cards never flicker as the
          blurred map or shot behind them redraws (a backdrop blur over a moving map can flash text in the player). */}
      <div style={{ position: 'absolute', left: 0, top: 0, width, height, transform: 'translateZ(0)', willChange: 'transform', backfaceVisibility: 'hidden' }}>
        {items.map((item, index) => {
          const local = since - item.delay;
          if (local <= 0) return null;
          const asset = item.assetId ? assets.find((entry) => entry.id === item.assetId) ?? null : null;
          const cx = centres[index];
          const grow = ease(local / 0.9);
          const word = ease((local - (items.length > 1 ? 0.6 : 0.9)) / 0.7);
          // The print settles from a slightly bigger lean to its resting one, like a card laid down.
          const lean = (index % 2 === 0 ? -1.6 : 1.6) * (0.55 + 0.45 * (1 - grow));
          // The photo creeps in and drifts across over the whole time it is on screen.
          const creep = 1.04 + Math.min(1, local / 9) * 0.07;
          const drift = Math.min(1, local / 9) * size * 0.025 * (index % 2 === 0 ? 1 : -1);
          return (
            <React.Fragment key={index}>
              <div
                style={{
                  position: 'absolute',
                  left: cx - card / 2,
                  top: cy - card / 2,
                  width: card,
                  height: card,
                  background: '#ECE8DF',
                  boxShadow: '0 26px 46px rgba(0,0,0,0.5), 0 3px 8px rgba(0,0,0,0.35)',
                  opacity: grow,
                  transform: `translateY(${((1 - grow) * 22).toFixed(2)}px) rotate(${lean.toFixed(3)}deg) scale(${(0.94 + 0.06 * grow).toFixed(4)})`,
                }}
              >
                <div style={{ position: 'absolute', left: border, top: border, width: size, height: size, overflow: 'hidden', background: '#2A2C2B' }}>
                  {asset?.dataUrl ? (
                    <img
                      src={asset.dataUrl}
                      alt=""
                      style={{
                        position: 'absolute',
                        left: (size - size * creep) / 2 - drift,
                        top: (size - size * creep) / 2,
                        width: size * creep,
                        height: size * creep,
                        objectFit: 'cover',
                        objectPosition: '50% 30%',
                        filter: 'grayscale(0.3) contrast(1.05)',
                      }}
                    />
                  ) : (
                    <TreeFigure size={size} fresh={false} />
                  )}
                </div>
              </div>
              {item.label && !noted ? (
                <div style={{ position: 'absolute', left: cx, top: below, transform: `translate(-50%, ${(1 - word) * 14}px)`, opacity: word, whiteSpace: 'nowrap', fontFamily: COMPARE_FONT, fontSize: items.length > 1 ? Math.min(46, (gap * 1.75) / Math.max(1, item.label.length)) : 60, fontWeight: 800, fontStyle: 'italic', letterSpacing: '0.16em', marginRight: '-0.16em', color: element.hexRed ? '#E5322D' : '#F2EFE8', textTransform: 'uppercase' }}>
                  {item.label}
                </div>
              ) : null}
              {item.note && items.length > 1
                ? (() => {
                    // A card's note (a title or rank) comes in under its name at its own time, smaller and in italics.
                    const noteIn = ease((since - (item.noteAt ?? item.delay + 1.2)) / 0.6);
                    return noteIn > 0 ? (
                      <div style={{ position: 'absolute', left: cx - gap * 0.88, top: below + 62, width: gap * 1.76, textAlign: 'center', transform: `translateY(${(1 - noteIn) * 10}px)`, opacity: noteIn * 0.92, fontFamily: COMPARE_FONT, fontSize: 22, lineHeight: '30px', fontWeight: 700, fontStyle: 'italic', letterSpacing: '0.16em', color: '#F2EFE8', textTransform: 'uppercase' }}>
                        {greenWords(item.note)}
                      </div>
                    ) : null;
                  })()
                : null}
            </React.Fragment>
          );
        })}
        {noted
          ? (() => {
              const rank = element.hexRank;
              const nameIn = ease((since - 0.7) / 0.7);
              const noteIn = ease((since - 1.1) / 0.7);
              const rankIn = ease((since - 1.5) / 0.7);
              const strike = rank ? ease((since - rank.at) / 0.5) : 0;
              const newRank = rank ? ease((since - rank.at - 0.45) / 0.7) : 0;
              const room = width - 240;
              const newSize = rank ? Math.max(40, Math.min(56, room / Math.max(1, rank.to.length * 0.9))) : 56;
              return (
                <div style={{ position: 'absolute', left: 0, width, top: below, textAlign: 'center' }}>
                  <div style={{ ...textStyle, fontStyle: 'italic', fontSize: Math.max(44, Math.min(64, room / Math.max(1, items[0].label.length * 0.86))), letterSpacing: '0.14em', marginRight: '-0.14em', ...(element.hexRed ? { color: '#E5322D' } : {}), opacity: nameIn, transform: `translateY(${(1 - nameIn) * 14}px)` }}>{items[0].label}</div>
                  {element.hexNote ? (
                    <div style={{ ...textStyle, fontStyle: 'italic', fontWeight: 600, fontSize: 34, letterSpacing: '0.24em', marginRight: '-0.24em', marginTop: 14, opacity: noteIn * 0.9, transform: `translateY(${(1 - noteIn) * 12}px)` }}>{greenWords(element.hexNote)}</div>
                  ) : null}
                  {rank ? (
                    <div style={{ marginTop: 22, opacity: rankIn, transform: `translateY(${(1 - rankIn) * 12}px)` }}>
                      <div style={{ position: 'relative', display: 'inline-block' }}>
                        <div style={{ ...textStyle, fontStyle: 'italic', fontWeight: 600, fontSize: 34, letterSpacing: '0.2em', opacity: 1 - strike * 0.45 }}>{rank.from}</div>
                        {/* The old rank is struck through with one hand-drawn red line. */}
                        <svg width={rank.from.length * 34 * 0.9 + 40} height={60} style={{ position: 'absolute', left: -20, top: -10, overflow: 'visible' }}>
                          <path d={`M4 34 Q ${(rank.from.length * 34 * 0.9 + 40) / 2} 22 ${rank.from.length * 34 * 0.9 + 36} 30`} fill="none" stroke="#E5322D" strokeWidth={6} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - strike} />
                        </svg>
                      </div>
                      <div style={{ ...textStyle, fontStyle: 'italic', fontSize: newSize, letterSpacing: '0.16em', color: '#1FCB64', marginTop: 10, whiteSpace: 'normal', lineHeight: 1.15, opacity: newRank, transform: `translateY(${(1 - newRank) * 14}px)` }}>{rank.to}</div>
                    </div>
                  ) : null}
                  {/* Titles, one under another, each coming in at its own second. */}
                  {element.hexTitles?.map((title, index) => {
                    const titleIn = ease((since - title.at) / 0.6);
                    return (
                      <div key={index} style={{ ...textStyle, fontStyle: 'italic', fontWeight: 700, fontSize: Math.min(30, (width - 300) / Math.max(1, title.text.length * 0.8)), letterSpacing: '0.16em', marginRight: '-0.16em', marginTop: index === 0 ? 20 : 10, opacity: titleIn * 0.95, transform: `translateY(${(1 - titleIn) * 12}px)` }}>
                        {greenWords(title.text)}
                      </div>
                    );
                  })}
                </div>
              );
            })()
          : null}
        {element.hexSplit ? <SplitShares element={element} since={since} assets={assets} width={width} height={height} /> : null}
        {element.hexIcons?.length ? <CrossedIcons element={element} since={since} width={width} height={height} /> : null}
        {element.hexTree ? <TreeChart element={element} since={since} assets={assets} width={width} height={height} /> : null}
        {element.hexTally ? <TallyChart element={element} since={since} width={width} height={height} /> : null}
        {element.hexHall ? <HallChart element={element} since={since} assets={assets} width={width} height={height} /> : null}
        {wordsOnly && element.text && !element.hexSplit && !element.hexIcons?.length && !element.hexTree && !element.hexHall && !element.hexTally
          ? (() => {
              const words = ease((since - 0.35) / 0.8);
              const note = ease((since - 0.9) / 0.7);
              if (element.hexChapter) {
                // Chapter card: the small light line first, then the heavy title slides up under it; the words creep
                // slowly towards the viewer the whole time the card is up.
                const kickerIn = ease((since - 0.3) / 0.7);
                const titleIn = ease((since - 0.75) / 0.8);
                return (
                  <div style={{ position: 'absolute', left: 0, width, top: height * 0.47, textAlign: 'center', transform: `translateY(-50%) scale(${(1 + 0.035 * clamp01(since / 5.5)).toFixed(4)})` }}>
                    {element.hexNote ? (
                      <div style={{ ...textStyle, fontSize: 46, fontWeight: 300, fontStyle: 'italic', textTransform: 'none', letterSpacing: '0.08em', marginRight: '-0.08em', opacity: kickerIn * 0.85, transform: `translateY(${(1 - kickerIn) * 16}px)` }}>{greenWords(element.hexNote)}</div>
                    ) : null}
                    <div style={{ ...textStyle, fontFamily: CHAPTER_FONT, fontSize: chapterTitleSize(element.text.replace(/\*/g, '').toUpperCase(), width), fontWeight: 700, letterSpacing: '0.05em', marginRight: '-0.05em', marginTop: 14, lineHeight: 1.15, opacity: titleIn, transform: `translateY(${(1 - titleIn) * 26}px)` }}>{greenWords(element.text.toUpperCase())}</div>
                  </div>
                );
              }
              return (
                <div style={{ position: 'absolute', left: 0, width, top: height * 0.42, textAlign: 'center', transform: `translateY(-50%)` }}>
                  <div style={{ ...textStyle, fontSize: 104, letterSpacing: '0.16em', marginRight: '-0.16em', opacity: words, transform: `translateY(${(1 - words) * 18}px)` }}>{greenWords(element.text)}</div>
                  {element.hexNote ? (
                    <div style={{ ...textStyle, fontSize: 36, letterSpacing: '0.3em', marginRight: '-0.3em', marginTop: 26, opacity: note * 0.85 }}>{greenWords(element.hexNote)}</div>
                  ) : null}
                </div>
              );
            })()
          : null}
      </div>
    </div>
  );
};

/** A country's outline, filled in the scene's main colour, with its name inside. */
const CountryElement: React.FC<{ element: MotionElement; state: ElementState; palette: MotionPalette }> = ({ element, state, palette }) => {
  const shape = React.useMemo(() => {
    const country = countryById(element.countryId ?? '') ?? findCountry(element.countryId ?? '');
    if (!country) return null;
    const polygons = mainPolygonsLonLat(country.id);
    if (!polygons.length) return null;
    const feature = { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: polygons } } as const;
    const projection = geoMercator().fitExtent(
      [
        [element.width * 0.03, element.height * 0.03],
        [element.width * 0.97, element.height * 0.97],
      ],
      feature as never,
    );
    const path = geoPath(projection);
    // The name sits on the largest piece (mainland France, not Corsica).
    const largest = polygons.reduce((best, polygon) => (polygon[0].length > best[0].length ? polygon : best), polygons[0]);
    const centre = path.centroid({ type: 'Polygon', coordinates: largest } as never);
    return { d: path(feature as never) ?? '', centre, bounds: path.bounds(feature as never) };
  }, [element.countryId, element.width, element.height]);
  const t = sceneSecond(element, state);
  const dim = dimAmount(element, t);
  const level = levelNow(element, t);
  const waterline = shape && level !== null ? shape.bounds[1][1] - (shape.bounds[1][1] - shape.bounds[0][1]) * level : null;
  return (
    <WorldBox element={element} state={{ ...state, opacity: state.opacity }} dim={dim}>
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${state.scale})`, transformOrigin: '50% 50%' }}>
        {shape ? (
          <svg width={element.width} height={element.height} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', filter: refinedLook(palette) ? 'drop-shadow(0 10px 14px rgba(22,32,36,0.18))' : undefined }}>
            <defs>
              <linearGradient id={`country-${element.id}`} x1="0" y1="0" x2="0.3" y2="1">
                <stop offset="0" stopColor={element.fill ?? (refinedLook(palette) ? palette.tone ?? palette.accent : palette.accent)} />
                <stop offset="1" stopColor={element.fill ?? palette.accent} />
              </linearGradient>
            </defs>
            {waterline !== null ? (
              <>
                <clipPath id={`level-${element.id}`}>
                  <rect x={-10} y={waterline} width={element.width + 20} height={element.height + 20} />
                </clipPath>
                {/* The empty part of the country stays a pale ghost; the share fills from the south up. */}
                <path d={shape.d} fill={palette.pale ?? '#D8DEDE'} opacity={0.75} />
                <path d={shape.d} fill={`url(#country-${element.id})`} clipPath={`url(#level-${element.id})`} />
              </>
            ) : (
              <path d={shape.d} fill={`url(#country-${element.id})`} stroke={refinedLook(palette) ? '#FFFFFF' : 'none'} strokeOpacity={0.5} strokeWidth={1.2} strokeLinejoin="round" />
            )}
          </svg>
        ) : (
          <div style={{ position: 'absolute', inset: 0, border: `3px dashed ${palette.muted}`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: palette.muted, fontFamily: 'var(--font-body)', fontSize: 26 }}>
            no map shape for “{element.countryId}”
          </div>
        )}
        {shape && waterline !== null && level !== null && element.levelLabel ? <LevelLabel element={element} level={level} top={waterline} left={shape.bounds[1][0] + 16} palette={palette} /> : null}
        {shape && element.text ? (
          <div
            style={{
              position: 'absolute',
              left: shape.centre[0],
              top: shape.centre[1],
              transform: 'translate(-50%, -50%)',
              fontFamily: FONTS[element.font],
              fontSize: element.fontSize,
              fontWeight: element.fontWeight,
              letterSpacing: element.letterSpacing,
              textTransform: element.uppercase ? 'uppercase' : undefined,
              color: element.color ?? palette.pale ?? palette.card,
              opacity: 0.92 * clamp01(state.since / Math.max(0.2, element.enterDuration) - 0.3),
              whiteSpace: 'nowrap',
            }}
          >
            {element.text}
          </div>
        ) : null}
      </div>
    </WorldBox>
  );
};

/** Where a branch tree's trunk forks, its branches end and its words start, in its own box. */
export const BRANCH_FORK = 110;
export const BRANCH_ELBOW = 170;
export const BRANCH_TEXT = 300;

/**
 * A line from the side that splits into several branches, each with an entry: entries
 * can start as faded placeholders and be filled in later, ticked, or struck through.
 */
const BranchesElement: React.FC<{ element: MotionElement; state: ElementState; elements: MotionElement[]; palette: MotionPalette }> = ({ element, state, elements, palette }) => {
  const t = sceneSecond(element, state);
  const items = element.items ?? [];
  const n = Math.max(1, items.length);
  const h = element.height;
  const rowGap = h / n;
  const rowY = (index: number) => rowGap * (index + 0.5);
  const centreY = h / 2;
  const color = element.strokeColor ?? palette.accent;
  const sw = element.strokeWidth;
  const draw = clamp01(state.draw);
  const x0 = element.x - element.width / 2;
  const y0 = element.y - element.height / 2;
  // The trunk starts at whatever it grows from (the building's side), or at the box's left edge.
  let trunkStart = { x: 0, y: centreY };
  if (element.from.elementId) {
    const point = anchorPoint(element.from, elements, { x: x0 + BRANCH_FORK, y: element.y });
    trunkStart = { x: point.x - x0, y: centreY };
  }
  const trunkShare = 0.45;
  const trunk = clamp01(draw / trunkShare);
  const branch = clamp01((draw - trunkShare) / (1 - trunkShare));
  const anyFilledLater = items.some((item) => item.revealAt !== null);
  const textStart = element.enterAt + element.enterDuration * 0.75;
  return (
    <WorldBox element={element} state={state} dim={dimAmount(element, t)}>
      <svg width={element.width} height={h} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
        <path d={`M ${trunkStart.x} ${centreY} L ${BRANCH_FORK} ${centreY}`} fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - trunk} />
        {items.map((_, index) => (
          <path
            key={index}
            d={`M ${BRANCH_FORK} ${centreY} L ${BRANCH_ELBOW} ${rowY(index)} L ${BRANCH_TEXT - 22} ${rowY(index)}`}
            fill="none"
            stroke={color}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1 - branch}
          />
        ))}
      </svg>
      {items.map((item, index) => {
        const appear = smooth(progressFrom(textStart + index * 0.22, t, 0.45));
        const filled = item.revealAt === null ? 1 : smooth(progressFrom(item.revealAt, t, 0.5));
        const ghost = anyFilledLater && item.placeholder ? 1 - filled : 0;
        const strike = smooth(progressFrom(item.strikeAt, t, 0.5));
        const tick = progressFrom(item.checkAt, t, 0.35);
        const label: React.CSSProperties = {
          fontFamily: FONTS[element.font],
          fontSize: element.fontSize,
          fontWeight: element.fontWeight,
          letterSpacing: element.letterSpacing,
          textTransform: element.uppercase ? 'uppercase' : undefined,
          lineHeight: 1.02,
        };
        return (
          <div
            key={index}
            style={{
              position: 'absolute',
              left: BRANCH_TEXT,
              top: rowY(index),
              transform: `translate(${(1 - appear) * -18}px, -50%)`,
              opacity: appear,
              width: element.width - BRANCH_TEXT,
            }}
          >
            {ghost > 0.01 ? (
              <div style={{ ...label, position: 'absolute', left: 0, top: '50%', transform: 'translateY(-50%)', color: palette.muted, opacity: 0.28 * ghost, whiteSpace: 'nowrap' }}>{item.placeholder}</div>
            ) : null}
            <div style={{ display: 'flex', alignItems: 'center', opacity: filled }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                {item.text.split('\n').map((line, lineIndex, all) => {
                  // A red highlighter swipe through the words, one line after the other.
                  const own = clamp01(strike * all.length - lineIndex);
                  return (
                    <span key={lineIndex} style={{ ...label, position: 'relative', color: element.color ?? palette.accent, whiteSpace: 'nowrap' }}>
                      {line}
                      {own > 0 ? (
                        <span
                          style={{
                            position: 'absolute',
                            left: -element.fontSize * 0.08,
                            top: '46%',
                            height: element.fontSize * 0.26,
                            width: `calc(${(own * 100).toFixed(1)}% + ${(element.fontSize * 0.16 * own).toFixed(1)}px)`,
                            background: palette.pen,
                            opacity: 0.85,
                            transform: 'translateY(-50%) rotate(-0.6deg)',
                            borderRadius: element.fontSize * 0.04,
                          }}
                        />
                      ) : null}
                    </span>
                  );
                })}
              </div>
              {item.checkAt !== null && tick > 0 ? <Tick size={element.fontSize * 0.95} color={palette.good ?? '#4E8C5E'} progress={tick} /> : null}
            </div>
          </div>
        );
      })}
    </WorldBox>
  );
};

/** Splits "5 September 2024 – 13 December 2024" into its two dates. */
const dateLines = (text: string): [string, string] => {
  const parts = text.split(/\s*[–—-]\s*/);
  if (parts.length >= 2) return [`${parts[0]} –`, parts.slice(1).join(' – ')];
  return ['', text];
};

/** A portrait card: photo, name band (first names light, surname bold) and a date tab. */
/**
 * A photo card for a person or a subject: the photo at its own shape on a light card with a thin
 * border and a soft shadow, small and centred; under it the name in larger italics and, when given,
 * a description in smaller italics. A cross or dim still marks it out later in the story.
 */
const PersonElement: React.FC<{ element: MotionElement; state: ElementState; assets: AssetRef[]; palette: MotionPalette }> = ({ element, state, assets, palette }) => {
  const t = sceneSecond(element, state);
  const dim = dimAmount(element, t);
  const cross = progressFrom(element.crossAt, t, 0.55);
  const src = assetSource(assets, element.assetId, palette);
  const w = element.width;
  const aspect = element.photoAspect ?? 1.22;
  const border = Math.max(6, Math.round(w * 0.028));
  const photoW = w - border * 2;
  const photoH = Math.round(w * aspect) - border * 2;
  const nameSize = cardNameSize(w);
  const noteSize = cardNoteSize(w);
  const captionWidth = cardCaptionWidth(w);
  // The words follow the card in: name first, description a beat later.
  const nameIn = smooth(clamp01((state.since - element.enterDuration * 0.6) / 0.5));
  const noteIn = smooth(clamp01((state.since - element.enterDuration * 0.6 - 0.25) / 0.5));
  return (
    <WorldBox element={element} state={state} dim={dim}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: w, transform: `scale(${state.scale})`, transformOrigin: '50% 30%' }}>
        <div
          style={{
            position: 'relative',
            width: w,
            height: photoH + border * 2,
            padding: border,
            boxSizing: 'border-box',
            background: palette.card,
            borderRadius: Math.round(w * 0.025),
            boxShadow: softShadow(w * 1.2),
          }}
        >
          <div style={{ position: 'relative', width: photoW, height: photoH, background: '#C9CDD3', overflow: 'hidden', borderRadius: Math.round(w * 0.012) }}>
            {src ? (
              <Img src={src} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: aspect >= 1 ? '50% 22%' : '50% 50%' }} />
            ) : (
              <svg width={photoW} height={photoH} viewBox="0 0 100 125" preserveAspectRatio="xMidYMid slice">
                <rect width="100" height="125" fill="#C9CDD3" />
                <circle cx="50" cy="48" r="20" fill="#AEB4BD" />
                <path d="M10 125 C14 90 32 78 50 78 C68 78 86 90 90 125Z" fill="#AEB4BD" />
                <text x="50" y="118" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="6" fill="#6E747D">picture needed</text>
              </svg>
            )}
            <PenCross width={photoW} height={photoH} color={palette.pen} progress={cross} />
          </div>
        </div>
        {element.text ? (
          <div
            style={{
              position: 'absolute',
              left: (w - captionWidth) / 2,
              width: captionWidth,
              top: photoH + border * 2 + nameSize * 0.55,
              textAlign: 'center',
              fontFamily: 'var(--font-display)',
              fontStyle: 'italic',
              fontWeight: 600,
              fontSize: nameSize,
              lineHeight: 1.15,
              color: palette.ink,
              opacity: nameIn,
              transform: `translateY(${((1 - nameIn) * 8).toFixed(1)}px)`,
            }}
          >
            <RichText text={element.text} palette={palette} size={nameSize} seed={element.id} />
            {element.subtext ? (
              <div
                style={{
                  marginTop: noteSize * 0.35,
                  fontFamily: 'var(--font-body)',
                  fontStyle: 'italic',
                  fontWeight: 400,
                  fontSize: noteSize,
                  lineHeight: 1.3,
                  color: palette.muted,
                  opacity: noteIn / Math.max(0.001, nameIn),
                }}
              >
                <RichText text={element.subtext} palette={palette} size={noteSize} seed={`${element.id}-note`} />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </WorldBox>
  );
};

/** A two-pan balance scale: the beam tips and the pans hang level under its ends. */
const BalanceElement: React.FC<{ element: MotionElement; state: ElementState; assets: AssetRef[]; palette: MotionPalette }> = ({ element, state, assets, palette }) => {
  const t = sceneSecond(element, state);
  const w = element.width;
  const h = element.height;
  const clean = refinedLook(palette);
  const tipU = progressFrom(element.tipAt, t, element.tipSeconds ?? 1.4);
  // A real beam swings a little past its rest angle, then settles back.
  const settleEnd = 1 - Math.exp(-5.2) * Math.cos(6.2);
  const settle = tipU <= 0 ? 0 : tipU >= 1 ? 1 : (1 - Math.exp(-5.2 * tipU) * Math.cos(6.2 * tipU)) / settleEnd;
  const angle = (element.tip ?? 0) * settle;
  const rad = (angle * Math.PI) / 180;
  const load = element.pansLoadAt === null || element.pansLoadAt === undefined ? 1 : smooth(progressFrom(element.pansLoadAt, t, 0.5));
  const swapU = element.panSwapAt === null || element.panSwapAt === undefined ? 0 : smooth(progressFrom(element.panSwapAt, t, element.panSwapSeconds ?? 0.6));
  const cx = w / 2;
  const pivotY = h * 0.13;
  const baseY = h * 0.92;
  const beamHalf = w * 0.36;
  const hang = h * 0.36;
  const panRx = w * 0.135;
  const panRy = Math.max(10, h * 0.045);
  const iconSize = Math.min(w * 0.25, h * 0.38);
  const beamWidth = Math.max(7, w * 0.014);
  const postWidth = Math.max(10, w * 0.022);
  const wire = Math.max(2, w * 0.004);
  const beam = element.strokeColor ?? (clean ? palette.deep ?? palette.ink : palette.ink);
  const metal = clean ? palette.tone ?? palette.muted : palette.muted;
  const pivot = clean ? palette.highlight : palette.accent;
  const pans = [
    { key: 'left', assetId: element.panLeft ?? null, end: { x: cx - beamHalf * Math.cos(rad), y: pivotY - beamHalf * Math.sin(rad) } },
    { key: 'right', assetId: element.panRight ?? null, end: { x: cx + beamHalf * Math.cos(rad), y: pivotY + beamHalf * Math.sin(rad) } },
  ].map((pan) => ({ ...pan, centre: { x: pan.end.x, y: pan.end.y + hang } }));

  const glyph = (assetId: string | null, x: number, y: number, key: string, alpha: number, zoom: number) => {
    if (!assetId) return null;
    const builtIn = isBuiltInIcon(assetId);
    const markup = builtIn ? iconMarkup(assetId, iconColors(palette)) : null;
    const src = builtIn ? null : assetSource(assets, assetId, palette);
    if (!markup && !src) return null;
    const centreY = y - iconSize * 0.46;
    const scale = (0.55 + 0.45 * load) * zoom;
    return (
      <g key={key} opacity={alpha} transform={`translate(${x} ${centreY}) scale(${scale.toFixed(3)}) translate(${-x} ${-centreY})`}>
        {markup ? (
          <svg x={x - iconSize / 2} y={y - iconSize * 0.92} width={iconSize} height={iconSize} viewBox="-16 -10 232 232" dangerouslySetInnerHTML={{ __html: markup }} />
        ) : (
          <>
            <defs>
              <clipPath id={`${element.id}-${key}`}>
                <circle cx={x} cy={centreY} r={iconSize / 2} />
              </clipPath>
            </defs>
            <image href={src!} x={x - iconSize / 2} y={y - iconSize} width={iconSize} height={iconSize} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${element.id}-${key})`} />
            <circle cx={x} cy={centreY} r={iconSize / 2} fill="none" stroke={palette.card} strokeWidth={Math.max(4, iconSize * 0.05)} />
          </>
        )}
      </g>
    );
  };

  const panGlyphs = (pan: (typeof pans)[number]) => {
    if (element.panSwapSide === pan.key && element.panSwapAt !== null && element.panSwapAt !== undefined) {
      // The old drawing drops away first; the new one pops in just after, so the two never muddy each other.
      const stage = (value: number) => Math.min(1, Math.max(0, value));
      const away = stage(swapU / 0.45);
      const arrive = stage((swapU - 0.35) / 0.65);
      return (
        <g key={pan.key}>
          {glyph(element.panSwapFrom ?? null, pan.centre.x, pan.centre.y, `${pan.key}-before`, load * (1 - away), 1 - 0.22 * away)}
          {glyph(pan.assetId, pan.centre.x, pan.centre.y, pan.key, load * arrive, 0.65 + 0.35 * arrive)}
        </g>
      );
    }
    return <g key={pan.key}>{glyph(pan.assetId, pan.centre.x, pan.centre.y, pan.key, load, 1)}</g>;
  };

  return (
    <WorldBox element={element} state={state} dim={dimAmount(element, t)}>
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${state.scale})`, transformOrigin: '50% 50%' }}>
        <svg
          width={w}
          height={h}
          style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', filter: clean ? 'drop-shadow(0 12px 16px rgba(22,32,36,0.16))' : undefined }}
        >
          <rect x={cx - w * 0.21} y={baseY} width={w * 0.42} height={h * 0.03} rx={h * 0.015} fill={beam} />
          <rect x={cx - postWidth / 2} y={pivotY} width={postWidth} height={baseY - pivotY + h * 0.01} rx={postWidth / 2} fill={beam} />
          {pans.map((pan) => (
            <g key={pan.key}>
              <line x1={pan.end.x} y1={pan.end.y} x2={pan.centre.x - panRx * 0.68} y2={pan.centre.y} stroke={metal} strokeWidth={wire} />
              <line x1={pan.end.x} y1={pan.end.y} x2={pan.centre.x + panRx * 0.68} y2={pan.centre.y} stroke={metal} strokeWidth={wire} />
              <path
                d={`M ${pan.centre.x - panRx} ${pan.centre.y} Q ${pan.centre.x} ${pan.centre.y + panRy * 2.2} ${pan.centre.x + panRx} ${pan.centre.y} Z`}
                fill={palette.card}
                stroke={metal}
                strokeWidth={wire}
                strokeLinejoin="round"
              />
            </g>
          ))}
          {pans.map((pan) => panGlyphs(pan))}
          <line x1={pans[0].end.x} y1={pans[0].end.y} x2={pans[1].end.x} y2={pans[1].end.y} stroke={beam} strokeWidth={beamWidth} strokeLinecap="round" />
          <circle cx={cx} cy={pivotY} r={Math.max(10, w * 0.024)} fill={beam} />
          <circle cx={cx} cy={pivotY} r={Math.max(5, w * 0.011)} fill={pivot} />
        </svg>
      </div>
    </WorldBox>
  );
};

/**
 * Statements stacked down the middle and joined by thin red lines, each typed out in turn:
 * "A country which cannot form a majority" | "Cannot pass a budget" | …
 */
const ChainElement: React.FC<{ element: MotionElement; state: ElementState; palette: MotionPalette }> = ({ element, state, palette }) => {
  const t = sceneSecond(element, state);
  const items = element.items ?? [];
  const n = Math.max(1, items.length);
  const gap = element.fontSize * 1.9;
  const lineHeight = element.fontSize * 1.18;
  const heights = items.map((item) => item.text.split('\n').length * lineHeight);
  const total = heights.reduce((sum, value) => sum + value, 0) + gap * (n - 1);
  let y = (element.height - total) / 2;
  const blocks = items.map((item, index) => {
    const top = y;
    y += heights[index] + gap;
    return { item, top, height: heights[index], index };
  });
  const typeSeconds = (text: string) => Math.max(0.5, Math.min(1.8, text.length * 0.035));
  return (
    <WorldBox element={element} state={state} dim={dimAmount(element, t)}>
      {blocks.map(({ item, top, height, index }) => {
        const at = item.revealAt ?? element.enterAt + index * 1.2;
        const typed = clamp01((t - at) / typeSeconds(item.text));
        const chars = Array.from(plainText(item.text));
        const shown = Math.floor(chars.length * typed);
        const joiner = index > 0 ? smooth(progressFrom(at - 0.35, t, 0.35)) : 0;
        const previous = blocks[index - 1];
        return (
          <React.Fragment key={index}>
            {index > 0 && previous && refinedLook(palette) ? (
              // The clean look: three muted dots step down from one statement to the next.
              <svg width={20} height={gap} style={{ position: 'absolute', left: element.width / 2 - 10, top: previous.top + previous.height, overflow: 'visible' }}>
                {[0.28, 0.5, 0.72].map((f, dot) => (
                  <circle key={dot} cx={10} cy={gap * f} r={Math.max(3.5, element.fontSize * 0.085)} fill={palette.muted} opacity={clamp01(joiner * 3 - dot)} />
                ))}
              </svg>
            ) : index > 0 && previous ? (
              <div
                style={{
                  position: 'absolute',
                  left: element.width / 2 - element.strokeWidth / 2,
                  top: previous.top + previous.height + gap * 0.12,
                  width: element.strokeWidth,
                  height: gap * 0.76 * joiner,
                  background: element.strokeColor ?? palette.pen,
                }}
              />
            ) : null}
            <div
              style={{
                position: 'absolute',
                left: 0,
                top,
                width: element.width,
                height,
                textAlign: element.align,
                fontFamily: FONTS[element.font],
                fontSize: element.fontSize,
                fontWeight: element.fontWeight,
                lineHeight: `${lineHeight}px`,
                color: element.color ?? (refinedLook(palette) && element.font !== 'mono' ? palette.accent : palette.ink),
                whiteSpace: 'pre',
                opacity: typed > 0 ? 1 : 0,
              }}
            >
              {/* The full text, invisible, keeps every line where it will end up while typing. */}
              <span style={{ position: 'absolute', left: 0, right: 0, top: 0, opacity: 0 }}>{plainText(item.text)}</span>
              <span>
                <RichText text={item.text} palette={palette} limit={shown} size={element.fontSize} seed={`${element.id}-${index}`} />
              </span>
            </div>
          </React.Fragment>
        );
      })}
    </WorldBox>
  );
};

/* ------------------------------------------------------------------ */
/* Networks and money: round badges, dashed links with coins, trays,   */
/* icon grids with badges, and stacks of notes                         */
/* ------------------------------------------------------------------ */

/** A small badge stuck on a corner: a red document unless another drawing is named. */
const StampBadge: React.FC<{ size: number; icon: string; palette: MotionPalette; progress: number }> = ({ size, icon, palette, progress }) => {
  if (progress <= 0) return null;
  const pop = progress >= 1 ? 1 : 0.4 + 0.6 * smooth(progress);
  const isDocument = /^(document|doc|paper|report|bond|contract|file)s?$/i.test(icon.trim());
  const builtIn = isDocument ? null : findBuiltInIcon(icon);
  const markup = builtIn ? iconMarkup(builtIn.id, iconColors(palette)) : null;
  return (
    <div style={{ width: size, height: size, transform: `scale(${pop})`, opacity: clamp01(progress * 2), transformOrigin: '50% 50%', borderRadius: size * 0.2, boxShadow: softShadow(size * 2) }}>
      {markup ? (
        <svg width={size} height={size} viewBox="-14 -14 228 228" style={{ background: '#FFFFFF', borderRadius: size * 0.2, border: `2px solid ${palette.pen}` }} dangerouslySetInnerHTML={{ __html: markup }} />
      ) : (
        <svg width={size} height={size} viewBox="0 0 40 40">
          <rect x="0" y="0" width="40" height="40" rx="7" fill={palette.pen} />
          <path d="M12 8 H24 L30 14 V32 H12 Z" fill="#FFFFFF" opacity="0.95" />
          <path d="M24 8 V14 H30" fill="none" stroke={palette.pen} strokeWidth="1.6" />
          <path d="M15.5 21 H26.5 M15.5 25.5 H26.5" stroke={palette.pen} strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      )}
    </div>
  );
};

/** 0 → 1 as a badge goes on at `at`, back to 0 as it comes off at `until`. */
const stampProgress = (at: number | null | undefined, until: number | null | undefined, t: number) =>
  Math.min(progressFrom(at, t, 0.3), until === null || until === undefined ? 1 : 1 - progressFrom(until, t, 0.25));

/**
 * A badge: a drawing or a black-and-white photo on a light tile that sits on the page with a
 * soft shadow (rounded square, or a circle with "| round"), its name on a light pill below.
 */
const NodeElement: React.FC<{ element: MotionElement; state: ElementState; assets: AssetRef[]; palette: MotionPalette }> = ({ element, state, assets, palette }) => {
  const t = sceneSecond(element, state);
  const d = element.width;
  const round = element.shape === 'disc';
  const radius = round ? d / 2 : d * 0.22;
  const builtIn = isBuiltInIcon(element.assetId ?? '');
  const markup = builtIn ? iconMarkup(element.assetId!, iconColors(palette)) : null;
  const src = builtIn ? null : assetSource(assets, element.assetId, palette);
  const clean = refinedLook(palette);
  const chip = clamp01((state.since - element.enterDuration * 0.6) / 0.35);
  const spot = smooth(progressFrom(element.spotAt, t, 0.8));
  const ring = Math.max(8, d * 0.06);
  const inset = d * 0.08;
  const inner = d - inset * 2;
  const innerRadius = round ? inner / 2 : radius * 0.72;
  return (
    <WorldBox element={element} state={state} dim={dimAmount(element, t)}>
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${state.scale})`, transformOrigin: '50% 50%' }}>
        <div style={{ position: 'absolute', inset: 0, borderRadius: radius, background: clean ? palette.card : palette.tone ?? palette.accent, boxShadow: softShadow(d) }} />
        <div
          style={{
            position: 'absolute',
            left: inset,
            top: inset,
            width: inner,
            height: inner,
            borderRadius: innerRadius,
            overflow: 'hidden',
            background: src ? '#C9CDD3' : clean ? `linear-gradient(160deg, ${palette.pale ?? palette.card} 0%, ${palette.tone ?? palette.accent}33 100%)` : palette.tone ?? palette.accent,
          }}
        >
          {markup ? (
            <svg width={inner} height={inner} viewBox="-16 -10 232 232" dangerouslySetInnerHTML={{ __html: markup }} />
          ) : src ? (
            <Img src={src} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 25%', filter: element.grayscale > 0 ? `grayscale(${element.grayscale}) contrast(1.05)` : undefined }} />
          ) : (
            <svg width={inner} height={inner} viewBox="0 0 100 100">
              <rect width="100" height="100" fill="#C9CDD3" />
              <circle cx="50" cy="42" r="17" fill="#AEB4BD" />
              <path d="M16 100 C20 72 34 64 50 64 C66 64 80 72 84 100Z" fill="#AEB4BD" />
              <text x="50" y="90" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="7" fill="#6E747D">picture needed</text>
            </svg>
          )}
        </div>
        {spot > 0 ? (
          <svg width={d} height={d} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
            <rect
              x={-ring}
              y={-ring}
              width={d + ring * 2}
              height={d + ring * 2}
              rx={radius + ring}
              fill="none"
              stroke={palette.highlight}
              strokeWidth={Math.max(5, d * 0.035)}
              strokeLinecap="round"
              pathLength={1}
              strokeDasharray={`${(0.62 * spot).toFixed(4)} 1`}
              strokeDashoffset={0.1}
            />
          </svg>
        ) : null}
      </div>
      {element.text ? (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: d + 14,
            transform: `translateX(-50%) translateY(${((1 - smooth(chip)) * 8).toFixed(1)}px)`,
            opacity: smooth(chip),
            color: palette.ink,
            fontFamily: FONTS[element.font],
            fontSize: element.fontSize,
            fontWeight: Math.max(600, element.fontWeight),
            lineHeight: 1.2,
            whiteSpace: 'nowrap',
          }}
        >
          {/* The name as plain words under the badge: no pill behind it. */}
          <RichText text={element.text} palette={palette} size={element.fontSize} seed={element.id} />
        </div>
      ) : null}
    </WorldBox>
  );
};

/** Where a dashed link starts and ends: centre to centre, beside the line when it runs in a lane, and stopping short of each end. */
const wireGeometry = (element: MotionElement, elements: MotionElement[]) => {
  const a = elements.find((entry) => entry.id === element.from.elementId);
  const b = elements.find((entry) => entry.id === element.to.elementId);
  const centre = (entry: MotionElement | undefined, anchor: MotionElement['from']) => {
    if (!entry) return { x: anchor.x, y: anchor.y };
    const box = elementBox(entry);
    return { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
  };
  const p = centre(a, element.from);
  const q = centre(b, element.to);
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const length = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / length;
  const uy = dy / length;
  // Left of the direction of travel: "up" for a line running left to right.
  const nx = uy;
  const ny = -ux;
  const lane = element.lane ?? 0;
  const reach = (entry: MotionElement | undefined) => {
    if (!entry) return 0;
    if (entry.kind === 'node' && entry.shape === 'disc') return Math.sqrt(Math.max(0, (entry.width / 2 + 10) ** 2 - lane * lane));
    const box = elementBox(entry);
    const halfW = (box.x1 - box.x0) / 2;
    const halfH = (box.y1 - box.y0) / 2;
    const inset = entry.kind === 'image' && isBuiltInIcon(entry.assetId ?? '') ? 0.8 : 1;
    return Math.min(Math.abs(ux) > 1e-3 ? (halfW * inset) / Math.abs(ux) : Infinity, Math.abs(uy) > 1e-3 ? (halfH * inset) / Math.abs(uy) : Infinity) + 12;
  };
  const ra = reach(a);
  const rb = reach(b);
  const start = { x: p.x + ux * ra + nx * lane, y: p.y + uy * ra + ny * lane };
  const end = { x: q.x - ux * rb + nx * lane, y: q.y - uy * rb + ny * lane };
  const span = Math.hypot(end.x - start.x, end.y - start.y);
  const control = { x: (start.x + end.x) / 2 + nx * element.curve * span, y: (start.y + end.y) / 2 + ny * element.curve * span };
  const at = (u: number) => ({
    x: (1 - u) * (1 - u) * start.x + 2 * (1 - u) * u * control.x + u * u * end.x,
    y: (1 - u) * (1 - u) * start.y + 2 * (1 - u) * u * control.y + u * u * end.y,
  });
  return { d: `M ${start.x} ${start.y} Q ${control.x} ${control.y} ${end.x} ${end.y}`, at, nx, ny, lane };
};

/** A coin carrying its currency sign: amber, lit from the top left, with a rim and a small shadow. */
const Coin: React.FC<{ x: number; y: number; r: number; sign: string; palette: MotionPalette; opacity?: number; scale?: number }> = ({ x, y, r, sign, palette, opacity = 1, scale = 1 }) => {
  const clean = refinedLook(palette);
  const face = clean ? palette.highlight : palette.tone ?? palette.accent;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} opacity={opacity}>
      {clean ? <ellipse cx={r * 0.12} cy={r * 0.95} rx={r * 0.9} ry={r * 0.22} fill="rgba(22,32,36,0.18)" /> : null}
      <circle r={r} fill={clean ? 'url(#coin-face)' : face} stroke={clean ? '#B57A1E' : '#FFFFFF'} strokeWidth={Math.max(1.5, r * (clean ? 0.08 : 0.16))} />
      {clean ? <circle r={r * 0.76} fill="none" stroke="#FFFFFF" strokeOpacity={0.45} strokeWidth={Math.max(1, r * 0.06)} /> : null}
      {sign ? (
        <text y={r * 0.36} textAnchor="middle" style={{ fontFamily: 'var(--font-body)' }} fontWeight={800} fontSize={r * 1.0} fill={clean ? '#7A4E12' : palette.deep ?? palette.ink}>
          {sign}
        </text>
      ) : null}
    </g>
  );
};

/** The gradient every amber coin is painted with (defined once per drawing that holds coins). */
const CoinFace: React.FC<{ palette: MotionPalette }> = ({ palette }) => (
  <radialGradient id="coin-face" cx="0.35" cy="0.3" r="0.8">
    <stop offset="0" stopColor="#F8D37A" />
    <stop offset="0.55" stopColor={palette.highlight} />
    <stop offset="1" stopColor="#C4842A" />
  </radialGradient>
);

/** A dashed link that runs out from one thing to another; coins travel along it and a chip names what moves. */
const WireElement: React.FC<{ element: MotionElement; state: ElementState; elements: MotionElement[]; palette: MotionPalette; width: number; height: number }> = ({
  element,
  state,
  elements,
  palette,
  width,
  height,
}) => {
  const { view, fade } = React.useContext(CameraContext);
  const t = sceneSecond(element, state);
  const geometry = wireGeometry(element, elements);
  const draw = clamp01(state.draw);
  const sw = element.strokeWidth;
  const color = element.strokeColor ?? palette.ink;
  const maskId = `wire-mask-${element.id}`;
  const transform = `translate(${width / 2} ${height / 2}) scale(${view.zoom}) translate(${-view.x} ${-view.y})`;
  const coinR = Math.max(16, sw * 4.8);
  const travel = 1.3;
  const coins: React.ReactNode[] = [];
  (element.sends ?? []).forEach((send, sendIndex) => {
    const gap = send.steady ? 0.8 : 0.34;
    const total = send.steady ? Math.max(0, Math.ceil(((element.exitAt ?? t + travel) - send.at) / gap)) : send.count;
    const first = Math.max(0, Math.floor((t - send.at - travel) / gap));
    for (let index = first; index < total; index += 1) {
      const u = (t - send.at - index * gap) / travel;
      if (u < 0) break;
      if (u > 1) continue;
      const along = smooth(u) * 0.92 + u * 0.08;
      const point = geometry.at(send.back ? 1 - along : along);
      const edge = Math.min(1, u / 0.12, (1 - u) / 0.12);
      coins.push(<Coin key={`${sendIndex}-${index}`} x={point.x} y={point.y} r={coinR} sign={element.token ?? ''} palette={palette} opacity={edge} scale={0.6 + 0.4 * edge} />);
    }
  });
  // The newest name for what moves, on a chip beside the middle of the line.
  const labels = (element.items ?? []).filter((item) => item.revealAt === null || item.revealAt <= t);
  const label = labels[labels.length - 1];
  const chipIn = label ? smooth(progressFrom(label.revealAt ?? element.enterAt, t, 0.35)) : 0;
  const middle = geometry.at(0.5);
  const side = geometry.lane < 0 ? -1 : 1;
  const chipOffset = element.fontSize * 0.95 + 8;
  const chipX = middle.x + geometry.nx * chipOffset * side;
  const chipY = middle.y + geometry.ny * chipOffset * side;
  return (
    <svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', opacity: state.opacity * fade }}>
      <defs>
        <CoinFace palette={palette} />
        <mask id={maskId} maskUnits="userSpaceOnUse" x={-10000} y={-10000} width={30000} height={30000}>
          <path d={geometry.d} fill="none" stroke="#FFFFFF" strokeWidth={sw + 6} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} />
        </mask>
      </defs>
      <g transform={transform}>
        {/* Clean look: a fine dotted line; other looks keep their dashes. */}
        <path
          d={geometry.d}
          fill="none"
          stroke={color}
          strokeWidth={refinedLook(palette) ? sw * 1.25 : sw}
          strokeLinecap={refinedLook(palette) ? 'round' : 'butt'}
          strokeDasharray={refinedLook(palette) ? `0.01 ${sw * 3.1}` : `${sw * 2.4} ${sw * 2.2}`}
          opacity={refinedLook(palette) ? 0.75 : 1}
          mask={`url(#${maskId})`}
        />
        {coins}
        {label && chipIn > 0 ? (
          <foreignObject x={chipX - 400} y={chipY - element.fontSize} width={800} height={element.fontSize * 2} style={{ overflow: 'visible' }}>
            <div style={{ width: 800, height: element.fontSize * 2, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div
                style={{
                  color: palette.ink,
                  fontFamily: FONTS[element.font],
                  fontSize: element.fontSize,
                  fontWeight: element.fontWeight,
                  lineHeight: 1.2,
                  whiteSpace: 'nowrap',
                  // Plain words beside the line; a soft halo of paper keeps them clear of the dots.
                  textShadow: '0 0 6px #F3EFE6, 0 0 10px #F3EFE6, 0 0 14px #F3EFE6',
                  opacity: chipIn,
                  transform: `translateY(${((1 - chipIn) * 6).toFixed(1)}px)`,
                }}
              >
                <RichText text={label.text} palette={palette} size={element.fontSize} seed={element.id} />
              </div>
            </div>
          </foreignObject>
        ) : null}
      </g>
    </svg>
  );
};

/** A tray that coins drop into; it widens, then grows a row at a time, as they arrive. */
const TrayElement: React.FC<{ element: MotionElement; state: ElementState; palette: MotionPalette }> = ({ element, state, palette }) => {
  const t = sceneSecond(element, state);
  const coin = element.fontSize;
  const { gap, pad } = trayGeometry(coin);
  const items = element.items ?? [];
  const arrived = items.map((item) => smooth(progressFrom(item.revealAt, t, 0.3)));
  const shown = arrived.reduce((sum, value) => sum + value, 0);
  const columns = Math.max(3, Math.min(TRAY_COLUMNS, shown));
  const rows = Math.max(1, Math.ceil(Math.max(0, shown - 0.0001) / TRAY_COLUMNS - 0.0001) || 1);
  const rowGrow = Math.max(1, Math.min(rows, 1 + Math.max(0, shown - TRAY_COLUMNS) / 1.2));
  const trayW = pad * 2 + columns * coin + (columns - 1) * gap;
  const trayH = pad * 2 + rowGrow * coin + (rowGrow - 1) * gap;
  const left = (element.width - trayW) / 2;
  return (
    <WorldBox element={element} state={state} dim={dimAmount(element, t)}>
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${state.scale})`, transformOrigin: '50% 0%' }}>
        <div
          style={{
            position: 'absolute',
            left,
            top: 0,
            width: trayW,
            height: trayH,
            background: refinedLook(palette) ? `linear-gradient(180deg, ${palette.pale ?? palette.card} 0%, ${palette.card} 100%)` : palette.pale ?? palette.card,
            border: refinedLook(palette) ? `2px solid ${palette.tone ?? palette.accent}55` : `3px solid ${palette.tone ?? palette.accent}`,
            borderRadius: refinedLook(palette) ? coin * 0.32 : 6,
            boxSizing: 'border-box',
            boxShadow: refinedLook(palette) ? `inset 0 ${coin * 0.08}px ${coin * 0.22}px rgba(22,32,36,0.14), ${softShadow(trayW * 0.6)}` : undefined,
          }}
        />
        <svg width={element.width} height={element.height + coin} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
          <defs>
            <CoinFace palette={palette} />
          </defs>
          {items.map((_, index) => {
            const p = arrived[index];
            if (p <= 0) return null;
            const column = index % TRAY_COLUMNS;
            const row = Math.floor(index / TRAY_COLUMNS);
            const x = left + pad + column * (coin + gap) + coin / 2;
            const y = pad + row * (coin + gap) + coin / 2 - (1 - p) * coin * 1.4;
            return <Coin key={index} x={x} y={y} r={coin / 2} sign={element.token ?? ''} palette={palette} opacity={clamp01(p * 2)} />;
          })}
        </svg>
        {element.text ? (
          <div style={{ position: 'absolute', left: 0, right: 0, top: trayH + 12, textAlign: 'center', fontFamily: 'var(--font-body)', fontSize: Math.max(22, coin * 0.55), fontWeight: 600, color: palette.ink }}>{element.text}</div>
        ) : null}
      </div>
    </WorldBox>
  );
};

/** The same drawing many times over, popping in row by row; each tile can take a badge. */
const GridElement: React.FC<{ element: MotionElement; state: ElementState; assets: AssetRef[]; palette: MotionPalette }> = ({ element, state, assets, palette }) => {
  const t = sceneSecond(element, state);
  const count = Math.max(1, element.count ?? 1);
  // Columns follow the grid's shape (a row for a crowd, a block for a city of banks).
  const columns = Math.max(1, Math.min(count, Math.round(Math.sqrt((count * element.width * 0.92) / Math.max(1, element.height))) || gridColumns(count)));
  const tileW = element.width / columns;
  const tileH = tileW * 0.92;
  const src = assetSource(assets, element.assetId, palette);
  const step = (element.enterDuration * 0.75) / count;
  const badge = Math.round(tileW * 0.3);
  return (
    <WorldBox element={element} state={{ ...state, scale: 1 }} dim={dimAmount(element, t)}>
      {Array.from({ length: count }, (_, index) => {
        const column = index % columns;
        const row = Math.floor(index / columns);
        const p = progressFrom(element.enterAt + index * step, t, 0.35);
        if (p <= 0) return null;
        const pop = p >= 1 ? 1 : 0.5 + 0.5 * smooth(p);
        const level = levelNow(element, t);
        // Counting: tiles light up one by one up to the share; the rest stay a pale grey.
        const lit = level === null || index < Math.round(level * count + 1e-6);
        const stamp = stampProgress(element.stampAt === null || element.stampAt === undefined ? null : element.stampAt + index * 0.05, element.stampUntil === null || element.stampUntil === undefined ? null : element.stampUntil + (count - 1 - index) * 0.04, t);
        return (
          <div key={index} style={{ position: 'absolute', left: column * tileW, top: row * tileH, width: tileW, height: tileH, transform: `scale(${pop})`, opacity: clamp01(p * 2) }}>
            {src ? (
              <Img
                src={src}
                style={{
                  position: 'absolute',
                  left: '4%',
                  top: '2%',
                  width: '92%',
                  height: '96%',
                  objectFit: 'contain',
                  filter: lit ? undefined : 'grayscale(1) brightness(1.2) contrast(0.7)',
                  opacity: lit ? 1 : 0.42,
                  transition: 'none',
                }}
              />
            ) : (
              <div style={{ position: 'absolute', inset: '8%', border: `2px dashed ${palette.muted}` }} />
            )}
            {element.stampAt !== null && element.stampAt !== undefined ? (
              <div style={{ position: 'absolute', left: tileW * 0.04, top: tileH * 0.06 }}>
                <StampBadge size={badge} icon={element.stampIcon ?? 'document'} palette={palette} progress={stamp} />
              </div>
            ) : null}
          </div>
        );
      })}
      {(() => {
        // Counting: the figure sits beside the crowd once the lit ones start to come on.
        const level = levelNow(element, t);
        if (level === null || !element.levelLabel || level <= 0) return null;
        const full = element.level ?? 0;
        const done = full > 0 ? clamp01(level / full) : 1;
        // Under the crowd, centred, small: the figures themselves carry the share.
        return (
          <div style={{ position: 'absolute', left: 0, right: 0, top: element.height + 14, textAlign: 'center', fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 40, color: palette.ink, opacity: clamp01(done * 3), whiteSpace: 'nowrap' }}>
            {element.levelLabel}
          </div>
        );
      })()}
    </WorldBox>
  );
};

/** Bundles of notes stacked layer by layer, with lifted layers left as pale ghosts. */
const StackElement: React.FC<{ element: MotionElement; state: ElementState; elements: MotionElement[]; palette: MotionPalette }> = ({ element, state, elements, palette }) => {
  const t = sceneSecond(element, state);
  const count = Math.max(1, element.count ?? 1);
  const layer = element.height / (count + 0.4);
  const perRow = Math.max(2, Math.round(element.width / 150));
  const bundleW = element.width / perRow;
  const source = element.fromId ? elements.find((entry) => entry.id === element.fromId) : null;
  const slide = source ? 1 - smooth(clamp01(state.since / Math.max(0.2, element.enterDuration))) : 0;
  const offsetX = source ? (source.x - element.x) * slide : 0;
  const offsetY = source ? (source.y - element.y) * slide : 0;
  const taken = element.taken ?? 0;
  const ghost = smooth(progressFrom(element.takenAt, t, 0.45));
  const deep = palette.deep ?? palette.ink;
  const tone = palette.tone ?? palette.accent;
  const pale = palette.pale ?? palette.card;
  return (
    <WorldBox element={element} state={{ ...state, scale: 1, dy: 0 }} dim={dimAmount(element, t)}>
      <svg width={element.width} height={element.height} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', transform: `translate(${offsetX}px, ${offsetY}px)` }}>
        {refinedLook(palette) ? <ellipse cx={element.width / 2} cy={element.height + layer * 0.15} rx={element.width * 0.52} ry={layer * 0.45} fill="rgba(22,32,36,0.14)" /> : null}
        {Array.from({ length: count }, (_, row) => {
          // Built from the bottom up, unless it slid over whole from another stack.
          const p = source ? 1 : progressFrom(element.enterAt + (row / count) * element.enterDuration * 0.85, t, 0.28);
          if (p <= 0) return null;
          const lifted = row >= count - taken ? ghost : 0;
          const y = element.height - (row + 1) * layer - (1 - smooth(p)) * layer * 1.6;
          const shift = (((row * 37) % 7) - 3) * (layer * 0.08);
          return (
            <g key={row} opacity={clamp01(p * 2) * (1 - lifted * 0.72)}>
              {Array.from({ length: perRow }, (_, column) => {
                const x = column * bundleW + shift + 2;
                const w = bundleW - 6;
                const h = layer - 3;
                return (
                  <g key={column} transform={`translate(${x} ${y})`}>
                    <rect width={w} height={h} rx={2} fill={lifted > 0.5 ? palette.card : pale} stroke={lifted > 0.5 ? palette.muted : deep} strokeWidth={1.4} strokeDasharray={lifted > 0.5 ? '4 3' : undefined} />
                    <rect x={w - Math.max(4, w * 0.04)} width={Math.max(4, w * 0.04)} height={h} fill={lifted > 0.5 ? 'none' : tone} />
                    <line x1={w * 0.06} y1={h * 0.34} x2={w * 0.9} y2={h * 0.34} stroke={tone} strokeWidth={1} opacity={lifted > 0.5 ? 0.3 : 0.8} />
                    <line x1={w * 0.06} y1={h * 0.66} x2={w * 0.9} y2={h * 0.66} stroke={tone} strokeWidth={1} opacity={lifted > 0.5 ? 0.3 : 0.8} />
                    <rect x={w * 0.44} width={w * 0.1} height={h} fill={lifted > 0.5 ? 'none' : refinedLook(palette) ? palette.highlight : tone} opacity={0.9} />
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
    </WorldBox>
  );
};

/** A badge stuck on the corner of a single thing (grids put their own on every tile). */
const StampOverlay: React.FC<{ element: MotionElement; t: number; palette: MotionPalette }> = ({ element, t, palette }) => {
  const progress = stampProgress(element.stampAt, element.stampUntil, t);
  const { view, width: frameWidth, height: frameHeight, fade } = React.useContext(CameraContext);
  if (progress <= 0 || element.kind === 'grid') return null;
  const box = elementBox(element);
  const builtIn = element.kind === 'image' && isBuiltInIcon(element.assetId ?? '');
  const x0 = box.x0 + (builtIn ? (box.x1 - box.x0) * 0.06 : 0);
  const y0 = box.y0 + (builtIn ? (box.y1 - box.y0) * 0.09 : 0);
  const size = Math.round(Math.max(48, Math.min(110, (box.x1 - box.x0) * 0.3)));
  return (
    <div
      style={{
        position: 'absolute',
        left: frameWidth / 2 + (x0 - size * 0.45 - view.x) * view.zoom,
        top: frameHeight / 2 + (y0 - size * 0.3 - view.y) * view.zoom,
        transformOrigin: '0 0',
        transform: `scale(${view.zoom})`,
        opacity: fade,
      }}
    >
      <StampBadge size={size} icon={element.stampIcon ?? 'document'} palette={palette} progress={progress} />
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Parallax shots: photos split into layers, a slow camera move        */
/* through them, words floating between, and a film finish on top      */
/* ------------------------------------------------------------------ */

/**
 * The global texture layer of the edit look, identical in every segment so they cut together in
 * Resolve: fine grain that changes every frame, the odd speck of film dust, a faint exposure flicker
 * and a vignette, laid over everything (photos included).
 */
const FilmTexture: React.FC<{ t: number; width: number; height: number }> = ({ t, width, height }) => {
  const frame = Math.round(t * 30);
  // A speck or two of dust, never the same place twice running; dark and light like real film.
  const specks = Array.from({ length: 3 }, (_, index) => {
    const seed = frame * 3.17 + index * 11.3;
    if (seeded(seed) > 0.42) return null;
    const x = seeded(seed + 1) * width;
    const y = seeded(seed + 2) * height;
    const size = 1.5 + seeded(seed + 3) * 3.5;
    const light = seeded(seed + 4) > 0.5;
    return <div key={index} style={{ position: 'absolute', left: x, top: y, width: size, height: size * (0.6 + seeded(seed + 5)), borderRadius: '45%', background: light ? 'rgba(255,252,240,0.55)' : 'rgba(0,0,0,0.6)' }} />;
  });
  // Now and then a thin hair crosses the frame for a few frames.
  const hairSeed = Math.floor(frame / 9) * 7.7;
  const hair = seeded(hairSeed) < 0.08 ? (
    <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
      <path
        d={`M ${seeded(hairSeed + 1) * width} ${seeded(hairSeed + 2) * height} q ${40 + seeded(hairSeed + 3) * 60} ${-20 + seeded(hairSeed + 4) * 40} ${80 + seeded(hairSeed + 5) * 60} ${-10 + seeded(hairSeed + 6) * 30}`}
        stroke="rgba(0,0,0,0.45)"
        strokeWidth={1.1}
        fill="none"
      />
    </svg>
  ) : null;
  const flicker = 0.02 + 0.025 * seeded(frame * 0.91 + 5);
  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      <Grain frame={frame} width={width} height={height} id="global" />
      <div style={{ position: 'absolute', inset: 0, background: '#000', opacity: flicker }} />
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 48%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.38) 100%)' }} />
      {specks}
      {hair}
    </div>
  );
};

/** A small, repeatable random number from a seed (so every render of a frame looks the same). */
const seeded = (seed: number) => {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Colour grade for the photographs, as a CSS filter. */
const PARALLAX_GRADES: Record<string, string> = {
  film: 'contrast(1.08) saturate(0.82) brightness(0.96)',
  bw: 'grayscale(1) contrast(1.18) brightness(0.95)',
  sepia: 'sepia(0.55) contrast(1.06) saturate(0.85) brightness(0.95)',
  warm: 'sepia(0.22) saturate(1.05) contrast(1.06) brightness(0.98)',
  cold: 'saturate(0.7) hue-rotate(-8deg) contrast(1.08) brightness(0.94)',
  // Old photographs: drained, lifted blacks, a little warmth, like a print that has aged.
  archival: 'grayscale(0.55) sepia(0.18) contrast(0.96) brightness(1.02)',
  // Barely touched: a hair of contrast so stills sit together in one edit.
  neutral: 'contrast(1.04) saturate(0.94)',
  // Washed, low contrast: a memory, or a quieter part of the story.
  faded: 'contrast(0.84) brightness(1.07) saturate(0.74)',
  // Crisp and rich for the present day.
  punchy: 'contrast(1.16) saturate(1.12) brightness(0.98)',
  // Dark and cool, like day-for-night.
  night: 'brightness(0.68) contrast(1.12) saturate(0.62) hue-rotate(-12deg)',
  // Bleach bypass: drained colour, hard contrast, for war and tension.
  bleach: 'saturate(0.42) contrast(1.24) brightness(0.97)',
  // Tinted towards the channel green.
  emerald: 'sepia(0.3) hue-rotate(78deg) saturate(0.85) contrast(1.06) brightness(0.96)',
  none: 'none',
};

/** Where the camera is through the shot, 0 → 1: mostly even, easing a little at each end. */
const cameraPath = (u: number) => {
  const eased = u * u * (3 - 2 * u);
  return u * 0.55 + eased * 0.45;
};

/** How a camera move pushes, slides and turns each layer, scaled by that layer's depth. */
const parallaxMotion = (move: string, p: number, strength: number) => {
  const centred = p - 0.5;
  switch (move) {
    case 'pull-out':
      return { zoom: 0.11 * (1 - p) * strength, x: 0, y: 0, turn: 0 };
    case 'pan-left':
      return { zoom: 0.03 * strength, x: 0.045 * centred * strength, y: 0, turn: -centred * 3 * strength };
    case 'pan-right':
      return { zoom: 0.03 * strength, x: -0.045 * centred * strength, y: 0, turn: centred * 3 * strength };
    case 'rise':
      return { zoom: 0.03 * strength, x: 0, y: 0.04 * centred * strength, turn: 0 };
    case 'sink':
      return { zoom: 0.03 * strength, x: 0, y: -0.04 * centred * strength, turn: 0 };
    case 'orbit':
      return { zoom: 0.04 * strength, x: -0.05 * centred * strength, y: 0, turn: centred * 7 * strength };
    case 'drift':
      return { zoom: 0.05 * p * strength, x: -0.015 * centred * strength, y: -0.006 * centred * strength, turn: centred * 1.5 * strength };
    case 'drift-left':
      return { zoom: 0.06 * strength, x: 0.035 * centred * strength, y: 0, turn: 0 };
    case 'drift-right':
      return { zoom: 0.06 * strength, x: -0.035 * centred * strength, y: 0, turn: 0 };
    case 'punch-in': {
      // A fast push over the first moments, then a slow creep: the "reveal" punch editors cut on.
      const snap = 1 - (1 - clamp01(p / 0.12)) ** 3;
      return { zoom: (0.1 * snap + 0.05 * p) * strength, x: 0, y: 0, turn: 0 };
    }
    case 'hold':
      return { zoom: 0.012 * p * strength, x: 0, y: 0, turn: 0 };
    case 'push-in':
    default:
      return { zoom: 0.11 * p * strength, x: 0, y: 0, turn: 0 };
  }
};

const ease3 = (q: number) => (q < 0.5 ? 4 * q * q * q : 1 - (-2 * q + 2) ** 3 / 2);
const DIRECTION: Record<string, [number, number]> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

/** What a cut does to a shot as it arrives (side 'in') or leaves (side 'out'), q running 0 → 1. */
interface ShotFx {
  opacity: number;
  dx: number;
  dy: number;
  scale: number;
  blur: number;
  /** Motion blur along the direction of travel, in pixels. */
  smear: number;
  black: number;
  flash: number;
  burn: number;
  /** For reveals: a mask (soft wipe, blinds) or a clip (iris) over the arriving shot. */
  mask?: string;
  clip?: string;
}
const NO_FX: ShotFx = { opacity: 1, dx: 0, dy: 0, scale: 1, blur: 0, smear: 0, black: 0, flash: 0, burn: 0 };

/** Where each reveal's edge travels from, for a soft wipe: "wipe left" uncovers from the right edge leftwards. */
const WIPE_TOWARD: Record<string, string> = { left: 'to left', right: 'to right', up: 'to top', down: 'to bottom' };

const shotFx = (kind: string, direction: string, side: 'in' | 'out', q: number, width: number, height: number): ShotFx => {
  const fx = { ...NO_FX };
  const [vx, vy] = DIRECTION[direction] ?? DIRECTION.left;
  const travel = (amount: number) => {
    fx.dx = vx * width * amount;
    fx.dy = vy * height * amount;
  };
  const late = clamp01((q - 0.5) * 2);
  const early = clamp01(q * 2);
  switch (kind) {
    case 'dissolve':
      if (side === 'in') fx.opacity = smooth(q);
      break;
    case 'dip':
      if (side === 'out') fx.black = smooth(early);
      else {
        fx.opacity = q < 0.5 ? 0 : 1;
        fx.black = 1 - smooth(late);
      }
      break;
    case 'whip': {
      const e = ease3(q);
      travel(side === 'out' ? e : e - 1);
      fx.smear = Math.sin(Math.PI * q) * 90;
      break;
    }
    case 'push':
    case 'glide': {
      const e = ease3(q);
      travel(side === 'out' ? e : e - 1);
      break;
    }
    case 'slide':
      if (side === 'in') travel(ease3(q) - 1);
      else {
        // The shot underneath gives a little way and darkens as the new one covers it.
        travel(ease3(q) * 0.22);
        fx.black = ease3(q) * 0.45;
      }
      break;
    case 'zoom':
      if (side === 'out') {
        fx.scale = 1 + 0.9 * ease3(q);
        fx.blur = ease3(q) * 14;
      } else {
        fx.opacity = smooth(clamp01((q - 0.35) / 0.3));
        fx.scale = 1.35 - 0.35 * ease3(q);
        fx.blur = (1 - ease3(q)) * 14;
      }
      break;
    case 'wipe':
      if (side === 'in') {
        const edge = ease3(q) * 116 - 8;
        fx.mask = `linear-gradient(${WIPE_TOWARD[direction] ?? 'to left'}, #000 ${(edge - 8).toFixed(2)}%, transparent ${(edge + 8).toFixed(2)}%)`;
      }
      break;
    case 'iris':
      if (side === 'in') fx.clip = `circle(${(ease3(q) * 78).toFixed(2)}% at 50% 50%)`;
      break;
    case 'blinds':
      if (side === 'in') {
        const slat = (direction === 'up' || direction === 'down' ? height : width) / 8;
        const open = (ease3(q) * slat).toFixed(1);
        fx.mask = `repeating-linear-gradient(${direction === 'up' || direction === 'down' ? '180deg' : '90deg'}, #000 0px, #000 ${open}px, transparent ${open}px, transparent ${slat.toFixed(1)}px)`;
      }
      break;
    case 'flash':
      if (side === 'out') fx.flash = smooth(early);
      else {
        fx.opacity = q < 0.5 ? 0 : 1;
        fx.flash = 1 - smooth(late);
      }
      break;
    case 'burn':
      if (side === 'out') fx.burn = smooth(early);
      else {
        fx.opacity = q < 0.5 ? 0 : 1;
        fx.burn = 1 - smooth(late);
      }
      break;
    default:
      break;
  }
  return fx;
};

const joinFx = (a: ShotFx, b: ShotFx): ShotFx => ({
  opacity: a.opacity * b.opacity,
  dx: a.dx + b.dx,
  dy: a.dy + b.dy,
  scale: a.scale * b.scale,
  blur: a.blur + b.blur,
  smear: a.smear + b.smear,
  black: Math.max(a.black, b.black),
  flash: Math.max(a.flash, b.flash),
  burn: Math.max(a.burn, b.burn),
  mask: a.mask ?? b.mask,
  clip: a.clip ?? b.clip,
});

/** Letterbox bars closing in to a wide frame, and opening again when the beat takes them off. */
const LetterboxElement: React.FC<{ element: MotionElement; t: number; width: number; height: number }> = ({ element, t, width, height }) => {
  const ratio = element.parallax?.bars ?? 2.39;
  const bar = Math.max(0, (height - width / ratio) / 2);
  const closeIn = ease3(clamp01((t - element.enterAt) / Math.max(0.01, element.enterDuration)));
  const openOut = element.exitAt === null ? 0 : ease3(clamp01((t - element.exitAt) / Math.max(0.01, element.exitDuration)));
  const h = bar * closeIn * (1 - openOut);
  if (h < 0.5) return null;
  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: h, background: '#050505' }} />
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: h, background: '#050505' }} />
    </div>
  );
};

/** A soft band of light passing across the picture once, like a reflection on a print. */
const LightSweep: React.FC<{ t: number; start: number; width: number; height: number }> = ({ t, start, width, height }) => {
  const q = clamp01((t - start) / 1.7);
  if (q <= 0 || q >= 1) return null;
  const x = -width * 0.6 + ease3(q) * width * 1.9;
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none', mixBlendMode: 'screen' }}>
      <div
        style={{
          position: 'absolute',
          top: -height * 0.3,
          left: x,
          width: width * 0.42,
          height: height * 1.6,
          transform: 'rotate(16deg)',
          background: 'linear-gradient(90deg, rgba(255,250,236,0) 0%, rgba(255,250,236,0.10) 35%, rgba(255,252,242,0.26) 50%, rgba(255,250,236,0.10) 65%, rgba(255,250,236,0) 100%)',
          opacity: Math.sin(Math.PI * q),
        }}
      />
    </div>
  );
};

/** Where each panel of a split screen or collage sits, as fractions of the frame, with a thin gap between. */
const panelCells = (count: number, layout: 'split' | 'grid', rows: boolean) => {
  if (layout === 'split') {
    return Array.from({ length: count }, (_, i) => (rows ? { x: 0, y: i / count, w: 1, h: 1 / count } : { x: i / count, y: 0, w: 1 / count, h: 1 }));
  }
  // Collages: two or three across; a lone last tile on a row widens to fill it.
  const columns = count <= 2 ? count : count === 4 ? 2 : 3;
  const lines = Math.ceil(count / columns);
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / columns);
    const inRow = row === lines - 1 ? count - row * columns : columns;
    const col = i - row * columns;
    return { x: col / inRow, y: row / lines, w: 1 / inRow, h: 1 / lines };
  });
};

/** A film burn: hot orange and white blooming from one edge, as when a reel runs off the gate. */
const FilmBurn: React.FC<{ amount: number; seed: number }> = ({ amount, seed }) => {
  if (amount <= 0.001) return null;
  const x = 15 + seeded(seed) * 70;
  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          mixBlendMode: 'screen',
          opacity: Math.min(1, amount * 1.4),
          background: `radial-gradient(ellipse ${40 + amount * 120}% ${30 + amount * 110}% at ${x}% 100%, rgba(255,255,240,1) 0%, rgba(255,196,90,0.95) 22%, rgba(230,90,30,0.85) 45%, rgba(120,20,10,0.4) 70%, rgba(0,0,0,0) 100%)`,
        }}
      />
      <div style={{ position: 'absolute', inset: 0, background: '#FFF6E6', opacity: clamp01((amount - 0.75) * 4) }} />
    </div>
  );
};

/** Film grain that changes every frame, as real grain does. */
const Grain: React.FC<{ frame: number; width: number; height: number; id: string }> = ({ frame, width, height, id }) => (
  <svg width={width} height={height} style={{ position: 'absolute', inset: 0, mixBlendMode: 'overlay', opacity: 0.32, pointerEvents: 'none' }}>
    <filter id={`grain-${id}`} x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={2} seed={frame % 12} stitchTiles="stitch" />
      <feColorMatrix type="saturate" values="0" />
    </filter>
    <rect width={width} height={height} filter={`url(#grain-${id})`} />
  </svg>
);

/** Specks of dust and soft out-of-focus motes drifting through the air at different depths. */
const Dust: React.FC<{ t: number; width: number; height: number; push: number; seedBase: number }> = ({ t, width, height, push, seedBase }) => (
  <>
    {Array.from({ length: 46 }, (_, index) => {
      const seed = seedBase + index * 7.31;
      const near = seeded(seed + 4) > 0.82;
      const size = near ? 10 + seeded(seed + 5) * 22 : 1.5 + seeded(seed + 6) * 3.5;
      const speed = (near ? 14 : 6) + seeded(seed + 7) * 10;
      const x0 = seeded(seed) * width;
      const y0 = seeded(seed + 1) * height;
      // Drift slowly up and across; spread outwards as the camera pushes in, nearer ones faster.
      const spread = 1 + push * (near ? 3.2 : 1.4);
      const x = ((((x0 + t * speed * 0.6 + Math.sin(t * 0.4 + seed) * 18 - width / 2) * spread + width / 2) % width) + width) % width;
      const y = ((((y0 - t * speed - height / 2) * spread + height / 2) % height) + height) % height;
      const twinkle = 0.55 + 0.45 * Math.sin(t * (0.8 + seeded(seed + 2)) + seed);
      return (
        <div
          key={index}
          style={{
            position: 'absolute',
            left: x - size / 2,
            top: y - size / 2,
            width: size,
            height: size,
            borderRadius: '50%',
            background: near ? 'radial-gradient(circle, rgba(255,244,226,0.5) 0%, rgba(255,244,226,0) 70%)' : 'rgba(255,248,236,0.85)',
            opacity: (near ? 0.5 : 0.35) * twinkle,
            filter: near ? 'blur(2px)' : undefined,
          }}
        />
      );
    })}
  </>
);

/** A warm light leak that breathes in from one corner. */
const LightLeak: React.FC<{ t: number }> = ({ t }) => {
  const swell = 0.5 + 0.5 * Math.sin(t * 0.7);
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        mixBlendMode: 'screen',
        opacity: 0.22 + swell * 0.28,
        background: `radial-gradient(ellipse at ${8 + swell * 10}% ${12 + swell * 8}%, rgba(255,150,60,0.95) 0%, rgba(255,90,40,0.35) 22%, rgba(0,0,0,0) 55%)`,
        pointerEvents: 'none',
      }}
    />
  );
};

/** Low haze rolling slowly across the frame. */
const Haze: React.FC<{ t: number; width: number; height: number }> = ({ t, width, height }) => (
  <>
    {[0, 1, 2].map((band) => {
      const x = ((t * (12 + band * 6) + band * width * 0.4) % (width * 1.6)) - width * 0.6;
      return (
        <div
          key={band}
          style={{
            position: 'absolute',
            left: x,
            top: height * (0.55 + band * 0.12),
            width: width * 1.1,
            height: height * 0.5,
            borderRadius: '50%',
            background: 'radial-gradient(ellipse at center, rgba(235,232,226,0.32) 0%, rgba(235,232,226,0) 65%)',
            filter: 'blur(18px)',
            pointerEvents: 'none',
          }}
        />
      );
    })}
  </>
);

/**
 * A parallax shot: the first picture fills the frame and sits far back (softly out of focus when
 * cut-outs stand in front of it); each cut-out stands on the bottom edge nearer the camera. A slow
 * camera move shifts every layer by its own depth, the title floats between the background and the
 * subject, and grain, dust, a vignette and a slight hand-held drift finish it like a real edit.
 */
/** The panels of a split screen or collage: each one comes in after the last and keeps its own slow move. */
const Panels: React.FC<{
  element: MotionElement;
  t: number;
  p: number;
  width: number;
  height: number;
  filter: string;
  picture: (assetId: string | null, name: string, cover: boolean) => React.ReactNode;
}> = ({ element, t, p, width, height, filter, picture }) => {
  const shot = element.parallax!;
  const layout = shot.layout as 'split' | 'grid';
  const cells = panelCells(shot.layers.length, layout, !!shot.rows);
  const gap = layout === 'grid' ? 10 : 8;
  const stagger = shot.stagger ?? 0.32;
  // Each panel has its own move, so the frame never moves as one block.
  const moves = ['push-in', 'drift-left', 'pull-out', 'drift-right', 'rise', 'push-in', 'sink', 'drift-left', 'pull-out'];
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#1B1C1E' }}>
      {shot.layers.map((layer, index) => {
        const cell = cells[index];
        const left = cell.x * width + (cell.x > 0 ? gap / 2 : 0);
        const top = cell.y * height + (cell.y > 0 ? gap / 2 : 0);
        const w = cell.w * width - (cell.x > 0 ? gap / 2 : 0) - (cell.x + cell.w < 0.999 ? gap / 2 : 0);
        const h = cell.h * height - (cell.y > 0 ? gap / 2 : 0) - (cell.y + cell.h < 0.999 ? gap / 2 : 0);
        // Arriving through a reveal, the first panel is already there so the reveal uncovers a picture.
        const revealed = shot.transition && shot.transition.kind !== 'cut' ? 1 : 0;
        const q = index < revealed ? 1 : ease3(clamp01((t - element.enterAt - (revealed ? shot.transition!.seconds * 0.6 : 0) - (index - revealed) * stagger) / 0.75));
        const move = parallaxMotion(index === 0 ? shot.move : moves[index % moves.length], p, shot.strength * 0.9);
        // Split panels uncover from the gap inwards; collage tiles settle in from a touch larger.
        const reveal =
          layout === 'split'
            ? shot.rows
              ? `inset(0 0 ${((1 - q) * 100).toFixed(2)}% 0)`
              : `inset(0 ${((1 - q) * 100).toFixed(2)}% 0 0)`
            : undefined;
        return (
          <div
            key={index}
            style={{
              position: 'absolute',
              left,
              top,
              width: w,
              height: h,
              overflow: 'hidden',
              clipPath: reveal,
              opacity: layout === 'grid' ? q : 1,
              transform: layout === 'grid' ? `scale(${(1.04 - 0.04 * q).toFixed(4)})` : undefined,
            }}
          >
            <div
              style={{
                position: 'absolute',
                left: '-8%',
                top: '-8%',
                width: '116%',
                height: '116%',
                filter,
                transform: `translate(${(move.x * w).toFixed(2)}px, ${(move.y * h).toFixed(2)}px) scale(${(1 + move.zoom).toFixed(4)})`,
                transformOrigin: '50% 50%',
              }}
            >
              {picture(layer.assetId, layer.name, true)}
            </div>
          </div>
        );
      })}
    </div>
  );
};

/** Picture-in-picture: a small framed photo over the shot, in a corner, with its own slow push. */
const InsetElement: React.FC<{ element: MotionElement; state: ElementState; assets: AssetRef[]; palette: MotionPalette; t: number }> = ({ element, state, assets, palette, t }) => {
  const { width, height } = React.useContext(CameraContext);
  const shot = element.parallax!;
  const layer = shot.layers[0];
  const asset = assets.find((entry) => entry.id === layer?.assetId);
  const aspect = asset?.width && asset?.height ? asset.width / asset.height : 16 / 9;
  const boxW = Math.min(width * (shot.big ? 0.42 : 0.3), height * (shot.big ? 0.6 : 0.44) * aspect);
  const boxH = boxW / aspect;
  const margin = width * 0.05;
  const q = ease3(clamp01((t - element.enterAt) / 0.7));
  const span = Math.max(2, (element.exitAt ?? element.enterAt + 6) - element.enterAt);
  const move = parallaxMotion(shot.move, cameraPath(clamp01((t - element.enterAt) / span)), shot.strength * 0.8);
  const src = layer ? assetSource(assets, layer.assetId, palette) : null;
  const left = shot.side === 'left' ? margin : width - margin - boxW;
  const top = shot.top ? height * 0.1 : height - height * 0.12 - boxH;
  return (
    <div
      style={{
        position: 'absolute',
        left,
        top,
        width: boxW,
        height: boxH,
        opacity: state.opacity * q,
        transform: `translateY(${((1 - q) * 26).toFixed(1)}px) scale(${(0.95 + 0.05 * q).toFixed(4)})`,
        boxShadow: '0 22px 50px rgba(0,0,0,0.5), 0 0 0 3px rgba(242,239,232,0.92)',
        overflow: 'hidden',
        background: '#0E0F10',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: '-6%',
          top: '-6%',
          width: '112%',
          height: '112%',
          filter: PARALLAX_GRADES[shot.grade] ?? undefined,
          transform: `translate(${(move.x * boxW).toFixed(2)}px, ${(move.y * boxH).toFixed(2)}px) scale(${(1 + move.zoom).toFixed(4)})`,
        }}
      >
        {asset?.kind === 'video' ? (
          <ClipMedia asset={asset} layer={layer} startAt={element.enterAt} />
        ) : src ? (
          <Img src={src} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <div style={{ width: '100%', height: '100%', background: 'linear-gradient(180deg, #2C3338, #23292D)', color: '#BFC5C9', fontFamily: 'var(--font-body)', fontSize: 22, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            Picture needed: {layer?.name}
          </div>
        )}
      </div>
    </div>
  );
};

/** A book face for quoted articles, falling back to what every Mac has. */
const ARTICLE_SERIF = "'EB Garamond', 'Garamond', 'Iowan Old Style', 'Baskerville', Georgia, 'Times New Roman', serif";

/** One stretch of an article paragraph: plain, heavy, or under a highlight that sweeps in at a time. */
interface ArticleRun {
  text: string;
  heavy: boolean;
  highlightAt: number | null;
}

/** Splits a paragraph into runs, finding each highlight phrase (first match, any case) and !!heavy!! words. */
const articleRuns = (text: string, highlights: { at: number; phrase: string }[]): ArticleRun[] => {
  const heavy: [number, number][] = [];
  let plain = '';
  let last = 0;
  for (const match of text.matchAll(/!!(.+?)!!/g)) {
    plain += text.slice(last, match.index);
    heavy.push([plain.length, plain.length + match[1].length]);
    plain += match[1];
    last = match.index! + match[0].length;
  }
  plain += text.slice(last);
  const lower = plain.toLowerCase();
  const marks: { from: number; to: number; at: number }[] = [];
  for (const highlight of highlights) {
    const needle = highlight.phrase.toLowerCase().trim();
    const from = needle ? lower.indexOf(needle) : -1;
    if (from < 0 || marks.some((mark) => from < mark.to && from + needle.length > mark.from)) continue;
    marks.push({ from, to: from + needle.length, at: highlight.at });
  }
  const cuts = new Set<number>([0, plain.length]);
  for (const mark of marks) cuts.add(mark.from).add(mark.to);
  for (const [a, b] of heavy) cuts.add(a).add(b);
  const points = [...cuts].sort((a, b) => a - b);
  const runs: ArticleRun[] = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const [a, b] = [points[i], points[i + 1]];
    if (a === b) continue;
    const mark = marks.find((entry) => a >= entry.from && b <= entry.to);
    runs.push({ text: plain.slice(a, b), heavy: heavy.some(([x, y]) => a >= x && b <= y), highlightAt: mark ? mark.at : null });
  }
  return runs;
};

/** How each tilt turns the page, and which way it drifts while on screen. */
const ARTICLE_TILT: Record<string, { rx: number; ry: number; rz: number; dx: number; dy: number }> = {
  up: { rx: 17, ry: 0, rz: -1.4, dx: 0, dy: -1 },
  down: { rx: -15, ry: 0, rz: 1.2, dx: 0, dy: 1 },
  left: { rx: 4, ry: 17, rz: -2.6, dx: -1, dy: 0 },
  right: { rx: 4, ry: -17, rz: 2.4, dx: 1, dy: 0 },
  flat: { rx: 0, ry: 0, rz: -0.8, dx: 0, dy: 0 },
};

/** A quoted article: the source's own words set on a page that leans one way and slowly drifts that way. */
const ArticlePage: React.FC<{ element: MotionElement; t: number; width: number; height: number }> = ({ element, t, width, height }) => {
  const page = element.parallax!.article!;
  const local = t - element.enterAt;
  const span = Math.max(3, (element.exitAt ?? element.enterAt + 8) - element.enterAt);
  const p = clamp01(local / span);
  const tilt = ARTICLE_TILT[page.tilt] ?? ARTICLE_TILT.up;
  // A slow, even drift the whole time the page is up: no speeding up or slowing down.
  const glide = p - 0.5;
  // The page settles from slightly further back as the shot opens.
  const settle = ease3(clamp01(local / 1.1));
  const paper = page.paper;
  const ink = paper ? '#1C1B19' : '#F2EFE8';
  const muted = paper ? '#5C5A55' : '#9C9E9A';
  const chars = page.paragraphs.reduce((sum, paragraph) => sum + paragraph.text.length, 0);
  // A little under full size, so the page has room to lean and drift without words leaving the frame.
  const bodySize = Math.round(Math.max(33, Math.min(60, 62 - Math.max(0, chars - 200) / 21)));
  const headSize = Math.round(Math.max(56, Math.min(98, 112 - page.headline.length * 0.75)));
  const pageW = width * 0.86;
  // Roughly how tall the words run, so a short article sits in the middle of the frame, not at the top.
  const measure = pageW * 0.86;
  const lines = (text: string, size: number, ratio: number) => Math.max(1, Math.ceil((text.length * size * ratio) / measure));
  const textHeight =
    (page.source ? 42 : 0) +
    (page.section ? 44 : 0) +
    (page.headline ? lines(page.headline, headSize, 0.5) * headSize * 1.08 + 26 : 0) +
    (page.byline || page.date ? 84 : 0) +
    page.paragraphs.reduce((sum, paragraph) => sum + lines(paragraph.text, bodySize, 0.46) * bodySize * 1.5 + bodySize * 0.7, 0);
  const top = Math.max(height * 0.04, Math.min(height * 0.2, (height - textHeight) / 2 - height * 0.07));
  /**
   * How far a hand-drawn highlight has got: about as long as a person takes to run a marker along
   * the words (longer phrases take longer), easing in and out with a slight unevenness in the pace.
   */
  const stroke = (at: number, length: number) => {
    // A confident pass: quick off the mark, steady through the words, easing off at the end.
    const seconds = Math.max(0.7, Math.min(1.9, 0.55 + length * 0.019));
    const x = clamp01((local - at) / seconds);
    return 1 - (1 - x) ** 1.7;
  };
  const runsFor = (text: string) =>
    articleRuns(text, page.highlights).flatMap((run, index) => {
      if (run.highlightAt === null) {
        return [
          <span key={index} style={{ fontWeight: run.heavy ? 700 : undefined, color: run.heavy ? '#00D45A' : undefined }}>
            {run.text}
          </span>,
        ];
      }
      // A highlighted stretch is set word by word from the moment the page appears, so the lines break
      // the same way before, during and after the marker passes and nothing on the page shifts.
      // The marker moves word by word: each word fills as the pen passes it and turns dark once covered.
      const reach = local < run.highlightAt ? 0 : stroke(run.highlightAt, run.text.length) * run.text.length;
      const parts = run.text.match(/\S+|\s+/g) ?? [run.text];
      const weight = run.heavy ? 700 : undefined;
      let from = 0;
      let w = 0;
      return parts.map((part, partIndex) => {
        const start = from;
        from += part.length;
        if (/^\s+$/.test(part)) return <React.Fragment key={`${index}-s${partIndex}`}>{part}</React.Fragment>;
        w += 1;
        const fill = clamp01((reach - start) / Math.max(1, part.length));
        const wobble = seeded(index * 31 + w * 7 + Math.round(run.highlightAt! * 10));
        return (
          <span key={`${index}-${partIndex}`} style={{ fontWeight: weight, color: run.heavy ? '#00D45A' : undefined, position: 'relative', display: 'inline-block', whiteSpace: 'pre', textIndent: 0 }}>
            {part}
            {fill > 0 ? (
              // The green and the dark letters are one layer clipped at the marker's edge, so each letter
              // changes colour exactly as the green reaches it and nothing goes dark on the black page.
              <span
                aria-hidden
                style={{
                  position: 'absolute',
                  left: '-0.08em',
                  right: '-0.08em',
                  top: 0,
                  bottom: 0,
                  paddingLeft: '0.08em',
                  whiteSpace: 'pre',
                  textIndent: 0,
                  color: '#0F1110',
                  backgroundImage: 'linear-gradient(#00D45A, #00D45A)',
                  backgroundRepeat: 'no-repeat',
                  backgroundPosition: `0 ${(53 + wobble * 3).toFixed(1)}%`,
                  backgroundSize: `100% ${(83 + wobble * 4).toFixed(1)}%`,
                  borderRadius: '0.06em',
                  clipPath: `inset(0 ${((1 - fill) * 100).toFixed(2)}% 0 0)`,
                }}
              >
                {part}
              </span>
            ) : null}
          </span>
        );
      });
    });
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#1B1C1E', perspective: 1700 }}>
      <div
        style={{
          position: 'absolute',
          left: (width - pageW) / 2,
          top,
          width: pageW,
          minHeight: height * 1.2,
          padding: `${height * 0.07}px ${pageW * 0.07}px`,
          boxSizing: 'border-box',
          background: paper ? '#D9D3C6' : '#0C0C0D',
          boxShadow: '0 40px 120px rgba(0,0,0,0.55)',
          transformOrigin: '50% 35%',
          transform: [
            `translate(${(tilt.dx * glide * width * 0.022).toFixed(2)}px, ${(tilt.dy * glide * height * 0.035).toFixed(2)}px)`,
            `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) rotateZ(${tilt.rz}deg)`,
            `scale(${(0.985 + 0.015 * settle + 0.015 * p).toFixed(4)})`,
          ].join(' '),
          opacity: settle,
          color: ink,
          fontFamily: ARTICLE_SERIF,
        }}
      >
        {paper ? (
          <>
            {/* The fold of a newspaper page, and the grain of newsprint. */}
            <div style={{ position: 'absolute', top: 0, bottom: 0, left: '36%', width: 2, background: 'rgba(40,36,30,0.35)', boxShadow: '6px 0 18px rgba(0,0,0,0.12)' }} />
            <div style={{ position: 'absolute', inset: 0, opacity: 0.22, mixBlendMode: 'multiply', backgroundImage: 'radial-gradient(rgba(60,50,40,0.5) 1px, transparent 1.4px)', backgroundSize: '5px 5px' }} />
          </>
        ) : null}
        <div style={{ position: 'relative' }}>
          {page.source ? (
            <div style={{ fontFamily: 'var(--font-body)', fontSize: 24, letterSpacing: '0.24em', textTransform: 'uppercase', color: muted, marginBottom: 18 }}>{page.source}</div>
          ) : null}
          {page.section ? (
            <div style={{ fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 22, letterSpacing: '0.16em', textTransform: 'uppercase', color: '#00D45A', marginBottom: 22 }}>{page.section}</div>
          ) : null}
          {page.headline ? (
            <div style={{ fontSize: headSize, lineHeight: 1.08, fontWeight: 700, fontStyle: paper ? 'italic' : undefined, letterSpacing: '-0.01em', marginBottom: 26 }}>{runsFor(page.headline)}</div>
          ) : null}
          {page.byline || page.date ? (
            <div style={{ borderTop: `1px solid ${paper ? 'rgba(28,27,25,0.25)' : 'rgba(242,239,232,0.18)'}`, paddingTop: 18, marginBottom: 40, fontSize: 24, letterSpacing: '0.06em', textTransform: 'uppercase', color: muted, display: 'flex', gap: 34 }}>
              {page.byline ? <span>By {page.byline}</span> : null}
              {page.date ? <span>{page.date}</span> : null}
            </div>
          ) : null}
          {page.paragraphs.map((paragraph, index) => {
            const q = ease3(clamp01((local - paragraph.at) / 0.7));
            return (
              <p
                key={index}
                style={{
                  margin: `0 0 ${bodySize * 0.7}px`,
                  fontSize: bodySize,
                  lineHeight: 1.5,
                  opacity: paragraph.at <= 0 ? 1 : q,
                  textIndent: index === 0 ? undefined : '1.4em',
                }}
              >
                {runsFor(paragraph.text)}
              </p>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/** The edit's fonts, so maps, charts and timelines inside it are set in the same type. */
const EditTypeContext = React.createContext<ThemeTypography | null>(null);

/** Keeps one broken map or chart from stopping the whole edit: it shows what went wrong in its place. */
class SceneBoundary extends React.Component<{ children: React.ReactNode; label: string }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
  render() {
    if (this.state.error) {
      return (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 120, color: '#9C9E9A', fontFamily: 'var(--font-body)', fontSize: 30, textAlign: 'center', background: '#1B1C1E' }}>
          The {this.props.label} could not be drawn: {this.state.error}
        </div>
      );
    }
    return this.props.children;
  }
}

/** A map, chart or timeline playing as a shot: the scene from its own page, starting when the shot does. */
const EmbeddedScene: React.FC<{ element: MotionElement; assets: AssetRef[] }> = ({ element, assets }) => {
  const typography = React.useContext(EditTypeContext);
  const shot = element.parallax!;
  const scene = shot.scene;
  // The same project object from frame to frame, so the scene can keep its checks and layouts.
  const withAssets = React.useMemo(() => {
    if (!scene) return null;
    const themed = typography ? { ...scene, theme: { ...scene.theme, typography } } : scene;
    return shot.layout === 'map' ? { ...themed, assets: [...(themed.assets ?? []), ...assets] } : themed;
  }, [scene, typography, assets, shot.layout]);
  const origin = React.useContext(MediaOriginContext);
  if (!scene || !withAssets) return null;
  const from = Math.round(element.enterAt * scene.canvas.fps);
  return (
    <Sequence from={from} layout="none">
      <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
        <SceneBoundary label={shot.layout ?? 'scene'}>
          {shot.layout === 'map' ? <MapScene project={withAssets as MapProject} /> : null}
          {shot.layout === 'chart' ? <ChartScene project={withAssets as ChartProject} /> : null}
          {shot.layout === 'timeline' ? <TimelineScene project={withAssets as TimelineProject} /> : null}
          {shot.layout === 'vintage' ? <VintageScene project={withAssets as VintageProject} mediaOrigin={origin ?? undefined} /> : null}
          {shot.layout === 'matchcut' ? <MatchCutScene project={withAssets as MatchCutProject} mediaOrigin={origin ?? undefined} /> : null}
        </SceneBoundary>
      </div>
    </Sequence>
  );
};

const ParallaxElement: React.FC<{ element: MotionElement; state: ElementState; assets: AssetRef[]; palette: MotionPalette }> = ({ element, state, assets, palette }) => {
  const { width, height } = React.useContext(CameraContext);
  const shot = element.parallax;
  if (!shot) return null;
  const t = sceneSecond(element, state);
  if (shot.layout === 'letterbox') return <LetterboxElement element={element} t={t} width={width} height={height} />;
  if (shot.layout === 'inset') return <InsetElement element={element} state={state} assets={assets} palette={palette} t={t} />;
  const span = Math.max(2, (element.exitAt ?? element.enterAt + 8) - element.enterAt);
  const p = cameraPath(clamp01((t - element.enterAt) / span));
  const motion = parallaxMotion(shot.move, p, shot.strength);
  const frame = Math.round(t * 30);
  const hasCutouts = shot.layers.some((layer) => !layer.fill);
  const single = !hasCutouts;
  // By default a cut-out is fixed on its background and moves with it as one picture; "separate" floats it.
  const fixedCutouts = hasCutouts && !shot.separate;
  const backgroundDepth = shot.layers.find((layer) => layer.fill)?.depth ?? 1;
  const featherId = `feather-${element.id}`;
  // A slight hand-held drift: two slow waves, a pixel or three.
  const shakeX = shot.shake ? Math.sin(t * 1.3) * 2.2 + Math.sin(t * 2.9 + 1) * 1.1 : 0;
  const shakeY = shot.shake ? Math.cos(t * 1.1) * 1.8 + Math.sin(t * 3.4) * 0.9 : 0;
  const shakeTurn = shot.shake ? Math.sin(t * 0.9) * 0.12 : 0;
  const filter = PARALLAX_GRADES[shot.grade] ?? PARALLAX_GRADES.film;
  const titleIn = smooth(progressFrom(element.enterAt + 0.5, t, 1.1));
  const captionIn = smooth(progressFrom(element.enterAt + 0.9, t, 0.8));
  const titleSize = Math.min(170, (width * 0.72) / Math.max(4, shot.title.length * 0.56));
  const origin = `${((shot.focusX ?? 0.5) * 100).toFixed(1)}% ${((shot.focusY ?? 0.55) * 100).toFixed(1)}%`;
  // The cut in from the shot before, and the cut out to the next.
  const arrive = shot.transition && shot.transition.kind !== 'cut' && shot.transition.seconds > 0 ? shot.transition : null;
  const leave = shot.outro && shot.outro.kind !== 'cut' && shot.outro.seconds > 0 && element.exitAt !== null ? shot.outro : null;
  const fx = joinFx(
    arrive ? shotFx(arrive.kind, arrive.direction, 'in', clamp01((t - element.enterAt) / arrive.seconds), width, height) : NO_FX,
    leave ? shotFx(leave.kind, leave.direction, 'out', clamp01((t - (element.exitAt! - leave.seconds)) / leave.seconds), width, height) : NO_FX,
  );
  const smearId = `smear-${element.id}`;
  const smearX = Math.abs(fx.dx) >= Math.abs(fx.dy);
  // Focus: a pull from soft to sharp at the start, or going soft before the end.
  const pullBlur = shot.pull ? (1 - smooth(clamp01((t - element.enterAt - 0.15) / 1.4))) * 16 : 0;
  const softBlur = shot.defocus && element.exitAt !== null ? smooth(clamp01((t - (element.exitAt - 1.3)) / 1.2)) * 14 : 0;
  // "backdrop": a moment after the shot opens it goes soft and darker, so words over it stand out,
  // while the slow camera move keeps the picture alive underneath.
  const backdropIn = shot.backdrop ? smooth(clamp01((t - element.enterAt - 0.3) / 1.0)) : 0;
  // "censor": violence or blood is never shown sharp; the picture stays blurred from its first frame.
  const censorBlur = shot.censor === 'light' ? 9 : shot.censor ? 26 : 0;
  const focusBlur = pullBlur + softBlur + backdropIn * 9 + censorBlur;
  const rootFilter = [fx.smear > 0.5 ? `url(#${smearId})` : '', fx.blur + focusBlur > 0.05 ? `blur(${(fx.blur + focusBlur).toFixed(2)}px)` : ''].filter(Boolean).join(' ');
  const panelled = shot.layout === 'split' || shot.layout === 'grid';

  const layerStyle = (depth: number): React.CSSProperties => {
    const scale = 1 + motion.zoom * depth;
    const dx = motion.x * width * depth;
    const dy = motion.y * height * depth;
    return { transform: `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px) scale(${scale.toFixed(4)})`, transformOrigin: origin };
  };

  const picture = (assetId: string | null, name: string, cover: boolean) => {
    const asset = assetId ? assets.find((entry) => entry.id === assetId) : undefined;
    if (asset?.kind === 'video') {
      const layer = shot.layers.find((entry) => entry.assetId === assetId) ?? null;
      return <ClipMedia asset={asset} layer={layer} startAt={element.enterAt} fit={cover ? 'cover' : 'contain'} position={cover ? '50% 50%' : '50% 100%'} />;
    }
    const src = assetSource(assets, assetId, palette);
    if (src) return <Img src={src} style={{ width: '100%', height: '100%', objectFit: cover ? 'cover' : 'contain', objectPosition: cover ? '50% 50%' : '50% 100%' }} />;
    // Until the picture is uploaded: a dark plate (background) or a silhouette (cut-out), named.
    return cover ? (
      <div style={{ width: '100%', height: '100%', background: 'linear-gradient(180deg, #2C3338 0%, #4B5358 60%, #23292D 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#BFC5C9', fontFamily: 'var(--font-body)', fontSize: 30 }}>
        Picture needed: {name}
      </div>
    ) : (
      <svg viewBox="0 0 100 120" preserveAspectRatio="xMidYMax meet" style={{ width: '100%', height: '100%' }}>
        <circle cx="50" cy="38" r="20" fill="#3A4146" />
        <path d="M8 120 C12 82 30 68 50 68 C70 68 88 82 92 120Z" fill="#3A4146" />
        <text x="50" y="112" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="5" fill="#9AA2A8">cut-out needed: {name}</text>
      </svg>
    );
  };

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        opacity: state.opacity * fx.opacity,
        background: '#0E0F10',
        transform: fx.dx || fx.dy || fx.scale !== 1 ? `translate(${fx.dx.toFixed(1)}px, ${fx.dy.toFixed(1)}px) scale(${fx.scale.toFixed(4)})` : undefined,
        filter: rootFilter || undefined,
        ...(fx.mask ? { maskImage: fx.mask, WebkitMaskImage: fx.mask } : {}),
        ...(fx.clip ? { clipPath: fx.clip } : {}),
      }}
    >
      {hasCutouts ? (
        <svg width={0} height={0} style={{ position: 'absolute' }}>
          {/* Softens a cut-out's hard edge: the picture is kept only where a blurred copy of its outline is solid. */}
          <filter id={featherId} x="-5%" y="-5%" width="110%" height="110%">
            <feGaussianBlur in="SourceAlpha" stdDeviation="2.2" result="soft" />
            <feComponentTransfer in="soft" result="edge">
              <feFuncA type="linear" slope="1.25" intercept="-0.12" />
            </feComponentTransfer>
            <feComposite in="SourceGraphic" in2="edge" operator="in" />
          </filter>
        </svg>
      ) : null}
      {fx.smear > 0.5 ? (
        <svg width={0} height={0} style={{ position: 'absolute' }}>
          <filter id={smearId} x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation={smearX ? `${fx.smear.toFixed(1)} 0` : `0 ${fx.smear.toFixed(1)}`} />
          </filter>
        </svg>
      ) : null}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          perspective: 1600,
          transform: `translate(${shakeX.toFixed(2)}px, ${shakeY.toFixed(2)}px) rotate(${shakeTurn.toFixed(3)}deg)`,
        }}
      >
        {shot.scene ? <EmbeddedScene element={element} assets={assets} /> : null}
        {shot.article ? <ArticlePage element={element} t={t} width={width} height={height} /> : null}
        {panelled ? (
          <Panels element={element} t={t} p={p} width={width} height={height} filter={filter} picture={picture} />
        ) : null}
        <div style={{ position: 'absolute', inset: 0, transformStyle: 'preserve-3d', transform: `rotateY(${(motion.turn * (single ? 1.4 : 0.6)).toFixed(3)}deg)`, filter, display: panelled ? 'none' : undefined }}>
          {(panelled ? [] : shot.layers).map((layer, index) => {
            const style = layerStyle(layer.depth);
            if (layer.fill) {
              // Over-scanned so the edges never show as it moves; softly out of focus behind cut-outs.
              return (
                <React.Fragment key={index}>
                  <div
                    style={{
                      position: 'absolute',
                      left: '-8%',
                      top: '-8%',
                      width: '116%',
                      height: '116%',
                      ...style,
                      // A floating cut-out gets a soft background behind it; a fixed one shares a nearly sharp one.
                      filter: fixedCutouts ? 'blur(0.6px) brightness(0.92)' : hasCutouts ? `blur(${(2.2 + p * 1.2).toFixed(2)}px) brightness(0.86)` : undefined,
                    }}
                  >
                    {picture(layer.assetId, layer.name, true)}
                  </div>
                  {/* The title floats here: in front of the background, behind the subject. */}
                  {index === 0 && shot.title ? (
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        alignItems: 'flex-start',
                        justifyContent: 'center',
                        paddingTop: height * (hasCutouts ? 0.25 : 0.2),
                        ...layerStyle(0.65),
                      }}
                    >
                      <div
                        style={{
                          fontFamily: 'var(--font-display)',
                          fontWeight: 800,
                          fontSize: titleSize,
                          letterSpacing: titleSize * 0.04,
                          lineHeight: 0.95,
                          color: '#F4F1EA',
                          textTransform: 'uppercase',
                          textAlign: 'center',
                          textShadow: '0 6px 30px rgba(0,0,0,0.45)',
                          opacity: titleIn,
                          transform: `translateY(${((1 - titleIn) * 24).toFixed(1)}px) scale(${(0.96 + 0.04 * titleIn).toFixed(3)})`,
                          filter: `blur(${((1 - titleIn) * 6).toFixed(2)}px)`,
                        }}
                      >
                        <RichText text={shot.title} palette={palette} size={titleSize} seed={element.id} progress={titleIn} onDark />
                      </div>
                    </div>
                  ) : null}
                </React.Fragment>
              );
            }
            const h = layer.height * height;
            // Fixed: the cut-out sits in the background's own (over-scanned) box under the same move, so the
            // two never slide against each other.
            const boxStyle: React.CSSProperties = fixedCutouts
              ? { position: 'absolute', left: '-8%', top: '-8%', width: '116%', height: '116%', ...layerStyle(backgroundDepth) }
              : { position: 'absolute', inset: 0, ...style };
            return (
              <div key={index} style={boxStyle}>
                <div
                  style={{
                    position: 'absolute',
                    left: layer.x * width - h * 0.5 + (fixedCutouts ? width * 0.08 : 0),
                    bottom: -height * 0.02 + (fixedCutouts ? height * 0.08 : 0),
                    width: h,
                    height: h,
                    // Feathered edges, then a soft shadow, so a cut-out sits in the picture instead of looking pasted on.
                    filter: `url(#${featherId}) drop-shadow(0 18px 28px rgba(0,0,0,0.45))`,
                  }}
                >
                  {picture(layer.assetId, layer.name, false)}
                </div>
              </div>
            );
          })}
        </div>
        {shot.fog ? <Haze t={t} width={width} height={height} /> : null}
        {shot.dust ? <Dust t={t} width={width} height={height} push={motion.zoom} seedBase={element.id.length * 3.7} /> : null}
      </div>
      {shot.leak ? <LightLeak t={t} /> : null}
      {shot.sweep ? <LightSweep t={t} start={element.enterAt + 0.5} width={width} height={height} /> : null}
      {backdropIn > 0.001 ? <div style={{ position: 'absolute', inset: 0, background: 'rgba(8,9,10,0.5)', opacity: backdropIn, pointerEvents: 'none' }} /> : null}
      {/* Vignette, then grain over everything (a map shot stays clean: no vignette). */}
      {shot.layout === 'map' ? null : (
        <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 46%, rgba(0,0,0,0) 48%, rgba(0,0,0,0.52) 100%)', pointerEvents: 'none' }} />
      )}
      {shot.grain ? <Grain frame={frame} width={width} height={height} id={element.id} /> : null}
      {fx.black > 0.001 ? <div style={{ position: 'absolute', inset: 0, background: '#000', opacity: fx.black }} /> : null}
      {fx.flash > 0.001 ? <div style={{ position: 'absolute', inset: 0, background: '#FFF8EC', mixBlendMode: 'screen', opacity: fx.flash }} /> : null}
      <FilmBurn amount={fx.burn} seed={element.id.length + element.enterAt} />
      {shot.caption ? (
        <div
          style={{
            position: 'absolute',
            left: width * 0.06,
            bottom: height * 0.09,
            display: 'flex',
            alignItems: 'center',
            gap: 18,
            opacity: captionIn,
            transform: `translateX(${((1 - captionIn) * -18).toFixed(1)}px)`,
          }}
        >
          <div style={{ fontFamily: 'var(--font-body)', fontWeight: 600, fontSize: 34, color: '#F4F1EA', letterSpacing: 0.4, textShadow: '0 2px 12px rgba(0,0,0,0.5)' }}><RichText text={shot.caption} palette={palette} size={34} seed={`${element.id}-c`} progress={captionIn} onDark /></div>
        </div>
      ) : null}
    </div>
  );
};

/** A red pen X over any element that is crossed out (portrait cards draw their own over the photo). */
const CrossOverlay: React.FC<{ element: MotionElement; t: number; palette: MotionPalette }> = ({ element, t, palette }) => {
  const progress = progressFrom(element.crossAt, t, 0.55);
  const { view, width: frameWidth, height: frameHeight, fade } = React.useContext(CameraContext);
  if (progress <= 0 || element.kind === 'person') return null;
  const box = elementBox(element);
  const w = box.x1 - box.x0;
  const h = box.y1 - box.y0;
  return (
    <div
      style={{
        position: 'absolute',
        left: frameWidth / 2 + (box.x0 - view.x) * view.zoom,
        top: frameHeight / 2 + (box.y0 - view.y) * view.zoom,
        width: w,
        height: h,
        transformOrigin: '0 0',
        transform: `scale(${view.zoom})`,
        opacity: fade,
      }}
    >
      <PenCross width={w} height={h} color={palette.pen} progress={progress} />
    </div>
  );
};

/**
 * "Make room" moves (push back, push up, slide left/right), eased in one after another about the
 * frame centre. Returns null when the element has none under way.
 */
const moveStyle = (element: MotionElement, t: number): React.CSSProperties | null => {
  if (!element.moves?.length) return null;
  const parts: string[] = [];
  let opacity = 1;
  let blur = 0;
  for (const move of element.moves) {
    const p = smooth(progressFrom(move.at, t, 0.95));
    if (p <= 0) continue;
    // Later moves wrap the earlier ones, so they are written first.
    parts.unshift(`translate(${(move.dx * p).toFixed(2)}px, ${(move.dy * p).toFixed(2)}px) scale(${(1 + (move.scale - 1) * p).toFixed(4)})`);
    opacity *= 1 - (1 - move.fade) * p;
    blur += move.blur * p;
  }
  if (!parts.length) return null;
  return { position: 'absolute', inset: 0, transform: parts.join(' '), transformOrigin: '50% 50%', opacity, filter: blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : undefined };
};

/** The CSS variables the scene's text reads its faces from. */
const fontVars = (typography: { display: string; body: string; mono: string }): React.CSSProperties =>
  ({ '--font-display': typography.display, '--font-body': typography.body, '--font-accent': typography.mono }) as React.CSSProperties;

/** An element's own fonts: one face for every role ("| font bebas"), or a whole pair ("fonts impact/poppins"). */
const elementFontVars = (element: MotionElement): React.CSSProperties | null => {
  if (element.fontFace) {
    const stack = fontFace(element.fontFace).stack;
    return fontVars({ display: stack, body: stack, mono: stack });
  }
  if (element.fontPair) {
    const stacks = pairStacks(fontPair(element.fontPair));
    return fontVars({ display: stacks.display, body: stacks.body, mono: stacks.accent });
  }
  return null;
};

const SceneLayer: React.FC<{ project: MotionProject; t: number; clipSeconds: number; view: CameraView; fade: number }> = ({ project, t, clipSeconds, view, fade }) => {
  const { palette } = project.content;
  // Letterbox bars sit over everything in the frame, whatever order the beats came in.
  const elements = React.useMemo(() => {
    const all = project.content.elements;
    const bars = all.filter((element) => element.parallax?.layout === 'letterbox');
    return bars.length ? [...all.filter((element) => element.parallax?.layout !== 'letterbox'), ...bars] : all;
  }, [project.content.elements]);
  const { width, height } = project.canvas;
  return (
    <CameraContext.Provider value={{ view, width, height, fade }}>
      {elements.map((element) => {
        const state = elementStateAt(element, t, clipSeconds);
        if (state.hidden) return null;
        const node = ((): React.ReactNode => {
        switch (element.kind) {
          case 'image':
            return <ImageElement key={element.id} element={element} state={state} assets={project.assets} palette={palette} />;
          case 'text':
            return <TextElement key={element.id} element={element} state={state} palette={palette} />;
          case 'stat':
            return <StatElement key={element.id} element={element} state={state} assets={project.assets} palette={palette} />;
          case 'meter':
            return <MeterElement key={element.id} element={element} state={state} assets={project.assets} palette={palette} />;
          case 'flag':
            return <FlagElement key={element.id} element={element} state={state} palette={palette} />;
          case 'pulse':
            return <PulseElement key={element.id} element={element} state={state} elements={elements} palette={palette} />;
          case 'shape':
            return <ShapeElement key={element.id} element={element} state={state} palette={palette} />;
          case 'arrow':
          case 'flow':
          case 'line':
            return <LineElement key={element.id} element={element} state={state} elements={elements} palette={palette} width={width} height={height} />;
          case 'country':
            return <CountryElement key={element.id} element={element} state={state} palette={palette} />;
          case 'compare':
            return <CompareElement key={element.id} element={element} state={state} width={width} height={height} />;
          case 'hexagon':
            return <HexagonElement key={element.id} element={element} state={state} assets={project.assets} width={width} height={height} />;
          case 'branches':
            return <BranchesElement key={element.id} element={element} state={state} elements={elements} palette={palette} />;
          case 'person':
            return <PersonElement key={element.id} element={element} state={state} assets={project.assets} palette={palette} />;
          case 'balance':
            return <BalanceElement key={element.id} element={element} state={state} assets={project.assets} palette={palette} />;
          case 'chain':
            return <ChainElement key={element.id} element={element} state={state} palette={palette} />;
          case 'node':
            return <NodeElement key={element.id} element={element} state={state} assets={project.assets} palette={palette} />;
          case 'wire':
            return <WireElement key={element.id} element={element} state={state} elements={elements} palette={palette} width={width} height={height} />;
          case 'tray':
            return <TrayElement key={element.id} element={element} state={state} palette={palette} />;
          case 'grid':
            return <GridElement key={element.id} element={element} state={state} assets={project.assets} palette={palette} />;
          case 'parallax':
            return <ParallaxElement key={element.id} element={element} state={state} assets={project.assets} palette={palette} />;
          case 'stack':
            return <StackElement key={element.id} element={element} state={state} elements={elements} palette={palette} />;
          default:
            return null;
        }
        })();
        const fonts = elementFontVars(element);
        // display: contents keeps layout untouched while the font variables pass down.
        const styled = fonts ? (
          <div key={element.id} style={{ display: 'contents', ...fonts }}>
            {node}
          </div>
        ) : (
          node
        );
        const moved = moveStyle(element, t);
        const placed = moved ? (
          <div key={`${element.id}-move`} style={moved}>
            {styled}
          </div>
        ) : (
          styled
        );
        // A pinned note ignores the camera, so it stays put while the board glides past.
        return element.pinned ? (
          <CameraContext.Provider key={`${element.id}-pin`} value={{ view: { x: width / 2, y: height / 2, zoom: 1 }, width, height, fade }}>
            {placed}
          </CameraContext.Provider>
        ) : (
          placed
        );
      })}
      {elements.map((element) =>
        element.crossAt !== null && element.crossAt !== undefined && !elementStateAt(element, t, clipSeconds).hidden ? (
          <div key={`${element.id}-cross`} style={moveStyle(element, t) ?? { display: 'contents' }}>
            <CrossOverlay element={element} t={t} palette={palette} />
          </div>
        ) : null,
      )}
      {elements.map((element) =>
        element.stampAt !== null && element.stampAt !== undefined && !elementStateAt(element, t, clipSeconds).hidden ? (
          <div key={`${element.id}-stamp`} style={moveStyle(element, t) ?? { display: 'contents' }}>
            <StampOverlay element={element} t={t} palette={palette} />
          </div>
        ) : null,
      )}
    </CameraContext.Provider>
  );
};

export const MotionView: React.FC<{ project: MotionProject }> = ({ project }) => {
  const frame = useCurrentFrame();
  const { canvas, content, animation, background } = project;
  const fps = canvas.fps;
  const t = frame / fps;
  const clipSeconds = canvas.durationInFrames / fps;
  const sceneBackground = background.color ?? '#F4F3F0';
  const tone = isDarkColor(sceneBackground) ? 'dark' : 'light';
  const camera = cameraAt(content, t, clipSeconds, canvas.width, canvas.height);
  const fadeIn = animation.fadeIn > 0 ? Math.min(1, t / animation.fadeIn) : 1;
  const fadeOut = animation.fadeOut > 0 ? Math.min(1, (clipSeconds - t) / animation.fadeOut) : 1;
  const sceneOpacity = Math.max(0, Math.min(fadeIn, fadeOut));
  // Maps stay clean: while a map fills the frame the film grain, flicker, specks and vignette step aside
  // (easing out and back in with the map's own cut), so the map reads crisp and flat.
  const mapCover = content.palette.look === 'edit'
    ? Math.max(
        0,
        ...content.elements
          .filter((element) => element.parallax?.layout === 'map')
          .map((element) => {
            const state = elementStateAt(element, t, clipSeconds);
            return state.hidden ? 0 : Math.max(0, Math.min(1, state.opacity));
          }),
      )
    : 0;

  return (
    <AbsoluteFill style={{ backgroundColor: sceneBackground, overflow: 'hidden', ...fontVars(project.theme.typography), fontSynthesis: 'style' }}>
      <BackgroundLayer settings={background} width={canvas.width} height={canvas.height} parts={['paper', 'texture', 'particles']} tone={tone} />
      {content.echo.enabled && content.echo.opacity > 0 ? (
        <AbsoluteFill
          style={{
            opacity: content.echo.opacity * sceneOpacity,
            filter: `blur(${content.echo.blur}px) grayscale(0.4)`,
            transform: `scale(${content.echo.scale})`,
            transformOrigin: '50% 50%',
            mixBlendMode: 'multiply',
          }}
        >
          <SceneLayer project={project} t={t} clipSeconds={clipSeconds} view={camera} fade={1} />
        </AbsoluteFill>
      ) : null}
      <EditTypeContext.Provider value={project.theme.typography}>
        <SceneLayer project={project} t={t} clipSeconds={clipSeconds} view={camera} fade={sceneOpacity} />
      </EditTypeContext.Provider>
      {mapCover < 0.999 ? (
        <div style={{ position: 'absolute', inset: 0, opacity: 1 - mapCover, pointerEvents: 'none' }}>
          <BackgroundLayer settings={background} width={canvas.width} height={canvas.height} parts={['vignette']} tone={tone} />
          {content.palette.look === 'edit' ? <FilmTexture t={t} width={canvas.width} height={canvas.height} /> : null}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

export const MotionScene: React.FC<{ project: MotionProject; mediaOrigin?: string }> = ({ project, mediaOrigin }) => {
  // Checked once per project: checking on every frame also handed every scene a fresh copy of the
  // project each frame, so maps and labels worked everything out again from scratch on every frame.
  const parsed = React.useMemo(() => parseProject(project), [project]);
  if (!parsed.ok || parsed.project.compositionType !== 'motion') {
    throw new Error(`This motion graphics project does not match the project schema: ${parsed.ok ? 'wrong type' : parsed.problems.join('; ')}`);
  }
  return (
    <MediaOriginContext.Provider value={mediaOrigin ?? null}>
      <MotionView project={parsed.project} />
    </MediaOriginContext.Provider>
  );
};
