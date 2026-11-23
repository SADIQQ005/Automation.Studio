export const SANS_FONT_STACK = '"Inter Variable", "Inter", system-ui, -apple-system, sans-serif';
/** Typewritten captions: the Mac's own monospace faces, so nothing extra has to be installed. */
export const MONO_FONT_STACK = '"SF Mono", "Menlo", "Roboto Mono", "DejaVu Sans Mono", "Courier New", monospace';
export const SERIF_FONT_STACK =
  '"Source Serif 4 Variable", "Source Serif 4", Georgia, serif';

export interface FontOption {
  value: string;
  label: string;
}

/**
 * The studio's ten type faces. Each stack lists the real face first, so it is used whenever it is
 * installed on the Mac, then a free look-alike that ships with the app (or with macOS) so a render
 * never falls back to a random default.
 */
export interface FontFace {
  id: string;
  label: string;
  stack: string;
  /** Where the face comes from: bundled with the app, part of macOS, or a paid face with a free stand-in. */
  source: 'bundled' | 'macos' | 'licensed';
  /** For licensed faces: the free face used until the real one is installed. */
  standIn?: string;
}

export const FONT_FACES: FontFace[] = [
  { id: 'inter', label: 'Inter', stack: '"Inter Variable", "Inter", system-ui, -apple-system, sans-serif', source: 'bundled' },
  { id: 'tempting', label: 'Tempting', stack: '"Tempting", "Great Vibes", cursive', source: 'licensed', standIn: 'Great Vibes' },
  {
    id: 'avant-garde',
    label: 'Avant Garde',
    stack: '"ITC Avant Garde Gothic Pro", "ITC Avant Garde Gothic", "ITC Avant Garde Gothic Std", "Avant Garde", "Didact Gothic", "Century Gothic", sans-serif',
    source: 'licensed',
    standIn: 'Didact Gothic',
  },
  { id: 'cooper', label: 'Cooper', stack: '"Cooper Black", "Cooper Std Black", "Cooper Std", "Caprasimo", Georgia, serif', source: 'licensed', standIn: 'Caprasimo' },
  { id: 'impact', label: 'Impact', stack: 'Impact, "Impact Regular", "Bebas Neue", "Arial Narrow", sans-serif', source: 'macos' },
  { id: 'poppins', label: 'Poppins', stack: '"Poppins", "Montserrat Variable", sans-serif', source: 'bundled' },
  { id: 'helvetica', label: 'Helvetica', stack: '"Helvetica Neue", Helvetica, Arial, sans-serif', source: 'macos' },
  { id: 'courier-new', label: 'Courier New', stack: '"Courier New", Courier, "Liberation Mono", monospace', source: 'macos' },
  { id: 'bebas-neue', label: 'Bebas Neue', stack: '"Bebas Neue", Impact, "Arial Narrow", sans-serif', source: 'bundled' },
  { id: 'montserrat', label: 'Montserrat', stack: '"Montserrat Variable", "Montserrat", sans-serif', source: 'bundled' },
];

export const fontFace = (id: string): FontFace => FONT_FACES.find((face) => face.id === id) ?? FONT_FACES[0];

/**
 * The five font pairs used across the studio. Each sets three roles:
 * display (titles, headlines, big figures), body (labels, captions, running text)
 * and accent (quotes, typed captions, small flourishes).
 */
export interface FontPair {
  id: string;
  label: string;
  /** What the pairing feels like, to help pick one for a narration. */
  mood: string;
  display: string;
  body: string;
  accent: string;
}

export const FONT_PAIRS: FontPair[] = [
  { id: 'inter-tempting', label: 'Inter / Tempting', mood: 'Clean and modern, with an elegant script for names and quotes.', display: 'inter', body: 'inter', accent: 'tempting' },
  { id: 'avant-garde-cooper', label: 'Avant Garde / Cooper', mood: 'Warm and retro: soft heavy titles over a geometric body.', display: 'cooper', body: 'avant-garde', accent: 'cooper' },
  { id: 'impact-poppins', label: 'Impact / Poppins', mood: 'Loud and urgent: tight heavy titles, friendly rounded body.', display: 'impact', body: 'poppins', accent: 'impact' },
  { id: 'helvetica-courier', label: 'Helvetica / Courier New', mood: 'Archival and factual: neutral titles, typed-document accents.', display: 'helvetica', body: 'helvetica', accent: 'courier-new' },
  { id: 'bebas-montserrat', label: 'Bebas Neue / Montserrat', mood: 'Cinematic: tall all-caps titles over a solid geometric body.', display: 'bebas-neue', body: 'montserrat', accent: 'bebas-neue' },
];

export const DEFAULT_FONT_PAIR = FONT_PAIRS[0];

export const fontPair = (id: string | null | undefined): FontPair => FONT_PAIRS.find((pair) => pair.id === id) ?? DEFAULT_FONT_PAIR;

/** The three stacks a pair sets. */
export const pairStacks = (pair: FontPair) => ({ display: fontFace(pair.display).stack, body: fontFace(pair.body).stack, accent: fontFace(pair.accent).stack });

/** A theme's typography for a pair (mono carries the accent face). */
export const pairTypography = (id: string) => {
  const pair = fontPair(id);
  const stacks = pairStacks(pair);
  return { display: stacks.display, body: stacks.body, mono: stacks.accent, pair: pair.id };
};

const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** A face by any spelling of its name: "bebas", "Bebas Neue", "courier", "avant garde". */
export function findFontFace(text: string): FontFace | null {
  const key = norm(text);
  if (!key) return null;
  return FONT_FACES.find((face) => norm(face.id) === key || norm(face.label) === key) ?? FONT_FACES.find((face) => norm(face.label).startsWith(key) || key.startsWith(norm(face.label))) ?? null;
}

/** A pair by its name or either of its faces: "impact/poppins", "impact poppins", "pair 3", "bebas-montserrat". */
export function findFontPair(text: string): FontPair | null {
  const numbered = /^(?:pair\s*)?([1-5])$/i.exec(text.trim());
  if (numbered) return FONT_PAIRS[Number(numbered[1]) - 1];
  const key = norm(text);
  const exact = FONT_PAIRS.find((pair) => norm(pair.id) === key || norm(pair.label) === key);
  if (exact) return exact;
  // Both faces named, in either order.
  const parts = text.split(/\s*(?:\/|\+|&|,|\band\b|\s)\s*/i).filter(Boolean);
  for (let split = 1; split < parts.length; split += 1) {
    const a = findFontFace(parts.slice(0, split).join(' '));
    const b = findFontFace(parts.slice(split).join(' '));
    if (a && b) {
      const pair = FONT_PAIRS.find((entry) => [entry.display, entry.body, entry.accent].includes(a.id) && [entry.display, entry.body, entry.accent].includes(b.id));
      if (pair) return pair;
    }
  }
  return null;
}

/** Font choices offered in the editor: the ten faces. */
export const FONT_OPTIONS: FontOption[] = FONT_FACES.map((face) => ({
  value: face.stack,
  label: face.source === 'licensed' ? `${face.label} (or ${face.standIn} until installed)` : face.label,
}));

/** CSS variables for a theme's typography, set on a scene root so every text inside can use them. */
export const typographyVars = (typography: { display: string; body: string; mono: string }): Record<string, string> => ({
  '--font-display': typography.display,
  '--font-body': typography.body,
  '--font-accent': typography.mono,
});
