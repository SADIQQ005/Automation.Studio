import React from 'react';

/**
 * The travel line: a smooth, flowing S-curve from one place to the next, drawn as a single brush stroke that
 * starts thin and swells toward its head as it grows, like ink pulled across the map. Used for routes and for
 * the trail a moving badge leaves behind it.
 */
export type TravelPoint = [number, number];

const smoothstep = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

/**
 * A flowing S-curve from `from` to `to`: it leaves to one side, crosses the straight line half way and arrives
 * from the other side. `side` (+1 or -1) picks which way it first swings; `bend` is how far, as a share of
 * the distance.
 */
export function travelCurve(from: TravelPoint, to: TravelPoint, side = 1, bend = 0.22, samples = 48): TravelPoint[] {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const span = Math.hypot(dx, dy);
  if (span < 1e-6) return [from, to];
  const nx = -dy / span;
  const ny = dx / span;
  const b = span * bend * side;
  const c1: TravelPoint = [from[0] + dx * 0.3 + nx * b, from[1] + dy * 0.3 + ny * b];
  const c2: TravelPoint = [from[0] + dx * 0.7 - nx * b, from[1] + dy * 0.7 - ny * b];
  const out: TravelPoint[] = [];
  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples;
    const u = 1 - t;
    out.push([
      u * u * u * from[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * to[0],
      u * u * u * from[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * to[1],
    ]);
  }
  return out;
}

/** The travel curve through several stops, one S-curve per leg, swinging alternate ways so the line flows. */
export function travelCurveThrough(stops: TravelPoint[], side = 1, bend = 0.22): TravelPoint[] {
  if (stops.length < 2) return stops;
  const out: TravelPoint[] = [];
  for (let k = 0; k < stops.length - 1; k += 1) {
    const leg = travelCurve(stops[k], stops[k + 1], k % 2 === 0 ? side : -side, bend);
    out.push(...(k === 0 ? leg : leg.slice(1)));
  }
  return out;
}

/** The point and direction a share of the way along a polyline (by length). */
export function travelPointAt(points: TravelPoint[], share: number): { p: TravelPoint; angle: number } | null {
  if (points.length < 2) return points.length ? { p: points[0], angle: 0 } : null;
  const lengths = [0];
  for (let i = 1; i < points.length; i += 1) lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const total = lengths[lengths.length - 1];
  const want = Math.max(0, Math.min(1, share)) * total;
  let i = 1;
  while (i < points.length - 1 && lengths[i] < want) i += 1;
  const seg = Math.max(1e-6, lengths[i] - lengths[i - 1]);
  const f = (want - lengths[i - 1]) / seg;
  const a = points[i - 1];
  const b = points[i];
  return { p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], angle: Math.atan2(b[1] - a[1], b[0] - a[0]) };
}

/**
 * The stroke itself: the whole curve's points, drawn up to `progress` of its length. Its width runs from
 * `minWidth` at the start to `maxWidth` toward the head, measured along the whole line, so the head swells as
 * it travels; the head is rounded off.
 */
export const TaperedLine: React.FC<{
  points: TravelPoint[];
  progress: number;
  color: string;
  maxWidth: number;
  minWidth?: number;
  opacity?: number;
}> = ({ points, progress, color, maxWidth, minWidth = maxWidth * 0.22, opacity = 1 }) => {
  if (points.length < 2 || progress <= 0) return null;
  const lengths = [0];
  for (let i = 1; i < points.length; i += 1) lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const total = lengths[lengths.length - 1];
  if (total < 0.5) return null;
  const upTo = Math.min(1, progress) * total;
  const drawn: { p: TravelPoint; s: number }[] = [];
  for (let i = 0; i < points.length; i += 1) {
    if (lengths[i] <= upTo) drawn.push({ p: points[i], s: lengths[i] / total });
    else {
      const seg = Math.max(1e-6, lengths[i] - lengths[i - 1]);
      const f = (upTo - lengths[i - 1]) / seg;
      const a = points[i - 1];
      const b = points[i];
      drawn.push({ p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], s: upTo / total });
      break;
    }
  }
  if (drawn.length < 2) return null;
  const widthAt = (s: number) => minWidth + (maxWidth - minWidth) * smoothstep(s / 0.85);
  const left: string[] = [];
  const right: string[] = [];
  for (let i = 0; i < drawn.length; i += 1) {
    const a = drawn[Math.max(0, i - 1)].p;
    const b = drawn[Math.min(drawn.length - 1, i + 1)].p;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / len;
    const ny = (b[0] - a[0]) / len;
    const half = widthAt(drawn[i].s) / 2;
    const [x, y] = drawn[i].p;
    left.push(`${(x + nx * half).toFixed(1)},${(y + ny * half).toFixed(1)}`);
    right.push(`${(x - nx * half).toFixed(1)},${(y - ny * half).toFixed(1)}`);
  }
  const head = drawn[drawn.length - 1];
  const tail = drawn[0];
  return (
    <g opacity={opacity}>
      <polygon points={[...left, ...right.reverse()].join(' ')} fill={color} strokeLinejoin="round" />
      <circle cx={tail.p[0]} cy={tail.p[1]} r={widthAt(0) / 2} fill={color} />
      <circle cx={head.p[0]} cy={head.p[1]} r={widthAt(head.s) / 2} fill={color} />
    </g>
  );
};
