import type { TextCardContent, TextCardLayout, TextCardForm } from '../types';
import { isSectionInForm } from './form';

export const TITLE_SCALE = 1.5;
export const SUBTITLE_SCALE = 1.15;
export const FOOTNOTE_SCALE = 0.72;

const CHAR_WIDTH_EM = 0.52;
const PART_GAP = 16;
const RULE_SPACE = 34;

export interface LayoutPart {
  text: string;
  size: number;
}

export function layoutParts(
  content: TextCardContent,
  layout: Pick<TextCardLayout, 'fontSize'> & { cardForm?: TextCardForm },
): LayoutPart[] {
  const base = layout.fontSize;
  const parts: LayoutPart[] = [];
  const push = (kind: 'title' | 'subtitle' | 'body' | 'footnote', text: string, size: number) => {
    if (!isSectionInForm(layout.cardForm, kind)) return;
    if (text.trim().length > 0) parts.push({ text, size });
  };
  push('title', content.title, base * TITLE_SCALE);
  push('subtitle', content.subtitle, base * SUBTITLE_SCALE);
  push('body', content.body, base);
  push('footnote', content.footnote, base * FOOTNOTE_SCALE);
  return parts;
}

export function estimateLines(text: string, size: number, maxWidth: number): number {
  const perLine = Math.max(1, Math.floor(maxWidth / Math.max(1, size * CHAR_WIDTH_EM)));
  let lines = 0;
  for (const explicit of text.split('\n')) {
    lines += Math.max(1, Math.ceil(explicit.length / perLine));
  }
  return lines;
}

export function estimateBlockHeight(
  content: TextCardContent,
  layout: TextCardLayout,
): number {
  let height = 0;
  for (const part of layoutParts(content, layout)) {
    height += estimateLines(part.text, part.size, layout.maxWidth) * part.size * layout.lineHeight;
    height += PART_GAP;
  }
  if (layout.showRules) height += RULE_SPACE;
  return height;
}
