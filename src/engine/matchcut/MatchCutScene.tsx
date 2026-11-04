import React from 'react';
import { AbsoluteFill, Freeze, Img, OffthreadVideo, Sequence, getRemotionEnvironment, useCurrentFrame } from 'remotion';
import type { AssetRef, MatchCutFinish, MatchCutProject, MatchCutShot, MatchCutTexture, MatchCutWords } from '../../core/types';
import { parseProject } from '../../core/schema';
import { mediaUrl } from '../../core/vintage/media';
import { anchorPoint, cutWindow, fitRect, matchCutFrameAt, shotVideoFrames } from '../../core/matchcut/transition';
import type { ShotState } from '../../core/matchcut/transition';
import { shotAsset, validateMatchCut } from '../../core/matchcut/validate';
import { cardAt, cutBlurAt, cutHit, focusMask, roughEdge, wordCard } from '../../core/matchcut/words';
import type { RoughEdge, WordCard } from '../../core/matchcut/words';
import dottedMotion from '../../assets/textures/dotted-motion.jpeg';
import dustPaper from '../../assets/textures/dust-paper.jpg';
import paperSheet from '../../assets/textures/paper-sheet.jpeg';

/** Where renders reach imported videos when the render server does not say (CLI renders). */
const DEFAULT_MEDIA_ORIGIN = 'http://localhost:3000';

const SANS = '"Inter Variable", Inter, system-ui, sans-serif';

const TEXTURES: Record<Exclude<MatchCutTexture, 'none'>, { src: string; blend: React.CSSProperties['mixBlendMode']; weight: number }> = {
  paper: { src: paperSheet, blend: 'multiply', weight: 0.9 },
  dust: { src: dustPaper, blend: 'multiply', weight: 0.7 },
  dots: { src: dottedMotion, blend: 'multiply', weight: 0.6 },
};

/** A stand-in for a shot that has no picture yet: a toned card with the matching point drawn on it. */
const ShotPlaceholder: React.FC<{ label: string; tone: string; shot: MatchCutShot; width: number; height: number }> = ({
  label,
  tone,
  shot,
  width,
  height,
}) => {
  const size = shot.anchorSize * height;
  return (
    <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(circle at 30% 25%, ${tone}, #101010 85%)` }}>
      <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
        {Array.from({ length: 13 }, (_, index) => (
          <line key={`v${index}`} x1={(width / 12) * index} y1={0} x2={(width / 12) * index} y2={height} stroke="rgba(255,255,255,0.06)" strokeWidth={2} />
        ))}
        {Array.from({ length: 8 }, (_, index) => (
          <line key={`h${index}`} x1={0} y1={(height / 7) * index} x2={width} y2={(height / 7) * index} stroke="rgba(255,255,255,0.06)" strokeWidth={2} />
        ))}
        <circle cx={shot.anchorX * width} cy={shot.anchorY * height} r={size / 2} fill="rgba(255,255,255,0.12)" stroke="#F2EEE6" strokeWidth={6} />
        <circle cx={shot.anchorX * width} cy={shot.anchorY * height} r={8} fill="#F2EEE6" />
      </svg>
      <div style={{ position: 'absolute', left: 60, top: 50, fontFamily: SANS, fontSize: 54, fontWeight: 700, color: '#F2EEE6', letterSpacing: '-0.01em' }}>
        {label}
      </div>
      <div style={{ position: 'absolute', left: 60, top: 120, fontFamily: SANS, fontSize: 28, color: 'rgba(242,238,230,0.7)' }}>
        Import a picture or video · the ring is the matching point
      </div>
    </div>
  );
};

/** The picture or video of one shot, sized to its fit, with videos holding their last frame when they run out. */
const ShotMedia: React.FC<{ shot: MatchCutShot; asset: AssetRef; mediaOrigin: string | null; fps: number }> = ({
  shot,
  asset,
  mediaOrigin,
  fps,
}) => {
  const frame = useCurrentFrame();
  if (shot.kind === 'video') {
    const src = mediaUrl(asset.relativePath, mediaOrigin) ?? '';
    const available = shotVideoFrames(shot, fps) ?? Number.POSITIVE_INFINITY;
    return (
      <Freeze frame={Math.max(0, Math.min(frame, available - 1))} active={frame >= available}>
        <OffthreadVideo src={src} trimBefore={Math.round(shot.trimStart * fps)} muted style={{ width: '100%', height: '100%', objectFit: 'fill' }} />
      </Freeze>
    );
  }
  return <Img src={asset.dataUrl ?? ''} style={{ width: '100%', height: '100%', display: 'block' }} />;
};

const ShotLayer: React.FC<{
  label: string;
  tone: string;
  shot: MatchCutShot;
  asset: AssetRef | null;
  state: ShotState;
  width: number;
  height: number;
  fps: number;
  startFrame: number;
  mediaOrigin: string | null;
}> = ({ label, tone, shot, asset, state, width, height, fps, startFrame, mediaOrigin }) => {
  if (!state.visible || state.opacity <= 0.001) return null;
  const rect = asset ? fitRect(shot.fit, { width, height }, asset.width ?? width, asset.height ?? height) : { x: 0, y: 0, width, height };
  const origin = anchorPoint(shot, rect);
  const transform = `translate(${state.translate.x.toFixed(2)}px, ${state.translate.y.toFixed(2)}px) rotate(${state.rotate.toFixed(3)}deg) scale(${state.scale.toFixed(5)})`;
  const clip = state.clip ? `circle(${state.clip.r.toFixed(1)}px at ${state.clip.cx.toFixed(1)}px ${state.clip.cy.toFixed(1)}px)` : undefined;
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: state.opacity, clipPath: clip, overflow: 'hidden' }}>
      <div style={{ position: 'absolute', inset: 0, transformOrigin: `${origin.x}px ${origin.y}px`, transform }}>
        {asset ? (
          <div style={{ position: 'absolute', left: rect.x, top: rect.y, width: rect.width, height: rect.height }}>
            {shot.kind === 'video' ? (
              <Sequence from={startFrame} layout="none">
                <ShotMedia shot={shot} asset={asset} mediaOrigin={mediaOrigin} fps={fps} />
              </Sequence>
            ) : (
              <ShotMedia shot={shot} asset={asset} mediaOrigin={mediaOrigin} fps={fps} />
            )}
          </div>
        ) : (
          <ShotPlaceholder label={label} tone={tone} shot={shot} width={width} height={height} />
        )}
      </div>
    </div>
  );
};

