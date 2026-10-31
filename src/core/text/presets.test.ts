import { describe, expect, it } from 'vitest';
import { TEXT_PRESET_OPTIONS, staggeredProgress, tailFade, typewriterCharCount } from './presets';
import type { TextAnimationPreset } from '../types';

describe('TEXT_PRESET_OPTIONS', () => {
  it('lists all eight presets once with a label and description', () => {
    expect(TEXT_PRESET_OPTIONS).toHaveLength(8);
    const values = TEXT_PRESET_OPTIONS.map((option) => option.value);
    expect(new Set(values).size).toBe(8);
    const expected: TextAnimationPreset[] = [
      'fade-in',
      'slide-in',
      'mask-reveal',
      'line-by-line',
      'word-by-word',
      'typewriter',
      'highlight-bar',
      'counter-tag',
    ];
    expect([...values].sort()).toEqual([...expected].sort());
    for (const option of TEXT_PRESET_OPTIONS) {
      expect(option.label.length).toBeGreaterThan(0);
      expect(option.description.length).toBeGreaterThan(10);
    }
  });
});

describe('staggeredProgress', () => {
  it('passes progress straight through for a single item', () => {
    expect(staggeredProgress(0.4, 0, 1)).toBe(0.4);
  });

  it('starts later items after earlier ones', () => {
    expect(staggeredProgress(0, 1, 4)).toBe(0);
    expect(staggeredProgress(0.2, 0, 4)).toBeGreaterThan(0);
    expect(staggeredProgress(0.2, 3, 4)).toBe(0);
  });

  it('reaches exactly 1 for every item at full progress', () => {
    for (let index = 0; index < 6; index += 1) {
      expect(staggeredProgress(1, index, 6)).toBe(1);
    }
  });

  it('stays clamped between 0 and 1', () => {
    expect(staggeredProgress(-1, 0, 3)).toBe(0);
    expect(staggeredProgress(2, 2, 3)).toBe(1);
  });
});

describe('typewriterCharCount', () => {
  it('counts up to the total and stays exact at the end', () => {
    expect(typewriterCharCount(10, 0)).toBe(0);
    expect(typewriterCharCount(10, 0.5)).toBe(5);
    expect(typewriterCharCount(10, 1)).toBe(10);
  });

  it('handles empty text', () => {
    expect(typewriterCharCount(0, 0.5)).toBe(0);
  });
});

describe('tailFade', () => {
  it('stays hidden before its start point', () => {
    expect(tailFade(0.5, 0.8)).toBe(0);
    expect(tailFade(0.9, 0.8)).toBeCloseTo(0.5, 5);
    expect(tailFade(1, 0.8)).toBe(1);
  });
});
