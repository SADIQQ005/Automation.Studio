import { describe, expect, it } from 'vitest';
import {
  distanceKm,
  eraFromGeoJson,
  findEra,
  findEraFeature,
  formatKm,
  newShape,
  parseDistance,
  ringPolygon,
  shapeGeometry,
  shapeOutline,
  shapeText,
  simplifyRing,
  taperedArrowPath,
} from './shapes';
import { buildMapStory, parseStoryScript, storyScriptFromSteps } from './story';
import { routeLegs } from './geometry';
import { findBuiltInIcon } from '../motion/icons';
import { defaultMapContent, newRoute } from './defaults';

const seoul = { label: 'Seoul', lat: 37.57, lon: 126.98 };
const pyongyang = { label: 'Pyongyang', lat: 39.04, lon: 125.76 };

describe('distances and rings', () => {
  it('measures great-circle distance in km', () => {
    // Seoul to Pyongyang is about 195 km.
    expect(distanceKm(seoul, pyongyang)).toBeGreaterThan(185);
    expect(distanceKm(seoul, pyongyang)).toBeLessThan(205);
    expect(formatKm(194.6)).toBe('195 KM');
    expect(formatKm(1243)).toBe('1,240 KM');
  });

  it('reads distances in km, miles and nautical miles', () => {
    expect(parseDistance('50 km')).toBe(50);
    expect(parseDistance('50km')).toBe(50);
    expect(parseDistance('100 mi')).toBeCloseTo(160.93, 1);
    expect(parseDistance('12 nm')).toBeCloseTo(22.22, 1);
    expect(parseDistance('far')).toBeNull();
  });

  it('draws a ring whose edge is the radius away from the centre', () => {
    const ring = ringPolygon(seoul, 50, 64);
    expect(ring.length).toBeGreaterThan(60);
    for (const [lon, lat] of ring.filter((_, index) => index % 8 === 0)) {
      expect(distanceKm(seoul, { label: '', lon, lat })).toBeCloseTo(50, 0);
    }
  });
});

describe('shape geometry', () => {
  it('closes an area and keeps its outline small (clockwise for d3)', () => {
    const area = newShape('area', [
      { label: '', lat: 51, lon: 2 },
      { label: '', lat: 49.7, lon: -1.9 },
      { label: '', lat: 47.2, lon: 6.1 },
    ]);
    const geo = shapeGeometry(area);
    expect(geo?.type).toBe('Polygon');
    const ring = (geo as { coordinates: [number, number][][] }).coordinates[0];
    expect(ring[0]).toEqual(ring[ring.length - 1]);
    let sum = 0;
    for (let index = 0; index < ring.length - 1; index += 1) sum += (ring[index + 1][0] - ring[index][0]) * (ring[index + 1][1] + ring[index][1]);
    expect(sum).toBeGreaterThan(0);
  });

  it('labels a measure with its length unless it has a label', () => {
    const measure = newShape('measure', [seoul, pyongyang]);
    expect(shapeText(measure)).toBe('195 KM');
    expect(shapeText({ ...measure, label: 'DMZ' })).toBe('DMZ');
    expect(shapeText({ ...measure, showLength: false })).toBe('');
    expect(shapeOutline(measure)[0].length).toBeGreaterThan(3);
  });

  it('makes a broad arrow that ends at the tip', () => {
    const path = taperedArrowPath([[[0, 0], [100, 0], [200, 20], [300, 0]]], 20);
    expect(path.startsWith('M')).toBe(true);
    expect(path.endsWith('Z')).toBe(true);
    expect(path).toContain('300.0,0.0');
    expect(taperedArrowPath([[[0, 0]]], 20)).toBe('');
  });
});