/** A fixed jitter for the texture so it moves like film rather than sliding. */
function jitter(seed: number): { x: number; y: number } {
  const a = Math.sin(seed * 78.233) * 43758.5453;
  const b = Math.sin(seed * 12.9898) * 24634.6345;
  return { x: (a - Math.floor(a) - 0.5) * 40, y: (b - Math.floor(b) - 0.5) * 40 };
}

/** The finishing layers shared by both modes: light leak, flash, paper or dust surface, grain, vignette and the fades. */
const FinishLayers: React.FC<{
  finish: MatchCutFinish;
  frame: number;
  width: number;
  height: number;
  idBase: string;
  flash: number;
  leak: { opacity: number; x: number };
  black: number;
}> = ({ finish, frame, width: W, height: H, idBase, flash, leak, black }) => {
  const texture = finish.texture === 'none' ? null : TEXTURES[finish.texture];
  const textureShift = jitter(Math.floor(frame / 2) + 1);
  const grainFrequency = (0.95 / Math.max(0.5, Math.min(3, finish.grainSize))).toFixed(3);
  const grainId = `${idBase}-grain`;
  return (
    <>
      {leak.opacity > 0.001 ? (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            mixBlendMode: 'screen',
            opacity: Math.min(1, leak.opacity),
            background: `radial-gradient(ellipse 55% 90% at ${(leak.x * 100).toFixed(1)}% 40%, ${finish.lightLeakColor} 0%, ${finish.lightLeakColor}88 35%, transparent 75%)`,
          }}
        />
      ) : null}

      {flash > 0.001 ? (
        <div style={{ position: 'absolute', inset: 0, backgroundColor: finish.flashColor, opacity: Math.min(1, flash), mixBlendMode: 'screen' }} />
      ) : null}

      {texture && finish.textureAmount > 0 ? (
        <Img
          src={texture.src}
          style={{
            position: 'absolute',
            left: -40 + textureShift.x,
            top: -40 + textureShift.y,
            width: W + 80,
            height: H + 80,
            objectFit: 'cover',
            mixBlendMode: texture.blend,
            opacity: Math.min(1, finish.textureAmount * texture.weight),
          }}
        />
      ) : null}

      {finish.grain > 0 ? (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute', inset: 0 }}>
          <defs>
            <filter id={grainId} x="0" y="0" width="100%" height="100%">
              <feTurbulence type="fractalNoise" baseFrequency={grainFrequency} numOctaves={2} seed={(frame % 997) + 1} stitchTiles="stitch" />
              <feColorMatrix type="saturate" values="0" />
            </filter>
          </defs>
          <rect width={W} height={H} filter={`url(#${grainId})`} opacity={Math.min(1, finish.grain) * 0.7} style={{ mixBlendMode: 'overlay' }} />
        </svg>
      ) : null}

      {finish.vignette > 0 ? (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: `radial-gradient(ellipse at center, transparent 45%, rgba(0,0,0,${(Math.min(1, finish.vignette) * 0.85).toFixed(3)}) 100%)`,
          }}
        />
      ) : null}

      {black > 0.001 ? <div style={{ position: 'absolute', inset: 0, backgroundColor: '#000', opacity: black }} /> : null}
    </>
  );
};

