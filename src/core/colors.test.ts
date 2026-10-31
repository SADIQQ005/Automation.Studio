import { describe, expect, it } from 'vitest';
import { contrastRatio, mixColors, relativeLuminance, withAdaptiveTheme } from './colors';
import { THEMES } from './theme';

const light = THEMES.find((theme) => theme.id === 'documentary-warm')!;
const dark = THEMES.find((theme) => theme.id === 'bold-editorial')!;

describe('relativeLuminance', () => {
  it('returns 0 for black and 1 for white', () => {
    expect(relativeLuminance('#000000')).toBeCloseTo(0, 6);
    expect(relativeLuminance('#FFFFFF')).toBeCloseTo(1, 6);
  });

  it('returns null for non-hex input', () => {
    expect(relativeLuminance('white')).toBeNull();
  });
});

describe('contrastRatio', () => {
  it('measures black against white at the maximum ratio', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
  });

  it('reports low contrast for similar colors', () => {
    expect(contrastRatio('#101010', '#111111')).toBeLessThan(1.1);
  });
});

describe('mixColors', () => {
  it('blends evenly at the midpoint', () => {
    expect(mixColors('#000000', '#FFFFFF', 0.5)).toBe('#808080');
  });

  it('returns the endpoints at the extremes', () => {
    expect(mixColors('#123456', '#abcdef', 0)).toBe('#123456');
    expect(mixColors('#123456', '#abcdef', 1)).toBe('#abcdef');
  });
});

describe('withAdaptiveTheme', () => {
  it('leaves the theme untouched without an override', () => {
    expect(withAdaptiveTheme(light)).toBe(light);
    expect(withAdaptiveTheme(light, light.colors.background)).toBe(light);
  });

  it('darkens text when a dark theme is given a light background', () => {
    const adapted = withAdaptiveTheme(dark, '#FFFFFF');
    expect(contrastRatio(adapted.colors.ink, '#FFFFFF')).toBeGreaterThan(4.5);
    expect(adapted.colors.background).toBe('#FFFFFF');
  });

  it('lightens text when a light theme is given a dark background', () => {
    const adapted = withAdaptiveTheme(light, '#111111');
    expect(contrastRatio(adapted.colors.ink, '#111111')).toBeGreaterThan(4.5);
    expect(adapted.colors.background).toBe('#111111');
  });

  it('keeps muted text readable against the new background', () => {
    const adapted = withAdaptiveTheme(dark, '#FFFFFF');
    expect(contrastRatio(adapted.colors.inkMuted, '#FFFFFF')).toBeGreaterThan(3);
  });

  it('never returns an ink that blends into the background', () => {
    for (const theme of THEMES) {
      const adapted = withAdaptiveTheme(theme, '#808080');
      expect(contrastRatio(adapted.colors.ink, '#808080')).toBeGreaterThan(3);
    }
  });
});