describe('era overlays', () => {
  const geojson = JSON.stringify({
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: { NAME: 'German Reich' }, geometry: { type: 'Polygon', coordinates: [[[6, 47], [6.01, 48], [6, 55], [19, 55], [19, 47], [6, 47]]] } },
      { type: 'Feature', properties: { NAME: 'Poland' }, geometry: { type: 'MultiPolygon', coordinates: [[[[19, 49], [19, 54], [24, 54], [24, 49], [19, 49]]]] } },
      { type: 'Feature', properties: { NAME: 'Danzig' }, geometry: { type: 'Point', coordinates: [18.6, 54.3] } },
    ],
  });

  it('imports named countries, simplified, and skips points', () => {
    const result = eraFromGeoJson('world_1938.geojson', geojson);
    expect(result.ok).toBe(true);
    expect(result.skipped).toBe(1);
    expect(result.era?.name).toBe('world_1938');
    expect(result.era?.features.map((feature) => feature.name)).toEqual(['German Reich', 'Poland']);
    expect(result.era?.enabled).toBe(false);
  });

  it('refuses files that are not a FeatureCollection', () => {
    expect(eraFromGeoJson('a.json', '{"type":"Feature"}').ok).toBe(false);
    expect(eraFromGeoJson('a.json', 'not json').ok).toBe(false);
  });

  it('finds an era and a country by a loose name', () => {
    const era = eraFromGeoJson('world_1938.geojson', geojson).era!;
    expect(findEra([era], '1938')?.id).toBe(era.id);
    // A later year falls back to the latest borders loaded before it.
    expect(findEra([era], '1945')?.id).toBe(era.id);
    expect(findEra([era], 'medieval')).toBeNull();
    expect(findEraFeature(era, 'german reich')?.name).toBe('German Reich');
    expect(findEraFeature(era, 'reich')?.name).toBe('German Reich');
  });

  it('simplifies a dense ring but keeps its ends', () => {
    const ring: [number, number][] = Array.from({ length: 101 }, (_, index) => [index / 10, index % 2 === 0 ? 0 : 0.001]);
    ring.push([10, 5], [0, 0]);
    const simple = simplifyRing(ring, 0.01);
    expect(simple.length).toBeLessThan(10);
    expect(simple[0]).toEqual(ring[0]);
    expect(simple[simple.length - 1]).toEqual(ring[ring.length - 1]);
  });
});

