import type { ChartDataset, ChartMoment, ChartMomentKind, ChartMomentSide } from '../types';

let momentCounter = 0;

export function newChartMoment(overrides: Partial<ChartMoment> = {}): ChartMoment {
  momentCounter += 1;
  return {
    id: `moment-${Date.now().toString(36)}-${momentCounter}`,
    enabled: true,
    kind: 'circle',
    category: '',
    categoryEnd: null,
    series: null,
    text: '',
    at: 2,
    until: null,
    drawSeconds: 0.7,
    fadeSeconds: 0.5,
    dimOthers: 0.6,
    zoom: 1,
    color: null,
    labelSide: 'auto',
    ...overrides,
  };
}

export const MOMENT_KIND_LABELS: Record<ChartMomentKind, string> = {
  circle: 'Circle it',
  arrow: 'Point an arrow',
  highlight: 'Highlight it',
  period: 'Shade a period',
};

const clamp01 = (value: number) => (value < 0 ? 0 : value > 1 ? 1 : value);
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export interface MomentState {
  /** 0 before the moment, 1 once fully on, back to 0 after it lets go. */
  presence: number;
  /** How much of the circle, arrow or band has been drawn, 0 to 1 (stays 1 while letting go). */
  draw: number;
  /** Opacity of the label: it follows the drawing, then fades with the moment. */
  label: number;
}

/** Where a moment is on a frame. */
export function momentStateAt(moment: ChartMoment, frame: number, fps: number): MomentState {
  const off = { presence: 0, draw: 0, label: 0 };
  if (!moment.enabled || fps <= 0) return off;
  const t = frame / fps;
  if (t < moment.at) return off;
  const drawLength = Math.max(0.01, moment.drawSeconds);
  const fadeLength = Math.max(0.01, moment.fadeSeconds);
  const rising = clamp01((t - moment.at) / drawLength);
  const falling = moment.until === null ? 1 : clamp01((moment.until - t) / fadeLength);
  if (falling <= 0) return off;
  const draw = easeOutCubic(rising);
  const presence = easeInOut(Math.min(clamp01(rising * 1.6), falling));
  const label = Math.min(clamp01((rising - 0.45) / 0.4), falling);
  return { presence, draw, label: easeInOut(label) };
}

/** The moment that is most on at a frame, with its state, or null. */
export function activeMomentAt(
  moments: ChartMoment[],
  frame: number,
  fps: number,
): { moment: ChartMoment; state: MomentState } | null {
  let best: { moment: ChartMoment; state: MomentState } | null = null;
  for (const moment of moments) {
    const state = momentStateAt(moment, frame, fps);
    if (state.presence > 0 && (!best || state.presence >= best.state.presence)) best = { moment, state };
  }
  return best;
}

