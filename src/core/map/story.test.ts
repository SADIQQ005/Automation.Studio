import { describe, expect, it } from 'vitest';
import { SAMPLE_MAP_PROJECT } from '../project';
import { parseProject } from '../schema';
import type { MapContent, MapProject } from '../types';
import { defaultMapContent, defaultMapStory, newHighlight } from './defaults';

const defaultMapContentPaletteId = () => defaultMapContent().style.paletteId;
import {
  MAP_PALETTES,
  accentPalette,
  mapAccentsFor,
  mapPaletteById,
  recolorMapContent,
  shade,
} from './palettes';
import {
  STORY_PREFIX,
  buildMapStory,
  parseStoryScript,
  parseStoryTime,
  regionCountryIds,
  storyScriptFromSteps,
  storyStepView,
  withoutStoryItems,
} from './story';

const canvas = { width: 1920, height: 1080, fps: 30, durationInFrames: 240 };

const contentWith = (shape: 'fill' | 'oval' | 'globe'): MapContent => ({
  ...SAMPLE_MAP_PROJECT.content,
  highlights: [],
  markers: [],
  routes: [],
  style: { ...SAMPLE_MAP_PROJECT.content.style, shape },
});

describe('story lines', () => {
  it('reads times in the forms people type', () => {
    expect(parseStoryTime('0:04')).toBe(4);
    expect(parseStoryTime('1:05.5')).toBe(65.5);
    expect(parseStoryTime('1:02:03')).toBe(3723);
    expect(parseStoryTime('12')).toBe(12);
    expect(parseStoryTime('12.5s')).toBe(12.5);
    expect(parseStoryTime('1m05s')).toBe(65);
    expect(parseStoryTime('soon')).toBeNull();
  });

  it('turns lines into world, country, region, place and route steps', () => {
    const { steps, problems } = parseStoryScript(
      [
        '0:00 world',
        '0:04 Germany',
        '0:09 France, Belgium | spread | zoom 4',
        '[0:15] Berlin -> Moscow',
        '0:21 - Moscow | label: The capital | keep camera',
        'Middle East | no labels | colour 3',
        '# a comment',
        '0:40 Atlantis',
      ].join('\n'),
    );
    expect(problems).toEqual(['Line 8: could not find "Atlantis".']);
    expect(steps.map((step) => step.kind)).toEqual(['world', 'countries', 'countries', 'route', 'place', 'countries']);
    expect(steps[1].countryIds).toEqual(['DEU']);
    expect(steps[2]).toMatchObject({ countryIds: ['FRA', 'BEL'], reveal: 'spread', zoom: 4, at: 9 });
    expect(steps[3].from?.label).toBe('Berlin');
    expect(steps[3].place?.label).toBe('Moscow');
    expect(steps[4]).toMatchObject({ kind: 'place', label: 'The capital', camera: false, at: 21 });
    // No time: four seconds after the line before.
    expect(steps[5].at).toBe(25);
    expect(steps[5]).toMatchObject({ showLabels: false, colorIndex: 2 });
    expect(steps[5].countryIds).toContain('SAU');
  });

  it('flags settings it does not understand', () => {
    expect(parseStoryScript('0:01 Japan | sparkle').problems).toEqual(['Line 1: did not understand "sparkle".']);
  });

  it('knows continents, regions and common groupings', () => {
    expect(regionCountryIds('Europe')).toContain('FRA');
    expect(regionCountryIds('Western Africa')).toContain('NGA');
    expect(regionCountryIds('Southeast Asia')).toContain('VNM');
    expect(regionCountryIds('Latin America')).toContain('MEX');
    expect(regionCountryIds('Sub-Saharan Africa')).not.toContain('EGY');
    expect(regionCountryIds('BRICS')).toEqual(['BRA', 'RUS', 'IND', 'CHN', 'ZAF']);
    expect(regionCountryIds('Germany')).toBeNull();
  });

  it('writes steps back out as lines that read the same', () => {
    const { steps } = parseStoryScript('0:00 world\n0:04 Germany | spread\n0:09 Berlin -> Moscow\n0:12 Paris | zoom 7');
    const again = parseStoryScript(storyScriptFromSteps(steps));
    expect(again.problems).toEqual([]);
    expect(again.steps.map(({ id: _id, ...rest }) => rest)).toEqual(steps.map(({ id: _id, ...rest }) => rest));
  });
});

