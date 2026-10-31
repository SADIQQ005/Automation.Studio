import type { TextAnimationPreset } from '../types';

export interface TextPresetOption {
  value: TextAnimationPreset;
  label: string;
  description: string;
}

export const TEXT_PRESET_OPTIONS: TextPresetOption[] = [
  {
    value: 'fade-in',
    label: 'Fade in',
    description: 'The whole card fades up from the background colour.',
  },
  {
    value: 'slide-in',
    label: 'Slide in',
    description: 'The card rises a short distance into place as it fades in.',
  },
  {
    value: 'mask-reveal',
    label: 'Mask reveal',
    description: 'A mask wipes down the frame to reveal the card.',
  },
  {
    value: 'line-by-line',
    label: 'Line by line',
    description: 'Each manual line fades up in turn. Write line breaks in the body to control the rhythm.',
  },
  {
    value: 'word-by-word',
    label: 'Word by word',
    description: 'Each word fades in sequence. Best for short copy; long cards will feel busy.',
  },
  {
    value: 'typewriter',
    label: 'Typewriter',
    description: 'Title and body type out character by character; subtitle and footnote fade in at the end.',
  },
  {
    value: 'highlight-bar',
    label: 'Highlight bar',
    description: 'An accent bar sweeps behind the title as the card appears.',
  },
  {
    value: 'counter-tag',
    label: 'Counter tag',
    description:
      'The title is a number that counts up on a printed tag with a dotted offset shadow, over scattered dashes. Write the final number as the title, e.g. $1,000,000,000,000.',
  },
];

export const DEFAULT_TEXT_PRESET: TextAnimationPreset = 'fade-in';

const clamp01 = (value: number): number => (value < 0 ? 0 : value > 1 ? 1 : value);

export function staggeredProgress(
  progress: number,
  index: number,
  count: number,
  span = 0.35,
): number {
  if (count <= 1) return clamp01(progress);
  const step = (1 - span) / (count - 1);
  return clamp01((progress - index * step) / span);
}

export function typewriterCharCount(totalChars: number, progress: number): number {
  if (totalChars <= 0) return 0;
  return Math.min(totalChars, Math.floor(clamp01(progress) * totalChars));
}

export function tailFade(progress: number, start = 0.8): number {
  if (start >= 1) return progress >= 1 ? 1 : 0;
  return clamp01((progress - start) / (1 - start));
}
