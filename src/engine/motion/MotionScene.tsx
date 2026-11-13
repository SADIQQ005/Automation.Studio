import React from 'react';
import { geoMercator, geoPath } from 'd3';
import { AbsoluteFill, Img, useCurrentFrame } from 'remotion';
import type { AssetRef, MotionElement, MotionPalette, MotionProject } from '../../core/types';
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
import { MONO_FONT_STACK, SANS_FONT_STACK } from '../../core/fonts';
import { CONDENSED_FONT_STACK } from '../../core/text/counter';
import { DEFAULT_ICON_COLORS, iconDataUrl, isBuiltInIcon, type IconColors } from '../../core/motion/icons';
import { bracePath, quadAtDistance, quadLength } from '../../core/motion/marks';
import { findFlag, flagMarkup } from '../../core/infographic/flags';
import { countryById, findCountry } from '../../core/map/data';
import { mainPolygonsLonLat } from '../../core/map/story';
import { filledSegments, formatMeterValue, gaugeDash, meterFraction } from '../../core/infographic/meters';

const FONTS: Record<MotionElement['font'], string> = {
  sans: SANS_FONT_STACK,
  serif: SANS_FONT_STACK,
  condensed: CONDENSED_FONT_STACK,
  mono: MONO_FONT_STACK,
};

