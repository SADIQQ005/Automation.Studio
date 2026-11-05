import { clamp } from '../animation';
import type { CanvasSettings, VintageAnimation, VintageAspect, VintageContent, VintageLook } from '../types';

/**
 * Old-film effects as pure functions of the frame. Every "random" choice comes
 * from a seeded generator keyed on the film frame, so a frame renders the same
 * way every time and the preview matches the export exactly.
 */

/** A small, fast, seeded generator (mulberry32). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function mix(...parts: number[]): number {
  let hash = 2166136261;
  for (const part of parts) {
    hash ^= Math.floor(part) | 0;
    hash = Math.imul(hash, 16777619);
    hash ^= hash >>> 13;
  }
  return hash >>> 0;
}

export interface FilmFrame {
  /** Which film frame is on screen (changes at the film rate). */
  index: number;
  /** The composition frame that film frame starts on, used to sample the source. */
  sourceFrame: number;
}

/** Holds each picture for several composition frames at a low film rate, like an old projector. */
export function filmFrameAt(frame: number, fps: number, filmRate: number): FilmFrame {
  if (!filmRate || filmRate <= 0 || filmRate >= fps) return { index: frame, sourceFrame: frame };
  const step = fps / filmRate;
  const index = Math.floor(frame / step);
  return { index, sourceFrame: Math.round(index * step) };
}

/** Exposure multiplier for a film frame: frame-to-frame jumps plus a slow pulse. */
export function flickerAt(index: number, amount: number): number {
  if (amount <= 0) return 1;
  const random = seededRandom(mix(index, 7151))() * 2 - 1;
  const slow = Math.sin(index * 0.31) * 0.5 + Math.sin(index * 0.071 + 1.3) * 0.5;
  return 1 + clamp(amount, 0, 1) * 0.2 * (random * 0.65 + slow * 0.35);
}

/** Gate weave: the picture's small wander, in pixels. */
export function weaveAt(index: number, amount: number): { x: number; y: number } {
  if (amount <= 0) return { x: 0, y: 0 };
  const random = seededRandom(mix(index, 3313));
  const x = Math.sin(index * 0.23) * 0.6 + (random() * 2 - 1) * 0.4;
  const y = Math.sin(index * 0.17 + 2.1) * 0.35 + (random() * 2 - 1) * 0.25;
  return { x: x * amount, y: y * amount };
}

export interface Scratch {
  x: number;
  top: number;
  bottom: number;
  width: number;
  opacity: number;
  light: boolean;
}

const SCRATCH_TRACKS = 8;

/**
 * Vertical scratches. Each of a few tracks switches on for a run of film
 * frames and drifts slowly sideways while on, the way a scratch on a moving
 * print stays put for a moment then disappears.
 */
export function scratchesAt(index: number, amount: number, width: number, height: number): Scratch[] {
  if (amount <= 0) return [];
  const out: Scratch[] = [];
  const chance = clamp(amount, 0, 1) * 0.55;
  for (let track = 0; track < SCRATCH_TRACKS; track += 1) {
    const trackRandom = seededRandom(mix(track, 911));
    const run = 4 + Math.floor(trackRandom() * 14);
    const offset = Math.floor(trackRandom() * run);
    const segment = Math.floor((index + offset) / run);
    const random = seededRandom(mix(track, segment, 4441));
    if (random() > chance) continue;
    const baseX = random() * width;
    const drift = (random() * 2 - 1) * 0.8;
    const within = (index + offset) % run;
    const jitter = (seededRandom(mix(track, index, 77))() * 2 - 1) * 1.2;
    const full = random() < 0.6;
    const top = full ? 0 : random() * height * 0.5;
    out.push({
      x: baseX + drift * within + jitter,
      top,
      bottom: full ? height : Math.min(height, top + height * (0.3 + random() * 0.6)),
      width: 0.8 + random() * 1.8,
      opacity: 0.25 + random() * 0.45,
      light: random() < 0.55,
    });
  }
  return out;
}

export interface DustSpeck {
  x: number;
  y: number;
  rx: number;
  ry: number;
  rotation: number;
  opacity: number;
  light: boolean;
  /** A hair: a thin curved line rather than a blob. */
  hair: boolean;
}

