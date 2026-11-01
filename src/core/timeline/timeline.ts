import { clamp, easingFn, linearProgressAt } from '../animation';
import { mixColors } from '../colors';
import type {
  CanvasSettings,
  KeyframeTiming,
  ThemeSettings,
  TimelineAnimation,
  TimelineColorOverrides,
  TimelineContent,
  TimelineDirection,
  TimelineEntry,
  TimelinePoster,
} from '../types';

export const TIMELINE_ENTRY_ID_PREFIX = 'year';

export const TIMELINE_MUTED_OPACITY = 0.28;
export const TIMELINE_EDGE_FADE_RATIO = 0.14;

/**
 * The share of each year slot spent holding still before the strip travels to
 * the next year.
 */
export const TIMELINE_DWELL_RATIO = 0.55;

/**
 * The speed of the scroll, as a multiplier on its duration. 1 is the normal
 * pace, 2 runs the whole pass twice as fast and 0.5 runs it at half speed.
 */
export const TIMELINE_SPEED_MIN = 0.25;
export const TIMELINE_SPEED_MAX = 4;
export const TIMELINE_SPEED_DEFAULT = 1;

let entryCounter = 0;

export function timelineEntryId(): string {
  entryCounter += 1;
  return `${TIMELINE_ENTRY_ID_PREFIX}-${entryCounter}`;
}

export const DEFAULT_TIMELINE_ENTRIES: TimelineEntry[] = [
  { id: 'year-1969', label: '1969' },
  { id: 'year-1975', label: '1975' },
  { id: 'year-1981', label: '1981' },
  { id: 'year-1987', label: '1987' },
  { id: 'year-1993', label: '1993' },
  { id: 'year-1999', label: '1999' },
  { id: 'year-2005', label: '2005' },
];

/** The poster look: orange year blocks with heavy black figures and black-and-white pictures, on black. */
export const DEFAULT_TIMELINE_POSTER: TimelinePoster = {
  background: '#0B0B0B',
  card: '#F05A28',
  number: '#111111',
  photoPaper: '#ECEBE7',
  grayscale: true,
  showCaptions: false,
  cardHeight: 112,
  tiltLast: true,
  counterColor: '#F05A28',
  countBetween: true,
};

export const DEFAULT_TIMELINE_CONTENT: TimelineContent = {
  title: 'A decade at a time',
  subtitle: 'The pointer marks the year in focus',
  entries: DEFAULT_TIMELINE_ENTRIES,
  startEntryId: 'year-1969',
  stopEntryId: 'year-2005',
  yearSpacing: 420,
  colors: {
    bar: null,
    track: null,
    pointer: null,
    focusLabel: null,
    mutedLabel: null,
    title: null,
    subtitle: null,
  },
  style: 'stack',
  poster: DEFAULT_TIMELINE_POSTER,
};

export const DEFAULT_TIMELINE_ANIMATION: TimelineAnimation = {
  startFrame: 12,
  durationInFrames: 108,
  easing: 'ease-in-out-cubic',
  holdFrames: 30,
  dwellRatio: TIMELINE_DWELL_RATIO,
  speed: TIMELINE_SPEED_DEFAULT,
};

export interface TimelineLayout {
  width: number;
  height: number;
  titleY: number;
  subtitleY: number;
  labelBaseline: number;
  focusLabelSize: number;
  mutedLabelSize: number;
  pointerTipY: number;
  pointerBaseY: number;
  pointerHalfWidth: number;
  barY: number;
  barHeight: number;
  trackY: number;
  trackHeight: number;
  anchorX: number;
  stepPx: number;
  edgeFadePx: number;
}

