import { clamp } from '../animation';
import type { Point } from './geometry';

/**
 * The "invasion" reveal: a highlight's colour advancing across a country.
 * Everything here works in the coordinates the country path is drawn in
 * (world-view pixels on a flat map, screen pixels on the globe), so the clip
 * lines up with the fill whatever the camera does.
 */

export type SpreadShape = 'radial' | 'sweep';

export interface SpreadInput {
  shape: SpreadShape;
  /** Where a radial spread starts. */
  origin: Point;
  /** Bounding box of the country being taken. */
  bounds: [Point, Point];
  /** 0 nothing taken, 1 the whole country. */
  progress: number;
  /** Direction a sweep travels, in degrees: 0 east, 90 north, 180 west, 270 south. */
  angle: number;
  /** 0 a clean geometric edge, 1 a very ragged front. */
  roughness: number;
  /** Fixes the shape of the ragged edge, so every render of a frame is identical. */
  seed: number;
}

export interface SpreadShapes {
  /** Closed polygon of the area taken so far (empty before the spread starts). */
  clip: string;
  /** The advancing edge only, for drawing a front line. */
  front: string;
}

const SAMPLES = 420;
const AMPLITUDE = 0.32;

export function hashSeed(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967295;
}

/**
 * Smooth, repeatable noise in about -1..1 along a coordinate `u` (radians for
 * a circle). The `drift` slowly moves the bumps as the front advances, so the
 * edge looks alive rather than like a stamped shape growing.
 */
export function frontNoise(u: number, seed: number, drift: number): number {
  // Broad bulges plus finer fingers, like a front pushing further along some roads than others.
  const frequencies = [4, 7, 11, 16, 23, 31];
  let sum = 0;
  let norm = 0;
  frequencies.forEach((base, k) => {
    const frequency = base + Math.floor(seed * 5);
    const phase = seed * 97.3 * (k + 1) + drift * (0.5 + k * 0.4);
    const weight = 1 / (1 + k * 0.45);
    sum += weight * Math.sin(frequency * u + phase);
    norm += weight;
  });
  return sum / norm;
}

const fmt = (point: Point) => `${point[0].toFixed(2)},${point[1].toFixed(2)}`;

function polyline(points: Point[], close: boolean): string {
  if (points.length === 0) return '';
  return `M${points.map(fmt).join('L')}${close ? 'Z' : ''}`;
}

export function spreadShapes(input: SpreadInput): SpreadShapes {
  const progress = clamp(input.progress, 0, 1);
  if (progress <= 0) return { clip: '', front: '' };
  const [[x0, y0], [x1, y1]] = input.bounds;
  const rough = clamp(input.roughness, 0, 1) * AMPLITUDE;
  const drift = progress * 3;

  if (input.shape === 'radial') {
    const [ox, oy] = input.origin;
    // Far enough that even the ragged edge's inward dips clear every corner at the end.
    const reach = Math.max(
      Math.hypot(x0 - ox, y0 - oy),
      Math.hypot(x1 - ox, y0 - oy),
      Math.hypot(x0 - ox, y1 - oy),
      Math.hypot(x1 - ox, y1 - oy),
      1,
    );
    const radius = ((reach * 1.04 + 2) / (1 - rough)) * progress;
    const points: Point[] = [];
    for (let index = 0; index < SAMPLES; index += 1) {
      const theta = (index / SAMPLES) * Math.PI * 2;
      const r = radius * (1 + rough * frontNoise(theta, input.seed, drift));
      points.push([ox + Math.cos(theta) * r, oy + Math.sin(theta) * r]);
    }
    const ring = polyline(points, true);
    return { clip: ring, front: ring };
  }

  // Sweep: a front line perpendicular to the direction of travel moves from
  // the trailing side of the country to past its leading side.
  const radians = (input.angle * Math.PI) / 180;
  const dir: Point = [Math.cos(radians), -Math.sin(radians)]; // screen y points down
  const perp: Point = [-dir[1], dir[0]];
  const corners: Point[] = [
    [x0, y0],
    [x1, y0],
    [x0, y1],
    [x1, y1],
  ];
  const along = corners.map(([x, y]) => x * dir[0] + y * dir[1]);
  const across = corners.map(([x, y]) => x * perp[0] + y * perp[1]);
  const aMin = Math.min(...along);
  const aMax = Math.max(...along);
  const cMin = Math.min(...across);
  const cMax = Math.max(...across);
  const depth = Math.max(1, aMax - aMin);
  const width = Math.max(1, cMax - cMin);
  const wiggle = rough * depth * 0.6;
  const pad = Math.max(depth, width) * 0.05 + 2;
  const front = aMin - wiggle - pad + (depth + wiggle * 2 + pad * 2) * progress;
  const toXY = (a: number, c: number): Point => [a * dir[0] + c * perp[0], a * dir[1] + c * perp[1]];
  const edge: Point[] = [];
  for (let index = 0; index <= SAMPLES; index += 1) {
    const t = index / SAMPLES;
    const c = cMin - pad + (width + pad * 2) * t;
    const a = front + wiggle * frontNoise(t * Math.PI * 2, input.seed, drift);
    edge.push(toXY(a, c));
  }
  const behind = aMin - wiggle - pad;
  const clip = polyline(
    [...edge, toXY(behind, cMax + pad), toXY(behind, cMin - pad)],
    true,
  );
  return { clip, front: polyline(edge, false) };
}