/** One line of text that runs off both edges of the frame. */
const lineStyle = (card: WordCard): React.CSSProperties => ({
  whiteSpace: 'nowrap',
  fontFamily: card.font.family,
  fontWeight: card.font.weight,
  fontStyle: card.font.italic ? 'italic' : 'normal',
  fontSize: card.textSize,
  lineHeight: `${card.lineHeight}`,
  color: card.textColor,
  textTransform: card.uppercase ? 'uppercase' : 'none',
});

/** The held word, marked in the chosen highlight style, drawn as if by hand. */
const HeldWord: React.FC<{ words: MatchCutWords; card: WordCard; edge: RoughEdge; roughId: string }> = ({ words, card, edge, roughId }) => {
  const size = words.wordSize;
  const rough = edge.scale > 0.3 ? `url(#${roughId})` : undefined;
  const base: React.CSSProperties = {
    position: 'relative',
    display: 'inline-block',
    whiteSpace: 'nowrap',
    fontFamily: card.wordFont.family,
    fontWeight: Math.max(600, card.wordFont.weight),
    fontStyle: card.wordFont.italic ? 'italic' : 'normal',
    fontSize: size,
    lineHeight: 1.1,
    color: words.highlightStyle === 'colour' ? words.highlightColor : card.wordColor,
    textTransform: card.uppercase ? 'uppercase' : 'none',
    padding: `0 ${size * 0.12}px`,
    zIndex: 1,
  };
  const colour = words.highlightColor;
  let mark: React.ReactNode = null;
  if (words.highlightStyle === 'marker') {
    // Two passes of a felt-tip marker: uneven ends, a slight tilt, and streaks where the ink thins.
    const pass = (key: string, top: string, bottom: string, shiftX: number, tilt: number, opacity: number) => (
      <span
        key={key}
        style={{
          position: 'absolute',
          left: -edge.overshoot + shiftX,
          right: -edge.overshoot * 0.6 - shiftX,
          top,
          bottom,
          backgroundColor: colour,
          backgroundImage: `repeating-linear-gradient(${(178 + tilt).toFixed(2)}deg, rgba(255,255,255,0.18) 0px, rgba(255,255,255,0.18) ${(size * 0.02).toFixed(1)}px, transparent ${(size * 0.02).toFixed(1)}px, transparent ${(size * 0.07).toFixed(1)}px)`,
          borderRadius: `${size * 0.05}px ${size * 0.14}px ${size * 0.08}px ${size * 0.12}px / ${size * 0.1}px ${size * 0.2}px ${size * 0.08}px ${size * 0.18}px`,
          transform: `skewX(${edge.skew.toFixed(2)}deg) rotate(${(edge.tilt + tilt).toFixed(2)}deg)`,
          opacity,
        }}
      />
    );
    mark = (
      <span style={{ position: 'absolute', inset: 0, zIndex: -1, filter: rough }}>
        {pass('m1', '16%', '8%', 0, -0.4, 0.92)}
        {pass('m2', '24%', '2%', size * 0.06, 0.7, 0.55)}
      </span>
    );
  } else if (words.highlightStyle === 'box') {
    // Drawn round twice, never quite closing in the same place.
    const loop = (key: string, tilt: number, grow: number, opacity: number) => (
      <span
        key={key}
        style={{
          position: 'absolute',
          inset: `${size * (0.02 - grow)}px ${-size * (0.05 + grow)}px`,
          border: `${Math.max(3, size * 0.045)}px solid ${colour}`,
          borderRadius: `${size * 0.18}px ${size * 0.06}px ${size * 0.22}px ${size * 0.08}px / ${size * 0.12}px ${size * 0.24}px ${size * 0.08}px ${size * 0.2}px`,
          transform: `rotate(${(edge.tilt + tilt).toFixed(2)}deg)`,
          opacity,
        }}
      />
    );
    mark = (
      <span style={{ position: 'absolute', inset: 0, filter: rough }}>
        {loop('b1', -0.8, 0, 1)}
        {loop('b2', 1.1, 0.03, 0.75)}
      </span>
    );
  } else if (words.highlightStyle === 'underline') {
    // Two quick pen strokes, thicker in the middle and trailing off at the ends.
    const stroke = (key: string, bottom: string, tilt: number, thickness: number, shiftX: number) => (
      <span
        key={key}
        style={{
          position: 'absolute',
          left: -edge.overshoot * 0.5 + shiftX,
          right: -edge.overshoot - shiftX,
          bottom,
          height: Math.max(4, size * thickness),
          backgroundColor: colour,
          borderRadius: '50% 40% 50% 45% / 60% 50% 60% 50%',
          transform: `rotate(${(edge.tilt * 0.6 + tilt).toFixed(2)}deg)`,
        }}
      />
    );
    mark = (
      <span style={{ position: 'absolute', inset: 0, filter: rough }}>
        {stroke('u1', '3%', -0.9, 0.075, 0)}
        {stroke('u2', '-5%', 0.6, 0.05, size * 0.15)}
      </span>
    );
  }
  return (
    <span style={base}>
      {mark}
      {words.word.trim() || 'word'}
    </span>
  );
};

