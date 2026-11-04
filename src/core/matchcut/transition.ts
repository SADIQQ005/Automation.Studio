import type { CanvasSettings, MatchCutContent, MatchCutRamp, MatchCutShot } from '../types';

/**
 * The maths behind a match cut, kept free of React so it can be tested.
 *
 * Both shots are placed in one shared "match frame": a point on screen and a
 * size that the matching thing (a face, a wheel, a coin, a port crane) is
 * drawn at. The frame starts where the matching thing sits in the first shot
 * and ends where it sits in the second, so the first shot starts and the
 * second shot ends untouched, and at the cut both draw the matching thing in
 * the same place at the same size.
 */

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Where the picture sits in the frame before any move: filling it (cropped) or shown whole. */
export function fitRect(fit: 'cover' | 'contain', canvas: { width: number; height: number }, mediaW: number, mediaH: number): Rect {
  const w = mediaW > 0 ? mediaW : canvas.width;
  const h = mediaH > 0 ? mediaH : canvas.height;
  const scale = fit === 'cover' ? Math.max(canvas.width / w, canvas.height / h) : Math.min(canvas.width / w, canvas.height / h);
  const width = w * scale;
  const height = h * scale;
  return { x: (canvas.width - width) / 2, y: (canvas.height - height) / 2, width, height };
}

