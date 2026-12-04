import { easingFn } from '../animation';
import type { MotionAnchor, MotionCameraKey, MotionContent, MotionElement } from '../types';
import { formatCounter, parseCounterTarget } from '../text/counter';

const clamp01 = (value: number) => (value < 0 ? 0 : value > 1 ? 1 : value);
const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
};

export interface ElementState {
  /** Nothing to draw this frame. */
  hidden: boolean;
  opacity: number;
  dx: number;
  dy: number;
  scale: number;
  rotate: number;
  blur: number;
  /** How much of the element a wipe shows, 0 to 1 from the left. */
  wipe: number;
  /** How much of a line, arrow or flow is drawn, 0 to 1. */
  draw: number;
  /** Share of the text typed so far, 0 to 1. */
  typed: number;
  /** Progress of a count-up, 0 to 1. */
  count: number;
  /** Progress of the pen marks that follow an entrance (underlines, highlighter swipes, double rules), 0 to 1. */
  mark: number;
  /** Seconds since the element started to enter. */
  since: number;
}

/**
 * Where an element is at a moment: its entrance, any loop, and its exit,
 * all from the time in seconds so the preview and the render agree.
 */
export function elementStateAt(element: MotionElement, t: number, clipSeconds: number): ElementState {
  const state: ElementState = { hidden: false, opacity: 1, dx: 0, dy: 0, scale: 1, rotate: 0, blur: 0, wipe: 1, draw: 1, typed: 1, count: 1, mark: 1, since: 0 };
  if (!element.enabled || t < element.enterAt) return { ...state, hidden: true, opacity: 0 };
  const ease = easingFn(element.easing);
  const raw = element.enterDuration <= 0 ? 1 : clamp01((t - element.enterAt) / element.enterDuration);
  const p = ease(raw);

  switch (element.enter) {
    case 'fade':
      state.opacity = p;
      break;
    case 'rise':
      state.opacity = clamp01(raw * 1.6);
      state.dy = (1 - p) * 70;
      break;
    case 'drop':
      state.opacity = clamp01(raw * 1.6);
      state.dy = -(1 - p) * 70;
      break;
    case 'from-left':
      state.opacity = clamp01(raw * 1.6);
      state.dx = -(1 - p) * 160;
      break;
    case 'from-right':
      state.opacity = clamp01(raw * 1.6);
      state.dx = (1 - p) * 160;
      break;
    case 'pop':
      state.opacity = clamp01(raw * 3);
      state.scale = raw >= 1 ? 1 : 0.4 + 0.6 * easeOutBack(raw);
      break;
    case 'zoom':
      state.opacity = p;
      state.scale = 0.7 + 0.3 * p;
      break;
    case 'wipe':
      state.wipe = p;
      break;
    case 'draw':
      state.draw = p;
      state.wipe = p;
      break;
    case 'type':
      state.typed = raw;
      break;
    case 'blur':
      state.opacity = p;
      state.blur = (1 - p) * 24;
      break;
    case 'none':
    default:
      break;
  }
  state.count = element.countUp ? p : 1;
  state.since = t - element.enterAt;
  // Marks are drawn once the words are mostly there, like a pen after the type.
  const markRaw = clamp01((t - element.enterAt - element.enterDuration * 0.55) / 0.55);
  state.mark = 1 - (1 - markRaw) ** 3;

  // While on screen.
  const since = t - element.enterAt;
  const amount = Math.max(0, element.loopAmount);
  if (element.loop === 'float') state.dy += Math.sin(since * 1.4) * 9 * amount;
  if (element.loop === 'pulse') state.scale *= 1 + Math.sin(since * 3) * 0.03 * amount;
  if (element.loop === 'drift') {
    const span = Math.max(1, (element.exitAt ?? clipSeconds) - element.enterAt);
    state.scale *= 1 + 0.08 * amount * clamp01(since / span);
  }

  // Leaving.
  if (element.exitAt !== null && t >= element.exitAt) {
    const q = element.exitDuration <= 0 ? 1 : clamp01((t - element.exitAt) / element.exitDuration);
    if (q >= 1 && element.exit !== 'none') return { ...state, hidden: true, opacity: 0 };
    const e = easingFn('ease-in-out-cubic')(q);
    switch (element.exit) {
      case 'fade':
        state.opacity *= 1 - e;
        break;
      case 'sink':
        state.opacity *= 1 - e;
        state.dy += e * 60;
        break;
      case 'to-left':
        state.opacity *= 1 - e;
        state.dx -= e * 160;
        break;
      case 'to-right':
        state.opacity *= 1 - e;
        state.dx += e * 160;
        break;
      case 'shrink':
        state.opacity *= 1 - e;
        state.scale *= 1 - 0.3 * e;
        break;
      case 'blur':
        state.opacity *= 1 - e;
        state.blur += e * 24;
        break;
      case 'none':
      default:
        if (q >= 1) return { ...state, hidden: true, opacity: 0 };
        break;
    }
  }
  state.opacity *= clamp01(element.opacity);
  if (state.opacity <= 0.001) state.hidden = true;
  return state;
}