/** The word match cut: one word fixed in the centre while the page around it changes on every cut. */
const WordMatchView: React.FC<{ project: MatchCutProject }> = ({ project }) => {
  const frame = useCurrentFrame();
  const { canvas, content, animation } = project;
  const { width: W, height: H, fps } = canvas;
  const { words, finish } = content;
  const t = frame / fps;
  const clipSeconds = canvas.durationInFrames / fps;
  const moment = cardAt(t, content, clipSeconds);
  const card = wordCard(words, moment.index, canvas);
  const hit = cutHit(moment);
  const push = 1 + (words.push - 1) * Math.min(1, moment.since / Math.max(0.05, moment.length));
  const shakeAmount = finish.shake * H * 0.012 * hit;
  const shake = { x: shakeAmount * Math.sin(frame * 12.9898), y: shakeAmount * Math.sin(frame * 4.1414 + 1.3) };

  const fadeIn = animation.fadeIn > 0 ? Math.min(1, t / animation.fadeIn) : 1;
  const fadeOut = animation.fadeOut > 0 ? Math.min(1, (clipSeconds - t) / animation.fadeOut) : 1;
  const black = 1 - Math.max(0, Math.min(fadeIn, fadeOut));
  const idBase = `matchcut-words-${project.id}`.replace(/[^a-zA-Z0-9_-]/g, '-');
  const roughId = `${idBase}-rough`;
  const edge = roughEdge(words, moment.index, frame);
  const lineGap = card.textSize * card.lineHeight;
  const wordLine = Math.max(lineGap, words.wordSize * 1.15);

  const otherLine = (line: { text: string; shift: number }, key: string) => (
    <div key={key} style={{ ...lineStyle(card), height: lineGap, transform: `translateX(${line.shift.toFixed(1)}px)` }}>
      {line.text}
    </div>
  );

  const page = (
    <div
    style={{
      position: 'absolute',
      inset: 0,
      transformOrigin: '50% 50%',
      transform: `translate(${shake.x.toFixed(2)}px, ${shake.y.toFixed(2)}px) rotate(${card.tilt.toFixed(3)}deg) scale(${push.toFixed(5)})`,
    }}
  >
    {/* Lines above, stacked upwards from the word's line. */}
    <div style={{ position: 'absolute', left: -W * 0.25, width: W * 1.5, bottom: H / 2 + wordLine / 2, display: 'flex', flexDirection: 'column-reverse', overflow: 'visible' }}>
      {card.above.map((line, index) => otherLine(line, `a${index}`))}
    </div>
    {/* The word's own line: equal columns either side keep the word exactly in the centre. */}
    <div
      style={{
        position: 'absolute',
        left: 0,
        width: W,
        top: H / 2 - wordLine / 2,
        height: wordLine,
        display: 'grid',
        gridTemplateColumns: '1fr auto 1fr',
        alignItems: 'baseline',
        columnGap: card.textSize * 0.3,
      }}
    >
      <div style={{ ...lineStyle(card), overflow: 'hidden', direction: 'rtl', textAlign: 'right' }}>
        <span style={{ direction: 'ltr', unicodeBidi: 'bidi-override' }}>{card.before}</span>
      </div>
      <HeldWord words={words} card={card} edge={edge} roughId={roughId} />
      <div style={{ ...lineStyle(card), overflow: 'hidden', textAlign: 'left' }}>{card.after}</div>
    </div>
    {/* Lines below. */}
    <div style={{ position: 'absolute', left: -W * 0.25, width: W * 1.5, top: H / 2 + wordLine / 2, display: 'flex', flexDirection: 'column' }}>
      {card.below.map((line, index) => otherLine(line, `b${index}`))}
    </div>
  </div>
  );
  const mask = focusMask(words, canvas);
  const burst = cutBlurAt(words, moment);

  return (
    <AbsoluteFill style={{ backgroundColor: card.page, overflow: 'hidden' }}>
      <svg width={0} height={0} style={{ position: 'absolute' }}>
        <defs>
          {/* Pushes the highlight's edges about with noise, so it reads as drawn by hand. */}
          <filter id={roughId} x="-20%" y="-60%" width="140%" height="220%">
            <feTurbulence type="fractalNoise" baseFrequency={edge.frequency.toFixed(4)} numOctaves={2} seed={edge.seed} result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale={edge.scale.toFixed(2)} xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
      </svg>
      <div style={{ position: 'absolute', inset: 0, filter: burst > 0.2 ? `blur(${burst.toFixed(2)}px)` : undefined }}>
        {mask ? (
          <>
            {/* The whole page, soft. */}
            <div style={{ position: 'absolute', inset: 0, filter: `blur(${words.blur.toFixed(2)}px)` }}>{page}</div>
            {/* The same page, sharp, seen only through the focus area around the word. */}
            <div style={{ position: 'absolute', inset: 0, backgroundColor: card.page, WebkitMaskImage: mask, maskImage: mask }}>{page}</div>
          </>
        ) : (
          page
        )}
      </div>

      <FinishLayers
        finish={finish}
        frame={frame}
        width={W}
        height={H}
        idBase={idBase}
        flash={finish.flash * hit}
        leak={{ opacity: finish.lightLeak * (0.25 + 0.75 * hit), x: 0.2 + 0.6 * ((moment.index * 0.37) % 1) }}
        black={black}
      />
    </AbsoluteFill>
  );
};