describe('story syntax for military maps', () => {
  it('reads a route through stops with an advance arrow', () => {
    const { steps, problems } = parseStoryScript('0:00 Caen -> Paris -> Berlin | advance');
    expect(problems).toEqual([]);
    expect(steps[0].kind).toBe('route');
    expect(steps[0].via?.map((place) => place.label)).toEqual(['Paris']);
    expect(steps[0].routeStyle).toBe('advance');
    expect(storyScriptFromSteps(steps)).toContain('-> Paris ->');
    expect(storyScriptFromSteps(steps)).toContain('| advance');
  });

  it('reads areas, boxes, lines, parallels, ranges and measures', () => {
    const script = [
      '0:00 South Korea | area "OCCUPIED" 38,126; 37,128; 36,127 hatched',
      '0:04 South Korea | box 38.6,124 to 37.4,129.6 "DMZ" | parallel 38 "38TH PARALLEL"',
      '0:08 Seoul | range 50 km "ARTILLERY RANGE" | measure Seoul -> Pyongyang',
      '0:12 Seoul | line "FRONT" 37.5,126.5; 37.8,127.5 dotted | range 100 mi from Pyongyang',
    ].join('\n');
    const { steps, problems } = parseStoryScript(script);
    expect(problems).toEqual([]);
    const shapes = steps.flatMap((step) => step.shapes ?? []);
    expect(shapes.map((shape) => shape.kind)).toEqual(['area', 'area', 'line', 'ring', 'measure', 'line', 'ring']);
    expect(shapes[0].hatched).toBe(true);
    expect(shapes[1].points).toHaveLength(4);
    expect(shapes[2].points[0].lat).toBe(38);
    expect(shapes[2].dash).toBe('dashed');
    expect(shapes[3].radiusKm).toBe(50);
    expect(shapes[3].points[0].label).toContain('Seoul');
    expect(shapes[5].dash).toBe('dotted');
    expect(shapes[6].radiusKm).toBeCloseTo(160.9, 0);
    // The beats write back out as typed.
    const again = parseStoryScript(storyScriptFromSteps(steps));
    expect(again.problems).toEqual([]);
    expect(again.steps.flatMap((step) => step.shapes ?? []).map((shape) => shape.kind)).toEqual(shapes.map((shape) => shape.kind));
  });

  it('takes a named point for a town the place list does not have', () => {
    const { steps, problems } = parseStoryScript('0:00 Berlin -> Lodz 51.76, 19.46 -> Warsaw | advance');
    expect(problems).toEqual([]);
    expect(steps[0].via?.[0]).toMatchObject({ label: 'Lodz', lat: 51.76, lon: 19.46 });
  });

  it('says what is wrong with a shape', () => {
    const { problems } = parseStoryScript('0:00 Seoul | area "X" 1,2; 3,4\n0:04 Seoul | range far\n0:08 Seoul | measure Seoul -> Atlantisville');
    expect(problems).toHaveLength(3);
  });

  it('builds shapes that stay with the subject and switch eras', () => {
    const content = defaultMapContent();
    const era = eraFromGeoJson(
      'world_1938.geojson',
      JSON.stringify({
        type: 'FeatureCollection',
        features: [{ type: 'Feature', properties: { NAME: 'German Reich' }, geometry: { type: 'Polygon', coordinates: [[[6, 47], [6, 55], [19, 55], [19, 47], [6, 47]]] } }],
      }),
    ).era!;
    const { steps } = parseStoryScript(
      ['0:00 Germany | era 1938 | historic "German Reich" hatched', '0:04 Poland | measure Berlin -> Warsaw', '0:08 world | era off'].join('\n'),
    );
    const canvas = { width: 1920, height: 1080, fps: 30, durationInFrames: 600 };
    const built = buildMapStory({ ...content, eras: [era] }, canvas, { ...content.story!, steps });
    const shapes = built.content.shapes ?? [];
    expect(shapes).toHaveLength(2);
    expect(shapes[0].polygons?.length).toBe(1);
    expect(shapes[0].hatched).toBe(true);
    expect(shapes[1].kind).toBe('measure');
    const builtEra = built.content.eras?.[0];
    expect(builtEra?.enabled).toBe(true);
    expect(builtEra?.exitFrame).not.toBeNull();
    // A rebuild replaces what the story made.
    const again = buildMapStory({ ...content, ...built.content }, canvas, { ...content.story!, steps, replaceAll: false });
    expect(again.content.shapes).toHaveLength(2);
  });

  it('warns when a historic country has no era', () => {
    const content = defaultMapContent();
    const { steps } = parseStoryScript('0:00 Germany | historic "German Reich"');
    const canvas = { width: 1920, height: 1080, fps: 30, durationInFrames: 600 };
    const built = buildMapStory(content, canvas, { ...content.story!, steps });
    expect(built.content.shapes).toHaveLength(0);
    expect(built.warnings.some((warning) => warning.includes('era'))).toBe(true);
  });
});

describe('routes through stops', () => {
  it('splits a route into legs', () => {
    const route = newRoute(seoul, { label: 'Busan', lat: 35.18, lon: 129.08 }, { via: [pyongyang] });
    const legs = routeLegs(route);
    expect(legs).toHaveLength(2);
    expect(legs[0].to.label).toBe('Pyongyang');
    expect(legs[1].from.label).toBe('Pyongyang');
  });
});

describe('military icons', () => {
  it('finds the military drawings by everyday names', () => {
    for (const [query, id] of [
      ['tank', 'icon:tank'],
      ['aircraft carrier', 'icon:aircraft-carrier'],
      ['submarine', 'icon:submarine'],
      ['fighter jet', 'icon:fighter-jet'],
      ['nuclear bomb', 'icon:warhead'],
      ['nuclear', 'icon:radiation'],
      ['nuclear plant', 'icon:power-plant'],
      ['troops', 'icon:troops'],
      ['radar', 'icon:radar'],
    ]) {
      expect(findBuiltInIcon(query)?.id).toBe(id);
    }
  });
});
