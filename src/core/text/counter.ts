import type { CounterSeparator, EasingName, TextCounterSettings } from '../types';
import { progressAt } from '../animation';
import { SANS_FONT_STACK } from '../fonts';

/** A condensed poster face where one is installed, falling back to Inter (squeezed by the tag). */
export const CONDENSED_FONT_STACK =
  '"DIN Condensed", "Oswald", "Bebas Neue", "Roboto Condensed", "Arial Narrow", "Inter Variable", "Inter", sans-serif';

export function defaultTextCounter(): TextCounterSettings {
  return {
    useTitle: true,
    to: 1_000_000_000_000,
    prefix: '$',
    suffix: '',
    decimals: 0,
    from: 0,
    separator: 'comma',
    scramble: true,
    keepCounting: true,
    perSecond: 1_250,
    entrance: 'pop',
    entranceFrames: 14,
    x: 0.5,
    y: 0.5,
    fontFamily: SANS_FONT_STACK,
    fontWeight: 700,
    fontSize: 132,
    squeeze: 0.74,
    letterSpacing: 2,
    textColor: '#2B1A2D',
    tagColor: '#F4EFE0',
    paddingX: 44,
    paddingY: 14,
    fixedWidth: true,
    tilt: 0,
    shadowColor: '#E9505C',
    shadowOffsetX: 14,
    shadowOffsetY: 26,
    stipple: 0.6,
    stippleColor: '#2B1A2D',
    roughness: 0.45,
    confetti: true,
    confettiColor: '#2E9D93',
    confettiCount: 130,
    confettiLength: 30,
    confettiThickness: 7,
    confettiBoil: 0.35,
    confettiBoilRate: 8,
    seed: 7,
  };
}

/** The teal the counter tag was designed on; offered as a one-click background. */
export const COUNTER_BACKGROUND = '#7CC6BB';

export interface CounterTarget {
  prefix: string;
  suffix: string;
  value: number;
  decimals: number;
  separator: CounterSeparator;
}

/**
 * Reads "$1,000,000,002,783", "£4.5bn", "12 400 km" or "€1.234,56" into the
 * symbol before, the number, the decimals and the thousands separator, so the
 * count prints exactly the way the title is written. Returns null when the
 * title holds no digits.
 */
export function parseCounterTarget(raw: string): CounterTarget | null {
  const text = raw.trim();
  const match = /^(.*?)(-?\d[\d,.  ]*\d|-?\d)(.*)$/su.exec(text);
  if (!match) return null;
  const [, prefix, numeric, suffix] = match;
  const negative = numeric.startsWith('-');
  const body = negative ? numeric.slice(1) : numeric;

  const lastComma = body.lastIndexOf(',');
  const lastDot = body.lastIndexOf('.');
  let decimalMark: ',' | '.' | null = null;
  if (lastComma >= 0 && lastDot >= 0) {
    decimalMark = lastComma > lastDot ? ',' : '.';
  } else if (lastDot >= 0) {
    // "1.5" is a decimal; "1.000.000" groups thousands.
    const groups = body.split('.');
    decimalMark = groups.length === 2 && groups[1].length !== 3 ? '.' : null;
  } else if (lastComma >= 0) {
    const groups = body.split(',');
    decimalMark = groups.length === 2 && groups[1].length !== 3 ? ',' : null;
  }

  let integerPart = body;
  let fraction = '';
  if (decimalMark) {
    const index = body.lastIndexOf(decimalMark);
    integerPart = body.slice(0, index);
    fraction = body.slice(index + 1).replace(/\D/g, '');
  }
  let separator: CounterSeparator = 'none';
  if (/,/.test(integerPart)) separator = 'comma';
  else if (/\./.test(integerPart)) separator = 'dot';
  else if (/[  ]/.test(integerPart)) separator = 'space';
  // A decimal comma with no grouping still prints its decimals with a comma.
  if (separator === 'none' && decimalMark === ',') separator = 'dot';

  const digits = integerPart.replace(/\D/g, '');
  if (!digits) return null;
  const value = Number(`${negative ? '-' : ''}${digits}${fraction ? `.${fraction}` : ''}`);
  if (!Number.isFinite(value)) return null;
  return { prefix, suffix, value, decimals: fraction.length, separator };
}

