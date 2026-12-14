import { describe, expect, it } from 'vitest';
import type { AssetRef, MapContent } from '../types';
import { parseMap } from '../schema';
import { defaultMapContent } from './defaults';
import {
  assetReport,
  badgeAsset,
  badgeFlag,
  coverRect,
  cutOutPlainBackground,
  flagIso,
  badgeCorners,
  badgeInitials,
  editDistance,
  matchAsset,
  newBadge,
  normalizeSlug,
  parseAssetName,
  unassignedAssets,
  watermarkAsset,
} from './badges';
import { buildMapStory, parseStoryScript, storyScriptFromSteps } from './story';
import { validateMap } from './validate';

const canvas = { width: 1920, height: 1080, fps: 30, durationInFrames: 900 };
const place = { label: 'Pyongyang', lon: 125.75, lat: 39.02 };

let counter = 0;
const asset = (name: string): AssetRef => {
  counter += 1;
  return { id: `a${counter}`, kind: 'image', name, relativePath: `embedded/${name}`, mimeType: 'image/png', width: 10, height: 10, dataUrl: 'data:image/png;base64,AA', bytes: 4 };
};

const withBadges = (...badges: ReturnType<typeof newBadge>[]): MapContent => ({ ...defaultMapContent(), badges });

describe('asset names', () => {
  it('reads kind, name, year and take from an upload name', () => {
    expect(parseAssetName('portrait__kim-il-sung.jpg')).toEqual({ kind: 'portrait', slug: 'kim-il-sung', year: null, version: 1 });
    expect(parseAssetName('portrait__kim-il-sung@1994--v2.jpg')).toEqual({ kind: 'portrait', slug: 'kim-il-sung', year: '1994', version: 2 });
    expect(parseAssetName('org__united-nations.png').kind).toBe('org');
    expect(parseAssetName('footage__supreme-peoples-assembly-1998.mp4')).toMatchObject({ kind: 'footage', slug: 'supreme-peoples-assembly-1998' });
    expect(parseAssetName('logo__channel.png').kind).toBe('logo');
  });

  it('normalises spaces, case, underscores and accents', () => {
    expect(parseAssetName('Kim Il Sung.jpg')).toMatchObject({ kind: null, slug: 'kim-il-sung' });
    expect(normalizeSlug('Kim_Il  Sung')).toBe('kim-il-sung');
    expect(normalizeSlug('São Tomé')).toBe('sao-tome');
    expect(normalizeSlug('kim-il-sung@1994')).toBe('kim-il-sung@1994');
  });

  it('measures how far two names are apart', () => {
    expect(editDistance('kim-il-sung', 'kim-ilsung')).toBe(1);
    expect(editDistance('kim-jong-un', 'kim-il-sung')).toBeGreaterThan(2);
  });
});

