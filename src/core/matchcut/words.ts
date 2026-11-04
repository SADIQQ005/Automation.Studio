import type { MatchCutContent, MatchCutRamp, MatchCutWords } from '../types';
import { rampAt } from './transition';

/**
 * The word match cut: one word held in the centre of the frame while the
 * page around it changes on every cut — other text, another font, another
 * sheet of paper. Everything here is deterministic: the same seed always
 * gives the same cards, so previews and renders match.
 */

/** A small, fast seeded random number generator (mulberry32). */
export function seeded(seed: number): () => number {
  let state = (Math.floor(seed) >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const WORD_FONTS: { family: string; weight: number; italic?: boolean }[] = [
  { family: '"Source Serif 4 Variable", "Source Serif 4", Georgia, serif', weight: 600 },
  { family: '"Inter Variable", Inter, "Helvetica Neue", Arial, sans-serif', weight: 700 },
  { family: 'Georgia, "Times New Roman", serif', weight: 400, italic: true },
  { family: '"Courier New", Courier, monospace', weight: 700 },
  { family: '"Arial Black", "Helvetica Neue", Arial, sans-serif', weight: 900 },
  { family: '"Times New Roman", Times, serif', weight: 700 },
  { family: '"Inter Variable", Inter, Arial, sans-serif', weight: 400 },
  { family: '"Source Serif 4 Variable", "Source Serif 4", Georgia, serif', weight: 400, italic: true },
];

const LIGHT_PAGES = ['#FFFFFF', '#F4F1EA', '#EFE6D2', '#E8E4DA', '#F7F3E8', '#E2DCCD'];
const DARK_PAGES = ['#141414', '#1C1B19', '#1F2630', '#222018'];

/** Where each card starts, in seconds. The speed ramp spaces the cuts: slow → fast makes them come quicker and quicker. */
export function cardStarts(words: MatchCutWords, ramp: MatchCutRamp, strength: number): number[] {
  const count = Math.max(2, Math.round(words.cards));
  const duration = Math.max(0.1, words.sequenceSeconds);
  const starts: number[] = [];
  for (let index = 0; index < count; index += 1) {
    // The time at which the ramp has covered index/count of the way.
    const target = index / count;
    let lo = 0;
    let hi = 1;
    for (let step = 0; step < 40; step += 1) {
      const mid = (lo + hi) / 2;
      if (rampAt(ramp, strength, mid) < target) lo = mid;
      else hi = mid;
    }
    starts.push(((lo + hi) / 2) * duration);
  }
  starts[0] = 0;
  return starts;
}

export interface CardMoment {
  index: number;
  /** Seconds since this card came up. */
  since: number;
  /** Seconds this card stays up (the last one holds to the end). */
  length: number;
}

export function cardAt(t: number, content: MatchCutContent, clipSeconds: number): CardMoment {
  const starts = cardStarts(content.words, content.transition.ramp, content.transition.rampStrength);
  let index = 0;
  for (let i = 0; i < starts.length; i += 1) if (t >= starts[i]) index = i;
  const end = index + 1 < starts.length ? starts[index + 1] : Math.max(clipSeconds, starts[index] + 0.01);
  return { index, since: Math.max(0, t - starts[index]), length: Math.max(0.01, end - starts[index]) };
}

/** The lines of a custom text that contain the word, with the text before and after it. */
export function customMatches(words: MatchCutWords): { before: string; after: string }[] {
  const needle = words.word.trim().toLowerCase();
  if (!needle) return [];
  return words.customText
    .split(/\n+|(?<=[.!?])\s+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .flatMap((line) => {
      const at = line.toLowerCase().indexOf(needle);
      if (at < 0) return [];
      return [{ before: line.slice(0, at), after: line.slice(at + needle.length) }];
    });
}

/* ------------------------------------------------------------------ */
/* Text that reads like real writing about the word                     */
/* ------------------------------------------------------------------ */

/**
 * Phrases that lead straight into the word, in two kinds so the sentence stays grammatical:
 * the word as the subject ("The rise of China is reshaping…") or as the object ("The world
 * now depends on China, more than ever before.").
 */
const SUBJECT_LEAD_INS = [
  'The rise of', 'The story of', 'The future of', 'Billions invested in', 'The global race for', 'A quiet revolution in',
  'New figures on', 'The true cost of', 'Officials say', 'The debate over', 'The hidden power of', 'Rising demand for',
  'The long shadow of', 'The numbers behind', 'Analysts warn that', 'Many now believe', 'Few doubt that', 'Critics argue that',
  'It is clear that', 'Behind the headlines,',
];

/** What follows the word when it is the subject: a verb phrase that finishes the sentence. */
const SUBJECT_FOLLOW_ONS = [
  'is reshaping the world economy.', 'has changed how goods are made.', 'now drives growth across the region.',
  'remains at the heart of the debate.', 'will define the next decade.', 'grew faster than anyone expected.',
  'faces new pressure from rising costs.', 'became the centre of global trade.', 'is no longer what it was.',
  'matters more than ever.', 'moved to the top of the agenda.', 'shows no sign of slowing.',
  'transformed whole cities in a generation.', 'is back in the headlines.', 'divides economists.',
  'could decide who leads the next century.', 'reached a record high last year.', 'was never just about cheap labour.',
  'tells a bigger story.', 'sits behind almost everything we buy.',
];

const OBJECT_LEAD_INS = [
  'The world now depends on', 'Investors are betting on', 'Pressure is building on', 'Everything changed for',
  'How the world came to rely on', 'What really drives', 'It was a turning point for', 'A new era began for',
  'Few industries were left untouched by', 'Global trade now runs through', 'Economists keep returning to',
  'Factories around the world now compete with',
];

/** What follows the word when it is the object: a closing phrase. */
const OBJECT_FOLLOW_ONS = [
  'more than ever before.', 'after decades of reform.', 'as costs keep rising.', 'and few saw it coming.',
  'in ways no one predicted.', 'for the first time in a generation.', 'and the rest of the world is watching.',
  'at a pace the world had never seen.', 'long before the headlines caught up.', 'whether they like it or not.',
];

const GENERAL_TOPICS = [
  'trade', 'factories', 'exports', 'supply chains', 'investment', 'wages', 'ports', 'industry', 'growth', 'output',
  'productivity', 'infrastructure', 'manufacturing', 'shipping', 'demand', 'policy', 'markets', 'prices',
];

const NUMBERS = ['3.4 percent', 'nearly a third', '$12 billion', 'more than half', '40 percent', 'twice as much', 'a quarter', '$1.2 trillion', 'one in five', '15 percent'];

/** Sentences for the lines around the word. {W} is the word, {T} a related topic, {N} a figure, {Y} a year. */
const SENTENCES = [
  'In {Y}, {W} accounted for {N} of the total.',
  'Analysts expect {W} to keep growing as {T} expands.',
  'The debate over {W} has shifted since {Y}.',
  'Few expected {W} to matter this much.',
  'Officials said {T} would remain a priority.',
  'By {Y}, {T} had grown by {N}.',
  'Critics argue that {W} hides deeper problems in {T}.',
  'The figures on {T} surprised even the optimists.',
  'Behind the headlines, {W} reshaped {T}.',
  'Economists still disagree about what drove {W}.',
  'Investment in {T} rose by {N} over the decade.',
  'For many families, {W} meant steady work and higher wages.',
  'The change did not happen overnight.',
  'Supporters point to {T} as proof that it worked.',
  'It was, in the words of one official, a turning point for {W}.',
  'Since {Y}, {T} has never looked the same.',
  'The rest of the world took notice of {W}.',
  'Few industries were left untouched by {T}.',
  'Today {W} touches almost every product on the shelf.',
  'That is why {W} keeps returning to the headlines.',
  'Without {T}, none of it would have been possible.',
  'The cost of {T} fell by {N} in a few short years.',
  'New ports, roads and power lines followed.',
  'Questions about {W} are now questions about {T}.',
];

function pick<T>(random: () => number, list: T[]): T {
  return list[Math.floor(random() * list.length)];
}

const capitalise = (text: string) => (text.length > 0 ? text[0].toUpperCase() + text.slice(1) : text);

/** The topic words to talk about: yours, if given, otherwise general economics. */
export function topicWords(words: MatchCutWords): string[] {
  const own = words.relatedWords
    .split(/[,\n;]+/)
    .map((word) => word.trim())
    .filter((word) => word.length > 0);
  return own.length > 0 ? own : GENERAL_TOPICS;
}

/** One sentence about the word and its topic, read naturally. */
function topicSentence(random: () => number, words: MatchCutWords, topics: string[]): string {
  const word = words.word.trim() || 'it';
  const text = pick(random, SENTENCES)
    .replace(/\{W\}/g, word)
    .replace(/\{T\}/g, () => pick(random, topics))
    .replace(/\{N\}/g, () => pick(random, NUMBERS))
    .replace(/\{Y\}/g, () => String(1978 + Math.floor(random() * 38)));
  return capitalise(text);
}

/** The sentences of your own text, for the lines around the word. */
function customSentences(words: MatchCutWords): string[] {
  return words.customText
    .split(/\n+|(?<=[.!?])\s+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/** Enough sentences to run a line past both edges of the frame. */
function paragraph(random: () => number, words: MatchCutWords, topics: string[], own: string[], minChars: number): string {
  const parts: string[] = [];
  let length = 0;
  while (length < minChars) {
    const next = own.length > 0 && random() < 0.7 ? pick(random, own) : topicSentence(random, words, topics);
    parts.push(next);
    length += next.length + 1;
  }
  return parts.join(' ');
}

export interface WordCard {
  page: string;
  textColor: string;
  wordColor: string;
  font: { family: string; weight: number; italic?: boolean };
  wordFont: { family: string; weight: number; italic?: boolean };
  /** Size of the surrounding text, in pixels. */
  textSize: number;
  lineHeight: number;
  tilt: number;
  uppercase: boolean;
  /** Text to the left and right of the word on its own line. */
  before: string;
  after: string;
  /** Lines above and below the word's line, nearest first. Each has its own sideways offset. */
  above: { text: string; shift: number }[];
  below: { text: string; shift: number }[];
}

const isDark = (hex: string) => {
  const value = parseInt(hex.slice(1), 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 110;
};

/** Everything that makes one card different from the last. */
export function wordCard(words: MatchCutWords, index: number, canvas: { width: number; height: number }): WordCard {
  const random = seeded(words.seed * 7919 + index * 104729 + 17);
  const v = Math.max(0, Math.min(1, words.variation));

  const font = words.mixFonts ? WORD_FONTS[(index + Math.floor(random() * WORD_FONTS.length)) % WORD_FONTS.length] : WORD_FONTS[0];
  const wordFont = words.lockWordFont ? WORD_FONTS[0] : font;

  let page = words.pageColor;
  let textColor = words.textColor;
  if (words.pageTone === 'mixed') {
    page = index === 0 ? words.pageColor : [words.pageColor, ...LIGHT_PAGES][Math.floor(random() * (LIGHT_PAGES.length + 1))];
  } else if (words.pageTone === 'dark') {
    page = DARK_PAGES[Math.floor(random() * DARK_PAGES.length)];
    textColor = '#E9E4D8';
  }
  // A dark word on a dark page would vanish unless it sits on a marker.
  const wordColor = words.highlightStyle !== 'marker' && isDark(page) && isDark(words.wordColor) ? '#F4F1EA' : words.wordColor;

  const textSize = Math.max(10, words.wordSize * words.textScale * (1 + (random() - 0.5) * 0.4 * v));
  const lineHeight = 1.18 + random() * 0.35 * v;
  const tilt = (random() - 0.5) * 2 * 2.5 * v;
  const uppercase = v > 0.4 && random() < 0.15 * v;

  const topics = topicWords(words);
  const own = words.source === 'custom' ? customSentences(words) : [];
  const matches = words.source === 'custom' ? customMatches(words) : [];
  // Roughly how many characters reach from the word to the edge of the frame, with some to spare.
  const reach = Math.ceil((canvas.width * 0.75) / (textSize * 0.5));
  let before: string;
  let after: string;
  if (matches.length > 0) {
    // Your own sentence, with the word in its real place.
    const chosen = matches[(index + Math.floor(random() * matches.length)) % matches.length];
    before = chosen.before.trimEnd();
    after = chosen.after.trimStart();
  } else {
    // A sentence built around the word: a lead-in that runs into it and a follow-on that finishes it.
    // The lead-in starts its own sentence, straight after the sentence before it, and the
    // follow-on matches it: a verb when the word is the subject, a closing phrase when it is the object.
    if (random() < 0.65) {
      before = pick(random, SUBJECT_LEAD_INS);
      after = pick(random, SUBJECT_FOLLOW_ONS);
    } else {
      before = pick(random, OBJECT_LEAD_INS);
      after = pick(random, OBJECT_FOLLOW_ONS);
    }
  }
  // Earlier and later sentences on the same subject carry the line to the edges.
  before = `${paragraph(random, words, topics, own, Math.max(0, reach - before.length))} ${before}`.trim();
  after = `${after} ${paragraph(random, words, topics, own, Math.max(0, reach - after.length))}`.trim();

  const lineSpace = textSize * lineHeight;
  const half = canvas.height / 2 + Math.abs(Math.sin((tilt * Math.PI) / 180)) * canvas.width;
  const linesEachWay = Math.min(30, Math.ceil(half / lineSpace) + 1);
  const lineChars = Math.ceil((canvas.width * 1.6) / (textSize * 0.5));
  const line = () => ({ text: paragraph(random, words, topics, own, lineChars), shift: -random() * canvas.width * 0.35 });
  const above = Array.from({ length: linesEachWay }, line);
  const below = Array.from({ length: linesEachWay }, line);

  return { page, textColor, wordColor, font, wordFont, textSize, lineHeight, tilt, uppercase, before, after, above, below };
}

/** Flash and jolt on each new card, fading in a fraction of a second. */
export function cutHit(moment: CardMoment): number {
  if (moment.index === 0) return 0;
  return Math.exp(-((moment.since / 0.07) ** 2));
}

/**
 * The mask that keeps the word sharp while the text around it blurs: a CSS mask-image that is
 * opaque where the page stays sharp. Null when there is no blur. The word always sits in the
 * centre of the frame, so the mask is centred too.
 */
export function focusMask(words: MatchCutWords, canvas: { width: number; height: number }): string | null {
  if (words.blur <= 0) return null;
  const size = Math.max(0, Math.min(1, words.focusSize));
  const soft = Math.max(0, Math.min(1, words.focusSoftness));
  // Never smaller than the word itself, whatever the size setting.
  const wordWidth = words.wordSize * 0.62 * Math.max(1, words.word.trim().length) + words.wordSize * 0.4;
  const wordHeight = words.wordSize * 1.2;
  if (words.focusShape === 'line') {
    const half = Math.max(wordHeight / 2, (size * canvas.height) / 2);
    const fade = 4 + soft * canvas.height * 0.25;
    const top = canvas.height / 2 - half;
    const bottom = canvas.height / 2 + half;
    const px = (value: number) => `${value.toFixed(1)}px`;
    return `linear-gradient(to bottom, transparent ${px(top - fade)}, #000 ${px(top)}, #000 ${px(bottom)}, transparent ${px(bottom + fade)})`;
  }
  const rx = Math.max(wordWidth / 2, (size * canvas.width) / 2);
  const ry = Math.max(wordHeight / 2, (size * canvas.height) / 2);
  // The sharp core is a share of the ellipse; the rest fades to soft. Softer settings grow the ellipse so the core keeps the word.
  const grow = 1 + soft * 1.2;
  const core = Math.round(100 / grow);
  return `radial-gradient(${(rx * grow).toFixed(1)}px ${(ry * grow).toFixed(1)}px at 50% 50%, #000 ${core}%, transparent 100%)`;
}

/** Blur over the whole frame right after a cut, in pixels. */
export function cutBlurAt(words: MatchCutWords, moment: CardMoment): number {
  if (moment.index === 0 || words.cutBlur <= 0) return 0;
  return words.cutBlur * 16 * Math.exp(-((moment.since / 0.09) ** 2));
}

export interface RoughEdge {
  /** Noise seed: changes per card, and a few times a second when the edge boils. */
  seed: number;
  /** Noise frequency: finer wobble on a smaller word. */
  frequency: number;
  /** How far the edge is pushed about, in pixels. */
  scale: number;
  /** Small per-card differences so no two marks are drawn the same: tilt, skew and overshoot. */
  tilt: number;
  skew: number;
  overshoot: number;
}

/** How rough the highlight's edge is on this card and frame. Boiling redraws it every three frames. */
export function roughEdge(words: MatchCutWords, cardIndex: number, frame: number): RoughEdge {
  const amount = Math.max(0, Math.min(1, words.roughness));
  const random = seeded(words.seed * 31 + cardIndex * 977 + 5);
  const step = words.boil ? Math.floor(frame / 3) : 0;
  return {
    seed: ((cardIndex * 131 + step * 17 + words.seed) % 997) + 1,
    frequency: Math.max(0.006, Math.min(0.08, 4 / Math.max(20, words.wordSize))),
    scale: amount * words.wordSize * 0.14,
    tilt: (random() - 0.5) * 3 * amount,
    skew: -4 - random() * 6 * amount,
    overshoot: words.wordSize * (0.02 + random() * 0.08 * amount),
  };
}
