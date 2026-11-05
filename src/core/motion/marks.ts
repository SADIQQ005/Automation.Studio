/**
 * The hand-made marks of the Marginal Notes look: a tapered red-pen arrow
 * with an open hooked head, a curly brace, a hand-drawn ring, a highlighter
 * swipe and a pen underline. All pure geometry, so a frame always draws the
 * same way; the wobble comes from a seed made from the element's id.
 */
import type { Point } from './animate';

/** A small repeatable random sequence from a string. */
export function seededRandom(key: string): () => number {
  let seed = 2166136261;
  for (const char of key) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  seed = (seed >>> 0) % 2147483646 || 7;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

const f = (value: number) => value.toFixed(1);

/** A point and direction on a quadratic curve. */
export function quadAt(a: Point, c: Point, b: Point, t: number): Point {
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
}

/** Locate a point by distance travelled, so a token keeps a steady speed on a curved path. */
export function quadLength(a: Point, c: Point, b: Point, samples = 64): number {
  let length = 0;
  let previous = a;
  for (let index = 1; index <= samples; index += 1) {
    const point = quadAt(a, c, b, index / samples);
    length += Math.hypot(point.x - previous.x, point.y - previous.y);
    previous = point;
  }
  return length;
}

export function quadAtDistance(a: Point, c: Point, b: Point, progress: number, samples = 64): Point {
  const target = Math.max(0, Math.min(1, progress)) * quadLength(a, c, b, samples);
  let travelled = 0;
  let previous = a;
  for (let index = 1; index <= samples; index += 1) {
    const point = quadAt(a, c, b, index / samples);
    const segment = Math.hypot(point.x - previous.x, point.y - previous.y);
    if (travelled + segment >= target) {
      const fraction = segment <= 0 ? 0 : (target - travelled) / segment;
      return quadAt(a, c, b, (index - 1 + fraction) / samples);
    }
    travelled += segment;
    previous = point;
  }
  return b;
}

export function quadAngle(a: Point, c: Point, b: Point, t: number): number {
  const dx = 2 * (1 - t) * (c.x - a.x) + 2 * t * (b.x - c.x);
  const dy = 2 * (1 - t) * (c.y - a.y) + 2 * t * (b.y - c.y);
  return Math.atan2(dy, dx);
}

export interface PenArrow {
  /** The tapered stroke, as a filled outline. */
  body: string;
  /** The centre line, for revealing the stroke as if drawn. */
  spine: string;
  /** The two hooked strokes of the open head. */
  hooks: string[];
  hookWidth: number;
}

/**
 * A red-pen arrow: thin at both ends and fuller in the middle, with a slight
 * hand wobble and an open head whose two strokes curl in.
 */
export function penArrow(a: Point, c: Point, b: Point, width: number, key: string, head = true): PenArrow {
  const random = seededRandom(key);
  const steps = 40;
  const left: Point[] = [];
  const right: Point[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const p = quadAt(a, c, b, t);
    const angle = quadAngle(a, c, b, t);
    const nx = -Math.sin(angle);
    const ny = Math.cos(angle);
    const swell = 0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 1.15));
    const w = width * swell * (0.92 + random() * 0.16);
    const jitter = (random() - 0.5) * width * 0.12;
    left.push({ x: p.x + nx * (w / 2 + jitter), y: p.y + ny * (w / 2 + jitter) });
    right.push({ x: p.x - nx * (w / 2 - jitter), y: p.y - ny * (w / 2 - jitter) });
  }
  const outline = [...left, ...right.reverse()];
  const body = outline.map((point, index) => `${index ? 'L' : 'M'}${f(point.x)},${f(point.y)}`).join(' ') + ' Z';
  const spine = `M${f(a.x)},${f(a.y)} Q${f(c.x)},${f(c.y)} ${f(b.x)},${f(b.y)}`;
  const hooks: string[] = [];
  if (head) {
    const angle = quadAngle(a, c, b, 0.97);
    const size = Math.max(16, width * 4.2);
    for (const side of [1, -1]) {
      const tail = { x: b.x - size * Math.cos(angle + side * 0.55), y: b.y - size * Math.sin(angle + side * 0.55) };
      // Bow each stroke a little outwards so the head looks hand-made.
      const mid = {
        x: (b.x + tail.x) / 2 + side * size * 0.12 * Math.sin(angle),
        y: (b.y + tail.y) / 2 - side * size * 0.12 * Math.cos(angle),
      };
      hooks.push(`M${f(tail.x)},${f(tail.y)} Q${f(mid.x)},${f(mid.y)} ${f(b.x)},${f(b.y)}`);
    }
  }
  return { body, spine, hooks, hookWidth: Math.max(2, width * 0.75) };
}

