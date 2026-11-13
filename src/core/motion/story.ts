import type {
  AssetRef,
  BackgroundSettings,
  MotionItem,
  CanvasSettings,
  MotionAnchor,
  MotionCameraKey,
  MotionContent,
  MotionElement,
  MotionEnter,
  MotionLoop,
  MotionPalette,
  MotionTextStyle,
} from '../types';
import { anchorAt, anchorTo, newMotionElement } from './defaults';
import { elementBox, lastMotionSecond } from './animate';
import { findBuiltInIcon, isBuiltInIcon } from './icons';
import { findFlag } from '../infographic/flags';
import { findCountry } from '../map/data';
import { parseCounterTarget } from '../text/counter';

/** Everything the story builds carries this prefix, so a rebuild replaces only its own work. */
export const MOTION_STORY_PREFIX = 'story-';

const STORY_STYLE_PALETTES: Record<string, MotionPalette> = {
  'share-strips': { accent: '#D3133B', ink: '#39383A', muted: '#777276', onAccent: '#FFFFFF', card: '#F7F4EE', highlight: '#F2A7B5', pen: '#D3133B' },
  'human-statistic': { accent: '#E76A7C', ink: '#37383A', muted: '#77777A', onAccent: '#FFFFFF', card: '#F5F1E9', highlight: '#8CCDE0', pen: '#E76A7C' },
  'editorial-diagram': { accent: '#D9695D', ink: '#302E2B', muted: '#77716B', onAccent: '#FFFFFF', card: '#F7F4EE', highlight: '#E9C4A4', pen: '#D9695D' },
  'balance-comparison': { accent: '#C34E32', ink: '#313A43', muted: '#6F777C', onAccent: '#FFFFFF', card: '#F3EFE5', highlight: '#A8D7E5', pen: '#C34E32' },
  'people-count': { accent: '#E95545', ink: '#18233F', muted: '#686A6D', onAccent: '#FFFFFF', card: '#FFFFFF', highlight: '#E95545', pen: '#E95545' },
  'population-through-time': { accent: '#D94A36', ink: '#64534A', muted: '#6D675D', onAccent: '#FFFFFF', card: '#F7F0DF', highlight: '#E5A82F', pen: '#D94A36' },
  'pictogram-comparison': { accent: '#963A5B', ink: '#26252B', muted: '#686A6D', onAccent: '#FFFFFF', card: '#F6F4F1', highlight: '#5D9296', pen: '#963A5B' },
  'orbital-route': { accent: '#D90D36', ink: '#343536', muted: '#686A6D', onAccent: '#FFFFFF', card: '#F4F4EF', highlight: '#E89AAA', pen: '#D90D36' },
  'paired-stat-bubbles': { accent: '#E3133B', ink: '#292927', muted: '#686A6D', onAccent: '#FFFFFF', card: '#F1F1EB', highlight: '#CFD1CB', pen: '#E3133B' },
  // Clean explainer: flat tonal blues on warm grey paper, a red pen for marks, green ticks.
  clean: {
    accent: '#34457F',
    ink: '#1F2331',
    muted: '#8E949F',
    onAccent: '#FFFFFF',
    card: '#F7F4EE',
    highlight: '#E58A7E',
    pen: '#C7473A',
    look: 'clean',
    deep: '#22305E',
    tone: '#5A78BE',
    pale: '#C4D2EE',
    good: '#4E8C5E',
  },
};

/** Style names that also mean "clean". */
const STYLE_ALIASES: Record<string, string> = { explainer: 'clean', 'clean-explainer': 'clean', realistic: 'clean' };

