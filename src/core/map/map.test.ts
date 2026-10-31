import { describe, expect, it } from 'vitest';
import { SAMPLE_MAP_PROJECT } from '../project';
import { parseProject } from '../schema';
import { migrateProjectInput } from '../migrate';
import { SCHEMA_VERSION } from '../types';
import type { MapProject } from '../types';
import { withScaledDuration } from '../utils';
import { countryById, decodeRing, findCountry, mapCities, mapCountries, mapRivers, searchPlaces } from './data';
import {
  choroplethFills,
  choroplethLegend,
  choroplethPosition,
  formatChoroplethValue,
  parseChoropleth,
} from './choropleth';
import { defaultChoropleth, defaultMapContent, newHighlight, newRoute } from './defaults';
import {
  cameraStateAt,
  cameraTransform,
  createGlobeProjection,
  createMapProjection,
  globeRadius,
  globeRouteReveal,
  globeStateAt,
  nearestWrap,
  onVisibleHemisphere,
  worldBounds,
  wrapWidth,
  homeView,
  polylineLength,
  project,
  revealPolyline,
  routeSegments,
} from './geometry';
import { MAP_PALETTES } from './palettes';
import { exitFactorAt, itemEndFrame, pulseAt, visibilityAt } from './timing';
import { validateMap, validateMapAnimation } from './validate';

const canvas = { width: 1920, height: 1080, fps: 30, durationInFrames: 240 };

describe('map data', () => {
  it('decodes delta-encoded rings', () => {
    expect(decodeRing([1000, 2000, 500, -500])).toEqual([
      [1, 2],
      [1.5, 1.5],
    ]);
  });

  it('bundles every Natural Earth country with an id, a label point and polygons', () => {
    const countries = mapCountries();
    expect(countries.length).toBeGreaterThan(240);
    const ids = new Set(countries.map((country) => country.id));
    expect(ids.size).toBe(countries.length);
    for (const country of countries) {
      expect(country.polygons.length).toBeGreaterThan(0);
      expect(country.colorGroup).toBeGreaterThanOrEqual(1);
      expect(country.labelPoint[0]).toBeGreaterThanOrEqual(-180);
      expect(country.labelPoint[0]).toBeLessThanOrEqual(180);
    }
    expect(countryById('SGP')?.name).toBe('Singapore');
    expect(countryById('VAT')).toBeDefined();
  });

  it('bundles cities and rivers', () => {
    expect(mapCities().length).toBeGreaterThan(1000);
    expect(mapRivers().length).toBeGreaterThan(400);
    const abuja = mapCities().find((city) => city.name === 'Abuja');
    expect(abuja?.capital).toBe(true);
    expect(mapCities().find((city) => city.name === 'Lagos')?.capital).toBe(false);
  });

  it('matches countries by name, code, accent-free spelling and common name', () => {
    expect(findCountry('Nigeria')?.id).toBe('NGA');
    expect(findCountry('ng')?.id).toBe('NGA');
    expect(findCountry('NGA')?.id).toBe('NGA');
    expect(findCountry('United States')?.id).toBe('USA');
    expect(findCountry('USA')?.id).toBe('USA');
    expect(findCountry('UK')?.id).toBe('GBR');
    expect(findCountry('cote divoire')?.id).toBe('CIV');
    expect(findCountry("Côte d'Ivoire")?.id).toBe('CIV');
    expect(findCountry('France')?.id).toBe('FRA');
    expect(findCountry('fr')?.id).toBe('FRA');
    expect(findCountry('South Korea')?.id).toBe('KOR');
    expect(findCountry('Atlantis')).toBeNull();
    expect(findCountry('  ')).toBeNull();
  });

  it('searches countries and cities, exact matches first', () => {
    const results = searchPlaces('lagos');
    expect(results[0].label).toBe('Lagos');
    expect(results[0].kind).toBe('city');
    const japan = searchPlaces('Japan');
    expect(japan[0].kind).toBe('country');
    expect(japan[0].countryId).toBe('JPN');
    expect(searchPlaces('')).toHaveLength(0);
  });
});

