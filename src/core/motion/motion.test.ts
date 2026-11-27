import { describe, expect, it } from 'vitest';
import { SAMPLE_MOTION_PROJECT, SAMPLE_SCREENSHOT_PROJECT } from '../project';
import { parseProject } from '../schema';
import type { AssetRef, MotionProject } from '../types';
import { defaultMotionContent, newMotionElement } from './defaults';
import {
  anchorPoint,
  arrowGeometry,
  cameraAt,
  displayText,
  elementBox,
  elementStateAt,
  flowGeometry,
  lastMotionSecond,
} from './animate';
import { MOTION_STORY_PREFIX, buildMotionStory, findAsset, withoutStoryElements } from './story';
import { colorDistance, detectBackground, whitenScreenshot } from '../screenshot/clean';
import { withScaledDuration } from '../utils';

const asset = (name: string, width = 600, height = 400): AssetRef => ({
  id: `asset-${name}`,
  kind: 'image',
  name,
  relativePath: `embedded/${name}`,
  mimeType: 'image/png',
  width,
  height,
  dataUrl: 'data:image/png;base64,',
  bytes: 1,
});
const assets = [asset('factory.png'), asset('Battery Pack.svg', 640, 460), asset('coins.jpg')];
const canvas = { width: 1920, height: 1080 };
const defaults = defaultMotionContent();

describe('motion element timing', () => {
  const element = newMotionElement('image', { enter: 'rise', enterAt: 1, enterDuration: 1, exit: 'fade', exitAt: 4, exitDuration: 0.5, loop: 'none' });

  it('is hidden before it enters and after it leaves', () => {
    expect(elementStateAt(element, 0.5, 10).hidden).toBe(true);
    expect(elementStateAt(element, 4.6, 10).hidden).toBe(true);
    expect(elementStateAt({ ...element, enabled: false }, 2, 10).hidden).toBe(true);
  });

  it('rises into place and fades out', () => {
    const entering = elementStateAt(element, 1.3, 10);
    expect(entering.dy).toBeGreaterThan(0);
    const settled = elementStateAt(element, 2.5, 10);
    expect(settled.dy).toBeCloseTo(0, 5);
    expect(settled.opacity).toBe(1);
    expect(elementStateAt(element, 4.25, 10).opacity).toBeLessThan(1);
  });

  it('draws lines, types text and counts numbers up', () => {
    const arrow = newMotionElement('arrow', { enterAt: 0, enterDuration: 1, easing: 'linear' });
    expect(elementStateAt(arrow, 0.5, 10).draw).toBeCloseTo(0.5, 5);
    const typed = newMotionElement('text', { enter: 'type', enterAt: 0, enterDuration: 1, text: 'Bureaucracy' });
    expect(displayText('Bureaucracy', elementStateAt(typed, 0.5, 10), false)).toBe('Burea');
    const counting = newMotionElement('stat', { enter: 'fade', enterAt: 0, enterDuration: 1, easing: 'linear', countUp: true });
    expect(displayText('4,200,000', elementStateAt(counting, 0.5, 10), true)).toBe('2,100,000');
    expect(displayText('63.5%', elementStateAt(counting, 2, 10), true)).toBe('63.5%');
  });

  it('pops with an overshoot and settles at full size', () => {
    const pop = newMotionElement('image', { enter: 'pop', enterAt: 0, enterDuration: 1, loop: 'none' });
    const scales = [0.5, 0.7, 0.85].map((t) => elementStateAt(pop, t, 10).scale);
    expect(Math.max(...scales)).toBeGreaterThan(1);
    expect(elementStateAt(pop, 2, 10).scale).toBe(1);
  });
});