export function timelineLayout(canvas: CanvasSettings, content: TimelineContent): TimelineLayout {
  const height = canvas.height;
  const width = canvas.width;
  const focusLabelSize = Math.round(height * 0.048);
  const mutedLabelSize = Math.round(focusLabelSize * 0.72);
  const labelBaseline = Math.round(height * 0.792);
  const barY = Math.round(height * 0.87);
  const barHeight = Math.max(6, Math.round(height * 0.013));

  return {
    width,
    height,
    titleY: Math.round(height * 0.15),
    subtitleY: Math.round(height * 0.205),
    labelBaseline,
    focusLabelSize,
    mutedLabelSize,
    pointerTipY: labelBaseline - focusLabelSize - 22,
    pointerBaseY: labelBaseline - focusLabelSize - 66,
    pointerHalfWidth: Math.max(10, Math.round(width * 0.011)),
    barY,
    barHeight,
    trackY: barY + barHeight + Math.round(height * 0.028),
    trackHeight: Math.max(1, Math.round(height * 0.0025)),
    anchorX: Math.round(width / 2),
    stepPx: content.yearSpacing > 0 ? content.yearSpacing : Math.round(width / 4),
    edgeFadePx: Math.round(width * TIMELINE_EDGE_FADE_RATIO),
  };
}

export interface TimelineFocusRange {
  from: number;
  to: number;
}

/**
 * The index of the entry with the given id. It falls back to the first entry
 * when the id is unknown, so a stale selection still leaves the strip on a
 * real year.
 */
export function focusIndexFor(entries: TimelineEntry[], entryId: string | null): number {
  if (entries.length === 0) return 0;
  const found = entries.findIndex((entry) => entry.id === entryId);
  return found >= 0 ? found : 0;
}

/**
 * The index the scroll starts on.
 */
export function startIndexFor(entries: TimelineEntry[], content: TimelineContent): number {
  return focusIndexFor(entries, content.startEntryId);
}

/**
 * The index the scroll stops on. When no stop year is picked the strip runs to
 * the far end of the list, away from the year it starts on.
 */
export function stopIndexFor(entries: TimelineEntry[], content: TimelineContent): number {
  const found = entries.findIndex((entry) => entry.id === content.stopEntryId);
  if (found >= 0) return found;
  const last = Math.max(0, entries.length - 1);
  return startIndexFor(entries, content) < last ? last : 0;
}

/**
 * The run of entries the animation walks through: from the start year to the
 * stop year, in whichever order those two sit in the list.
 */
export function timelineFocusRange(
  entries: TimelineEntry[],
  content: TimelineContent,
): TimelineFocusRange {
  return {
    from: startIndexFor(entries, content),
    to: stopIndexFor(entries, content),
  };
}

/**
 * The way the strip travels, worked out from the start and stop years.
 */
export function timelineDirectionFor(
  entries: TimelineEntry[],
  content: TimelineContent,
): TimelineDirection {
  const { from, to } = timelineFocusRange(entries, content);
  return to >= from ? 'forward' : 'backward';
}

/**
 * The speed of the scroll, kept inside the range the editor offers.
 */
export function timelineSpeed(animation: TimelineAnimation): number {
  const speed = animation.speed ?? TIMELINE_SPEED_DEFAULT;
  if (!Number.isFinite(speed)) return TIMELINE_SPEED_DEFAULT;
  return clamp(speed, TIMELINE_SPEED_MIN, TIMELINE_SPEED_MAX);
}

/**
 * The number of frames the scroll really takes. The speed shortens or
 * lengthens the whole pass, so the strip travels faster without changing the
 * shape of the move.
 */
export function timelineScrollFrames(animation: TimelineAnimation): number {
  return Math.max(1, Math.round(animation.durationInFrames / timelineSpeed(animation)));
}

/**
 * The frame the scroll finishes on.
 */
export function timelineScrollEnd(animation: TimelineAnimation): number {
  return animation.startFrame + timelineScrollFrames(animation);
}

export function timelineTiming(animation: TimelineAnimation): KeyframeTiming {
  return {
    startFrame: animation.startFrame,
    durationInFrames: timelineScrollFrames(animation),
    easing: animation.easing,
  };
}

