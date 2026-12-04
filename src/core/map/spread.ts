import { clamp } from '../animation';
import type { Point } from './geometry';

/**
 * The "invasion" reveal: a highlight's colour advancing across a country.
 * Everything here works in the coordinates the country path is drawn in
 * (world-view pixels on a flat map, screen pixels on the globe), so the clip
 * lines up with the fill whatever the camera does.
 */

export type SpreadShape = 'radial' | 'sweep' | 'path';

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
  /** For a 'path' spread: the stops the front pushes through, in drawing coordinates. */
  path?: Point[];
  /** For a 'path' spread: 1 takes the whole country in the end; less holds a corridor along the path. */
  reach?: number;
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

  if (input.shape === 'path' && input.path && input.path.length >= 2) return pathSpread(input, progress, rough);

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

/** Share of a full path spread spent pushing along the stops; the rest widens out over the country. */
export const PATH_PUSH_SHARE = 0.78;

/** How far along its path a path spread's front is at a given progress (0 to 1). */
export function pathFrontAt(progress: number, reach = 1): number {
  const p = clamp(progress, 0, 1);
  return reach >= 0.999 ? Math.min(1, p / PATH_PUSH_SHARE) : p;
}

/**
 * The front pushes along the path from its first stop, through each stop in
 * turn, as a spearhead that widens behind it, the way an army's hold spreads
 * out from the roads it took. Built as overlapping ragged discs (an SVG
 * clip unions them). A full reach then widens over the whole country; a
 * partial one holds the corridor for the next beat to carry on from.
 */
function pathSpread(input: SpreadInput, progress: number, rough: number): SpreadShapes {
  const path = input.path!;
  const reach = clamp(input.reach ?? 1, 0, 1);
  const [[x0, y0], [x1, y1]] = input.bounds;
  const diag = Math.max(1, Math.hypot(x1 - x0, y1 - y0));
  const lengths = [0];
  for (let index = 1; index < path.length; index += 1) {
    lengths.push(lengths[index - 1] + Math.hypot(path[index][0] - path[index - 1][0], path[index][1] - path[index - 1][1]));
  }
  const total = lengths[lengths.length - 1];
  const full = reach >= 0.999;
  const along = pathFrontAt(progress, reach) * total;
  const widen = full ? Math.max(0, (progress - PATH_PUSH_SHARE) / (1 - PATH_PUSH_SHARE)) : 0;
  const pointAt = (distance: number): Point => {
    let index = 1;
    while (index < path.length - 1 && lengths[index] < distance) index += 1;
    const span = Math.max(1e-6, lengths[index] - lengths[index - 1]);
    const t = clamp((distance - lengths[index - 1]) / span, 0, 1);
    const a = path[index - 1];
    const b = path[index];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  const tipWidth = diag * 0.04;
  const growth = full ? 0.5 : 0.2 + 0.45 * reach;
  // Discs sit at fixed distances along the path (plus one at the tip), each with its own fixed
  // ragged edge, so ground already taken holds still from frame to frame and only grows.
  // The spacing follows the size of the place, so a small island fills as one front rather than a few blobs.
  const step = Math.max(diag * 0.004, Math.min(diag * 0.02, Math.max(total, 1e-6) / 40));
  const distances: number[] = [];
  for (let k = 0; k * step < along && k < 400; k += 1) distances.push(k * step);
  distances.push(along);
  const rings: string[] = [];
  const SIDES = 44;
  distances.forEach((distance, k) => {
    const [cx, cy] = pointAt(distance);
    const radius = tipWidth + (along - distance) * growth + widen * diag * 1.15;
    const tip = k === distances.length - 1;
    const seed = tip ? input.seed : (input.seed + k * 0.0713) % 1;
    const points: Point[] = [];
    for (let side = 0; side < SIDES; side += 1) {
      const theta = (side / SIDES) * Math.PI * 2;
      const r = radius * (1 + rough * 0.55 * frontNoise(theta, seed, 0));
      points.push([cx + Math.cos(theta) * r, cy + Math.sin(theta) * r]);
    }
    rings.push(polyline(points, true));
  });
  return { clip: rings.join(''), front: '' };
}
