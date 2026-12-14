import type { MapStateLabel, MapStateShape, MapStoryStep, MapEra,
  AssetRef,
  BackgroundSettings,
  MotionItem,
  MotionMove,
  CanvasSettings,
  MotionAnchor,
  MotionCameraKey,
  MotionContent,
  MotionElement,
  MotionArticle,
  MotionParallax,
  MotionParallaxLayer,
  MotionTransition,
  MotionEnter,
  MotionLoop,
  MotionPalette,
  MotionTextStyle,
  MatchCutDirection,
  VintageAspect,
} from '../types';
import { anchorAt, anchorTo, newMotionElement } from './defaults';
import { elementBox, lastMotionSecond } from './animate';
import { BUILT_IN_ICONS, findBuiltInIcon, isBuiltInIcon } from './icons';
import { FONT_FACES, FONT_PAIRS, findFontFace, findFontPair } from '../fonts';
import { findFlag } from '../infographic/flags';
import { findCountry } from '../map/data';
import { MATCH_CUT_STYLE_WORDS, editChartProject, editMapProject, editMatchCutProject, editTimelineProject, editVintageProject, findStateShape } from './embeds';
import type { EditMatchCutOptions, EditVintageOptions } from './embeds';
import { parseCounterTarget } from '../text/counter';

/** Everything the story builds carries this prefix, so a rebuild replaces only its own work. */
export const MOTION_STORY_PREFIX = 'story-';

/** The studio's edit look: charcoal, off-white text and one signal green for every highlight and accent. */
export const EDIT_GREEN = '#00D45A';

export const STORY_STYLE_PALETTES: Record<string, MotionPalette> = {
  'share-strips': { accent: '#D3133B', ink: '#39383A', muted: '#777276', onAccent: '#FFFFFF', card: '#F7F4EE', highlight: '#F2A7B5', pen: '#D3133B' },
  'human-statistic': { accent: '#E76A7C', ink: '#37383A', muted: '#77777A', onAccent: '#FFFFFF', card: '#F5F1E9', highlight: '#8CCDE0', pen: '#E76A7C' },
  'editorial-diagram': { accent: '#D9695D', ink: '#302E2B', muted: '#77716B', onAccent: '#FFFFFF', card: '#F7F4EE', highlight: '#E9C4A4', pen: '#D9695D' },
  'balance-comparison': { accent: '#C34E32', ink: '#313A43', muted: '#6F777C', onAccent: '#FFFFFF', card: '#F3EFE5', highlight: '#A8D7E5', pen: '#C34E32' },
  'people-count': { accent: '#E95545', ink: '#18233F', muted: '#686A6D', onAccent: '#FFFFFF', card: '#FFFFFF', highlight: '#E95545', pen: '#E95545' },
  'population-through-time': { accent: '#D94A36', ink: '#64534A', muted: '#6D675D', onAccent: '#FFFFFF', card: '#F7F0DF', highlight: '#E5A82F', pen: '#D94A36' },
  'pictogram-comparison': { accent: '#963A5B', ink: '#26252B', muted: '#686A6D', onAccent: '#FFFFFF', card: '#F6F4F1', highlight: '#5D9296', pen: '#963A5B' },
  'orbital-route': { accent: '#D90D36', ink: '#343536', muted: '#686A6D', onAccent: '#FFFFFF', card: '#F4F4EF', highlight: '#E89AAA', pen: '#D90D36' },
  'paired-stat-bubbles': { accent: '#E3133B', ink: '#292927', muted: '#686A6D', onAccent: '#FFFFFF', card: '#F1F1EB', highlight: '#CFD1CB', pen: '#E3133B' },
  // The edit look (the default): charcoal background, off-white text, and the signal green from the
  // green map template for every highlight, heavy word, mark and accent.
  edit: {
    accent: EDIT_GREEN,
    ink: '#F2EFE8',
    muted: '#9C9E9A',
    onAccent: '#0F1110',
    card: '#ECE9E2',
    highlight: EDIT_GREEN,
    pen: EDIT_GREEN,
    look: 'edit',
    deep: '#123C2A',
    tone: '#1E9E55',
    pale: '#D3EADB',
    good: EDIT_GREEN,
    marker: EDIT_GREEN,
    alarm: EDIT_GREEN,
  },
  // Clean explainer: deep teal ink on soft ivory paper, gold for money, a yellow highlighter
  // for words that need attention, red for heavy words and pen marks, green ticks; objects sit
  // on the page with soft shadows. Text itself stays ink: no orange, no boxes behind it.
  clean: {
    accent: '#1D4B57',
    ink: '#1E2326',
    muted: '#8B918F',
    onAccent: '#FFFFFF',
    card: '#FCFAF6',
    highlight: '#EDC544',
    pen: '#C62828',
    look: 'clean',
    deep: '#163B45',
    tone: '#3D7C87',
    pale: '#D4E7E3',
    good: '#3E8A5C',
    marker: '#F7DC4A',
    alarm: '#C1121F',
  },
};

/** Style names that also mean "clean". */
const STYLE_ALIASES: Record<string, string> = {
  explainer: 'clean',
  'clean-explainer': 'clean',
  realistic: 'clean',
  film: 'edit',
  documentary: 'edit',
  charcoal: 'edit',
  default: 'edit',
};

/** The clean and edit looks share the refined behaviour: soft shadows, tiles, dotted links, plain labels. */
export const refinedLook = (palette?: { look?: string } | null) => palette?.look === 'clean' || palette?.look === 'edit';

/** The page a style sets: clean uses soft ivory paper with a fine grain, a soft light in the middle and darker edges. */
/** The currency sign in a label ("¥25 billion" → ¥), printed on the coins that carry it. */
export function currencySign(text: string): string {
  const sign = /[$€£¥₦₹₽₩₺₪฿]/.exec(text);
  if (sign) return sign[0];
  const word = /\b(dollars?|usd|euros?|eur|pounds?|gbp|yen|yuan|rmb|renminbi|naira|rupees?|baht|roubles?|rubles?|won)\b/i.exec(text);
  if (!word) return '';
  const key = word[1].toLowerCase();
  if (/^(dollar|usd)/.test(key)) return '$';
  if (/^(euro|eur)/.test(key)) return '€';
  if (/^(pound|gbp)/.test(key)) return '£';
  if (/^(yen|yuan|rmb|renminbi)/.test(key)) return '¥';
  if (key === 'naira') return '₦';
  if (/^rupee/.test(key)) return '₹';
  if (key === 'baht') return '฿';
  if (key === 'won') return '₩';
  return '₽';
}

/** A built-in drawing for a badge, from its words: "Commercial Bank" → bank. Whole words only, last word first. */
export function iconForWords(text: string): string | null {
  const whole = findBuiltInIcon(text);
  if (whole && text.trim().split(/\s+/).length === 1) return whole.id;
  const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const words = text.split(/\s+/).map(norm).filter((word) => word.length > 2).reverse();
  const phrase = norm(text);
  const exact = BUILT_IN_ICONS.find((icon) => norm(icon.name) === phrase || norm(icon.label) === phrase || icon.aliases.some((alias) => norm(alias) === phrase));
  if (exact) return exact.id;
  for (const word of words) {
    const hit = BUILT_IN_ICONS.find((icon) => norm(icon.name) === word || icon.aliases.some((alias) => norm(alias) === word));
    if (hit) return hit.id;
  }
  return null;
}

/** Label size on a round badge, for its diameter. */
export const nodeFontSize = (size: number) => Math.round(Math.max(20, Math.min(32, size * 0.135)));
/** Height of the name chip under a round badge, and the gap above it. */
export const nodeChipHeight = (element: Pick<MotionElement, 'text' | 'fontSize'>) => (element.text ? Math.round(element.fontSize * 1.45 + 12) : 0);

/** Coins per row in a tray, and the tray's padding, as parts of a coin. */
export const TRAY_COLUMNS = 5;
export const trayGeometry = (coin: number) => ({ gap: Math.round(coin * 0.3), pad: Math.round(coin * 0.42) });

/** Columns for a grid of tiles: a little taller than wide, like a block of buildings. */
export const gridColumns = (count: number) => Math.max(1, Math.min(count, Math.round(Math.sqrt(Math.max(1, count) * 0.8))));

/** Height of one layer of bundles in a money stack, for its width. */
export const stackLayer = (width: number) => Math.max(14, Math.round(width * 0.075));

const STORY_STYLE_BACKGROUNDS: Record<string, Partial<BackgroundSettings>> = {
  clean: { color: '#F3EFE6', glow: 55, vignette: 16, grid: 0, ruled: 0, texture: 7 },
  // Charcoal with a faint lift in the middle; the grain comes from the global texture layer on top.
  edit: { color: '#1B1C1E', glow: 14, vignette: 34, grid: 0, ruled: 0, texture: 0 },
};

/**
 * Wraps words into lines of at most `max` characters, evened out so no word is left alone on
 * its line ("A country that / cannot feed itself", not "A country that cannot feed / itself").
 */
function wrapWords(text: string, max: number): string {
  const greedy = (words: string[], limit: number) => {
    const lines: string[] = [];
    let line = '';
    for (const word of words) {
      if (line && (line + ' ' + word).length > limit) {
        lines.push(line);
        line = word;
      } else line = line ? `${line} ${word}` : word;
    }
    lines.push(line);
    return lines;
  };
  return text
    .split('\n')
    .map((paragraph) => {
      const words = paragraph.split(/\s+/).filter(Boolean);
      const lines = greedy(words, max);
      if (lines.length < 2) return lines.join('\n');
      // The narrowest width that still needs no more lines.
      let best = lines;
      for (let limit = max - 1; limit >= Math.max(...words.map((word) => word.length)); limit -= 1) {
        const tried = greedy(words, limit);
        if (tried.length > lines.length) break;
        best = tried;
      }
      return best.join('\n');
    })
    .join('\n');
}

/** Portrait card height for its width: photo, name band and the date tab. */
/**
 * Photo card sizes: the photo at its own shape, then the name in larger italics and an optional
 * description in smaller italics under the card (part of the element, so nothing lands on them).
 */
export const cardNameSize = (width: number) => Math.round(Math.max(30, Math.min(46, width * 0.13)));
export const cardNoteSize = (width: number) => Math.round(cardNameSize(width) * 0.64);
export const cardCaptionWidth = (width: number) => Math.max(width * 1.5, 560);
export const photoCardHeight = (width: number, aspect: number, name: string, note: string) => {
  const nameSize = cardNameSize(width);
  const noteSize = cardNoteSize(width);
  const noteLines = note ? Math.max(1, Math.ceil((note.length * noteSize * 0.5) / cardCaptionWidth(width))) : 0;
  return Math.round(width * aspect + (name ? nameSize * 0.55 + nameSize * 1.2 : 0) + (note ? noteSize * 0.35 + noteLines * noteSize * 1.3 : 0));
};

/** Branch tree layout (matches the drawing): words start this far in, rows this far apart. */
const BRANCH_TEXT_X = 300;
const branchSize = (items: MotionItem[], fontSize: number) => {
  const longest = Math.max(8, ...items.map((item) => Math.max(...[item.text, item.placeholder].map((text) => Math.max(...text.split('\n').map((line) => line.length))))));
  const lines = Math.max(1, ...items.map((item) => item.text.split('\n').length));
  return { width: Math.round(BRANCH_TEXT_X + Math.min(760, longest * fontSize * 0.5) + fontSize * 1.4), height: Math.round(items.length * fontSize * (lines > 1 ? 2.6 : 1.9)) };
};

export const normalizeName = (value: string) =>
  value
    .toLowerCase()
    .replace(/\.[a-z0-9]{2,5}$/, '')
    .replace(/[^a-z0-9]+/g, '');

/** Finds an uploaded asset by a typed name: exact, then starts-with, then contains. */
export function findAsset(assets: AssetRef[], name: string, kinds: AssetRef['kind'][] = ['image']): AssetRef | null {
  const key = normalizeName(name);
  if (!key) return null;
  const candidates = assets.filter((asset) => kinds.includes(asset.kind));
  return (
    candidates.find((asset) => normalizeName(asset.name) === key) ??
    candidates.find((asset) => normalizeName(asset.name).startsWith(key)) ??
    candidates.find((asset) => normalizeName(asset.name).includes(key)) ??
    null
  );
}

export function parseTime(raw: string): number | null {
  const text = raw.trim().toLowerCase();
  let match = /^(\d+):(\d{1,2}(?:\.\d+)?)$/.exec(text);
  if (match) return Number(match[1]) * 60 + Number(match[2]);
  match = /^(\d+(?:\.\d+)?)s?$/.exec(text);
  if (match) return Number(match[1]);
  return null;
}

const ENTER_WORDS: Record<string, MotionEnter> = {
  fade: 'fade',
  'fade in': 'fade',
  rise: 'rise',
  'slide up': 'rise',
  up: 'rise',
  drop: 'drop',
  'slide down': 'drop',
  'from left': 'from-left',
  'slide in from left': 'from-left',
  'from right': 'from-right',
  'slide in from right': 'from-right',
  pop: 'pop',
  zoom: 'zoom',
  'zoom in': 'zoom',
  wipe: 'wipe',
  draw: 'draw',
  type: 'type',
  typewriter: 'type',
  blur: 'blur',
  cut: 'none',
};

/** What each text word in a beat sets: the Marginal Notes styles first, the older ones on request. */
const TEXT_COMMANDS: Record<string, MotionTextStyle> = {
  tag: 'highlight',
  highlight: 'highlight',
  label: 'smallcaps',
  smallcaps: 'smallcaps',
  title: 'heading',
  heading: 'heading',
  text: 'plain',
  number: 'ledger',
  figure: 'ledger',
  ledger: 'ledger',
  caption: 'caption',
  note: 'note',
  kicker: 'kicker',
  chapter: 'kicker',
  section: 'section',
  source: 'footnote',
  footnote: 'footnote',
  callout: 'callout',
  point: 'callout',
  underline: 'underline',
};

const TEXT_SIZES: Record<MotionTextStyle, number> = {
  plain: 40,
  heading: 72,
  tag: 40,
  label: 30,
  caption: 32,
  number: 96,
  highlight: 40,
  underline: 44,
  smallcaps: 34,
  note: 32,
  callout: 38,
  ledger: 110,
  kicker: 28,
  section: 76,
  footnote: 22,
  box: 40,
  mono: 46,
  lower: 58,
  dateline: 28,
  year: 34,
  card: 34,
};

const TEXT_WEIGHTS: Record<MotionTextStyle, number> = {
  plain: 500,
  heading: 700,
  tag: 700,
  label: 700,
  caption: 700,
  number: 700,
  highlight: 700,
  underline: 700,
  smallcaps: 600,
  note: 500,
  callout: 600,
  ledger: 600,
  kicker: 600,
  section: 700,
  footnote: 400,
  box: 700,
  mono: 600,
  lower: 700,
  dateline: 600,
  year: 700,
  card: 700,
};

const TEXT_WIDTHS: Partial<Record<MotionTextStyle, number>> = { box: 520, mono: 900, caption: 460, heading: 1500, kicker: 1300, note: 210, section: 200, footnote: 900, ledger: 1200 };

const TEXT_ALIGN: Partial<Record<MotionTextStyle, MotionElement['align']>> = {
  caption: 'left',
  heading: 'left',
  kicker: 'left',
  note: 'left',
  ledger: 'left',
  callout: 'left',
  footnote: 'right',
};

const TEXT_ENTER: Partial<Record<MotionTextStyle, MotionEnter>> = {
  label: 'wipe',
  number: 'fade',
  ledger: 'fade',
  note: 'wipe',
  footnote: 'fade',
  section: 'fade',
  kicker: 'fade',
};

/** Where the page's red margin sits on a 1920-wide frame; titles start just right of it, notes sit in it. */
const MARGIN_X = 250;
const TEXT_LEFT = 310;

/** Beat words that set an article on screen. */
const ARTICLE_WORDS = new Set(['article', 'newspaper', 'clipping', 'journal', 'document', 'excerpt']);
const ARTICLE_TILTS: MotionArticle['tilt'][] = ['up', 'left', 'down', 'right'];

/** The words of an article as plain text, without the green and heavy marks. */
const articlePlain = (text: string) => text.replace(/!!(.+?)!!/g, '$1').replace(/\*(.+?)\*/g, '$1');

/** True when a phrase is somewhere in the article's headline or paragraphs. */
export function articleHas(page: MotionArticle, phrase: string) {
  const needle = phrase.toLowerCase().trim();
  return !!needle && [page.headline, ...page.paragraphs.map((paragraph) => paragraph.text)].some((text) => articlePlain(text).toLowerCase().includes(needle));
}

/** Adds a paragraph; words marked *like this* become highlights that sweep in a moment after it appears. */
export function addParagraph(page: MotionArticle, text: string, at: number) {
  const marked = [...text.matchAll(/\*(.+?)\*/g)].map((match) => match[1]);
  page.paragraphs.push({ at, text: text.replace(/\*(.+?)\*/g, '$1') });
  marked.forEach((phrase, index) => page.highlights.push({ at: at + 1.2 + index * 1.1, phrase }));
}

/** A shot that fills the frame (one picture, a parallax, a split screen or a collage), as against an inset or bars. */
const FULL_LAYOUTS = new Set(['split', 'grid', 'map', 'chart', 'timeline', 'article', 'vintage', 'matchcut']);

/** Old-film looks a "vintage" beat can name, and the preset each stands for. */
const VINTAGE_PRESET_WORDS: Record<string, string> = {
  silent: 'silent-1920s',
  'silent film': 'silent-1920s',
  '1920s': 'silent-1920s',
  newsreel: 'newsreel-1940s',
  '1940s': 'newsreel-1940s',
  'archival tv': 'archival-television',
  'archival television': 'archival-television',
  broadcast: 'archival-television',
  faded: 'faded-photo',
  'faded photo': 'faded-photo',
  sepia: 'sepia-archive',
  'sepia archive': 'sepia-archive',
  bw: 'clean-bw',
  'black and white': 'clean-bw',
  'clean bw': 'clean-bw',
  worn: 'worn-reel',
  'worn reel': 'worn-reel',
};

const TIME_PATTERN = '(\\d+:\\d{1,2}(?:\\.\\d+)?|\\d+(?:\\.\\d+)?s?)';
/** "from 0:12", or "from 0:03 0:10" for the first and second clip of a split or a match cut. */
const FROM_PATTERN = new RegExp(`^(?:from|start at|starts at|trim)\\s+${TIME_PATTERN}(?:\\s*(?:,|and|then)?\\s*${TIME_PATTERN})?$`);
/** "speed 0.5", "speed 2x", "slow motion". */
const readClipSpeed = (key: string): number | null => {
  if (key === 'slow motion' || key === 'slow-mo' || key === 'slowmo') return 0.5;
  const match = /^(?:speed|playback)\s+(\d+(?:\.\d+)?)x?$/.exec(key);
  return match ? Math.max(0.1, Math.min(8, Number(match[1]))) : null;
};
const isFullShot = (element: MotionElement) => element.kind === 'parallax' && (!element.parallax?.layout || FULL_LAYOUTS.has(element.parallax.layout));

/** Grade words a beat may use, and the names they stand for. */
const GRADE_WORDS = 'film|bw|black and white|mono|sepia|warm|cold|cool|archival|neutral|faded|punchy|night|bleach|bleach bypass|emerald|green';
const GRADE_ALIASES: Record<string, string> = { 'black and white': 'bw', mono: 'bw', cool: 'cold', 'bleach bypass': 'bleach', green: 'emerald' };

/** How long each kind of cut takes by default, in seconds. */
const TRANSITION_SECONDS: Record<string, number> = { wipe: 0.7, iris: 0.9, blinds: 0.8, cut: 0, dissolve: 0.8, dip: 1, whip: 0.36, push: 0.6, slide: 0.6, zoom: 0.5, flash: 0.5, burn: 0.8, glide: 0.9 };

/** A cut named in a beat: "dissolve", "dip to black", "whip left", "push right 0.8s", "zoom through", "film burn". */
export function readTransition(key: string): MotionTransition | null {
  const match = /^(cut|hard cut|dissolve|crossfade|cross dissolve|dip|dip to black|fade through black|whip|whip pan|push|slide|zoom|zoom through|flash|light leak flash|burn|film burn|glide|wipe|soft wipe|iris|iris in|circle|blinds|venetian)(?:\s+(left|right|up|down))?(?:\s+(\d+(?:\.\d+)?)s)?$/.exec(key);
  if (!match) return null;
  const word = match[1];
  const kind = /cut/.test(word) ? 'cut' : /dissolve|crossfade/.test(word) ? 'dissolve' : /dip|black/.test(word) ? 'dip' : /whip/.test(word) ? 'whip' : /zoom/.test(word) ? 'zoom' : /flash/.test(word) ? 'flash' : /burn/.test(word) ? 'burn' : /wipe/.test(word) ? 'wipe' : /iris|circle/.test(word) ? 'iris' : /blinds|venetian/.test(word) ? 'blinds' : word;
  return { kind, seconds: match[3] ? Number(match[3]) : TRANSITION_SECONDS[kind] ?? 0.6, direction: (match[2] as MotionTransition['direction']) ?? 'left' };
}

/** The next shot's move when the beat names none: never the same move twice in a row. */
const SHOT_MOVES = ['push-in', 'drift-right', 'pull-out', 'drift-left', 'rise', 'push-in', 'drift-left', 'sink'];
let shotMoveTurn = 0;
function nextShotMove(last: string | null, layered: boolean) {
  if (layered) return last === 'push-in' ? 'orbit' : 'push-in';
  for (let tries = 0; tries < SHOT_MOVES.length; tries += 1) {
    const move = SHOT_MOVES[shotMoveTurn % SHOT_MOVES.length];
    shotMoveTurn += 1;
    if (move !== last) return move;
  }
  return 'drift';
}

/** Camera moves through a parallax shot, by the words a beat may use. */
const PARALLAX_MOVES: Record<string, string> = {
  'push in': 'push-in',
  push: 'push-in',
  'move in': 'push-in',
  'pull out': 'pull-out',
  'pull back': 'pull-out',
  'pan left': 'pan-left',
  'pan right': 'pan-right',
  'drift left': 'drift-left',
  'drift right': 'drift-right',
  'punch in': 'punch-in',
  'punch-in': 'punch-in',
  'zoom in': 'push-in',
  'zoom out': 'pull-out',
  'hold': 'hold',
  'static': 'hold',
  rise: 'rise',
  'crane up': 'rise',
  'tilt up': 'rise',
  sink: 'sink',
  'crane down': 'sink',
  'tilt down': 'sink',
  orbit: 'orbit',
  'swing': 'orbit',
  drift: 'drift',
};

const LOOP_WORDS: Record<string, MotionLoop> = { float: 'float', pulse: 'pulse', drift: 'drift', 'push in': 'drift', still: 'none' };

const POSITIONS: Record<string, [number, number]> = {
  center: [0.5, 0.5],
  centre: [0.5, 0.5],
  middle: [0.5, 0.5],
  left: [0.22, 0.5],
  right: [0.78, 0.5],
  top: [0.5, 0.2],
  bottom: [0.5, 0.8],
  'top left': [0.2, 0.24],
  'top right': [0.8, 0.24],
  'bottom left': [0.2, 0.78],
  'bottom right': [0.8, 0.78],
  'top-left': [0.2, 0.24],
  'top-right': [0.8, 0.24],
  'bottom-left': [0.2, 0.78],
  'bottom-right': [0.8, 0.78],
};

type Placement =
  | { kind: 'auto' }
  | { kind: 'at'; x: number; y: number }
  | { kind: 'relative'; to: string; side: 'below' | 'above' | 'left' | 'right' }
  /** Standing behind another element (by id), bottoms level. */
  | { kind: 'behind'; to: string };

interface Draft {
  element: MotionElement;
  placement: Placement;
  scene: number;
  /** The element this one sits under when placed automatically (tags under the picture before them). */
  follows: string | null;
  sized: boolean;
}

