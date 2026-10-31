import { describe, expect, it } from 'vitest';
import {
  confettiDashes,
  counterEntranceAt,
  counterTarget,
  counterValueAt,
  defaultTextCounter,
  formatCounter,
  parseCounterTarget,
  stippleDots,
} from './counter';
import { SAMPLE_TEXT_CARD_PROJECT } from '../project';
import { parseProject } from '../schema';
import type { TextCardProject } from '../types';

describe('counter target', () => {
  it('reads symbols, grouping and decimals from the title', () => {
    expect(parseCounterTarget('$1,000,000,002,783')).toEqual({
      prefix: '$',
      suffix: '',
      value: 1_000_000_002_783,
      decimals: 0,
      separator: 'comma',
    });
    expect(parseCounterTarget('£4.5bn')).toMatchObject({ prefix: '£', suffix: 'bn', value: 4.5, decimals: 1 });
    expect(parseCounterTarget('€1.234.567,89')).toMatchObject({ prefix: '€', value: 1234567.89, decimals: 2, separator: 'dot' });
    expect(parseCounterTarget('12 400 km')).toMatchObject({ value: 12400, suffix: ' km', separator: 'space' });
    expect(parseCounterTarget('7')).toMatchObject({ value: 7, prefix: '', suffix: '' });
    expect(parseCounterTarget('-3,500 jobs')).toMatchObject({ value: -3500, suffix: ' jobs' });
    expect(parseCounterTarget('No figure here')).toBeNull();
  });

  it('falls back to the typed number when not reading the title', () => {
    const counter = { ...defaultTextCounter(), useTitle: false, to: 250, prefix: '', suffix: '%', decimals: 1 };
    expect(counterTarget('$1,000', counter)).toMatchObject({ value: 250, suffix: '%', decimals: 1 });
    expect(counterTarget('nothing', { ...defaultTextCounter(), to: 9 }).value).toBe(9);
  });

  it('prints the way the title is written', () => {
    expect(formatCounter(1_000_000_002_783, { prefix: '$', suffix: '', decimals: 0, separator: 'comma' })).toBe('$1,000,000,002,783');
    expect(formatCounter(1234567.891, { prefix: '€', suffix: '', decimals: 2, separator: 'dot' })).toBe('€1.234.567,89');
    expect(formatCounter(1500, { prefix: '', suffix: '', decimals: 0, separator: 'none' })).toBe('1500');
    expect(formatCounter(-42, { prefix: '$', suffix: '', decimals: 0, separator: 'comma' })).toBe('-$42');
  });
});

describe('counter timing', () => {
  const timing = { startFrame: 10, durationInFrames: 60, easing: 'ease-out-cubic' as const };
  const target = { value: 1_000_000_000_000, decimals: 0 };

  it('starts at the start value, climbs without overshooting and lands exactly', () => {
    const counter = { from: 0, keepCounting: false, perSecond: 0, scramble: true, seed: 7 };
    expect(counterValueAt(0, 30, timing, counter, target)).toBe(0);
    let previous = -1;
    for (let frame = 10; frame < 70; frame += 1) {
      const value = counterValueAt(frame, 30, timing, counter, target);
      expect(value).toBeLessThan(target.value);
      expect(value).toBeGreaterThanOrEqual(previous);
      expect(Number.isInteger(value)).toBe(true);
      previous = value;
    }
    expect(counterValueAt(70, 30, timing, counter, target)).toBe(target.value);
    expect(counterValueAt(200, 30, timing, counter, target)).toBe(target.value);
  });

  it('spins the low digits only when asked', () => {
    const plain = { from: 0, keepCounting: false, perSecond: 0, scramble: false };
    const spun = { ...plain, scramble: true, seed: 3 };
    const steady = counterValueAt(30, 30, timing, plain, target);
    const spinning = counterValueAt(30, 30, timing, spun, target);
    expect(spinning).not.toBe(steady);
    expect(spinning).toBeLessThanOrEqual(steady);
    expect(spinning).toBeGreaterThanOrEqual(counterValueAt(29, 30, timing, plain, target));
    expect(counterValueAt(30, 30, timing, spun, target)).toBe(counterValueAt(30, 30, timing, spun, target));
  });

  it('keeps counting at the set rate after it lands', () => {
    const counter = { from: 0, keepCounting: true, perSecond: 1200, scramble: false };
    expect(counterValueAt(70, 30, timing, counter, target)).toBe(target.value);
    expect(counterValueAt(100, 30, timing, counter, target)).toBe(target.value + 1200);
  });

  it('counts down when the start is above the target', () => {
    const counter = { from: 100, keepCounting: false, perSecond: 0, scramble: false };
    const down = { value: 0, decimals: 0 };
    const mid = counterValueAt(40, 30, timing, counter, down);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(100);
    expect(counterValueAt(70, 30, timing, counter, down)).toBe(0);
  });

  it('brings the tag on and settles it', () => {
    for (const entrance of ['pop', 'slide-up', 'drop', 'fade', 'none'] as const) {
      const before = counterEntranceAt(0, 10, { entrance, entranceFrames: 12 });
      const after = counterEntranceAt(40, 10, { entrance, entranceFrames: 12 });
      expect(before.opacity).toBe(0);
      expect(after).toEqual({ opacity: 1, scale: 1, offsetY: 0, rotate: 0 });
    }
  });
});

describe('counter decoration', () => {
  const counter = defaultTextCounter();

  it('scatters the dashes evenly and the same way every render', () => {
    const dashes = confettiDashes(1920, 1080, 0, 30, counter);
    expect(dashes).toHaveLength(counter.confettiCount);
    expect(confettiDashes(1920, 1080, 0, 30, counter)).toEqual(dashes);
    for (const dash of dashes) {
      expect(dash.x).toBeGreaterThan(-20);
      expect(dash.x).toBeLessThan(1940);
      expect(dash.y).toBeGreaterThan(-20);
      expect(dash.y).toBeLessThan(1100);
    }
    const left = dashes.filter((dash) => dash.x < 960).length;
    expect(Math.abs(left - dashes.length / 2)).toBeLessThan(dashes.length * 0.15);
  });

  it('holds each drawing for its redraw interval', () => {
    const a = confettiDashes(1920, 1080, 0, 30, counter);
    expect(confettiDashes(1920, 1080, 1, 30, counter)).toEqual(a);
    expect(confettiDashes(1920, 1080, 4, 30, counter)).not.toEqual(a);
    expect(confettiDashes(1920, 1080, 4, 30, { ...counter, confettiBoil: 0 })).toEqual(
      confettiDashes(1920, 1080, 0, 30, { ...counter, confettiBoil: 0 }),
    );
    expect(confettiDashes(1920, 1080, 0, 30, { ...counter, confettiCount: 0 })).toEqual([]);
  });

  it('prints more dots with more stipple', () => {
    expect(stippleDots(100, 0, 1)).toHaveLength(0);
    expect(stippleDots(100, 1, 1).length).toBeGreaterThan(stippleDots(100, 0.3, 1).length);
  });
});

describe('counter project settings', () => {
  it('fills in counter settings for older text cards', () => {
    const raw = JSON.parse(JSON.stringify(SAMPLE_TEXT_CARD_PROJECT));
    delete raw.animation.counter;
    raw.animation.preset = 'counter-tag';
    const result = parseProject(raw);
    if (!result.ok) throw new Error(result.problems.join('; '));
    const project = result.project as TextCardProject;
    expect(project.animation.preset).toBe('counter-tag');
    expect(project.animation.counter).toEqual(defaultTextCounter());
  });
});