describe('story framing', () => {
  const story = defaultMapStory();

  it('frames a country closer than a continent, on flat maps and the globe', () => {
    for (const shape of ['fill', 'globe'] as const) {
      const style = contentWith(shape).style;
      const [germany] = parseStoryScript('Germany').steps;
      const [europe] = parseStoryScript('Europe').steps;
      const near = storyStepView(germany, style, canvas, story, null);
      const wide = storyStepView(europe, style, canvas, story, null);
      expect(near.zoom).toBeGreaterThan(wide.zoom);
      expect(Math.abs(near.lon - 10.4)).toBeLessThan(3);
      expect(Math.abs(near.lat - 51)).toBeLessThan(3);
    }
  });

  it('frames the contiguous United States and mainland France, not their far-off territories', () => {
    const style = contentWith('fill').style;
    const usa = storyStepView(parseStoryScript('United States').steps[0], style, canvas, story, null);
    expect(usa.lon).toBeGreaterThan(-105);
    expect(usa.lon).toBeLessThan(-90);
    expect(usa.zoom).toBeGreaterThan(3);
    const france = storyStepView(parseStoryScript('France').steps[0], style, canvas, story, null);
    expect(Math.abs(france.lon - 2.5)).toBeLessThan(3);
    expect(france.zoom).toBeGreaterThan(6);
  });

  it('honours a typed zoom and pulls back to zoom 1 for the world', () => {
    const style = contentWith('fill').style;
    expect(storyStepView(parseStoryScript('Japan | zoom 3').steps[0], style, canvas, story, null).zoom).toBe(3);
    expect(storyStepView(parseStoryScript('world').steps[0], style, canvas, story, null).zoom).toBe(1);
  });
});

describe('building a story', () => {
  const script = '0:00 world\n0:03 Germany\n0:06 France | spread\n0:09 Paris -> Cairo\n0:12 Cairo';

  it('writes camera moves that hold until each step and land after it', () => {
    const story = { ...defaultMapStory(), colorMode: 'cycle' as const, steps: parseStoryScript(script).steps };
    const built = buildMapStory(contentWith('fill'), canvas, story);
    const frames = built.content.camera.keyframes.map((keyframe) => keyframe.frame);
    expect([...frames].sort((a, b) => a - b)).toEqual(frames);
    expect(new Set(frames).size).toBe(frames.length);
    expect(built.content.camera.keyframes.every((keyframe) => keyframe.id.startsWith(STORY_PREFIX))).toBe(true);
    // The camera is still on the world view when Germany is said, then travels.
    const germanyHold = built.content.camera.keyframes.find((keyframe) => keyframe.frame === 90);
    expect(germanyHold?.zoom).toBe(1);
    expect(built.content.highlights).toHaveLength(2);
    expect(built.content.routes).toHaveLength(1);
    expect(built.content.markers).toHaveLength(1);
    const [germany, france] = built.content.highlights;
    expect(germany.timing.startFrame).toBeGreaterThanOrEqual(90);
    expect(germany.exitFrame).toBeGreaterThanOrEqual(180);
    expect(france.reveal).toBe('spread');
    expect(france.color).not.toBe(germany.color);
    expect(built.warnings.some((warning) => warning.includes('after the clip ends'))).toBe(true);
    expect(built.suggestedDuration).toBeGreaterThan(12 * 30);
  });

  it('keeps earlier steps when asked and uses one colour in single mode', () => {
    const story = { ...defaultMapStory(), previous: 'keep' as const, colorMode: 'single' as const, steps: parseStoryScript(script).steps };
    const built = buildMapStory(contentWith('globe'), canvas, story);
    expect(built.content.highlights.every((highlight) => highlight.exitFrame === null)).toBe(true);
    expect(new Set(built.content.highlights.map((highlight) => highlight.color)).size).toBe(1);
  });

  it('replaces its own items on a rebuild and, when asked, keeps hand-made ones', () => {
    const own = newHighlight(['JPN'], { id: 'hl-mine' });
    const content = { ...contentWith('fill'), highlights: [own] };
    // By default a build starts from a clean map.
    const clean = buildMapStory(content, canvas, { ...defaultMapStory(), steps: parseStoryScript(script).steps });
    expect(clean.content.highlights.some((highlight) => highlight.id === 'hl-mine')).toBe(false);
    const story = { ...defaultMapStory(), replaceAll: false, steps: parseStoryScript(script).steps };
    const first = buildMapStory(content, canvas, story);
    const again = buildMapStory({ ...content, ...first.content }, canvas, story);
    expect(again.content.highlights).toHaveLength(3);
    expect(again.content.highlights[0].id).toBe('hl-mine');
    const cleared = withoutStoryItems({ ...content, ...again.content });
    expect(cleared.highlights.map((highlight) => highlight.id)).toEqual(['hl-mine']);
    expect(cleared.camera.keyframes).toHaveLength(0);
  });

  it('fills in story settings for older map projects', () => {
    const raw = JSON.parse(JSON.stringify(SAMPLE_MAP_PROJECT));
    delete raw.content.story;
    delete raw.content.callouts;
    const result = parseProject(raw);
    if (!result.ok) throw new Error(result.problems.join('; '));
    expect((result.project as MapProject).content.story).toEqual(defaultMapStory());
    expect((result.project as MapProject).content.callouts).toEqual([]);
  });
});