/**
 * The year in focus as a fractional index, so the scroll can hand over from one
 * year to the next instead of jumping.
 *
 * The travel is stepped: each year holds still for a while, then the strip
 * glides to the next one and holds again. That keeps the focused year parked
 * exactly under the pointer instead of sliding past it. The slots are equal in
 * time and the easing shapes the travel inside each one.
 */
export function timelineFocusAt(
  frame: number,
  animation: TimelineAnimation,
  range: TimelineFocusRange,
): number {
  const progress = linearProgressAt(frame, timelineTiming(animation));
  const steps = Math.abs(range.to - range.from);
  if (steps === 0) return range.from;

  const dwell = clamp(animation.dwellRatio ?? TIMELINE_DWELL_RATIO, 0, 0.9);
  const travelWindow = 1 - dwell;
  const sign = range.to >= range.from ? 1 : -1;
  const scaled = progress * steps;
  const step = Math.min(steps - 1, Math.floor(scaled));
  const withinStep = scaled - step;
  const travel =
    travelWindow <= 0 ? 1 : clamp((withinStep - dwell) / travelWindow, 0, 1);

  return range.from + sign * (step + easingFn(animation.easing)(travel));
}

export function timelineEntryX(
  index: number,
  focus: number,
  layout: TimelineLayout,
): number {
  return layout.anchorX + (index - focus) * layout.stepPx;
}

/**
 * The year nearest the pointer is the one in focus and stays fully visible.
 * Every other year fades towards the muted floor as the scroll carries it away.
 */
export function timelineFocusWeight(index: number, focus: number): number {
  return Math.max(0, 1 - Math.abs(index - focus));
}

export function timelineEntryOpacity(
  index: number,
  focus: number,
  mutedOpacity: number = TIMELINE_MUTED_OPACITY,
): number {
  const floor = clamp(mutedOpacity, 0, 1);
  return floor + (1 - floor) * timelineFocusWeight(index, focus);
}

/**
 * Years running off the edge of the frame fade out, matching the faded ends of
 * the bar underneath them.
 */
export function timelineEdgeOpacity(
  x: number,
  width: number,
  edgeFadePx: number,
): number {
  if (edgeFadePx <= 0) return 1;
  if (x < edgeFadePx) return clamp(x / edgeFadePx, 0, 1);
  if (x > width - edgeFadePx) return clamp((width - x) / edgeFadePx, 0, 1);
  return 1;
}

export function timelineFocusedIndex(focus: number, entryCount: number): number {
  if (entryCount <= 0) return -1;
  return clamp(Math.round(focus), 0, entryCount - 1);
}

export interface TimelineColors {
  bar: string;
  track: string;
  pointer: string;
  focusLabel: string;
  mutedLabel: string;
  title: string;
  subtitle: string;
}

function pick(override: string | null | undefined, derived: string): string {
  return override && override.trim().length > 0 ? override : derived;
}

/**
 * Every colour starts from the theme, which the scene has already re-derived
 * from the background colour. A non-null override replaces that automatic
 * choice; a null one keeps following the background.
 */
export function resolveTimelineColors(
  theme: ThemeSettings,
  overrides: TimelineColorOverrides,
): TimelineColors {
  const colors = theme.colors;
  const background = colors.background;
  const ink = colors.ink;

  return {
    bar: pick(overrides.bar, mixColors(ink, background, 0.72)),
    track: pick(overrides.track, mixColors(ink, background, 0.88)),
    pointer: pick(overrides.pointer, colors.accent),
    focusLabel: pick(overrides.focusLabel, colors.accent),
    mutedLabel: pick(overrides.mutedLabel, colors.inkMuted),
    title: pick(overrides.title, ink),
    subtitle: pick(overrides.subtitle, colors.inkMuted),
  };
}

export const TIMELINE_DIRECTION_LABEL: Record<TimelineDirection, string> = {
  forward: 'Forward — the strip scrolls into the future',
  backward: 'Backward — the strip scrolls into the past',
};
