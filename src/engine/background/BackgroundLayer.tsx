import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AbsoluteFill, continueRender, delayRender, useCurrentFrame } from 'remotion';
import { bakeImage, bakedImageNow, noiseTile, type BakeTone } from './bakedTexture';
import type { BackgroundSettings, BackgroundTexture } from '../../core/types';
import {
  BACKGROUND_TEXTURE_OPTIONS,
  imageTextureFor,
  movingTextureFor,
  type ImageTextureSpec,
  type MovingTextureSpec,
  type TextureBlend,
} from './textures';

/** paper: the faint ruled lines of the Marginal Notes page. */
export type BackgroundLayerPart = 'texture' | 'particles' | 'vignette' | 'moving' | 'paper';

/** Faint notebook rules, scaled to the frame. */
export const PaperLayer: React.FC<{ settings: BackgroundSettings; width: number; height: number; tone: 'light' | 'dark' }> = ({ settings, width, height, tone }) => {
  const ruled = Math.max(0, Math.min(100, settings.ruled ?? 0)) / 100;
  const grid = Math.max(0, Math.min(100, settings.grid ?? 0)) / 100;
  if (ruled <= 0 && grid <= 0) return null;
  if (grid > 0 && ruled <= 0) return <GridLayer strength={grid} width={width} height={height} tone={tone} />;
  const scale = height / 1080;
  const gap = 60 * scale;
  const first = 90 * scale;
  const rows = Math.max(0, Math.floor((height - first) / gap) + 1);
  const ruleColor = tone === 'dark' ? '255,255,255' : '91,125,177';
  return (
    <svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }}>
      {Array.from({ length: rows }, (_, index) => (
        <rect key={index} x={0} y={first + index * gap} width={width} height={1.5 * scale} fill={`rgba(${ruleColor},${ruled.toFixed(3)})`} />
      ))}
    </svg>
  );
};

/**
 * Faint graph paper: fine squares that are clearest at the left and right edges and fade
 * out towards the middle, where the subject sits.
 */
const GridLayer: React.FC<{ strength: number; width: number; height: number; tone: 'light' | 'dark' }> = ({ strength, width, height, tone }) => {
  const scale = height / 1080;
  const cell = 46 * scale;
  const line = tone === 'dark' ? '255,255,255' : '120,116,104';
  const id = 'paper-grid';
  return (
    <svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }}>
      <defs>
        <pattern id={`${id}-cells`} width={cell} height={cell} patternUnits="userSpaceOnUse">
          <path d={`M ${cell} 0 L 0 0 0 ${cell}`} fill="none" stroke={`rgba(${line},1)`} strokeWidth={1 * scale} />
        </pattern>
        <radialGradient id={`${id}-fade`} cx="50%" cy="50%" r="62%">
          <stop offset="0.3" stopColor="black" />
          <stop offset="0.95" stopColor="white" />
        </radialGradient>
        <mask id={`${id}-mask`}>
          <rect width={width} height={height} fill={`url(#${id}-fade)`} />
        </mask>
      </defs>
      <rect width={width} height={height} fill={`url(#${id}-cells)`} opacity={Math.min(1, strength * 1.6).toFixed(3)} mask={`url(#${id}-mask)`} />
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

/** A canvas the size of the frame, redrawn only when `draw` changes. */
const FrameCanvas: React.FC<{
  width: number;
  height: number;
  opacity: number;
  draw: (context: CanvasRenderingContext2D) => void;
  deps: React.DependencyList;
}> = ({ width, height, opacity, draw, deps }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    draw(context);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, height, ...deps]);
  return (
    <canvas
      ref={ref}
      width={Math.max(1, Math.round(width))}
      height={Math.max(1, Math.round(height))}
      style={{ position: 'absolute', left: 0, top: 0, width, height, opacity, display: 'block', pointerEvents: 'none' }}
    />
  );
};

/**
 * Generated grain, baked once into a repeating tile (see bakedTexture.ts).
 * No SVG filter and no blend mode, so nothing is recomputed while the
 * picture above it moves.
 */
