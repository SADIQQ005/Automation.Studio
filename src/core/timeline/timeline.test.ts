import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TIMELINE_ANIMATION,
  DEFAULT_TIMELINE_CONTENT,
  DEFAULT_TIMELINE_ENTRIES,
  TIMELINE_EDGE_FADE_RATIO,
  TIMELINE_MUTED_OPACITY,
  focusIndexFor,
  resolveTimelineColors,
  timelineDirectionFor,
  timelineEdgeOpacity,
  timelineEntryId,
  timelineEntryOpacity,
  timelineEntryX,
  timelineFocusAt,
  timelineFocusRange,
  timelineFocusedIndex,
  timelineLayout,
  timelineScrollEnd,
  timelineScrollFrames,
  timelineSpeed,
} from './timeline';
import type { CanvasSettings, ThemeSettings, TimelineContent } from '../types';
import { THEMES } from '../theme';

const canvas: CanvasSettings = {
  width: 1920,
  height: 1080,
  fps: 30,
  durationInFrames: 150,
};

const content = (patch: Partial<TimelineContent> = {}): TimelineContent => ({
  ...DEFAULT_TIMELINE_CONTENT,
  entries: DEFAULT_TIMELINE_ENTRIES.map((entry) => ({ ...entry })),
  ...patch,
});

describe('timelineLayout', () => {
  it('anchors the pointer in the middle of the frame', () => {
    const layout = timelineLayout(canvas, content());
    expect(layout.anchorX).toBe(960);
  });

  it('places the bar below the year labels', () => {
    const layout = timelineLayout(canvas, content());
    expect(layout.barY).toBeGreaterThan(layout.labelBaseline);
    expect(layout.trackY).toBeGreaterThan(layout.barY);
  });

  it('keeps the pointer above the year labels', () => {
    const layout = timelineLayout(canvas, content());
    expect(layout.pointerTipY).toBeLessThan(layout.labelBaseline);
    expect(layout.pointerBaseY).toBeLessThan(layout.pointerTipY);
  });

  it('fades the bar ends by a share of the frame width', () => {
    const layout = timelineLayout(canvas, content());
    expect(layout.edgeFadePx).toBe(Math.round(canvas.width * TIMELINE_EDGE_FADE_RATIO));
  });

  it('falls back to a quarter of the frame when the spacing is not usable', () => {
    const layout = timelineLayout(canvas, content({ yearSpacing: 0 }));
    expect(layout.stepPx).toBe(canvas.width / 4);
  });
});

describe('focusIndexFor', () => {
  it('finds the entry with the given id', () => {
    expect(focusIndexFor(DEFAULT_TIMELINE_ENTRIES, 'year-1981')).toBe(2);
  });

  it('falls back to the first entry when the id is unknown', () => {
    expect(focusIndexFor(DEFAULT_TIMELINE_ENTRIES, 'missing')).toBe(0);
    expect(focusIndexFor(DEFAULT_TIMELINE_ENTRIES, null)).toBe(0);
  });
});

describe('timelineFocusRange', () => {
  it('runs from the start year to the stop year', () => {
    const range = timelineFocusRange(
      DEFAULT_TIMELINE_ENTRIES,
      content({ startEntryId: 'year-1981', stopEntryId: 'year-1993' }),
    );
    expect(range).toEqual({ from: 2, to: 4 });
  });

  it('runs backwards when the stop year comes before the start year', () => {
    const range = timelineFocusRange(
      DEFAULT_TIMELINE_ENTRIES,
      content({ startEntryId: 'year-1993', stopEntryId: 'year-1981' }),
    );
    expect(range).toEqual({ from: 4, to: 2 });
  });

  it('stays put when the start and stop years are the same', () => {
    const range = timelineFocusRange(
      DEFAULT_TIMELINE_ENTRIES,
      content({ startEntryId: 'year-1981', stopEntryId: 'year-1981' }),
    );
    expect(range).toEqual({ from: 2, to: 2 });
  });

  it('runs to the far end of the list when no stop year is picked', () => {
    const range = timelineFocusRange(
      DEFAULT_TIMELINE_ENTRIES,
      content({ startEntryId: 'year-1981', stopEntryId: null }),
    );
    expect(range).toEqual({ from: 2, to: DEFAULT_TIMELINE_ENTRIES.length - 1 });
  });
});

describe('timelineDirectionFor', () => {
  it('reads the direction from the start and stop years', () => {
    expect(
      timelineDirectionFor(
        DEFAULT_TIMELINE_ENTRIES,
        content({ startEntryId: 'year-1969', stopEntryId: 'year-2005' }),
      ),
    ).toBe('forward');
    expect(
      timelineDirectionFor(
        DEFAULT_TIMELINE_ENTRIES,
        content({ startEntryId: 'year-2005', stopEntryId: 'year-1969' }),
      ),
    ).toBe('backward');
  });
});