export interface MotionStoryResult {
  elements: MotionElement[];
  camera: MotionCameraKey[];
  problems: string[];
  /** Palette selected by a `style NAME` beat, or null when the story has none. */
  palette: MotionPalette | null;
  /** Page settings a style beat sets (paper colour, grid, light), or null. */
  background: Partial<BackgroundSettings> | null;
  /** Pictures the beats ask for that have not been uploaded yet, by name. */
  missingPictures: string[];
  /** Seconds the last thing finishes, for sizing the clip. */
  lastSecond: number;
  /** Where an "end" beat says the edit stops, if there is one: the clip is cut exactly there. */
  endSecond: number | null;
}

/** Splits `"A" "B" C` into its quoted parts (or the whole text when nothing is quoted). */
function quoted(rest: string): string[] {
  const parts: string[] = [];
  const pattern = /"([^"]*)"|“([^”]*)”|'([^']*)'/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(rest))) parts.push(match[1] ?? match[2] ?? match[3] ?? '');
  if (parts.length === 0 && rest.trim()) parts.push(rest.trim());
  return parts.map((part) => part.replace(/\\n|\s\/\/\s/g, '\n'));
}

/**
 * Reads the beats and builds the scene. One beat per line:
 *
 *   0:00 section 3
 *   0:00 kicker "Chapter three · The cost squeeze"
 *   0:00 title "Why factories are leaving *Germany*"   (starred words get a red-pen underline)
 *   0:01 image factory | center | pop
 *   0:02 tag "Combustion era" | below factory          (serif on a highlighter swipe)
 *   0:03 note "costs went up first"                    (red italic, in the margin)
 *   0:04 image battery | right
 *   0:05 arrow factory -> battery                     (editorial; add | pen for the red pen)
 *   0:06 route port -> factory                       (dashed, with a token travelling along)
 *   0:07 label "High labour costs" "+38% since 2015"  (small caps with a caption)
 *   0:08 number "€4.2 bn" "left Germany in 2025"      (ledger figure, red note beside)
 *   0:08 brace coins, factory "all three rose together"
 *   0:08 circle battery
 *   0:08 callout "Labour costs rose 38%"
 *   0:08 source "Destatis, 2025"
 *   0:09 stat "4.2 MILLION" "Scientists & engineers" "Largest in the EU" | icon engineer
 *   0:12 flow railway, factory, wind -> approved
 *   0:14 pins "Underinvestment" "Weak digitalisation" "Bureaucracy"
 *   0:16 focus battery | zoom 1.4
 *   0:19 wide
 *   0:20 clear
 *
 * A time range ("0:04-0:09") makes that item leave at the second time.
 * Pictures come from the uploaded assets by name; anything without a
 * position is laid out automatically.
 */
/** How long a year in the corner shows before it fades, unless the beat keeps it. */
const YEAR_SECONDS = 4;

