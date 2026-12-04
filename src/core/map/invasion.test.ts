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

describe('air strikes', () => {
  it('sends a jet in a straight line over the target to drop the missile', () => {
    const { steps, built } = build('0:00 Pyongyang -> Tokyo | strike');
    expect(steps[0].routeStyle).toBe('strike');
    const route = built.content.routes[0];
    expect(route.style).toBe('strike');
    expect(route.curve).toBe('straight');
    expect(route.travelerIcon).toBe('icon:missile');
    expect(route.arrowHead).toBe(false);
    expect(storyScriptFromSteps(steps)).toContain('| strike');
  });

  it('strikes a place named on its own, the jet coming from where the story was', () => {
    const { built } = build('0:00 Seoul\n0:04 Pyongyang | strike');
    const route = built.content.routes.find((item) => item.style === 'strike')!;
    expect(route.to.lat).toBeCloseTo(39.03, 0);
    expect(route.from.label).toContain('Seoul');
  });
});

describe('army lines and sites', () => {
  it('draws advances and retreats as lines without arrow heads', () => {
    const { built } = build('0:00 Caen -> Paris | advance\n0:05 Paris -> Caen | retreat');
    expect(built.content.routes.map((route) => [route.style, route.arrowHead])).toEqual([
      ['advance', false],
      ['retreat', false],
    ]);
  });

  it('lifts a badge off a site on the same spot so the name shows', () => {
    const { built } = build('0:00 Germany | [PORTRAIT:adolf-hitler] "ADOLF HITLER" at 52.52, 13.40 | site "BERLIN" at 52.52, 13.40');
    const badge = (built.content.badges ?? [])[0];
    expect(badge.offsetY).toBeLessThan(0);
    // "marker" is another word for a site.
    expect(parseStoryScript('0:00 Germany | marker "MUNICH" at 48.14, 11.58').steps[0].site?.label).toBe('MUNICH');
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

describe('invasion length set by the beat', () => {
  it('runs the spread for exactly that long and holds the next beat back until it finishes', () => {
    const content = defaultMapContent();
    const { steps, problems } = parseStoryScript('0:00 Germany | keep camera\n0:02 Berlin -> Warsaw | invade Poland for 8s | keep camera\n0:05 Ukraine | keep camera\n0:06 Romania | keep camera');
    expect(problems).toEqual([]);
    expect(steps[1].spreadSeconds).toBe(8);
    expect(storyScriptFromSteps(steps)).toContain('for 8s');
    const built = buildMapStory(content, canvas, { ...content.story!, steps });
    const poland = built.content.highlights.find((item) => item.countryIds.includes('POL'))!;
    expect(poland.timing.durationInFrames).toBe(240);
    const spreadEnd = poland.timing.startFrame + poland.timing.durationInFrames;
    const ukraine = built.content.highlights.find((item) => item.countryIds.includes('UKR'))!;
    const romania = built.content.highlights.find((item) => item.countryIds.includes('ROU'))!;
    expect(ukraine.timing.startFrame).toBeGreaterThanOrEqual(spreadEnd);
    expect(romania.timing.startFrame).toBeGreaterThan(ukraine.timing.startFrame);
    expect(built.warnings.some((warning) => warning.includes('waits until'))).toBe(true);
  });

  it('reads "for 8s" on its own and on a country spread, but not inside other settings', () => {
    const { steps } = parseStoryScript('0:00 Poland | spread from Germany | for 1:05\n0:10 France | callout "1940" "FALL OF FRANCE" | label: in 2020');
    expect(steps[0].spreadSeconds).toBe(65);
    expect(steps[1].spreadSeconds ?? null).toBeNull();
  });
});

describe('era files by year', () => {
  it('picks the borders in force by the year asked for', async () => {
    const { eraYear, pickEraYear, findEra, eraFileName } = await import('./shapes');
    expect(eraYear('world_1938')).toBe(1938);
    expect(eraYear('world_bc323')).toBe(-323);
    expect(eraYear('323 BC')).toBe(-323);
    expect(pickEraYear(1939, [1914, 1938, 1945])).toBe(1938);
    expect(pickEraYear(1900, [1914, 1938])).toBe(1914);
    expect(eraFileName(-500)).toBe('world_bc500.geojson');
    const era = (name: string) => ({ id: name, name, features: [], borderColor: '#000', borderWidth: 1, hideModernBorders: true, timing: { startFrame: 0, durationInFrames: 1, easing: 'linear' as const }, exitFrame: null, exitDuration: 1, enabled: false });
    expect(findEra([era('world_1938'), era('world_1945')], '1941')?.name).toBe('world_1938');
  });

  it('loads the files the beats ask for from the folder', async () => {
    const { loadStoryEras } = await import('./eraFiles');
    const files: Record<string, string> = {
      '/geojson/index.json': JSON.stringify(['world_1914.geojson', 'world_1938.geojson', 'places.geojson']),
      '/geojson/world_1938.geojson': JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { NAME: 'Poland' }, geometry: { type: 'Polygon', coordinates: [[[16, 49], [16, 55], [28, 55], [28, 49], [16, 49]]] } }] }),
    };
    const fetcher = (async (url: string) => ({ ok: url in files, status: url in files ? 200 : 404, json: async () => JSON.parse(files[url]), text: async () => files[url] })) as unknown as typeof fetch;
    const { steps } = parseStoryScript('0:00 Poland | era 1939\n0:04 world | era off');
    const load = await loadStoryEras(steps, [], fetcher);
    expect(load.eras.map((item) => item.name)).toEqual(['world_1938']);
    expect(load.notes[0]).toContain('1938');
    // Already loaded: nothing fetched again.
    const again = await loadStoryEras(steps, load.eras, fetcher);
    expect(again.eras).toHaveLength(1);
    expect(again.notes).toEqual([]);
  });
});