export const MatchCutView: React.FC<{ project: MatchCutProject; mediaOrigin?: string }> = ({ project, mediaOrigin }) => {
  const frame = useCurrentFrame();
  const { canvas, content, animation, assets } = project;
  const { width: W, height: H, fps } = canvas;
  const t = frame / fps;
  const clipSeconds = canvas.durationInFrames / fps;
  const assetA = shotAsset(content.shotA, assets);
  const assetB = shotAsset(content.shotB, assets);
  const state = matchCutFrameAt(t, content, canvas, {
    aWidth: assetA?.width ?? W,
    aHeight: assetA?.height ?? H,
    bWidth: assetB?.width ?? W,
    bHeight: assetB?.height ?? H,
  });
  const { finish, transition } = content;
  const isRendering = getRemotionEnvironment().isRendering;
  const origin = mediaOrigin ?? (isRendering ? DEFAULT_MEDIA_ORIGIN : null);

  const win = cutWindow(content);
  const bStart = Math.max(0, Math.floor((transition.style === 'dissolve' ? win.start : win.cut) * fps));

  const filterId = `matchcut-fx-${project.id}`.replace(/[^a-zA-Z0-9_-]/g, '-');
  const useBlur = state.blur.x > 0.3 || state.blur.y > 0.3;
  const useChroma = Math.abs(state.chroma.x) > 0.4 || Math.abs(state.chroma.y) > 0.4;
  const shakeScale = state.shake.x !== 0 || state.shake.y !== 0 ? 1 + (2 * Math.hypot(state.shake.x, state.shake.y)) / Math.min(W, H) : 1;

  const fadeIn = animation.fadeIn > 0 ? Math.min(1, t / animation.fadeIn) : 1;
  const fadeOut = animation.fadeOut > 0 ? Math.min(1, (clipSeconds - t) / animation.fadeOut) : 1;
  const black = 1 - Math.max(0, Math.min(fadeIn, fadeOut));

  const shotA = (
    <ShotLayer
      key="a"
      label="Shot A"
      tone="#2E4A6B"
      shot={content.shotA}
      asset={assetA}
      state={state.a}
      width={W}
      height={H}
      fps={fps}
      startFrame={0}
      mediaOrigin={origin}
    />
  );
  const shotB = (
    <ShotLayer
      key="b"
      label="Shot B"
      tone="#7A4A2A"
      shot={content.shotB}
      asset={assetB}
      state={state.b}
      width={W}
      height={H}
      fps={fps}
      startFrame={bStart}
      mediaOrigin={origin}
    />
  );

  return (
    <AbsoluteFill style={{ backgroundColor: '#000', overflow: 'hidden' }}>
      <svg width={0} height={0} style={{ position: 'absolute' }}>
        <defs>
          <filter id={filterId} x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceGraphic" edgeMode="duplicate" stdDeviation={`${state.blur.x.toFixed(2)} ${state.blur.y.toFixed(2)}`} result="soft" />
            {useChroma ? (
              <>
                <feColorMatrix in="soft" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
                <feOffset in="red" dx={state.chroma.x.toFixed(2)} dy={state.chroma.y.toFixed(2)} result="redShift" />
                <feColorMatrix in="soft" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="green" />
                <feColorMatrix in="soft" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="blue" />
                <feOffset in="blue" dx={(-state.chroma.x).toFixed(2)} dy={(-state.chroma.y).toFixed(2)} result="blueShift" />
                <feBlend in="redShift" in2="green" mode="screen" result="redGreen" />
                <feBlend in="redGreen" in2="blueShift" mode="screen" />
              </>
            ) : null}
          </filter>
        </defs>
      </svg>

      <div
        style={{
          position: 'absolute',
          inset: 0,
          transform: `translate(${state.shake.x.toFixed(2)}px, ${state.shake.y.toFixed(2)}px) scale(${shakeScale.toFixed(4)})`,
          filter: useBlur || useChroma ? `url(#${filterId})` : undefined,
        }}
      >
        {state.bOnTop ? [shotA, shotB] : [shotB, shotA]}
      </div>

      <FinishLayers
        finish={finish}
        frame={frame}
        width={W}
        height={H}
        idBase={filterId}
        flash={state.flash}
        leak={state.leak}
        black={black}
      />
    </AbsoluteFill>
  );
};

export const MatchCutScene: React.FC<{ project: MatchCutProject; mediaOrigin?: string }> = ({ project, mediaOrigin }) => {
  const parsed = parseProject(project);
  if (!parsed.ok || parsed.project.compositionType !== 'matchcut') {
    throw new Error(`This match cut cannot be rendered: ${parsed.ok ? 'it is not a match cut project' : parsed.problems.join('; ')}`);
  }
  const errors = validateMatchCut({ content: parsed.project.content, canvas: parsed.project.canvas, assets: parsed.project.assets }).filter(
    (issue) => issue.severity === 'error',
  );
  if (errors.length > 0) {
    throw new Error(`This match cut cannot be rendered: ${errors.map((issue) => issue.message).join(' ')}`);
  }
  if (parsed.project.content.mode === 'words') return <WordMatchView project={parsed.project} />;
  return <MatchCutView project={parsed.project} mediaOrigin={mediaOrigin} />;
};
