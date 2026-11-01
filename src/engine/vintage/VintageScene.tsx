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
  const area = pictureArea(content.aspect, canvas);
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
  const black = blackOverlayAt(frame, canvas.durationInFrames, animation);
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
          ...edgeMask,
        }}
      >
        <div style={{ position: 'absolute', inset: 0, transform: `translate(${weave.x.toFixed(2)}px, ${weave.y.toFixed(2)}px)` }}>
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
      </div>

      {!content.text.onFilm ? (
        <div style={{ position: 'absolute', left: area.x, top: area.y, width: area.width, height: area.height }}>{title}</div>
      ) : null}

      {black > 0 ? <AbsoluteFill style={{ backgroundColor: '#000', opacity: black }} /> : null}
    </AbsoluteFill>
  );
};
