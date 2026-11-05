/** Value maths shared by the motion meters and the map callouts. */

export const clamp01 = (value: number): number => (value < 0 ? 0 : value > 1 ? 1 : value);

/** How much of a meter is filled, from a value and its maximum. */
export function meterFraction(value: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0;
  return clamp01(value / max);
}

export interface MeterFormat {
  prefix?: string;
  suffix?: string;
  /** Fixed decimal places; omitted uses none for whole numbers and one otherwise. */
  decimals?: number | null;
  /** Shorten large numbers to 1.2k, 3.4M, 5.6B. */
  compact?: boolean;
}

const SCALES: { limit: number; divisor: number; suffix: string }[] = [
  { limit: 1e12, divisor: 1e12, suffix: 'T' },
  { limit: 1e9, divisor: 1e9, suffix: 'B' },
  { limit: 1e6, divisor: 1e6, suffix: 'M' },
  { limit: 1e3, divisor: 1e3, suffix: 'k' },
];

/** A clean, readable value for a meter or callout ("72%", "€4.2bn", "1.4M"). */
export function formatMeterValue(value: number, options: MeterFormat = {}): string {
  if (!Number.isFinite(value)) return '—';
  const prefix = options.prefix ?? '';
  const suffix = options.suffix ?? '';
  const compact = options.compact ?? false;
  const scale = compact && Math.abs(value) >= 1000 ? SCALES.find((entry) => Math.abs(value) >= entry.limit) : null;
  const shown = scale ? value / scale.divisor : value;
  const decimals =
    options.decimals === null || options.decimals === undefined
      ? Number.isInteger(shown)
        ? 0
        : 1
      : Math.max(0, Math.min(6, Math.round(options.decimals)));
  const text = shown.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${prefix}${text}${scale && !suffix ? scale.suffix : ''}${suffix}`;
}

/**
 * How far a ring gauge has turned at a moment, in radians. Starts at twelve
 * o'clock and goes clockwise; a full ring is a full turn.
 */
export function gaugeAngleAt(fraction: number, startRadians = -Math.PI / 2): number {
  return startRadians + clamp01(fraction) * Math.PI * 2;
}

/** A point on the gauge arc at a fraction of the ring. */
export function gaugePoint(cx: number, cy: number, radius: number, fraction: number, startRadians = -Math.PI / 2) {
  const angle = gaugeAngleAt(fraction, startRadians);
  return { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius };
}

/** Stroke dash values for a ring gauge (circumference, filled length). */
export function gaugeDash(fraction: number, radius: number): { circumference: number; dash: number } {
  const circumference = Math.PI * 2 * radius;
  return { circumference, dash: circumference * meterFraction(fraction, 1) };
}

/** How many segments of a segmented meter are filled. */
export function filledSegments(fraction: number, segments: number): number {
  const count = Math.max(0, Math.round(segments));
  if (count <= 0) return 0;
  return Math.round(meterFraction(fraction, 1) * count);
}
