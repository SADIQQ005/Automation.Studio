import { describe, expect, it } from 'vitest';
import { defaultMapContent } from './defaults';
import { buildMapStory, invasionStart, parseStoryScript, storyScriptFromSteps } from './story';
import { pathFrontAt, spreadShapes } from './spread';
import { iconIsBare } from './badges';

const canvas = { width: 1920, height: 1080, fps: 30, durationInFrames: 900 };
const build = (script: string) => {
  const content = defaultMapContent();
  const { steps, problems } = parseStoryScript(script);
  expect(problems).toEqual([]);
  return { steps, built: buildMapStory(content, canvas, { ...content.story!, steps }) };
};

describe('invasions', () => {
  it('spreads along a route with stops into the country its stops stand in, units behind', () => {
    const { steps, built } = build('0:00 Berlin -> Lodz 51.76, 19.46 -> Warsaw | invade | icon tanks');
    expect(steps[0].invade).toEqual([]);
    expect(steps[0].iconCount).toBe(3);
    const highlight = built.content.highlights.find((item) => item.spreadShape === 'path');
    expect(highlight?.countryIds).toEqual(['POL']);
    expect(highlight?.spreadPath?.map((stop) => stop.label)).toEqual(['Berlin', 'Lodz', 'Warsaw']);
    expect(highlight?.spreadReach).toBe(1);
    const route = built.content.routes[0];
    expect(route.style).toBe('invade');
    expect(route.travelerIcon).toBe('icon:tank');
    expect(route.travelerCount).toBe(3);
    expect(route.holdTraveler).toBe(true);
    // The fill and the units start together, so the units stay just behind the front.
    expect(highlight?.timing).toEqual(route.timing);
    expect(storyScriptFromSteps(steps)).toContain('| invade');
    expect(storyScriptFromSteps(steps)).toContain('icon tanks');
  });

  it('carries the front on over several beats into the same country', () => {
    const { built } = build('0:00 Berlin -> Poznan 52.41, 16.93 | invade Poland\n0:05 Poznan 52.41, 16.93 -> Warsaw | invade Poland');
    const legs = built.content.highlights.filter((item) => item.spreadShape === 'path');
    expect(legs.map((item) => item.spreadReach)).toEqual([0.5, 1]);
    const [first, second] = legs;
    if (first.exitFrame !== null && second.exitFrame !== null) expect(first.exitFrame).toBeGreaterThanOrEqual(second.exitFrame);
  });

  it('pours into a country from the side the story came from', () => {
    const { built } = build('0:00 Germany\n0:04 Poland | spread');
    const poland = built.content.highlights.find((item) => item.countryIds.includes('POL'));
    expect(poland?.spreadOrigin).not.toBeNull();
    // Germany is west, so the spread starts on Poland's western border.
    expect(poland!.spreadOrigin!.lon).toBeLessThan(16);
    const named = build('0:00 Poland | spread from Russia').built.content.highlights[0];
    expect(named.spreadOrigin!.lon).toBeGreaterThan(19);
    expect(invasionStart(['POL'], null)).toBeNull();
  });

  it('builds a path spread that advances and then fills', () => {
    const input = { shape: 'path' as const, origin: [0, 0] as [number, number], bounds: [[0, 0], [400, 300]] as [[number, number], [number, number]], angle: 0, roughness: 0.4, seed: 0.3, path: [[0, 150], [200, 120], [400, 160]] as [number, number][] };
    expect(spreadShapes({ ...input, progress: 0 }).clip).toBe('');
    const early = spreadShapes({ ...input, progress: 0.2 }).clip;
    const late = spreadShapes({ ...input, progress: 0.7 }).clip;
    expect(early.length).toBeGreaterThan(0);
    expect(late.split('M').length).toBeGreaterThan(early.split('M').length);
    expect(pathFrontAt(0.39)).toBeCloseTo(0.5, 2);
    expect(pathFrontAt(0.5, 0.5)).toBe(0.5);
  });
});