describe('timelineSpeed', () => {
  it('keeps the normal pace when no speed is set', () => {
    expect(timelineSpeed({ ...DEFAULT_TIMELINE_ANIMATION, speed: 1 })).toBe(1);
  });

  it('clamps a speed outside the range the editor offers', () => {
    expect(timelineSpeed({ ...DEFAULT_TIMELINE_ANIMATION, speed: 99 })).toBe(4);
    expect(timelineSpeed({ ...DEFAULT_TIMELINE_ANIMATION, speed: 0 })).toBe(0.25);
  });

  it('falls back to the normal pace for a speed that is not a number', () => {
    expect(timelineSpeed({ ...DEFAULT_TIMELINE_ANIMATION, speed: Number.NaN })).toBe(1);
  });
});

describe('timelineScrollFrames', () => {
  it('runs the whole duration at the normal pace', () => {
    expect(timelineScrollFrames(DEFAULT_TIMELINE_ANIMATION)).toBe(
      DEFAULT_TIMELINE_ANIMATION.durationInFrames,
    );
  });

  it('shortens the scroll when the speed goes up', () => {
    expect(timelineScrollFrames({ ...DEFAULT_TIMELINE_ANIMATION, speed: 2 })).toBe(
      DEFAULT_TIMELINE_ANIMATION.durationInFrames / 2,
    );
  });

  it('lengthens the scroll when the speed goes down', () => {
    expect(timelineScrollFrames({ ...DEFAULT_TIMELINE_ANIMATION, speed: 0.5 })).toBe(
      DEFAULT_TIMELINE_ANIMATION.durationInFrames * 2,
    );
  });

  it('never returns less than a single frame', () => {
    expect(timelineScrollFrames({ ...DEFAULT_TIMELINE_ANIMATION, durationInFrames: 1, speed: 4 })).toBe(
      1,
    );
  });
});

describe('timelineScrollEnd', () => {
  it('adds the scroll length to the frame it starts on', () => {
    const animation = { ...DEFAULT_TIMELINE_ANIMATION, speed: 2 };
    expect(timelineScrollEnd(animation)).toBe(
      animation.startFrame + animation.durationInFrames / 2,
    );
  });
});

describe('timelineFocusAt', () => {
  const animation = DEFAULT_TIMELINE_ANIMATION;

  it('starts on the focused entry', () => {
    const range = { from: 1, to: 4 };
    expect(timelineFocusAt(animation.startFrame, animation, range)).toBeCloseTo(1, 5);
  });

  it('ends on the last entry of the range', () => {
    const range = { from: 1, to: 4 };
    const end = animation.startFrame + animation.durationInFrames;
    expect(timelineFocusAt(end, animation, range)).toBeCloseTo(4, 5);
  });

  it('holds the focus before the scroll starts', () => {
    const range = { from: 1, to: 4 };
    expect(timelineFocusAt(0, animation, range)).toBeCloseTo(1, 5);
  });

  it('parks the focus on a whole year so the pointer always marks it', () => {
    const range = { from: 0, to: 3 };
    const slot = animation.durationInFrames / 3;
    for (let step = 0; step <= 3; step += 1) {
      const frame = animation.startFrame + slot * step;
      expect(timelineFocusAt(frame, animation, range)).toBeCloseTo(step, 5);
    }
  });

  it('glides between two years during the travel part of a slot', () => {
    const range = { from: 0, to: 3 };
    const slot = animation.durationInFrames / 3;
    const frame = animation.startFrame + slot * 0.9;
    const focus = timelineFocusAt(frame, animation, range);
    expect(focus).toBeGreaterThan(0);
    expect(focus).toBeLessThan(1);
  });

  it('holds the year longer when the dwell ratio goes up', () => {
    const range = { from: 0, to: 3 };
    const slot = animation.durationInFrames / 3;
    const frame = animation.startFrame + slot * 0.8;
    const slow = timelineFocusAt(frame, { ...animation, dwellRatio: 0.8 }, range);
    const fast = timelineFocusAt(frame, { ...animation, dwellRatio: 0.1 }, range);
    expect(slow).toBeCloseTo(0, 5);
    expect(fast).toBeGreaterThan(slow);
  });

  it('never leaves the range of the years it walks through', () => {
    const range = { from: 1, to: 5 };
    for (let frame = 0; frame <= animation.startFrame + animation.durationInFrames; frame += 1) {
      const focus = timelineFocusAt(frame, animation, range);
      expect(focus).toBeGreaterThanOrEqual(1);
      expect(focus).toBeLessThanOrEqual(5);
    }
  });

  it('travels further by the same frame when the scroll runs faster', () => {
    const range = { from: 0, to: 3 };
    const frame = animation.startFrame + animation.durationInFrames / 2;
    const fast = timelineFocusAt(frame, { ...animation, speed: 2 }, range);
    const slow = timelineFocusAt(frame, { ...animation, speed: 1 }, range);
    expect(fast).toBeGreaterThan(slow);
  });

  it('has arrived by the end of a faster scroll', () => {
    const range = { from: 0, to: 3 };
    const fast = { ...animation, speed: 2 };
    const end = fast.startFrame + fast.durationInFrames / 2;
    expect(timelineFocusAt(end, fast, range)).toBeCloseTo(3, 5);
  });
});