describe('story automation', () => {
  it('puts icons on places and keeps goods moving along routes', () => {
    const steps = parseStoryScript('0:00 world\n0:01 Shanghai -> Hamburg | names\n0:03 Hamburg | icon office | keep camera').steps;
    expect(steps[2].icon).toBe('icon:office');
    const built = buildMapStory(contentWith('fill'), canvas, { ...defaultMapStory(), steps });
    expect(built.content.markers[0].icon).toBe('icon:office');
    // A route names both ends when the beat before did not name its start.
    expect(built.content.routes[0]).toMatchObject({ flow: true, labelEnds: 'both' });
    expect(parseStoryScript('0:00 Paris | icon unicorn').problems[0]).toContain('no built-in icon');
  });

  it('keeps story lines on the visible map', () => {
    const built = buildMapStory(contentWith('fill'), canvas, { ...defaultMapStory(), steps: parseStoryScript('0:00 world\n0:01 Shanghai -> New York').steps });
    expect(built.content.routes[0].stayOnMap).toBe(true);
  });

  it('anchors figure, meter and flag cards to the beat place', () => {
    const script = [
      '0:00 world',
      '0:01 Germany | callout "4.2M" "Jobs" "2025" | colour 2',
      '0:03 China | meter 72% "Renewables"',
      '0:05 Brazil | gauge 63.5% "Debt" | max 100',
      '0:07 France | flag FR "France"',
    ].join('\n');
    const { steps, problems } = parseStoryScript(script);
    expect(problems).toEqual([]);
    expect(steps.map((step) => step.callout?.style)).toEqual([undefined, 'stat', 'meter', 'meter', 'flag']);
    expect(steps[1].callout).toMatchObject({ text: '4.2M', subtext: 'Jobs', note: '2025', place: { label: 'Germany' } });
    expect(steps[2].callout).toMatchObject({ value: 72, suffix: '%', max: 100, text: 'Renewables', meterStyle: 'bar' });
    expect(steps[3].callout).toMatchObject({ value: 63.5, max: 100, meterStyle: 'ring' });
    expect(steps[4].callout).toMatchObject({ flag: 'FR', text: 'France', place: { label: 'France' } });
    const built = buildMapStory(contentWith('fill'), canvas, { ...defaultMapStory(), steps });
    expect(built.content.callouts ?? []).toHaveLength(4);
    expect((built.content.callouts ?? []).every((callout) => callout.id.startsWith(STORY_PREFIX))).toBe(true);
    expect((built.content.callouts ?? [])[0].timing.startFrame).toBeGreaterThanOrEqual(30);
    const again = parseStoryScript(storyScriptFromSteps(steps));
    expect(again.problems).toEqual([]);
    expect(again.steps.map((step) => step.callout?.style)).toEqual([undefined, 'stat', 'meter', 'meter', 'flag']);
  });

  it('names what each beat shows, unless the story or the beat turns names off', () => {
    const steps = parseStoryScript('0:00 China\n0:03 Shenzhen\n0:05 world\n0:06 Shanghai -> Hamburg\n0:08 Japan | no labels\n0:09 Brazil | label: Big market').steps;
    const built = buildMapStory(contentWith('fill'), canvas, { ...defaultMapStory(), steps });
    expect(built.content.highlights.map((highlight) => highlight.labelMode)).toEqual(['country-names', 'none', 'custom']);
    expect(built.content.highlights.every((highlight) => !highlight.outline)).toBe(true);
    expect(built.content.markers[0].showLabel).toBe(true);
    expect(built.content.routes[0].labelEnds).toBe('both');
    // With the story's names turned off, only what a beat asks for is written.
    const quiet = buildMapStory(contentWith('fill'), canvas, { ...defaultMapStory(), labelBeats: false, steps });
    expect(quiet.content.highlights.map((highlight) => highlight.labelMode)).toEqual(['none', 'none', 'custom']);
    expect(quiet.content.markers[0].showLabel).toBe(false);
    expect(quiet.content.routes[0].labelEnds).toBe('none');
  });

  it('draws routes over a world view in place, unless told to follow', () => {
    const steps = parseStoryScript('0:00 China\n0:03 world\n0:04 Shanghai -> Hamburg\n0:05 Shanghai -> Lagos | follow').steps;
    expect(steps.map((step) => step.camera)).toEqual([true, true, false, true]);
  });

  it('keeps earlier items on while the camera still shows them, and fades them when it moves away', () => {
    const story = { ...defaultMapStory(), steps: parseStoryScript('0:00 Shenzhen\n0:03 China\n0:06 world\n0:08 Brazil').steps };
    const built = buildMapStory(contentWith('fill'), canvas, story);
    const marker = built.content.markers[0];
    const china = built.content.highlights[0];
    // Zooming out to China and to the world keeps both; flying to Brazil fades them.
    expect(marker.exitFrame).toBeGreaterThanOrEqual(8 * 30);
    expect(china.exitFrame).toBeGreaterThanOrEqual(8 * 30);
  });

  it('uses a typed clip length over the fitted one', () => {
    const story = { ...defaultMapStory(), clipSeconds: 15.1, steps: parseStoryScript('0:00 China').steps };
    expect(buildMapStory(contentWith('fill'), canvas, story).suggestedDuration).toBe(453);
  });
});