/** The final number, symbols and format the counter lands on. */
export function counterTarget(title: string, counter: TextCounterSettings): CounterTarget {
  const parsed = counter.useTitle ? parseCounterTarget(title) : null;
  if (parsed) return parsed;
  return {
    prefix: counter.prefix,
    suffix: counter.suffix,
    value: counter.to,
    decimals: Math.max(0, Math.min(6, Math.round(counter.decimals))),
    separator: counter.separator,
  };
}

const GROUP: Record<CounterSeparator, string> = { comma: ',', dot: '.', space: ' ', none: '' };

/** Prints a number with its symbols, grouping and fixed decimals. */
export function formatCounter(
  value: number,
  target: Pick<CounterTarget, 'prefix' | 'suffix' | 'decimals' | 'separator'>,
): string {
  const decimals = Math.max(0, Math.min(6, target.decimals));
  const negative = value < 0;
  const fixed = Math.abs(value).toFixed(decimals);
  const [whole, fraction] = fixed.split('.');
  const group = GROUP[target.separator];
  const grouped = group ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, group) : whole;
  const decimalMark = target.separator === 'dot' ? ',' : '.';
  const number = fraction ? `${grouped}${decimalMark}${fraction}` : grouped;
  return `${negative ? '-' : ''}${target.prefix}${number}${target.suffix}`;
}

export interface CounterTiming {
  startFrame: number;
  durationInFrames: number;
  easing: EasingName;
}

/**
 * The value on screen at a frame: the start value before the count, an eased
 * climb to the target over the preset's duration, then, if asked, a steady
 * climb of `perSecond` from there on.
 */
export function counterValueAt(
  frame: number,
  fps: number,
  timing: CounterTiming,
  counter: Pick<TextCounterSettings, 'from' | 'keepCounting' | 'perSecond'> &
    Partial<Pick<TextCounterSettings, 'scramble' | 'seed'>>,
  target: Pick<CounterTarget, 'value' | 'decimals'>,
): number {
  const progress = progressAt(frame, timing);
  const step = 10 ** -Math.max(0, target.decimals);
  const end = timing.startFrame + timing.durationInFrames;
  if (counter.keepCounting && frame > end && fps > 0) {
    const extra = (counter.perSecond * (frame - end)) / fps;
    return snap(target.value + extra, step, target.value <= target.value + extra);
  }
  if (progress >= 1) return target.value;
  const rising = target.value >= counter.from;
  let value = counter.from + (target.value - counter.from) * progress;
  // A fast count moves millions a frame, which would leave the low digits
  // frozen at 000. Scramble them within this frame's step so every digit
  // spins, the way a real counter blurs, without overshooting the last frame.
  if (counter.scramble !== false && frame > timing.startFrame) {
    const previous = counter.from + (target.value - counter.from) * progressAt(frame - 1, timing);
    const delta = Math.abs(value - previous);
    if (delta > step * 10) {
      const random = counterRandom(Math.floor(frame) * 7177 + (counter.seed ?? 0) * 131 + 17)();
      value = rising ? value - random * delta : value + random * delta;
    }
  }
  // Round towards the start so the count never shows the final value early.
  return snap(value, step, rising);
}

function snap(value: number, step: number, rising: boolean): number {
  const scaled = value / step;
  const rounded = rising ? Math.floor(scaled + 1e-9) : Math.ceil(scaled - 1e-9);
  return Number((rounded * step).toFixed(6));
}

