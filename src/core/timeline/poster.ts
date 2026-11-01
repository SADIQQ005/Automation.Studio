/**
 * The poster look for the Timeline: orange year blocks with heavy black
 * figures beside black-and-white pictures, falling one on another and piling
 * up to the stop year; and the counter, one huge year rolling from year to
 * year. Everything here is pure, so the preview and the render agree.
 */
import { clamp, easingFn } from '../animation';
import { BUILT_IN_ICONS, ICON_PREFIX } from '../motion/icons';
import type { TimelineAnimation, TimelineContent, TimelineEntry } from '../types';
import { timelineFocusRange, timelineScrollFrames } from './timeline';

/**
 * A memorable thing from each year, mostly from economic history, with a
 * built-in picture for it. Years not listed get a picture picked at random
 * (the same one every time for that year).
 */
export const YEAR_MOMENTS: Record<number, { caption: string; icon: string }> = {
  1903: { caption: 'First powered flight', icon: 'plane' },
  1908: { caption: 'Ford Model T', icon: 'car' },
  1913: { caption: 'US Federal Reserve founded', icon: 'bank' },
  1914: { caption: 'Panama Canal opens', icon: 'ship' },
  1918: { caption: 'First World War ends', icon: 'flag' },
  1919: { caption: 'Treaty of Versailles', icon: 'document' },
  1923: { caption: 'German hyperinflation', icon: 'banknotes' },
  1927: { caption: 'Lindbergh flies the Atlantic', icon: 'plane' },
  1929: { caption: 'Wall Street Crash', icon: 'chart-down' },
  1930: { caption: 'Smoot–Hawley tariffs', icon: 'shield' },
  1931: { caption: 'Britain leaves the gold standard', icon: 'coins' },
  1933: { caption: 'The New Deal', icon: 'government' },
  1935: { caption: 'US Social Security Act', icon: 'document' },
  1936: { caption: "Keynes's General Theory", icon: 'document' },
  1939: { caption: 'Second World War begins', icon: 'flag' },
  1944: { caption: 'Bretton Woods conference', icon: 'bank' },
  1945: { caption: 'War ends; United Nations founded', icon: 'globe' },
  1947: { caption: 'GATT signed; the transistor', icon: 'chip' },
  1948: { caption: 'The Marshall Plan', icon: 'ship' },
  1949: { caption: "People's Republic of China", icon: 'flag' },
  1950: { caption: 'First credit card (Diners Club)', icon: 'banknotes' },
  1951: { caption: 'European Coal and Steel Community', icon: 'factory' },
  1956: { caption: 'The shipping container', icon: 'port' },
  1957: { caption: 'Treaty of Rome', icon: 'document' },
  1958: { caption: 'The Great Leap Forward', icon: 'wheat' },
  1960: { caption: 'OPEC founded', icon: 'oil-barrel' },
  1961: { caption: 'The Berlin Wall', icon: 'flag' },
  1962: { caption: 'Cuban Missile Crisis', icon: 'shield' },
  1964: { caption: 'The bullet train', icon: 'train' },
  1967: { caption: 'The first cash machine', icon: 'banknotes' },
  1969: { caption: 'Moon landing', icon: 'globe' },
  1970: { caption: 'The jumbo jet', icon: 'plane' },
  1971: { caption: 'Dollar leaves gold', icon: 'coins' },
  1972: { caption: 'Nixon goes to China', icon: 'flag' },
  1973: { caption: 'Oil crisis', icon: 'oil-pump' },
  1976: { caption: 'Apple founded', icon: 'chip' },
  1978: { caption: 'China opens up', icon: 'factory' },
  1979: { caption: 'Second oil shock', icon: 'oil-barrel' },
  1981: { caption: 'The IBM PC', icon: 'chip' },
  1982: { caption: 'Latin American debt crisis', icon: 'banknotes' },
  1985: { caption: 'The Plaza Accord', icon: 'banknotes' },
  1986: { caption: "London's Big Bang", icon: 'skyscrapers' },
  1987: { caption: 'Black Monday', icon: 'chart-down' },
  1989: { caption: 'The Berlin Wall falls', icon: 'crowd' },
  1990: { caption: "Japan's bubble bursts", icon: 'chart-down' },
  1991: { caption: 'Soviet Union dissolves', icon: 'flag' },
  1992: { caption: 'Black Wednesday', icon: 'coins' },
  1993: { caption: 'EU single market', icon: 'globe' },
  1994: { caption: 'NAFTA', icon: 'truck' },
  1995: { caption: 'World Trade Organization', icon: 'scales' },
  1997: { caption: 'Asian financial crisis', icon: 'chart-down' },
  1998: { caption: 'Russia defaults', icon: 'chart-down' },
  1999: { caption: 'The euro launches', icon: 'coins' },
  2000: { caption: 'Dot-com crash', icon: 'chart-down' },
  2001: { caption: 'China joins the WTO', icon: 'port' },
  2002: { caption: 'Euro notes and coins', icon: 'banknotes' },
  2007: { caption: 'The iPhone', icon: 'chip' },
  2008: { caption: 'Global financial crisis', icon: 'bank' },
  2009: { caption: 'Bitcoin', icon: 'coins' },
  2010: { caption: 'Eurozone debt crisis', icon: 'government' },
  2013: { caption: 'Belt and Road', icon: 'train' },
  2014: { caption: 'Oil price collapse', icon: 'oil-barrel' },
  2015: { caption: 'Paris climate agreement', icon: 'solar-panel' },
  2016: { caption: 'Brexit vote', icon: 'flag' },
  2018: { caption: 'US–China trade war', icon: 'shield' },
  2020: { caption: 'The pandemic', icon: 'hospital' },
  2021: { caption: 'Chip shortage', icon: 'chip' },
  2022: { caption: 'Inflation returns', icon: 'chart-up' },
  2023: { caption: 'The AI boom', icon: 'chip' },
};

