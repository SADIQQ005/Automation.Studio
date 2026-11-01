import type {
  AssetRef,
  CanvasSettings,
  MotionAnchor,
  MotionCameraKey,
  MotionContent,
  MotionElement,
  MotionEnter,
  MotionLoop,
  MotionTextStyle,
} from '../types';
import { anchorAt, anchorTo, newMotionElement } from './defaults';
import { elementBox, lastMotionSecond } from './animate';
import { findBuiltInIcon } from './icons';

/** Everything the story builds carries this prefix, so a rebuild replaces only its own work. */
export const MOTION_STORY_PREFIX = 'story-';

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
 *   0:00 image factory | center | pop | disc
 *   0:02 tag "Combustion era" | below factory
 *   0:04 image battery | right
 *   0:05 arrow factory -> battery
 *   0:07 label "High labour costs" | bottom left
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
  let scene = 0;
  let serial = 0;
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
      if (POSITIONS[key]) placement = { kind: 'at', x: POSITIONS[key][0] * W, y: POSITIONS[key][1] * H };
      else if (rel) {
        const side = rel[1] === 'under' ? 'below' : rel[1] === 'over' ? 'above' : rel[1] === 'left of' ? 'left' : rel[1] === 'right of' ? 'right' : (rel[1] as 'below' | 'above');
        placement = { kind: 'relative', to: rel[2], side };
      } else if (at2) {
        const x = Number(at2[1]);
        const y = Number(at2[3]);
        placement = { kind: 'at', x: at2[2] || x <= 100 ? (x / 100) * W : x, y: at2[4] || y <= 100 ? (y / 100) * H : y };
      } else if (size) sizeWidth = Number(size[2]);
      else if (height) sizeHeight = Number(height[1]);
      else if (over) enterSeconds = Number(over[1]);
      else if (zoomMatch) zoom = Number(zoomMatch[1]);
      else if (colorMatch) color = colorMatch[1].toUpperCase();
      else if (asMatch) alias = asMatch[1].trim();
      else if (iconMatch) iconName = iconMatch[1].trim();
      else if (curve) flags.add(`curve:${curve[1]}`);
      else if (ENTER_WORDS[key]) enter = ENTER_WORDS[key];
      else if (LOOP_WORDS[key] !== undefined) loop = LOOP_WORDS[key];
      else if (['disc', 'circle behind', 'glow', 'gray', 'grey', 'black and white', 'bw', 'keep', 'big', 'small', 'thin', 'bold', 'dashed', 'serif', 'sans', 'condensed', 'count', 'shadow', 'no blend', 'straight', 'dots', 'no head'].includes(key)) flags.add(key);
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
          if (element.textStyle === 'tag' || element.textStyle === 'label' || element.textStyle === 'caption') element.fill = color;
          else element.color = color;
        } else element.strokeColor = color;
      }
      drafts.push({ element, placement, scene, follows, sized: sizeWidth !== null });
      return element;
    };

    switch (command) {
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
      case 'label':
      case 'title':
      case 'heading':
      case 'text':
      case 'number':
      case 'caption': {
        const [first = '', second = ''] = quoted(rest);
        const style: MotionTextStyle =
          command === 'title' || command === 'heading' ? 'heading' : command === 'text' ? 'plain' : (command as MotionTextStyle);
        const big = flags.has('big');
        const small = flags.has('small');
        const sizes: Record<MotionTextStyle, number> = { tag: 40, label: 30, heading: 76, plain: 40, number: 96, caption: 32 };
        const fontSize = Math.round(sizes[style] * (big ? 1.4 : small ? 0.75 : 1));
        const element = newMotionElement('text', {
          id: id('text'),
          name: alias ?? first.slice(0, 40),
          text: first,
          subtext: second,
          textStyle: style,
          fontSize,
          fontWeight: style === 'plain' || style === 'caption' ? (style === 'caption' ? 700 : 500) : 700,
          uppercase: style === 'tag' || style === 'label',
          letterSpacing: style === 'tag' || style === 'label' ? 2 : style === 'heading' ? -1 : 0,
          font: flags.has('serif') || style === 'caption' || style === 'heading' ? 'serif' : flags.has('condensed') || style === 'tag' ? 'condensed' : 'sans',
          width: sizeWidth ?? (style === 'caption' ? 460 : style === 'heading' ? 1500 : 900),
          align: style === 'caption' ? 'left' : 'center',
          countUp: flags.has('count') || (style === 'number' && /\d/.test(first)),
        });
        push(timing(element, style === 'label' ? 'wipe' : style === 'number' ? 'fade' : style === 'heading' ? 'rise' : 'rise'), lastImage);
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
      case 'pin':
      case 'pins': {
        const texts = quoted(rest);
        const count = texts.length;
        const slotWidth = (W * 0.92) / Math.max(1, count);
        const longest = Math.max(1, ...texts.map((text) => text.length));
        // Long pins wrap onto two lines rather than shrinking out of sight.
        const pinSize = Math.round(Math.max(28, Math.min(38, (slotWidth - 70) / (longest * 0.66 + 0.84))));
        texts.forEach((text, index) => {
          const tagY = placement.kind === 'at' ? placement.y : H * 0.17;
          const lineX = count === 1 && placement.kind === 'at' ? placement.x - 200 : W * 0.04 + slotWidth * index + 18;
          const tagWidth = Math.min(slotWidth - 50, text.length * pinSize * 0.66 + pinSize * 0.84);
          const x = Math.round(lineX + 22 + tagWidth / 2);
          const start = at + index * 0.45;
          const tag = newMotionElement('text', {
            id: id('pin'),
            name: alias && count === 1 ? alias : text.slice(0, 40),
            text,
            textStyle: 'tag',
            font: 'condensed',
            fontSize: pinSize,
            fontWeight: 700,
            uppercase: true,
            letterSpacing: 2,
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
            fill: '#1E1C1A',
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
        const element = newMotionElement(isLine ? 'line' : 'arrow', {
          id: id(isLine ? 'line' : 'arrow'),
          name: alias ?? `${ends[0].trim()} to ${ends[1].trim()}`,
          from,
          to,
          arrowStyle: flags.has('dashed') ? 'dashed' : flags.has('thin') || isLine ? 'thin' : 'bold',
          strokeWidth: flags.has('thin') || isLine ? 4 : flags.has('dashed') ? 4 : 20,
          curve: flags.has('straight') ? 0 : curveFlag ? Number(curveFlag.slice(6)) : isLine ? 0 : 0.25,
          head: !isLine && !flags.has('no head'),
          dotStart: isLine && flags.has('dots'),
          dotEnd: isLine && flags.has('dots'),
        });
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
        problems.push(`${where}: "${command}" is not something the story knows. Try image, tag, label, title, text, number, caption, stat, pins, arrow, line, flow, focus, wide, hide or clear.`);
    }
  });

  layout(drafts, W, H);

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
  return { elements, camera: resolvedCamera, problems, lastSecond: Math.max(lastMotionSecond(elements), ...resolvedCamera.map((key) => key.at)) };
}

/** Places everything that was not given a position, scene by scene. */
function layout(drafts: Draft[], W: number, H: number) {
  const scenes = new Map<number, Draft[]>();
  for (const draft of drafts) scenes.set(draft.scene, [...(scenes.get(draft.scene) ?? []), draft]);

  for (const group of scenes.values()) {
    // Pictures without a spot share the width in a row.
    const autoImages = group.filter((draft) => draft.element.kind === 'image' && draft.placement.kind === 'auto');
    const count = autoImages.length;
    autoImages.forEach((draft, index) => {
      const element = draft.element;
      if (!draft.sized && count > 1) {
        const width = Math.min(element.width, (W * 0.84) / count - 40);
        element.height = Math.round(element.height * (width / element.width));
        element.width = Math.round(width);
      }
      element.x = Math.round((W / (count + 1)) * (index + 1));
      element.y = Math.round(H * 0.46);
    });

    // Stat cards fill a grid of up to three across.
    const stats = group.filter((draft) => draft.element.kind === 'stat' && draft.placement.kind === 'auto');
    const columns = Math.min(3, Math.max(1, stats.length));
    const rows = Math.ceil(stats.length / columns);
    stats.forEach((draft, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      const element = draft.element;
      if (!draft.sized) {
        element.width = Math.min(element.width, (W * 0.9) / columns - 30);
        element.height = Math.round(element.width * 0.48);
      }
      const gap = 30;
      const totalW = columns * element.width + (columns - 1) * gap;
      const totalH = rows * element.height + (rows - 1) * gap;
      element.x = Math.round((W - totalW) / 2 + element.width / 2 + column * (element.width + gap));
      element.y = Math.round((H - totalH) / 2 + element.height / 2 + row * (element.height + gap));
    });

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
      if (element.kind === 'image' || element.kind === 'stat') continue;
      if (element.kind === 'text') {
        const anchor = draft.follows ? drafts.find((entry) => entry.element.id === draft.follows)?.element : null;
        if (element.textStyle === 'heading') {
          element.x = W / 2;
          element.y = Math.round(H * 0.14);
        } else if (anchor && (element.textStyle === 'tag' || element.textStyle === 'label' || element.textStyle === 'caption' || element.textStyle === 'number')) {
          placeBeside(element, anchor, 'below');
        } else {
          element.x = W / 2;
          element.y = element.textStyle === 'plain' ? H / 2 : Math.round(H * 0.82);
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
      element.x = box.x1 + gap + halfW;
      element.y = (box.y0 + box.y1) / 2;
      break;
    case 'below':
    default:
      element.x = (box.x0 + box.x1) / 2;
      element.y = box.y1 + gap + halfH;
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