describe('beats written back', () => {
  it('keeps the coordinates of towns the place list does not have', () => {
    const script = '0:00 Berlin -> Poznan 52.41, 16.93 | invade Poland for 6s | icon tanks\n0:08 Caen -> Falaise 48.89, -0.19 -> Paris | advance';
    const first = parseStoryScript(script);
    const written = storyScriptFromSteps(first.steps);
    expect(written).toContain('Poznan 52.41, 16.93');
    expect(written).toContain('Falaise 48.89, -0.19');
    // Known places stay plain names.
    expect(written).toContain('Berlin -> Poznan');
    const again = parseStoryScript(written);
    expect(again.problems).toEqual([]);
    expect(storyScriptFromSteps(again.steps)).toBe(written);
  });
});

describe('framing what a beat lights', () => {
  it('pulls a typed zoom back so the whole country is in frame', async () => {
    const { storyStepView } = await import('./story');
    const content = defaultMapContent();
    const story = content.story!;
    const fit = storyStepView(parseStoryScript('Russia').steps[0], content.style, canvas, story, null);
    const typed = storyStepView(parseStoryScript('Russia | zoom 9').steps[0], content.style, canvas, story, null);
    expect(typed.zoom).toBeLessThanOrEqual(fit.zoom);
    // A zoom wider than the fit is kept.
    expect(storyStepView(parseStoryScript('Russia | zoom 1.2').steps[0], content.style, canvas, story, null).zoom).toBe(1.2);
  });

  it('names every stop of a route', () => {
    const { built } = build('0:00 Berlin -> Poznan 52.41, 16.93 -> Warsaw | advance');
    expect(built.content.routes[0]).toMatchObject({ labelEnds: 'both', labelStops: true });
  });
});

describe('clearing and the camera on military beats', () => {
  it('"clear" ends the fills and routes before it, not just the badges', () => {
    const { built } = build('0:00 France\n0:04 Caen -> Paris | advance\n0:10 world | clear');
    const clearAt = 10 * 30;
    for (const item of [...built.content.highlights, ...built.content.routes]) {
      expect(item.exitFrame).not.toBeNull();
      expect(item.exitFrame!).toBeLessThanOrEqual(clearAt);
    }
  });

  it('flies the camera to an invasion or strike even right after a world view', () => {
    const { steps } = parseStoryScript('0:00 world\n0:02 Pyongyang -> Seoul | invade\n0:08 world\n0:10 Shanghai -> Hamburg');
    expect(steps[1].camera).toBe(true);
    expect(steps[3].camera).toBe(false);
  });
});

describe('close-up beats (Kinmen)', () => {
  it('lets a beat stand on a town named with its coordinates, and writes it back', () => {
    const { steps } = build('0:00 Kinmen 24.45, 118.38 | zoom 175');
    expect(steps[0].kind).toBe('place');
    expect(steps[0].place).toMatchObject({ label: 'Kinmen', lat: 24.45, lon: 118.38 });
    expect(storyScriptFromSteps(steps)).toContain('Kinmen 24.45, 118.38');
  });

  it('gives stops typed as bare coordinates no name on screen', () => {
    const { steps } = build('0:00 24.56, 118.23 -> 24.525, 118.27 | advance | icon ships');
    expect(steps[0].from?.label).toBe('');
    expect(steps[0].place?.label).toBe('');
    expect(storyScriptFromSteps(steps)).toContain('24.56, 118.23 -> 24.525, 118.27');
  });

  it('hands the same units on to the next move, so they never show twice', () => {
    const { built } = build('0:00 24.56, 118.23 -> 24.525, 118.27 | advance | icon ships\n0:08 24.525, 118.27 -> 24.505, 118.355 | advance | icon ships');
    const [first, second] = built.content.routes;
    expect(first.unitsUntil).toBe(second.timing.startFrame);
    expect(second.unitsUntil ?? null).toBeNull();
  });

  it('keeps a lit country on while the camera zooms in on its coast', () => {
    const { built } = build('0:00 China\n0:06 Kinmen 24.45, 118.38 | zoom 175\n0:12 Kinmen 24.45, 118.38 | keep camera');
    const china = built.content.highlights.find((item) => item.countryIds.includes('CHN'));
    expect(china?.exitFrame ?? null).toBeNull();
  });
});