/** The four-digit year in a label ("1956", "c. 1956", "FY1956"), if there is one. */
export function entryYear(label: string): number | null {
  const match = /(\d{3,4})/.exec(label);
  return match ? Number(match[1]) : null;
}

const hash = (text: string) => {
  let seed = 2166136261;
  for (const char of text) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  return seed >>> 0;
};

/** A repeatable number from 0 to 1 for a key. */
export function seeded(key: string): number {
  return (hash(key) % 10007) / 10007;
}

export interface EntryMoment {
  /** The picture: an uploaded asset id or a built-in icon id. */
  image: string;
  caption: string;
  /** Where it came from, for the editor. */
  source: 'chosen' | 'memorable' | 'random';
}

/** The picture and caption for a year card: the user's choice, a memorable moment, or a random picture. */
export function entryMoment(entry: TimelineEntry): EntryMoment {
  const year = entryYear(entry.label);
  const known = year !== null ? YEAR_MOMENTS[year] : undefined;
  const caption = entry.caption ?? known?.caption ?? '';
  if (entry.image) return { image: entry.image, caption, source: 'chosen' };
  if (known) return { image: `${ICON_PREFIX}${known.icon}`, caption, source: 'memorable' };
  const icon = BUILT_IN_ICONS[hash(entry.label || entry.id) % BUILT_IN_ICONS.length];
  return { image: icon.id, caption, source: 'random' };
}

/** The entries the animation walks through, in order, from the start year to the stop year. */
export function timelineSequence(content: TimelineContent): TimelineEntry[] {
  const { from, to } = timelineFocusRange(content.entries, content);
  const step = to >= from ? 1 : -1;
  const out: TimelineEntry[] = [];
  for (let index = from; ; index += step) {
    if (content.entries[index]) out.push(content.entries[index]);
    if (index === to) break;
  }
  return out;
}

/** Frames between one card and the next, and how long each fall takes. */
export function stackTiming(animation: TimelineAnimation, count: number, fps: number) {
  const scroll = timelineScrollFrames(animation);
  const slot = count > 1 ? scroll / (count - 1) : scroll;
  const fall = Math.max(6, Math.min(slot * 0.85, fps * 0.55));
  return { slot, fall, start: animation.startFrame };
}

/* ------------------------------------------------------------------ */
/* Stack                                                               */
/* ------------------------------------------------------------------ */

export interface StackCard {
  entry: TimelineEntry;
  /** Top-left of the card at rest, in frame pixels. */
  x: number;
  y: number;
  width: number;
  height: number;
  photoWidth: number;
  yearWidth: number;
  /** The picture on the left (true) or right of the year. */
  photoLeft: boolean;
  rotation: number;
  row: number;
}

