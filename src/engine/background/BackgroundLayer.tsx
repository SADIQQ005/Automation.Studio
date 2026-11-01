import React from 'react';
import { AbsoluteFill, Img, useCurrentFrame } from 'remotion';
import type { BackgroundSettings, BackgroundTexture } from '../../core/types';
import {
  BACKGROUND_TEXTURE_OPTIONS,
  imageTextureFor,
  movingTextureFor,
  type ImageTextureSpec,
  type MovingTextureSpec,
  type TextureBlend,
} from './textures';

/**
 * paper: the ruled lines of the Marginal Notes page; margin: its red margin
 * line, for scenes laid out to keep clear of it (charts leave it out).
 */
export type BackgroundLayerPart = 'texture' | 'particles' | 'vignette' | 'moving' | 'paper' | 'margin';

/** Where the red margin sits on a 1920-wide frame, so layouts can keep clear of it. */
export const PAPER_MARGIN_X = 250;

/** Faint notebook rules and a red margin line, scaled to the frame. */
export const PaperLayer: React.FC<{ settings: BackgroundSettings; width: number; height: number; tone: 'light' | 'dark'; withMargin: boolean }> = ({
  settings,
  width,
  height,
  tone,
  withMargin,
}) => {
  const ruled = Math.max(0, Math.min(100, settings.ruled ?? 0)) / 100;
  const margin = withMargin && (settings.margin ?? false);
  if (ruled <= 0 && !margin) return null;
  const scale = height / 1080;
  const gap = 60 * scale;
  const first = 90 * scale;
  const rows = Math.max(0, Math.floor((height - first) / gap) + 1);
  const ruleColor = tone === 'dark' ? '255,255,255' : '91,125,177';
  return (
    <svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }}>
      {ruled > 0
        ? Array.from({ length: rows }, (_, index) => (
            <rect key={index} x={0} y={first + index * gap} width={width} height={1.5 * scale} fill={`rgba(${ruleColor},${(ruled).toFixed(3)})`} />
          ))
        : null}
      {margin ? <rect x={PAPER_MARGIN_X * (width / 1920)} y={0} width={3 * scale} height={height} fill="#E0563B" opacity={tone === 'dark' ? 0.55 : 0.8} /> : null}
    </svg>
  );
};

export { BACKGROUND_TEXTURE_OPTIONS };
export type { BackgroundTextureOption } from './textures';

interface TextureLayerSpec {
  id: string;
  baseFrequency: number | string;
  numOctaves: number;
  seed: number;
  weight: number;
  speckle?: boolean;
}

const TEXTURE_STYLES: Record<Exclude<BackgroundTexture, 'dust-paper' | 'paper-sheet'>, TextureLayerSpec[]> = {
  film: [
    { id: 'automation-background-film-mottle', baseFrequency: 0.012, numOctaves: 3, seed: 4, weight: 0.45 },
    { id: 'automation-background-film-grain', baseFrequency: 0.85, numOctaves: 4, seed: 11, weight: 0.6 },
  ],
  paper: [
    { id: 'automation-background-paper-fibre', baseFrequency: '0.008 0.5', numOctaves: 4, seed: 7, weight: 0.5 },
    { id: 'automation-background-paper-grain', baseFrequency: 0.9, numOctaves: 3, seed: 13, weight: 0.35 },
  ],
  canvas: [
    { id: 'automation-background-canvas-warp', baseFrequency: '0.6 0.05', numOctaves: 2, seed: 3, weight: 0.55 },
    { id: 'automation-background-canvas-weft', baseFrequency: '0.05 0.6', numOctaves: 2, seed: 9, weight: 0.55 },
  ],
  grunge: [
    { id: 'automation-background-grunge-blotch', baseFrequency: 0.004, numOctaves: 5, seed: 2, weight: 0.6 },
    { id: 'automation-background-grunge-grain', baseFrequency: 0.7, numOctaves: 4, seed: 17, weight: 0.35 },
  ],
  speckle: [
    { id: 'automation-background-speckle-dust', baseFrequency: 0.5, numOctaves: 1, seed: 23, weight: 0.6, speckle: true },
    { id: 'automation-background-speckle-grain', baseFrequency: 0.8, numOctaves: 3, seed: 5, weight: 0.3 },
  ],
};

const PARTICLE_COUNT = 48;

interface Mote {
  x0: number;
  y0: number;
  radius: number;
  driftX: number;
  driftY: number;
  opacity: number;
  phase: number;
}

const hash = (index: number, salt: number): number => {
  const value = Math.sin(index * 127.1 + salt * 311.7 + 13.37) * 43758.5453;
  return value - Math.floor(value);
};