/** Category and series indexes a moment points at; -1 for "every series". */
export interface MomentTarget {
  categoryIndex: number;
  categoryEndIndex: number;
  seriesIndex: number;
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function momentTarget(moment: ChartMoment, dataset: ChartDataset, chartType: 'line' | 'bar' | 'pie'): MomentTarget | null {
  const categoryIndex = dataset.categories.findIndex((category) => sameName(category, moment.category));
  if (categoryIndex < 0) return null;
  let categoryEndIndex = categoryIndex;
  if (moment.kind === 'period' && moment.categoryEnd) {
    const end = dataset.categories.findIndex((category) => sameName(category, moment.categoryEnd ?? ''));
    if (end >= 0) categoryEndIndex = end;
  }
  let seriesIndex = moment.series ? dataset.series.findIndex((series) => sameName(series.name, moment.series ?? '')) : -1;
  if (seriesIndex < 0 && chartType === 'line') seriesIndex = 0;
  if (seriesIndex < 0 && dataset.series.length === 1) seriesIndex = 0;
  return {
    categoryIndex: Math.min(categoryIndex, categoryEndIndex),
    categoryEndIndex: Math.max(categoryIndex, categoryEndIndex),
    seriesIndex,
  };
}

/** Whether a mark (a bar, a point, a slice) is the one a moment points at. */
export function isMomentTarget(target: MomentTarget, categoryIndex: number, seriesIndex: number): boolean {
  const inCategory = categoryIndex >= target.categoryIndex && categoryIndex <= target.categoryEndIndex;
  const inSeries = target.seriesIndex < 0 || seriesIndex < 0 || seriesIndex === target.seriesIndex;
  return inCategory && inSeries;
}

/** Fills {value}, {category} and {series} in a label. */
export function momentLabel(text: string, values: { value: string; category: string; series: string }): string {
  return text
    .replace(/\{value\}/gi, values.value)
    .replace(/\{category\}/gi, values.category)
    .replace(/\{series\}/gi, values.series);
}

/**
 * A hand-drawn loop around a box: slightly more than one turn, a little
 * wobbly and tilted, the way an editor circles something with a marker.
 */
export function handDrawnEllipse(cx: number, cy: number, rx: number, ry: number, seed = 1): string {
  const turns = 1.12;
  const steps = 72;
  const start = -2.2 + (seed % 7) * 0.13;
  const tilt = -0.06 + (seed % 5) * 0.02;
  const points: string[] = [];
  for (let index = 0; index <= steps; index += 1) {
    const u = index / steps;
    const angle = start + u * turns * Math.PI * 2;
    // The loop opens a touch on its second pass, so the ends do not sit on top of each other.
    const grow = 1 + 0.07 * u + 0.025 * Math.sin(angle * 3 + seed);
    const x = Math.cos(angle) * rx * grow;
    const y = Math.sin(angle) * ry * grow;
    const px = cx + x * Math.cos(tilt) - y * Math.sin(tilt);
    const py = cy + x * Math.sin(tilt) + y * Math.cos(tilt);
    points.push(`${index === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`);
  }
  return points.join(' ');
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ArrowLayout {
  /** The curved shaft, from near the label to just short of the target. */
  path: string;
  /** The arrow head, as a closed triangle at the target end. */
  head: string;
  labelX: number;
  labelY: number;
  anchor: 'start' | 'middle' | 'end';
}

/** Which side of the target the label sits on, kept inside the plot. */
export function resolveSide(side: ChartMomentSide, target: Box, plot: Box): Exclude<ChartMomentSide, 'auto'> {
  if (side !== 'auto') return side;
  const cy = target.y + target.height / 2;
  const roomAbove = target.y - plot.y;
  const roomBelow = plot.y + plot.height - (target.y + target.height);
  if (roomAbove > 90) return 'above';
  if (roomBelow > 150) return 'below';
  return cy < plot.y + plot.height / 2 ? 'below' : 'above';
}

/** A curved arrow from a label placed beside the target, pointing in at it. */
export function arrowLayout(target: Box, plot: Box, side: ChartMomentSide, length = 150): ArrowLayout {
  const resolved = resolveSide(side, target, plot);
  const tx = target.x + target.width / 2;
  const ty = target.y + target.height / 2;
  const towardsCentre = tx > plot.x + plot.width / 2 ? -1 : 1;
  let end = { x: tx, y: ty };
  let start = { x: tx, y: ty };
  let labelX = tx;
  let labelY = ty;
  let anchor: ArrowLayout['anchor'] = 'middle';
  const gap = 14;
  // Keep the label on screen: shorten the arrow when there is little room on that side.
  const room =
    resolved === 'above'
      ? target.y - gap - (plot.y - 60) - 30
      : resolved === 'below'
        ? plot.y + plot.height + 70 - (target.y + target.height + gap) - 50
        : resolved === 'left'
          ? target.x - gap - plot.x - 160
          : plot.x + plot.width + 200 - (target.x + target.width + gap) - 160;
  length = Math.max(60, Math.min(length, room));
  switch (resolved) {
    case 'above':
      end = { x: tx, y: target.y - gap };
      start = { x: tx + towardsCentre * length * 0.55, y: end.y - length };
      labelX = start.x;
      labelY = start.y - 22;
      anchor = towardsCentre > 0 ? 'start' : 'end';
      labelX -= towardsCentre * 20;
      break;
    case 'below':
      end = { x: tx, y: target.y + target.height + gap };
      start = { x: tx + towardsCentre * length * 0.55, y: end.y + length };
      labelX = start.x - towardsCentre * 20;
      labelY = start.y + 44;
      anchor = towardsCentre > 0 ? 'start' : 'end';
      break;
    case 'left':
      end = { x: target.x - gap, y: ty };
      start = { x: end.x - length, y: ty - length * 0.45 };
      labelX = start.x - 12;
      labelY = start.y + 10;
      anchor = 'end';
      break;
    case 'right':
    default:
      end = { x: target.x + target.width + gap, y: ty };
      start = { x: end.x + length, y: ty - length * 0.45 };
      labelX = start.x + 12;
      labelY = start.y + 10;
      anchor = 'start';
      break;
  }
  // A gentle bend: the control point sits off the straight line, to one side.
  const mx = (start.x + end.x) / 2;
  const my = (start.y + end.y) / 2;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const bend = 0.28;
  const cx = mx - dy * bend;
  const cy = my + dx * bend;
  const path = `M${start.x.toFixed(1)},${start.y.toFixed(1)} Q${cx.toFixed(1)},${cy.toFixed(1)} ${end.x.toFixed(1)},${end.y.toFixed(1)}`;
  // Head along the curve's final direction (from the control point to the end).
  const angle = Math.atan2(end.y - cy, end.x - cx);
  const size = 20;
  const left = { x: end.x - size * Math.cos(angle - 0.45), y: end.y - size * Math.sin(angle - 0.45) };
  const right = { x: end.x - size * Math.cos(angle + 0.45), y: end.y - size * Math.sin(angle + 0.45) };
  const head = `M${end.x.toFixed(1)},${end.y.toFixed(1)} L${left.x.toFixed(1)},${left.y.toFixed(1)} L${right.x.toFixed(1)},${right.y.toFixed(1)} Z`;
  return { path, head, labelX, labelY, anchor };
}

/**
 * The push-in for a moment: scale around the target and slide it towards the
 * middle of the plot, by `amount` (0 none, 1 fully).
 */
export function momentZoomTransform(target: { x: number; y: number }, plotCentre: { x: number; y: number }, zoom: number, amount: number): string {
  const strength = clamp01(amount);
  const scale = 1 + (Math.max(1, zoom) - 1) * strength;
  if (scale <= 1.0001) return '';
  const x = target.x + (plotCentre.x - target.x) * strength;
  const y = target.y + (plotCentre.y - target.y) * strength;
  return `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${scale.toFixed(4)}) translate(${(-target.x).toFixed(2)} ${(-target.y).toFixed(2)})`;
}

/* ------------------------------------------------------------------ */
/* Typed lines                                                          */
/* ------------------------------------------------------------------ */

const KIND_WORDS: Record<string, ChartMomentKind> = {
  circle: 'circle',
  ring: 'circle',
  arrow: 'arrow',
  point: 'arrow',
  'point to': 'arrow',
  highlight: 'highlight',
  focus: 'highlight',
  period: 'period',
  shade: 'period',
  band: 'period',
};

function parseTime(raw: string): number | null {
  const text = raw.trim();
  let match = /^(\d+):(\d{1,2}(?:\.\d+)?)$/.exec(text);
  if (match) return Number(match[1]) * 60 + Number(match[2]);
  match = /^(\d+(?:\.\d+)?)s?$/.exec(text);
  if (match) return Number(match[1]);
  return null;
}

export interface MomentParseResult {
  moments: ChartMoment[];
  problems: string[];
}

/**
 * Reads one moment per line:
 *
 *   0:05 circle 2008 | The financial crisis
 *   0:12-0:18 arrow Q4 Series B | Peak at {value}
 *   0:20 period 2008 to 2010 | Recession
 *   0:26 highlight 2020 | Lockdown | zoom 1.6
 *
 * The time can carry an end ("0:12-0:18"); without one, the moment lets go
 * just before the next starts, or after four seconds. After the bar: the
 * label, then optional `zoom 1.5`, `dim 40`, `above` / `below` / `left` / `right`.
 */
export function parseMomentScript(text: string, dataset: ChartDataset): MomentParseResult {
  const moments: ChartMoment[] = [];
  const problems: string[] = [];
  const categories = [...dataset.categories].sort((a, b) => b.length - a.length);
  const seriesNames = [...dataset.series.map((series) => series.name)].sort((a, b) => b.length - a.length);
  const startsWithName = (body: string, names: string[]): string | null =>
    names.find((name) => {
      const lower = body.toLowerCase();
      const candidate = name.toLowerCase();
      return lower.startsWith(candidate) && (lower.length === candidate.length || /[\s,]/.test(lower[candidate.length]));
    }) ?? null;

  text.split(/\r?\n/).forEach((rawLine, lineIndex) => {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) return;
    const where = `Line ${lineIndex + 1}`;
    const [main, ...extras] = line.split('|').map((part) => part.trim());
    const timeMatch = /^\[?(\d+:\d{1,2}(?:\.\d+)?|\d+(?:\.\d+)?s?)(?:\s*[-–]\s*(\d+:\d{1,2}(?:\.\d+)?|\d+(?:\.\d+)?s?))?\]?\s+(.*)$/.exec(main);
    if (!timeMatch) {
      problems.push(`${where}: start with a time, e.g. "0:05 circle 2008".`);
      return;
    }
    const at = parseTime(timeMatch[1]) ?? 0;
    const until = timeMatch[2] ? parseTime(timeMatch[2]) : null;
    let body = timeMatch[3].trim();
    const kindKey = Object.keys(KIND_WORDS)
      .sort((a, b) => b.length - a.length)
      .find((word) => body.toLowerCase().startsWith(`${word} `) || body.toLowerCase() === word);
    const kind: ChartMomentKind = kindKey ? KIND_WORDS[kindKey] : 'circle';
    if (kindKey) body = body.slice(kindKey.length).trim();

    const first = startsWithName(body, categories);
    if (!first) {
      problems.push(`${where}: "${body}" does not start with a category in the data (${dataset.categories.slice(0, 6).join(', ')}${dataset.categories.length > 6 ? '…' : ''}).`);
      return;
    }
    body = body.slice(first.length).trim();
    let categoryEnd: string | null = null;
    const rangeMatch = /^(?:to|until|through|[-–])\s*(.*)$/i.exec(body);
    if (rangeMatch) {
      const second = startsWithName(rangeMatch[1], categories);
      if (!second) {
        problems.push(`${where}: could not find the end of the period "${rangeMatch[1]}".`);
        return;
      }
      categoryEnd = second;
      body = rangeMatch[1].slice(second.length).trim();
    }
    let series: string | null = null;
    if (body) {
      const matched = startsWithName(body, seriesNames);
      if (matched) series = matched;
      else problems.push(`${where}: "${body}" is not a series name; using the first series.`);
    }

    const moment = newChartMoment({
      kind: categoryEnd && kind !== 'period' ? 'period' : kind,
      category: first,
      categoryEnd,
      series,
      at,
      until,
    });
    let labelSet = false;
    for (const extra of extras) {
      const key = extra.toLowerCase();
      const zoom = /^zoom\s*([\d.]+)x?$/.exec(key);
      const dim = /^dim\s*(\d+)%?$/.exec(key);
      if (zoom) moment.zoom = Math.max(1, Math.min(4, Number(zoom[1])));
      else if (dim) moment.dimOthers = Math.max(0, Math.min(100, Number(dim[1]))) / 100;
      else if (['above', 'below', 'left', 'right'].includes(key)) moment.labelSide = key as ChartMomentSide;
      else if (!labelSet) {
        moment.text = extra;
        labelSet = true;
      } else problems.push(`${where}: did not understand "${extra}".`);
    }
    moments.push(moment);
  });

  moments.sort((a, b) => a.at - b.at);
  moments.forEach((moment, index) => {
    if (moment.until !== null) return;
    const next = moments[index + 1];
    const natural = moment.at + 4;
    moment.until = next ? Math.max(moment.at + 1, Math.min(natural, next.at - 0.2)) : natural;
  });
  return { moments, problems };
}

/** Writes moments back as lines, so the list and the typed text stay interchangeable. */
export function momentScriptFromMoments(moments: ChartMoment[]): string {
  const time = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const rest = Math.round((seconds - minutes * 60) * 10) / 10;
    return `${minutes}:${rest < 10 ? '0' : ''}${rest}`;
  };
  return moments
    .map((moment) => {
      const target = moment.kind === 'period' && moment.categoryEnd ? `${moment.category} to ${moment.categoryEnd}` : moment.category;
      const parts = [`${time(moment.at)}${moment.until !== null ? `-${time(moment.until)}` : ''} ${moment.kind} ${target}${moment.series ? ` ${moment.series}` : ''}`];
      if (moment.text) parts.push(moment.text);
      if (moment.zoom > 1) parts.push(`zoom ${moment.zoom}`);
      if (Math.abs(moment.dimOthers - 0.6) > 0.001) parts.push(`dim ${Math.round(moment.dimOthers * 100)}`);
      if (moment.labelSide !== 'auto') parts.push(moment.labelSide);
      return parts.join(' | ');
    })
    .join('\n');
}
