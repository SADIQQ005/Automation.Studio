import type { ThemeSettings } from './types';

type Rgb = [number, number, number];

function parseHex(color: string): Rgb | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(color.trim());
  if (!match) return null;
  const value = Number.parseInt(match[1], 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function channelLuminance(channel: number): number {
  const value = channel / 255;
  return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(color: string): number | null {
  const rgb = parseHex(color);
  if (!rgb) return null;
  const [red, green, blue] = rgb;
  return (
    0.2126 * channelLuminance(red) +
    0.7152 * channelLuminance(green) +
    0.0722 * channelLuminance(blue)
  );
}

export function contrastRatio(a: string, b: string): number {
  const luminanceA = relativeLuminance(a);
  const luminanceB = relativeLuminance(b);
  if (luminanceA === null || luminanceB === null) return 1;
  const lighter = Math.max(luminanceA, luminanceB);
  const darker = Math.min(luminanceA, luminanceB);
  return (lighter + 0.05) / (darker + 0.05);
}

function clampChannel(value: number): number {
  return Math.round(Math.max(0, Math.min(255, value)));
}

function toHex(channel: number): string {
  return clampChannel(channel).toString(16).padStart(2, '0');
}

export function mixColors(a: string, b: string, ratio: number): string {
  const rgbA = parseHex(a);
  const rgbB = parseHex(b);
  if (!rgbA) return b;
  if (!rgbB) return a;
  const t = Math.max(0, Math.min(1, ratio));
  const mix = (index: number) => rgbA[index] + (rgbB[index] - rgbA[index]) * t;
  return `#${toHex(mix(0))}${toHex(mix(1))}${toHex(mix(2))}`;
}

const MIN_TEXT_CONTRAST = 4.5;
const DARK_INK = '#141414';
const LIGHT_INK = '#F5F3EE';

/**
 * Re-derives a theme's foreground colors so text stays legible on a custom
 * background. When the background is the theme's own color (or no override is
 * given) the theme is returned untouched.
 */
export function withAdaptiveTheme(
  theme: ThemeSettings,
  backgroundOverride?: string,
): ThemeSettings {
  const colors = theme.colors;
  const background =
    backgroundOverride && parseHex(backgroundOverride) ? backgroundOverride : colors.background;
  if (background.toLowerCase() === colors.background.toLowerCase()) return theme;

  const usingThemeInk =
    contrastRatio(colors.ink, background) >= contrastRatio(colors.background, background);
  let ink = usingThemeInk ? colors.ink : colors.background;
  if (contrastRatio(ink, background) < MIN_TEXT_CONTRAST) {
    const backgroundIsDark = (relativeLuminance(background) ?? 1) < 0.4;
    ink = backgroundIsDark ? LIGHT_INK : DARK_INK;
  }

  return {
    ...theme,
    colors: {
      ...colors,
      background,
      ink,
      inkMuted: mixColors(ink, background, 0.42),
      border: mixColors(ink, background, 0.8),
      grid: mixColors(ink, background, 0.86),
      surface: mixColors(ink, background, 0.93),
      series: colors.series.map((color) => (contrastRatio(color, background) < 3 ? ink : color)),
    },
  };
}