export interface StackLayout {
  cards: StackCard[];
  /** The space left at the top of the frame for the title. */
  topMargin: number;
}

/** How many cards share each row, from the bottom up; the top row holds the stop year alone. */
function rowSizes(count: number): number[] {
  const pattern = [1, 2, 2, 1, 2, 2, 2, 1, 2];
  const rows: number[] = [];
  let left = count;
  let index = 0;
  while (left > 0) {
    let size = Math.min(pattern[index % pattern.length], left);
    // Leave the stop year on a row of its own.
    if (left - size === 0 && size === 2 && count > 1) size = 1;
    rows.push(size);
    left -= size;
    index += 1;
  }
  return rows;
}

export function yearBlockWidth(label: string, height: number): number {
  const chars = Math.max(1, Array.from(label).length);
  return Math.max(height * 1.25, chars * height * 0.33 + height * 0.36);
}

/** Lays the cards out as a pile like the poster: rows of one or two, nudged left and right, oldest at the bottom. */
export function stackLayout(
  sequence: TimelineEntry[],
  canvas: { width: number; height: number },
  cardHeight: number,
  tiltLast: boolean,
  hasTitle: boolean,
): StackLayout {
  const W = canvas.width;
  const H = canvas.height;
  const h = cardHeight * (H / 1080);
  const gapX = h * 0.14;
  const gapY = h * 0.13;
  const sizes = rowSizes(sequence.length);
  const cards: StackCard[] = [];
  let cursor = 0;
  let bottom = H - h * 0.55;
  sizes.forEach((size, row) => {
    const entries = sequence.slice(cursor, cursor + size);
    cursor += size;
    const widths = entries.map((entry) => {
      const yearWidth = yearBlockWidth(entry.label, h);
      const photoWidth = h * 1.6;
      return { yearWidth, photoWidth, width: yearWidth + photoWidth };
    });
    const rowWidth = widths.reduce((sum, item) => sum + item.width, 0) + gapX * (entries.length - 1);
    const key = sequence.map((entry) => entry.label).join('|');
    const jitter = (seeded(`${key}:row:${row}`) - 0.5) * Math.min(W * 0.22, Math.max(0, W - rowWidth - h));
    let x = (W - rowWidth) / 2 + jitter;
    entries.forEach((entry, index) => {
      const size2 = widths[index];
      const isLast = cards.length === sequence.length - 1;
      const r = seeded(`${entry.id}:${entry.label}`);
      cards.push({
        entry,
        x,
        y: bottom - h,
        width: size2.width,
        height: h,
        photoWidth: size2.photoWidth,
        yearWidth: size2.yearWidth,
        // Pictures sit on the outside of a pair, like the poster; single cards alternate.
        photoLeft: entries.length === 2 ? index === 0 : (row + Math.round(r)) % 2 === 0,
        rotation: isLast && tiltLast && sequence.length > 1 ? 9 : (r - 0.5) * 1.4,
        row,
      });
      x += size2.width + gapX;
    });
    bottom -= h + gapY;
  });
  return { cards, topMargin: hasTitle ? H * 0.2 : h * 0.6 };
}

export interface CardMotion {
  visible: boolean;
  /** Offset from the resting place while falling and settling. */
  dy: number;
  rotation: number;
  /** 0 before it starts falling, 1 once it has landed. */
  progress: number;
}

/** A card falling from above the frame, landing with a small bounce and settling to its tilt. */
export function cardMotionAt(card: StackCard, index: number, frame: number, timing: ReturnType<typeof stackTiming>, frameHeight: number): CardMotion {
  const begin = timing.start + index * timing.slot;
  if (frame < begin) return { visible: false, dy: 0, rotation: card.rotation, progress: 0 };
  const u = clamp((frame - begin) / timing.fall, 0, 1);
  const spin = (seeded(card.entry.id) - 0.5) * 16;
  if (u < 1) {
    // Gravity: slow at first, fastest as it hits.
    const drop = card.y + card.height * 1.6;
    return { visible: true, dy: -drop * (1 - u * u), rotation: card.rotation + spin * (1 - u), progress: u };
  }
  const after = (frame - begin - timing.fall) / Math.max(1, timing.fall * 0.7);
  if (after >= 1) return { visible: true, dy: 0, rotation: card.rotation, progress: 1 };
  const bounce = -Math.sin(Math.PI * after) * (1 - after) * card.height * 0.1;
  const wobble = Math.sin(Math.PI * 2 * after) * (1 - after) * 1.6;
  void frameHeight;
  return { visible: true, dy: bounce, rotation: card.rotation + wobble, progress: 1 };
}