const MOTES: Mote[] = Array.from({ length: PARTICLE_COUNT }, (_, index) => ({
  x0: hash(index, 1),
  y0: hash(index, 2),
  radius: 3 + hash(index, 3) * 11,
  driftX: (hash(index, 4) - 0.5) * 1.4,
  driftY: -0.35 - hash(index, 5) * 0.85,
  opacity: 0.4 + hash(index, 6) * 0.6,
  phase: hash(index, 7) * Math.PI * 2,
}));

const wrap = (value: number, size: number): number =>
  ((value % size) + size) % size;

const curve = (value: number): number => Math.pow(Math.max(0, Math.min(1, value)), 0.72);

const NoiseField: React.FC<{
  id: string;
  width: number;
  height: number;
  baseFrequency: number | string;
  numOctaves: number;
  seed: number;
  lit: boolean;
  opacity: number;
  blend: React.CSSProperties['mixBlendMode'];
  speckle?: boolean;
}> = ({
  id,
  width,
  height,
  baseFrequency,
  numOctaves,
  seed,
  lit,
  opacity,
  blend,
  speckle = false,
}) => (
  <AbsoluteFill style={{ opacity, mixBlendMode: blend }}>
    <svg width={width} height={height} style={{ display: 'block' }}>
      <defs>
        <filter id={id} x="0" y="0" width="100%" height="100%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency={baseFrequency}
            numOctaves={numOctaves}
            seed={seed}
            stitchTiles="stitch"
            result="noise"
          />
          <feColorMatrix in="noise" type="saturate" values="0" result="gray" />
          {speckle ? (
            <feComponentTransfer in="gray">
              <feFuncR type="discrete" tableValues={lit ? '0.3 0.6 0.85 1' : '0 0.05 0.1 0.18'} />
              <feFuncG type="discrete" tableValues={lit ? '0.3 0.6 0.85 1' : '0 0.05 0.1 0.18'} />
              <feFuncB type="discrete" tableValues={lit ? '0.3 0.6 0.85 1' : '0 0.05 0.1 0.18'} />
              <feFuncA type="discrete" tableValues="0 0 0 0 0 0 0.85" />
            </feComponentTransfer>
          ) : (
            <feComponentTransfer in="gray">
              <feFuncR type="gamma" exponent={lit ? 0.55 : 1.9} />
              <feFuncG type="gamma" exponent={lit ? 0.55 : 1.9} />
              <feFuncB type="gamma" exponent={lit ? 0.55 : 1.9} />
              <feFuncA type="linear" slope={0} intercept={1} />
            </feComponentTransfer>
          )}
        </filter>
      </defs>
      <rect width={width} height={height} filter={`url(#${id})`} />
    </svg>
  </AbsoluteFill>
);

/**
 * A photographed texture laid over the frame. It is scaled to cover so it
 * never shows an edge, and blended so it reads as material on the surface
 * rather than a picture pasted on top of it.
 */
const ImageField: React.FC<{
  spec: ImageTextureSpec;
  width: number;
  height: number;
  opacity: number;
  lit: boolean;
}> = ({ spec, width, height, opacity, lit }) => (
  <AbsoluteFill style={{ opacity, mixBlendMode: lit ? 'screen' : spec.blend }}>
    <Img
      src={spec.src}
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width,
        height,
        objectFit: 'cover',
        objectPosition: 'center',
        display: 'block',
      }}
    />
  </AbsoluteFill>
);

/**
 * The moving background. The texture is drawn larger than the frame and
 * drifts across it, with a second copy placed alongside so the frame is
 * never left uncovered at the seams.
 */
const MovingField: React.FC<{
  spec: MovingTextureSpec;
  width: number;
  height: number;
  frame: number;
  speed: number;
  opacity: number;
  blend: TextureBlend;
}> = ({ spec, width, height, frame, speed, opacity, blend }) => {
  const scaledWidth = Math.max(1, width * spec.scale);
  const scaledHeight = Math.max(1, height * spec.scale);
  const travel = frame * speed;
  const offsetX = -wrap(travel, scaledWidth);
  const offsetY = -wrap(travel * spec.drift, scaledHeight);

  return (
    <AbsoluteFill style={{ opacity, mixBlendMode: blend }}>
      {[0, 1].map((column) =>
        [0, 1].map((row) => (
          <Img
            key={`${column}-${row}`}
            src={spec.src}
            style={{
              position: 'absolute',
              left: offsetX + column * scaledWidth,
              top: offsetY + row * scaledHeight,
              width: scaledWidth,
              height: scaledHeight,
              objectFit: 'cover',
              display: 'block',
            }}
          />
        )),
      )}
    </AbsoluteFill>
  );
};