describe('map palette accents', () => {
  it('gives every palette a complete, distinct set of accents', () => {
    for (const palette of MAP_PALETTES) {
      const values = Object.values(palette.accents).flat();
      for (const value of values) expect(value).toMatch(/^#[0-9A-F]{6}$/i);
      expect(palette.accents.cycle.length).toBeGreaterThanOrEqual(4);
      expect(new Set(palette.accents.cycle).size).toBe(palette.accents.cycle.length);
    }
  });

  it('starts new maps on the editorial palette', () => {
    expect(defaultMapContentPaletteId()).toBe('editorial');
    expect(mapAccentsFor('nope').highlight).toBe(mapPaletteById('editorial')?.accents.highlight);
  });

  it('borrows dark accents for an edited dark map', () => {
    expect(accentPalette('custom', { ocean: '#101010', land: '#202020' }).id).toBe('editorial-dark');
    expect(accentPalette('custom', { ocean: '#DDE4E6', land: '#FBFAF6' }).id).toBe('editorial');
  });

  it('recolours highlights in turn, markers, routes, data and title', () => {
    const palette = mapPaletteById('editorial-dark')!;
    const content = {
      ...contentWith('fill'),
      highlights: [newHighlight(['FRA']), newHighlight(['DEU'])],
    };
    const recoloured = recolorMapContent(content, palette);
    expect(recoloured.highlights[0].color).toBe(palette.accents.highlight);
    expect(recoloured.highlights[1].color).toBe(palette.accents.cycle[1]);
    expect(recoloured.choropleth.colorHigh).toBe(palette.accents.dataHigh);
    expect(recoloured.text.color).toBe(palette.accents.title);
  });

  it('shades colours lighter and darker', () => {
    expect(shade('#808080', 0.5)).toBe('#C0C0C0');
    expect(shade('#808080', -0.5)).toBe('#404040');
    expect(shade('bad', 0.5)).toBe('bad');
  });
});