/** How far the pile has moved down so the newest card stays in frame when the pile grows taller than the frame. */
export function stackCameraAt(layout: StackLayout, frame: number, timing: ReturnType<typeof stackTiming>): number {
  let shift = 0;
  layout.cards.forEach((card, index) => {
    const begin = timing.start + index * timing.slot;
    const p = clamp((frame - begin + timing.slot * 0.4) / Math.max(1, timing.fall + timing.slot * 0.4), 0, 1);
    const need = Math.max(0, layout.topMargin - card.y);
    shift = Math.max(shift, need * easingFn('ease-in-out-cubic')(p));
  });
  return shift;
}

/* ------------------------------------------------------------------ */
/* Counter                                                             */
/* ------------------------------------------------------------------ */

export interface CounterState {
  /** The card in front: the year last reached. */
  index: number;
  /** Seconds-free progress into the current card's entrance, 0 to 1. */
  cardProgress: number;
  /** The year shown, possibly between two years while rolling. */
  value: number | null;
  from: number | null;
  to: number | null;
  /** Roll progress between from and to, 0 to 1 (for counting straight from one listed year to the next). */
  roll: number;
}

/**
 * Where the counter is: each year holds for the dwell share of its slot and
 * then rolls on to the next; with "count between" it runs through every year
 * in between, otherwise each changing figure rolls once.
 */
export function counterAt(sequence: TimelineEntry[], animation: TimelineAnimation, frame: number): CounterState {
  const years = sequence.map((entry) => entryYear(entry.label));
  const count = sequence.length;
  const scroll = timelineScrollFrames(animation);
  const steps = Math.max(1, count - 1);
  const slot = scroll / steps;
  const local = frame - animation.startFrame;
  const dwell = clamp(animation.dwellRatio, 0, 0.9);
  if (count <= 1 || local <= 0) {
    return { index: 0, cardProgress: clamp(frame / 12, 0, 1), value: years[0] ?? null, from: years[0] ?? null, to: years[0] ?? null, roll: 0 };
  }
  const done = local >= scroll;
  const step = Math.min(steps - 1, Math.floor(local / slot));
  const within = local / slot - step;
  // Each year holds, then rolls on to the next at the end of its slot.
  const travel = done ? 1 : clamp((within - dwell) / Math.max(0.05, 1 - dwell), 0, 1);
  const eased = easingFn(animation.easing)(travel);
  const index = done ? count - 1 : step;
  const arrival = animation.startFrame + (done ? scroll : step * slot);
  const a = years[step];
  const b = years[Math.min(count - 1, step + 1)];
  const value = a !== null && b !== null ? a + (b - a) * eased : null;
  return { index, cardProgress: clamp((frame - arrival) / 12, 0, 1), value, from: a, to: b, roll: eased };
}

export interface OdometerDigit {
  /** The figure leaving and the one arriving. */
  current: number;
  next: number;
  /** How far the roll has gone, 0 to 1. */
  roll: number;
}

/** The digits of a year that may be part-way between two years, each rolling like an odometer. */
export function odometerDigits(value: number, digits: number, countBetween: boolean, from: number, to: number, roll: number): OdometerDigit[] {
  const out: OdometerDigit[] = [];
  for (let k = digits - 1; k >= 0; k -= 1) {
    const unit = 10 ** k;
    if (countBetween) {
      const v = Math.max(0, value);
      const base = Math.floor(v / unit);
      const frac = k === 0 ? v - Math.floor(v) : clamp((v % unit) - (unit - 1), 0, 1);
      out.push({ current: base % 10, next: (base + 1) % 10, roll: frac });
    } else {
      const a = Math.floor(from / unit) % 10;
      const b = Math.floor(to / unit) % 10;
      out.push({ current: a, next: b, roll: a === b ? 0 : roll });
    }
  }
  return out;
}