/**
 * A curly brace from one point to another, its point bulging to one side
 * (the left of the direction of travel when `side` is 1).
 */
export function bracePath(a: Point, b: Point, depth: number, side = 1): string {
  const length = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
  const ux = (b.x - a.x) / length;
  const uy = (b.y - a.y) / length;
  const nx = uy * side;
  const ny = -ux * side;
  const d = Math.min(depth, length / 4);
  const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const at = (base: Point, along: number, out: number) => `${f(base.x + ux * along + nx * out)},${f(base.y + uy * along + ny * out)}`;
  return [
    `M${f(a.x)},${f(a.y)}`,
    `Q${at(a, 0, d)} ${at(a, d, d)}`,
    `L${at(m, -d, d)}`,
    `Q${at(m, 0, d)} ${at(m, 0, d * 2)}`,
    `Q${at(m, 0, d)} ${at(m, d, d)}`,
    `L${at(b, -d, d)}`,
    `Q${at(b, 0, d)} ${f(b.x)},${f(b.y)}`,
  ].join(' ');
}

/**
 * A hand-drawn loop round a box: one and a bit turns of a slightly uneven
 * ellipse, starting top-left so the overlap sits where a hand would end.
 */
export function penCirclePath(cx: number, cy: number, rx: number, ry: number, key: string): string {
  const random = seededRandom(key);
  const steps = 56;
  const start = -Math.PI * 0.62;
  const sweep = Math.PI * 2.16;
  const wobbleA = 0.03 + random() * 0.03;
  const wobbleB = random() * Math.PI * 2;
  const tilt = (random() - 0.5) * 0.12;
  const points: string[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const u = i / steps;
    const angle = start + sweep * u;
    // The end spirals out a touch, so the loop does not close on itself.
    const grow = 1 + wobbleA * Math.sin(angle * 2 + wobbleB) + 0.06 * u;
    const x = Math.cos(angle) * rx * grow;
    const y = Math.sin(angle) * ry * grow;
    points.push(`${i ? 'L' : 'M'}${f(cx + x * Math.cos(tilt) - y * Math.sin(tilt))},${f(cy + x * Math.sin(tilt) + y * Math.cos(tilt))}`);
  }
  return points.join(' ');
}

/**
 * An organic highlighter swipe in a 100 × 100 box (stretched over the text):
 * ragged top and bottom edges and a slanted start, like a real marker.
 */
export function highlighterPath(key: string): string {
  const random = seededRandom(key);
  const top: string[] = [];
  const bottom: string[] = [];
  for (let i = 0; i <= 8; i += 1) {
    const x = (100 * i) / 8;
    top.push(`${f(x)},${f(8 + (random() - 0.5) * 9 + (i === 0 ? 6 : 0))}`);
    bottom.push(`${f(100 - x + (i === 0 ? 1.5 : 0))},${f(92 + (random() - 0.5) * 10)}`);
  }
  return `M${top.join(' L')} L${bottom.join(' L')} Z`;
}

/** A double red-pen underline in a 100 × 24 box: a firm stroke and a lighter second pass. */
export function underlinePaths(key: string): [string, string] {
  const random = seededRandom(key);
  const r = () => (random() - 0.5) * 4;
  return [
    `M0,${f(8 + r())} C30,${f(3 + r())} 60,${f(12 + r())} 100,${f(5 + r())}`,
    `M8,${f(19 + r())} C40,${f(15 + r())} 70,${f(21 + r())} 92,${f(16 + r())}`,
  ];
}