/** Text as it is at this moment: typed so far, and any number counted up to. */
export function displayText(text: string, state: Pick<ElementState, 'typed' | 'count'>, countUp: boolean): string {
  let shown = text;
  if (countUp && state.count < 1) {
    const target = parseCounterTarget(text);
    if (target) {
      const raw = target.value * state.count;
      const value = target.decimals > 0 ? raw : Math.floor(raw);
      shown = formatCounter(value, target);
    }
  }
  if (state.typed < 1) {
    const chars = Array.from(shown);
    shown = chars.slice(0, Math.floor(chars.length * state.typed)).join('');
  }
  return shown;
}

export interface CameraView {
  x: number;
  y: number;
  zoom: number;
}

/**
 * The camera at a moment: it holds each keyframe's framing and moves to the
 * next as that keyframe's time arrives, plus a slow push across the clip.
 */
export function cameraAt(content: Pick<MotionContent, 'camera' | 'cameraEasing' | 'drift'>, t: number, clipSeconds: number, width = 1920, height = 1080): CameraView {
  const keys = [...content.camera].sort((a, b) => a.at - b.at);
  const home: CameraView = { x: width / 2, y: height / 2, zoom: 1 };
  let view = home;
  if (keys.length > 0) {
    // Each key is "arrive here by this time": the move takes MOVE seconds before it.
    const MOVE = 1.2;
    let current: CameraView = home;
    for (const key of keys) {
      const start = key.at - MOVE;
      if (t <= start) break;
      const target = asView(key);
      if (t >= key.at) {
        current = target;
        continue;
      }
      const p = easingFn(content.cameraEasing)(clamp01((t - start) / MOVE));
      current = {
        x: current.x + (target.x - current.x) * p,
        y: current.y + (target.y - current.y) * p,
        zoom: current.zoom * Math.pow(target.zoom / current.zoom, p),
      };
      break;
    }
    view = current;
  }
  const drift = 1 + Math.max(0, Math.min(0.3, content.drift)) * clamp01(t / Math.max(1, clipSeconds));
  return { ...view, zoom: view.zoom * drift };
}

const asView = (key: MotionCameraKey): CameraView => ({ x: key.x, y: key.y, zoom: Math.max(0.2, key.zoom) });

/** The SVG/CSS transform that puts the camera's point in the middle of the frame. */
export function cameraTransform(view: CameraView, width = 1920, height = 1080): string {
  return `translate(${(width / 2).toFixed(2)}px, ${(height / 2).toFixed(2)}px) scale(${view.zoom.toFixed(5)}) translate(${(-view.x).toFixed(2)}px, ${(-view.y).toFixed(2)}px)`;
}

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** The space an element takes up. Text without a set height is estimated from its size and lines. */
export function elementBox(element: MotionElement): Box {
  let height = element.height;
  if (element.kind === 'text') {
    const lines = Math.max(1, element.text.split('\n').length) + (element.textStyle === 'caption' && element.subtext ? element.subtext.split('\n').length * 0.8 : 0);
    const boxed = element.textStyle === 'box';
    height = Math.max(element.fontSize * (boxed ? 1.16 : 1.3) * lines + (element.textStyle === 'tag' ? element.fontSize * 0.6 : boxed ? element.fontSize * 0.64 : 0), 10);
    const width = boxed
      ? Math.max(...element.text.split('\n').map((line) => line.length)) * element.fontSize * 0.6 + element.fontSize * 1.24
      : Math.min(element.width, Math.max(...element.text.split('\n').map((line) => line.length)) * element.fontSize * 0.62 + element.fontSize);
    return { x0: element.x - width / 2, y0: element.y - height / 2, x1: element.x + width / 2, y1: element.y + height / 2 };
  }
  return {
    x0: element.x - element.width / 2,
    y0: element.y - height / 2,
    x1: element.x + element.width / 2,
    y1: element.y + height / 2,
  };
}