describe('motion camera and geometry', () => {
  it('arrives at each camera key on its time and adds the slow push', () => {
    const content = { camera: [{ id: 'a', at: 3, x: 1500, y: 400, zoom: 2 }], cameraEasing: 'linear' as const, drift: 0 };
    expect(cameraAt(content, 1, 10)).toEqual({ x: 960, y: 540, zoom: 1 });
    const halfway = cameraAt(content, 2.4, 10);
    expect(halfway.x).toBeGreaterThan(960);
    expect(halfway.x).toBeLessThan(1500);
    expect(cameraAt(content, 3.5, 10)).toEqual({ x: 1500, y: 400, zoom: 2 });
    expect(cameraAt({ ...content, camera: [], drift: 0.1 }, 10, 10).zoom).toBeCloseTo(1.1, 5);
  });

  it('leaves and arrives at the facing edges of elements', () => {
    const left = newMotionElement('image', { id: 'l', x: 400, y: 540, width: 300, height: 200 });
    const right = newMotionElement('image', { id: 'r', x: 1500, y: 540, width: 300, height: 200 });
    const start = anchorPoint({ elementId: 'l', side: 'auto', x: 0, y: 0 }, [left, right], { x: 1500, y: 540 });
    expect(start.x).toBeGreaterThan(550);
    const arrow = arrowGeometry(newMotionElement('arrow', { from: { elementId: 'l', side: 'auto', x: 0, y: 0 }, to: { elementId: 'r', side: 'auto', x: 0, y: 0 } }), [left, right]);
    expect(arrow.end.x).toBeLessThan(1350);
    expect(arrow.head).toMatch(/^M/);
    const flow = flowGeometry(
      newMotionElement('flow', {
        sources: [
          { elementId: null, side: 'auto', x: 200, y: 300 },
          { elementId: null, side: 'auto', x: 200, y: 800 },
        ],
        to: { elementId: 'r', side: 'auto', x: 0, y: 0 },
      }),
      [left, right],
    );
    expect(flow.paths).toHaveLength(2);
    expect(flow.paths[0]).not.toBe(flow.paths[1]);
  });

  it('measures text boxes from their size and lines', () => {
    const box = elementBox(newMotionElement('text', { x: 960, y: 540, text: 'Two\nlines', fontSize: 40, textStyle: 'plain' }));
    expect(box.y1 - box.y0).toBeGreaterThan(90);
  });
});

describe('motion story', () => {
  it('finds uploaded pictures by name, ignoring case and extension', () => {
    expect(findAsset(assets, 'factory')?.id).toBe('asset-factory.png');
    expect(findAsset(assets, 'battery')?.id).toBe('asset-Battery Pack.svg');
    expect(findAsset(assets, 'BATTERY PACK')?.id).toBe('asset-Battery Pack.svg');
    expect(findAsset(assets, 'nuclear')).toBeNull();
  });

  it('builds pictures, words, arrows, flows, pins, stats and camera moves', () => {
    const story = [
      '0:00 style notes',
      '0:00 image factory | center | pop | disc',
      '0:01.5 tag "German industry" | below factory',
      '0:03 image battery | right',
      '0:04 arrow factory -> battery',
      '0:05 label "High costs" | at 20% 80%',
      '0:06 focus battery | zoom 1.4',
      '0:08 wide',
      '0:09 clear',
      '0:09.5 stat "4.2 MILLION" "Scientists" "EU" | icon coins',
      '0:10 stat "63.5%" "Debt"',
      '0:12-0:15 pins "Underinvestment" "Bureaucracy"',
      '0:13 flow coins -> battery',
    ].join('\n');
    const built = buildMotionStory(story, assets, canvas, defaults);
    expect(built.problems).toEqual(['Line 13: nothing called "coins" has been shown yet.']);
    const byName = (name: string) => built.elements.find((element) => element.name === name)!;
    const factory = byName('factory');
    expect(factory.assetId).toBe('asset-factory.png');
    expect(factory.enter).toBe('pop');
    expect(factory.disc).toBe(true);
    expect(factory.x).toBe(960);
    // Cleared at 9 seconds.
    expect(factory.exitAt).toBe(9);
    const tag = byName('German industry');
    expect(tag.y).toBeGreaterThan(factory.y);
    expect(tag.textStyle).toBe('highlight');
    const arrow = built.elements.find((element) => element.kind === 'arrow')!;
    expect(arrow.from.elementId).toBe(factory.id);
    expect(arrow.to.elementId).toBe(byName('Battery Pack').id);
    expect(arrow.enter).toBe('draw');
    expect(byName('High costs').x).toBe(384);
    const stats = built.elements.filter((element) => element.kind === 'stat');
    expect(stats).toHaveLength(2);
    expect(stats[0].iconAssetId).toBe('asset-coins.jpg');
    expect(stats[0].countUp).toBe(true);
    expect(stats[0].y).toBe(stats[1].y);
    const pins = built.elements.filter((element) => element.id.includes('pin-'));
    expect(pins).toHaveLength(2);
    expect(pins.every((pin) => pin.exitAt === 15)).toBe(true);
    expect(built.camera.find((key) => key.zoom === 1.4)?.x).toBe(byName('Battery Pack').x);
    expect(built.elements.every((element) => element.id.startsWith(MOTION_STORY_PREFIX))).toBe(true);
    expect(built.lastSecond).toBeGreaterThanOrEqual(15);
  });

  it('lays out pictures without a place in a row', () => {
    const built = buildMotionStory('0:00 image factory\n0:01 image battery\n0:02 image coins', assets, canvas, defaults);
    const xs = built.elements.map((element) => element.x);
    // Spread across the page right of the red margin (x 250).
    expect(xs).toEqual([668, 1085, 1503]);
  });

  it('explains what it cannot read', () => {
    const built = buildMotionStory('image factory\n0:01 juggle factory\n0:02 image unicorn\n0:03 image factory | sparkle', assets, canvas, defaults);
    expect(built.problems).toHaveLength(4);
    // A missing picture still appears, as a placeholder to fill in later.
    expect(built.elements.some((element) => element.name === 'unicorn' && element.assetId === null)).toBe(true);
  });

  it('keeps hand-made elements when the story is rebuilt', () => {
    const own = newMotionElement('text', { id: 'mine', text: 'Mine' });
    const built = buildMotionStory('0:00 image factory', assets, canvas, defaults);
    const kept = withoutStoryElements({ elements: [own, ...built.elements], camera: built.camera });
    expect(kept.elements.map((element) => element.id)).toEqual(['mine']);
    expect(lastMotionSecond(built.elements)).toBeGreaterThan(0);
  });
});