describe('timelineEntryX', () => {
  const layout = timelineLayout(canvas, content());

  it('puts the focused entry under the pointer', () => {
    expect(timelineEntryX(3, 3, layout)).toBe(layout.anchorX);
  });

  it('offsets the neighbours by one step', () => {
    expect(timelineEntryX(4, 3, layout)).toBe(layout.anchorX + layout.stepPx);
    expect(timelineEntryX(2, 3, layout)).toBe(layout.anchorX - layout.stepPx);
  });
});

describe('timelineEntryOpacity', () => {
  it('keeps the focused year fully visible', () => {
    expect(timelineEntryOpacity(2, 2)).toBe(1);
  });

  it('fades every other year towards the muted floor', () => {
    expect(timelineEntryOpacity(1, 2)).toBeCloseTo(TIMELINE_MUTED_OPACITY, 5);
    expect(timelineEntryOpacity(0, 2)).toBeCloseTo(TIMELINE_MUTED_OPACITY, 5);
  });

  it('sits between the floor and full opacity for a year in between', () => {
    const opacity = timelineEntryOpacity(1, 1.5);
    expect(opacity).toBeGreaterThan(TIMELINE_MUTED_OPACITY);
    expect(opacity).toBeLessThan(1);
  });
});

describe('timelineEdgeOpacity', () => {
  it('keeps the middle of the frame at full opacity', () => {
    expect(timelineEdgeOpacity(960, 1920, 269)).toBe(1);
  });

  it('fades a year that runs off the left edge', () => {
    expect(timelineEdgeOpacity(0, 1920, 269)).toBe(0);
    expect(timelineEdgeOpacity(269 / 2, 1920, 269)).toBeCloseTo(0.5, 5);
  });

  it('fades a year that runs off the right edge', () => {
    expect(timelineEdgeOpacity(1920, 1920, 269)).toBe(0);
  });

  it('keeps everything visible when the fade is switched off', () => {
    expect(timelineEdgeOpacity(0, 1920, 0)).toBe(1);
  });
});

describe('timelineFocusedIndex', () => {
  it('rounds the focus to the nearest entry', () => {
    expect(timelineFocusedIndex(2.4, 5)).toBe(2);
    expect(timelineFocusedIndex(2.6, 5)).toBe(3);
  });

  it('has no focused entry when there are none', () => {
    expect(timelineFocusedIndex(0, 0)).toBe(-1);
  });
});

describe('resolveTimelineColors', () => {
  const theme = THEMES[0] as ThemeSettings;

  it('derives every colour from the theme when nothing is overridden', () => {
    const colors = resolveTimelineColors(theme, DEFAULT_TIMELINE_CONTENT.colors);
    expect(colors.pointer).toBe(theme.colors.accent);
    expect(colors.focusLabel).toBe(theme.colors.accent);
    expect(colors.mutedLabel).toBe(theme.colors.inkMuted);
    expect(colors.title).toBe(theme.colors.ink);
    expect(colors.subtitle).toBe(theme.colors.inkMuted);
  });

  it('keeps a colour that has been overridden', () => {
    const colors = resolveTimelineColors(theme, {
      ...DEFAULT_TIMELINE_CONTENT.colors,
      pointer: '#FF0000',
    });
    expect(colors.pointer).toBe('#FF0000');
  });

  it('ignores a blank override and follows the theme', () => {
    const colors = resolveTimelineColors(theme, {
      ...DEFAULT_TIMELINE_CONTENT.colors,
      pointer: '   ',
    });
    expect(colors.pointer).toBe(theme.colors.accent);
  });

  it('follows a background that has been re-derived', () => {
    const dark: ThemeSettings = {
      ...theme,
      colors: { ...theme.colors, background: '#101010', ink: '#F5F3EE' },
    };
    const colors = resolveTimelineColors(dark, DEFAULT_TIMELINE_CONTENT.colors);
    expect(colors.title).toBe('#F5F3EE');
  });
});

describe('timelineEntryId', () => {
  it('never repeats an id', () => {
    const first = timelineEntryId();
    const second = timelineEntryId();
    expect(first).not.toBe(second);
  });
});
