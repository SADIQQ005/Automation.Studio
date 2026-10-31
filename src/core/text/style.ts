import type { TextCardLayout, TextPartKind, TextCardSectionStyle } from '../types';
import { FOOTNOTE_SCALE, SUBTITLE_SCALE, TITLE_SCALE } from './metrics';
import type { ThemeColors } from '../types';

const SECTION_MARGIN: Record<TextPartKind, number> = { title: 18, subtitle: 14, body: 0, footnote: 0 };

export function sectionSizeFor(
  kind: TextPartKind,
  base: number,
  override?: TextCardSectionStyle,
): number {
  if (override?.fontSize !== undefined) return override.fontSize;
  const scale =
    kind === 'title' ? TITLE_SCALE : kind === 'subtitle' ? SUBTITLE_SCALE : kind === 'footnote' ? FOOTNOTE_SCALE : 1;
  return base * scale;
}

export function sectionWeightFor(
  kind: TextPartKind,
  base: number,
  override?: TextCardSectionStyle,
): number {
  if (override?.fontWeight !== undefined) return override.fontWeight;
  if (kind === 'title') return Math.min(900, base + 200);
  if (kind === 'subtitle') return Math.min(900, base + 100);
  return base;
}

export function sectionColorFor(
  kind: TextPartKind,
  override: TextCardSectionStyle | undefined,
  colors: Pick<ThemeColors, 'ink' | 'inkMuted'>,
): string {
  if (override?.color !== undefined) return override.color;
  return kind === 'subtitle' || kind === 'footnote' ? colors.inkMuted : colors.ink;
}

export function sectionTrackingFor(
  layout: Pick<TextCardLayout, 'letterSpacing'>,
  override?: TextCardSectionStyle,
): number {
  return override?.letterSpacing ?? layout.letterSpacing;
}

export function sectionMarginBottom(kind: TextPartKind, isLast: boolean): number {
  return isLast ? SECTION_MARGIN[kind] : 0;
}