describe('motion and screenshot projects', () => {
  it('ship valid samples', () => {
    expect(SAMPLE_MOTION_PROJECT.compositionType).toBe('motion');
    expect((SAMPLE_MOTION_PROJECT as MotionProject).content.elements.length).toBeGreaterThan(10);
    expect(SAMPLE_SCREENSHOT_PROJECT.compositionType).toBe('screenshot');
  });

  it('fill in defaults for a bare element and never stretch timings', () => {
    const raw = JSON.parse(JSON.stringify(SAMPLE_MOTION_PROJECT));
    raw.content.elements = [{ id: 'x', kind: 'text', text: 'Hello' }];
    const result = parseProject(raw);
    if (!result.ok) throw new Error(result.problems.join('; '));
    const project = result.project as MotionProject;
    expect(project.content.elements[0].enter).toBe('fade');
    const longer = withScaledDuration(project, project.canvas.durationInFrames * 2) as MotionProject;
    expect(longer.content.elements[0].enterAt).toBe(project.content.elements[0].enterAt);
  });
});

describe('screenshot whitening', () => {
  const page = (width: number, height: number, background: [number, number, number]) => {
    const data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i += 1) {
      data.set([...background, 255], i * 4);
    }
    return data;
  };

  it('finds the page colour from the edges', () => {
    const data = page(40, 30, [243, 235, 221]);
    data.set([10, 10, 10, 255], (15 * 40 + 20) * 4);
    expect(detectBackground(data, 40, 30)).toBe('#F3EBDD');
  });

  it('turns the page white, keeps text dark and whitens pale boxes', () => {
    const width = 20;
    const height = 20;
    const data = page(width, height, [243, 235, 221]);
    const text = (5 * width + 5) * 4;
    const box = (10 * width + 10) * 4;
    data.set([30, 30, 30, 255], text);
    data.set([222, 232, 240, 255], box);
    const clean = { autoDetect: true, backgroundColor: '#FFFFFF', tolerance: 18, feather: 14, whitenLight: true, lightThreshold: 86, darkenText: 0.25, grayscale: false };
    const { background } = whitenScreenshot(data, width, height, clean);
    expect(background).toBe('#F3EBDD');
    expect([data[0], data[1], data[2]]).toEqual([255, 255, 255]);
    expect(data[text]).toBeLessThan(30);
    expect([data[box], data[box + 1], data[box + 2]]).toEqual([255, 255, 255]);
    // Without "pale boxes", a blue panel keeps its colour.
    const again = page(width, height, [243, 235, 221]);
    again.set([120, 160, 220, 255], box);
    whitenScreenshot(again, width, height, { ...clean, whitenLight: false });
    expect(again[box]).toBeLessThan(160);
  });

  it('measures colour distance from 0 to about 100', () => {
    expect(colorDistance([0, 0, 0], [0, 0, 0])).toBe(0);
    expect(colorDistance([0, 0, 0], [255, 255, 255])).toBeCloseTo(100, 0);
  });
});