/** The page a style sets: clean uses warm grey paper with a faint grid at the edges and a soft light in the middle. */
const STORY_STYLE_BACKGROUNDS: Record<string, Partial<BackgroundSettings>> = {
  clean: { color: '#EAE6DD', glow: 48, vignette: 22, grid: 16, ruled: 0, texture: 3 },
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
const personHeight = (width: number, hasDates: boolean) => Math.round(width * 1.25 + width * 0.36 + (hasDates ? width * 0.27 : 0));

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
  | { kind: 'relative'; to: string; side: 'below' | 'above' | 'left' | 'right' };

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
export function buildMotionStory(
  script: string,
  assets: AssetRef[],
  canvas: Pick<CanvasSettings, 'width' | 'height'>,
  defaults: Pick<MotionContent, 'storyEnter' | 'storyEnterSeconds'>,
): MotionStoryResult {
  const W = canvas.width;
  const H = canvas.height;
  const problems: string[] = [];
  const drafts: Draft[] = [];
  const camera: MotionCameraKey[] = [];
  let palette: MotionPalette | null = null;
  let background: Partial<BackgroundSettings> | null = null;
  const missingPictures: string[] = [];
  let scene = 0;
  let serial = 0;
  let callouts = 0;
  /** Things placed around others (braces, circles), settled once everything has a spot. */
  const fixups: (() => void)[] = [];
  let lastImage: string | null = null;
  const id = (kind: string) => `${MOTION_STORY_PREFIX}${kind}-${(serial += 1)}`;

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
    const command = commandMatch ? commandMatch[1].toLowerCase() : '';
    const rest = commandMatch ? commandMatch[2].trim() : '';

    // Options shared by everything.
    let placement: Placement = { kind: 'auto' };
    let enter: MotionEnter | null = null;
    let enterSeconds: number | null = null;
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
    let carried: string | null = null;
    let stagger: number | null = null;
    const flags = new Set<string>();
    for (const option of optionParts) {
      const key = option.toLowerCase().replace(/\s+/g, ' ').trim();
      if (!key) continue;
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
      const pictureMatch = /^(?:image|photo|picture)\s+["“]?(.+?)["”]?$/i.exec(option.trim());
      const carryMatch = /^carry(?:ing)?\s+["“]?(.+?)["”]?$/i.exec(option.trim());
      const staggerMatch = /^(?:stagger|every)\s+(\d+(?:\.\d+)?)s?$/.exec(key);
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
      else if (carryMatch) carried = carryMatch[1].trim();
      else if (staggerMatch) stagger = Number(staggerMatch[1]);
      else if (ENTER_WORDS[key]) enter = ENTER_WORDS[key];
      else if (LOOP_WORDS[key] !== undefined) loop = LOOP_WORDS[key];
      else if (['disc', 'circle behind', 'glow', 'gray', 'grey', 'black and white', 'bw', 'keep', 'big', 'huge', 'giant', 'small', 'thin', 'bold', 'dashed', 'serif', 'sans', 'condensed', 'count', 'shadow', 'no blend', 'straight', 'dots', 'no head', 'box', 'pen', 'editorial', 'route', 'ring', 'bar', 'beacon', 'round', 'pole', 'no value', 'still', 'rail', 'no name'].includes(key)) flags.add(key);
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

    switch (command) {
      case 'style': {
        const typed = rest.toLowerCase().replace(/^['"]|['"]$/g, '').trim();
        const styleName = STYLE_ALIASES[typed] ?? typed;
        const stylePalette = STORY_STYLE_PALETTES[styleName];
        if (stylePalette) {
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
      case 'tag':
      case 'highlight':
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
        const clean = palette?.look === 'clean';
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
          font: flags.has('serif') ? 'serif' : flags.has('condensed') || style === 'tag' || style === 'number' ? 'condensed' : 'sans',
          width: sizeWidth ?? Math.round(Math.min(W * 0.92, (TEXT_WIDTHS[style] ?? 900) * Math.max(1, scaleBy / 1.4))),
          // Poster-sized words sit centred on their spot.
          align: scaleBy >= 2.2 ? 'center' : TEXT_ALIGN[style] ?? 'center',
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
        if (placement.kind === 'relative' && (placement.side === 'above' || placement.side === 'below')) {
          const target = byName(placement.to);
          if (target) {
            const stem = newMotionElement('line', {
              id: id('stem'),
              name: `${element.name} stem`,
              // Anchors keep a small gap from what they touch; a stem cancels it so it joins box and drawing.
              from: { ...anchorTo(element.id, placement.side === 'above' ? 'bottom' : 'top'), y: placement.side === 'above' ? -18 : 18 },
              to: {
                ...anchorTo(target.element.id, placement.side === 'above' ? 'top' : 'bottom'),
                // Reach the drawing itself, not the empty margin around a built-in icon.
                y: (placement.side === 'above' ? 1 : -1) * (18 + (isBuiltInIcon(target.element.assetId ?? '') ? target.element.height * 0.09 : 0)),
              },
              arrowStyle: 'thin',
              strokeWidth: 3,
              strokeColor: palette?.accent ?? null,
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
          }
        }
        break;
      }
      case 'typed':
      case 'type':
      case 'typewriter':
      case 'mono': {
        // Typewritten words, typed out as they are said.
        const [first = ''] = quoted(rest);
        const fontSize = Math.round(TEXT_SIZES.mono * (flags.has('big') ? 1.3 : flags.has('small') ? 0.8 : 1));
        const perLine = Math.max(10, Math.floor((sizeWidth ?? 640) / (fontSize * 0.6)));
        const text = wrapWords(first, perLine);
        const element = newMotionElement('text', {
          id: id('typed'),
          name: alias ?? first.slice(0, 40),
          text,
          textStyle: 'mono',
          font: 'mono',
          fontSize,
          fontWeight: 600,
          width: sizeWidth ?? Math.round(Math.max(...text.split('\n').map((line) => line.length)) * fontSize * 0.62 + fontSize),
          align: 'center',
        });
        const typeSeconds = Math.max(0.6, Math.min(2.4, first.length * 0.04));
        timing(element, 'type');
        if (enterSeconds === null) element.enterDuration = typeSeconds;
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
          fill: palette?.accent ?? null,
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
      case 'people': {
        // A portrait card: photo, name and the dates in office. The photo is asked for by name.
        const [name = '', dates = ''] = quoted(rest);
        const wanted = pictureName ?? name;
        const asset = findAsset(assets, wanted);
        if (!asset) {
          missingPictures.push(wanted);
          problems.push(`${where}: needs a picture of ${wanted}. Upload one named "${wanted}"; a grey placeholder shows until then.`);
        }
        const width = sizeWidth ?? 300;
        const element = newMotionElement('person', {
          id: id('person'),
          name: alias ?? name,
          text: name,
          subtext: dates,
          assetId: asset?.id ?? null,
          width,
          height: personHeight(width, Boolean(dates)),
        });
        push(timing(element, 'rise'));
        lastImage = element.id;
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
        const cleanArrow = palette?.look === 'clean' && arrowStyle === 'editorial';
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
        camera.push({ id: id('cam'), at: at + 1.2, x: W / 2, y: H / 2, zoom: 1 });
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
      case 'clear':
      case 'next': {
        for (const draft of drafts) {
          if (draft.element.exitAt === null || draft.element.exitAt > at) {
            if (draft.element.enterAt < at) draft.element.exitAt = at;
          }
        }
        scene += 1;
        lastImage = null;
        camera.push({ id: id('cam'), at: at + 0.6, x: W / 2, y: H / 2, zoom: 1 });
        break;
      }
      default:
        problems.push(`${where}: "${command}" is not something the story knows. Try style, image, title, kicker, section, tag, label, note, number, callout, caption, source, stat, meter, gauge, flag, pulse, pins, arrow, route, line, brace, circle, flow, focus, wide, hide or clear; and for the clean look box, typed, chip, country, branches, fill, check, strike, person, cross, dim, chain, add or link.`);
    }
  });

  layout(drafts, W, H);
  for (const fixup of fixups) fixup();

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

  const elements = drafts.map((draft) => draft.element);
  return { elements, camera: resolvedCamera, problems, palette, background, missingPictures, lastSecond: Math.max(lastMotionSecond(elements), ...resolvedCamera.map((key) => key.at)) };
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

    for (const draft of group) {
      const element = draft.element;
      if (draft.placement.kind === 'at') {
        if (element.kind !== 'arrow' && element.kind !== 'flow' && element.kind !== 'line') {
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
      if (element.kind === 'country' || element.kind === 'chain' || element.kind === 'branches') {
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
            if (anchor) placeBeside(element, anchor, 'below');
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
function lookUp(drafts: Draft[], name: string): Draft | null {
  const key = normalizeName(name);
  if (!key) return null;
  const ordered = [...drafts].reverse().sort((a, b) => Number(isConnector(a.element)) - Number(isConnector(b.element)));
  return (
    ordered.find((draft) => normalizeName(draft.element.name) === key) ??
    ordered.find((draft) => normalizeName(draft.element.name).startsWith(key)) ??
    ordered.find((draft) => normalizeName(draft.element.name).includes(key)) ??
    null
  );
}

const isConnector = (element: MotionElement) => element.kind === 'arrow' || element.kind === 'flow' || element.kind === 'line';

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
      element.y = box.y1 + gap + halfH;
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