describe('matching uploads to badges', () => {
  it('fills a badge from an upload with the same kind and name', () => {
    const content = withBadges(newBadge('portrait', 'kim-il-sung', place));
    const photo = asset('portrait__kim-il-sung.jpg');
    expect(matchAsset('portrait', 'kim-il-sung', [asset('org__kim-il-sung.png'), photo], content)?.id).toBe(photo.id);
  });

  it('takes an upload with no kind when only one kind asks for that name', () => {
    const content = withBadges(newBadge('portrait', 'kim-il-sung', place));
    const photo = asset('Kim Il Sung.jpg');
    expect(matchAsset('portrait', 'kim-il-sung', [photo], content)?.id).toBe(photo.id);
    const both = withBadges(newBadge('portrait', 'kim-il-sung', place), newBadge('org', 'kim-il-sung', place));
    expect(matchAsset('portrait', 'kim-il-sung', [photo], both)).toBeNull();
  });

  it('prefers the newest upload and the highest take', () => {
    const content = withBadges(newBadge('portrait', 'kim-jong-un', place));
    const first = asset('portrait__kim-jong-un.jpg');
    const second = asset('portrait__kim-jong-un.jpg');
    expect(matchAsset('portrait', 'kim-jong-un', [first, second], content)?.id).toBe(second.id);
    const take2 = asset('portrait__kim-jong-un--v2.jpg');
    expect(matchAsset('portrait', 'kim-jong-un', [take2, first], content)?.id).toBe(take2.id);
  });

  it('gives a dated request the photo from that year, falling back to an undated one', () => {
    const content = withBadges(newBadge('portrait', 'kim-il-sung@1994', place));
    const plain = asset('portrait__kim-il-sung.jpg');
    const dated = asset('portrait__kim-il-sung@1994.jpg');
    expect(matchAsset('portrait', 'kim-il-sung@1994', [dated, plain], content)?.id).toBe(dated.id);
    expect(matchAsset('portrait', 'kim-il-sung@1994', [plain], content)?.id).toBe(plain.id);
    expect(matchAsset('portrait', 'kim-il-sung', [dated], content)?.id).toBe(dated.id);
  });

  it('uses aliases, and only suggests near misses', () => {
    const typo = asset('portrait__kim-ilsung.jpg');
    const content = { ...withBadges(newBadge('portrait', 'kim-il-sung', place)) };
    const report = assetReport([typo], content);
    expect(report[0].asset).toBeNull();
    expect(report[0].suggestion?.id).toBe(typo.id);
    const aliased = { ...content, assetAliases: { 'kim-il-sung': ['kim-ilsung'] } };
    expect(assetReport([typo], aliased)[0].asset?.id).toBe(typo.id);
  });

  it('lists uploads nothing asks for, but not the logo or the relief image', () => {
    const content = withBadges(newBadge('portrait', 'kim-il-sung', place));
    const used = asset('portrait__kim-il-sung.jpg');
    const stray = asset('portrait__bush.jpg');
    const logo = asset('logo__channel.png');
    const relief = asset('relief.jpg');
    const left = unassignedAssets([used, stray, logo, relief], { ...content, style: { ...content.style, reliefAssetId: relief.id } });
    expect(left.map((entry) => entry.id)).toEqual([stray.id]);
    expect(watermarkAsset([used, logo], { assetId: null })?.id).toBe(logo.id);
  });

  it('lets a pinned upload win over the name', () => {
    const pinned = asset('anything.png');
    const badge = { ...newBadge('portrait', 'kim-il-sung', place), assetId: pinned.id };
    expect(badgeAsset(badge, [asset('portrait__kim-il-sung.jpg'), pinned], withBadges(badge))?.id).toBe(pinned.id);
  });
});

describe('badge shape', () => {
  it('has a point at the top and the asked number of sides', () => {
    const hex = badgeCorners(100, 6);
    expect(hex).toHaveLength(6);
    expect(hex[0][0]).toBeCloseTo(0);
    expect(hex[0][1]).toBeCloseTo(-50);
    expect(badgeCorners(100, 7)).toHaveLength(7);
    const square = badgeCorners(100, 4);
    expect(square).toHaveLength(4);
    expect(square[0][1]).toBeCloseTo(square[1][1]);
  });

  it('shows initials while waiting for a picture', () => {
    expect(badgeInitials({ label: 'KIM IL SUNG', slug: 'kim-il-sung' })).toBe('KIS');
    expect(badgeInitials({ label: '', slug: 'united-nations' })).toBe('UN');
  });
});

const SCRIPT = `0:00 North Korea | [FLAG:north-korea] "NORTH KOREA" | plate "NORTH KOREA"
0:05 Pyongyang | [PORTRAIT:kim-il-sung] "KIM IL SUNG" | [PORTRAIT:kim-jong-un] "KIM JONG UN" at 41.8, 129.8
0:10 Pyongyang | keep camera | [ORG:united-nations] "UNITED NATION" at 39.5, 133 side b | link kim-il-sung -> united-nations | site "YONGBYON" at 39.8, 125.75
0:14 Pyongyang | keep camera | [PORTRAIT:george-bush] "GEORGE BUSH" at 37.5, 132 side b | dashed kim-il-sung -> george-bush | [ICON:oil-barrel] at 38.5, 125 | burst`;