describe('built-in icons', () => {
  it('draws every icon as an SVG in the given colours', async () => {
    const { BUILT_IN_ICONS, iconDataUrl } = await import('./icons');
    expect(BUILT_IN_ICONS.length).toBeGreaterThanOrEqual(30);
    for (const icon of BUILT_IN_ICONS) {
      const url = iconDataUrl(icon.id, { ink: '#111111', light: '#EEEEEE', mid: '#CCCCCC', accent: '#FF0000' });
      expect(url?.startsWith('data:image/svg+xml')).toBe(true);
      expect(decodeURIComponent(url!.split(',')[1])).toContain('#111111');
    }
  });

  it('finds icons by name, label and related words', async () => {
    const { findBuiltInIcon } = await import('./icons');
    expect(findBuiltInIcon('Factory')?.name).toBe('factory');
    expect(findBuiltInIcon('central bank')?.name).toBe('bank');
    expect(findBuiltInIcon('tariffs')?.name).toBe('shield');
    expect(findBuiltInIcon('EV')?.name).toBe('electric-car');
    expect(findBuiltInIcon('power plant')?.name).toBe('power-plant');
    expect(findBuiltInIcon('zeppelin')).toBeNull();
  });

  it('lets beats use icons without any uploads, preferring an upload with the same name', () => {
    const built = buildMotionStory('0:00 image bank\n0:01 image factory\n0:02 stat "3" "Banks" | icon government', [asset('factory.png')], canvas, defaults);
    expect(built.problems).toEqual([]);
    expect(built.elements[0].assetId).toBe('icon:bank');
    expect(built.elements[1].assetId).toBe('asset-factory.png');
    expect(built.elements[2].iconAssetId).toBe('icon:government');
  });
});

