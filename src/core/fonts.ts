export const SANS_FONT_STACK = '"Inter Variable", "Inter", system-ui, -apple-system, sans-serif';
export const SERIF_FONT_STACK =
  '"Source Serif 4 Variable", "Source Serif 4", Georgia, serif';

export interface FontOption {
  value: string;
  label: string;
}

export const FONT_OPTIONS: FontOption[] = [
  { value: SANS_FONT_STACK, label: 'Inter (sans)' },
  { value: SERIF_FONT_STACK, label: 'Source Serif (serif)' },
];
