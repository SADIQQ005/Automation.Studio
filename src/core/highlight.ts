/**
 * Highlight washes.
 *
 * A highlight should read as if the marker passed *under* the words: the
 * glyphs stay crisp and fully opaque, and the colour sits behind them as a
 * low-opacity wash that fades out at the edges instead of stopping dead.
 *
 * These helpers build that wash so every place that highlights text — the
 * text card title bar, the emphasised phrases inside a card, and the
 * highlight band on an article page — looks like the same kind of mark.
 */

export const HIGHLIGHT_DEFAULT_OPACITY = 0.22;

/** The fraction of the band that fades out at the top and the bottom. */
const EDGE_SOFTNESS = 0.24;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

export function parseHexColor(color: string): [number, number, number] | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(color.trim());
  if (!match) return null;
  const value = Number.parseInt(match[1], 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/**
 * The colour channels of a highlight, as CSS components. Unparseable colours
 * fall back to the studio accent so a broken value never blanks the wash.
 */
export function highlightChannels(color: string): [number, number, number] {
  return parseHexColor(color) ?? [217, 119, 54];
}

/**
 * A flat translucent fill, for highlights that sit behind a run of inline
 * text where a gradient would read as a mistake rather than a marker.
 */
export function highlightWashFill(color: string, opacity: number): string {
  const [red, green, blue] = highlightChannels(color);
  const alpha = clamp01(opacity);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

/**
 * A vertical gradient that fades the wash out at the top and the bottom, so
 * the band has the soft shoulders of a marker swipe rather than the hard
 * edges of a filled rectangle.
 */
export function highlightWashGradient(color: string, opacity: number): string {
  const [red, green, blue] = highlightChannels(color);
  const alpha = clamp01(opacity);
  const core = `rgba(${red}, ${green}, ${blue}, ${alpha})`;
  const fade = `rgba(${red}, ${green}, ${blue}, 0)`;
  const softness = Math.round(EDGE_SOFTNESS * 100);
  return [
    `linear-gradient(to bottom, ${fade} 0%, ${core} ${softness}%, ${core} ${100 - softness}%, ${fade} 100%)`,
  ].join(', ');
}

/**
 * The same wash, expressed as the stops of an SVG linear gradient so a band
 * can be filled inside an SVG document.
 */
export function highlightWashGradientStops(color: string, opacity: number): {
  offset: string;
  color: string;
}[] {
  const [red, green, blue] = highlightChannels(color);
  const alpha = clamp01(opacity);
  const softness = Math.round(EDGE_SOFTNESS * 100);
  return [
    { offset: '0%', color: `rgba(${red}, ${green}, ${blue}, 0)` },
    { offset: `${softness}%`, color: `rgba(${red}, ${green}, ${blue}, ${alpha})` },
    { offset: `${100 - softness}%`, color: `rgba(${red}, ${green}, ${blue}, ${alpha})` },
    { offset: '100%', color: `rgba(${red}, ${green}, ${blue}, 0)` },
  ];
}