describe('Marginal Notes beats', () => {
  it('builds the page furniture: section, kicker, title, note and source in their places', () => {
    const built = buildMotionStory(
      '0:00 section 3\n0:00 kicker "Chapter three"\n0:00 title "Why factories are leaving *Germany*"\n0:01 image factory\n0:02 note "costs went up first"\n0:03 source "Destatis, 2025"',
      [],
      canvas,
      defaults,
    );
    expect(built.problems).toEqual([]);
    const [section, kicker, title, factory, note, source] = built.elements;
    expect(section.text).toBe('§3');
    expect(section.x).toBeLessThan(250);
    expect(kicker.textStyle).toBe('kicker');
    expect(kicker.y).toBeLessThan(title.y);
    expect(title.textStyle).toBe('heading');
    expect(title.align).toBe('left');
    expect(note.textStyle).toBe('note');
    expect(note.x + note.width / 2).toBeLessThanOrEqual(250);
    expect(note.y).toBe(factory.y);
    expect(source.text).toBe('Source: Destatis, 2025');
    expect(source.y).toBeGreaterThan(1000);
  });

  it('makes editorial arrows by default, and pen, route, brace and circle on request', () => {
    const built = buildMotionStory(
      '0:00 style notes\n0:00 image factory\n0:01 image battery\n0:02 arrow factory -> battery\n0:03 arrow battery -> factory | pen\n0:04 route factory -> battery\n0:05 brace factory, battery "both rose"\n0:06 circle battery',
      [],
      canvas,
      defaults,
    );
    expect(built.problems).toEqual([]);
    const styles = built.elements.filter((element) => element.kind === 'arrow' || element.kind === 'line').map((element) => element.arrowStyle);
    expect(styles).toEqual(['editorial', 'pen', 'route', 'brace']);
    const brace = built.elements.find((element) => element.arrowStyle === 'brace')!;
    const factory = built.elements[0];
    const battery = built.elements[1];
    expect(brace.from.x).toBeLessThan(factory.x);
    expect(brace.to.x).toBeGreaterThan(battery.x);
    expect(brace.from.y).toBeGreaterThan(factory.y + factory.height / 2);
    const note = built.elements.find((element) => element.text === 'both rose')!;
    expect(note.y).toBeGreaterThan(brace.from.y);
    const ring = built.elements.find((element) => element.shape === 'pen-circle')!;
    expect(ring.x).toBe(battery.x);
    expect(ring.width).toBeGreaterThan(battery.width);
  });

  it('numbers callouts and sets figures as ledger numbers that count up', () => {
    const built = buildMotionStory('0:00 style notes\n0:00 callout "One"\n0:01 callout "Two"\n0:02 number "€4.2 bn" "left in 2025"', [], canvas, defaults);
    expect(built.elements.map((element) => element.note)).toEqual(['1', '2', '']);
    expect(built.elements[1].y).toBeGreaterThan(built.elements[0].y);
    expect(built.elements[2].textStyle).toBe('ledger');
    expect(built.elements[2].countUp).toBe(true);
    expect(built.elements[2].subtext).toBe('left in 2025');
  });

  it('builds meters, flags and pulses with editorial defaults', () => {
    const built = buildMotionStory(
      '0:00 image factory\n0:01 meter "72%" "Renewables" | icon wind-turbine | segments 10\n0:02 gauge "63.5%" "Debt"\n0:03 flag US "United States" | round\n0:04 pulse factory | beacon | speed 1.4 | strength 2',
      [],
      canvas,
      defaults,
    );
    expect(built.problems).toEqual([]);
    const meter = built.elements.find((element) => element.kind === 'meter' && element.text === 'Renewables')!;
    expect(meter.meterStyle).toBe('bar');
    expect(meter.value).toBe(72);
    expect(meter.valueMax).toBe(100);
    expect(meter.valueSuffix).toBe('%');
    expect(meter.segments).toBe(10);
    expect(meter.subtext).toBe('');
    expect(meter.strokeWidth).toBe(22);
    expect(meter.iconAssetId).toBe('icon:wind-turbine');
    const gauge = built.elements.find((element) => element.kind === 'meter' && element.text === 'Debt')!;
    expect(gauge.meterStyle).toBe('ring');
    expect(gauge.value).toBe(63.5);
    expect(gauge.valueDecimals).toBe(1);
    const flag = built.elements.find((element) => element.kind === 'flag')!;
    expect(flag.flagCode).toBe('US');
    expect(flag.flagShape).toBe('round');
    expect(flag.text).toBe('United States');
    const pulse = built.elements.find((element) => element.kind === 'pulse')!;
    expect(pulse.pulseTarget).toBe(built.elements.find((element) => element.name === 'factory')!.id);
    expect(pulse.pulseStyle).toBe('beacon');
    expect(pulse.pulseSpeed).toBe(1.4);
    expect(pulse.pulseIntensity).toBe(2);
    // Meters join stat cards in the auto grid; flags share a row.
    expect(meter.y).toBe(gauge.y);
    expect(flag.y).toBeGreaterThan(meter.y);
  });

  it('keeps the older boxed looks on request', () => {
    const built = buildMotionStory('0:00 tag "Old" | box\n0:01 number "42" | box', [], canvas, defaults);
    expect(built.elements.map((element) => element.textStyle)).toEqual(['tag', 'number']);
  });
});

describe('pen marks', () => {
  it('draws the same marks for the same element every frame', async () => {
    const { penArrow, penCirclePath, highlighterPath, bracePath } = await import('./marks');
    const a = penArrow({ x: 0, y: 0 }, { x: 50, y: -40 }, { x: 100, y: 0 }, 6, 'arrow-1');
    const b = penArrow({ x: 0, y: 0 }, { x: 50, y: -40 }, { x: 100, y: 0 }, 6, 'arrow-1');
    expect(a.body).toBe(b.body);
    expect(a.hooks).toHaveLength(2);
    expect(penArrow({ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }, 6, 'x', false).hooks).toHaveLength(0);
    expect(penCirclePath(50, 50, 40, 20, 'c')).toBe(penCirclePath(50, 50, 40, 20, 'c'));
    expect(highlighterPath('h')).not.toBe(highlighterPath('i'));
    expect(bracePath({ x: 0, y: 0 }, { x: 200, y: 0 }, 20, -1)).toContain('100.0,40.0');
  });
});