/** The matching point of a shot, in frame pixels. */
export function anchorPoint(shot: MatchCutShot, rect: Rect): Point {
  return { x: rect.x + rect.width * shot.anchorX, y: rect.y + rect.height * shot.anchorY };
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

/** The speed ramp: maps time through the move (0–1) to distance through the move (0–1). */
export function rampAt(ramp: MatchCutRamp, strength: number, p: number): number {
  const k = Math.max(1, strength);
  const t = clamp01(p);
  switch (ramp) {
    case 'slow-fast':
      return t ** k;
    case 'fast-slow':
      return 1 - (1 - t) ** k;
    case 'slow-fast-slow':
      return t < 0.5 ? 0.5 * (2 * t) ** k : 1 - 0.5 * (2 * (1 - t)) ** k;
    default:
      return t;
  }
}

/** The point in time (0–1 through the move) at which the ramp is halfway, which is where the cut lands. */
export function rampMidpoint(ramp: MatchCutRamp, strength: number): number {
  const k = Math.max(1, strength);
  if (ramp === 'slow-fast') return 0.5 ** (1 / k);
  if (ramp === 'fast-slow') return 1 - 0.5 ** (1 / k);
  return 0.5;
}

/** How fast the move is going at p, 0 (still) to 1 (its fastest). */
export function rampSpeed(ramp: MatchCutRamp, strength: number, p: number): number {
  const k = Math.max(1, strength);
  const h = 1e-3;
  const a = rampAt(ramp, strength, Math.max(0, p - h));
  const b = rampAt(ramp, strength, Math.min(1, p + h));
  const derivative = (b - a) / (Math.min(1, p + h) - Math.max(0, p - h));
  const peak = ramp === 'even' ? 1 : k;
  return clamp01(derivative / peak);
}

export interface CutWindow {
  /** Seconds the move starts and ends. */
  start: number;
  end: number;
  /** Seconds the cut lands (always the cutAt setting). */
  cut: number;
}

/** The move is placed so the cut lands exactly on `cutAt`, whatever the ramp. */
export function cutWindow(content: MatchCutContent): CutWindow {
  const { transition } = content;
  const duration = Math.max(0.05, transition.duration);
  const mid = rampMidpoint(transition.ramp, transition.rampStrength);
  const start = transition.cutAt - mid * duration;
  return { start, end: start + duration, cut: transition.cutAt };
}

export interface ShotState {
  /** Draw this shot at all. */
  visible: boolean;
  opacity: number;
  /** CSS transform applied around `origin` (the shot's matching point). */
  origin: Point;
  translate: Point;
  scale: number;
  rotate: number;
  /** Iris only: a circle the shot is seen through, in frame pixels. */
  clip: { cx: number; cy: number; r: number } | null;
}

export interface MatchCutFrame {
  /** 0 before the move, 1 after it. */
  progress: number;
  /** 0 to 1: how fast things are moving right now. */
  speed: number;
  a: ShotState;
  b: ShotState;
  /** B is drawn above A. */
  bOnTop: boolean;
  /** Motion blur, as an SVG blur deviation along x and y, in pixels. */
  blur: Point;
  /** How far the red and blue fringes pull apart, in pixels, along x and y. */
  chroma: Point;
  flash: number;
  leak: { opacity: number; x: number };
  shake: Point;
}

export interface MatchCutMedia {
  /** The natural size of each shot's picture. Unknown sizes fall back to the frame. */
  aWidth: number;
  aHeight: number;
  bWidth: number;
  bHeight: number;
}

const lerp = (from: number, to: number, t: number) => from + (to - from) * t;
const lerpPoint = (from: Point, to: Point, t: number): Point => ({ x: lerp(from.x, to.x, t), y: lerp(from.y, to.y, t) });

/** A smooth bump: 0 at the ends, 1 at the cut. */
const bump = (u: number) => Math.sin(Math.PI * clamp01(u));

/** A small deterministic wobble used for the shake. */
function wobble(seed: number): number {
  return Math.sin(seed * 12.9898) * 0.6 + Math.sin(seed * 4.1414 + 1.3) * 0.4;
}

function driftAt(drift: number, t: number, from: number, to: number): number {
  if (to <= from) return drift;
  return lerp(1, drift, clamp01((t - from) / (to - from)));
}

/**
 * Everything the scene needs to draw one frame of the match cut, at `t` seconds.
 */
export function matchCutFrameAt(
  t: number,
  content: MatchCutContent,
  canvas: CanvasSettings,
  media: MatchCutMedia,
): MatchCutFrame {
  const { shotA, shotB, transition, finish } = content;
  const W = canvas.width;
  const H = canvas.height;
  const clip = canvas.durationInFrames / canvas.fps;
  const centre: Point = { x: W / 2, y: H / 2 };
  const win = cutWindow(content);
  const duration = win.end - win.start;

  const rectA = fitRect(shotA.fit, canvas, media.aWidth, media.aHeight);
  const rectB = fitRect(shotB.fit, canvas, media.bWidth, media.bHeight);
  const pa = anchorPoint(shotA, rectA);
  const pb = anchorPoint(shotB, rectB);
  const sizeA = Math.max(1, shotA.anchorSize * H);
  const sizeB = Math.max(1, shotB.anchorSize * H);

  // Slow drifts while each shot is held: A up to the start of the move, B from its end.
  const driftA = driftAt(shotA.drift, t, 0, Math.max(0, win.start));
  const driftB = t <= win.end ? 1 : driftAt(shotB.drift, t, win.end, Math.max(win.end, clip));

  const p = clamp01((t - win.start) / duration);
  const u = rampAt(transition.ramp, transition.rampStrength, p);
  const moving = t > win.start && t < win.end;
  const speed = moving ? rampSpeed(transition.ramp, transition.rampStrength, p) : 0;
  const intensity = Math.max(1, transition.intensity);

  const hidden = (origin: Point): ShotState => ({
    visible: false,
    opacity: 0,
    origin,
    translate: { x: 0, y: 0 },
    scale: 1,
    rotate: 0,
    clip: null,
  });

  let a: ShotState;
  let b: ShotState;
  let bOnTop = true;

  if (transition.style === 'whip') {
    // One continuous strip: B rides in right behind A, so the frame is never empty.
    const horizontal = transition.direction === 'left' || transition.direction === 'right';
    const sign = transition.direction === 'left' || transition.direction === 'up' ? -1 : 1;
    const span = horizontal ? W : H;
    const offset = (amount: number): Point => (horizontal ? { x: sign * amount, y: 0 } : { x: 0, y: sign * amount });
    const before = t <= win.start;
    const after = t >= win.end;
    a = {
      visible: !after && u < 1,
      opacity: 1,
      origin: pa,
      translate: offset(span * u),
      scale: driftA,
      rotate: shotA.rotation * u,
      clip: null,
    };
    b = {
      visible: !before && u > 0,
      opacity: 1,
      origin: pb,
      translate: offset(span * (u - 1)),
      scale: driftB,
      rotate: shotB.rotation * (1 - u),
      clip: null,
    };
  } else {
    // The shared match frame: where the matching thing is drawn, and how big.
    const toward = lerpPoint(pa, centre, u);
    const away = lerpPoint(centre, pb, u);
    const point = lerpPoint(toward, away, u);
    const startSize = sizeA * driftA;
    const size = Math.exp(lerp(Math.log(startSize), Math.log(sizeB), u)) * intensity ** bump(u);
    const spin = transition.style === 'spin' ? transition.spinDegrees : 0;
    const sideA = clamp01(u / 0.5);
    const sideB = 1 - clamp01((u - 0.5) / 0.5);

    const place = (anchor: Point, natural: number, extraRotate: number, visible: boolean, opacity: number): ShotState => ({
      visible,
      opacity,
      origin: anchor,
      translate: { x: point.x - anchor.x, y: point.y - anchor.y },
      scale: size / natural,
      rotate: extraRotate,
      clip: null,
    });

    const before = t <= win.start;
    const after = t >= win.end;
    if (transition.style === 'dissolve') {
      const mix = u * u * (3 - 2 * u);
      a = place(pa, sizeA, shotA.rotation * sideA + spin * u, !after && mix < 1, 1);
      b = place(pb, sizeB, shotB.rotation * sideB + spin * (u - 1), !before && mix > 0, mix);
    } else if (transition.style === 'iris') {
      const open = clamp01((u - 0.5) / 0.5);
      a = place(pa, sizeA, shotA.rotation * sideA, !after, 1);
      b = place(pb, sizeB, shotB.rotation * sideB, u >= 0.5, 1);
      const diagonal = Math.hypot(W, H);
      const start = (size / 2) * 1.05;
      b.clip = after ? null : { cx: point.x, cy: point.y, r: lerp(start, diagonal, open ** 1.15) };
    } else {
      a = place(pa, sizeA, shotA.rotation * sideA + spin * u, u < 0.5, 1);
      b = place(pb, sizeB, shotB.rotation * sideB + spin * (u - 1), u >= 0.5, 1);
    }
    // Outside the move each shot sits in its own framing, with its drift.
    if (before) {
      a = { ...a, translate: { x: 0, y: 0 }, scale: driftA, rotate: 0 };
      b = hidden(pb);
    }
    if (after) {
      b = { ...b, translate: { x: 0, y: 0 }, scale: driftB, rotate: 0, opacity: 1, clip: null };
      a = hidden(pa);
    }
  }

  // Effects that follow the speed of the move or sit on the cut.
  const blurAmount = finish.motionBlur * speed;
  let blur: Point;
  let chroma: Point;
  const chromaPx = finish.chromatic * speed * W * 0.012;
  if (transition.style === 'whip') {
    const horizontal = transition.direction === 'left' || transition.direction === 'right';
    // For a whip, the strength stretches the smear.
    const along = blurAmount * W * 0.04 * intensity;
    blur = horizontal ? { x: along, y: 0 } : { x: 0, y: along };
    chroma = horizontal ? { x: chromaPx, y: 0 } : { x: 0, y: chromaPx };
  } else {
    const even = blurAmount * W * 0.012;
    blur = { x: even, y: even };
    chroma = { x: chromaPx, y: chromaPx * 0.35 };
  }

  const fromCut = t - win.cut;
  const flashWidth = Math.max(0.04, duration * 0.12);
  const flash = finish.flash * Math.exp(-((fromCut / flashWidth) ** 2));
  const leakBell = Math.exp(-((fromCut / Math.max(0.1, duration * 0.6)) ** 2));
  const leak = {
    opacity: finish.lightLeak * (0.15 + 0.85 * leakBell),
    x: lerp(-0.3, 1.3, clamp01((t - win.start + duration * 0.3) / (duration * 1.6))),
  };
  let shake: Point = { x: 0, y: 0 };
  if (finish.shake > 0 && fromCut >= 0 && fromCut < 0.6) {
    const decay = Math.exp(-fromCut / 0.15);
    const amp = finish.shake * H * 0.02 * decay;
    const step = Math.floor(t * canvas.fps);
    shake = { x: amp * wobble(step + 1), y: amp * wobble(step + 57) };
  }

  return { progress: u, speed, a, b, bOnTop, blur, chroma, flash, leak, shake };
}

/** How many composition frames of a shot's video exist after its trim. */
export function shotVideoFrames(shot: MatchCutShot, fps: number): number | null {
  if (shot.kind !== 'video' || !shot.videoDuration) return null;
  return Math.max(1, Math.floor(Math.max(0, shot.videoDuration - shot.trimStart) * fps));
}