const NoiseField: React.FC<{
  width: number;
  height: number;
  baseFrequency: number | string;
  numOctaves: number;
  seed: number;
  lit: boolean;
  opacity: number;
  speckle?: boolean;
}> = ({ width, height, baseFrequency, numOctaves, seed, lit, opacity, speckle = false }) => (
  <FrameCanvas
    width={width}
    height={height}
    opacity={opacity}
    deps={[baseFrequency, numOctaves, seed, lit, speckle]}
    draw={(context) => {
      const tile = noiseTile({ baseFrequency, numOctaves, seed, speckle }, lit ? 'screen' : 'multiply');
      if (!tile) return;
      const pattern = context.createPattern(tile, 'repeat');
      if (!pattern) return;
      context.fillStyle = pattern;
      context.fillRect(0, 0, width, height);
    }}
  />
);

/**
 * A photographed texture, baked to black or white with alpha. Rendering
 * waits for it, so no frame is captured before it is ready.
 */
const useBakedImage = (src: string, tone: BakeTone): HTMLCanvasElement | null => {
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(() => bakedImageNow(src, tone) ?? null);
  useEffect(() => {
    const ready = bakedImageNow(src, tone);
    if (ready !== undefined) {
      setCanvas(ready);
      return undefined;
    }
    const handle = delayRender('Preparing the background texture');
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      continueRender(handle);
    };
    let live = true;
    void bakeImage(src, tone).then((baked) => {
      if (live) setCanvas(baked);
      release();
    });
    return () => {
      live = false;
      release();
    };
  }, [src, tone]);
  return canvas;
};

const toneFor = (lit: boolean, blend: TextureBlend): BakeTone => (lit || blend === 'screen' ? 'screen' : 'multiply');

const coverRect = (sourceWidth: number, sourceHeight: number, width: number, height: number) => {
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const w = sourceWidth * scale;
  const h = sourceHeight * scale;
  return { x: (width - w) / 2, y: (height - h) / 2, w, h };
};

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
}> = ({ spec, width, height, opacity, lit }) => {
  const baked = useBakedImage(spec.src, toneFor(lit, spec.blend));
  return (
    <FrameCanvas
      width={width}
      height={height}
      opacity={opacity}
      deps={[baked]}
      draw={(context) => {
        if (!baked) return;
        const rect = coverRect(baked.width, baked.height, width, height);
        context.drawImage(baked, rect.x, rect.y, rect.w, rect.h);
      }}
    />
  );
};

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

  const baked = useBakedImage(spec.src, toneFor(false, blend));
  return (
    <FrameCanvas
      width={width}
      height={height}
      opacity={opacity}
      deps={[baked, offsetX, offsetY, scaledWidth, scaledHeight]}
      draw={(context) => {
        if (!baked) return;
        // Cover each copy's cell, the way the old object-fit did.
        const rect = coverRect(baked.width, baked.height, scaledWidth, scaledHeight);
        for (const column of [0, 1]) {
          for (const row of [0, 1]) {
            const left = offsetX + column * scaledWidth;
            const top = offsetY + row * scaledHeight;
            context.save();
            context.beginPath();
            context.rect(left, top, scaledWidth, scaledHeight);
            context.clip();
            context.drawImage(baked, left + rect.x, top + rect.y, rect.w, rect.h);
            context.restore();
          }
        }
      }}
    />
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
  const showPaper = parts.includes('paper') && ((settings.ruled ?? 0) > 0 || (settings.grid ?? 0) > 0);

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
      {showPaper ? <PaperLayer settings={settings} width={width} height={height} tone={tone} /> : null}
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
              width={width}
              height={height}
              baseFrequency={layer.baseFrequency}
              numOctaves={layer.numOctaves}
              seed={layer.seed}
              lit={lit}
              speckle={layer.speckle}
              opacity={intensity * layer.weight}
            />
          ))
        : null}

      {showParticles ? (
        // Soft radial dots on ordinary blending: no blur filter or blend
        // mode over the whole frame.
        <AbsoluteFill style={{ opacity: particleIntensity }}>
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