/** Dust and hairs: new specks on every film frame, as each frame of a print carries its own dirt. */
export function dustAt(index: number, amount: number, width: number, height: number): DustSpeck[] {
  if (amount <= 0) return [];
  const random = seededRandom(mix(index, 2027));
  const count = Math.floor(clamp(amount, 0, 1) * 14 * (0.5 + random()));
  const scale = Math.min(width, height) / 1080;
  const out: DustSpeck[] = [];
  for (let item = 0; item < count; item += 1) {
    const hair = random() < 0.12;
    const size = (hair ? 18 + random() * 40 : 1.5 + Math.pow(random(), 3) * 9) * scale;
    out.push({
      x: random() * width,
      y: random() * height,
      rx: size,
      ry: hair ? size * 0.35 : size * (0.5 + random() * 0.6),
      rotation: random() * 180,
      opacity: 0.35 + random() * 0.5,
      light: random() < 0.35,
      hair,
    });
  }
  return out;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const ASPECT_RATIO: Record<Exclude<VintageAspect, 'full' | 'tv'>, number> = {
  '4:3': 4 / 3,
  '1.37:1': 1.37,
};

/** Where the old-television window sits: a share of the frame height, at its own ratio, shifted sideways if asked. */
export function tvWindow(
  tv: { height: number; ratio: number; offsetX: number } | undefined,
  canvas: CanvasSettings,
): Rect {
  const share = clamp(tv?.height ?? 0.88, 0.3, 1);
  const ratio = clamp(tv?.ratio ?? 1.38, 0.5, 3);
  const height = Math.round(canvas.height * share);
  const width = Math.min(canvas.width, Math.round(height * ratio));
  const x = Math.round((canvas.width - width) / 2 + clamp(tv?.offsetX ?? 0, -0.5, 0.5) * canvas.width);
  return { x: clamp(x, 0, canvas.width - width), y: Math.round((canvas.height - height) / 2), width, height };
}

/** The picture area inside the frame: full, or a narrower old-film frame centred with black bars. */
export function pictureArea(
  aspect: VintageAspect,
  canvas: CanvasSettings,
  tv?: { height: number; ratio: number; offsetX: number },
): Rect {
  if (aspect === 'full') return { x: 0, y: 0, width: canvas.width, height: canvas.height };
  if (aspect === 'tv') return tvWindow(tv, canvas);
  const ratio = ASPECT_RATIO[aspect];
  const width = Math.min(canvas.width, Math.round(canvas.height * ratio));
  const height = Math.min(canvas.height, Math.round(width / ratio));
  return { x: Math.round((canvas.width - width) / 2), y: Math.round((canvas.height - height) / 2), width, height };
}

/**
 * Where the source sits inside the picture area. Cover fills the area
 * (cropping), contain shows all of it; zoom pushes in around the focus point
 * and never reveals an edge when covering.
 */
export function mediaRect(
  fit: VintageContent['fit'],
  area: Rect,
  mediaWidth: number,
  mediaHeight: number,
  zoom = 1,
  focusX = 0.5,
  focusY = 0.5,
): Rect {
  const w = Math.max(1, mediaWidth);
  const h = Math.max(1, mediaHeight);
  const fitScale = fit === 'cover' ? Math.max(area.width / w, area.height / h) : Math.min(area.width / w, area.height / h);
  const scale = fitScale * Math.max(0.1, zoom);
  const width = w * scale;
  const height = h * scale;
  let x = area.x + area.width / 2 - width * clamp(focusX, 0, 1);
  let y = area.y + area.height / 2 - height * clamp(focusY, 0, 1);
  // Keep the picture covering the area when it is big enough to.
  if (width >= area.width) x = clamp(x, area.x + area.width - width, area.x);
  else x = area.x + (area.width - width) / 2;
  if (height >= area.height) y = clamp(y, area.y + area.height - height, area.y);
  else y = area.y + (area.height - height) / 2;
  return { x, y, width, height };
}

/** The slow push for a still: zoom eased from start to end across the clip. */
export function zoomAt(frame: number, durationInFrames: number, zoomStart: number, zoomEnd: number): number {
  const t = clamp(frame / Math.max(1, durationInFrames - 1), 0, 1);
  const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  return zoomStart + (zoomEnd - zoomStart) * eased;
}

/** Opacity of the black overlay for the fade up at the start and down at the end. */
export function blackOverlayAt(frame: number, durationInFrames: number, animation: VintageAnimation): number {
  let opacity = 0;
  if (animation.fadeInFrames > 0 && frame < animation.fadeInFrames) {
    opacity = Math.max(opacity, 1 - frame / animation.fadeInFrames);
  }
  const fromEnd = durationInFrames - 1 - frame;
  if (animation.fadeOutFrames > 0 && fromEnd < animation.fadeOutFrames) {
    opacity = Math.max(opacity, 1 - fromEnd / animation.fadeOutFrames);
  }
  return clamp(opacity, 0, 1);
}

/** The "shadow box": a dark, softly feathered frame drawn inside the picture area. */
export function vignetteStyle(look: VintageLook, area: Rect): Record<string, string> {
  const amount = clamp(look.vignetteAmount, 0, 1);
  if (amount <= 0) return {};
  const shortSide = Math.min(area.width, area.height);
  if (look.vignetteShape === 'oval') {
    const inner = clamp(1 - look.vignetteSize * 1.6, 0, 0.95);
    const softEnd = clamp(inner + 0.15 + look.vignetteSoftness * 0.6, inner + 0.05, 1.2);
    return {
      background: `radial-gradient(ellipse at center, rgba(0,0,0,0) ${(inner * 70).toFixed(1)}%, rgba(0,0,0,${(amount * 0.9).toFixed(3)}) ${(softEnd * 70).toFixed(1)}%, rgba(0,0,0,${amount.toFixed(3)}) 100%)`,
    };
  }
  const spread = shortSide * clamp(look.vignetteSize, 0, 1) * 0.18;
  const blur = shortSide * (0.04 + clamp(look.vignetteSoftness, 0, 1) * 0.36);
  return {
    boxShadow: `inset 0 0 ${blur.toFixed(1)}px ${spread.toFixed(1)}px rgba(0,0,0,${amount.toFixed(3)}), inset 0 0 ${(blur * 0.35).toFixed(1)}px ${(spread * 0.35).toFixed(1)}px rgba(0,0,0,${(amount * 0.6).toFixed(3)})`,
  };
}

/** The CSS filter on the source picture for one film frame. */
export function pictureFilter(look: VintageLook, flicker: number): string {
  const parts = [
    `grayscale(${clamp(look.monochrome, 0, 1).toFixed(3)})`,
    `brightness(${(clamp(look.brightness, 0, 3) * flicker).toFixed(4)})`,
    `contrast(${clamp(look.contrast, 0, 3).toFixed(3)})`,
  ];
  if (look.blur > 0) parts.push(`blur(${clamp(look.blur, 0, 20).toFixed(2)}px)`);
  return parts.join(' ');
}

/**
 * A soft, rounded edge for the picture: a CSS mask that is opaque in the
 * middle and fades to transparent over `softness` pixels at the edges, with
 * rounded corners. Over the black background the picture melts into black
 * instead of ending on a hard line. Returns an empty object for a hard edge.
 */
export function edgeMaskStyle(width: number, height: number, radius: number, softness: number): Record<string, string> {
  const soft = clamp(softness, 0, Math.min(width, height) / 4);
  if (soft <= 0) return {};
  const inset = soft * 1.15;
  const r = clamp(radius, 0, Math.min(width, height) / 2);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<filter id="f" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${(soft / 2.2).toFixed(2)}"/></filter>` +
    `<rect x="${inset.toFixed(2)}" y="${inset.toFixed(2)}" width="${(width - inset * 2).toFixed(2)}" height="${(height - inset * 2).toFixed(2)}" rx="${r.toFixed(2)}" ry="${r.toFixed(2)}" fill="#fff" filter="url(#f)"/>` +
    `</svg>`;
  const url = `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
  return {
    maskImage: url,
    WebkitMaskImage: url,
    maskSize: '100% 100%',
    WebkitMaskSize: '100% 100%',
    maskRepeat: 'no-repeat',
    WebkitMaskRepeat: 'no-repeat',
  };
}

/** How visible the title is on a frame: faded in from its start, and out at its end frame if it has one. */
export function textOpacityAt(
  frame: number,
  text: { show: boolean; startFrame: number; fadeFrames: number; endFrame: number | null },
): number {
  if (!text.show) return 0;
  const fade = Math.max(0, text.fadeFrames);
  const fadeIn = fade === 0 ? (frame >= text.startFrame ? 1 : 0) : clamp((frame - text.startFrame) / fade, 0, 1);
  if (text.endFrame === null) return fadeIn;
  const fadeOut = fade === 0 ? (frame >= text.endFrame ? 0 : 1) : 1 - clamp((frame - text.endFrame) / fade, 0, 1);
  return Math.min(fadeIn, fadeOut);
}