describe('beat script tags', () => {
  it('reads badges, links, sites, pulses and plates', () => {
    const { steps, problems } = parseStoryScript(SCRIPT);
    expect(problems).toEqual([]);
    expect(steps[0].badges?.[0]).toMatchObject({ kind: 'flag', slug: 'north-korea', label: 'NORTH KOREA', at: null });
    expect(steps[0].plate).toBe('NORTH KOREA');
    expect(steps[1].badges).toHaveLength(2);
    expect(steps[1].badges?.[1].place).toMatchObject({ lat: 41.8, lon: 129.8 });
    expect(steps[2].badges?.[0]).toMatchObject({ kind: 'org', side: 'b' });
    expect(steps[2].links).toEqual([{ from: 'kim-il-sung', to: 'united-nations', dash: 'solid' }]);
    expect(steps[2].site).toMatchObject({ label: 'YONGBYON', place: { lat: 39.8, lon: 125.75 } });
    expect(steps[3].links?.[0].dash).toBe('dashed');
    expect(steps[3].pulse).toBe('burst');
  });

  it('accepts plain spellings and an entrance word', () => {
    const { steps, problems } = parseStoryScript('0:00 China | portrait xi-jinping "XI JINPING" flip | badge icon factory');
    expect(problems).toEqual([]);
    expect(steps[0].badges?.[0]).toMatchObject({ kind: 'portrait', slug: 'xi-jinping', entrance: 'flip' });
    expect(steps[0].badges?.[1]).toMatchObject({ kind: 'icon', slug: 'factory' });
  });

  it('says where footage goes and flags unknown kinds', () => {
    const { problems } = parseStoryScript('0:00 China | [FOOTAGE:assembly-1998] | [CAR:volvo]');
    expect(problems.some((problem) => problem.includes('Vintage Film'))).toBe(true);
    expect(problems.some((problem) => problem.includes('not a badge kind'))).toBe(true);
  });

  it('writes the tags back out so the text and the list stay the same', () => {
    const { steps, headlines } = parseStoryScript(SCRIPT);
    const again = parseStoryScript(storyScriptFromSteps(steps, headlines));
    expect(again.problems).toEqual([]);
    expect(again.steps.map((step) => step.badges)).toEqual(steps.map((step) => step.badges));
    expect(again.steps.map((step) => step.links)).toEqual(steps.map((step) => step.links));
    expect(again.steps[2].site).toEqual(steps[2].site);
  });

  it('survives a save and reload', () => {
    const { steps } = parseStoryScript(SCRIPT);
    const parsed = parseMap({ content: { ...defaultMapContent(), story: { ...defaultMapContent().story, steps } }, animation: {} });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.content.story.steps[1].badges).toHaveLength(2);
  });
});