describe('map palettes', () => {
  it('offers several complete palettes', () => {
    expect(MAP_PALETTES.length).toBeGreaterThanOrEqual(5);
    for (const palette of MAP_PALETTES) {
      expect(palette.colors.landPalette.length).toBeGreaterThanOrEqual(5);
      for (const value of Object.values(palette.colors).flat()) {
        expect(/^#[0-9A-Fa-f]{6}$/.test(value)).toBe(true);
      }
    }
  });
});

describe('map choropleth', () => {
  const config = { ...defaultChoropleth(), enabled: true };

  it('parses a header, names, codes and units, and reports what it could not use', () => {
    const parsed = parseChoropleth(
      ['Country,Growth', 'Nigeria,2.9%', 'DEU,-0.3', 'Atlantis,4', 'Japan,n/a', 'France,abc', 'Nigeria,3.1'].join('\n'),
    );
    expect(parsed.hasHeader).toBe(true);
    expect(parsed.rows.map((row) => row.countryId)).toEqual(['DEU', 'NGA']);
    expect(parsed.rows.find((row) => row.countryId === 'NGA')?.value).toBe(3.1);
    expect(parsed.unmatched).toHaveLength(1);
    expect(parsed.unmatched[0].label).toBe('Atlantis');
    expect(parsed.invalid).toHaveLength(1);
    expect(parsed.duplicates).toEqual(['Nigeria']);
  });

  it('reads tab-separated tables without a header and thousands separators', () => {
    const parsed = parseChoropleth('Brazil\t"1,250"\nIndia\t980');
    expect(parsed.hasHeader).toBe(false);
    expect(parsed.rows.map((row) => row.value)).toEqual([1250, 980]);
  });

  it('places values on linear, stepped and quantile scales', () => {
    const parsed = parseChoropleth('A,0\nUSA,0\nFrance,5\nGermany,10');
    const rows = parsed.rows;
    expect(rows).toHaveLength(3);
    const domain = { min: 0, max: 10 };
    expect(choroplethPosition(5, rows, domain, config)).toBeCloseTo(0.5);
    expect(choroplethPosition(10, rows, domain, { ...config, steps: 4 })).toBeCloseTo(1);
    expect(choroplethPosition(4.9, rows, domain, { ...config, steps: 4 })).toBeCloseTo(1 / 3);
    expect(choroplethPosition(5, rows, domain, { ...config, scale: 'quantile' })).toBeCloseTo(0.5);
  });

  it('staggers the reveal in the chosen order', () => {
    const parsed = parseChoropleth('Brazil,3\nIndia,1\nJapan,2');
    const ascending = choroplethFills(parsed, { ...config, order: 'ascending', staggerFrames: 4 });
    expect(ascending.map((fill) => fill.countryId)).toEqual(['IND', 'JPN', 'BRA']);
    expect(ascending.map((fill) => fill.delay)).toEqual([0, 4, 8]);
    const together = choroplethFills(parsed, { ...config, order: 'together', staggerFrames: 4 });
    expect(together.every((fill) => fill.delay === 0)).toBe(true);
    const westEast = choroplethFills(parsed, { ...config, order: 'west-to-east' });
    expect(westEast[0].countryId).toBe('BRA');
  });

  it('formats legend values and builds stepped and continuous legends', () => {
    expect(formatChoroplethValue(1234.5, { ...config, decimals: 1, unit: '%', prefix: '' })).toBe('1,234.5%');
    expect(formatChoroplethValue(3, { ...config, decimals: 0, unit: 'bn', prefix: '$' })).toBe('$3 bn');
    const parsed = parseChoropleth('Brazil,3\nIndia,1\nJapan,2');
    expect(choroplethLegend(parsed, config)?.continuous).toBe(true);
    const stepped = choroplethLegend(parsed, { ...config, steps: 5 });
    expect(stepped?.continuous).toBe(false);
    expect(stepped?.stops).toHaveLength(5);
  });
});

describe('map geometry', () => {
  const style = defaultMapContent().style;
  const projection = createMapProjection(style, canvas);

  it('covers the whole frame in the fill shape, at every zoom and position', () => {
    for (const name of ['mercator', 'equirectangular'] as const) {
      const fillStyle = { ...style, shape: 'fill' as const, projection: name };
      const fitted = createMapProjection(fillStyle, canvas);
      const bounds = worldBounds(fillStyle, fitted);
      const wrap = wrapWidth(fillStyle, fitted)!;
      expect(wrap).toBeGreaterThanOrEqual(canvas.width - 1);
      expect(bounds[1][1] - bounds[0][1]).toBeGreaterThanOrEqual(canvas.height - 1);
      for (const keyframe of [
        { id: 'a', frame: 0, lon: 0, lat: 84, zoom: 1 },
        { id: 'b', frame: 0, lon: 0, lat: -60, zoom: 0.5 },
        { id: 'c', frame: 0, lon: 170, lat: 0, zoom: 6 },
      ]) {
        const state = cameraStateAt(0, { ...defaultMapContent().camera, keyframes: [keyframe] }, fitted, canvas, {
          wrap,
          bounds,
        });
        const top = state.cy - canvas.height / 2 / state.zoom;
        const bottom = state.cy + canvas.height / 2 / state.zoom;
        expect(top).toBeGreaterThanOrEqual(bounds[0][1] - 0.01);
        expect(bottom).toBeLessThanOrEqual(bounds[1][1] + 0.01);
        expect(canvas.width / state.zoom).toBeLessThanOrEqual(wrap + 0.01);
      }
    }
  });

  it('takes the short way round a wrapping map', () => {
    const fillStyle = { ...style, shape: 'fill' as const, projection: 'mercator' as const, centralMeridian: 10 };
    const fitted = createMapProjection(fillStyle, canvas);
    const wrap = wrapWidth(fillStyle, fitted)!;
    const camera = {
      ...defaultMapContent().camera,
      path: 'direct' as const,
      easing: 'linear' as const,
      keyframes: [
        { id: 'a', frame: 0, lon: 140, lat: 35, zoom: 3 },
        { id: 'b', frame: 100, lon: -120, lat: 35, zoom: 3 },
      ],
    };
    const start = cameraStateAt(0, camera, fitted, canvas, { wrap });
    const middle = cameraStateAt(50, camera, fitted, canvas, { wrap });
    // Halfway across the Pacific is the antimeridian (180°), not the Atlantic.
    const antimeridian = project(fitted, 179.99, 35)![0];
    const distance = Math.abs(nearestWrap(middle.cx, antimeridian, wrap) - antimeridian);
    expect(distance).toBeLessThan(wrap * 0.05);
    expect(start.zoom).toBeCloseTo(3);
  });

  it('turns the globe towards each keyframe and pulls out in flight', () => {
    const globeStyle = { ...style, shape: 'globe' as const };
    const camera = {
      ...defaultMapContent().camera,
      path: 'fly' as const,
      keyframes: [
        { id: 'a', frame: 0, lon: 3.4, lat: 6.5, zoom: 2 },
        { id: 'b', frame: 100, lon: 121.5, lat: 31.2, zoom: 2 },
      ],
    };
    const start = globeStateAt(0, camera, globeStyle);
    expect(start.lon).toBeCloseTo(3.4);
    const middle = globeStateAt(50, camera, globeStyle);
    expect(middle.zoom).toBeLessThan(2);
    const end = globeStateAt(100, camera, globeStyle);
    const projection = createGlobeProjection(globeStyle, canvas, end);
    const centre = project(projection, 121.5, 31.2)!;
    expect(centre[0]).toBeCloseTo(canvas.width / 2, 0);
    expect(centre[1]).toBeCloseTo(canvas.height / 2, 0);
    expect(onVisibleHemisphere(end, 121.5, 31.2)).toBe(true);
    expect(onVisibleHemisphere(end, -58, -20)).toBe(false);
    expect(globeRadius(globeStyle, canvas, 1)).toBeCloseTo((canvas.height / 2) * globeStyle.globeSize);
  });

  it('draws only the visible part of a route on the globe', () => {
    const globeStyle = { ...style, shape: 'globe' as const };
    const state = { lon: 0, lat: 20, zoom: 1 };
    const projection = createGlobeProjection(globeStyle, canvas, state);
    const route = newRoute({ label: 'Lagos', lon: 3.4, lat: 6.5 }, { label: 'Tokyo', lon: 139.7, lat: 35.7 });
    const half = globeRouteReveal(route, projection, state, 0.3);
    expect(half.segments.length).toBeGreaterThan(0);
    expect(half.tip).not.toBeNull();
    const all = globeRouteReveal(route, projection, state, 1);
    expect(all.tip).toBeNull(); // Tokyo is on the far side.
  });

  it('fits the world view inside the canvas for every projection', () => {
    for (const name of ['natural-earth', 'equal-earth', 'equirectangular', 'mercator'] as const) {
      for (const showAntarctica of [false, true]) {
        const fitted = createMapProjection({ ...style, shape: 'oval', projection: name, showAntarctica }, canvas);
        for (const [lon, lat] of [
          [style.centralMeridian - 179, 0],
          [style.centralMeridian + 179, 0],
          [style.centralMeridian, 80],
        ]) {
          const point = project(fitted, lon, lat);
          expect(point).not.toBeNull();
          expect(point![0]).toBeGreaterThanOrEqual(-1);
          expect(point![0]).toBeLessThanOrEqual(canvas.width + 1);
          expect(point![1]).toBeGreaterThanOrEqual(-1);
          expect(point![1]).toBeLessThanOrEqual(canvas.height + 1);
        }
      }
    }
  });

  it('aims zoom 1 at the centre of the world view', () => {
    const home = homeView(projection, canvas);
    const state = cameraStateAt(
      0,
      { ...defaultMapContent().camera, keyframes: [{ id: 'a', frame: 0, zoom: 1, ...home }] },
      projection,
      canvas,
    );
    expect(state.cx).toBeCloseTo(canvas.width / 2, 0);
    expect(state.cy).toBeCloseTo(canvas.height / 2, 0);
    const transform = cameraTransform(state, canvas);
    expect(transform.k).toBe(1);
    expect(Math.abs(transform.tx)).toBeLessThan(1);
  });

  it('passes through every keyframe and flies out between distant ones', () => {
    const camera = {
      ...defaultMapContent().camera,
      keyframes: [
        { id: 'a', frame: 0, lon: -70, lat: 40, zoom: 4 },
        { id: 'b', frame: 100, lon: 120, lat: 30, zoom: 4 },
      ],
    };
    const tokyoish = project(projection, 120, 30)!;
    const end = cameraStateAt(100, camera, projection, canvas);
    expect(end.zoom).toBeCloseTo(4);
    expect(end.cx).toBeCloseTo(tokyoish[0]);
    const flyMid = cameraStateAt(50, { ...camera, path: 'fly' }, projection, canvas);
    const directMid = cameraStateAt(50, { ...camera, path: 'direct' }, projection, canvas);
    expect(flyMid.zoom).toBeLessThan(4);
    expect(directMid.zoom).toBeCloseTo(4);
    const before = cameraStateAt(-10, camera, projection, canvas);
    expect(before.zoom).toBeCloseTo(4);
  });

  it('holds the first keyframe when the camera is switched off', () => {
    const camera = {
      ...defaultMapContent().camera,
      enabled: false,
      keyframes: [
        { id: 'a', frame: 0, lon: 0, lat: 0, zoom: 2 },
        { id: 'b', frame: 100, lon: 100, lat: 0, zoom: 5 },
      ],
    };
    expect(cameraStateAt(100, camera, projection, canvas).zoom).toBeCloseTo(2);
  });

  it('draws routes as great circles, arcs and straight lines', () => {
    const route = newRoute({ label: 'Shanghai', lon: 121.47, lat: 31.23 }, { label: 'Rotterdam', lon: 4.48, lat: 51.92 });
    const great = routeSegments(route, projection);
    const arc = routeSegments({ ...route, curve: 'arc' }, projection);
    const straight = routeSegments({ ...route, curve: 'straight' }, projection);
    expect(great.length).toBeGreaterThan(0);
    expect(straight[0]).toHaveLength(2);
    expect(polylineLength(arc)).toBeGreaterThan(polylineLength(straight));
    const pacific = routeSegments(
      newRoute({ label: 'Tokyo', lon: 139.7, lat: 35.7 }, { label: 'LA', lon: -118.2, lat: 34 }),
      projection,
    );
    // With the map centred on Europe, the Pacific crossing leaves one edge and re-enters at the other.
    expect(pacific.length).toBe(2);
  });

  it('reveals a polyline by length and reports its tip', () => {
    const segments: [number, number][][] = [
      [
        [0, 0],
        [10, 0],
        [10, 10],
      ],
    ];
    const half = revealPolyline(segments, 0.5);
    expect(half.tip).toEqual([10, 0]);
    expect(polylineLength(half.segments)).toBeCloseTo(10);
    const quarter = revealPolyline(segments, 0.25);
    expect(quarter.tip![0]).toBeCloseTo(5);
    expect(revealPolyline(segments, 0).segments).toHaveLength(0);
    expect(revealPolyline(segments, 1).angle).toBeCloseTo(Math.PI / 2);
  });
});

describe('map timing', () => {
  const timing = { startFrame: 10, durationInFrames: 10, easing: 'linear' as const };

  it('fades in, staggers and fades out', () => {
    expect(visibilityAt(5, timing, null, 10)).toBe(0);
    expect(visibilityAt(15, timing, null, 10)).toBeCloseTo(0.5);
    expect(visibilityAt(25, timing, null, 10, 10)).toBeCloseTo(0.5);
    expect(visibilityAt(200, timing, null, 10)).toBe(1);
    expect(exitFactorAt(55, 50, 10, timing)).toBeCloseTo(0.5);
    expect(visibilityAt(70, timing, 50, 10)).toBe(0);
  });

  it('shows a zero-duration item at once', () => {
    expect(visibilityAt(10, { ...timing, durationInFrames: 0 }, null, 0)).toBe(1);
  });

  it('pulses deterministically', () => {
    expect(pulseAt(0, 40)).toBeCloseTo(0);
    expect(pulseAt(20, 40)).toBeCloseTo(1);
    expect(pulseAt(40, 40)).toBeCloseTo(0);
  });

  it('knows when a staggered item finishes', () => {
    expect(itemEndFrame(timing, 3, 5, null, 0)).toBe(30);
    expect(itemEndFrame(timing, 3, 5, 100, 20)).toBe(120);
  });
});

describe('map project', () => {
  it('ships a valid sample with routes, markers and highlights and no blocking issues', () => {
    expect(SAMPLE_MAP_PROJECT.compositionType).toBe('map');
    expect(SAMPLE_MAP_PROJECT.content.routes.length).toBeGreaterThan(0);
    const issues = validateMap({
      content: SAMPLE_MAP_PROJECT.content,
      animation: SAMPLE_MAP_PROJECT.animation,
      canvas: SAMPLE_MAP_PROJECT.canvas,
      assets: SAMPLE_MAP_PROJECT.assets,
    });
    expect(issues.filter((issue) => issue.severity === 'error')).toHaveLength(0);
    expect(validateMapAnimation(SAMPLE_MAP_PROJECT.animation, SAMPLE_MAP_PROJECT.canvas)).toHaveLength(0);
  });

  it('fills in defaults for a sparse map project', () => {
    const { content, animation, ...rest } = SAMPLE_MAP_PROJECT;
    void content;
    void animation;
    const result = parseProject({ ...rest, content: { camera: { keyframes: [] } }, animation: {} });
    expect(result.ok).toBe(true);
    if (result.ok && result.project.compositionType === 'map') {
      expect(result.project.content.style.projection).toBe('mercator');
      expect(result.project.content.style.shape).toBe('fill');
      expect(result.project.content.choropleth.enabled).toBe(false);
      expect(result.project.animation.intro.durationInFrames).toBeGreaterThanOrEqual(0);
    }
  });

  it('blocks the relief style until a relief image is imported', () => {
    const content = {
      ...SAMPLE_MAP_PROJECT.content,
      style: { ...SAMPLE_MAP_PROJECT.content.style, mode: 'relief' as const },
    };
    const issues = validateMap({
      content,
      animation: SAMPLE_MAP_PROJECT.animation,
      canvas,
      assets: [],
    });
    expect(issues.some((issue) => issue.code === 'no-relief-image' && issue.severity === 'error')).toBe(true);
  });

  it('warns about empty highlights, unknown countries and unmatched data rows', () => {
    const content = {
      ...SAMPLE_MAP_PROJECT.content,
      highlights: [newHighlight([]), newHighlight(['XXX'])],
      choropleth: { ...defaultChoropleth(), enabled: true, rawInput: 'Atlantis,3' },
    };
    const codes = validateMap({ content, animation: SAMPLE_MAP_PROJECT.animation, canvas, assets: [] }).map(
      (issue) => issue.code,
    );
    expect(codes).toContain('highlight-empty');
    expect(codes).toContain('highlight-unknown-country');
    expect(codes).toContain('choropleth-unmatched');
    expect(codes).toContain('choropleth-empty');
  });

  it('rejects impossible camera keyframes', () => {
    const content = {
      ...SAMPLE_MAP_PROJECT.content,
      camera: {
        ...SAMPLE_MAP_PROJECT.content.camera,
        keyframes: [{ id: 'a', frame: 0, lon: 0, lat: 120, zoom: 0 }],
      },
    };
    const codes = validateMap({ content, animation: SAMPLE_MAP_PROJECT.animation, canvas, assets: [] }).map(
      (issue) => issue.code,
    );
    expect(codes).toContain('camera-lat');
    expect(codes).toContain('camera-zoom');
  });

  it('scales every map timing when the clip length changes', () => {
    const scaled = withScaledDuration(SAMPLE_MAP_PROJECT, 480) as MapProject;
    expect(scaled.canvas.durationInFrames).toBe(480);
    expect(scaled.content.camera.keyframes[1].frame).toBe(SAMPLE_MAP_PROJECT.content.camera.keyframes[1].frame * 2);
    expect(scaled.content.routes[0].timing.startFrame).toBe(SAMPLE_MAP_PROJECT.content.routes[0].timing.startFrame * 2);
    expect(scaled.content.highlights[0].staggerFrames).toBe(SAMPLE_MAP_PROJECT.content.highlights[0].staggerFrames * 2);
  });

  it('migrates version 7 projects to the current schema unchanged', () => {
    const result = migrateProjectInput({ schemaVersion: 7, compositionType: 'chart', name: 'x' });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.raw.schemaVersion).toBe(SCHEMA_VERSION);
  });
});