describe('story options', () => {
  it('reads "over 0.4" as the entrance length, not a place', () => {
    const built = buildMotionStory('0:00 title "Hello" | at 50% 40% | over 0.4', [], canvas, defaults);
    expect(built.problems).toEqual([]);
    expect(built.elements[0].enterDuration).toBe(0.4);
    expect(built.elements[0].y).toBe(432);
  });

  it('makes words bold on request', () => {
    const built = buildMotionStory('0:00 text "HIGHER INTEREST RATE" | big | bold', [], canvas, defaults);
    expect(built.problems).toEqual([]);
    expect(built.elements[0].fontWeight).toBe(800);
    expect(built.elements[0].align).toBe('center');
  });
});

describe('balance scale beats', () => {
  it('builds a centred scale, fills its pans and tips it', async () => {
    const { findBuiltInIcon } = await import('./icons');
    const built = buildMotionStory(
      '0:00 balance worker bank | size 900 | center | as scale\n0:02.5 load scale\n0:06 tip scale right | over 1.4',
      [],
      canvas,
      defaults,
    );
    expect(built.problems).toEqual([]);
    const scale = built.elements[0];
    expect(scale.kind).toBe('balance');
    expect(scale.x).toBe(960);
    expect(scale.y).toBe(540);
    expect(scale.width).toBe(900);
    expect(scale.height).toBe(612);
    expect(scale.panLeft).toBe(findBuiltInIcon('worker')?.id);
    expect(scale.panRight).toBe(findBuiltInIcon('bank')?.id);
    expect(scale.pansLoadAt).toBe(2.5);
    expect(scale.tip).toBe(12);
    expect(scale.tipAt).toBe(6);
    expect(scale.tipSeconds).toBe(1.4);
    expect(built.lastSecond).toBeCloseTo(7.4);
  });

  it('tips the other way, or by given degrees', () => {
    const left = buildMotionStory('0:00 balance | as scale\n0:02 tip scale left', [], canvas, defaults);
    expect(left.problems).toEqual([]);
    expect(left.elements[0].tip).toBe(-12);
    const degrees = buildMotionStory('0:00 balance | as scale\n0:02 tip scale 7', [], canvas, defaults);
    expect(degrees.problems).toEqual([]);
    expect(degrees.elements[0].tip).toBe(7);
  });

  it('swaps a pan drawing part-way through', async () => {
    const { findBuiltInIcon } = await import('./icons');
    const built = buildMotionStory(
      '0:00 balance worker bank | as scale\n0:02 swap scale left money-bag\n0:02 tip scale right | over 1.2',
      [],
      canvas,
      defaults,
    );
    expect(built.problems).toEqual([]);
    const scale = built.elements[0];
    expect(scale.panLeft).toBe(findBuiltInIcon('money-bag')?.id);
    expect(scale.panRight).toBe(findBuiltInIcon('bank')?.id);
    expect(scale.panSwapSide).toBe('left');
    expect(scale.panSwapFrom).toBe(findBuiltInIcon('worker')?.id);
    expect(scale.panSwapAt).toBe(2);
    expect(scale.panSwapSeconds).toBe(0.6);
    expect(built.lastSecond).toBeCloseTo(3.2);
  });

  it('draws the flat illustrated character', async () => {
    const { findBuiltInIcon, iconMarkup } = await import('./icons');
    const icon = findBuiltInIcon('illustrated-man');
    expect(icon?.name).toBe('illustrated-man');
    const markup = iconMarkup(icon!.id, { ink: '#111111', light: '#EEEEEE', mid: '#CCCCCC', accent: '#FF0000' }) ?? '';
    expect(markup).toContain('#0E9D98');
    expect(markup).toContain('stroke-width="2.2"');
  });
});