describe('building badges from the story', () => {
  const build = () => {
    const { steps } = parseStoryScript(SCRIPT);
    const content = defaultMapContent();
    return buildMapStory(content, canvas, { ...content.story!, steps });
  };

  it('makes badges, links, a site, a pulse and a plate', () => {
    const built = build();
    const badges = built.content.badges ?? [];
    expect(badges.map((badge) => badge.slug)).toEqual(['north-korea', 'kim-il-sung', 'kim-jong-un', 'united-nations', 'george-bush', 'oil-barrel']);
    expect(badges.find((badge) => badge.slug === 'north-korea')?.builtIn).toBe('KP');
    expect(badges.find((badge) => badge.slug === 'oil-barrel')?.builtIn).toBe('icon:oil-barrel');
    const connectors = built.content.connectors ?? [];
    expect(connectors.map((connector) => connector.dash)).toEqual(['solid', 'dashed']);
    expect(built.warnings.filter((warning) => warning.includes('link'))).toEqual([]);
    expect(built.content.markers.some((marker) => marker.shape === 'star' && marker.place.label === 'YONGBYON')).toBe(true);
    expect(built.content.markers.some((marker) => marker.pulseStyle === 'burst')).toBe(true);
    expect(built.content.markers.some((marker) => marker.shape === 'none' && marker.label.backgroundColor === '#26272A')).toBe(true);
  });

  it('puts the second side in its own colour and stands flags as white-edged squares', () => {
    const badges = build().content.badges ?? [];
    const kim = badges.find((badge) => badge.slug === 'kim-il-sung')!;
    const bush = badges.find((badge) => badge.slug === 'george-bush')!;
    const flag = badges.find((badge) => badge.slug === 'north-korea')!;
    expect(kim.side).toBe('a');
    expect(bush.side).toBe('b');
    expect(kim.rimColor).not.toBe(bush.rimColor);
    expect(flag.rimColor).toBe('#FFFFFF');
    expect(flag.sides).toBe(4);
    expect(kim.sides).toBe(6);
  });

  it('draws a link only after both of its badges are in', () => {
    const built = build();
    const badges = built.content.badges ?? [];
    for (const connector of built.content.connectors ?? []) {
      const ends = badges.filter((badge) => badge.id === connector.from || badge.id === connector.to);
      expect(ends).toHaveLength(2);
      for (const end of ends) expect(connector.timing.startFrame).toBeGreaterThanOrEqual(end.timing.startFrame + end.timing.durationInFrames);
    }
  });

  it('moves each beat differently from the one before', () => {
    const badges = build().content.badges ?? [];
    const byBeat = new Map<string, string>();
    for (const badge of badges) byBeat.set(badge.id.split('-').slice(0, 3).join('-'), badge.entrance);
    const entrances = [...byBeat.values()];
    for (let i = 1; i < entrances.length; i += 1) expect(entrances[i]).not.toBe(entrances[i - 1]);
  });

  it('stands two badges on the same place side by side', () => {
    const { steps } = parseStoryScript('0:00 Pyongyang | [PORTRAIT:a] | [PORTRAIT:b]');
    const content = defaultMapContent();
    const badges = buildMapStory(content, canvas, { ...content.story!, steps }).content.badges ?? [];
    expect(badges).toHaveLength(2);
    expect(badges[0].offsetX).toBeLessThan(0);
    expect(badges[1].offsetX).toBeGreaterThan(0);
  });

  it('warns about missing pictures but still renders', () => {
    const built = build();
    const content = { ...defaultMapContent(), ...built.content };
    const issues = validateMap({ content, animation: { intro: { startFrame: 0, durationInFrames: 0, easing: 'linear' }, text: { startFrame: 0, durationInFrames: 0, easing: 'linear' } }, canvas, assets: [] });
    expect(issues.some((issue) => issue.severity === 'error')).toBe(false);
    const missing = issues.find((issue) => issue.code === 'missing-badge-assets');
    expect(missing?.message).toContain('portrait__kim-il-sung');
    // Flags and icons with a built-in drawing are not counted as missing.
    expect(missing?.message.includes('flag__north-korea')).toBe(false);
  });

  it('rebuilding replaces only the story badges', () => {
    const built = build();
    const handMade = newBadge('portrait', 'hand-made', place);
    const content = { ...defaultMapContent(), ...built.content, badges: [...(built.content.badges ?? []), handMade] };
    const again = buildMapStory(content, canvas, { ...content.story!, steps: parseStoryScript(SCRIPT).steps, replaceAll: false });
    expect((again.content.badges ?? []).filter((badge) => badge.slug === 'hand-made')).toHaveLength(1);
    expect((again.content.badges ?? []).filter((badge) => badge.slug === 'kim-il-sung')).toHaveLength(1);
  });
});