describe('missile strikes', () => {
  it('flies a missile on a high arc to its target', () => {
    const { steps, built } = build('0:00 Pyongyang -> Tokyo | strike');
    expect(steps[0].routeStyle).toBe('strike');
    const route = built.content.routes[0];
    expect(route.style).toBe('strike');
    expect(route.curve).toBe('arc');
    expect(route.travelerIcon).toBe('icon:missile');
    expect(route.arrowHead).toBe(false);
    expect(storyScriptFromSteps(steps)).toContain('| strike');
  });
});

describe('weapons and vehicles stand bare', () => {
  it('draws military icons without a hexagon unless asked', () => {
    expect(iconIsBare('icon:tank', null)).toBe(true);
    expect(iconIsBare('icon:fighter-jet', undefined)).toBe(true);
    expect(iconIsBare('icon:factory', null)).toBe(false);
    expect(iconIsBare('icon:tank', false)).toBe(false);
    expect(iconIsBare('icon:factory', true)).toBe(true);
    const { built } = build('0:00 South Korea | [ICON:tank] at 37.5, 127 | [ICON:factory] at 36, 128 | [ICON:warship] at 35, 129 hex');
    const badges = built.content.badges ?? [];
    expect(badges.map((badge) => badge.bare)).toEqual([true, false, false]);
  });
});

describe('steady spreads', () => {
  it('takes the beat to push across at a steady pace', async () => {
    const { easingFn } = await import('../animation');
    const steady = easingFn('steady');
    // Constant speed through the middle: equal steps of time cover equal ground.
    const a = steady(0.4) - steady(0.3);
    const b = steady(0.7) - steady(0.6);
    expect(Math.abs(a - b)).toBeLessThan(1e-9);
    expect(steady(0)).toBe(0);
    expect(steady(1)).toBe(1);
    const content = defaultMapContent();
    const { steps } = parseStoryScript('0:00 Germany\n0:04 Poland | spread\n0:12 world');
    const built = buildMapStory(content, canvas, { ...content.story!, steps });
    const poland = built.content.highlights.find((item) => item.countryIds.includes('POL'))!;
    expect(poland.timing.easing).toBe('steady');
    // It runs until just before the next beat at 0:12, not for a second or two.
    expect(poland.timing.startFrame + poland.timing.durationInFrames).toBeGreaterThan(11 * 30);
    expect(poland.timing.startFrame + poland.timing.durationInFrames).toBeLessThanOrEqual(12 * 30);
  });
});

describe('invasions in another year', () => {
  it('fills the country in the era outline and skips today’s under a historic one', async () => {
    const { eraFromGeoJson, findEraFeature } = await import('./shapes');
    const era = eraFromGeoJson(
      'world_1938.geojson',
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          { type: 'Feature', properties: { NAME: 'Germany' }, geometry: { type: 'Polygon', coordinates: [[[6, 47], [6, 55], [19, 55], [19, 47], [6, 47]]] } },
          { type: 'Feature', properties: { NAME: 'Poland' }, geometry: { type: 'Polygon', coordinates: [[[16, 49], [16, 55], [28, 55], [28, 49], [16, 49]]] } },
          { type: 'Feature', properties: { NAME: 'USSR' }, geometry: { type: 'Polygon', coordinates: [[[28, 45], [28, 60], [60, 60], [60, 45], [28, 45]]] } },
        ],
      }),
    ).era!;
    expect(findEraFeature(era, 'German Reich')?.name).toBe('Germany');
    expect(findEraFeature(era, 'Soviet Union')?.name).toBe('USSR');
    const content = { ...defaultMapContent(), eras: [era] };
    const { steps } = parseStoryScript('0:00 Germany | era 1938 | historic "German Reich" hatched\n0:04 Berlin -> Warsaw | invade Poland');
    const built = buildMapStory(content, canvas, { ...content.story!, steps });
    expect(built.content.highlights.some((item) => item.countryIds.includes('DEU'))).toBe(false);
    const poland = built.content.highlights.find((item) => item.countryIds.includes('POL'))!;
    expect(poland.eraShapes?.POL?.[0]?.[0]?.length).toBeGreaterThan(3);
  });
});
