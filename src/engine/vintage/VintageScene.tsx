import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Freeze,
  Img,
  OffthreadVideo,
  getRemotionEnvironment,
  useCurrentFrame,
} from 'remotion';
import type { VintageProject, VintageText } from '../../core/types';
import { parseVintage } from '../../core/schema';
import { clamp } from '../../core/animation';
import {
  blackOverlayAt,
  dustAt,
  edgeMaskStyle,
  textOpacityAt,
  filmFrameAt,
  flickerAt,
  mediaRect,
  pictureArea,
  pictureFilter,
  scratchesAt,
  vignetteStyle,
  weaveAt,
  zoomAt,
} from '../../core/vintage/effects';
import { validateVintage, vintageAsset, vintageVideoFrames } from '../../core/vintage/validate';
import { mediaUrl } from '../../core/vintage/media';
import { defaultVintageFocusBox, defaultVintageSourceLabel, defaultVintageTvFrame, defaultVintageWatermark } from '../../core/vintage/defaults';
import { watermarkAsset } from '../../core/map/badges';
import type { VintageFocusBox } from '../../core/types';

const SERIF = '"Source Serif 4 Variable", "Source Serif 4", Georgia, "Times New Roman", serif';
const SANS = '"Inter Variable", Inter, system-ui, sans-serif';

/** The retro title: one or two lines in the old intertitle manner, with optional rules or a double frame. */
const VintageTitle: React.FC<{ text: VintageText; width: number; height: number; opacity: number }> = ({
  text,
  width,
  height,
  opacity,
}) => {
  if (opacity <= 0.001 || (text.text.trim() === '' && text.subtext.trim() === '')) return null;
  const font = text.font === 'serif' ? SERIF : SANS;
  const shadow = '0 0 10px rgba(0,0,0,0.65), 0 2px 3px rgba(0,0,0,0.5)';
  const lineStyle: React.CSSProperties = {
    flex: '0 0 auto',
    width: Math.min(width * 0.18, text.size * 3.2),
    height: Math.max(1, text.size * 0.035),
    backgroundColor: text.color,
    boxShadow: shadow,
  };
  const rule = (
    <div style={{ display: 'flex', alignItems: 'center', gap: text.size * 0.3 }}>
      <div style={lineStyle} />
      <div
        style={{
          width: text.size * 0.16,
          height: text.size * 0.16,
          backgroundColor: text.color,
          transform: 'rotate(45deg)',
          boxShadow: shadow,
        }}
      />
      <div style={lineStyle} />
    </div>
  );
  const lines = (
    <>
      {text.text.trim() ? (
        <div
          style={{
            fontSize: text.size,
            fontWeight: 600,
            lineHeight: 1.1,
            letterSpacing: `${text.letterSpacing}em`,
            textTransform: text.uppercase ? 'uppercase' : 'none',
            // Letter spacing adds space after the last letter; balance it so the line stays centred.
            marginRight: `-${text.letterSpacing}em`,
          }}
        >
          {text.text}
        </div>
      ) : null}
      {text.subtext.trim() ? (
        <div
          style={{
            fontSize: text.subSize,
            fontStyle: text.font === 'serif' ? 'italic' : 'normal',
            fontWeight: 400,
            lineHeight: 1.2,
            letterSpacing: `${Math.max(0, text.letterSpacing * 0.6)}em`,
            marginRight: `-${Math.max(0, text.letterSpacing * 0.6)}em`,
            opacity: 0.9,
          }}
        >
          {text.subtext}
        </div>
      ) : null}
    </>
  );
  const backing = Math.max(0, Math.min(1, text.backingOpacity));
  const bandHeight = text.size * 1.25 + (text.subtext.trim() ? text.subSize * 1.4 : 0) + (text.frame === 'none' ? 0 : text.size * 0.9);
  return (
    <>
      {text.backing === 'band' && backing > 0 ? (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            [text.position === 'top' ? 'top' : 'bottom']: Math.max(0, text.margin - text.size * 0.6),
            height: bandHeight + text.size * 1.2,
            background: `linear-gradient(to bottom, rgba(0,0,0,0), rgba(0,0,0,${backing}) 22%, rgba(0,0,0,${backing}) 78%, rgba(0,0,0,0))`,
            opacity,
          }}
        />
      ) : null}
      {text.backing === 'shade' && backing > 0 ? (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            width: Math.min(width * 0.95, Math.max(text.text.length * text.size * 0.9, width * 0.5)),
            transform: 'translateX(-50%)',
            [text.position === 'top' ? 'top' : 'bottom']: Math.max(0, text.margin - text.size * 0.9),
            height: bandHeight + text.size * 1.8,
            background: `radial-gradient(ellipse at center, rgba(0,0,0,${backing}) 0%, rgba(0,0,0,${backing * 0.7}) 40%, rgba(0,0,0,0) 72%)`,
            opacity,
          }}
        />
      ) : null}
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        [text.position === 'top' ? 'top' : 'bottom']: text.margin,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        opacity,
        maxHeight: height,
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: text.size * 0.22,
          color: text.color,
          fontFamily: font,
          textAlign: 'center',
          textShadow: shadow,
          maxWidth: width * 0.86,
          ...(text.frame === 'box'
            ? {
                border: `${Math.max(3, text.size * 0.07)}px double ${text.color}`,
                padding: `${text.size * 0.35}px ${text.size * 0.8}px`,
                boxShadow: `${shadow}, inset ${shadow}`,
              }
            : {}),
        }}
      >
        {text.frame === 'lines' ? rule : null}
        {lines}
        {text.frame === 'lines' ? rule : null}
      </div>
    </div>
    </>
  );
};

