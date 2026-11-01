import { describe, expect, it } from 'vitest';
import type { TimelineContent, TimelineEntry } from '../types';
import { DEFAULT_TIMELINE_ANIMATION, DEFAULT_TIMELINE_CONTENT } from './timeline';
import { cardMotionAt, counterAt, entryMoment, entryYear, odometerDigits, stackLayout, stackTiming, timelineSequence } from './poster';

const entry = (label: string, extra: Partial<TimelineEntry> = {}): TimelineEntry => ({ id: `year-${label}`, label, image: null, caption: null, ...extra });
const content = (labels: string[], start?: string, stop?: string): TimelineContent => ({
  ...DEFAULT_TIMELINE_CONTENT,
  entries: labels.map((label) => entry(label)),
  startEntryId: `year-${start ?? labels[0]}`,
  stopEntryId: `year-${stop ?? labels[labels.length - 1]}`,
});

describe('timeline poster', () => {
  it('finds a memorable moment for a year, a random picture otherwise, and keeps the user choice', () => {
    expect(entryYear('c. 1956')).toBe(1956);
    expect(entryMoment(entry('1929'))).toMatchObject({ image: 'icon:chart-down', caption: 'Wall Street Crash', source: 'memorable' });
    const random = entryMoment(entry('1955'));
    expect(random.source).toBe('random');
    expect(entryMoment(entry('1955')).image).toBe(random.image);
    expect(entryMoment(entry('1929', { image: 'asset-1', caption: 'My photo' }))).toMatchObject({ image: 'asset-1', caption: 'My photo', source: 'chosen' });
  });

  it('walks from the start year to the stop year, in either direction', () => {
    expect(timelineSequence(content(['1946', '1947', '1948', '1949'], '1947', '1949')).map((e) => e.label)).toEqual(['1947', '1948', '1949']);
    expect(timelineSequence(content(['1946', '1947', '1948'], '1948', '1946')).map((e) => e.label)).toEqual(['1948', '1947', '1946']);
  });

  it('piles the cards from the bottom up with the stop year alone and tilted on top', () => {
    const sequence = timelineSequence(content(['1946', '1947', '1948', '1949', '1950', '1951', '1952']));
    const layout = stackLayout(sequence, { width: 1920, height: 1080 }, 112, true, false);
    expect(layout.cards).toHaveLength(7);
    const ys = layout.cards.map((card) => card.y);
    expect(ys[0]).toBeGreaterThan(ys[ys.length - 1]);
    const top = layout.cards[layout.cards.length - 1];
    expect(layout.cards.filter((card) => card.row === top.row)).toHaveLength(1);
    expect(top.rotation).toBe(9);
  });

  it('drops each card in turn and lands it exactly in place', () => {
    const sequence = timelineSequence(content(['1946', '1947', '1948']));
    const layout = stackLayout(sequence, { width: 1920, height: 1080 }, 112, false, false);
    const timing = stackTiming(DEFAULT_TIMELINE_ANIMATION, 3, 30);
    expect(cardMotionAt(layout.cards[1], 1, 0, timing, 1080).visible).toBe(false);
    const falling = cardMotionAt(layout.cards[0], 0, timing.start + timing.fall / 2, timing, 1080);
    expect(falling.dy).toBeLessThan(0);
    const settled = cardMotionAt(layout.cards[0], 0, timing.start + timing.fall * 3, timing, 1080);
    expect(settled).toMatchObject({ visible: true, dy: 0, progress: 1 });
  });

  it('rolls the big counter like an odometer, through the years between or straight to the next', () => {
    const between = odometerDigits(1949.5, 4, true, 1948, 1950, 0.75);
    expect(between.map((d) => d.current)).toEqual([1, 9, 4, 9]);
    expect(between[3].roll).toBeCloseTo(0.5);
    expect(between[2].roll).toBeCloseTo(0.5);
    const straight = odometerDigits(1949, 4, false, 1948, 1950, 0.5);
    expect(straight.map((d) => [d.current, d.next, d.roll])).toEqual([
      [1, 1, 0],
      [9, 9, 0],
      [4, 5, 0.5],
      [8, 0, 0.5],
    ]);
    const sequence = timelineSequence(content(['1946', '1950', '1960']));
    const animation = { ...DEFAULT_TIMELINE_ANIMATION, startFrame: 0, durationInFrames: 100, speed: 1, dwellRatio: 0.5 };
    expect(counterAt(sequence, animation, 10)).toMatchObject({ index: 0, value: 1946 });
    expect(counterAt(sequence, animation, 200)).toMatchObject({ index: 2, value: 1960 });
  });
});