describe('map lines', () => {
  it('splits outlines into shared land borders and coastline', async () => {
    const { mapLines } = await import('./data');
    const { borders, coast } = mapLines();
    expect(borders.length).toBeGreaterThan(300);
    expect(coast.length).toBeGreaterThan(1000);
    const pairs = new Set(borders.map((border) => border.countries.join('-')));
    expect(pairs.has('CAN-USA')).toBe(true);
    expect(pairs.has('BEN-NGA')).toBe(true);
    // Every border is listed once, from the alphabetically first country.
    for (const border of borders) expect(border.countries[0] < border.countries[1]).toBe(true);
  });
});

describe('map winding', () => {
  it('never lets a country cover more than a hemisphere, at any detail level', async () => {
    const { geoArea } = await import('d3');
    const { mapDetailLevel, MAP_DETAIL_TOLERANCES } = await import('./data');
    for (const tolerance of MAP_DETAIL_TOLERANCES) {
      for (const country of mapDetailLevel(tolerance).countries) {
        for (const polygon of country.polygons) {
          expect(geoArea({ type: 'Polygon', coordinates: polygon })).toBeLessThanOrEqual(2 * Math.PI);
        }
      }
    }
  });
});

describe('map spread (invasion) reveal', () => {
  const inside = (path: string, point: [number, number]) => {
    const points = path
      .replace(/[MZ]/g, '')
      .split('L')
      .map((pair) => pair.split(',').map(Number) as [number, number]);
    let hit = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
      const [xi, yi] = points[i];
      const [xj, yj] = points[j];
      if (yi > point[1] !== yj > point[1] && point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  };
  const bounds: [[number, number], [number, number]] = [
    [100, 100],
    [300, 200],
  ];
  const corners: [number, number][] = [
    [100, 100],
    [300, 100],
    [100, 200],
    [300, 200],
  ];

  it('takes nothing before it starts and everything when it finishes', async () => {
    const { spreadShapes } = await import('./spread');
    for (const shape of ['radial', 'sweep'] as const) {
      for (const roughness of [0, 0.5, 1]) {
        const base = { shape, origin: [120, 150] as [number, number], bounds, angle: 30, roughness, seed: 0.42 };
        expect(spreadShapes({ ...base, progress: 0 }).clip).toBe('');
        const done = spreadShapes({ ...base, progress: 1 });
        for (const corner of corners) expect(inside(done.clip, corner)).toBe(true);
      }
    }
  });

  it('advances from the origin, and a sweep travels in its direction', async () => {
    const { spreadShapes } = await import('./spread');
    const radial = spreadShapes({ shape: 'radial', origin: [110, 150], bounds, progress: 0.3, angle: 0, roughness: 0, seed: 0.1 });
    expect(inside(radial.clip, [115, 150])).toBe(true);
    expect(inside(radial.clip, [290, 150])).toBe(false);
    // Sweeping east: the west side is taken first.
    const east = spreadShapes({ shape: 'sweep', origin: [0, 0], bounds, progress: 0.4, angle: 0, roughness: 0, seed: 0.1 });
    expect(inside(east.clip, [110, 150])).toBe(true);
    expect(inside(east.clip, [290, 150])).toBe(false);
    // Sweeping north: the bottom (south) is taken first.
    const north = spreadShapes({ shape: 'sweep', origin: [0, 0], bounds, progress: 0.4, angle: 90, roughness: 0, seed: 0.1 });
    expect(inside(north.clip, [200, 195])).toBe(true);
    expect(inside(north.clip, [200, 105])).toBe(false);
    expect(east.front.startsWith('M')).toBe(true);
  });

  it('is deterministic for a seed', async () => {
    const { spreadShapes, hashSeed } = await import('./spread');
    const input = { shape: 'radial' as const, origin: [150, 150] as [number, number], bounds, progress: 0.5, angle: 0, roughness: 0.7, seed: hashSeed('hl-1|UKR') };
    expect(spreadShapes(input).clip).toBe(spreadShapes(input).clip);
  });
});