describe('a flag standing in for a missing picture', () => {
  it('takes the country the badge stands in when the story builds it', () => {
    const { steps } = parseStoryScript('0:00 Pyongyang | [PORTRAIT:kim-jong-un] "KIM JONG UN" | [PORTRAIT:bill-clinton] at 38.9, -77.03');
    const content = defaultMapContent();
    const badges = buildMapStory(content, canvas, { ...content.story!, steps }).content.badges ?? [];
    expect(badges[0].country).toBe('KP');
    expect(badges[1].country).toBe('US');
  });

  it('does not hand the beat country to the other side out at sea', () => {
    const { steps } = parseStoryScript('0:00 North Korea | [ORG:iaea] "IAEA" at 40.6, 132.6 side b | [PORTRAIT:kim-il-sung] at 40.6, 132.6');
    const content = defaultMapContent();
    const badges = buildMapStory(content, canvas, { ...content.story!, steps }).content.badges ?? [];
    expect(badges[0].country).toBeNull();
    expect(badges[1].country).toBe('KP');
  });

  it('can be named on the badge, and is written back out', () => {
    const { steps, problems } = parseStoryScript('0:00 Pyongyang | [PORTRAIT:george-bush] "GEORGE BUSH" at 38.3, 131.4 flag us side b');
    expect(problems).toEqual([]);
    expect(steps[0].badges?.[0]).toMatchObject({ country: 'US', side: 'b' });
    expect(storyScriptFromSteps(steps)).toContain('flag us');
  });

  it('shows the built-in flag, or an uploaded flag__ picture first', () => {
    const badge = { ...newBadge('portrait', 'kim-jong-un', place), country: 'KP' };
    const content = withBadges(badge);
    expect(badgeFlag(badge, [], content)).toEqual({ asset: null, iso2: 'KP' });
    const upload = asset('flag__north-korea.png');
    expect(badgeFlag(badge, [upload], content)?.asset?.id).toBe(upload.id);
    expect(badgeFlag({ ...badge, flagFallback: false }, [], content)).toBeNull();
  });

  it('uses an uploaded flag for a country the built-in set does not have', () => {
    const badge = { ...newBadge('portrait', 'someone', place), country: 'myanmar' };
    expect(badgeFlag(badge, [], withBadges(badge))).toBeNull();
    const upload = asset('flag__myanmar.png');
    expect(badgeFlag(badge, [upload], withBadges(badge))?.asset?.id).toBe(upload.id);
  });

  it('only matches flag names exactly', () => {
    expect(flagIso('KP')).toBe('KP');
    expect(flagIso('north-korea')).toBe('KP');
    expect(flagIso('n')).toBeNull();
  });
});

describe('framing a picture in the badge', () => {
  const covers = (rect: { x: number; y: number; width: number; height: number }, box: number) =>
    rect.x <= -box / 2 + 1e-6 && rect.y <= -box / 2 + 1e-6 && rect.x + rect.width >= box / 2 - 1e-6 && rect.y + rect.height >= box / 2 - 1e-6;

  it('always covers the badge, whatever the picture shape, zoom or focus', () => {
    for (const [w, h] of [[4000, 1000], [600, 2400], [300, 300]]) {
      for (const framing of [{ x: 0, y: 0, zoom: 1 }, { x: 1, y: 1, zoom: 1 }, { x: 0.5, y: 0.3, zoom: 3 }]) {
        expect(covers(coverRect(160, w, h, framing), 160)).toBe(true);
      }
    }
  });

  it('keeps the framing point in the middle when there is room', () => {
    const rect = coverRect(100, 1000, 1000, { x: 0.5, y: 0.3, zoom: 3 });
    expect(rect.width).toBeCloseTo(300);
    expect(rect.x + rect.width * 0.5).toBeCloseTo(0);
    expect(rect.y + rect.height * 0.3).toBeCloseTo(0);
  });

  it('fills the badge with the short side of a wide photo', () => {
    const rect = coverRect(100, 1600, 900, { x: 0.5, y: 0.5, zoom: 1 });
    expect(rect.height).toBeCloseTo(100);
    expect(rect.width).toBeCloseTo(1600 / 9);
  });
});

describe('cutting out a plain background', () => {
  const picture = (busy: boolean) => {
    const width = 60;
    const height = 60;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 4;
        const inHead = (x - 30) ** 2 + (y - 22) ** 2 < 100;
        const inBody = y > 34 && Math.abs(x - 30) < 18;
        const collar = y > 38 && y < 46 && Math.abs(x - 30) < 3;
        let colour = busy ? [(x * 37) % 255, (y * 53) % 255, ((x + y) * 29) % 255] : [200, 200, 200];
        if (inHead) colour = [225, 190, 160];
        if (inBody) colour = [30, 30, 40];
        // A collar the same grey as the wall, inside the figure.
        if (collar) colour = [200, 200, 200];
        data.set([...colour, 255], i);
      }
    }
    return { data, width, height };
  };
  const alphaAt = (data: Uint8ClampedArray, width: number, x: number, y: number) => data[(y * width + x) * 4 + 3];

  it('clears the backdrop but keeps the figure, even where it matches the backdrop', () => {
    const { data, width, height } = picture(false);
    expect(cutOutPlainBackground(data, width, height)).toBe(true);
    expect(alphaAt(data, width, 2, 2)).toBe(0);
    expect(alphaAt(data, width, 30, 22)).toBe(255);
    expect(alphaAt(data, width, 30, 50)).toBe(255);
    expect(alphaAt(data, width, 30, 42)).toBe(255);
  });

  it('leaves a busy background alone', () => {
    const { data, width, height } = picture(true);
    expect(cutOutPlainBackground(data, width, height)).toBe(false);
    expect(alphaAt(data, width, 2, 2)).toBe(255);
  });
});