/** The colours built-in icons are drawn in, taken from the scene so they always match. */
const iconColors = (palette: MotionPalette, tint?: string | null): IconColors =>
  palette.look === 'clean'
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
  <span style={{ position: 'relative', display: 'inline-block', padding: `0 ${size * 0.2}px` }}>
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      style={{
        position: 'absolute',
        left: 0,
        top: '8%',
        width: '100%',
        height: '90%',
        overflow: 'visible',
        clipPath: `inset(-10% ${((1 - clamp01(progress)) * 100).toFixed(2)}% -10% -2%)`,
      }}
    >
      <rect x="0" y="8" width="100" height="84" rx="2" fill={color} />
    </svg>
    <span style={{ position: 'relative' }}>{children}</span>
  </span>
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
  return (
  <div
    style={{
      position: 'absolute',
      left,
      top,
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

const ImageElement: React.FC<{ element: MotionElement; state: ElementState; assets: AssetRef[]; palette: MotionPalette }> = ({
  element,
  state,
  assets,
  palette,
}) => {
  const src = assetSource(assets, element.assetId, palette, element.color);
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
            fontFamily: SANS_FONT_STACK,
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
  const base: React.CSSProperties = {
    fontFamily: font,
    fontSize: element.fontSize,
    fontWeight: element.fontWeight,
    letterSpacing: element.letterSpacing,
    textTransform: element.uppercase ? 'uppercase' : undefined,
    textAlign: element.align,
    lineHeight: 1.18,
    whiteSpace: 'pre-wrap',
  };

  if (element.textStyle === 'tag') {
    return (
      <Frame element={element} state={state} height="auto">
        <span
          style={{
            ...base,
            display: 'inline-block',
            background: element.fill ?? palette.accent,
            color: element.color ?? palette.onAccent,
            padding: `${element.fontSize * 0.22}px ${element.fontSize * 0.42}px ${element.fontSize * 0.18}px`,
            maxWidth: element.width,
          }}
        >
          {text}
        </span>
      </Frame>
    );
  }

  if (element.textStyle === 'box') {
    // A solid label box: white capitals on the scene's main colour.
    return (
      <Frame element={element} state={state} height="auto">
        <div
          style={{
            ...base,
            fontFamily: FONTS[element.font],
            background: element.fill ?? palette.accent,
            color: element.color ?? palette.onAccent,
            padding: `${element.fontSize * 0.34}px ${element.fontSize * 0.62}px ${element.fontSize * 0.3}px`,
            // The story breaks the lines evenly; the box keeps them as written.
            whiteSpace: 'pre',
            lineHeight: 1.16,
            textAlign: 'center',
          }}
        >
          {text}
        </div>
      </Frame>
    );
  }

  if (element.textStyle === 'mono') {
    // Typewritten words; the full text stays in place, invisible, so lines never jump while typing.
    return (
      <Frame element={element} state={state} height="auto">
        <div style={{ ...base, fontFamily: MONO_FONT_STACK, color, maxWidth: element.width, position: 'relative', lineHeight: 1.22 }}>
          <span style={{ opacity: 0 }}>{element.text}</span>
          <span style={{ position: 'absolute', left: 0, right: 0, top: 0 }}>{text}</span>
        </div>
      </Frame>
    );
  }

  if (element.textStyle === 'label') {
    return (
      <Frame element={element} state={state} height="auto">
        <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: element.align === 'center' ? 'center' : element.align === 'right' ? 'flex-end' : 'flex-start', maxWidth: element.width }}>
          <span style={{ ...base, color }}>{text}</span>
          <span
            style={{
              display: 'block',
              marginTop: element.fontSize * 0.35,
              height: Math.max(2, element.fontSize * 0.08),
              width: `${Math.max(0, Math.min(1, state.wipe)) * 100}%`,
              minWidth: element.fontSize * 3,
              background: element.fill ?? palette.accent,
            }}
          />
        </div>
      </Frame>
    );
  }

  if (element.textStyle === 'caption') {
    return (
      <Frame element={element} state={state} height="auto">
        <div
          style={{
            width: element.width,
            background: element.fill ?? palette.card,
            border: `1px solid ${palette.muted}33`,
            boxShadow: 'none',
            padding: `${element.fontSize * 0.45}px ${element.fontSize * 0.6}px`,
            textAlign: element.align,
          }}
        >
          <div style={{ ...base, color, fontFamily: FONTS[element.font] }}>{text}</div>
          {element.subtext ? (
            <div style={{ fontFamily: font, fontSize: element.fontSize * 0.72, color: palette.muted, marginTop: element.fontSize * 0.25, lineHeight: 1.3, whiteSpace: 'pre-wrap' }}>
              {element.subtext}
            </div>
          ) : null}
        </div>
      </Frame>
    );
  }

  if (element.textStyle === 'number') {
    return (
      <Frame element={element} state={state} height="auto">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: element.align === 'center' ? 'center' : element.align === 'right' ? 'flex-end' : 'flex-start', maxWidth: element.width }}>
          <span style={{ ...base, color: element.color ?? palette.accent, fontFamily: FONTS[element.font === 'sans' ? 'condensed' : element.font] }}>{text}</span>
          {element.subtext ? (
            <span style={{ fontFamily: SANS_FONT_STACK, fontSize: element.fontSize * 0.42, fontWeight: 500, color: palette.ink, textAlign: element.align, marginTop: element.fontSize * 0.1 }}>
              {element.subtext}
            </span>
          ) : null}
        </div>
      </Frame>
    );
  }

  const blockAlign = element.align === 'center' ? 'center' : element.align === 'right' ? 'flex-end' : 'flex-start';
  const serifFont = font;

  if (element.textStyle === 'highlight' || element.textStyle === 'underline') {
    const Mark = element.textStyle === 'highlight' ? Highlighted : Underlined;
    const markColor = element.fill ?? (element.textStyle === 'highlight' ? palette.highlight : palette.pen);
    return (
      <Frame element={element} state={state} height="auto">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: blockAlign, gap: element.fontSize * 0.28, maxWidth: element.width }}>
          {lines(text).map((line, index) => (
            <Mark key={index} color={markColor} progress={clamp01(state.mark * 1.15 - index * 0.15)} seed={`${element.id}-${index}`} size={element.fontSize}>
              <span style={{ ...base, fontFamily: serifFont, color, whiteSpace: 'pre' }}>{line || ' '}</span>
            </Mark>
          ))}
          {element.subtext ? (
            <span style={{ fontFamily: SANS_FONT_STACK, fontStyle: 'italic', fontSize: element.fontSize * 0.68, color: palette.pen, textAlign: element.align, marginTop: element.fontSize * 0.1 }}>
              {element.subtext}
            </span>
          ) : null}
        </div>
      </Frame>
    );
  }

  if (element.textStyle === 'smallcaps' || element.textStyle === 'kicker') {
    const kicker = element.textStyle === 'kicker';
    return (
      <Frame element={element} state={state} height="auto">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: blockAlign, maxWidth: element.width }}>
          <span
            style={{
              ...base,
              fontFamily: serifFont,
              fontVariantCaps: 'all-small-caps',
              letterSpacing: `${(0.06 + element.letterSpacing / 100).toFixed(3)}em`,
              textTransform: undefined,
              color: element.color ?? (kicker ? palette.pen : palette.ink),
            }}
          >
            {text}
          </span>
          {element.subtext ? (
            <span style={{ fontFamily: SANS_FONT_STACK, fontSize: element.fontSize * 0.76, color: palette.muted, textAlign: element.align, lineHeight: 1.25, whiteSpace: 'pre-wrap' }}>
              {element.subtext}
            </span>
          ) : null}
        </div>
      </Frame>
    );
  }

  if (element.textStyle === 'note' || element.textStyle === 'footnote' || element.textStyle === 'section') {
    const style: React.CSSProperties =
      element.textStyle === 'note'
        ? { fontFamily: SANS_FONT_STACK, fontStyle: 'italic', fontWeight: Math.min(element.fontWeight, 500), color: element.color ?? palette.pen, lineHeight: 1.15 }
        : element.textStyle === 'section'
          ? { fontFamily: SANS_FONT_STACK, fontWeight: 700, color: element.color ?? palette.pen, lineHeight: 1 }
          : { fontFamily: SANS_FONT_STACK, fontWeight: 400, color: element.color ?? palette.muted };
    return (
      <Frame element={element} state={state} height="auto">
        <div style={{ ...base, ...style, maxWidth: element.width }}>{text}</div>
      </Frame>
    );
  }

  if (element.textStyle === 'callout') {
    const badge = element.fontSize * 1.2;
    return (
      <Frame element={element} state={state} height="auto">
        <div style={{ display: 'flex', alignItems: 'center', gap: element.fontSize * 0.4, maxWidth: element.width }}>
          <span
            style={{
              flexShrink: 0,
              width: badge,
              height: badge,
              borderRadius: '50%',
              background: element.fill ?? palette.pen,
              color: palette.onAccent,
              fontFamily: SANS_FONT_STACK,
              fontWeight: 700,
              fontSize: element.fontSize * 0.72,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transform: `scale(${(0.4 + 0.6 * clamp01(state.mark * 1.4)).toFixed(3)})`,
            }}
          >
            {element.note || '1'}
          </span>
          <span style={{ ...base, fontFamily: serifFont, color, textAlign: 'left' }}>{text}</span>
        </div>
      </Frame>
    );
  }

  if (element.textStyle === 'ledger') {
    return (
      <Frame element={element} state={state} height="auto">
        <div style={{ display: 'flex', alignItems: 'baseline', gap: element.fontSize * 0.3, maxWidth: element.width, justifyContent: blockAlign }}>
          {/* A plain figure: no rules under it. */}
          <span style={{ ...base, fontFamily: serifFont, color, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', letterSpacing: -element.fontSize * 0.02, flexShrink: 0 }}>{text}</span>
          {element.subtext ? (
            <span style={{ fontFamily: SANS_FONT_STACK, fontStyle: 'italic', fontSize: element.fontSize * 0.31, color: palette.pen, opacity: clamp01(state.mark * 1.5), whiteSpace: 'nowrap' }}>
              ← {element.subtext}
            </span>
          ) : null}
        </div>
      </Frame>
    );
  }

  return (
    <Frame element={element} state={state} height="auto">
      <div style={{ ...base, color, maxWidth: element.width, fontFamily: element.textStyle === 'heading' && element.font === 'sans' ? SANS_FONT_STACK : font }}>
        {lines(text).map((line, index) => (
          <div key={index}>
            {line
              ? markedParts(line).map((part, partIndex) =>
                  part.marked ? (
                    <Underlined key={partIndex} color={palette.pen} progress={state.mark} seed={`${element.id}-${index}-${partIndex}`} size={element.fontSize}>
                      {part.text}
                    </Underlined>
                  ) : (
                    <React.Fragment key={partIndex}>{part.text}</React.Fragment>
                  ),
                )
              : ' '}
          </div>
        ))}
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
            <span style={{ fontFamily: SANS_FONT_STACK, fontSize: element.fontSize * 0.42, fontWeight: 500, color: palette.ink, lineHeight: 1.2, marginTop: element.fontSize * 0.14, whiteSpace: 'pre-wrap' }}>
              {element.subtext}
            </span>
          ) : null}
          {element.note ? (
            <>
              <span style={{ height: 1.5, background: `${palette.muted}55`, margin: `${element.fontSize * 0.2}px 0 ${element.fontSize * 0.12}px` }} />
              <span style={{ fontFamily: SANS_FONT_STACK, fontSize: element.fontSize * 0.26, color: palette.muted }}>{element.note}</span>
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
              <span style={{ fontFamily: SANS_FONT_STACK, fontSize: labelSize, fontWeight: 600, color: palette.ink, lineHeight: 1.1, maxWidth: size * 0.7 }}>
                {element.text}
              </span>
            ) : null}
            {element.subtext ? (
              <span style={{ fontFamily: SANS_FONT_STACK, fontSize: noteSize, color: palette.muted, lineHeight: 1.1, maxWidth: size * 0.7 }}>{element.subtext}</span>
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
                  fontFamily: SANS_FONT_STACK,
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
            <div style={{ fontFamily: SANS_FONT_STACK, fontSize: noteSize, color: palette.muted, textAlign: 'right', maxWidth: element.width * 0.38, lineHeight: 1.2 }}>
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
          <div style={{ fontFamily: SANS_FONT_STACK, fontSize: noteSize, color: palette.muted, lineHeight: 1.25 }}>{element.note}</div>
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
              <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: palette.muted, fontFamily: SANS_FONT_STACK, fontSize: flagHeight * 0.22 }}>
                Flag
              </div>
            )}
          </div>
        </div>
        {element.text ? (
          <span style={{ fontFamily: SANS_FONT_STACK, fontSize: element.fontSize, fontWeight: element.fontWeight, color: element.color ?? palette.ink, lineHeight: 1.1, textAlign: element.align }}>
            {element.text}
          </span>
        ) : null}
        {element.subtext ? (
          <span style={{ fontFamily: SANS_FONT_STACK, fontSize: element.fontSize * 0.6, fontWeight: 500, color: palette.muted, lineHeight: 1.2, textAlign: element.align }}>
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
        <g mask={`url(#${maskId})`}>
          <path d={shaft} fill="none" stroke={railColor} strokeWidth={bar} strokeLinecap="butt" />
          <path d={shaft} fill="none" stroke="#FFFFFF" strokeWidth={bar * 0.32} strokeDasharray={`${bar * 1.3} ${bar * 0.9}`} opacity={0.9} />
        </g>
        {element.carry && state.since > carryAt ? (
          <g transform={`translate(${doc.x - docW / 2} ${doc.y - docH / 2})`} opacity={clamp01((state.since - carryAt) / 0.3)}>
            <rect x={0} y={0} width={docW} height={docH} fill="#FBF6EC" stroke={palette.pen} strokeWidth={2} />
            <rect x={5} y={5} width={docW - 10} height={docH - 10} fill="none" stroke={`${palette.pen}88`} strokeWidth={1} />
            <text x={docW / 2} y={28} textAnchor="middle" fontFamily={CONDENSED_FONT_STACK} fontSize={Math.min(17, (docW - 22) / Math.max(1, element.carry.length * 0.7))} fontWeight={700} fill={palette.pen} letterSpacing={0.3}>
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
    return { d: path(feature as never) ?? '', centre };
  }, [element.countryId, element.width, element.height]);
  const t = sceneSecond(element, state);
  const dim = dimAmount(element, t);
  return (
    <WorldBox element={element} state={{ ...state, opacity: state.opacity }} dim={dim}>
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${state.scale})`, transformOrigin: '50% 50%' }}>
        {shape ? (
          <svg width={element.width} height={element.height} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
            <path d={shape.d} fill={element.fill ?? palette.accent} />
          </svg>
        ) : (
          <div style={{ position: 'absolute', inset: 0, border: `3px dashed ${palette.muted}`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: palette.muted, fontFamily: SANS_FONT_STACK, fontSize: 26 }}>
            no map shape for “{element.countryId}”
          </div>
        )}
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
const PersonElement: React.FC<{ element: MotionElement; state: ElementState; assets: AssetRef[]; palette: MotionPalette }> = ({ element, state, assets, palette }) => {
  const t = sceneSecond(element, state);
  const dim = dimAmount(element, t);
  const cross = progressFrom(element.crossAt, t, 0.55);
  const src = assetSource(assets, element.assetId, palette);
  const w = element.width;
  const photoH = Math.round(w * 1.25);
  const band = Math.round(w * 0.36);
  const words = element.text.trim().split(/\s+/);
  const last = words.length > 1 ? words[words.length - 1] : words[0] ?? '';
  const first = words.length > 1 ? words.slice(0, -1).join(' ') : '';
  const [from, to] = dateLines(element.subtext);
  const navy = palette.deep ?? palette.ink;
  const radius = Math.round(w * 0.035);
  return (
    <WorldBox element={element} state={state} dim={dim}>
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: w,
          transform: `scale(${state.scale})`,
          transformOrigin: '50% 50%',
          borderRadius: radius,
          overflow: 'hidden',
          boxShadow: `0 ${w * 0.02}px ${w * 0.06}px rgba(30,34,48,0.22)`,
          background: palette.card,
        }}
      >
        <div style={{ position: 'relative', width: w, height: photoH, background: '#C9CDD3', overflow: 'hidden' }}>
          {src ? (
            <Img src={src} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 22%' }} />
          ) : (
            <svg width={w} height={photoH} viewBox="0 0 100 125" preserveAspectRatio="xMidYMid slice">
              <rect width="100" height="125" fill="#C9CDD3" />
              <circle cx="50" cy="48" r="20" fill="#AEB4BD" />
              <path d="M10 125 C14 90 32 78 50 78 C68 78 86 90 90 125Z" fill="#AEB4BD" />
              <text x="50" y="118" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="6" fill="#6E747D">picture needed</text>
            </svg>
          )}
          <PenCross width={w} height={photoH} color={palette.pen} progress={cross} />
        </div>
        <div style={{ height: band, background: navy, color: '#FFFFFF', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', lineHeight: 1.08, fontFamily: SANS_FONT_STACK }}>
          {first ? <div style={{ fontSize: w * 0.085, fontWeight: 400, opacity: 0.92 }}>{first}</div> : null}
          <div style={{ fontSize: w * 0.105, fontWeight: 700 }}>{last}</div>
        </div>
        {element.subtext ? (
          <div style={{ padding: `${w * 0.045}px ${w * 0.04}px ${w * 0.05}px`, background: '#F2F0EB', borderTop: `1px solid ${palette.muted}33`, textAlign: 'center', fontFamily: SANS_FONT_STACK, color: navy, lineHeight: 1.25 }}>
            {from ? <div style={{ fontSize: w * 0.078, fontWeight: 500 }}>{from}</div> : null}
            <div style={{ fontSize: w * 0.086, fontWeight: 700 }}>{to}</div>
          </div>
        ) : null}
      </div>
    </WorldBox>
  );
};

/** Height of a portrait card for its width (photo, name band and date tab). */
export const personCardHeight = (width: number, hasDates: boolean) => Math.round(width * 1.25 + width * 0.36 + (hasDates ? width * 0.27 : 0));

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
        const chars = Array.from(item.text);
        const shown = chars.slice(0, Math.floor(chars.length * typed)).join('');
        const joiner = index > 0 ? smooth(progressFrom(at - 0.35, t, 0.35)) : 0;
        const previous = blocks[index - 1];
        return (
          <React.Fragment key={index}>
            {index > 0 && previous ? (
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
                color: element.color ?? palette.ink,
                whiteSpace: 'pre',
                opacity: typed > 0 ? 1 : 0,
              }}
            >
              {/* The full text, invisible, keeps every line where it will end up while typing. */}
              <span style={{ position: 'absolute', left: 0, right: 0, top: 0, opacity: 0 }}>{item.text}</span>
              <span>{shown}</span>
            </div>
          </React.Fragment>
        );
      })}
    </WorldBox>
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

const SceneLayer: React.FC<{ project: MotionProject; t: number; clipSeconds: number; view: CameraView; fade: number }> = ({ project, t, clipSeconds, view, fade }) => {
  const { elements, palette } = project.content;
  const { width, height } = project.canvas;
  return (
    <CameraContext.Provider value={{ view, width, height, fade }}>
      {elements.map((element) => {
        const state = elementStateAt(element, t, clipSeconds);
        if (state.hidden) return null;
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
          case 'branches':
            return <BranchesElement key={element.id} element={element} state={state} elements={elements} palette={palette} />;
          case 'person':
            return <PersonElement key={element.id} element={element} state={state} assets={project.assets} palette={palette} />;
          case 'chain':
            return <ChainElement key={element.id} element={element} state={state} palette={palette} />;
          default:
            return null;
        }
      })}
      {elements.map((element) =>
        element.crossAt !== null && element.crossAt !== undefined && !elementStateAt(element, t, clipSeconds).hidden ? (
          <CrossOverlay key={`${element.id}-cross`} element={element} t={t} palette={palette} />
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

  return (
    <AbsoluteFill style={{ backgroundColor: sceneBackground, overflow: 'hidden' }}>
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
      <SceneLayer project={project} t={t} clipSeconds={clipSeconds} view={camera} fade={sceneOpacity} />
      <BackgroundLayer settings={background} width={canvas.width} height={canvas.height} parts={['vignette']} tone={tone} />
    </AbsoluteFill>
  );
};

export const MotionScene: React.FC<{ project: MotionProject }> = ({ project }) => {
  const parsed = parseProject(project);
  if (!parsed.ok || parsed.project.compositionType !== 'motion') {
    throw new Error(`This motion graphics project does not match the project schema: ${parsed.ok ? 'wrong type' : parsed.problems.join('; ')}`);
  }
  return <MotionView project={parsed.project} />;
};