describe('army units through a pull-back', () => {
  it('keeps the boats on while the camera pulls back to the whole country and comes back', () => {
    const { built } = build('0:00 24.555, 118.33 -> 24.53, 118.35 | advance | icon ships | zoom 110\n0:08 China\n0:14 Kinmen 24.44, 118.37 | zoom 110');
    expect(built.content.routes[0].exitFrame ?? null).toBeNull();
  });
});

describe('marker label side', () => {
  it('puts a marker name on the side the beat asks for, and keeps it on write-back', () => {
    const { steps, built } = build('0:00 Kinmen 24.44, 118.37 | zoom 110 | marker "XIAMEN" at 24.48, 118.09 left');
    expect(steps[0].site?.side).toBe('left');
    const site = built.content.markers.find((marker) => marker.id.includes('st-0'));
    expect(site?.label.position).toBe('left');
    expect(storyScriptFromSteps(steps)).toContain('site "XIAMEN" at 24.48, 118.09 left');
  });
});

describe('Xiamen beats', () => {
  it('lets a typed zoom on a route win over framing the whole lit country', () => {
    const script = '0:00 China\n0:06 24.63, 118.07 -> 24.56, 118.12 -> 24.47, 118.10 | advance | icon troops | zoom 110';
    const { built } = build(script);
    const keys = built.content.camera.keyframes;
    expect(Math.max(...keys.map((key) => key.zoom))).toBeGreaterThan(50);
  });

  it('keeps a named marker while the story stays on its subject, and drops it on a much wider view', () => {
    const script = [
      '0:00 Kinmen 24.44, 118.37 | zoom 110 | marker "XIAMEN" at 24.47, 118.10 left',
      '0:05 Kinmen 24.44, 118.37 | keep camera | marker "LONGKOU" at 24.495, 118.37',
      '0:10 Kinmen 24.44, 118.37 | keep camera | line 24.485, 118.305; 24.555, 118.33 dotted',
      '0:15 Taiwan | zoom 30',
    ].join('\n');
    const { built } = build(script);
    const xiamen = built.content.markers.find((marker) => marker.place.label === 'XIAMEN');
    expect(xiamen?.exitFrame).toBeGreaterThanOrEqual(15 * 30);
  });
});

describe('invade area', () => {
  const script = '0:00 24.62, 118.08 -> 24.55, 118.12 -> 24.47, 118.11 | invade area 24.565, 118.06; 24.57, 118.15; 24.52, 118.215; 24.44, 118.2; 24.42, 118.12; 24.45, 118.05 | for 3s | icon troops | zoom 330';
  it('spreads over the drawn region, not the whole country, and frames the region', () => {
    const { steps, built } = build(script);
    expect(steps[0].invadeArea?.length).toBe(6);
    const spread = built.content.highlights.find((item) => item.id.includes('iv-0'));
    expect(spread?.areaShape).toBe(true);
    expect(spread?.dimOthers).toBe(0);
    expect(Object.values(spread?.eraShapes ?? {})[0]?.[0]?.[0]?.length).toBe(7);
    expect(Math.max(...built.content.camera.keyframes.map((key) => key.zoom))).toBeGreaterThan(100);
  });
  it('writes the area back', () => {
    const { steps } = build(script);
    expect(storyScriptFromSteps(steps)).toContain('invade area 24.565, 118.06; 24.57, 118.15');
  });
});

describe('tanks and boats', () => {
  it('always shows an invasion with tanks, whatever icon the beat names', () => {
    const { built } = build('0:00 24.62, 118.08 -> 24.55, 118.12 -> 24.47, 118.11 | invade area 24.565, 118.06; 24.57, 118.15; 24.52, 118.215; 24.44, 118.2 | icon troops');
    expect(built.content.routes[0].travelerIcon).toBe('icon:tank');
    expect(built.content.routes[0].travelerCount).toBe(3);
  });
  it('starts a drawn area spread where the route first reaches the area', () => {
    const { built } = build('0:00 24.62, 118.08 -> 24.55, 118.12 -> 24.47, 118.11 | invade area 24.565, 118.06; 24.57, 118.15; 24.52, 118.215; 24.44, 118.2; 24.42, 118.12; 24.45, 118.05');
    const spread = built.content.highlights[0];
    expect(spread.spreadPath?.[0]).toMatchObject({ lat: 24.55, lon: 118.12 });
  });
  it('draws no line under boats', () => {
    const { built } = build('0:00 24.555, 118.33 -> 24.53, 118.35 | advance | icon ships');
    expect(built.content.routes[0].hideLine).toBe(true);
    const { built: tanks } = build('0:00 Berlin -> Warsaw | advance | icon tanks');
    expect(tanks.content.routes[0].hideLine ?? false).toBe(false);
  });
});