describe('badge sizes', () => {
  it('reads size words and percentages on a badge, and writes them back', () => {
    const { steps, problems } = parseStoryScript('0:00 Pyongyang | [PORTRAIT:a] small | [ORG:b] size 80% | [FLAG:north-korea] large flip');
    expect(problems).toEqual([]);
    expect(steps[0].badges?.map((badge) => badge.scale)).toEqual([0.75, 0.8, 1.3]);
    expect(steps[0].badges?.[2].entrance).toBe('flip');
    const again = parseStoryScript(storyScriptFromSteps(steps)).steps[0].badges?.map((badge) => badge.scale);
    expect(again).toEqual([0.75, 0.8, 1.3]);
  });

  it('applies the story size, the crowd shrink and the beat size together', () => {
    const content = defaultMapContent();
    const one = parseStoryScript('0:00 Pyongyang | [PORTRAIT:a]').steps;
    const four = parseStoryScript('0:00 Pyongyang | [PORTRAIT:a] | [PORTRAIT:b] | [PORTRAIT:c] | [PORTRAIT:d] small').steps;
    const sizeOf = (steps: typeof one, story: Partial<NonNullable<MapContent['story']>> = {}) =>
      (buildMapStory(content, canvas, { ...content.story!, ...story, steps }).content.badges ?? []).map((badge) => badge.size);
    expect(sizeOf(one)).toEqual([166]);
    expect(sizeOf(one, { badgeScale: 0.5 })).toEqual([83]);
    expect(sizeOf(four)).toEqual([133, 133, 133, 100]);
    expect(sizeOf(four, { badgeCrowdShrink: false })).toEqual([166, 166, 166, 125]);
  });

  it('refuses sizes out of range', () => {
    expect(parseStoryScript('0:00 Pyongyang | [PORTRAIT:a] size 900%').problems.length).toBeGreaterThan(0);
  });
});