/** Where renders reach imported videos when the render server does not say (CLI renders). */
const DEFAULT_MEDIA_ORIGIN = 'http://localhost:3000';

export const VintageScene: React.FC<{ project: VintageProject; mediaOrigin?: string }> = ({
  project,
  mediaOrigin,
}) => {
  const frame = useCurrentFrame();
  const parsed = parseVintage(project);
  if (!parsed.ok) throw new Error(`This vintage clip cannot be rendered: ${parsed.problems.join('; ')}`);
  const issues = validateVintage({
    content: project.content,
    animation: project.animation,
    canvas: project.canvas,
    assets: project.assets,
  });
  const errors = issues.filter((issue) => issue.severity === 'error');
  if (errors.length > 0) {
    throw new Error(`This vintage clip cannot be rendered: ${errors.map((issue) => issue.message).join(' ')}`);
  }

  const { canvas, content, animation } = project;
  const { look } = content;
  const asset = vintageAsset(content, project.assets)!;
  const film = filmFrameAt(frame, canvas.fps, look.filmRate);
  const flicker = flickerAt(film.index, look.flicker);
  const weave = weaveAt(film.index, look.weave);
  const tv = content.tv ?? defaultVintageTvFrame();
  const isTv = content.aspect === 'tv';
  const area = pictureArea(content.aspect, canvas, tv);
  const transition = isTv ? tvTransitionAt(frame, canvas.durationInFrames, animation, tv) : null;
  const local = { x: 0, y: 0, width: area.width, height: area.height };
  const zoom = zoomAt(film.sourceFrame, canvas.durationInFrames, content.zoomStart, content.zoomEnd);
  const rect = mediaRect(
    content.fit,
    local,
    asset.width ?? canvas.width,
    asset.height ?? canvas.height,
    zoom,
    content.focusX,
    content.focusY,
  );
  const scratches = scratchesAt(film.index, look.scratches, area.width, area.height);
  const dust = dustAt(film.index, look.dust, area.width, area.height);
  const black = transition ? transition.black : blackOverlayAt(frame, canvas.durationInFrames, animation);
  const grainId = `vintage-grain-${project.id}`.replace(/[^a-zA-Z0-9_-]/g, '-');
  const dustBlurId = `${grainId}-dust`;

  let source: React.ReactNode;
  if (content.sourceKind === 'video') {
    const isRendering = getRemotionEnvironment().isRendering;
    const origin = mediaOrigin ?? (isRendering ? DEFAULT_MEDIA_ORIGIN : null);
    const src = mediaUrl(asset.relativePath, origin) ?? '';
    const available = vintageVideoFrames(content, canvas.fps) ?? canvas.durationInFrames;
    // Hold the picture for each film frame (judder) and on the last frame once the video runs out.
    const held = Math.min(film.sourceFrame, available - 1);
    const freeze = look.filmRate > 0 || frame >= available;
    source = (
      <>
        <Freeze frame={held} active={freeze}>
          <OffthreadVideo
            src={src}
            trimBefore={Math.round(content.trimStart * canvas.fps)}
            playbackRate={content.playbackRate}
            muted
            style={{ width: '100%', height: '100%', objectFit: 'fill' }}
          />
        </Freeze>
        {content.keepAudio && content.volume > 0 && frame < available ? (
          <Audio
            src={src}
            trimBefore={Math.round(content.trimStart * canvas.fps)}
            playbackRate={content.playbackRate}
            volume={content.volume}
          />
        ) : null}
      </>
    );
  } else {
    source = <Img src={asset.dataUrl ?? ''} style={{ width: '100%', height: '100%', display: 'block' }} />;
  }

  // "Show all" with a blurred fill: the same picture, covering and softly out of focus, behind the whole one.
  const showsGaps = rect.width < local.width - 1 || rect.height < local.height - 1;
  let fill: React.ReactNode = null;
  if (content.fillBehind === 'blur' && showsGaps) {
    const cover = mediaRect('cover', local, asset.width ?? canvas.width, asset.height ?? canvas.height, zoom, content.focusX, content.focusY);
    let copy: React.ReactNode;
    if (content.sourceKind === 'video') {
      const isRendering = getRemotionEnvironment().isRendering;
      const origin = mediaOrigin ?? (isRendering ? DEFAULT_MEDIA_ORIGIN : null);
      const src = mediaUrl(asset.relativePath, origin) ?? '';
      const available = vintageVideoFrames(content, canvas.fps) ?? canvas.durationInFrames;
      copy = (
        <Freeze frame={Math.min(film.sourceFrame, available - 1)} active={look.filmRate > 0 || frame >= available}>
          <OffthreadVideo src={src} trimBefore={Math.round(content.trimStart * canvas.fps)} playbackRate={content.playbackRate} muted style={{ width: '100%', height: '100%', objectFit: 'fill' }} />
        </Freeze>
      );
    } else {
      copy = <Img src={asset.dataUrl ?? ''} style={{ width: '100%', height: '100%', display: 'block' }} />;
    }
    fill = (
      <div
        style={{
          position: 'absolute',
          left: cover.x,
          top: cover.y,
          width: cover.width,
          height: cover.height,
          transform: 'scale(1.12)',
          filter: `${pictureFilter(look, flicker)} blur(${Math.round(Math.max(local.width, local.height) / 40)}px) brightness(0.62)`,
        }}
      >
        {copy}
      </div>
    );
  }

  const fadeLevel = Math.round(clamp(look.fade, 0, 1) * 110);
  const titleOpacity = textOpacityAt(frame, content.text);
  const title = <VintageTitle text={content.text} width={area.width} height={area.height} opacity={titleOpacity} />;
  const edgeMask = edgeMaskStyle(area.width, area.height, look.cornerRadius, look.edgeSoftness);
  const grainFrequency = (0.95 / clamp(look.grainSize, 0.5, 3)).toFixed(3);

  const scale = canvas.height / 1080;
  const curve = isTv ? clamp(tv.curvature, 0, 1) : 0;
  const logo = (content.watermark ?? defaultVintageWatermark()).enabled ? watermarkAsset(project.assets, content.watermark ?? defaultVintageWatermark()) : null;
  const sourceLabel = content.sourceLabel ?? defaultVintageSourceLabel();
  const labelOpacity = sourceLabelOpacityAt(frame, sourceLabel);

  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      <div
        style={{
          position: 'absolute',
          left: area.x,
          top: area.y,
          width: area.width,
          height: area.height,
          overflow: 'hidden',
          borderRadius: look.cornerRadius,
          backgroundColor: '#000',
          isolation: 'isolate',
          ...(isTv ? {} : edgeMask),
          ...(transition ? { transform: `scale(${transition.scale.toFixed(4)})`, filter: `brightness(${transition.brightness.toFixed(3)})` } : {}),
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            transform: `translate(${weave.x.toFixed(2)}px, ${(weave.y + (transition?.roll ?? 0) * area.height).toFixed(2)}px)${curve > 0 ? ` scale(${(1 + curve * 0.025).toFixed(4)})` : ''}`,
          }}
        >
          {fill}
          <div
            style={{
              position: 'absolute',
              left: rect.x,
              top: rect.y,
              width: rect.width,
              height: rect.height,
              filter: pictureFilter(look, flicker),
            }}
          >
            {source}
          </div>
          {content.text.onFilm ? (
            // Printed on the film: it shares the picture's flicker and weave, and the tint, grain and wear land on it.
            <div style={{ position: 'absolute', inset: 0, filter: `brightness(${flicker.toFixed(4)})` }}>{title}</div>
          ) : null}
        </div>

        {look.tintStrength > 0 ? (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundColor: look.tintColor,
              mixBlendMode: 'color',
              opacity: clamp(look.tintStrength, 0, 1),
            }}
          />
        ) : null}

        {fadeLevel > 0 ? (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundColor: `rgb(${fadeLevel}, ${fadeLevel}, ${fadeLevel})`,
              mixBlendMode: 'lighten',
            }}
          />
        ) : null}

        <svg
          width={area.width}
          height={area.height}
          viewBox={`0 0 ${area.width} ${area.height}`}
          style={{ position: 'absolute', inset: 0 }}
        >
          <defs>
            <filter id={grainId} x="0" y="0" width="100%" height="100%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency={grainFrequency}
                numOctaves={2}
                seed={(film.index % 997) + 1}
                stitchTiles="stitch"
              />
              <feColorMatrix type="saturate" values="0" />
            </filter>
            <filter id={dustBlurId} x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation={0.6} />
            </filter>
          </defs>
          {look.grainAmount > 0 ? (
            <rect
              width={area.width}
              height={area.height}
              filter={`url(#${grainId})`}
              opacity={clamp(look.grainAmount, 0, 1) * 0.85}
              style={{ mixBlendMode: 'overlay' }}
            />
          ) : null}
          {scratches.map((scratch, index) => (
            <rect
              key={`s-${index}`}
              x={scratch.x}
              y={scratch.top}
              width={scratch.width}
              height={scratch.bottom - scratch.top}
              fill={scratch.light ? '#F4F1EA' : '#0A0A0A'}
              opacity={scratch.opacity}
            />
          ))}
          <g filter={`url(#${dustBlurId})`}>
            {dust.map((speck, index) =>
              speck.hair ? (
                <path
                  key={`d-${index}`}
                  d={`M${speck.x},${speck.y} q${speck.rx * 0.5},${-speck.ry} ${speck.rx},${speck.ry * 0.2} t${speck.rx * 0.6},${speck.ry * 0.5}`}
                  stroke={speck.light ? '#F4F1EA' : '#0A0A0A'}
                  strokeWidth={1.2}
                  fill="none"
                  opacity={speck.opacity}
                  transform={`rotate(${speck.rotation} ${speck.x} ${speck.y})`}
                />
              ) : (
                <ellipse
                  key={`d-${index}`}
                  cx={speck.x}
                  cy={speck.y}
                  rx={speck.rx}
                  ry={speck.ry}
                  fill={speck.light ? '#F4F1EA' : '#0A0A0A'}
                  opacity={speck.opacity}
                  transform={`rotate(${speck.rotation} ${speck.x} ${speck.y})`}
                />
              ),
            )}
          </g>
        </svg>

        <div style={{ position: 'absolute', inset: 0, borderRadius: look.cornerRadius, ...vignetteStyle(look, area) }} />

        {curve > 0 ? (
          // The screen's curve: darker corners and a soft inner shadow, the way a tube's glass falls away at the edges.
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: look.cornerRadius,
              background: `radial-gradient(ellipse 75% 70% at 50% 50%, rgba(0,0,0,0) 62%, rgba(0,0,0,${(0.42 * curve).toFixed(3)}) 100%)`,
              boxShadow: `inset 0 0 ${Math.round(70 * curve * scale)}px rgba(0,0,0,${(0.55 * curve).toFixed(3)})`,
            }}
          />
        ) : null}

        <FocusBox box={content.focusBox ?? defaultVintageFocusBox()} frame={frame} width={area.width} height={area.height} scale={scale} />
      </div>

      {isTv && tv.borderWidth > 0 ? (
        // The thin cream-gold border just outside the window.
        <div
          style={{
            position: 'absolute',
            left: area.x - tv.borderWidth * scale * 2,
            top: area.y - tv.borderWidth * scale * 2,
            width: area.width + tv.borderWidth * scale * 4,
            height: area.height + tv.borderWidth * scale * 4,
            boxSizing: 'border-box',
            border: `${Math.max(1, tv.borderWidth * scale)}px solid ${tv.borderColor}`,
            borderRadius: look.cornerRadius + tv.borderWidth * scale * 2,
            transform: transition ? `scale(${transition.scale.toFixed(4)})` : undefined,
            opacity: transition ? 1 - transition.black : 1,
          }}
        />
      ) : null}

      {sourceLabel.text.trim() && labelOpacity > 0 ? (
        <div
          style={{
            position: 'absolute',
            left: (isTv ? area.x : area.x + 24 * scale) + 4 * scale,
            bottom: isTv ? Math.max(8 * scale, (canvas.height - area.y - area.height) / 2 - 8 * scale) : 22 * scale,
            color: '#FFFFFF',
            opacity: 0.7 * labelOpacity,
            fontFamily: SANS,
            fontSize: 14 * scale,
            letterSpacing: '0.04em',
            textShadow: '0 1px 2px rgba(0,0,0,0.6)',
          }}
        >
          {sourceLabel.text}
        </div>
      ) : null}

      {!content.text.onFilm ? (
        <div style={{ position: 'absolute', left: area.x, top: area.y, width: area.width, height: area.height }}>{title}</div>
      ) : null}

      {black > 0 ? <AbsoluteFill style={{ backgroundColor: '#000', opacity: black }} /> : null}

      {logo?.dataUrl ? (
        // The channel logo sits on the black surround, above the fades, the way a broadcast bug stays on air.
        <Img
          src={logo.dataUrl}
          style={{
            position: 'absolute',
            top: canvas.height * 0.045,
            left: canvas.height * 0.054,
            width: canvas.width * (content.watermark ?? defaultVintageWatermark()).width,
            height: 'auto',
            opacity: (content.watermark ?? defaultVintageWatermark()).opacity,
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
};

/** Pseudo-random 0..1 from a frame number, so a flicker repeats exactly in every render. */
const noise = (n: number) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * The old-television window coming on and going off. In: it fades up from
 * black with a few frames of flicker and settles from 97% size. Out: the
 * picture rolls (loses vertical hold), flickers and drops to black.
 */
export function tvTransitionAt(
  frame: number,
  durationInFrames: number,
  animation: { fadeInFrames: number; fadeOutFrames: number },
  tv: { transitionIn: 'flicker' | 'fade'; transitionOut: 'roll' | 'fade' },
): { black: number; brightness: number; scale: number; roll: number } {
  let black = 0;
  let brightness = 1;
  let scale = 1;
  let roll = 0;
  const fadeIn = Math.max(0, animation.fadeInFrames);
  if (fadeIn > 0 && frame < fadeIn) {
    const t = frame / fadeIn;
    black = 1 - t;
    if (tv.transitionIn === 'flicker') {
      const flick = noise(frame) > 0.55 ? 0.35 : 0;
      black = clamp(black + flick * (1 - t), 0, 1);
      brightness = 1 + (1 - t) * 0.5 * noise(frame + 31);
      scale = 0.97 + 0.03 * (1 - (1 - t) ** 3);
    }
  }
  const fadeOut = Math.max(0, animation.fadeOutFrames);
  const fromEnd = durationInFrames - 1 - frame;
  if (fadeOut > 0 && fromEnd < fadeOut) {
    const t = 1 - fromEnd / fadeOut;
    black = Math.max(black, t);
    if (tv.transitionOut === 'roll') {
      roll = t * t * 0.35;
      brightness = Math.max(0.2, 1 + (noise(frame + 7) - 0.5) * 0.8 * t);
      black = clamp(black + (noise(frame + 13) > 0.6 ? 0.2 * t : 0), 0, 1);
    }
  }
  return { black: clamp(black, 0, 1), brightness, scale, roll };
}

/** 0..1 for the source label: in over 8 frames, held, out over 8. */
function sourceLabelOpacityAt(frame: number, label: { startFrame: number; holdFrames: number | null }): number {
  if (frame < label.startFrame) return 0;
  const since = frame - label.startFrame;
  const fadeIn = clamp(since / 8, 0, 1);
  if (label.holdFrames === null) return fadeIn;
  const remaining = label.holdFrames - since;
  return Math.min(fadeIn, clamp(remaining / 8, 0, 1));
}

/** A thin rounded box drawn on round its outline over a detail the narration names, then faded. */
const FocusBox: React.FC<{ box: VintageFocusBox; frame: number; width: number; height: number; scale: number }> = ({
  box,
  frame,
  width,
  height,
  scale,
}) => {
  if (!box.enabled || frame < box.startFrame) return null;
  const draw = box.drawFrames > 0 ? clamp((frame - box.startFrame) / box.drawFrames, 0, 1) : 1;
  const eased = 1 - (1 - draw) ** 3;
  const fade = box.endFrame === null ? 1 : clamp(1 - (frame - box.endFrame) / 10, 0, 1);
  if (fade <= 0) return null;
  const x = box.x * width;
  const y = box.y * height;
  const w = box.width * width;
  const h = box.height * height;
  const radius = Math.min(w, h) * 0.12;
  return (
    <svg width={width} height={height} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={radius}
        fill="none"
        stroke={box.color}
        strokeWidth={Math.max(1.5, 2.5 * scale)}
        pathLength={1}
        strokeDasharray={`${eased} 1`}
        opacity={fade}
      />
    </svg>
  );
};