export interface Point {
  x: number;
  y: number;
}

/**
 * Where an anchor is: a fixed point, or the edge of an element. On "auto" the
 * edge facing the other end is used, so arrows leave and arrive cleanly.
 */
export function anchorPoint(anchor: MotionAnchor, elements: MotionElement[], towards: Point | null): Point {
  if (!anchor.elementId) return { x: anchor.x, y: anchor.y };
  const element = elements.find((entry) => entry.id === anchor.elementId);
  if (!element) return { x: anchor.x, y: anchor.y };
  const box = elementBox(element);
  const cx = (box.x0 + box.x1) / 2;
  const cy = (box.y0 + box.y1) / 2;
  const gap = 18;
  let side = anchor.side;
  if (side === 'auto') {
    if (!towards) side = 'center';
    else {
      const dx = (towards.x - cx) / Math.max(1, box.x1 - box.x0);
      const dy = (towards.y - cy) / Math.max(1, box.y1 - box.y0);
      side = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'right' : 'left') : dy >= 0 ? 'bottom' : 'top';
    }
  }
  const nudge = { x: anchor.x, y: anchor.y };
  switch (side) {
    case 'top':
      return { x: cx + nudge.x, y: box.y0 - gap + nudge.y };
    case 'bottom':
      return { x: cx + nudge.x, y: box.y1 + gap + nudge.y };
    case 'left':
      return { x: box.x0 - gap + nudge.x, y: cy + nudge.y };
    case 'right':
      return { x: box.x1 + gap + nudge.x, y: cy + nudge.y };
    case 'center':
    default:
      return { x: cx + nudge.x, y: cy + nudge.y };
  }
}

