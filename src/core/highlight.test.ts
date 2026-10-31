import { describe, expect, it } from 'vitest';
import {
  HIGHLIGHT_DEFAULT_OPACITY,
  highlightChannels,
  highlightWashFill,
  highlightWashGradient,
  highlightWashGradientStops,
  parseHexColor,
} from './highlight';

describe('parseHexColor', () => {
  it('reads a six digit hex colour with or without the hash', () => {
    expect(parseHexColor('#D97736')).toEqual([217, 119, 54]);
    expect(parseHexColor('D97736')).toEqual([217, 119, 54]);
  });

  it('rejects anything that is not a six digit hex colour', () => {
    expect(parseHexColor('#FFF')).toBeNull();
    expect(parseHexColor('rebeccapurple')).toBeNull();
    expect(parseHexColor('')).toBeNull();
  });
});

describe('highlightChannels', () => {
  it('falls back to the studio accent when the colour cannot be read', () => {
    expect(highlightChannels('not a colour')).toEqual([217, 119, 54]);
  });
});

describe('highlightWashFill', () => {
  it('is a flat translucent version of the colour', () => {
    expect(highlightWashFill('#D97736', 0.22)).toBe('rgba(217, 119, 54, 0.22)');
  });

  it('clamps the alpha into the range a browser will accept', () => {
    expect(highlightWashFill('#D97736', 4)).toBe('rgba(217, 119, 54, 1)');
    expect(highlightWashFill('#D97736', -2)).toBe('rgba(217, 119, 54, 0)');
  });
});

describe('highlightWashGradient', () => {
  it('fades the wash out at the top and the bottom', () => {
    const gradient = highlightWashGradient('#D97736', 0.3);
    expect(gradient).toContain('linear-gradient(to bottom');
    expect(gradient).toContain('rgba(217, 119, 54, 0) 0%');
    expect(gradient).toContain('rgba(217, 119, 54, 0.3)');
  });
});

describe('highlightWashGradientStops', () => {
  it('starts and ends fully transparent and holds the colour in the middle', () => {
    const stops = highlightWashGradientStops('#D97736', 0.5);
    expect(stops[0]).toEqual({ offset: '0%', color: 'rgba(217, 119, 54, 0)' });
    expect(stops[stops.length - 1]).toEqual({ offset: '100%', color: 'rgba(217, 119, 54, 0)' });
    expect(stops.some((stop) => stop.color === 'rgba(217, 119, 54, 0.5)')).toBe(true);
  });
});

describe('HIGHLIGHT_DEFAULT_OPACITY', () => {
  it('is a soft wash rather than a solid block', () => {
    expect(HIGHLIGHT_DEFAULT_OPACITY).toBeGreaterThan(0);
    expect(HIGHLIGHT_DEFAULT_OPACITY).toBeLessThan(0.5);
  });
});