export const BackgroundLayer: React.FC<{
  settings: BackgroundSettings;
  width: number;
  height: number;
  parts: BackgroundLayerPart[];
  tone?: 'light' | 'dark';
}> = ({ settings, width, height, parts, tone = 'dark' }) => {
  const frame = useCurrentFrame();

  const showTexture = parts.includes('texture') && settings.texture > 0;
  const showParticles = parts.includes('particles') && settings.particles > 0;
  const showVignette = parts.includes('vignette') && settings.vignette > 0;
  const showMoving = parts.includes('moving') && settings.movingTextureOpacity > 0;
  const glow = Math.max(0, Math.min(100, settings.glow ?? 0)) / 100;
  const showGlow = parts.includes('texture') && glow > 0;
  const withMargin = parts.includes('margin');
  const showPaper = parts.includes('paper') && ((settings.ruled ?? 0) > 0 || (withMargin && settings.margin === true));

  if (!showTexture && !showParticles && !showVignette && !showMoving && !showGlow && !showPaper) return null;

  const intensity = curve(settings.texture / 100);
  const imageTexture = imageTextureFor(settings.textureStyle ?? 'film');
  const textureLayers =
    imageTexture === null
      ? TEXTURE_STYLES[
          (settings.textureStyle ?? 'film') as Exclude<
            BackgroundTexture,
            'dust-paper' | 'paper-sheet'
          >
        ] ?? TEXTURE_STYLES.film
      : [];
  const lit = tone === 'dark';
  const blend: React.CSSProperties['mixBlendMode'] = lit ? 'screen' : 'multiply';

  const particleIntensity = curve(settings.particles / 100);
  const speed = 0.15 + (settings.particleSpeed / 100) * 1.6;
  const travel = frame * speed;
  const moteColor = lit ? '255, 248, 236' : '34, 28, 20';

  const movingSpec = movingTextureFor(settings.movingTextureStyle ?? 'dotted-motion');
  const movingSpeed = (0.15 + (settings.movingTextureSpeed / 100) * 1.2) * (width / 1920);
  // Linear, so the amount the user picks is the amount they get.
  const movingOpacity = Math.max(0, Math.min(1, settings.movingTextureOpacity / 100));
  // On a light ground the texture is multiplied in, so the paper takes the
  // pattern and the words on it stay as dark as they were. On a dark ground
  // it is screened in, so the pattern shows as light.
  const movingBlend: TextureBlend = lit ? 'screen' : movingSpec.blend;

  return (
    <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden' }}>
      {showGlow ? (
        <AbsoluteFill
          style={{
            background: `radial-gradient(ellipse 70% 75% at 50% 46%, rgba(255,255,255,${(0.75 * glow).toFixed(3)}) 0%, rgba(255,255,255,${(0.32 * glow).toFixed(3)}) 45%, rgba(255,255,255,0) 100%)`,
          }}
        />
      ) : null}
      {showPaper ? <PaperLayer settings={settings} width={width} height={height} tone={tone} withMargin={withMargin} /> : null}
      {showMoving ? (
        <MovingField
          spec={movingSpec}
          width={width}
          height={height}
          frame={frame}
          speed={movingSpeed}
          opacity={movingOpacity}
          blend={movingBlend}
        />
      ) : null}

      {showTexture && imageTexture ? (
        <ImageField
          spec={imageTexture}
          width={width}
          height={height}
          opacity={intensity * imageTexture.weight}
          lit={lit}
        />
      ) : null}

      {showTexture && imageTexture === null
        ? textureLayers.map((layer) => (
            <NoiseField
              key={layer.id}
              id={layer.id}
              width={width}
              height={height}
              baseFrequency={layer.baseFrequency}
              numOctaves={layer.numOctaves}
              seed={layer.seed}
              lit={lit}
              speckle={layer.speckle}
              opacity={intensity * layer.weight}
              blend={blend}
            />
          ))
        : null}

      {showParticles ? (
        <AbsoluteFill
          style={{
            filter: 'blur(1.5px)',
            opacity: particleIntensity,
            mixBlendMode: lit ? 'screen' : 'multiply',
          }}
        >
          {MOTES.map((mote, index) => {
            const x = wrap(mote.x0 * width + mote.driftX * travel, width);
            const y = wrap(mote.y0 * height + mote.driftY * travel, height);
            const flicker = 0.55 + 0.45 * Math.sin(mote.phase + frame * 0.05);
            const size = mote.radius * 2;
            return (
              <div
                key={index}
                style={{
                  position: 'absolute',
                  left: x - mote.radius,
                  top: y - mote.radius,
                  width: size,
                  height: size,
                  borderRadius: '50%',
                  background: `radial-gradient(circle, rgba(${moteColor}, ${(
                    mote.opacity *
                    flicker
                  ).toFixed(3)}) 0%, rgba(${moteColor}, 0) 70%)`,
                }}
              />
            );
          })}
        </AbsoluteFill>
      ) : null}

      {showVignette ? (
        <AbsoluteFill
          style={{
            background:
              'radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 38%, rgba(0,0,0,0.5) 74%, rgba(0,0,0,0.88) 100%)',
            opacity: (settings.vignette / 100) * 0.9,
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
};