/** Opacity, offset and scale of the tag while it arrives. */
export function counterEntranceAt(
  frame: number,
  startFrame: number,
  counter: Pick<TextCounterSettings, 'entrance' | 'entranceFrames'>,
): { opacity: number; scale: number; offsetY: number; rotate: number } {
  const length = Math.max(0, counter.entranceFrames);
  const t = length === 0 ? (frame >= startFrame ? 1 : 0) : Math.max(0, Math.min(1, (frame - startFrame) / length));
  switch (counter.entrance) {
    case 'pop': {
      // Overshoots once and settles: a stamped-on feel.
      const scale = t <= 0 ? 0.6 : 1 + Math.sin(t * Math.PI * 1.25) * 0.12 * (1 - t) - 0.4 * (1 - t) ** 3;
      return { opacity: Math.min(1, t * 3), scale, offsetY: 0, rotate: t >= 1 ? 0 : (1 - t) * -3 };
    }
    case 'slide-up': {
      const eased = 1 - (1 - t) ** 3;
      return { opacity: Math.min(1, t * 2), scale: 1, offsetY: (1 - eased) * 80, rotate: 0 };
    }
    case 'drop': {
      const eased = 1 - (1 - t) ** 3;
      const bounce = t > 0.6 ? Math.sin(((t - 0.6) / 0.4) * Math.PI) * 10 * (1 - t) : 0;
      return { opacity: Math.min(1, t * 3), scale: 1, offsetY: -(1 - eased) * 160 + bounce, rotate: 0 };
    }
    case 'fade':
      return { opacity: t, scale: 1, offsetY: 0, rotate: 0 };
    case 'none':
    default:
      return { opacity: frame >= startFrame ? 1 : 0, scale: 1, offsetY: 0, rotate: 0 };
  }
}

/** A small seeded generator so the dashes and dots are the same on every render. */
export function counterRandom(seed: number): () => number {
  let state = (Math.floor(seed) * 2654435761) >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface ConfettiDash {
  x: number;
  y: number;
  angle: number;
  length: number;
}

/**
 * Scattered dashes laid on a jittered grid so they cover the frame evenly
 * without clumping. The layout is fixed by the seed; the "boil" nudges each
 * dash a little on every redraw, held for 1/boilRate seconds like hand-drawn
 * animation.
 */
export function confettiDashes(
  width: number,
  height: number,
  frame: number,
  fps: number,
  counter: Pick<
    TextCounterSettings,
    'confettiCount' | 'confettiLength' | 'confettiBoil' | 'confettiBoilRate' | 'seed'
  >,
): ConfettiDash[] {
  const count = Math.max(0, Math.min(2000, Math.round(counter.confettiCount)));
  if (count === 0 || width <= 0 || height <= 0) return [];
  const aspect = width / height;
  const rows = Math.max(1, Math.round(Math.sqrt(count / aspect)));
  const cols = Math.max(1, Math.ceil(count / rows));
  const cellW = width / cols;
  const cellH = height / rows;
  const layout = counterRandom(counter.seed);
  const drawing =
    counter.confettiBoilRate > 0 && fps > 0 ? Math.floor((frame / fps) * counter.confettiBoilRate) : 0;
  const boil = counterRandom(counter.seed * 7919 + drawing * 104729 + 1);
  const boilAmount = Math.max(0, Math.min(1, counter.confettiBoil));
  const dashes: ConfettiDash[] = [];
  for (let index = 0; index < cols * rows && dashes.length < count; index += 1) {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const x = (col + 0.15 + layout() * 0.7) * cellW;
    const y = (row + 0.15 + layout() * 0.7) * cellH;
    const angle = layout() * 180;
    const length = counter.confettiLength * (0.75 + layout() * 0.5);
    const jx = (boil() - 0.5) * boilAmount * cellW * 0.12;
    const jy = (boil() - 0.5) * boilAmount * cellH * 0.12;
    const ja = (boil() - 0.5) * boilAmount * 30;
    dashes.push({ x: x + jx, y: y + jy, angle: angle + ja, length });
  }
  return dashes;
}

/** Seeded dots for the printed shadow, in a square tile of the given size. */
export function stippleDots(size: number, density: number, seed: number): Array<{ x: number; y: number; r: number }> {
  const amount = Math.max(0, Math.min(1, density));
  const count = Math.round(amount * size * size * 0.03);
  const random = counterRandom(seed * 31 + 3);
  return Array.from({ length: count }, () => ({
    x: random() * size,
    y: random() * size,
    r: 0.7 + random() * 1.1,
  }));
}
