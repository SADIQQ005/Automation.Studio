import { describe, expect, it } from 'vitest';
import { FONT_FACES, FONT_OPTIONS, FONT_PAIRS, findFontFace, findFontPair, pairTypography } from './fonts';
import { THEMES } from './theme';

describe('the studio font pairs', () => {
  it('has the five pairs, each built from the ten faces', () => {
    expect(FONT_PAIRS.map((pair) => pair.label)).toEqual(['Inter / Tempting', 'Avant Garde / Cooper', 'Impact / Poppins', 'Helvetica / Courier New', 'Bebas Neue / Montserrat']);
    const ids = new Set(FONT_FACES.map((face) => face.id));
    for (const pair of FONT_PAIRS) for (const role of [pair.display, pair.body, pair.accent]) expect(ids.has(role)).toBe(true);
    expect(FONT_OPTIONS).toHaveLength(10);
  });

  it('finds pairs however a beat writes them', () => {
    expect(findFontPair('impact/poppins')?.id).toBe('impact-poppins');
    expect(findFontPair('Poppins and Impact')?.id).toBe('impact-poppins');
    expect(findFontPair('bebas/montserrat')?.id).toBe('bebas-montserrat');
    expect(findFontPair('helvetica courier')?.id).toBe('helvetica-courier');
    expect(findFontPair('avant garde/cooper')?.id).toBe('avant-garde-cooper');
    expect(findFontPair('Inter / Tempting')?.id).toBe('inter-tempting');
    expect(findFontPair('pair 5')?.id).toBe('bebas-montserrat');
    expect(findFontPair('comic sans')).toBeNull();
  });

  it('finds single faces', () => {
    expect(findFontFace('bebas')?.id).toBe('bebas-neue');
    expect(findFontFace('Courier')?.id).toBe('courier-new');
    expect(findFontFace('avant garde')?.id).toBe('avant-garde');
    expect(findFontFace('papyrus')).toBeNull();
  });

  it('puts the real paid face first and a free stand-in after it', () => {
    for (const face of FONT_FACES.filter((entry) => entry.source === 'licensed')) {
      const stack = face.stack;
      expect(stack.indexOf(face.standIn!)).toBeGreaterThan(0);
    }
  });

  it('gives every theme the default pair', () => {
    for (const theme of THEMES) expect(theme.typography).toEqual(pairTypography('inter-tempting'));
  });
});
