export const SANS_FONT_STACK = '"Inter Variable", "Inter", system-ui, -apple-system, sans-serif';
/** Typewritten captions: the Mac's own monospace faces, so nothing extra has to be installed. */
export const MONO_FONT_STACK = '"SF Mono", "Menlo", "Roboto Mono", "DejaVu Sans Mono", "Courier New", monospace';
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