describe('keeping a subject on screen', () => {
  const SUBJECT = `0:00 North Korea | zoom 11 | [FLAG:north-korea] "NORTH KOREA"
0:04 North Korea | keep camera | [PORTRAIT:kim-il-sung] "KIM IL SUNG" at 40.4, 127.4 | burst
0:08 China | zoom 3 | plate "CHINA"
0:12 North Korea | zoom 11 | [PORTRAIT:kim-jong-il] "KIM JONG IL" at 40.6, 127.3
0:16 world`;
  const build = (script = SUBJECT) => {
    const { steps } = parseStoryScript(script);
    const content = defaultMapContent();
    return buildMapStory(content, { ...canvas, durationInFrames: 900 }, { ...content.story!, steps }).content;
  };
  const at = (seconds: number) => Math.round(seconds * 30);
  const onAt = (item: { timing: { startFrame: number }; exitFrame: number | null }, frame: number) =>
    item.timing.startFrame <= frame && (item.exitFrame === null || item.exitFrame > frame);

  it('replaces the badges of a beat when the next beat on the same subject brings its own', () => {
    const badges = build().badges ?? [];
    const flag = badges.find((badge) => badge.slug === 'north-korea')!;
    expect(flag.exitFrame).toBe(at(4));
  });

  it('keeps the last elements and the country fill in frame when the story moves next door', () => {
    const content = build();
    const kim = (content.badges ?? []).find((badge) => badge.slug === 'kim-il-sung')!;
    expect(onAt(kim, at(10))).toBe(true);
    const korea = content.highlights.filter((item) => item.countryIds.includes('PRK'));
    expect(korea).toHaveLength(1);
    expect(onAt(korea[0], at(10))).toBe(true);
  });

  it('lets the returning subject replace what it left, and clears badges on a pull back to the world', () => {
    const content = build();
    const badges = content.badges ?? [];
    const kim = badges.find((badge) => badge.slug === 'kim-il-sung')!;
    const kimJongIl = badges.find((badge) => badge.slug === 'kim-jong-il')!;
    expect(kim.exitFrame).toBe(at(12));
    expect(onAt(kimJongIl, at(17))).toBe(false);
    // The country fill stays on the world view.
    expect(content.highlights.some((item) => item.countryIds.includes('PRK') && onAt(item, at(17)))).toBe(true);
  });

  it('ends a pulse when the next beat starts', () => {
    const pulse = build().markers.find((marker) => marker.pulseStyle === 'burst')!;
    expect(pulse.exitFrame).toBe(at(8));
  });

  it('clears on "clear" and stacks on "keep previous"', () => {
    const cleared = build(`0:00 North Korea | zoom 11 | [PORTRAIT:a] at 40.4, 127.4
0:04 China | zoom 3 | clear`).badges ?? [];
    expect(cleared[0].exitFrame).toBe(at(4));
    const kept = build(`0:00 North Korea | zoom 11 | [PORTRAIT:a] at 40.4, 127.4
0:04 North Korea | keep camera | [PORTRAIT:b] at 39.0, 126.0 | keep previous`).badges ?? [];
    expect(kept[0].exitFrame).toBeNull();
  });

  it('remembers the zoom each badge was placed at, so it can shrink on a wider shot', () => {
    const kim = (build().badges ?? []).find((badge) => badge.slug === 'kim-il-sung')!;
    expect(kim.baseZoom).toBe(11);
  });
});

describe('a pulse at its own place', () => {
  it('reads "burst at" and puts the ring there', () => {
    const { steps, problems } = parseStoryScript('0:00 Pakistan | burst at 28.8, 64.95');
    expect(problems).toEqual([]);
    expect(steps[0]).toMatchObject({ pulse: 'burst', pulseAt: '28.8, 64.95' });
    expect(storyScriptFromSteps(steps)).toContain('burst at 28.8, 64.95');
    const content = defaultMapContent();
    const marker = buildMapStory(content, canvas, { ...content.story!, steps }).content.markers.find((item) => item.pulseStyle === 'burst');
    expect(marker?.place).toMatchObject({ lat: 28.8, lon: 64.95 });
  });
});

describe('subjects are countries, not shots', () => {
  const SCRIPT = `0:00 Pakistan | zoom 6 | [PORTRAIT:bhutto] at 31.9, 69.6
0:05 India | zoom 4 | [PORTRAIT:gandhi] at 23.5, 78.5 side b
0:10 Pakistan | zoom 7 | [PORTRAIT:khan] at 34.8, 71.6
0:15 Pakistan | zoom 6 | [PORTRAIT:sharif] at 31.8, 72.8
0:20 Pakistan | zoom 4.5 | [FLAG:united-states] at 20.5, 62.5`;
  const badges = () => {
    const { steps, problems } = parseStoryScript(SCRIPT);
    expect(problems).toEqual([]);
    const content = defaultMapContent();
    return buildMapStory(content, { ...canvas, durationInFrames: 900 }, { ...content.story!, steps }).content.badges ?? [];
  };
  const exitOf = (slug: string) => badges().find((badge) => badge.slug === slug)!.exitFrame;

  it('keeps a neighbour subject in frame even when its centre falls inside the shot', () => {
    expect(exitOf('bhutto')).toBe(10 * 30);
  });

  it('lets a left subject linger for one more beat with badges, then clears it', () => {
    expect(exitOf('gandhi')).toBe(15 * 30);
  });

  it('reads decimal zooms', () => {
    expect(parseStoryScript('0:00 Pakistan | zoom 4.5').steps[0].zoom).toBe(4.5);
  });
});
