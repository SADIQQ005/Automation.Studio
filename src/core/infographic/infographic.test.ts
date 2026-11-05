import { describe, expect, it } from 'vitest';
import { FLAG_COUNTRIES, FLAG_DEFINITIONS, findFlag, flagDataUrl, flagMarkup } from './flags';
import { filledSegments, formatMeterValue, gaugeDash, gaugePoint, meterFraction } from './meters';

describe('country flags', () => {
  it('ships exactly the curated forty-one-country set', () => {
    expect(FLAG_COUNTRIES).toHaveLength(41);
    expect(FLAG_DEFINITIONS).toHaveLength(41);
    expect(new Set(FLAG_COUNTRIES.map((flag) => flag.iso2)).size).toBe(41);
  });

  it('finds flags by code, country name and common alias', () => {
    expect(findFlag('US')?.name).toBe('United States');
    expect(findFlag('america')?.iso2).toBe('US');
    expect(findFlag('United Kingdom')?.iso2).toBe('GB');
    expect(findFlag('UK')?.iso2).toBe('GB');
    expect(findFlag('Brasil')?.iso2).toBe('BR');
    expect(findFlag('not a country')).toBeNull();
  });

  it('draws inline SVG that is ready on the first frame', () => {
    expect(flagMarkup('DE')).toContain('<g>');
    expect(flagMarkup('DE')).toContain('#000000');
    expect(flagMarkup('nope')).toBeNull();
    expect(flagDataUrl('JP')).toMatch(/^data:image\/svg\+xml/);
    expect(flagDataUrl('nope')).toBeNull();
  });
});

describe('meter maths', () => {
  it('formats figures without doubling the suffix', () => {
    expect(formatMeterValue(72, { suffix: '%' })).toBe('72%');
    expect(formatMeterValue(4.2, { prefix: '€', suffix: 'bn', decimals: 1 })).toBe('€4.2bn');
    expect(formatMeterValue(4_200_000_000, { compact: true, decimals: 1 })).toBe('4.2B');
    expect(formatMeterValue(Number.NaN)).toBe('—');
  });

  it('clamps a meter and counts whole segments', () => {
    expect(meterFraction(120, 100)).toBe(1);
    expect(meterFraction(-2, 100)).toBe(0);
    expect(meterFraction(1, 0)).toBe(0);
    expect(filledSegments(0.54, 10)).toBe(5);
    expect(filledSegments(0.56, 10)).toBe(6);
    expect(filledSegments(0.56, 0)).toBe(0);
  });

  it('draws a ring from twelve o’clock, clockwise', () => {
    expect(gaugePoint(50, 50, 20, 0)).toEqual({ x: 50, y: 30 });
    expect(gaugePoint(50, 50, 20, 0.25).x).toBeCloseTo(70);
    expect(gaugePoint(50, 50, 20, 0.25).y).toBeCloseTo(50);
    expect(gaugeDash(0.5, 10).dash).toBeCloseTo(Math.PI * 10);
  });
});