/** The centre of an anchor's element (or the point), used to aim the other end. */
export function anchorCentre(anchor: MotionAnchor, elements: MotionElement[]): Point {
  if (!anchor.elementId) return { x: anchor.x, y: anchor.y };
  const element = elements.find((entry) => entry.id === anchor.elementId);
  if (!element) return { x: anchor.x, y: anchor.y };
  const box = elementBox(element);
  return { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
}

export interface ArrowGeometry {
  path: string;
  head: string;
  start: Point;
  end: Point;
  /** The curve's control point, for following the path (tokens, pen strokes). */
  control: Point;
}

/** A gently curved arrow between two anchors, with its head along the final direction. */
export function arrowGeometry(element: MotionElement, elements: MotionElement[]): ArrowGeometry {
  const fromCentre = anchorCentre(element.from, elements);
  const toCentre = anchorCentre(element.to, elements);
  const start = anchorPoint(element.from, elements, toCentre);
  const endRaw = anchorPoint(element.to, elements, fromCentre);
  const dx = endRaw.x - start.x;
  const dy = endRaw.y - start.y;
  const length = Math.max(1, Math.hypot(dx, dy));
  const bend = Math.max(-1, Math.min(1, element.curve)) * 0.5;
  const control = { x: (start.x + endRaw.x) / 2 - dy * bend, y: (start.y + endRaw.y) / 2 + dx * bend };
  const headSize = element.head ? Math.max(14, element.strokeWidth * (element.arrowStyle === 'bold' ? 2.1 : 5)) : 0;
  // Stop the shaft short of the tip so the head covers its end.
  const tail = Math.atan2(endRaw.y - control.y, endRaw.x - control.x);
  const end = { x: endRaw.x - Math.cos(tail) * headSize * 0.6, y: endRaw.y - Math.sin(tail) * headSize * 0.6 };
  const path = `M${f(start.x)},${f(start.y)} Q${f(control.x)},${f(control.y)} ${f(end.x)},${f(end.y)}`;
  let head = '';
  if (element.head && length > 4) {
    const spread = element.arrowStyle === 'bold' ? 0.62 : 0.5;
    const left = { x: endRaw.x - headSize * Math.cos(tail - spread), y: endRaw.y - headSize * Math.sin(tail - spread) };
    const right = { x: endRaw.x - headSize * Math.cos(tail + spread), y: endRaw.y - headSize * Math.sin(tail + spread) };
    head = `M${f(endRaw.x)},${f(endRaw.y)} L${f(left.x)},${f(left.y)} L${f(right.x)},${f(right.y)} Z`;
  }
  return { path, head, start, end: endRaw, control };
}

const f = (value: number) => value.toFixed(1);

/**
 * Ribbons from several starting points to one target, weaving across each
 * other on the way, like approvals passing through layers of government.
 */
export function flowGeometry(element: MotionElement, elements: MotionElement[]): { paths: string[]; head: string; end: Point } {
  const targetCentre = anchorCentre(element.to, elements);
  const sources = element.sources.length > 0 ? element.sources : [element.from];
  const starts = sources.map((source) => anchorPoint(source, elements, targetCentre));
  const meanStart = starts.reduce((sum, point) => ({ x: sum.x + point.x / starts.length, y: sum.y + point.y / starts.length }), { x: 0, y: 0 });
  const end = anchorPoint(element.to, elements, meanStart);
  const headSize = element.head ? element.strokeWidth * 2.2 : 0;
  const direction = Math.atan2(end.y - meanStart.y, end.x - meanStart.x);
  const join = { x: end.x - Math.cos(direction) * headSize * 0.7, y: end.y - Math.sin(direction) * headSize * 0.7 };
  const wave = Math.max(0, Math.min(1, element.waviness));
  const paths = starts.map((start, index) => {
    const steps = 64;
    const dx = join.x - start.x;
    const dy = join.y - start.y;
    const length = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / length;
    const ny = dx / length;
    const amplitude = wave * Math.min(140, length * 0.12);
    const turns = 1.5 + (index % 3) * 0.5;
    const phase = index * 1.7;
    const points: string[] = [];
    for (let step = 0; step <= steps; step += 1) {
      const u = step / steps;
      // Leave sideways first, then sweep towards the target.
      const ease = u * u * (3 - 2 * u);
      const bx = start.x + dx * u;
      const by = start.y + dy * ease;
      const swing = Math.sin(u * Math.PI * turns + phase) * Math.sin(u * Math.PI) * amplitude;
      points.push(`${step === 0 ? 'M' : 'L'}${f(bx + nx * swing)},${f(by + ny * swing)}`);
    }
    return points.join(' ');
  });
  let head = '';
  if (element.head) {
    const left = { x: end.x - headSize * Math.cos(direction - 0.6), y: end.y - headSize * Math.sin(direction - 0.6) };
    const right = { x: end.x - headSize * Math.cos(direction + 0.6), y: end.y - headSize * Math.sin(direction + 0.6) };
    head = `M${f(end.x)},${f(end.y)} L${f(left.x)},${f(left.y)} L${f(right.x)},${f(right.y)} Z`;
  }
  return { paths, head, end };
}

/** The last moment anything is on screen, for fitting the clip to the story. */
export function lastMotionSecond(elements: MotionElement[]): number {
  let last = 0;
  for (const element of elements) {
    if (!element.enabled) continue;
    last = Math.max(
      last,
      element.enterAt + element.enterDuration,
      element.exitAt !== null ? element.exitAt + element.exitDuration : 0,
      // A balance can fill its pans, swap a drawing and tip long after it has entered.
      element.pansLoadAt ?? 0,
      element.tipAt !== null && element.tipAt !== undefined ? element.tipAt + (element.tipSeconds ?? 1.4) : 0,
      element.panSwapAt !== null && element.panSwapAt !== undefined ? element.panSwapAt + (element.panSwapSeconds ?? 0.6) : 0,
    );
  }
  return last;
}