export function buildMotionStory(
  script: string,
  assets: AssetRef[],
  canvas: Pick<CanvasSettings, 'width' | 'height'>,
  defaults: Pick<MotionContent, 'storyEnter' | 'storyEnterSeconds'>,
  /** Historical borders already loaded from the geojson folder, for map shots with "era" beats. */
  options: { eras?: MapEra[]; states?: MapStateLabel[]; stateLines?: number[][]; stateShapes?: MapStateShape[] } = {},
): MotionStoryResult {
  const W = canvas.width;
  const H = canvas.height;
  const problems: string[] = [];
  const drafts: Draft[] = [];
  const camera: MotionCameraKey[] = [];
  // Every story starts in the edit look; a style beat can change it.
  let palette: MotionPalette | null = STORY_STYLE_PALETTES.edit;
  let background: Partial<BackgroundSettings> | null = STORY_STYLE_BACKGROUNDS.edit;
  const missingPictures: string[] = [];
  let scene = 0;
  let serial = 0;
  let callouts = 0;
  /** Things placed around others (braces, circles), settled once everything has a spot. */
  const fixups: (() => void)[] = [];
  let lastImage: string | null = null;
  const id = (kind: string) => `${MOTION_STORY_PREFIX}${kind}-${(serial += 1)}`;
  /** The badges round each hub, for "send pboc -> all". */
  const spokesOf = new Map<string, string[]>();
  /** Stacks that stand behind another element: drawn just before it. */
  const behindOf: [string, string][] = [];
  /** Notes that stay through every scene (the corner aside). */
  const persistent = new Set<string>();
  /** The year plate on screen (see "year"): the next one takes its place. */
  let yearPlate: MotionElement | null = null;

  /** A short stem joining something placed just above or below another thing to it. */
  const addStem = (element: MotionElement, placement: Placement, at: number, until: number | null) => {
    if (placement.kind !== 'relative' || (placement.side !== 'above' && placement.side !== 'below')) return;
    const target = byName(placement.to);
    if (!target) return;
    const above = placement.side === 'above';
    // Reach the drawing itself, not the empty margin round a built-in icon; and start under a badge's name.
    const inset = isBuiltInIcon(target.element.assetId ?? '') && target.element.kind === 'image' ? target.element.height * 0.09 : 0;
    const chip = !above && target.element.kind === 'node' ? nodeChipHeight(target.element) : 0;
    const stem = newMotionElement('line', {
      id: id('stem'),
      name: `${element.name} stem`,
      // Anchors keep a small gap from what they touch; a stem cancels it so it joins the two.
      from: { ...anchorTo(element.id, above ? 'bottom' : 'top'), y: above ? -18 : 18 },
      to: { ...anchorTo(target.element.id, above ? 'top' : 'bottom'), y: (above ? 1 : -1) * (18 + inset) + chip },
      arrowStyle: 'thin',
      strokeWidth: 3,
      strokeColor: (element.kind === 'tray' ? palette?.ink : palette?.accent) ?? null,
      head: false,
      dotStart: false,
      dotEnd: false,
      curve: 0,
    });
    stem.enterAt = at;
    stem.enter = 'draw';
    stem.enterDuration = 0.3;
    stem.exitAt = until;
    drafts.push({ element: stem, placement: { kind: 'at', x: 0, y: 0 }, scene, follows: null, sized: true });
  };

  /** A tray is as big as the coins it will end up holding. */
  const sizeTray = (element: MotionElement) => {
    const coin = element.fontSize;
    const { gap, pad } = trayGeometry(coin);
    const count = (element.items ?? []).length;
    const columns = Math.max(3, Math.min(TRAY_COLUMNS, count));
    const rows = Math.max(1, Math.ceil(count / TRAY_COLUMNS));
    element.width = pad * 2 + columns * coin + (columns - 1) * gap;
    element.height = pad * 2 + rows * coin + (rows - 1) * gap;
  };
  const addCoins = (element: MotionElement, count: number, at: number) => {
    const extra = Array.from({ length: count }, (_, index) => ({ text: '', placeholder: '', revealAt: at + index * 0.12, checkAt: null, strikeAt: null }));
    element.items = [...(element.items ?? []), ...extra];
    // Laid out at the size it ends at; the tray is drawn from its top edge and grows down to it.
    sizeTray(element);
  };

  const byName = (name: string): Draft | null => {
    const key = normalizeName(name);
    if (!key) return null;
    return lookUp(drafts, name);
  };

  const anchorFor = (name: string, where: string): MotionAnchor | null => {
    const match = /^(\d+(?:\.\d+)?)%?\s*[, ]\s*(\d+(?:\.\d+)?)%?$/.exec(name.trim());
    if (match) {
      const isPercent = name.includes('%') || (Number(match[1]) <= 100 && Number(match[2]) <= 100);
      return isPercent ? anchorAt((Number(match[1]) / 100) * W, (Number(match[2]) / 100) * H) : anchorAt(Number(match[1]), Number(match[2]));
    }
    const target = byName(name);
    if (target) return anchorTo(target.element.id);
    problems.push(`${where}: nothing called "${name.trim()}" has been shown yet.`);
    return null;
  };

  /** The last shot's camera move, so the next one can differ. */
  let lastShotMove: string | null = null;
  /** Hands the frame from the shot on screen to a new one, with its cut; the old shot's words leave with it. */
  const cutIn = (element: MotionElement, transition: MotionTransition | null, at: number) => {
    const kind = transition ?? { kind: 'cut', seconds: 0, direction: 'left' as const };
    element.enter = 'none';
    element.exit = 'none';
    element.enterDuration = 0.01;
    element.exitDuration = 0.01;
    element.parallax!.transition = kind;
    currentScene = null;
    const previous = [...drafts]
      .reverse()
      .find((draft) => isFullShot(draft.element) && draft.element.enterAt < at && (draft.element.exitAt === null || draft.element.exitAt > at));
    if (!previous) return;
    previous.element.exitAt = at + kind.seconds;
    previous.element.parallax!.outro = kind;
    for (const draft of drafts) {
      const other = draft.element;
      if (other === previous.element || isFullShot(other) || other.parallax?.layout === 'letterbox' || persistent.has(other.id)) continue;
      if (other.enterAt >= previous.element.enterAt && (other.exitAt === null || other.exitAt > at)) other.exitAt = at + kind.seconds * 0.5;
    }
  };
  /** Map, chart and timeline shots, built once every beat is read. */
  const scenes: { element: MotionElement; where: string; map: string[]; build: (seconds: number) => void }[] = [];
  /** The map shot that "> beats" add to. */
  let currentScene: (typeof scenes)[number] | null = null;
  /** Articles take turns tilting up, left, down and right unless a beat names the tilt. */
  let articleTurn = 0;
  /** Where an "end" beat stops the edit. */
  let endSecond: number | null = null;
  /** The grade every shot gets unless it names one; a "grade" beat changes it. */
  let shotGrade = 'neutral';
  /** The letterbox on screen at a moment, if any. */
  const activeLetterbox = (when: number) =>
    drafts.find((draft) => draft.element.parallax?.layout === 'letterbox' && draft.element.enterAt <= when && (draft.element.exitAt === null || draft.element.exitAt > when))?.element ?? null;
  /** The font pair set by the last "fonts" beat; every element made after it uses that pair. */
  let storyFontPair: string | null = null;
  /** Where the current panel of the board sits; "next" moves it along. */
  const panel = { x: 0, y: 0 };
  const panelOf = new Map<string, { x: number; y: number }>();
  /** Where new things without a spot go after a "make room" move, and which elements took it. */
  let room = { x: 0, y: 0 };
  /** "Make room" moves, resolved after layout so each fits what is really on screen. */
  const pendingMoves: { at: number; kind: MoveKind; ids: string[]; panel: { x: number; y: number } }[] = [];
  let roomBatch = 0;
  /** Things placed without a spot after each "make room" move, by move: stacked in the freed space. */
  const roomGroups = new Map<number, { room: { x: number; y: number }; drafts: Draft[] }>();

  script.split(/\r?\n/).forEach((rawLine, lineIndex) => {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) return;
    const where = `Line ${lineIndex + 1}`;
    const [head, ...optionParts] = line.split('|').map((part) => part.trim());
    const timeMatch = /^\[?(\d+:\d{1,2}(?:\.\d+)?|\d+(?:\.\d+)?s?)(?:\s*[-–]\s*(\d+:\d{1,2}(?:\.\d+)?|\d+(?:\.\d+)?s?))?\]?\s+(.*)$/.exec(head);
    if (!timeMatch) {
      problems.push(`${where}: start with a time, e.g. "0:04 image factory".`);
      return;
    }
    const at = parseTime(timeMatch[1]) ?? 0;
    const until = timeMatch[2] ? parseTime(timeMatch[2]) : null;
    const body = timeMatch[3].trim();
    const commandMatch = /^([a-z-]+)\s*(.*)$/i.exec(body);
    // "> China | names" adds a map beat to the map shot on screen, timed from when that shot began.
    if (body.startsWith('>')) {
      // On an article, "> text" is the next paragraph, appearing at its time.
      const page = currentScene?.element.parallax?.article;
      if (currentScene && page) {
        addParagraph(page, body.slice(1).trim().replace(/^["“]|["”]$/g, ''), Math.max(0, at - currentScene.element.enterAt));
        return;
      }
      if (!currentScene || currentScene.element.parallax?.layout !== 'map') {
        problems.push(`${where}: a "> beat" belongs to a map shot or an article; start one first with "map" or "article".`);
        return;
      }
      const relative = Math.max(0, at - currentScene.element.enterAt);
      currentScene.map.push(`${relative.toFixed(2)}s ${body.slice(1).trim()}${optionParts.length ? ` | ${optionParts.join(' | ')}` : ''}`);
      return;
    }
    const typedCommand = commandMatch ? commandMatch[1].toLowerCase() : '';
    const rest = commandMatch ? commandMatch[2].trim() : '';
    // "split" and "grid" with quoted pictures are a split screen and a collage; without, the older drawings.
    const namesPictures = /^["“]/.test(rest);
    const command = typedCommand === 'split' && namesPictures ? 'splitscreen' : typedCommand === 'grid' && namesPictures ? 'collage' : typedCommand;

    // Options shared by everything.
    let placement: Placement = { kind: 'auto' };
    let enter: MotionEnter | null = null;
    let enterSeconds: number | null = null;
    let blurAmount: number | null = null;
    let loop: MotionLoop | null = null;
    let alias: string | null = null;
    let sizeWidth: number | null = null;
    let sizeHeight: number | null = null;
    let color: string | null = null;
    let zoom: number | null = null;
    let iconName: string | null = null;
    let meterMax: number | null = null;
    let segmentCount: number | null = null;
    let pulseSpeed: number | null = null;
    let pulseStrength: number | null = null;
    let pictureName: string | null = null;
    let nextAfter: number | null = null;
    let notesAt: number[] = [];
    const postcardTitles: { text: string; at: number }[] = [];
    let rankChange: { from: string; to: string; at: number } | null = null;
    let carried: string | null = null;
    let stagger: number | null = null;
    let token: string | null = null;
    let coins: number | null = null;
    let behind: string | null = null;
    let stampIcon: string | null = null;
    let fontChoice: string | null = null;
    let parallaxMove: string | null = null;
    let depthStrength: number | null = null;
    let grade: string | null = null;
    let parallaxTitle: string | null = null;
    let parallaxCaption: string | null = null;
    // Video clips: where in each clip the shot starts, and how fast it plays.
    let clipFrom: number | null = null;
    let clipFrom2: number | null = null;
    let clipSpeed: number | null = null;
    const layout: MotionParallax['layout'] =
      command === 'splitscreen' || command === 'split-screen' || command === 'versus' ? 'split'
      : command === 'collage' || command === 'mosaic' || command === 'contact' ? 'grid'
      : command === 'inset' || command === 'pip' ? 'inset'
      : command === 'map' || command === 'globe' ? 'map'
      : command === 'chart' || command === 'graph' ? 'chart'
      : command === 'timeline' || command === 'years' ? 'timeline'
      : ARTICLE_WORDS.has(command) ? 'article'
      : command === 'vintage' || command === 'old-film' || command === 'archive-film' ? 'vintage'
      : command === 'matchcut' || command === 'match-cut' ? 'matchcut'
      : undefined;
    const isScene = layout === 'map' || layout === 'chart' || layout === 'timeline' || layout === 'article';
    const articleBits: { by?: string; date?: string; section?: string; tilt?: MotionArticle['tilt']; paper?: boolean } = {};
    let seriesNames: string[] = [];
    let sourceText = '';
    let stopYear: string | null = null;
    // A shot fills the frame and hands over to the next shot with a cut; split screens and collages do too.
    const isShot = command === 'shot' || command === 'still' || command === 'frame' || layout === 'split' || layout === 'grid' || isScene;
    const isParallax = command === 'parallax' || command === 'depth' || command === 'scene3d' || isShot || layout === 'inset';
    let transition: MotionTransition | null = null;
    let focus: { x: number; y: number } | null = null;
    const flags = new Set<string>();
    // A hierarchy reads its own options (rows, labels, suspect…), so they are not checked here.
    for (const option of command === 'hierarchy' || command === 'org-chart' || command === 'hall' || command === 'seating' || command === 'tally' || command === 'headcount' || layout === 'vintage' || layout === 'matchcut' ? [] : optionParts) {
      const key = option.toLowerCase().replace(/\s+/g, ' ').trim();
      if (!key) continue;
      // "end | dip" reads its own options.
      if (command === 'end' || command === 'out') continue;
      // "postcard … | titles "PRESIDENT" at 2.7s; "CHAIRMAN" at 5.4s": titles listed under the name, each at its own second.
      if ((command === 'hexagon' || command === 'postcard' || command === 'hex') && /^titles?\s/.test(key)) {
        for (const match of option.trim().matchAll(/["“]([^"”]+)["”]\s*(?:at\s*(\d+(?:\.\d+)?)\s*s?)?/g)) postcardTitles.push({ text: match[1], at: match[2] ? Number(match[2]) : 1.5 + postcardTitles.length });
        continue;
      }
      // "postcard … | red": the name under the postcard in red.
      if ((command === 'hexagon' || command === 'postcard' || command === 'hex') && ['red', 'red name', 'in red'].includes(key)) {
        flags.add('red');
        continue;
      }
      if (isParallax) {
        // A video clip: where in it the shot starts, and its speed.
        const fromMatch = FROM_PATTERN.exec(key);
        if (fromMatch) {
          clipFrom = parseTime(fromMatch[1]);
          clipFrom2 = fromMatch[2] ? parseTime(fromMatch[2]) : null;
          continue;
        }
        const speed = readClipSpeed(key);
        if (speed !== null) {
          clipSpeed = speed;
          continue;
        }
        // Camera moves, grades, strength and the words that float inside the shot.
        const move = PARALLAX_MOVES[key];
        const cut = readTransition(key);
        const focusMatch = /^focus\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%$/.exec(key);
        if (cut) {
          transition = cut;
          continue;
        }
        if (focusMatch) {
          focus = { x: Number(focusMatch[1]) / 100, y: Number(focusMatch[2]) / 100 };
          continue;
        }
        if (isScene) {
          const seriesMatch = /^series\s+(.+)$/i.exec(option.trim());
          const sourceMatch = /^source\s+["“]?(.+?)["”]?$/i.exec(option.trim());
          const stopMatch = /^(?:stop|end|land)(?:\s+(?:at|on))?\s+(\d{1,4})$/.exec(key);
          if (seriesMatch) {
            seriesNames = quoted(seriesMatch[1]);
            continue;
          }
          if (sourceMatch) {
            sourceText = sourceMatch[1];
            continue;
          }
          if (stopMatch) {
            stopYear = stopMatch[1];
            continue;
          }
          if (['counter', 'strip', 'stack', 'cards', 'classic'].includes(key)) {
            flags.add(key);
            continue;
          }
          if (layout === 'article') {
            const bit = /^(by|date|dated|section|desk)\s+["“]?(.+?)["”]?$/i.exec(option.trim());
            const tilt = /^tilt(?:ed)?\s+(up|down|left|right|flat|none)$/.exec(key);
            if (bit) {
              const word = bit[1].toLowerCase();
              if (word === 'by') articleBits.by = bit[2];
              else if (word.startsWith('date')) articleBits.date = bit[2];
              else articleBits.section = bit[2];
              continue;
            }
            if (tilt) {
              articleBits.tilt = tilt[1] === 'none' ? 'flat' : (tilt[1] as MotionArticle['tilt']);
              continue;
            }
            if (key === 'paper' || key === 'newsprint' || key === 'print') {
              articleBits.paper = true;
              continue;
            }
            if (key === 'dark') continue;
          }
        }
        const gradeMatch = new RegExp(`^(?:grade|look|colou?r grade)\\s+(${GRADE_WORDS}|none)$`).exec(key) ?? new RegExp(`^(${GRADE_WORDS})$`).exec(key);
        const strengthWord = /^(?:depth|strength)\s+(\d+(?:\.\d+)?)$/.exec(key);
        const titleMatch = /^title\s+["“](.+)["”]$/i.exec(option.trim());
        const captionMatch = /^caption\s+["“](.+)["”]$/i.exec(option.trim());
        if (move) parallaxMove = move;
        else if (gradeMatch) grade = GRADE_ALIASES[gradeMatch[1]] ?? gradeMatch[1];
        else if (strengthWord) depthStrength = Math.min(3, Number(strengthWord[1]));
        else if (titleMatch) parallaxTitle = titleMatch[1];
        else if (captionMatch) parallaxCaption = captionMatch[1];
        else if (['no grain', 'no dust', 'no shake', 'leak', 'light leak', 'fog', 'smoke', 'haze', 'handheld', 'dust', 'still', 'focus pull', 'pull focus', 'rack focus', 'defocus', 'blur out', 'sweep', 'light sweep', 'shine', 'across', 'stacked', 'rows', 'left', 'right', 'top left', 'top right', 'bottom left', 'bottom right', 'big', 'small', 'separate', 'layered', 'backdrop', 'blurred', 'soft background', 'censor', 'censored', 'blur violence', 'censor light', 'light censor'].includes(key)) flags.add(key);
        if (move || gradeMatch || strengthWord || titleMatch || captionMatch || flags.has(key)) continue;
      }
      const rel = /^(below|under|above|over|left of|right of)\s+(.+)$/.exec(key);
      const at2 = /^at\s+(\d+(?:\.\d+)?)(%?)\s*[, ]\s*(\d+(?:\.\d+)?)(%?)$/.exec(key);
      const size = /^(size|width)\s+(\d+(?:\.\d+)?)$/.exec(key);
      const height = /^height\s+(\d+(?:\.\d+)?)$/.exec(key);
      const over = /^(?:over|for)\s+(\d+(?:\.\d+)?)s?$/.exec(key);
      const zoomMatch = /^zoom\s+(\d+(?:\.\d+)?)x?$/.exec(key);
      const colorMatch = /^colou?r\s+(#[0-9a-f]{6})$/.exec(key);
      const asMatch = /^as\s+(.+)$/.exec(key);
      const iconMatch = /^icon\s+(.+)$/.exec(key);
      const curve = /^curve\s+(-?\d+(?:\.\d+)?)$/.exec(key);
      const maxMatch = /^max\s+(\d+(?:\.\d+)?)$/.exec(key);
      const segmentsMatch = /^segments\s+(\d+)$/.exec(key);
      const speedMatch = /^speed\s+(\d+(?:\.\d+)?)$/.exec(key);
      const strengthMatch = /^strength\s+(\d+(?:\.\d+)?)$/.exec(key);
      const pictureMatch = /^(?:image|photo|picture|pictures)\s+["“]?(.+?)["”]?$/i.exec(option.trim());
      const nextMatch = /^(?:second|next|then)\s+(?:after|in)\s+(\d+(?:\.\d+)?)\s*s?$/.exec(key);
      // "notes at 10.8s, 13.4s": when each card's note (the third and fourth quoted parts) comes in, two cards side by side.
      const notesAtMatch = /^notes?\s+at\s+(\d+(?:\.\d+)?)\s*s?(?:\s*,\s*(\d+(?:\.\d+)?)\s*s?)?$/.exec(key);
      const rankMatch = /^rank\s+["“](.+?)["”]\s*->\s*["“](.+?)["”](?:\s+(?:at|after)\s+(\d+(?:\.\d+)?)\s*s?)?$/i.exec(option.trim());
      const carryMatch = /^carry(?:ing)?\s+["“]?(.+?)["”]?$/i.exec(option.trim());
      const staggerMatch = /^(?:stagger|every)\s+(\d+(?:\.\d+)?)s?$/.exec(key);
      const fontMatch = /^(?:font|face|typeface)\s+(.+)$/.exec(key);
      const blurMatch = /^blur\s+(\d+(?:\.\d+)?)(?:px)?$/.exec(key);
      if (blurMatch) {
        blurAmount = Number(blurMatch[1]);
        continue;
      }
      if (fontMatch) {
        fontChoice = fontMatch[1];
        continue;
      }
      const tokenMatch = /^(?:token|coin|sign)\s+(\S{1,4})$/i.exec(option.trim());
      const coinsMatch = /^(?:coins|tokens|send)\s+(\d+)$/.exec(key);
      const behindMatch = /^behind\s+(.+)$/.exec(key);
      const badgeMatch = /^badge\s+(.+)$/.exec(key);
      if (POSITIONS[key]) placement = { kind: 'at', x: POSITIONS[key][0] * W, y: POSITIONS[key][1] * H };
      // "over 0.4" is a length, not "above an element called 0.4".
      else if (over) enterSeconds = Number(over[1]);
      else if (rel) {
        const side = rel[1] === 'under' ? 'below' : rel[1] === 'over' ? 'above' : rel[1] === 'left of' ? 'left' : rel[1] === 'right of' ? 'right' : (rel[1] as 'below' | 'above');
        placement = { kind: 'relative', to: rel[2], side };
      } else if (at2) {
        const x = Number(at2[1]);
        const y = Number(at2[3]);
        placement = { kind: 'at', x: at2[2] || x <= 100 ? (x / 100) * W : x, y: at2[4] || y <= 100 ? (y / 100) * H : y };
      } else if (size) sizeWidth = Number(size[2]);
      else if (height) sizeHeight = Number(height[1]);
      else if (zoomMatch) zoom = Number(zoomMatch[1]);
      else if (colorMatch) color = colorMatch[1].toUpperCase();
      else if (asMatch) alias = asMatch[1].trim();
      else if (iconMatch) iconName = iconMatch[1].trim();
      else if (curve) flags.add(`curve:${curve[1]}`);
      else if (maxMatch) meterMax = Number(maxMatch[1]);
      else if (segmentsMatch) segmentCount = Number(segmentsMatch[1]);
      else if (speedMatch) pulseSpeed = Number(speedMatch[1]);
      else if (strengthMatch) pulseStrength = Number(strengthMatch[1]);
      else if (pictureMatch) pictureName = pictureMatch[1].trim();
      else if (nextMatch) nextAfter = Number(nextMatch[1]);
      else if (notesAtMatch) notesAt = [Number(notesAtMatch[1]), ...(notesAtMatch[2] ? [Number(notesAtMatch[2])] : [])];
      else if (rankMatch) rankChange = { from: rankMatch[1], to: rankMatch[2], at: Number(rankMatch[3] ?? 2) };
      else if (carryMatch) carried = carryMatch[1].trim();
      else if (staggerMatch) stagger = Number(staggerMatch[1]);
      else if (tokenMatch) token = tokenMatch[1];
      else if (coinsMatch) coins = Number(coinsMatch[1]);
      else if (behindMatch) behind = behindMatch[1].trim();
      else if (badgeMatch) stampIcon = badgeMatch[1].trim();
      else if (ENTER_WORDS[key]) enter = ENTER_WORDS[key];
      else if (LOOP_WORDS[key] !== undefined) loop = LOOP_WORDS[key];
      else if (['disc', 'circle behind', 'glow', 'gray', 'grey', 'black and white', 'bw', 'keep', 'big', 'huge', 'giant', 'small', 'thin', 'bold', 'dashed', 'serif', 'sans', 'condensed', 'count', 'shadow', 'no blend', 'straight', 'dots', 'no head', 'box', 'pen', 'editorial', 'route', 'ring', 'bar', 'beacon', 'round', 'pole', 'no value', 'still', 'rail', 'no name', 'steady', 'no label', 'typewriter', 'one line', 'single line', 'nowrap', 'no wrap', 'start close', 'danger', 'blood'].includes(key)) flags.add(key === 'blood' ? 'danger' : key);
      else problems.push(`${where}: did not understand "${option}".`);
    }

    const timing = (element: MotionElement, fallback: MotionEnter) => {
      element.enterAt = at;
      element.enter = enter ?? fallback;
      element.enterDuration = enterSeconds ?? (element.enter === 'draw' ? Math.max(0.8, defaults.storyEnterSeconds) : defaults.storyEnterSeconds);
      element.exitAt = until;
      if (loop !== null) element.loop = loop;
      if (flags.has('keep')) element.exitAt = null;
      return element;
    };
    const push = (element: MotionElement, follows: string | null = null) => {
      if (color) {
        if (element.kind === 'text' || element.kind === 'stat') {
          if (['tag', 'label', 'caption', 'highlight', 'underline', 'callout'].includes(element.textStyle)) element.fill = color;
          else element.color = color;
        } else if (element.kind === 'meter') element.fill = color;
        else if (element.kind === 'flag') element.color = color;
        else if (element.kind === 'pulse') element.pulseColor = color;
        else if (element.kind === 'image' && isBuiltInIcon(element.assetId ?? '')) element.color = color;
        else element.strokeColor = color;
      }
      drafts.push({ element, placement, scene, follows, sized: sizeWidth !== null });
      return element;
    };

    const draftsBefore = drafts.length;
    switch (command) {
      case 'style': {
        const typed = rest.toLowerCase().replace(/^['"]|['"]$/g, '').trim();
        const styleName = STYLE_ALIASES[typed] ?? typed;
        const stylePalette = STORY_STYLE_PALETTES[styleName];
        if (styleName === 'notes' || styleName === 'project' || styleName === 'theme') {
          // The project's own theme colours: the older Marginal Notes look.
          palette = null;
          background = null;
        } else if (stylePalette) {
          palette = stylePalette;
          background = STORY_STYLE_BACKGROUNDS[styleName] ?? null;
        }
        else problems.push(`${where}: unknown style "${rest}". Try ${Object.keys(STORY_STYLE_PALETTES).join(', ')}.`);
        break;
      }
      case 'image':
      case 'show':
      case 'picture':
      case 'photo':
      case 'icon': {
        const name = rest.replace(/^["'“]|["'”]$/g, '').trim();
        // Your uploads first; otherwise a built-in icon drawn by the app.
        const asset = findAsset(assets, name);
        const builtIn = asset ? null : findBuiltInIcon(name);
        if (!asset && !builtIn) problems.push(`${where}: no uploaded picture or built-in icon is called "${name}". Upload it, or pick a built-in icon (it is shown as a placeholder until then).`);
        const width = sizeWidth ?? (command === 'icon' ? 220 : builtIn ? 380 : 560);
        const aspect = asset?.width && asset?.height ? asset.height / asset.width : builtIn ? 1 : 0.75;
        const element = newMotionElement('image', {
          id: id('image'),
          name: alias ?? (asset ? asset.name.replace(/\.[a-z0-9]+$/i, '') : name),
          assetId: asset?.id ?? builtIn?.id ?? null,
          width,
          height: sizeHeight ?? Math.round(width * aspect),
          disc: flags.has('disc') || flags.has('circle behind') || flags.has('glow'),
          grayscale: flags.has('gray') || flags.has('grey') || flags.has('black and white') || flags.has('bw') ? 1 : 0,
          blendWhite: !flags.has('no blend'),
          shadow: flags.has('shadow'),
          loop: 'drift',
          loopAmount: 0.3,
        });
        push(timing(element, defaults.storyEnter));
        lastImage = element.id;
        break;
      }
      case 'highlight':
      case 'mark':
      case 'marker':
        // With an article on screen, "highlight "phrase"" sweeps green over those words now.
        if (currentScene?.element.parallax?.article) {
          const page = currentScene.element.parallax.article;
          const phrases = quoted(rest);
          for (const phrase of phrases.length ? phrases : [rest]) {
            if (!articleHas(page, phrase)) problems.push(`${where}: "${phrase}" is not in the article's text, so there is nothing to highlight.`);
            else page.highlights.push({ at: Math.max(0, at - currentScene.element.enterAt), phrase });
          }
          break;
        }
      // falls through to a text beat when there is no article
      case 'tag':
      case 'label':
      case 'smallcaps':
      case 'title':
      case 'heading':
      case 'text':
      case 'number':
      case 'figure':
      case 'ledger':
      case 'caption':
      case 'note':
      case 'kicker':
      case 'chapter':
        if (command === 'chapter' && quoted(rest).length >= 2) {
          // "chapter "CHAPTER ONE" "THE BOY FROM THE DESERT"": a chapter card. The shot behind blurs and darkens,
          // the first line comes in small and light, the title under it large and heavy, each sliding up.
          const [kicker = '', title = ''] = quoted(rest);
          const element = newMotionElement('hexagon', {
            id: id('chapter'),
            name: alias ?? title.replace(/\*/g, '').slice(0, 40),
            text: title,
            hexItems: [],
            hexNote: kicker,
            hexChapter: true,
            ...(blurAmount !== null ? { hexBlur: blurAmount } : {}),
            width: W,
            height: H,
            x: W / 2,
            y: H / 2,
            pinned: true,
            loop: 'none',
          });
          push(timing(element, 'fade'));
          element.enterDuration = enterSeconds ?? 0.8;
          element.exit = 'fade';
          element.exitDuration = 0.8;
          break;
        }
      // falls through
      case 'section':
      case 'source':
      case 'footnote':
      case 'callout':
      case 'point':
      case 'underline': {
        const [first = '', second = ''] = quoted(rest);
        let style = TEXT_COMMANDS[command];
        // "box" asks for the older boxed looks: a filled tag, or a condensed accent number.
        if (flags.has('box') && command === 'tag') style = 'tag';
        if (flags.has('box') && command === 'number') style = 'number';
        // The clean look: tags are solid chips, figures are plain dark numbers.
        const clean = refinedLook(palette);
        if (clean && command === 'tag') style = 'tag';
        if (clean && (command === 'number' || command === 'figure')) style = 'number';
        const big = flags.has('big');
        const small = flags.has('small');
        // huge and giant: poster-sized words that fill the frame.
        const scaleBy = flags.has('giant') ? 3 : flags.has('huge') ? 2.2 : big ? 1.4 : small ? 0.75 : 1;
        const fontSize = Math.round(TEXT_SIZES[style] * scaleBy);
        let text = first;
        if (style === 'footnote' && !/^source/i.test(text)) text = `Source: ${text}`;
        if (style === 'section' && /^\d+$/.test(text.trim())) text = `§${text.trim()}`;
        if (style === 'callout') callouts += 1;
        const element = newMotionElement('text', {
          id: id('text'),
          name: alias ?? first.slice(0, 40),
          text,
          subtext: second,
          note: style === 'callout' ? String(callouts) : '',
          textStyle: style,
          fontSize,
          fontWeight: TEXT_WEIGHTS[style],
          uppercase: style === 'tag' || style === 'label',
          letterSpacing: style === 'tag' || style === 'label' ? 2 : style === 'heading' ? -1 : 0,
          // Titles, chapter kickers, section marks and big figures use the pair's display face;
          // notes its accent face; everything else its body face.
          font: flags.has('serif')
            ? 'serif'
            : flags.has('condensed') || style === 'tag' || style === 'number' || ['heading', 'kicker', 'section', 'ledger'].includes(style)
              ? 'condensed'
              : style === 'note'
                ? 'mono'
                : 'sans',
          width: sizeWidth ?? Math.round(Math.min(W * 0.92, (TEXT_WIDTHS[style] ?? 900) * Math.max(1, scaleBy / 1.4))),
          // Poster-sized words sit centred on their spot.
          // Set in the middle of the frame, words centre on it rather than starting from its left.
          align: scaleBy >= 2.2 || (placement.kind === 'at' && Math.abs(placement.x - W / 2) < W * 0.1) ? 'center' : TEXT_ALIGN[style] ?? 'center',
          countUp: flags.has('count') || ((style === 'number' || style === 'ledger') && /\d/.test(first)),
        });
        if (clean && style === 'number') {
          element.color = palette?.ink ?? null;
          element.font = 'sans';
          element.fontWeight = 600;
          element.fontSize = Math.round(58 * scaleBy);
          element.countUp = flags.has('count');
          element.letterSpacing = 0;
        }
        if (clean && style === 'tag') {
          element.font = 'sans';
          element.fontWeight = 600;
          element.uppercase = false;
          element.letterSpacing = 0;
          element.fontSize = Math.round(38 * scaleBy);
        }
        if (flags.has('bold')) element.fontWeight = 800;
        push(timing(element, clean && style === 'tag' ? 'wipe' : TEXT_ENTER[style] ?? 'rise'), lastImage);
        break;
      }
      case 'box':
      case 'sign': {
        // A solid label box, joined to what it names by a short stem when it sits above or below it.
        const [first = ''] = quoted(rest);
        const scaleBy = flags.has('big') ? 1.3 : flags.has('small') ? 0.8 : 1;
        const element = newMotionElement('text', {
          id: id('box'),
          name: alias ?? first.slice(0, 40),
          text: wrapWords(first.toUpperCase(), 18),
          textStyle: 'box',
          font: 'condensed',
          fontSize: Math.round(TEXT_SIZES.box * scaleBy),
          fontWeight: 700,
          uppercase: true,
          letterSpacing: 0.5,
          width: sizeWidth ?? Math.round(TEXT_WIDTHS.box! * scaleBy),
          align: 'center',
        });
        push(timing(element, 'pop'));
        addStem(element, placement, at, until);
        break;
      }
      case 'typed':
      case 'type':
      case 'typewriter':
      case 'mono': {
        // Typewritten words, typed out as they are said.
        const [first = ''] = quoted(rest);
        const oneLine = ['one line', 'single line', 'nowrap', 'no wrap'].some((word) => flags.has(word));
        const font = flags.has('serif') ? 'serif' : flags.has('sans') ? 'sans' : flags.has('condensed') ? 'condensed' : 'mono';
        const bold = flags.has('bold');
        // How wide a letter runs in this face: capitals and bold set wider than a typewriter's even letters.
        const capitals = first === first.toUpperCase() && /[A-Z]/.test(first);
        // The engraved serif is spaced out by 0.08em, so its letters run that much wider.
        const letter = ((font === 'mono' ? 0.62 : capitals ? 0.74 : 0.56) + (font === 'serif' ? 0.08 : 0)) * (bold ? 1.08 : 1);
        let fontSize = Math.round(TEXT_SIZES.mono * (flags.has('big') ? 1.3 : flags.has('small') ? 0.8 : 1) * (font === 'serif' ? 1.15 : 1));
        // On one line, a long phrase steps its size down rather than running off the frame.
        if (oneLine) fontSize = Math.min(fontSize, Math.floor((W * 0.9) / Math.max(1, first.length * letter)));
        const perLine = Math.max(10, Math.floor((sizeWidth ?? 640) / (fontSize * letter)));
        const text = oneLine ? first : wrapWords(first, perLine);
        const element = newMotionElement('text', {
          id: id('typed'),
          name: alias ?? first.slice(0, 40),
          text,
          textStyle: 'mono',
          // "| serif" types the words in an engraved display serif instead of the machine letters.
          font,
          fontSize,
          fontWeight: bold ? 800 : font === 'serif' ? 500 : 600,
          width: Math.max(sizeWidth ?? 0, Math.round(Math.max(...text.split('\n').map((line) => line.length)) * fontSize * letter + fontSize)),
          align: 'center',
        });
        // Captions slide up into place by default; "| typewriter" brings back the letter-by-letter typing.
        const typewriter = flags.has('typewriter');
        const typeSeconds = Math.max(0.6, Math.min(2.4, first.length * 0.04));
        timing(element, typewriter ? 'type' : 'rise');
        if (enterSeconds === null && element.enter === 'type') element.enterDuration = typeSeconds;
        push(element, lastImage);
        break;
      }
      case 'chip': {
        // A short solid chip under a figure: "69% of GDP".
        const [first = ''] = quoted(rest);
        const element = newMotionElement('text', {
          id: id('chip'),
          name: alias ?? first.slice(0, 40),
          text: first,
          textStyle: 'tag',
          font: 'sans',
          fontSize: Math.round(36 * (flags.has('big') ? 1.3 : flags.has('small') ? 0.8 : 1)),
          fontWeight: 600,
          fill: null,
          width: sizeWidth ?? 600,
          align: 'center',
        });
        push(timing(element, 'wipe'), lastImage);
        break;
      }
      case 'country':
      case 'outline': {
        // A country's shape in the scene's main colour, with its name inside.
        const [label] = quoted(rest);
        const query = rest.replace(/"[^"]*"|“[^”]*”/g, '').trim();
        const country = findCountry(query);
        if (!country) {
          problems.push(`${where}: no country called "${query}" in the map data.`);
          break;
        }
        const width = sizeWidth ?? 560;
        const element = newMotionElement('country', {
          id: id('country'),
          name: alias ?? country.name,
          countryId: country.id,
          text: flags.has('no name') ? '' : (label ?? country.name).toUpperCase(),
          width,
          height: sizeHeight ?? width,
          fontSize: Math.round(width * 0.105),
          loop: 'none',
        });
        push(timing(element, 'pop'));
        lastImage = element.id;
        break;
      }
      case 'icons':
      case 'icon-row':
      case 'cutoff':
      case 'cut-off':
      case 'crossed': {
        const appear = command === 'icons' || command === 'icon-row';
        // "cutoff plane "INTERNATIONAL FLIGHTS" at 2s; oil-pump "OIL EQUIPMENT" at 4s": icons in a row over the
        // blurred shot, each named under it, each crossed out in red at its own second.
        const body = rest.replace(/\|.*$/, '');
        const items: { icon: string; label: string; at: number | null }[] = [];
        for (const part of body.split(';')) {
          const match = /^\s*([a-z0-9-]+)\s+["“]([^"”]+)["”](?:\s+["“]([^"”]+)["”])?(?:\s+(?:at|x|crossed at)\s+(\d+(?:\.\d+)?)\s*s?)?\s*$/i.exec(part);
          if (!match) {
            if (part.trim()) problems.push(`${where}: write each as icon "WORDS" at 2s, e.g. plane "INTERNATIONAL FLIGHTS" at 2s.`);
            continue;
          }
          const found = findBuiltInIcon(match[1].replace(/-/g, ' ')) ?? findBuiltInIcon(match[1]);
          if (!found) problems.push(`${where}: no icon called "${match[1]}".`);
          items.push({ icon: found?.id ?? match[1], label: match[2].trim(), at: match[4] ? Number(match[4]) : null, ...(match[3] ? { note: match[3].trim() } : {}) });
        }
        if (items.length === 0) break;
        const element = newMotionElement('hexagon', {
          id: id('cutoff'),
          name: alias ?? items.map((item) => item.label).join(', ').slice(0, 60),
          text: '',
          hexItems: [],
          hexIcons: items,
          ...(appear ? { hexIconsAppear: true } : {}),
          width: W,
          height: H,
          x: W / 2,
          y: H / 2,
          pinned: true,
          loop: 'none',
        });
        push(timing(element, 'fade'));
        element.enterDuration = enterSeconds ?? 0.6;
        element.exit = 'fade';
        element.exitDuration = 0.6;
        break;
      }
      case 'hierarchy':
      case 'org-chart': {
        // "hierarchy "THE BA'ATH PARTY" | rows 1 3 5 | labels "LEADERS" "GENERALS" "MEMBERS" | suspect 2.1 2.3 at 4s |
        // replace at 6s | cells 3 "FIVE-MAN CELLS" at 9s": rows of small postcards joined by thin lines over the
        // blurred shot; suspects get a green border, then flip to new members; then the rows below the top break
        // up into cells of five whose lines upward fade out.
        const parts = ['', ...optionParts.map((part) => part.trim())];
        const [title = ''] = quoted(rest);
        let rows: number[] = [1, 3, 5];
        let labels: string[] = [];
        let pictureNames: (string | null)[] = [];
        let top: string | undefined;
        const suspects: [number, number][] = [];
        let suspectAt: number | null = null;
        let replaceAt: number | null = null;
        let cellsAt: number | null = null;
        let cells = 3;
        let cellsLabel: string | undefined;
        let names: string[] | undefined;
        let fresh: string | undefined;
        const seconds = (text: string) => {
          const match = /\bat\s+(\d+(?:\.\d+)?)\s*s?\b/i.exec(text);
          return match ? Number(match[1]) : null;
        };
        for (const part of parts.slice(1)) {
          const key = part.split(/\s+/)[0].toLowerCase();
          if (key === 'rows') {
            const counts = (part.match(/\d+/g) ?? []).map(Number).filter((n) => n >= 1 && n <= 8).slice(0, 5);
            if (counts.length) rows = counts;
            else problems.push(`${where}: write the rows as counts from the top, e.g. rows 1 3 5.`);
          } else if (key === 'labels') labels = quoted(part);
          else if (key === 'top') top = quoted(part)[0];
          else if (key === 'names' || key === 'name') names = part.replace(/^\S+\s*/, '').split(';').map((name) => name.trim().replace(/^["“]|["”]$/g, '').replace(/^-$/, ''));
          else if (key === 'new' || key === 'fresh') fresh = quoted(part)[0];
          else if (key === 'pictures' || key === 'picture') {
            pictureNames = part.replace(/^\S+\s*/, '').split(',').map((name) => name.trim()).map((name) => (!name || name === '-' ? null : name));
          } else if (key === 'suspect' || key === 'suspects') {
            for (const match of part.replace(/\bat\s+\d+(?:\.\d+)?\s*s?\b/i, '').matchAll(/(\d+)\.(\d+)/g)) suspects.push([Number(match[1]), Number(match[2])]);
            suspectAt = seconds(part) ?? 1.5;
          } else if (key === 'replace' || key === 'replaced') replaceAt = seconds(part) ?? (suspectAt ?? 1.5) + 2;
          else if (key === 'cells' || key === 'cell') {
            const count = /^cells?\s+(\d+)/i.exec(part);
            if (count) cells = Math.max(1, Math.min(6, Number(count[1])));
            cellsLabel = quoted(part)[0];
            cellsAt = seconds(part) ?? 2;
          } else if (part) problems.push(`${where}: "${part}" is not something a hierarchy knows (rows, labels, top, pictures, names, new, suspect, replace, cells).`);
        }
        for (const [row, card] of suspects) if (row < 1 || row > rows.length || card < 1 || card > rows[row - 1]) problems.push(`${where}: suspect ${row}.${card} is not a card in rows ${rows.join(' ')}.`);
        const pictures = pictureNames.map((name) => {
          if (!name) return null;
          const found = findAsset(assets, `portrait__${name}`) ?? findAsset(assets, name);
          if (!found) {
            missingPictures.push(name);
            problems.push(`${where}: needs a picture of ${name}. Upload one named "portrait__${name}"; a plain figure shows until then.`);
          }
          return found?.id ?? null;
        });
        const element = newMotionElement('hexagon', {
          id: id('hierarchy'),
          name: alias ?? (title || 'hierarchy'),
          text: '',
          hexItems: [],
          hexTree: { title, rows, labels, pictures, ...(top ? { top } : {}), suspects, suspectAt, replaceAt, cellsAt, cells, ...(cellsLabel ? { cellsLabel } : {}), ...(names ? { names } : {}), ...(fresh ? { fresh } : {}) },
          width: W,
          height: H,
          x: W / 2,
          y: H / 2,
          pinned: true,
          loop: 'none',
        });
        push(timing(element, 'fade'));
        element.enterDuration = enterSeconds ?? 0.6;
        element.exit = 'fade';
        element.exitDuration = 0.6;
        break;
      }
      case 'tally':
      case 'headcount': {
        // "tally "KHULD HALL" | people 300 "SEVERAL HUNDRED" | out 66 "66 ESCORTED OUT" at 0.3s | red 22 "22 SENTENCED TO DEATH" at 2.4s |
        // green 12 "THE MINISTERS" at 9s | fall at 11s": a crowd of small figures; some walk out into their own group, some of those turn red.
        const [title = ''] = quoted(rest);
        const tally: NonNullable<MotionElement['hexTally']> = { title, total: 300, out: 0, outAt: null, red: 0, redAt: null, green: 0, greenAt: null, fallAt: null };
        const secondsIn = (text: string) => {
          const match = /\bat\s+(\d+(?:\.\d+)?)\s*s?\b/i.exec(text);
          return match ? Number(match[1]) : null;
        };
        for (const raw of optionParts.map((part) => part.trim()).filter(Boolean)) {
          const key = raw.split(/\s+/)[0].toLowerCase();
          const count = Number(/^\S+\s+(\d+)/.exec(raw)?.[1] ?? NaN);
          const words = quoted(raw)[0];
          if (key === 'people' || key === 'total' || key === 'crowd') {
            if (count >= 10 && count <= 600) tally.total = count;
            else problems.push(`${where}: write the crowd as people 300 (between 10 and 600).`);
            if (words) tally.totalLabel = words;
          } else if (key === 'out') {
            tally.out = Number.isFinite(count) ? count : 0;
            if (words) tally.outLabel = words;
            tally.outAt = secondsIn(raw) ?? 0.8;
          } else if (key === 'red') {
            tally.red = Number.isFinite(count) ? count : 0;
            if (words) tally.redLabel = words;
            tally.redAt = secondsIn(raw) ?? (tally.outAt ?? 0.8) + 2.5;
          } else if (key === 'green') {
            tally.green = Number.isFinite(count) ? count : 0;
            if (words) tally.greenLabel = words;
            tally.greenAt = secondsIn(raw) ?? 6;
          } else if (key === 'fall') tally.fallAt = secondsIn(raw) ?? 8;
          else problems.push(`${where}: "${raw}" is not something a tally knows (people, out, red, green, fall).`);
        }
        if (tally.out > tally.total) problems.push(`${where}: out ${tally.out} is more than the ${tally.total} people.`);
        if (tally.red > tally.out) problems.push(`${where}: red ${tally.red} is more than the ${tally.out} who walk out.`);
        tally.out = Math.min(tally.out, tally.total);
        tally.red = Math.min(tally.red, tally.out);
        tally.green = Math.min(tally.green, tally.total - tally.out);
        const element = newMotionElement('hexagon', {
          id: id('tally'),
          name: alias ?? (title || 'tally'),
          text: '',
          hexItems: [],
          hexTally: tally,
          width: W,
          height: H,
          x: W / 2,
          y: H / 2,
          pinned: true,
          loop: 'none',
        });
        push(timing(element, 'fade'));
        element.enterDuration = enterSeconds ?? 0.6;
        element.exit = 'fade';
        element.exitDuration = 0.6;
        break;
      }
      case 'hall':
      case 'seating': {
        // "hall "KHULD HALL" "22 JULY 1979" | seats 240 | picture saddam-1979 | call 10 from 1s every 1.1s | dread at 7s | camera":
        // a hall from above, stage at the top, curved rows of seats; at each call one seat turns red and walks out.
        const [title = '', note = ''] = quoted(rest);
        let seats = 240;
        let pictureId: string | null = null;
        const calls: number[] = [];
        let dreadAt: number | null = null;
        let camera = false;
        for (const raw of optionParts.map((part) => part.trim()).filter(Boolean)) {
          const key = raw.split(/\s+/)[0].toLowerCase();
          if (key === 'seats') {
            const n = Number(/\d+/.exec(raw)?.[0] ?? NaN);
            if (n >= 20 && n <= 600) seats = Math.round(n);
            else problems.push(`${where}: write the seats as a count between 20 and 600, e.g. seats 240.`);
          } else if (key === 'picture') {
            const name = raw.replace(/^\S+\s*/, '').trim();
            const found = findAsset(assets, `portrait__${name}`) ?? findAsset(assets, name);
            if (!found) {
              missingPictures.push(name);
              problems.push(`${where}: needs a picture of ${name}. Upload one named "portrait__${name}".`);
            }
            pictureId = found?.id ?? null;
          } else if (key === 'call' || key === 'calls') {
            const every = /(\d+)\s+from\s+(\d+(?:\.\d+)?)\s*s?\s+every\s+(\d+(?:\.\d+)?)\s*s?/i.exec(raw);
            if (every) for (let k = 0; k < Math.min(60, Number(every[1])); k++) calls.push(Number(every[2]) + k * Number(every[3]));
            else for (const match of raw.replace(/^\S+\s*(at\s*)?/i, '').matchAll(/(\d+(?:\.\d+)?)\s*s?/g)) calls.push(Number(match[1]));
            if (!calls.length) problems.push(`${where}: write the calls as call 10 from 1s every 1.1s, or call at 1s, 2.2s, 3s.`);
          } else if (key === 'dread' || key === 'fear') {
            dreadAt = Number(/(\d+(?:\.\d+)?)/.exec(raw)?.[1] ?? 0);
          } else if (key === 'camera') camera = true;
          else problems.push(`${where}: "${raw}" is not something a hall knows (seats, picture, call, dread, camera).`);
        }
        const element = newMotionElement('hexagon', {
          id: id('hall'),
          name: alias ?? (title || 'hall'),
          text: '',
          hexItems: [],
          hexHall: { title, ...(note ? { note } : {}), seats, picture: pictureId, calls: calls.sort((x, y) => x - y), dreadAt, ...(camera ? { camera } : {}) },
          width: W,
          height: H,
          x: W / 2,
          y: H / 2,
          pinned: true,
          loop: 'none',
        });
        push(timing(element, 'fade'));
        element.enterDuration = enterSeconds ?? 0.6;
        element.exit = 'fade';
        element.exitDuration = 0.6;
        break;
      }
      case 'shares':
      case 'share-split': {
        // "shares "SHARE OF THE PROFITS" Libya 50% vs occidental | then 55% at 3s": the country's shape and a
        // logo side by side over the blurred shot, each filled from the bottom to its share.
        const [title = ''] = quoted(rest);
        const body = rest.replace(/["“][^"”]*["”]/g, ' ').replace(/\s+/g, ' ').trim();
        const match = /^(.+?)\s+(\d+(?:\.\d+)?)\s*%\s+(?:vs\.?|versus|against)\s+(.+)$/i.exec(body);
        const country = match ? findCountry(match[1]) : null;
        const logo = match ? findAsset(assets, `org__${match[3].trim()}`) ?? findAsset(assets, `logo__${match[3].trim()}`) ?? findAsset(assets, match[3].trim()) : null;
        if (!match || !country) {
          problems.push(`${where}: write it as shares "SHARE OF THE PROFITS" Libya 50% vs occidental.`);
          break;
        }
        if (!logo) problems.push(`${where}: no picture called "${match[3].trim()}" for the other side (put org__${match[3].trim()}.png in pictures).`);
        const thenMatch = /\|\s*then\s+(\d+(?:\.\d+)?)\s*%(?:\s+(?:at|after)\s+(\d+(?:\.\d+)?)\s*s?)?/i.exec(line);
        const element = newMotionElement('hexagon', {
          id: id('split'),
          name: alias ?? `${country.name} vs ${match[3].trim()}`,
          text: title,
          hexItems: [],
          hexSplit: {
            countryId: country.id,
            label: country.name.toUpperCase(),
            share: Number(match[2]) / 100,
            assetId: logo?.id ?? null,
            otherLabel: match[3].trim().replace(/[-_]+/g, ' ').toUpperCase(),
            ...(thenMatch ? { to: Number(thenMatch[1]) / 100, at: thenMatch[2] ? Number(thenMatch[2]) : 2.5 } : {}),
          },
          width: W,
          height: H,
          x: W / 2,
          y: H / 2,
          pinned: true,
          loop: 'none',
        });
        push(timing(element, 'fade'));
        element.enterDuration = enterSeconds ?? 0.6;
        element.exit = 'fade';
        element.exitDuration = 0.6;
        break;
      }
      case 'statement':
      case 'declare':
      case 'dim':
      case 'soften': {
        // "dim" on its own: just the blurred, darkened frame, for figures or shapes to stand on over a map.
        // "statement "DAY OF *VENGEANCE*" "OCTOBER 1970"": big spaced words alone in the middle of the frame over
        // the shot behind, which blurs and darkens so it is only faintly seen. *word* is set in green.
        const [label = '', note = ''] = quoted(rest);
        const element = newMotionElement('hexagon', {
          id: id('statement'),
          name: alias ?? (label.replace(/\*/g, '').slice(0, 40) || 'dim'),
          text: label,
          hexItems: [],
          ...(note ? { hexNote: note } : {}),
          width: W,
          height: H,
          x: W / 2,
          y: H / 2,
          pinned: true,
          loop: 'none',
        });
        push(timing(element, 'fade'));
        element.enterDuration = enterSeconds ?? 0.6;
        element.exit = 'fade';
        element.exitDuration = 0.6;
        break;
      }
      case 'hexagon':
      case 'postcard':
      case 'hex': {
        // "hexagon "THE ARMY" | picture libyan-soldiers-2011": one big hexagon photo in the middle of the frame
        // over a darkened shot (a map stays faintly seen behind it), the photo creeping in slowly, and its
        // name in large spaced capitals under it a moment later.
        // Two pictures ("picture gaddafi-1969, libyan-army-1960s") stand side by side, each with its own
        // name ("YOUNG GADDAFI" "THE ARMY"); "next after 3.5s" brings the second in later, the first
        // sliding aside to make room.
        const labels = quoted(rest);
        const [label = ''] = labels;
        const names = (pictureName ?? (label || rest.replace(/["“”]/g, '').trim())).split(/\s*(?:,|\+|&)\s*/).filter(Boolean).slice(0, 2);
        const wanted = names[0] ?? '';
        const lookUp = (name: string) => {
          // "picture -" (or blank / none): a blank postcard with a plain figure, for someone with no photo.
          if (pictureName && /^(-|blank|none)$/i.test(name.trim())) return null;
          // A badge upload named portrait__<name> is the exact picture; a looser match on the bare name could pick another person's photo.
          const found = findAsset(assets, `portrait__${name}`) ?? findAsset(assets, name);
          if (!found) {
            missingPictures.push(name);
            problems.push(`${where}: needs a picture of ${name}. Upload one named "${name}"; a grey hexagon shows until then.`);
          }
          return found;
        };
        const asset = lookUp(wanted);
        const second = nextAfter ?? 0;
        // A third and fourth quoted part are notes under each name (a title, a rank), each at its own time.
        const noteFor = (index: number, delay: number) =>
          labels[index + 2] ? { note: labels[index + 2], noteAt: notesAt[index] ?? delay + 1.2 } : {};
        const pair = names.length > 1 ? [{ assetId: asset?.id ?? null, label, delay: 0, ...noteFor(0, 0) }, { assetId: lookUp(names[1])?.id ?? null, label: labels[1] ?? '', delay: second, ...noteFor(1, second) }] : undefined;
        const element = newMotionElement('hexagon', {
          id: id('hexagon'),
          name: alias ?? (label || wanted),
          text: label,
          assetId: asset?.id ?? null,
          hexSize: sizeWidth ?? (pair ? 440 : 540),
          ...(pair ? { hexItems: pair } : {}),
          // One picture: a second quoted line goes under the name ("AGE 27"), and "rank "A" -> "B" at 3.9s"
          // strikes out the old rank and writes the new one under it.
          ...(!pair && labels[1] ? { hexNote: labels[1] } : {}),
          ...(!pair && rankChange ? { hexRank: rankChange } : {}),
          // "| red": the name under the postcard in red (a WANTED notice).
          ...(flags.has('red') || flags.has('red name') || flags.has('in red') ? { hexRed: true } : {}),
          ...(!pair && postcardTitles.length ? { hexTitles: postcardTitles } : {}),
          width: W,
          height: H,
          x: W / 2,
          y: H / 2,
          pinned: true,
          loop: 'none',
        });
        push(timing(element, 'fade'));
        element.enterDuration = enterSeconds ?? 0.6;
        element.exit = 'fade';
        element.exitDuration = 0.6;
        lastImage = element.id;
        break;
      }
      case 'compare':
      case 'versus': {
        // "compare Libya "679,362 SQ MI" vs Alaska "665,384 SQ MI"": the shapes side by side at their true
        // sizes over a darkened frame, each named under it with its size. A country comes from the map
        // data; a state or province (Alaska) from the states shapes file.
        const parts = rest.split(/\s+(?:vs\.?|versus)\s+/i).map((part) => part.trim()).filter(Boolean);
        const items: NonNullable<MotionElement['compareItems']> = [];
        for (const part of parts) {
          const [size = ''] = quoted(part);
          const name = part.replace(/"[^"]*"|“[^”]*”/g, '').trim();
          if (!name) continue;
          const country = findCountry(name);
          if (country) {
            items.push({ name: country.name, size, countryId: country.id });
            continue;
          }
          const shape = findStateShape(options.stateShapes ?? [], name);
          if (shape) {
            items.push({ name: shape.nameEn || shape.name, size, polygons: shape.polygons });
            continue;
          }
          problems.push(`${where}: no country or state called "${name}" to compare (a state needs the states shapes file in the geojson folder).`);
        }
        if (items.length < 2) {
          problems.push(`${where}: compare needs two places, as in compare Libya "679,362 SQ MI" vs Alaska "665,384 SQ MI".`);
          break;
        }
        const element = newMotionElement('compare', {
          id: id('compare'),
          name: alias ?? items.map((item) => item.name).join(' vs '),
          compareItems: items,
          width: W,
          height: H,
          x: W / 2,
          y: H / 2,
          pinned: true,
          loop: 'none',
        });
        push(timing(element, 'fade'));
        element.enterDuration = enterSeconds ?? 0.5;
        element.exit = 'fade';
        element.exitDuration = 0.6;
        lastImage = element.id;
        break;
      }
      case 'portion':
      case 'share':
      case 'level':
      case 'fillup': {
        // A real object fills from the bottom up to an amount: portion china 72% "of the world's steel".
        // If the object is already on screen it fills in place; "7 in 10 people" lights up a crowd.
        // Only words in quotes are a caption ("quoted" falls back to the whole line otherwise).
        const caption = /["“][^"”]+["”]/.test(rest) ? quoted(rest)[0] : undefined;
        const head = rest.replace(/["“][^"”]*["”]/g, ' ').replace(/\s+/g, ' ').trim();
        const amount = /^(.*?)\s*(\d+(?:\.\d+)?)\s*%\s*(.*)$/.exec(head) ?? /^(.*?)\s*(\d+)\s*(?:\/|in|of|out of)\s*(\d+)\s*(.*)$/i.exec(head);
        if (!amount) {
          problems.push(`${where}: write it as portion china 72% "of the world's steel", or portion people 7 in 10.`);
          break;
        }
        const percent = /%/.test(head);
        const share = percent ? Number(amount[2]) / 100 : Number(amount[2]) / Math.max(1, Number(amount[3]));
        const objectName = (percent ? `${amount[1]} ${amount[3]}` : `${amount[1]} ${amount[4]}`).trim();
        const label = percent ? `${amount[2]}%` : `${amount[2]} in ${amount[3]}`;
        if (!objectName || !(share >= 0 && share <= 1)) {
          problems.push(`${where}: name the object and keep the amount between 0 and 100%.`);
          break;
        }
        // "| no value" leaves the amount itself off (the caption says it in words).
        const level = { level: share, levelAt: at + 0.35, levelLabel: flags.has('no value') ? '' : label };
        // Only a drawing, picture, country or crowd already on screen can fill in place (never a line of text).
        const fillable = ['image', 'country', 'grid', 'node', 'person', 'stack'];
        const key = normalizeName(objectName);
        let target =
          [...drafts]
            .reverse()
            .find((draft) => fillable.includes(draft.element.kind) && (draft.element.exitAt === null || draft.element.exitAt > at) && (normalizeName(draft.element.name) === key || normalizeName(draft.element.name).startsWith(key))) ?? null;
        if (!target) {
          const country = findCountry(objectName);
          const asset = country ? null : findAsset(assets, objectName);
          // Counted things are drawn one at a time: "people" → a person, "ships" → a ship.
          const single = /^people$/i.test(objectName) ? 'person' : /^men$|^women$/i.test(objectName) ? 'person' : objectName.replace(/s$/i, '');
          const builtIn = country || asset ? null : findBuiltInIcon(single) ?? findBuiltInIcon(objectName);
          if (!country && !asset && !builtIn) {
            problems.push(`${where}: nothing called "${objectName}" is on screen, and no country, picture or drawing has that name.`);
            break;
          }
          if (!percent && builtIn) {
            // Counting: a crowd (or a row of ships, coins…) where the share lights up one by one.
            const count = Math.min(40, Number(amount[3]));
            const columns = count <= 10 ? count : gridColumns(count);
            // A crowd sized like a row of real figures, not a wall of them.
            const tile = sizeWidth ? sizeWidth / columns : Math.min(96, (W * 0.42) / columns);
            const element = newMotionElement('grid', {
              id: id('grid'),
              name: alias ?? objectName,
              assetId: builtIn.id,
              count,
              width: Math.round(tile * columns),
              height: Math.round(tile * 0.92 * Math.ceil(count / columns)),
            });
            Object.assign(element, level);
            push(timing(element, 'pop'));
            element.enterDuration = Math.min(1.4, count * 0.08);
            element.levelAt = at + element.enterDuration + 0.2;
            target = drafts[drafts.length - 1];
          } else if (country) {
            const width = sizeWidth ?? 520;
            const element = newMotionElement('country', { id: id('country'), name: alias ?? country.name, countryId: country.id, text: '', width, height: width, fontSize: Math.round(width * 0.1), loop: 'none' });
            Object.assign(element, level);
            push(timing(element, 'pop'));
            element.levelAt = at + 0.7;
            target = drafts[drafts.length - 1];
          } else {
            const size = sizeWidth ?? 420;
            const element = newMotionElement('image', { id: id('image'), name: alias ?? objectName, assetId: asset?.id ?? builtIn!.id, width: size, height: size, loop: 'none' });
            Object.assign(element, level);
            push(timing(element, 'pop'));
            element.levelAt = at + 0.7;
            target = drafts[drafts.length - 1];
          }
        } else {
          // Already filled: it moves on from where it stands (50% → 55%), and keeps its caption, unless a new
          // caption is given: then the old one fades as the new level comes in, and the new one takes its place.
          const before = target.element.level;
          Object.assign(target.element, level, before != null ? { levelFrom: before } : {});
          if (before != null && !caption) break;
          if (before != null && caption) {
            const old = [...drafts].reverse().find((draft) => draft.element.name === `${target!.element.name} caption` && (draft.element.exitAt === null || draft.element.exitAt > at));
            if (old) {
              old.element.exitAt = at + 0.2;
              old.element.exit = 'fade';
              old.element.exitDuration = 0.4;
            }
          }
        }
        if (caption) {
          const text = newMotionElement('text', {
            id: id('text'),
            name: `${target.element.name} caption`,
            text: caption,
            textStyle: 'caption',
            font: 'sans',
            fontSize: 34,
            fontWeight: 500,
            align: 'center',
            width: Math.max(420, target.element.width),
          });
          text.height = 60;
          drafts.push({ element: timing(text, 'fade'), placement: { kind: 'relative', to: target.element.id, side: 'below' }, scene, follows: null, sized: true });
          text.enterAt = (target.element.levelAt ?? at) + 0.4;
        }
        break;
      }
      case 'branches':
      case 'branch':
      case 'tree':
      case 'conditions':
      case 'options': {
        // One line from the side that splits into a branch per entry.
        const texts = quoted(rest);
        if (texts.length === 0) {
          problems.push(`${where}: give the branches in quotes, e.g. branches "Condition 1" "Condition 2".`);
          break;
        }
        const fontSize = Math.round(44 * (flags.has('big') ? 1.25 : flags.has('small') ? 0.8 : 1));
        const items: MotionItem[] = texts.map((text) => ({ text: wrapWords(text, 30), placeholder: '', revealAt: null, checkAt: null, strikeAt: null }));
        const size = branchSize(items, fontSize);
        const element = newMotionElement('branches', {
          id: id('branches'),
          name: alias ?? (command === 'conditions' || command === 'options' ? command : 'branches'),
          items,
          fontSize,
          width: sizeWidth ?? size.width,
          height: size.height,
          strokeColor: palette?.accent ?? null,
        });
        if (placement.kind === 'relative' && placement.side === 'right') {
          const target = byName(placement.to);
          if (target) element.from = anchorTo(target.element.id, 'right');
        }
        push(timing(element, 'draw'));
        break;
      }
      case 'fill':
      case 'reveal':
      case 'answer': {
        // Fill in one entry of a branch tree: "fill conditions 2 "Absence of severe imbalances"".
        const match = /^(.+?)\s+(\d+)\s+["“](.+?)["”]$/.exec(rest);
        if (!match) {
          problems.push(`${where}: write it as fill conditions 2 "The real words".`);
          break;
        }
        const target = byName(match[1]);
        const item = target?.element.items?.[Number(match[2]) - 1];
        if (!target || !item) {
          problems.push(`${where}: "${match[1]}" has no entry ${match[2]}.`);
          break;
        }
        item.placeholder = item.placeholder || item.text;
        item.text = wrapWords(match[3], 30);
        item.revealAt = at;
        // Entries filled later start as faded placeholders, so the tree is drawn with them all.
        const size = branchSize(target.element.items ?? [], target.element.fontSize);
        if (!target.sized) target.element.width = Math.max(target.element.width, size.width);
        target.element.height = Math.max(target.element.height, size.height);
        break;
      }
      case 'check':
      case 'tick':
      case 'strike':
      case 'strikethrough': {
        // Tick or strike entries of a branch tree: "check conditions", "strike conditions 4".
        const match = /^(.+?)(?:\s+(\d+))?$/.exec(rest.trim());
        const target = match ? byName(match[1]) : null;
        const items = target?.element.items;
        if (!target || !items?.length) {
          problems.push(`${where}: nothing with entries is called "${rest.trim()}".`);
          break;
        }
        const strike = command.startsWith('strike');
        const chosen = match?.[2] ? [Number(match[2]) - 1] : items.map((_, index) => index);
        chosen.forEach((index, order) => {
          const item = items[index];
          if (!item) {
            problems.push(`${where}: "${match?.[1]}" has no entry ${index + 1}.`);
            return;
          }
          if (strike) item.strikeAt = at + order * 0.25;
          else item.checkAt = at + order * (stagger ?? 0.3);
        });
        break;
      }
      case 'person':
      case 'portrait':
      case 'people':
      case 'subject':
      case 'snapshot': {
        // A photo card for a person or a subject (a place, an event): small and centred, the name in
        // larger italics under it and, when given, a description in smaller italics. The photo is
        // asked for by name.
        const [name = '', note = ''] = quoted(rest);
        const wanted = pictureName ?? name;
        const asset = findAsset(assets, wanted);
        if (!asset) {
          missingPictures.push(wanted);
          problems.push(`${where}: needs a picture of ${wanted}. Upload one named "${wanted}"; a grey placeholder shows until then.`);
        }
        const isSubject = command === 'subject' || command === 'snapshot';
        // The card takes the photo's own shape, kept between a tall portrait and a wide landscape.
        const aspect = asset && asset.width && asset.height ? Math.max(0.6, Math.min(1.3, asset.height / asset.width)) : isSubject ? 0.66 : 1.22;
        const width = sizeWidth ?? (aspect < 1 ? 440 : 280);
        const element = newMotionElement('person', {
          id: id('person'),
          name: alias ?? name,
          text: name,
          subtext: note,
          assetId: asset?.id ?? null,
          photoAspect: aspect,
          width,
          height: photoCardHeight(width, aspect, name, note),
        });
        push(timing(element, 'rise'));
        lastImage = element.id;
        break;
      }
      case 'balance':
      case 'scale': {
        // A two-pan balance: "balance worker bank" rests a drawing in each pan.
        const names = quoted(rest)
          .flatMap((part) => part.split(/\s+/))
          .map((part) => part.trim())
          .filter(Boolean);
        const [leftName = 'worker', rightName = 'bank'] = names;
        const lookup = (name: string) => findAsset(assets, name)?.id ?? findBuiltInIcon(name)?.id ?? null;
        const panLeft = lookup(leftName);
        const panRight = lookup(rightName);
        if (!panLeft) problems.push(`${where}: no uploaded picture or built-in icon is called "${leftName}".`);
        if (!panRight) problems.push(`${where}: no uploaded picture or built-in icon is called "${rightName}".`);
        const width = sizeWidth ?? 900;
        const element = newMotionElement('balance', {
          id: id('balance'),
          name: alias ?? 'scale',
          panLeft,
          panRight,
          width,
          height: sizeHeight ?? Math.round(width * 0.68),
          pansLoadAt: null,
        });
        push(timing(element, 'rise'));
        break;
      }
      case 'load': {
        // Fill both pans, with a pop, at this beat: "load scale".
        const target = byName(rest);
        if (!target || target.element.kind !== 'balance') {
          problems.push(`${where}: write it as load scale (after a balance).`);
          break;
        }
        target.element.pansLoadAt = at;
        break;
      }
      case 'tip':
      case 'tilt': {
        // Tip the beam: "tip scale right" drops the right pan, "tip scale left" the left,
        // or give degrees ("tip scale 12"); "| over 1.4" sets how long it takes.
        const match = /^(.+?)\s+(left|right|-?\d+(?:\.\d+)?)$/.exec(rest.trim());
        const target = match ? byName(match[1]) : null;
        if (!match || !target || target.element.kind !== 'balance') {
          problems.push(`${where}: write it as tip scale right (or tip scale 12), after a balance.`);
          break;
        }
        const side = match[2].toLowerCase();
        target.element.tip = side === 'right' ? 12 : side === 'left' ? -12 : Number(side);
        target.element.tipAt = at;
        target.element.tipSeconds = enterSeconds ?? 1.4;
        break;
      }
      case 'swap':
      case 'replace': {
        // Change the drawing in one pan, with a pop: "swap scale left money-bag".
        const match = /^(.+?)\s+(left|right)\s+(.+)$/.exec(rest.trim());
        const target = match ? byName(match[1]) : null;
        const name = match ? match[3].trim().replace(/^["'“]|["'”]$/g, '') : '';
        const replacement = match ? (findAsset(assets, name)?.id ?? findBuiltInIcon(name)?.id ?? null) : null;
        if (!match || !target || target.element.kind !== 'balance') {
          problems.push(`${where}: write it as swap scale left money-bag (or right), after a balance.`);
          break;
        }
        if (!replacement) {
          problems.push(`${where}: no uploaded picture or built-in icon is called "${name}".`);
          break;
        }
        const side = match[2].toLowerCase() as 'left' | 'right';
        const from = side === 'left' ? target.element.panLeft ?? null : target.element.panRight ?? null;
        if (!from) {
          problems.push(`${where}: the ${side} pan of "${target.element.name}" is empty.`);
          break;
        }
        target.element.panSwapSide = side;
        target.element.panSwapFrom = from;
        target.element.panSwapAt = at;
        target.element.panSwapSeconds = enterSeconds ?? 0.6;
        if (side === 'left') target.element.panLeft = replacement;
        else target.element.panRight = replacement;
        break;
      }
      case 'cross':
      case 'crossout':
      case 'x': {
        // A red pen X across something (a portrait, a building, a figure).
        const target = byName(rest);
        if (!target) {
          problems.push(`${where}: nothing called "${rest.trim()}" has been shown yet.`);
          break;
        }
        target.element.crossAt = at;
        break;
      }
      case 'dim':
      case 'grey':
      case 'gray':
      case 'fade': {
        // The story has moved on: fade it back to grey but keep it on screen.
        const names = rest.split(/\s*,\s*|\s+and\s+/).filter(Boolean);
        for (const name of names) {
          const target = byName(name);
          if (!target) problems.push(`${where}: nothing called "${name.trim()}" has been shown yet.`);
          else target.element.dimAt = at;
        }
        break;
      }
      case 'chain':
      case 'steps':
      case 'because': {
        // Statements down the middle, joined by thin red lines, each typed out in turn.
        const texts = quoted(rest);
        if (texts.length === 0) {
          problems.push(`${where}: give the statements in quotes, e.g. chain "Cannot form a majority" "Cannot pass a budget".`);
          break;
        }
        const fontSize = Math.round(TEXT_SIZES.mono * (flags.has('big') ? 1.2 : flags.has('small') ? 0.8 : 1));
        const perLine = Math.max(12, Math.floor((sizeWidth ?? 760) / (fontSize * 0.6)));
        const step = stagger ?? 1.6;
        const items: MotionItem[] = texts.map((text, index) => ({ text: wrapWords(text, perLine), placeholder: '', revealAt: at + index * step, checkAt: null, strikeAt: null }));
        const lines = items.reduce((sum, item) => sum + item.text.split('\n').length, 0);
        const element = newMotionElement('chain', {
          id: id('chain'),
          name: alias ?? 'chain',
          items,
          // Set in the clean sans; "| typewriter" brings back the typed-out machine letters.
          font: flags.has('typewriter') || !refinedLook(palette) ? 'mono' : 'sans',
          fontWeight: flags.has('typewriter') || !refinedLook(palette) ? 600 : 650,
          fontSize,
          width: sizeWidth ?? Math.round(perLine * fontSize * 0.62 + fontSize),
          height: Math.round(lines * fontSize * 1.18 + (items.length - 1) * fontSize * 1.9 + fontSize),
          strokeColor: palette?.pen ?? null,
        });
        push(timing(element, 'type'));
        break;
      }
      case 'add':
      case 'then': {
        // One more statement on a chain: "add chain "Cannot figure out its finances"".
        const coinMatch = /^(.+?)\s+(\d+)$/.exec(rest.trim());
        const tray = coinMatch ? byName(coinMatch[1]) : null;
        if (coinMatch && tray?.element.kind === 'tray') {
          addCoins(tray.element, Number(coinMatch[2]), at);
          break;
        }
        const match = /^(.+?)\s+["“](.+?)["”]$/.exec(rest);
        const target = match ? byName(match[1]) : null;
        if (!target || target.element.kind !== 'chain' || !match) {
          problems.push(`${where}: write it as add chain "The next statement".`);
          break;
        }
        const perLine = Math.max(12, Math.floor(target.element.width / (target.element.fontSize * 0.62)));
        const item: MotionItem = { text: wrapWords(match[2], perLine), placeholder: '', revealAt: at, checkAt: null, strikeAt: null };
        target.element.items = [...(target.element.items ?? []), item];
        const all = target.element.items;
        const lines = all.reduce((sum, entry) => sum + entry.text.split('\n').length, 0);
        target.element.height = Math.round(lines * target.element.fontSize * 1.18 + (all.length - 1) * target.element.fontSize * 1.9 + target.element.fontSize);
        break;
      }
      case 'link':
      case 'rail': {
        // A solid rail between two things; "carry" sends a document along it.
        const ends = rest.split(/\s*(?:->|→|=>)\s*|\s+to\s+/i);
        if (ends.length !== 2) {
          problems.push(`${where}: write it as link bank -> france | carry "Government bond".`);
          break;
        }
        const from = anchorFor(ends[0], where);
        const to = anchorFor(ends[1], where);
        if (!from || !to) break;
        const element = newMotionElement('arrow', {
          id: id('link'),
          name: alias ?? `${ends[0].trim()} to ${ends[1].trim()}`,
          from,
          to,
          arrowStyle: 'rail',
          strokeWidth: 5,
          curve: 0,
          head: false,
          carry: carried ?? undefined,
        });
        push(timing(element, 'draw'));
        if (enterSeconds === null) element.enterDuration = 0.8;
        drafts[drafts.length - 1].placement = { kind: 'at', x: 0, y: 0 };
        break;
      }
      case 'node':
      case 'badge':
      case 'seal': {
        // A round badge: a drawing or a photo in a tinted disc, with its name on a solid chip below.
        const [label = ''] = quoted(rest);
        const words = label || rest.replace(/["“”]/g, '').trim();
        let assetId: string | null = null;
        let photo = false;
        const wanted = pictureName ?? iconName;
        if (wanted) {
          const asset = findAsset(assets, wanted);
          const builtIn = asset ? null : findBuiltInIcon(wanted);
          assetId = asset?.id ?? builtIn?.id ?? null;
          photo = Boolean(asset) && !iconName;
          if (!assetId) {
            missingPictures.push(wanted);
            problems.push(`${where}: needs a picture of ${wanted}. Upload one named "${wanted}"; a grey placeholder shows until then.`);
          }
        } else {
          const asset = findAsset(assets, words);
          const builtIn = asset ? null : iconForWords(words);
          assetId = asset?.id ?? builtIn ?? null;
          photo = Boolean(asset);
          if (!assetId) {
            missingPictures.push(words);
            problems.push(`${where}: no drawing fits "${words}", so it needs a picture. Upload one named "${words}", or add | icon bank (a grey placeholder shows until then).`);
          }
        }
        const size = sizeWidth ?? (flags.has('small') ? 150 : flags.has('big') ? 280 : 220);
        const element = newMotionElement('node', {
          id: id('node'),
          name: alias ?? words,
          text: flags.has('no label') ? '' : label,
          assetId,
          grayscale: photo ? 1 : 0,
          shape: flags.has('round') ? 'disc' : 'rounded',
          width: size,
          height: size,
          fontSize: nodeFontSize(size),
        });
        push(timing(element, 'pop'));
        lastImage = element.id;
        break;
      }
      case 'spokes':
      case 'network':
      case 'hub': {
        // Smaller badges round a hub, each joined to it by a dashed line that runs out first.
        const match = /^(.+?)\s+(\d+)\s*(.*)$/.exec(rest) ?? /^(.+?)\s+(["“].*)$/.exec(rest);
        const hubName = match ? match[1].replace(/["“”]/g, '').trim() : rest.trim();
        const hub = byName(hubName);
        const labels = quoted(match ? match[match.length - 1] : '');
        const count = labels.length || (match && /^\d+$/.test(match[2]) ? Number(match[2]) : 0);
        if (!hub || count < 1) {
          problems.push(`${where}: write it as spokes pboc 6 | icon bank (or give names: spokes pboc "Bank A" "Bank B").`);
          break;
        }
        const icon = iconName ? (findAsset(assets, iconName)?.id ?? findBuiltInIcon(iconName)?.id ?? null) : hub.element.assetId;
        if (iconName && !icon) problems.push(`${where}: no uploaded picture or built-in icon is called "${iconName}".`);
        const size = sizeWidth ?? Math.round(Math.max(110, Math.min(150, hub.element.width * 0.6)));
        const step = stagger ?? Math.min(0.22, 1.4 / count);
        const ids: string[] = [];
        for (let index = 0; index < count; index += 1) {
          const start = at + index * step;
          const node = newMotionElement('node', {
            id: id('node'),
            name: labels[index] ?? `${hub.element.name} ${index + 1}`,
            text: labels[index] ?? '',
            assetId: icon,
            shape: hub.element.shape,
            width: size,
            height: size,
            fontSize: nodeFontSize(size),
            enter: 'pop',
            enterAt: start + 0.5,
            enterDuration: 0.45,
            exitAt: until,
          });
          const wire = newMotionElement('wire', {
            id: id('wire'),
            name: `${hub.element.name} to ${node.name}`,
            from: anchorTo(hub.element.id),
            to: anchorTo(node.id),
            curve: index % 2 ? 0.16 : -0.16,
            strokeColor: palette?.ink ?? null,
            enter: 'draw',
            enterAt: start,
            enterDuration: 0.6,
            exitAt: until,
          });
          // Placed round the hub once the hub has its spot.
          drafts.push({ element: wire, placement: { kind: 'at', x: 0, y: 0 }, scene, follows: null, sized: true });
          drafts.push({ element: node, placement: { kind: 'at', x: 0, y: 0 }, scene, follows: null, sized: true });
          ids.push(node.id);
        }
        spokesOf.set(hub.element.id, ids);
        fixups.unshift(() => {
          const box = elementBox(hub.element);
          const cx = (box.x0 + box.x1) / 2;
          const cy = (box.y0 + box.y1) / 2;
          const r = hub.element.width / 2;
          const rx = r + size * 0.55 + 230;
          const ry = r + size * 0.55 + 110;
          ids.forEach((nodeId, index) => {
            const node = drafts.find((draft) => draft.element.id === nodeId)!.element;
            // Round the hub, leaving the space straight below it clear for its name and whatever hangs under it.
            const degrees = count <= 2 ? (index === 0 ? 180 : 0) : 135 + (270 / count) * (index + 0.5);
            const angle = degrees * (Math.PI / 180);
            node.x = Math.round(Math.max(size, Math.min(W - size, cx + Math.cos(angle) * rx)));
            node.y = Math.round(Math.max(size * 0.7, Math.min(H - size, cy + Math.sin(angle) * ry)));
          });
        });
        break;
      }
      case 'send':
      case 'pay':
      case 'transfer':
      case 'exchange':
      case 'swap': {
        // Coins along a dashed line: send bank -> pboc "¥25 billion", or both ways with <->.
        const both = /<->|↔/.test(rest) || command === 'exchange' || command === 'swap';
        const labelStart = rest.search(/["“]/);
        const ends = (labelStart >= 0 ? rest.slice(0, labelStart) : rest).split(/\s*(?:<->|↔|->|→|=>)\s*|\s+(?:to|and|with)\s+/i).map((part) => part.trim()).filter(Boolean);
        const labels = quoted(labelStart >= 0 ? rest.slice(labelStart) : '');
        const isAll = (word: string) => /^(all|spokes|every\w*|each)$/i.test(word.trim());
        const spokeNames = (hubName: string) => {
          const hub = byName(hubName);
          return hub ? (spokesOf.get(hub.element.id) ?? []).map((nodeId) => drafts.find((draft) => draft.element.id === nodeId)!.element.name) : [];
        };
        // "send all -> pboc": every badge round the hub sends to it.
        const pairs: [string, string][] =
          ends.length !== 2
            ? []
            : isAll(ends[0])
              ? spokeNames(ends[1]).map((name) => [name, ends[1]])
              : (isAll(ends[1]) ? spokeNames(ends[0]) : ends[1].split(/\s*,\s*/)).map((name) => [ends[0], name]);
        const from = pairs.length ? byName(pairs[0][0]) : null;
        if (!from || ends.length !== 2) {
          problems.push(`${where}: write it as send bank -> pboc "¥25 billion", or exchange bank <-> pboc "¥25 billion" "$1 billion".`);
          break;
        }
        const count = coins ?? (pairs.length > 1 ? 1 : 3);
        pairs.forEach(([fromName, toName], index) => {
          const from = byName(fromName);
          const to = byName(toName);
          if (!from || !to) {
            problems.push(`${where}: nothing called "${!from ? fromName : toName}" has been shown yet.`);
            return;
          }
          const sendAt = at + index * 0.25;
          const lanes: [Draft, Draft, string | undefined][] = both
            ? [
                [from, to, labels[0]],
                [to, from, labels[1]],
              ]
            : [[from, to, labels[0]]];
          for (const [a, b, label] of lanes) {
            // Reuse a line already drawn between the two (either way round) in this scene.
            const existing = drafts.find(
              (draft) =>
                draft.scene === scene &&
                draft.element.kind === 'wire' &&
                (draft.element.exitAt === null || draft.element.exitAt > at) &&
                ((draft.element.from.elementId === a.element.id && draft.element.to.elementId === b.element.id) || (draft.element.from.elementId === b.element.id && draft.element.to.elementId === a.element.id)) &&
                (!both || (draft.element.from.elementId === a.element.id && (draft.element.lane ?? 0) !== 0)),
            );
            const wire =
              existing?.element ??
              newMotionElement('wire', {
                id: id('wire'),
                name: alias ?? `${a.element.name} to ${b.element.name}`,
                from: anchorTo(a.element.id),
                to: anchorTo(b.element.id),
                lane: both ? 26 : 0,
                curve: 0,
                strokeColor: palette?.tone ?? null,
                items: [],
                sends: [],
              });
            const back = wire.from.elementId !== a.element.id;
            const sign = token ?? currencySign(label ?? '') ?? '';
            if (!existing) {
              wire.token = sign;
              timing(wire, 'draw');
              wire.enterDuration = enterSeconds ?? 0.7;
              drafts.push({ element: wire, placement: { kind: 'at', x: 0, y: 0 }, scene, follows: null, sized: true });
            } else if (!wire.token && sign) wire.token = sign;
            if (label) wire.items = [...(wire.items ?? []), { text: label, placeholder: '', revealAt: sendAt + (existing ? 0 : 0.5), checkAt: null, strikeAt: null }];
            wire.sends = [...(wire.sends ?? []), { at: sendAt + (existing ? 0 : 0.6), count, back, steady: flags.has('steady') }];
          }
        });
        break;
      }
      case 'tray':
      case 'reserves':
      case 'pot': {
        // A solid tray that coins drop into; add more later with "deposit reserves 5".
        const [label = ''] = quoted(rest);
        const count = coins ?? (/\b(\d+)\b/.exec(rest.replace(/["“][^"”]*["”]/g, ''))?.[1] ? Number(/\b(\d+)\b/.exec(rest.replace(/["“][^"”]*["”]/g, ''))![1]) : 0);
        const coin = Math.round((sizeWidth ?? 46) as number);
        const element = newMotionElement('tray', {
          id: id('tray'),
          name: alias ?? (label || 'tray'),
          text: label,
          token: token ?? currencySign(label),
          items: Array.from({ length: count }, (_, index) => ({ text: '', placeholder: '', revealAt: at + 0.35 + index * 0.12, checkAt: null, strikeAt: null })),
          fontSize: coin,
        });
        sizeTray(element);
        push(timing(element, 'pop'));
        addStem(element, placement, at, until);
        break;
      }
      case 'deposit':
      case 'drop': {
        const match = /^(.+?)\s+(\d+)$/.exec(rest.trim());
        const target = match ? byName(match[1]) : null;
        if (!match || !target || target.element.kind !== 'tray') {
          problems.push(`${where}: write it as deposit reserves 5 (after a tray called reserves).`);
          break;
        }
        addCoins(target.element, Number(match[2]), at);
        break;
      }
      case 'grid':
      case 'many':
      case 'rows': {
        // The same drawing many times over, popping in row by row: grid 19 bank.
        const match = /^(\d+)\s+(.+)$/.exec(rest.trim());
        if (!match) {
          problems.push(`${where}: write it as grid 19 bank | as banks.`);
          break;
        }
        const count = Math.min(200, Number(match[1]));
        const name = match[2].replace(/["“”]/g, '').trim();
        const asset = findAsset(assets, name);
        const builtIn = asset ? null : findBuiltInIcon(name);
        if (!asset && !builtIn) problems.push(`${where}: no uploaded picture or built-in icon is called "${name}".`);
        const columns = gridColumns(count);
        const rows = Math.ceil(count / columns);
        const tile = sizeWidth ? sizeWidth / columns : Math.max(70, Math.min(140, (H * 0.68) / rows / 0.92, (W * 0.42) / columns));
        const element = newMotionElement('grid', {
          id: id('grid'),
          name: alias ?? name,
          assetId: asset?.id ?? builtIn?.id ?? null,
          count,
          width: Math.round(tile * columns),
          height: Math.round(tile * 0.92 * rows),
        });
        push(timing(element, 'pop'));
        if (enterSeconds === null) element.enterDuration = Math.min(2.4, Math.max(0.8, count * 0.07));
        break;
      }
      case 'stamp':
      case 'attach':
      case 'tagged': {
        // A small badge (a document unless another is named) on the corner of each tile, or of one thing.
        const target = byName(rest.replace(/["“”]/g, '').trim());
        if (!target) {
          problems.push(`${where}: nothing called "${rest.trim()}" has been shown yet.`);
          break;
        }
        target.element.stampAt = at;
        target.element.stampUntil = until;
        target.element.stampIcon = stampIcon ?? iconName ?? 'document';
        break;
      }
      case 'stack':
      case 'pile':
      case 'cash': {
        // Bundles of notes stacked layer by layer; "| behind eu" builds it up behind a building.
        const count = Math.max(1, Math.min(40, Number(/\d+/.exec(rest)?.[0] ?? 6)));
        const target = behind ? byName(behind) : null;
        if (behind && !target) problems.push(`${where}: nothing called "${behind}" to stand behind.`);
        let width = sizeWidth ?? 360;
        let height = stackLayer(width) * (count + 0.4);
        if (target) {
          // Behind a building the pile is a little wider than it and rises well above its roof.
          const box = elementBox(target.element);
          const icon = isBuiltInIcon(target.element.assetId ?? '') && target.element.kind === 'image';
          if (!sizeWidth) width = Math.round((box.x1 - box.x0) * (icon ? 0.98 : 1.06));
          height = (box.y1 - box.y0) * (icon ? 0.82 : 1) * 1.3;
        }
        const element = newMotionElement('stack', {
          id: id('stack'),
          name: alias ?? 'stack',
          count,
          width,
          height: Math.round(height),
        });
        push(timing(element, 'rise'));
        if (target) {
          drafts[drafts.length - 1].placement = { kind: 'behind', to: target.element.id };
          behindOf.push([element.id, target.element.id]);
        }
        break;
      }
      case 'take':
      case 'split':
      case 'lift': {
        // Lifts the top layers off a stack and slides them to their own spot: take fund 3 | right of fund.
        const match = /^(.+?)\s+(\d+)$/.exec(rest.trim());
        const source = match ? byName(match[1]) : null;
        if (!match || !source || source.element.kind !== 'stack') {
          problems.push(`${where}: write it as take fund 3 | right of fund (after a stack called fund).`);
          break;
        }
        const taken = Math.min(Number(match[2]), source.element.count ?? 1);
        source.element.taken = taken;
        source.element.takenAt = at;
        const width = sizeWidth ?? Math.round(source.element.width * 0.55);
        // Layers keep the thickness they had in the stack they came from.
        const layer = source.element.height / ((source.element.count ?? 1) + 0.4);
        const element = newMotionElement('stack', {
          id: id('stack'),
          name: alias ?? `${source.element.name} part`,
          count: taken,
          width,
          height: Math.round(layer * (taken + 0.4)),
          fromId: source.element.id,
        });
        if (placement.kind === 'auto') placement = { kind: 'relative', to: source.element.id, side: 'right' };
        push(timing(element, 'none'));
        if (enterSeconds === null) element.enterDuration = 1.1;
        break;
      }
      case 'spotlight':
      case 'sweep':
      case 'single': {
        // A ring that sweeps round a badge to single it out.
        const target = byName(rest);
        if (!target || target.element.kind !== 'node') {
          problems.push(`${where}: spotlight works on a round badge (node); nothing like that is called "${rest.trim()}".`);
          break;
        }
        target.element.spotAt = at;
        break;
      }
      case 'map':
      case 'globe':
      case 'chart':
      case 'graph':
      case 'timeline':
      case 'years': {
        // A map, chart or timeline as a shot in the edit look; it cuts in and out like any other shot.
        const element = newMotionElement('parallax', {
          id: id(layout!),
          name: alias ?? layout!,
          width: W,
          height: H,
          parallax: { layers: [], move: 'hold', strength: 0, grade: 'none', title: '', caption: parallaxCaption ?? '', grain: false, dust: false, shake: false, leak: false, fog: false, layout },
        });
        element.x = W / 2;
        element.y = H / 2;
        element.enterAt = at;
        element.exitAt = until;
        cutIn(element, transition, at);
        const title = parallaxTitle ?? '';
        const entry: (typeof scenes)[number] = { element, where, map: [], build: () => undefined };
        if (layout === 'map') {
          // Anything after the word is the first map beat: map China | names.
          if (rest) entry.map.push(`0s ${rest}`);
          const globe = command === 'globe';
          // "map | start close" opens already framed on the first place instead of flying in from the whole
          // world: for a sequence that picks up a map the one before it left off on.
          const startClose = flags.has('start close');
          entry.build = (seconds) => {
            const project = editMapProject(entry.map.join('\n'), seconds, { width: W, height: H, fps: 30, durationInFrames: Math.round(seconds * 30) }, title, problems, where, options.eras ?? [], options.states ?? [], startClose, options.stateLines ?? [], options.stateShapes ?? []);
            if (globe) project.content.style = { ...project.content.style, shape: 'globe' };
            element.parallax!.scene = project;
          };
          currentScene = entry;
        } else if (layout === 'chart') {
          const typeMatch = /^(line|bar|bars|pie|column|columns)\b\s*/i.exec(rest);
          const type = !typeMatch ? 'line' : /^pie/i.test(typeMatch[1]) ? 'pie' : /^line/i.test(typeMatch[1]) ? 'line' : 'bar';
          const afterType = typeMatch ? rest.slice(typeMatch[0].length) : rest;
          // Quoted words before the first value are the title and the unit.
          const firstValue = afterType.search(/(?:["“][^"”]*["”]|\S+)=/);
          const lead = firstValue >= 0 ? afterType.slice(0, firstValue) : afterType;
          const [chartTitle = '', unit = ''] = quoted(lead);
          const rows: { label: string; values: (number | null)[] }[] = [];
          for (const match of afterType.matchAll(/(?:["“]([^"”]+)["”]|([^\s=]+))=([-\d.,/]+%?)/g)) {
            const values = match[3].replace(/%$/, '').split('/').map((cell) => {
              const value = Number(cell.replace(/,/g, ''));
              return Number.isFinite(value) ? value : null;
            });
            rows.push({ label: match[1] ?? match[2], values });
          }
          if (rows.length < 2) problems.push(`${where}: a chart needs at least two values, e.g. chart line "GDP" "trillion $" 1980=0.19 1990=0.36 2000=1.2.`);
          entry.build = (seconds) => {
            element.parallax!.scene = editChartProject(type, title || chartTitle, unit, rows, seriesNames, seconds, { width: W, height: H, fps: 30, durationInFrames: Math.round(seconds * 30) }, sourceText, flags.has('classic') ? 'classic' : 'labelled');
          };
        } else {
          const entries: { year: string; caption: string | null }[] = [];
          for (const match of rest.matchAll(/(\d{1,4})(?:\s+["“]([^"”]+)["”])?/g)) entries.push({ year: match[1], caption: match[2] ?? null });
          if (entries.length < 2) problems.push(`${where}: a timeline needs at least two years, e.g. timeline 1978 "Reform" 1980 "Shenzhen" 1992.`);
          const style = flags.has('counter') ? 'counter' : flags.has('strip') ? 'strip' : 'stack';
          entry.build = (seconds) => {
            element.parallax!.scene = editTimelineProject(entries, seconds, { width: W, height: H, fps: 30, durationInFrames: Math.round(seconds * 30) }, title, style, stopYear);
          };
        }
        scenes.push(entry);
        drafts.push({ element, placement: { kind: 'at', x: W / 2, y: H / 2 }, scene, follows: null, sized: true });
        break;
      }
      case 'vintage':
      case 'old-film':
      case 'archive-film': {
        // A still or a clip in an old-film finish: vintage "Tripoli 1969" | newsreel | tv | title "LIBYA" "1969".
        const [name = ''] = quoted(rest);
        const asset = name ? findAsset(assets, name, ['image', 'video']) : null;
        if (!name) problems.push(`${where}: name the picture or clip, e.g. vintage "Tripoli 1969" | newsreel.`);
        else if (!asset) {
          missingPictures.push(name);
          problems.push(`${where}: needs a picture or clip called "${name}"; the old-film frame shows empty until then.`);
        }
        const look: EditVintageOptions = { asset, preset: 'newsreel-1940s', aspect: 'full', from: 0, speed: 1, zoomStart: 1, zoomEnd: 1.06, focusX: 0.5, focusY: 0.5, title: '', subtitle: '', source: '', box: null };
        let presetNamed = false;
        let cut: MotionTransition | null = null;
        for (const option of optionParts) {
          const raw = option.trim();
          const key = raw.toLowerCase().replace(/\s+/g, ' ');
          if (!key) continue;
          const transitionWord = readTransition(key);
          if (transitionWord) {
            cut = transitionWord;
            continue;
          }
          const presetId = VINTAGE_PRESET_WORDS[key];
          if (presetId) {
            look.preset = presetId;
            presetNamed = true;
            if (presetId === 'archival-television' && look.aspect === 'full') look.aspect = 'tv';
            continue;
          }
          if (['tv', 'television', 'old tv', 'tv frame'].includes(key)) {
            look.aspect = 'tv';
            continue;
          }
          const aspects: Record<string, VintageAspect> = { '4:3': '4:3', academy: '1.37:1', '1.37': '1.37:1', '1.37:1': '1.37:1', full: 'full', 'full frame': 'full' };
          if (aspects[key]) {
            look.aspect = aspects[key];
            continue;
          }
          const fromMatch = FROM_PATTERN.exec(key);
          if (fromMatch) {
            look.from = parseTime(fromMatch[1]) ?? 0;
            continue;
          }
          const speed = readClipSpeed(key);
          if (speed !== null) {
            look.speed = speed;
            continue;
          }
          const moveWord = PARALLAX_MOVES[key];
          if (moveWord) {
            [look.zoomStart, look.zoomEnd] = moveWord === 'hold' ? [1, 1] : moveWord === 'pull-out' ? [1.1, 1] : moveWord === 'punch-in' ? [1, 1.16] : [1, 1.1];
            continue;
          }
          const focusMatch = /^focus\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%$/.exec(key);
          if (focusMatch) {
            look.focusX = Math.min(1, Number(focusMatch[1]) / 100);
            look.focusY = Math.min(1, Number(focusMatch[2]) / 100);
            continue;
          }
          const titleMatch = /^title\s+(.+)$/i.exec(raw);
          if (titleMatch) {
            const [first = '', second = ''] = quoted(titleMatch[1]);
            look.title = first;
            look.subtitle = second;
            continue;
          }
          const sourceMatch = /^source\s+["“]?(.+?)["”]?$/i.exec(raw);
          if (sourceMatch) {
            look.source = sourceMatch[1];
            continue;
          }
          // "box 10% 30% 20% 35% at 2s": a thin box drawn on round a person or detail the narration names.
          const boxMatch = /^box\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%(?:\s+at\s+(\d+(?:\.\d+)?)\s*s?)?$/.exec(key);
          if (boxMatch) {
            look.box = { x: Number(boxMatch[1]) / 100, y: Number(boxMatch[2]) / 100, width: Number(boxMatch[3]) / 100, height: Number(boxMatch[4]) / 100, at: Number(boxMatch[5] ?? 1) };
            continue;
          }
          problems.push(`${where}: a vintage shot does not know "${raw}". It takes a look (silent, newsreel, archival tv, faded, sepia, bw, worn), a frame (tv, 4:3, academy, full), from, speed, push in / pull out / hold, focus, title, source, box and a cut.`);
        }
        if (look.aspect === 'tv' && !presetNamed) look.preset = 'archival-television';
        const element = newMotionElement('parallax', {
          id: id('vintage'),
          name: alias ?? (name || 'vintage'),
          width: W,
          height: H,
          parallax: { layers: [], move: 'hold', strength: 0, grade: 'none', title: '', caption: '', grain: false, dust: false, shake: false, leak: false, fog: false, layout: 'vintage' },
        });
        element.x = W / 2;
        element.y = H / 2;
        element.enterAt = at;
        element.exitAt = until;
        cutIn(element, cut, at);
        scenes.push({
          element,
          where,
          map: [],
          build: (seconds) => {
            element.parallax!.scene = editVintageProject(look, seconds, { width: W, height: H, fps: 30, durationInFrames: Math.round(seconds * 30) });
          },
        });
        drafts.push({ element, placement: { kind: 'at', x: W / 2, y: H / 2 }, scene, follows: null, sized: true });
        break;
      }
      case 'matchcut':
      case 'match-cut': {
        // Two shots joined on a shape they share: matchcut "Coin" "Planet" | style zoom | match 50% 45% -> 52% 50% | cut at 2.5s.
        // Or one word held still while the page around it changes: matchcut word "OIL" | cards 10 | over 3s.
        const words = /^word\b/i.test(rest);
        const names = quoted(words ? rest.replace(/^word\s*/i, '') : rest);
        const plan: EditMatchCutOptions = {
          mode: words ? 'words' : 'shots',
          a: null,
          b: null,
          fromA: 0,
          fromB: 0,
          anchorA: { x: 0.5, y: 0.5 },
          anchorB: { x: 0.5, y: 0.5 },
          anchorSize: 0.25,
          turn: 0,
          style: 'zoom',
          direction: 'left',
          cutAt: null,
          over: null,
          word: words ? (names[0] ?? '') : '',
          cards: 10,
          lines: '',
          related: '',
        };
        if (words && !plan.word) problems.push(`${where}: name the word to hold, e.g. matchcut word "OIL".`);
        if (!words) {
          if (names.length < 2) problems.push(`${where}: a match cut needs two pictures or clips, e.g. matchcut "Coin" "Planet".`);
          [plan.a, plan.b] = names.slice(0, 2).map((name) => {
            const found = findAsset(assets, name, ['image', 'video']);
            if (!found) {
              missingPictures.push(name);
              problems.push(`${where}: needs a picture or clip called "${name}"; a marked placeholder shows until then.`);
            }
            return found;
          });
          plan.a = plan.a ?? null;
          plan.b = plan.b ?? null;
        }
        let cut: MotionTransition | null = null;
        for (const option of optionParts) {
          const raw = option.trim();
          const key = raw.toLowerCase().replace(/\s+/g, ' ');
          if (!key) continue;
          const transitionWord = readTransition(key);
          if (transitionWord) {
            cut = transitionWord;
            continue;
          }
          const styleMatch = /^style\s+(.+?)(?:\s+(left|right|up|down))?$/.exec(key);
          if (styleMatch && MATCH_CUT_STYLE_WORDS[styleMatch[1]]) {
            plan.style = styleMatch[1];
            if (styleMatch[2]) plan.direction = styleMatch[2] as MatchCutDirection;
            continue;
          }
          const cutMatch = /^cut(?:\s+at)?\s+(\d+(?:\.\d+)?)\s*s?$/.exec(key);
          if (cutMatch) {
            plan.cutAt = Number(cutMatch[1]);
            continue;
          }
          const overMatch = /^(?:over|for)\s+(\d+(?:\.\d+)?)\s*s?$/.exec(key);
          if (overMatch) {
            plan.over = Number(overMatch[1]);
            continue;
          }
          const matchMatch = /^match\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%(?:\s*->\s*(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%)?$/.exec(key);
          if (matchMatch) {
            plan.anchorA = { x: Math.min(1, Number(matchMatch[1]) / 100), y: Math.min(1, Number(matchMatch[2]) / 100) };
            plan.anchorB = matchMatch[3] ? { x: Math.min(1, Number(matchMatch[3]) / 100), y: Math.min(1, Number(matchMatch[4]) / 100) } : { ...plan.anchorA };
            continue;
          }
          const sizeMatch = /^size\s+(\d+(?:\.\d+)?)%$/.exec(key);
          if (sizeMatch) {
            plan.anchorSize = Math.max(0.02, Math.min(1, Number(sizeMatch[1]) / 100));
            continue;
          }
          const turnMatch = /^turn\s+(-?\d+(?:\.\d+)?)$/.exec(key);
          if (turnMatch) {
            plan.turn = Math.max(-180, Math.min(180, Number(turnMatch[1])));
            continue;
          }
          const fromMatch = FROM_PATTERN.exec(key);
          if (fromMatch) {
            plan.fromA = parseTime(fromMatch[1]) ?? 0;
            plan.fromB = fromMatch[2] ? (parseTime(fromMatch[2]) ?? 0) : plan.fromB;
            continue;
          }
          const cardsMatch = /^cards\s+(\d+)$/.exec(key);
          if (cardsMatch) {
            plan.cards = Number(cardsMatch[1]);
            continue;
          }
          const linesMatch = /^(?:lines|text)\s+(.+)$/i.exec(raw);
          if (linesMatch) {
            plan.lines = quoted(linesMatch[1]).join('\n');
            continue;
          }
          const relatedMatch = /^(?:related|about)\s+["“]?(.+?)["”]?$/i.exec(raw);
          if (relatedMatch) {
            plan.related = relatedMatch[1];
            continue;
          }
          problems.push(`${where}: a match cut does not know "${raw}". It takes style (zoom, punch, whip left, spin, iris, dissolve, archive, dreamy), match, size, turn, cut at, over, from, and for words cards, lines and related.`);
        }
        const element = newMotionElement('parallax', {
          id: id('matchcut'),
          name: alias ?? (words ? plan.word : names.join(' to ')) ?? 'match cut',
          width: W,
          height: H,
          parallax: { layers: [], move: 'hold', strength: 0, grade: 'none', title: '', caption: '', grain: false, dust: false, shake: false, leak: false, fog: false, layout: 'matchcut' },
        });
        element.x = W / 2;
        element.y = H / 2;
        element.enterAt = at;
        element.exitAt = until;
        cutIn(element, cut, at);
        scenes.push({
          element,
          where,
          map: [],
          build: (seconds) => {
            element.parallax!.scene = editMatchCutProject(plan, seconds, { width: W, height: H, fps: 30, durationInFrames: Math.round(seconds * 30) });
          },
        });
        drafts.push({ element, placement: { kind: 'at', x: W / 2, y: H / 2 }, scene, follows: null, sized: true });
        break;
      }
      case 'end':
      case 'out': {
        // The edit stops here: "end", or "end | dip" / "end | fade" to go to black over the last second.
        endSecond = at;
        const fade = optionParts.map((part) => part.toLowerCase().trim()).find((part) => /^(dip|fade|fade out|black)(\s+\d+(\.\d+)?s)?$/.test(part));
        const seconds = Number(/(\d+(?:\.\d+)?)s/.exec(fade ?? '')?.[1] ?? 1.2);
        for (const draft of drafts) {
          const element = draft.element;
          if (element.enterAt >= at) continue;
          if (element.exitAt === null || element.exitAt > at) {
            element.exitAt = at;
            // The dip reaches black at the end beat, and never starts before the shot does.
            if (fade && isFullShot(element)) {
              // A dip is black halfway through, so it runs past the end by half its length.
              const half = Math.min(seconds, Math.max(0.1, at - element.enterAt));
              element.exitAt = at + half;
              element.parallax!.outro = { kind: 'dip', seconds: half * 2, direction: 'left' };
            }
            else if (fade) {
              element.exitAt = at - seconds * 0.8;
              element.exit = 'fade';
              element.exitDuration = seconds * 0.6;
            }
          }
        }
        break;
      }
      case 'article':
      case 'newspaper':
      case 'clipping':
      case 'journal':
      case 'document':
      case 'excerpt': {
        // An article from a known source, set on the frame: article "Source" "Headline" "First paragraph".
        const [source = '', headline = '', first = ''] = quoted(rest);
        const tilt = articleBits.tilt ?? ARTICLE_TILTS[articleTurn++ % ARTICLE_TILTS.length];
        const page: MotionArticle = {
          source,
          headline,
          byline: articleBits.by ?? '',
          date: articleBits.date ?? '',
          section: articleBits.section ?? '',
          tilt,
          paper: !!articleBits.paper,
          paragraphs: [],
          highlights: [],
        };
        if (first) addParagraph(page, first, 0);
        const element = newMotionElement('parallax', {
          id: id('article'),
          name: alias ?? (headline.slice(0, 40) || 'article'),
          width: W,
          height: H,
          parallax: { layers: [], move: 'hold', strength: 0, grade: 'none', title: '', caption: '', grain: false, dust: false, shake: false, leak: false, fog: false, layout: 'article', article: page, ...(flags.has('focus pull') || flags.has('pull focus') ? { pull: true } : {}), ...(flags.has('defocus') ? { defocus: true } : {}) },
        });
        element.x = W / 2;
        element.y = H / 2;
        element.enterAt = at;
        element.exitAt = until;
        cutIn(element, transition, at);
        if (!source && !headline) problems.push(`${where}: an article needs at least its source, e.g. article "The New York Times" "Headline".`);
        const entry: (typeof scenes)[number] = { element, where, map: [], build: () => undefined };
        scenes.push(entry);
        currentScene = entry;
        drafts.push({ element, placement: { kind: 'at', x: W / 2, y: H / 2 }, scene, follows: null, sized: true });
        break;
      }
      case 'grade':
      case 'look': {
        // Sets the grade for every shot after it: grade archival.
        const word = rest.toLowerCase().replace(/["“”]/g, '').trim();
        const named = GRADE_ALIASES[word] ?? word;
        if (new RegExp(`^(${GRADE_WORDS}|none)$`).test(word)) shotGrade = named;
        else problems.push(`${where}: unknown grade "${rest}". Try ${GRADE_WORDS.split('|').filter((g) => !g.includes(' ')).join(', ')}.`);
        break;
      }
      case 'letterbox':
      case 'cinema':
      case 'widescreen': {
        // Black bars that close in to a wide frame and open again: letterbox, letterbox 2.39, letterbox off.
        const open = activeLetterbox(at);
        if (/^off|^out|^open|^end/.test(rest.toLowerCase())) {
          if (open) open.exitAt = at;
          else problems.push(`${where}: there is no letterbox to take off.`);
          break;
        }
        if (open) open.exitAt = at;
        const ratio = Math.min(3, Math.max(1.85, Number(/(\d+(?:\.\d+)?)/.exec(rest)?.[1] ?? 2.39)));
        const element = newMotionElement('parallax', {
          id: id('letterbox'),
          name: alias ?? 'letterbox',
          width: W,
          height: H,
          parallax: { layers: [], move: 'hold', strength: 0, grade: 'none', title: '', caption: '', grain: false, dust: false, shake: false, leak: false, fog: false, layout: 'letterbox', bars: ratio },
        });
        element.x = W / 2;
        element.y = H / 2;
        element.enter = 'none';
        element.enterDuration = enterSeconds ?? 0.9;
        element.exit = 'none';
        element.exitDuration = 0.9;
        element.enterAt = at;
        element.exitAt = until;
        element.pinned = true;
        persistent.add(element.id);
        drafts.push({ element, placement: { kind: 'at', x: W / 2, y: H / 2 }, scene: -1, follows: null, sized: true });
        break;
      }
      case 'lower':
      case 'lowerthird':
      case 'name':
      case 'dateline':
      case 'place':
      case 'stamp': {
        // A lower third (name over a short description) or a dateline (place and year), fixed to the
        // frame so the camera moves under them; they leave after a few seconds, or with the shot.
        const dateline = command === 'dateline' || command === 'place' || command === 'stamp';
        const [first = '', second = ''] = quoted(rest);
        const element = newMotionElement('text', {
          id: id(dateline ? 'dateline' : 'lower'),
          name: alias ?? first.slice(0, 40),
          text: first || rest,
          subtext: second,
          textStyle: dateline ? 'dateline' : 'lower',
          font: dateline ? 'sans' : 'condensed',
          fontSize: dateline ? 28 : 58,
          fontWeight: dateline ? 600 : 700,
          color: palette?.ink ?? null,
          align: 'left',
          width: dateline ? 900 : 1100,
        });
        timing(element, dateline ? 'fade' : 'from-left');
        element.enterDuration = enterSeconds ?? (dateline ? 0.6 : 0.7);
        if (until === null && !flags.has('keep')) element.exitAt = at + (dateline ? 4 : 5);
        element.exit = 'fade';
        element.exitDuration = 0.5;
        const margin = Math.round(96 * (W / 1920));
        element.x = margin + element.width / 2;
        // Inside the bars when a letterbox is on.
        const box = activeLetterbox(at);
        const bar = box ? Math.max(0, (H - W / (box.parallax?.bars ?? 2.39)) / 2) : 0;
        element.y = Math.round(dateline ? 92 * (H / 1080) + bar : H - 170 * (H / 1080) - bar);
        element.pinned = true;
        drafts.push({ element, placement: { kind: 'at', x: element.x, y: element.y }, scene: -1, follows: null, sized: true });
        break;
      }
      case 'card': {
        // A short statement on the same dark plate as the year, at the same size, high in the middle of the
        // frame over whatever is on screen (the map keeps playing under it). It fades after 3 s unless the
        // beat gives its own end ("0:55-0:58 card …"). "| danger" edges it in a soft blood red.
        const [cardText = ''] = quoted(rest);
        const element = newMotionElement('text', {
          id: id('card'),
          name: alias ?? (cardText || rest).slice(0, 40),
          text: cardText || rest,
          textStyle: 'card',
          font: 'sans',
          fontSize: 34,
          fontWeight: 700,
          color: null,
          align: 'center',
          width: 1100,
          subtext: flags.has('danger') ? 'danger' : '',
        });
        timing(element, 'fade');
        element.enterDuration = enterSeconds ?? 0.5;
        element.exitAt = until ?? at + 3;
        element.exit = 'fade';
        element.exitDuration = 0.5;
        element.x = Math.round(W / 2);
        element.y = Math.round(H * 0.2);
        element.pinned = true;
        persistent.add(element.id);
        drafts.push({ element, placement: { kind: 'at', x: element.x, y: element.y }, scene: -1, follows: null, sized: true });
        break;
      }
      case 'year':
      case 'yr': {
        // The year being talked about, alone, on a dark plate in the top right corner. It shows for a few
        // seconds and fades (sooner if the next year is said); "| keep" holds it until the next year or
        // "year off", and a second time ("0:03-0:09 year 2011") sets its own end.
        const [quotedYear = ''] = quoted(rest);
        const value = (quotedYear || rest).trim();
        if (yearPlate && (yearPlate.exitAt === null || yearPlate.exitAt > at)) {
          yearPlate.exitAt = at;
          yearPlate.exit = 'fade';
          yearPlate.exitDuration = 0.35;
        }
        yearPlate = null;
        if (!value || /^(off|none|clear|hide)$/i.test(value)) break;
        const element = newMotionElement('text', {
          id: id('year'),
          name: alias ?? `year ${value}`,
          text: value,
          textStyle: 'year',
          font: 'sans',
          fontSize: 34,
          fontWeight: 700,
          color: null,
          align: 'right',
          width: 360,
        });
        timing(element, 'fade');
        element.enterDuration = enterSeconds ?? 0.45;
        element.exitAt = until ?? (flags.has('keep') || flags.has('stay') ? null : at + YEAR_SECONDS);
        element.exit = 'fade';
        element.exitDuration = 0.6;
        const margin = Math.round(72 * (W / 1920));
        const box = activeLetterbox(at);
        const bar = box ? Math.max(0, (H - W / (box.parallax?.bars ?? 2.39)) / 2) : 0;
        element.x = Math.round(W - margin - element.width / 2);
        element.y = Math.round(78 * (H / 1080) + bar);
        element.pinned = true;
        persistent.add(element.id);
        drafts.push({ element, placement: { kind: 'at', x: element.x, y: element.y }, scene: -1, follows: null, sized: true });
        yearPlate = element;
        break;
      }
      case 'corner':
      case 'aside':
      case 'disclaimer': {
        // A quiet note in the bottom-left corner that stays through every scene.
        const [text = ''] = quoted(rest);
        const element = newMotionElement('text', {
          id: id('corner'),
          name: alias ?? 'corner',
          text: text || rest,
          textStyle: 'plain',
          font: 'sans',
          fontSize: 26,
          fontWeight: 500,
          color: palette?.ink ?? null,
          align: 'left',
          width: 700,
        });
        timing(element, 'fade');
        element.exitAt = until;
        element.x = Math.round(64 * (W / 1920) + 350);
        element.y = Math.round(H - 52 * (H / 1080));
        drafts.push({ element, placement: { kind: 'at', x: element.x, y: element.y }, scene: -1, follows: null, sized: true });
        element.pinned = true;
        persistent.add(element.id);
        break;
      }
      case 'parallax':
      case 'depth':
      case 'scene3d':
      case 'shot':
      case 'still':
      case 'frame':
      case 'splitscreen':
      case 'split-screen':
      case 'versus':
      case 'collage':
      case 'mosaic':
      case 'contact':
      case 'inset':
      case 'pip': {
        // A 2.5D shot: "parallax "Shenzhen 1980" + "Deng Xiaoping" right | push in | title "1978"".
        // The first picture fills the frame; each one after it is a cut-out standing in front of it.
        // Split screens and collages name their pictures one after another: split "A" "B".
        const panelled = layout === 'split' || layout === 'grid';
        const segments = panelled
          ? quoted(rest).slice(0, layout === 'split' ? 3 : 9).map((name) => `"${name}"`)
          : rest.split(/\s+\+\s+|\s*\+\s*(?=["“])/).map((part) => part.trim()).filter(Boolean);
        if (!segments.length) {
          problems.push(`${where}: name at least one picture, e.g. parallax "Shenzhen 1980" + "Deng Xiaoping" right.`);
          break;
        }
        const cutDepths = [1, 1.65, 2.3, 2.9];
        // A shot of one photo moves as a whole; behind cut-outs the background sits far back.
        const single = segments.length === 1 || panelled;
        const layers: MotionParallaxLayer[] = segments.map((segment, index) => {
          const [quotedName] = quoted(segment);
          const words = segment.replace(/["“][^"”]*["”]/g, ' ').toLowerCase().split(/\s+/).filter(Boolean);
          const name = (quotedName ?? segment.replace(/\s+(left|right|centre|center|middle|small|big|huge|near|far|edge)\b/gi, '')).trim();
          const fill = index === 0 || panelled;
          // A background, a panel or an inset can be a video clip as well as a picture; cut-outs are pictures.
          const asset = findAsset(assets, name, fill || layout === 'inset' ? ['image', 'video'] : ['image']);
          if (!asset) {
            missingPictures.push(name);
            problems.push(
              index === 0
                ? `${where}: needs a picture or clip called "${name}" for the background; a dark placeholder shows until then.`
                : `${where}: needs a cut-out called "${name}" (a PNG with the background removed); a placeholder shows until then.`,
            );
          }
          const clip = asset?.kind === 'video' ? { from: Math.max(0, (index === 0 ? clipFrom : (clipFrom2 ?? clipFrom)) ?? 0), speed: clipSpeed ?? 1 } : {};
          // "edge" pushes a cut-out against the frame's side, so a rough edge on that side runs off the frame.
          const edge = words.includes('edge');
          const x = words.includes('left') ? (edge ? 0.1 : 0.3) : words.includes('right') ? (edge ? 0.9 : 0.7) : 0.5;
          const height = words.includes('huge') ? 1.08 : words.includes('big') ? 0.98 : words.includes('small') ? 0.58 : words.includes('far') ? 0.5 : 0.84;
          const depth = fill ? (single && isShot ? 1 : 0.35) : words.includes('far') ? 0.7 : words.includes('near') ? 2.2 : cutDepths[Math.min(index - 1, cutDepths.length - 1)];
          return { assetId: asset?.id ?? null, name, depth, x, height, fill, ...clip };
        });
        // Footage already moves, so a clip holds still unless the beat names a camera move.
        const clipShot = !panelled && layers[0]?.from !== undefined;
        const element = newMotionElement('parallax', {
          id: id('parallax'),
          name: alias ?? layers[layers.length - 1].name,
          width: W,
          height: H,
          parallax: {
            layers,
            // Shots vary their move from one to the next unless the beat names one.
            move: parallaxMove ?? (clipShot ? 'hold' : panelled ? 'push-in' : isShot ? nextShotMove(lastShotMove, layers.length > 1) : layout === 'inset' ? 'push-in' : layers.length > 1 ? 'push-in' : 'drift'),
            strength: depthStrength ?? 1,
            grade: grade ?? (isShot || layout === 'inset' ? shotGrade : 'film'),
            title: parallaxTitle ?? '',
            caption: parallaxCaption ?? '',
            // In the edit look the global texture layer supplies the grain and dust.
            grain: isShot ? false : !flags.has('no grain'),
            dust: isShot ? flags.has('dust') : !flags.has('no dust'),
            shake: isShot ? flags.has('handheld') : !flags.has('no shake') && !flags.has('still'),
            leak: flags.has('leak') || flags.has('light leak'),
            fog: flags.has('fog') || flags.has('smoke') || flags.has('haze'),
            ...(focus ? { focusX: focus.x, focusY: focus.y } : {}),
            ...(layout ? { layout } : {}),
            ...(layout === 'split' && (flags.has('across') || flags.has('stacked') || flags.has('rows')) ? { rows: true } : {}),
            ...(layout === 'inset'
              ? { side: (['left', 'top left', 'bottom left'].some((word) => flags.has(word)) ? 'left' : 'right') as 'left' | 'right', top: flags.has('top left') || flags.has('top right'), big: flags.has('big') }
              : {}),
            ...(panelled ? { stagger: stagger ?? 0.32 } : {}),
            ...(flags.has('focus pull') || flags.has('pull focus') || flags.has('rack focus') ? { pull: true } : {}),
            ...(flags.has('defocus') || flags.has('blur out') ? { defocus: true } : {}),
            // "censor": an act of violence or blood stays blurred the whole time it is on screen.
            ...(flags.has('censor') || flags.has('censored') || flags.has('blur violence') ? { censor: true } : {}),
            // "censor light": a softer blur that keeps the shapes readable while blood or a wound stays unclear.
            ...(flags.has('censor light') || flags.has('light censor') ? { censor: 'light' as const } : {}),
            ...(flags.has('sweep') || flags.has('light sweep') || flags.has('shine') ? { sweep: true } : {}),
            ...(flags.has('separate') || flags.has('layered') ? { separate: true } : {}),
            ...(flags.has('backdrop') || flags.has('blurred') || flags.has('soft background') ? { backdrop: true } : {}),
          },
        });
        element.x = W / 2;
        element.y = H / 2;
        timing(element, 'fade');
        if (layout === 'inset') {
          // Picture-in-picture sits over the shot and leaves with it.
          element.enter = 'none';
          element.enterDuration = 0.01;
          element.exit = 'fade';
          element.exitDuration = 0.4;
          element.pinned = true;
          // A lower third still up on the same side gives way to the inset.
          if (element.parallax!.side === 'left' && !element.parallax!.top) {
            for (const draft of drafts) {
              const other = draft.element;
              if (other.textStyle === 'lower' && other.enterAt <= at && (other.exitAt === null || other.exitAt > at)) other.exitAt = at;
            }
          }
        }
        if (isShot) {
          lastShotMove = element.parallax!.move;
          cutIn(element, transition, at);
        }
        drafts.push({ element, placement: { kind: 'at', x: W / 2, y: H / 2 }, scene, follows: null, sized: true });
        break;
      }
      case 'stat':
      case 'card': {
        const [value = '', label = '', note = ''] = quoted(rest);
        const icon = iconName ? (findAsset(assets, iconName) ?? findBuiltInIcon(iconName)) : null;
        if (iconName && !icon) problems.push(`${where}: no uploaded picture or built-in icon is called "${iconName}".`);
        const element = newMotionElement('stat', {
          id: id('stat'),
          name: alias ?? value,
          text: value,
          subtext: label,
          note,
          iconAssetId: icon?.id ?? null,
          width: sizeWidth ?? 560,
          height: sizeHeight ?? 270,
          countUp: !flags.has('still') && /\d/.test(value),
        });
        push(timing(element, 'rise'));
        break;
      }
      case 'meter':
      case 'progress':
      case 'gauge':
      case 'bar': {
        const parsedRest = /^\s*["“']?([^"“”'\s]+)["”']?\s*(.*)$/.exec(rest);
        const valueText = parsedRest?.[1] ?? '';
        const [label = '', note = ''] = quoted(parsedRest?.[2] ?? '');
        const parsedValue = parseCounterTarget(valueText);
        if (!parsedValue) {
          problems.push(`${where}: give the ${command === 'gauge' ? 'gauge' : 'meter'} a number, e.g. "0:04 gauge 72% \\"Renewables\\" | icon wind turbine".`);
          break;
        }
        const percent = parsedValue.suffix.includes('%');
        const max = meterMax ?? (percent ? 100 : Math.max(100, parsedValue.value));
        const ring = command === 'gauge' || flags.has('ring');
        const element = newMotionElement('meter', {
          id: id('meter'),
          name: alias ?? (label || valueText),
          text: label || valueText,
          subtext: '',
          note,
          meterStyle: ring ? 'ring' : 'bar',
          strokeWidth: ring ? 14 : 22,
          value: parsedValue.value,
          valueMax: Math.max(0.0001, max),
          valuePrefix: parsedValue.prefix.trim(),
          valueSuffix: parsedValue.suffix.trim(),
          valueDecimals: parsedValue.decimals,
          segments: segmentCount ?? 0,
          showValue: !flags.has('no value'),
          countUp: !flags.has('still'),
          iconAssetId: iconName ? (findAsset(assets, iconName) ?? findBuiltInIcon(iconName))?.id ?? null : null,
          fill: color ?? null,
          width: sizeWidth ?? (ring ? 300 : 560),
          height: sizeHeight ?? (ring ? 300 : 170),
        });
        if (iconName && !element.iconAssetId) problems.push(`${where}: no uploaded picture or built-in icon is called "${iconName}".`);
        push(timing(element, 'fade'));
        break;
      }
      case 'flag': {
        const quotedParts = [...rest.matchAll(/["“']([^"“”']*)["”']/g)].map((match) => match[1].trim()).filter(Boolean);
        const unquoted = rest.replace(/["“][^"”]*["”]|'[^']*'/g, ' ').trim();
        const countryQuery = unquoted || quotedParts[0] || '';
        const flag = findFlag(countryQuery) ?? findFlag(rest);
        if (!flag) {
          problems.push(`${where}: "${countryQuery || rest}" is not in the built-in flag set. Try US, UK, China, Germany, India, Brazil, South Africa…`);
          break;
        }
        // "flag France on treasury": a small flag on a pole planted on top of something.
        const planted = /^(.+?)\s+on\s+(.+)$/i.exec(unquoted);
        if (planted) {
          const country = findFlag(planted[1]);
          const target = byName(planted[2]);
          if (!country || !target) {
            problems.push(`${where}: write it as flag France on treasury (a country, then something already shown).`);
            break;
          }
          const width = sizeWidth ?? 84;
          const element = newMotionElement('flag', { id: id('flag'), name: alias ?? `${country.name} flag`, flagCode: country.iso2, flagShape: 'rect', flagPole: true, text: '', width, height: Math.round(width * 0.87) });
          push(timing(element, 'rise'));
          drafts[drafts.length - 1].placement = { kind: 'at', x: 0, y: 0 };
          fixups.push(() => {
            const box = elementBox(target.element);
            const inset = isBuiltInIcon(target.element.assetId ?? '') && target.element.kind === 'image' ? (box.y1 - box.y0) * 0.09 : 0;
            const flagHeight = width * (2 / 3);
            const pole = Math.max(3, width * 0.018);
            // The pole's foot rests on the top edge, at the middle.
            element.x = Math.round((box.x0 + box.x1) / 2 + (width + pole * 2) / 2 - pole / 2);
            element.y = Math.round(box.y0 + inset - flagHeight * 0.49);
          });
          break;
        }
        const caption = unquoted ? quotedParts.join(' ') : quotedParts.slice(1).join(' ');
        const element = newMotionElement('flag', {
          id: id('flag'),
          name: alias ?? flag.name,
          flagCode: flag.iso2,
          flagShape: flags.has('round') ? 'round' : 'rect',
          flagPole: flags.has('pole'),
          text: caption || flag.name,
          width: sizeWidth ?? 300,
        });
        push(timing(element, 'pop'));
        break;
      }
      case 'pulse':
      case 'emphasize':
      case 'emphasis': {
        const targetName = rest.trim();
        const target = targetName ? byName(targetName) : null;
        if (targetName && !target) {
          problems.push(`${where}: nothing called "${targetName}" to pulse around.`);
          break;
        }
        const element = newMotionElement('pulse', {
          id: id('pulse'),
          name: alias ?? (target ? `pulse around ${target.element.name}` : 'pulse'),
          pulseTarget: target?.element.id ?? null,
          pulseStyle: flags.has('glow') ? 'glow' : flags.has('beacon') ? 'beacon' : 'ring',
          pulseSpeed: pulseSpeed ?? 0.9,
          pulseIntensity: pulseStrength ?? 1.2,
        });
        push(timing(element, 'fade'));
        break;
      }
      case 'pin':
      case 'pins': {
        const texts = quoted(rest);
        const count = texts.length;
        const pageLeft = (MARGIN_X / 1920) * W + 30;
        const slotWidth = (W - pageLeft - W * 0.03) / Math.max(1, count);
        const longest = Math.max(1, ...texts.map((text) => text.length));
        // Long pins wrap onto two lines rather than shrinking out of sight.
        const pinSize = Math.round(Math.max(28, Math.min(38, (slotWidth - 70) / (longest * 0.66 + 0.84))));
        texts.forEach((text, index) => {
          const tagY = placement.kind === 'at' ? placement.y : H * 0.17;
          const lineX = count === 1 && placement.kind === 'at' ? placement.x - 200 : pageLeft + slotWidth * index + 18;
          const tagWidth = Math.min(slotWidth - 50, text.length * pinSize * 0.56 + pinSize * 0.84);
          const x = Math.round(lineX + 22 + tagWidth / 2);
          const start = at + index * 0.45;
          const tag = newMotionElement('text', {
            id: id('pin'),
            name: alias && count === 1 ? alias : text.slice(0, 40),
            text,
            textStyle: 'highlight',
            font: 'serif',
            fontSize: pinSize,
            fontWeight: 700,
            width: Math.round(slotWidth - 40),
            x,
            y: Math.round(tagY),
            enter: enter ?? 'rise',
            enterAt: start + 0.2,
            enterDuration: enterSeconds ?? 0.5,
            exitAt: until,
          });
          const line = newMotionElement('line', {
            id: id('pinline'),
            name: `${text.slice(0, 20)} line`,
            from: anchorAt(lineX, tagY - 60),
            to: anchorAt(lineX, tagY + 150),
            arrowStyle: 'dashed',
            strokeWidth: 2,
            head: false,
            enterAt: start,
            enterDuration: 0.5,
            exitAt: until,
          });
          const dot = newMotionElement('shape', {
            id: id('pindot'),
            name: `${text.slice(0, 20)} dot`,
            shape: 'disc',
            softness: 0,
            opacity: 1,
            fill: '#1E2840',
            width: 22,
            height: 22,
            x: lineX,
            y: Math.round(tagY + 70),
            enter: 'pop',
            enterAt: start + 0.3,
            enterDuration: 0.3,
            exitAt: until,
          });
          // Pins are placed already; they keep their spot.
          drafts.push({ element: line, placement: { kind: 'at', x: line.x, y: line.y }, scene, follows: null, sized: true });
          drafts.push({ element: dot, placement: { kind: 'at', x: dot.x, y: dot.y }, scene, follows: null, sized: true });
          drafts.push({ element: tag, placement: { kind: 'at', x: tag.x, y: tag.y }, scene, follows: null, sized: true });
          if (color) tag.fill = color;
        });
        break;
      }
      case 'arrow':
      case 'route':
      case 'line':
      case 'connect': {
        const ends = rest.split(/\s*(?:->|→|=>)\s*|\s+to\s+/i);
        if (ends.length !== 2) {
          problems.push(`${where}: write the arrow as "arrow factory -> battery".`);
          return;
        }
        const from = anchorFor(ends[0], where);
        const to = anchorFor(ends[1], where);
        if (!from || !to) return;
        const curveFlag = [...flags].find((flag) => flag.startsWith('curve:'));
        const isLine = command === 'line';
        // Editorial (dot, thin curve, small head) unless the beat asks for another stroke.
        const arrowStyle =
          command === 'route' || flags.has('route')
            ? 'route'
            : flags.has('pen')
              ? 'pen'
              : flags.has('dashed')
                ? 'dashed'
                : flags.has('bold')
                  ? 'bold'
                  : flags.has('thin') || isLine
                    ? 'thin'
                    : 'editorial';
        // The clean look: a fine curved arrow in the main colour unless another stroke is asked for.
        const cleanArrow = refinedLook(palette) && arrowStyle === 'editorial';
        const element = newMotionElement(isLine ? 'line' : 'arrow', {
          id: id(isLine ? 'line' : 'arrow'),
          name: alias ?? `${ends[0].trim()} to ${ends[1].trim()}`,
          from,
          to,
          arrowStyle,
          strokeWidth: arrowStyle === 'bold' ? 20 : 4,
          curve: flags.has('straight') ? 0 : curveFlag ? Number(curveFlag.slice(6)) : isLine ? 0 : 0.3,
          head: !isLine && !flags.has('no head'),
          dotStart: isLine && flags.has('dots'),
          dotEnd: isLine && flags.has('dots'),
        });
        if (arrowStyle === 'route') element.loopAmount = pulseSpeed ?? 1;
        if (cleanArrow) {
          element.arrowStyle = 'thin';
          element.strokeWidth = 3.5;
          element.strokeColor = palette?.accent ?? null;
          if (!curveFlag && !flags.has('straight')) element.curve = 0.45;
        }
        push(timing(element, 'draw'));
        drafts[drafts.length - 1].placement = { kind: 'at', x: 0, y: 0 };
        break;
      }
      case 'flow':
      case 'flows': {
        const [left, right] = rest.split(/\s*(?:->|→|=>)\s*/);
        if (!left || !right) {
          problems.push(`${where}: write a flow as "flow railway, factory, wind -> approved".`);
          return;
        }
        const sources = left
          .split(/\s*,\s*|\s+and\s+/)
          .map((name) => anchorFor(name, where))
          .filter((anchor): anchor is MotionAnchor => anchor !== null);
        const to = anchorFor(right, where);
        if (!to || sources.length === 0) return;
        const element = newMotionElement('flow', {
          id: id('flow'),
          name: alias ?? `flow to ${right.trim()}`,
          sources,
          to,
          strokeWidth: flags.has('thin') ? 10 : 22,
        });
        push(timing(element, 'draw'));
        drafts[drafts.length - 1].placement = { kind: 'at', x: 0, y: 0 };
        break;
      }
      case 'brace':
      case 'group': {
        // brace railway, factory, wind "all three rose together"
        const [names = '', note = ''] = (() => {
          const quote = /"([^"]*)"|“([^”]*)”/.exec(rest);
          return quote ? [rest.slice(0, quote.index).trim(), quote[1] ?? quote[2] ?? ''] : [rest, ''];
        })();
        const targets = names
          .split(/\s*,\s*|\s+and\s+/)
          .filter(Boolean)
          .map((name) => {
            const target = byName(name);
            if (!target) problems.push(`${where}: nothing called "${name}" to group.`);
            return target;
          })
          .filter((target): target is Draft => target !== null);
        if (targets.length === 0) return;
        const brace = newMotionElement('line', {
          id: id('brace'),
          name: alias ?? 'brace',
          arrowStyle: 'brace',
          strokeWidth: 5,
          head: false,
          curve: 0.3,
          from: anchorAt(0, 0),
          to: anchorAt(0, 0),
        });
        push(timing(brace, 'draw'));
        drafts[drafts.length - 1].placement = { kind: 'at', x: 0, y: 0 };
        let label: MotionElement | null = null;
        if (note) {
          label = newMotionElement('text', {
            id: id('text'),
            name: note.slice(0, 40),
            text: note,
            textStyle: 'note',
            font: 'serif',
            fontSize: 32,
            fontWeight: 500,
            width: 900,
            align: 'center',
            enter: 'fade',
            enterAt: at + 0.5,
            enterDuration: 0.5,
            exitAt: until,
          });
          drafts.push({ element: label, placement: { kind: 'at', x: 0, y: 0 }, scene, follows: null, sized: true });
        }
        fixups.push(() => {
          // Include the words placed under each item, so the brace sits below its labels.
          const ids = new Set(targets.map((target) => target.element.id));
          const under = drafts.filter((draft) => draft.element.kind === 'text' && draft.follows !== null && ids.has(draft.follows) && draft.element.enterAt <= at && draft.element.id !== label?.id);
          const boxes = [...targets, ...under].map((target) => elementBox(target.element));
          const x0 = Math.min(...boxes.map((box) => box.x0));
          const x1 = Math.max(...boxes.map((box) => box.x1));
          const y = Math.max(...boxes.map((box) => box.y1)) + 24;
          brace.from = anchorAt(Math.round(x0), Math.round(y));
          brace.to = anchorAt(Math.round(x1), Math.round(y));
          if (label) {
            label.x = Math.round((x0 + x1) / 2);
            label.y = Math.round(y + 82);
          }
        });
        break;
      }
      case 'circle':
      case 'ring': {
        const target = byName(rest);
        if (!target) {
          problems.push(`${where}: nothing called "${rest}" to circle.`);
          return;
        }
        const ring = newMotionElement('shape', { id: id('circle'), name: alias ?? `circle ${rest.trim()}`, shape: 'pen-circle', strokeWidth: 6 });
        push(timing(ring, 'draw'));
        drafts[drafts.length - 1].placement = { kind: 'at', x: 0, y: 0 };
        drafts[drafts.length - 1].sized = true;
        fixups.push(() => {
          const box = elementBox(target.element);
          ring.x = Math.round((box.x0 + box.x1) / 2);
          ring.y = Math.round((box.y0 + box.y1) / 2);
          ring.width = Math.round((box.x1 - box.x0) * 1.1 + 30);
          ring.height = Math.round((box.y1 - box.y0) * 1.0 + 24);
        });
        break;
      }
      case 'disc':
      case 'glow': {
        const target = byName(rest);
        if (!target) problems.push(`${where}: nothing called "${rest}" has been shown yet.`);
        else target.element.disc = true;
        break;
      }
      case 'focus':
      case 'zoom': {
        const target = byName(rest);
        if (!target) {
          problems.push(`${where}: nothing called "${rest}" to focus on.`);
          return;
        }
        // Resolved once everything is placed.
        camera.push({ id: id('cam'), at: at + 1.2, x: Number.NaN, y: Number.NaN, zoom: zoom ?? 1.5, ...{ name: target.element.id } } as MotionCameraKey);
        break;
      }
      case 'wide':
      case 'reset':
        camera.push({ id: id('cam'), at: at + 1.2, x: W / 2 + panel.x, y: H / 2 + panel.y, zoom: 1 });
        break;
      case 'hide':
      case 'remove': {
        for (const name of rest.split(/\s*,\s*|\s+and\s+/)) {
          const target = byName(name);
          if (!target) problems.push(`${where}: nothing called "${name}" to hide.`);
          else if (target.element.exitAt === null || target.element.exitAt > at) target.element.exitAt = at;
        }
        break;
      }
      case 'push':
      case 'slide':
      case 'shift':
      case 'recede': {
        // Same context, more to show: what is on screen makes room but stays in frame.
        // push back: it shrinks and fades into the background; push up: it rises and shrinks a
        // little; slide left / slide right: it moves aside. New things then come into the space.
        const how = `${command} ${rest}`.toLowerCase().replace(/\s+/g, ' ').trim();
        // Each move names the part of the frame the current things fit into; the rest is freed.
        const kind: MoveKind | null = /^(push back|recede|push away)/.test(how)
          ? 'back'
          : /^push up/.test(how)
            ? 'up'
            : /^push down/.test(how)
              ? 'down'
              : /^(slide|shift|push) left/.test(how)
                ? 'left'
                : /^(slide|shift|push) right/.test(how)
                  ? 'right'
                  : null;
        if (!kind) {
          problems.push(`${where}: write push back, push up, slide left or slide right (next or clear move things off screen).`);
          break;
        }
        const ids = drafts
          .filter(({ element }) => !persistent.has(element.id) && !element.pinned && element.kind !== 'parallax' && element.enterAt <= at && (element.exitAt === null || element.exitAt > at))
          .map(({ element }) => element.id);
        // Worked out once everything has its place (see resolveMoves), so things always stay in frame.
        pendingMoves.push({ at, kind, ids, panel: { ...panel } });
        // New things placed without a spot go into the freed space.
        roomBatch += 1;
        room = kind === 'back' ? { x: 0, y: 0 } : { x: kind === 'left' ? W * 0.25 : kind === 'right' ? -W * 0.25 : 0, y: kind === 'up' ? H * 0.22 : kind === 'down' ? -H * 0.22 : 0 };
        scene += 1;
        break;
      }
      case 'next':
      case 'continue':
      case 'onward':
      case 'pan': {
        // Same story, fresh space: the camera glides along one continuous board to the next panel,
        // so what was on screen slides out of frame instead of cutting away.
        const down = flags.has('down') || /\bdown\b/i.test(rest);
        for (const draft of drafts) {
          if (persistent.has(draft.element.id)) continue;
          if ((draft.element.exitAt === null || draft.element.exitAt > at + 1.6) && draft.element.enterAt < at) draft.element.exitAt = at + 1.6;
        }
        if (down) panel.y += H;
        else panel.x += W;
        room = { x: 0, y: 0 };
        scene += 1;
        lastImage = null;
        camera.push({ id: id('cam'), at: at + 1.3, x: W / 2 + panel.x, y: H / 2 + panel.y, zoom: 1 });
        break;
      }
      case 'clear': {
        for (const draft of drafts) {
          if (persistent.has(draft.element.id)) continue;
          if (draft.element.exitAt === null || draft.element.exitAt > at) {
            if (draft.element.enterAt < at) draft.element.exitAt = at;
          }
        }
        room = { x: 0, y: 0 };
        scene += 1;
        lastImage = null;
        camera.push({ id: id('cam'), at: at + 0.6, x: W / 2 + panel.x, y: H / 2 + panel.y, zoom: 1 });
        break;
      }
      case 'fonts':
      case 'typeface':
      case 'typefaces':
      case 'fontpair': {
        // "fonts impact/poppins": everything from this beat on uses that pair ("fonts project" goes back).
        if (/^(project|default|theme|reset)$/i.test(rest.trim())) {
          storyFontPair = null;
          break;
        }
        const pair = findFontPair(rest);
        if (!pair) {
          problems.push(`${where}: "${rest.trim()}" is not one of the font pairs. Use ${FONT_PAIRS.map((entry) => entry.label.toLowerCase().replace(' / ', '/')).join(', ')}.`);
          break;
        }
        storyFontPair = pair.id;
        break;
      }
      default:
        problems.push(`${where}: "${command}" is not something the story knows. Try shot, split, grid, inset, letterbox, grade, map, chart, timeline, article, lower, dateline, style, fonts, image, title, kicker, section, tag, label, note, number, callout, caption, source, stat, meter, gauge, flag, pulse, pins, arrow, route, line, brace, circle, flow, focus, wide, hide or clear; and for the clean look box, typed, chip, country, branches, fill, check, strike, person, cross, dim, chain, add, link, balance, load, tip, swap or replace.`);
    }

    // Fonts for whatever this beat made: its own "| font …", else the story's current pair.
    const made = drafts.slice(draftsBefore);
    for (const draft of made) if (panel.x || panel.y) panelOf.set(draft.element.id, { ...panel });
    if (room.x || room.y) {
      const group = roomGroups.get(roomBatch) ?? { room: { ...room }, drafts: [] };
      for (const draft of made) if (draft.placement.kind === 'auto' && !isConnector(draft.element) && draft.element.kind !== 'parallax') group.drafts.push(draft);
      roomGroups.set(roomBatch, group);
    }
    if (fontChoice && made.length) {
      // "bebas" is one face; "impact/poppins" (or "impact and poppins") is a pair.
      const namesTwo = /[/+&]|\band\b/i.test(fontChoice);
      const pair = namesTwo ? findFontPair(fontChoice) : null;
      const face = pair ? null : findFontFace(fontChoice);
      if (!face && !pair) problems.push(`${where}: "${fontChoice}" is not one of the studio's fonts. Use ${FONT_FACES.map((entry) => entry.label).join(', ')}, or a pair such as impact/poppins.`);
      for (const draft of made) {
        if (face) draft.element.fontFace = face.id;
        else if (pair) draft.element.fontPair = pair.id;
      }
    } else if (storyFontPair) {
      for (const draft of made) if (!draft.element.fontFace) draft.element.fontPair = storyFontPair;
    }
  });

  layout(drafts, W, H);
  for (const fixup of fixups) fixup();
  // Move each panel's elements to their place on the board (parallax shots and pinned notes stay on screen).
  // Things that came after a "make room" move stack, centred, in the space it freed; whatever
  // was placed beside them (captions, labels) moves with them.
  const shifted = new Map<string, { dx: number; dy: number }>();
  for (const { room: freed, drafts: group } of roomGroups.values()) {
    if (!group.length) continue;
    const gap = 34;
    // A crowd's "7 in 10" sits under it, so it takes a line of its own.
    const boxes = group.map((draft) => {
      const box = elementBox(draft.element);
      return draft.element.kind === 'grid' && draft.element.levelLabel ? { ...box, y1: box.y1 + 58 } : box;
    });
    const total = boxes.reduce((sum, box) => sum + (box.y1 - box.y0), 0) + gap * (group.length - 1);
    const cx = W / 2 + freed.x;
    let y = H / 2 + freed.y - total / 2;
    group.forEach((draft, index) => {
      const box = boxes[index];
      const height = box.y1 - box.y0;
      const nx = cx;
      const ny = y + height / 2;
      shifted.set(draft.element.id, { dx: nx - draft.element.x, dy: ny - draft.element.y });
      draft.element.x = Math.round(nx);
      draft.element.y = Math.round(ny);
      y += height + gap;
    });
  }
  for (const draft of drafts) {
    if (shifted.has(draft.element.id) || draft.placement.kind !== 'relative') continue;
    const target = lookUp(drafts.slice(0, drafts.indexOf(draft)), draft.placement.to);
    const delta = target ? shifted.get(target.element.id) : undefined;
    if (!delta) continue;
    draft.element.x += delta.dx;
    draft.element.y += delta.dy;
    shifted.set(draft.element.id, delta);
  }
  for (const draft of drafts) {
    const offset = panelOf.get(draft.element.id);
    const element = draft.element;
    if (!offset || element.kind === 'parallax' || element.pinned) continue;
    element.x += offset.x;
    element.y += offset.y;
    for (const end of [element.from, element.to]) {
      if (end && !end.elementId) {
        end.x += offset.x;
        end.y += offset.y;
      }
    }
  }

  // Focus keys: frame the element they point at.
  const resolvedCamera = camera.map((key) => {
    const targetId = (key as MotionCameraKey & { name?: string }).name;
    if (!targetId) return key;
    const target = drafts.find((draft) => draft.element.id === targetId);
    const box = target ? elementBox(target.element) : null;
    const clean: MotionCameraKey = { id: key.id, at: key.at, x: W / 2, y: H / 2, zoom: key.zoom };
    if (box) {
      clean.x = (box.x0 + box.x1) / 2;
      clean.y = (box.y0 + box.y1) / 2;
    }
    return clean;
  });

  resolveMoves(pendingMoves, drafts, W, H);
  // Words never sit under letterbox bars: anything placed in a bar moves into the picture.
  for (const draft of drafts) {
    const element = draft.element;
    if (element.kind !== 'text' || element.textStyle === 'lower' || element.textStyle === 'dateline' || element.textStyle === 'year' || element.textStyle === 'card') continue;
    const box = activeLetterbox(element.enterAt + 0.01);
    if (!box) continue;
    const bar = Math.max(0, (H - W / (box.parallax?.bars ?? 2.39)) / 2);
    const half = (element.height > 0 ? element.height : element.fontSize * 1.4) / 2;
    const margin = H * 0.04;
    if (element.y + half > H - bar - margin) element.y = H - bar - margin - half;
    if (element.y - half < bar + margin) element.y = bar + margin + half;
  }
  // Maps, charts and timelines are built now that each one's length is known.
  for (const entry of scenes) {
    const end = entry.element.exitAt ?? Math.max(entry.element.enterAt + 8, lastMotionSecond(drafts.map((draft) => draft.element)));
    entry.build(Math.max(2, end - entry.element.enterAt));
  }
  let elements = drafts.map((draft) => draft.element);
  // A stack built up behind a building is drawn just before it.
  for (const [stackId, targetId] of behindOf) {
    const stack = elements.find((element) => element.id === stackId);
    if (!stack) continue;
    elements = elements.filter((element) => element.id !== stackId);
    const index = elements.findIndex((element) => element.id === targetId);
    elements.splice(Math.max(0, index), 0, stack);
  }
  // A map shot's own beats count too: a sequence that ends on the map (a strike, a fade) runs until its last
  // map beat has played, instead of stopping where the map shot began.
  const mapBeatEnds = elements.flatMap((element) => {
    if (element.parallax?.layout !== 'map' || !element.enabled) return [];
    const steps = (element.parallax.scene as { content?: { story?: { steps?: MapStoryStep[] } } } | undefined)?.content?.story?.steps ?? [];
    return steps.map((step) => element.enterAt + step.at + Math.max(2.5, step.spreadSeconds ?? 0));
  });
  return { elements, camera: resolvedCamera, problems, palette, background, missingPictures, lastSecond: endSecond ?? Math.max(lastMotionSecond(elements), ...resolvedCamera.map((key) => key.at), ...mapBeatEnds), endSecond };
}

/** Places everything that was not given a position, scene by scene. */
function layout(drafts: Draft[], W: number, H: number) {
  const scenes = new Map<number, Draft[]>();
  for (const draft of drafts) scenes.set(draft.scene, [...(scenes.get(draft.scene) ?? []), draft]);

  for (const group of scenes.values()) {
    // Pictures without a spot share the width in a row.
    const autoImages = group.filter((draft) => draft.element.kind === 'image' && draft.placement.kind === 'auto');
    const count = autoImages.length;
    // The page right of the red margin.
    const pageLeft = (MARGIN_X / 1920) * W;
    const pageWidth = W - pageLeft;
    autoImages.forEach((draft, index) => {
      const element = draft.element;
      if (!draft.sized && count > 1) {
        const width = Math.min(element.width, (pageWidth * 0.86) / count - 40);
        element.height = Math.round(element.height * (width / element.width));
        element.width = Math.round(width);
      }
      element.x = Math.round(pageLeft + (pageWidth / (count + 1)) * (index + 1));
      element.y = Math.round(H * 0.46);
    });

    // Stat cards fill a grid of up to three across.
    const stats = group.filter((draft) => (draft.element.kind === 'stat' || draft.element.kind === 'meter') && draft.placement.kind === 'auto');
    const columns = Math.min(3, Math.max(1, stats.length));
    const rows = Math.ceil(stats.length / columns);
    stats.forEach((draft, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      const element = draft.element;
      if (!draft.sized) {
        element.width = Math.min(element.width, (pageWidth * 0.9) / columns - 30);
        element.height =
          element.kind === 'meter'
            ? element.meterStyle === 'ring'
              ? element.width
              : Math.max(140, Math.min(element.height, element.width * 0.4))
            : Math.round(element.width * 0.48);
      }
      const gap = 30;
      const totalW = columns * element.width + (columns - 1) * gap;
      const totalH = rows * element.height + (rows - 1) * gap;
      element.x = Math.round(pageLeft + (pageWidth - totalW) / 2 + element.width / 2 + column * (element.width + gap));
      element.y = Math.round((H - totalH) / 2 + element.height / 2 + row * (element.height + gap));
    });

    // Flags without a spot share a row under the page.
    const autoFlags = group.filter((draft) => draft.element.kind === 'flag' && draft.placement.kind === 'auto');
    autoFlags.forEach((draft, index) => {
      const element = draft.element;
      if (!draft.sized && autoFlags.length > 1) {
        element.width = Math.min(element.width, (pageWidth * 0.86) / autoFlags.length - 30);
      }
      element.x = Math.round(pageLeft + (pageWidth / (autoFlags.length + 1)) * (index + 1));
      element.y = Math.round(H * 0.66);
    });

    // Portrait cards without a spot stand in a row across the middle, in the order they are shown.
    const people = group.filter((draft) => draft.element.kind === 'person' && draft.placement.kind === 'auto');
    if (people.length) {
      const gap = 36 * (W / 1920);
      const maxWidth = Math.max(...people.map((draft) => draft.element.width));
      const fit = Math.min(1, (W * 0.9 - gap * (people.length - 1)) / (maxWidth * people.length));
      const total = people.reduce((sum, draft) => sum + draft.element.width * fit, 0) + gap * (people.length - 1);
      let x = (W - total) / 2;
      for (const draft of people) {
        const element = draft.element;
        if (fit < 1) {
          element.height = Math.round(element.height * fit);
          element.width = Math.round(element.width * fit);
        }
        element.x = Math.round(x + element.width / 2);
        element.y = Math.round(H * 0.48);
        x += element.width + gap;
      }
    }

    // Round badges without a spot stand in a row across the middle, like portrait cards.
    const badges = group.filter((draft) => draft.element.kind === 'node' && draft.placement.kind === 'auto');
    if (badges.length) {
      const gap = 150 * (W / 1920);
      const total = badges.reduce((sum, draft) => sum + draft.element.width, 0) + gap * (badges.length - 1);
      const fit = Math.min(1, (W * 0.86) / total);
      let x = (W - total * fit) / 2;
      for (const draft of badges) {
        const element = draft.element;
        if (fit < 1) {
          element.width = Math.round(element.width * fit);
          element.height = element.width;
          element.fontSize = nodeFontSize(element.width);
        }
        element.x = Math.round(x + element.width / 2);
        element.y = Math.round(H * 0.44);
        x += element.width + gap * fit;
      }
    }

    for (const draft of group) {
      const element = draft.element;
      if (draft.placement.kind === 'behind') {
        const target = drafts.find((entry) => entry.element.id === (draft.placement as { to: string }).to)?.element;
        if (target) {
          const box = elementBox(target);
          const inset = isBuiltInIcon(target.assetId ?? '') && target.kind === 'image' ? (box.y1 - box.y0) * 0.1 : 0;
          element.x = Math.round((box.x0 + box.x1) / 2);
          element.y = Math.round(box.y1 - inset - element.height / 2);
        }
        continue;
      }
      if (draft.placement.kind === 'at') {
        if (element.kind !== 'arrow' && element.kind !== 'flow' && element.kind !== 'line' && element.kind !== 'wire') {
          element.x = Math.round(draft.placement.x);
          element.y = Math.round(draft.placement.y);
        }
        continue;
      }
      if (draft.placement.kind === 'relative') {
        const placement = draft.placement;
        const target = lookUp(drafts.slice(0, drafts.indexOf(draft)), placement.to);
        if (target) placeBeside(element, target.element, placement.side);
        continue;
      }
      if (element.kind === 'image' || element.kind === 'stat' || element.kind === 'meter' || element.kind === 'flag' || element.kind === 'pulse' || element.kind === 'person') continue;
      if (element.kind === 'node') continue;
      if (element.kind === 'tray') {
        element.x = Math.round(W / 2);
        element.y = Math.round(H * 0.72);
        continue;
      }
      if (element.kind === 'country' || element.kind === 'chain' || element.kind === 'branches' || element.kind === 'grid' || element.kind === 'stack' || element.kind === 'balance') {
        element.x = Math.round(W / 2);
        element.y = Math.round(H / 2);
        continue;
      }
      if (element.kind === 'text') {
        const anchor = draft.follows ? drafts.find((entry) => entry.element.id === draft.follows)?.element : null;
        const sx = W / 1920;
        const leftAt = (width: number) => Math.round(TEXT_LEFT * sx + width / 2);
        switch (element.textStyle) {
          case 'heading':
            element.x = element.align === 'left' ? leftAt(element.width) : W / 2;
            element.y = Math.round(H * 0.16);
            break;
          case 'kicker':
            element.x = leftAt(element.width);
            element.y = Math.round(H * 0.095);
            break;
          case 'section':
            element.x = Math.round((MARGIN_X / 2) * sx);
            element.y = Math.round(H * 0.13);
            break;
          case 'note': {
            // In the margin, level with the picture it talks about.
            element.x = Math.round(36 * sx + element.width / 2);
            element.y = anchor ? Math.round(anchor.y) : Math.round(H * 0.5);
            break;
          }
          case 'footnote':
            element.x = Math.round(W - 60 * sx - element.width / 2);
            element.y = Math.round(H - 46 * (H / 1080));
            break;
          case 'plain':
            element.x = W / 2;
            element.y = H / 2;
            break;
          case 'ledger':
            element.x = leftAt(element.width);
            element.y = Math.round(H * 0.8);
            break;
          case 'callout': {
            // Numbered points stack down the page in the order they are made.
            const index = Math.max(0, Number(element.note) - 1);
            element.x = leftAt(element.width);
            element.y = Math.round(H * 0.34 + index * element.fontSize * 2.1);
            break;
          }
          default:
            // Under the picture it belongs to, only while that picture is still on screen; otherwise low in the frame.
            if (anchor && (anchor.exitAt === null || anchor.exitAt > element.enterAt)) placeBeside(element, anchor, 'below');
            else {
              element.x = Math.round(((MARGIN_X * sx) + W) / 2);
              element.y = Math.round(H * 0.82);
            }
        }
      }
    }
  }
}

/** Finds an element by name among those before it: exact name first, and things over connectors. */
type MoveKind = 'back' | 'up' | 'down' | 'left' | 'right';

/** Where each move fits what is on screen, as a share of the frame: [left, top, right, bottom]. */
const MOVE_REGIONS: Record<Exclude<MoveKind, 'back'>, [number, number, number, number]> = {
  up: [0.06, 0.05, 0.94, 0.4],
  down: [0.06, 0.6, 0.94, 0.95],
  left: [0.04, 0.08, 0.47, 0.92],
  right: [0.53, 0.08, 0.96, 0.92],
};
/** The most a move shrinks things, so a small group isn't blown up or squashed for nothing. */
const MOVE_MAX_SCALE: Record<MoveKind, number> = { back: 0.55, up: 0.82, down: 0.82, left: 0.86, right: 0.86 };

/** A box as it shows on screen after an element's earlier moves (each about the frame centre). */
function movedBox(box: { x0: number; y0: number; x1: number; y1: number }, moves: MotionMove[], W: number, H: number) {
  let b = { ...box };
  for (const move of moves) {
    const map = (x: number, y: number) => [W / 2 + (x - W / 2) * move.scale + move.dx, H / 2 + (y - H / 2) * move.scale + move.dy];
    const [x0, y0] = map(b.x0, b.y0);
    const [x1, y1] = map(b.x1, b.y1);
    b = { x0, y0, x1, y1 };
  }
  return b;
}

/**
 * Turns each "make room" beat into moves on the things then on screen: they shrink (never grow)
 * just enough to fit the move's part of the frame and are centred in it, so nothing is pushed off
 * screen while the story stays in context. Push back sinks everything into the middle, faded.
 */
function resolveMoves(pending: { at: number; kind: MoveKind; ids: string[]; panel: { x: number; y: number } }[], drafts: Draft[], W: number, H: number) {
  for (const { at, kind, ids, panel } of pending) {
    const elements = ids.map((id) => drafts.find((draft) => draft.element.id === id)?.element).filter((element): element is MotionElement => Boolean(element));
    if (!elements.length) continue;
    if (kind === 'back') {
      for (const element of elements) element.moves = [...(element.moves ?? []), { at, dx: 0, dy: -H * 0.04, scale: 0.55, fade: 0.22, blur: 2.6 }];
      continue;
    }
    // Everything on screen now, as the viewer sees it (screen = board position minus the panel).
    const boxes = elements.map((element) => {
      const box = elementBox(element);
      const label = element.kind === 'grid' && element.levelLabel ? 58 : 0;
      return movedBox({ x0: box.x0 - panel.x, y0: box.y0 - panel.y, x1: box.x1 - panel.x, y1: box.y1 - panel.y + label }, element.moves ?? [], W, H);
    });
    const union = boxes.reduce((all, box) => ({ x0: Math.min(all.x0, box.x0), y0: Math.min(all.y0, box.y0), x1: Math.max(all.x1, box.x1), y1: Math.max(all.y1, box.y1) }));
    const [l, t, r, b] = MOVE_REGIONS[kind];
    const region = { x0: l * W, y0: t * H, x1: r * W, y1: b * H };
    const scale = Math.min(MOVE_MAX_SCALE[kind], (region.x1 - region.x0) / Math.max(1, union.x1 - union.x0), (region.y1 - region.y0) / Math.max(1, union.y1 - union.y0));
    // Centre the group in its region: centre' = frame centre + (centre - frame centre) * scale + shift.
    const cx = (union.x0 + union.x1) / 2;
    const cy = (union.y0 + union.y1) / 2;
    const dx = (region.x0 + region.x1) / 2 - W / 2 - (cx - W / 2) * scale;
    const dy = (region.y0 + region.y1) / 2 - H / 2 - (cy - H / 2) * scale;
    for (const element of elements) element.moves = [...(element.moves ?? []), { at, dx, dy, scale, fade: 1, blur: 0 }];
  }
}

function lookUp(drafts: Draft[], name: string): Draft | null {
  const key = normalizeName(name);
  if (!key) return null;
  const ordered = [...drafts].reverse().sort((a, b) => Number(isConnector(a.element)) - Number(isConnector(b.element)));
  return (
    // Placements made in code point at an element by its id.
    drafts.find((draft) => draft.element.id === name) ??
    ordered.find((draft) => normalizeName(draft.element.name) === key) ??
    ordered.find((draft) => normalizeName(draft.element.name).startsWith(key)) ??
    ordered.find((draft) => normalizeName(draft.element.name).includes(key)) ??
    null
  );
}

const isConnector = (element: MotionElement) => element.kind === 'arrow' || element.kind === 'flow' || element.kind === 'line' || element.kind === 'wire';

function placeBeside(element: MotionElement, target: MotionElement, side: 'below' | 'above' | 'left' | 'right') {
  const box = elementBox(target);
  // Built-in drawings leave a margin inside their square; measure from the drawing itself.
  if (target.kind === 'image' && isBuiltInIcon(target.assetId ?? '')) {
    const insetX = (box.x1 - box.x0) * 0.06;
    const insetY = (box.y1 - box.y0) * 0.09;
    box.x0 += insetX;
    box.x1 -= insetX;
    box.y0 += insetY;
    box.y1 -= insetY;
  }
  const own = elementBox({ ...element, x: 0, y: 0 });
  const halfW = (own.x1 - own.x0) / 2;
  const halfH = (own.y1 - own.y0) / 2;
  const gap = 26;
  switch (side) {
    case 'above':
      element.x = (box.x0 + box.x1) / 2;
      element.y = box.y0 - gap - halfH;
      break;
    case 'left':
      element.x = box.x0 - gap - halfW;
      element.y = (box.y0 + box.y1) / 2;
      break;
    case 'right':
      element.x = box.x1 + gap * (target.kind === 'country' ? 2 : 1) + halfW;
      element.y = (box.y0 + box.y1) / 2;
      break;
    case 'below':
    default:
      element.x = (box.x0 + box.x1) / 2;
      element.y = box.y1 + gap + halfH + (target.kind === 'node' ? nodeChipHeight(target) + (element.kind === 'tray' ? 40 : 0) : 0);
      // A chip wider than the figure above it starts where the figure starts, rather than reaching back over its neighbour.
      if (target.kind === 'text' && element.kind === 'text' && halfW > (box.x1 - box.x0) / 2) element.x = box.x0 + halfW;
      break;
  }
  element.x = Math.round(element.x);
  element.y = Math.round(element.y);
}

/** Removes what an earlier build made, keeping hand-made elements and camera keys. */
export function withoutStoryElements(content: Pick<MotionContent, 'elements' | 'camera'>): Pick<MotionContent, 'elements' | 'camera'> {
  return {
    elements: content.elements.filter((element) => !element.id.startsWith(MOTION_STORY_PREFIX)),
    camera: content.camera.filter((key) => !key.id.startsWith(MOTION_STORY_PREFIX)),
  };
}

/** The map beats of every map shot an edit built, so the eras they name can be loaded before building again. */
export function editMapSteps(elements: MotionElement[]) {
  return elements.flatMap((element) =>
    element.parallax?.layout === 'map' ? ((element.parallax.scene as { content?: { story?: { steps?: MapStoryStep[] } } } | undefined)?.content?.story?.steps ?? []) : [],
  );
}

/** Era borders an edit already carries in its map shots, so they are not fetched again. */
export function editMapEras(elements: MotionElement[]): MapEra[] {
  const seen = new Map<string, MapEra>();
  for (const element of elements) {
    if (element.parallax?.layout !== 'map') continue;
    for (const era of ((element.parallax.scene as { content?: { eras?: MapEra[] } } | undefined)?.content?.eras ?? [])) seen.set(era.name.toLowerCase(), era);
  }
  return [...seen.values()];
}
