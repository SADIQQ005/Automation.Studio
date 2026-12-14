import { typographyVars } from '../../core/fonts';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AbsoluteFill, continueRender, delayRender, getRemotionEnvironment, useCurrentFrame } from 'remotion';
import { geoDistance, geoGraticule, geoPath } from 'd3';
import type { GeoProjection } from 'd3';
import type {
  AssetRef,
  CanvasSettings,
  MapLabelStyle,
  MapProject,
  MapRoute,
  MapStyle,
  MapTextPosition,
  MapCorner,
  MapStoryStep,
} from '../../core/types';
import { parseMap } from '../../core/schema';
import { progressAt } from '../../core/animation';
import { isDarkColor } from '../../core/utils';
import { movingTextureEnabled } from '../../core/background';
import {
  CONTINENTS,
  countryById,
  detailForPixelsPerDegree,
  mapCountries,
  mapDetailCaps,
  mapDetailLevel,
  mapRivers,
} from '../../core/map/data';
import type { SphericalCap } from '../../core/map/data';
import type { LonLat } from '../../core/map/data';
import {
  cameraStateAt,
  cameraTransform,
  createGlobeProjection,
  createMapProjection,
  globeRadius,
  globeRouteReveal,
  globeStateAt,
  graticulePath,
  nearestWrap,
  onVisibleHemisphere,
  polylinePath,
  project as projectPoint,
  revealPolyline,
  routeSegments,
  sortedCameraKeyframes,
  toScreen,
  transformSegments,
  unwrappedRouteSegments,
  worldBounds,
  worldOutlinePath,
  wrapWidth,
} from '../../core/map/geometry';
import type { CameraTransform, GlobeState, Point, RevealedPolyline } from '../../core/map/geometry';
import { OPENING_SECONDS, entranceAt, exitFactorAt, pulseAt, visibilityAt } from '../../core/map/timing';
import {
  choroplethFills,
  choroplethLegend,
  formatChoroplethValue,
  parseChoropleth,
} from '../../core/map/choropleth';
import { mapReliefAsset, validateMap } from '../../core/map/validate';
import { reprojectEquirectangular } from '../../core/map/relief';
import { hashSeed, pathFrontAt, spreadShapes } from '../../core/map/spread';
import { BackgroundLayer } from '../background/BackgroundLayer';
import { iconDataUrl, iconMarkup } from '../../core/motion/icons';
import { findFlag, flagDataUrl, flagMarkup } from '../../core/infographic/flags';
import { formatMeterValue, gaugeDash, gaugePoint, meterFraction } from '../../core/infographic/meters';
import { EDIT_MAP_PALETTE, mapAccentsFor, shade } from '../../core/map/palettes';
import type { MapHeadline } from '../../core/types';
import { TerrainLayer } from './Terrain';
import { BadgeLayer } from './Badges';
import { measureText } from './measure';
import { TaperedLine, travelCurveThrough, travelPointAt } from './TravelLine';
/** How far the atlas travel line swings out to each side, as a share of each leg's length. */
const TRAVEL_BEND = 0.22;
import type { MapStateLabel } from '../../core/types';
import { mainPolygonsLonLat } from '../../core/map/story';
import { PLATE_COLOR, defaultMapWatermark, watermarkAsset } from '../../core/map/badges';
import { shapeGeometry, shapeLabelPoint, shapeOutline, shapeText } from '../../core/map/shapes';
import { defaultLabelStyle } from '../../core/map/defaults';

const ANTARCTICA = 'ATA';
/** How long a headline stays up when its beat does not say "until". */
export const HEADLINE_HOLD_SECONDS = 4;
const LABEL_GAP = 10;
const EDGE_MARGIN = 72;
/** Upper bound on the reprojected flat relief image, so large fills stay within memory. */
const MAX_RELIEF_PIXELS = 16_000_000;

interface CountryShape {
  id: string;
  d: string;
  colorGroup: number;
  continent: string;
  labelPoint: LonLat;
}

interface MapGeometry {
  projection: GeoProjection;
  outline: string;
  countries: CountryShape[];
  landPath: string;
  /** Borders and coastline cut into map tiles, so the browser only draws the tiles in view. */
  borders: string[];
  coast: string[];
  /** The same lines in much smaller tiles, for close-ups: a tile only partly in view is still stroked whole. */
  bordersFine: string[];
  coastFine: string[];
}

/**
 * Cuts lines into pieces of at most a few hundred points and groups the pieces
 * by the map tile (in degrees) they start in, one path per tile. A single path
 * for every border in the world has to be drawn whole on every frame, even
 * zoomed in on Korea; tiles off screen are skipped by the browser, which made
 * close-up frames about forty times quicker to draw.
 */
export function tileLines(lines: LonLat[][], cellDegrees = 10, maxPoints = 160): LonLat[][][] {
  const cells = new Map<string, LonLat[][]>();
  for (const line of lines) {
    for (let start = 0; start < line.length - 1; start += maxPoints - 1) {
      const piece = line.slice(start, start + maxPoints);
      if (piece.length < 2) continue;
      const [lon, lat] = piece[0];
      const key = `${Math.floor(lon / cellDegrees)}|${Math.floor(lat / cellDegrees)}`;
      const list = cells.get(key);
      if (list) list.push(piece);
      else cells.set(key, [piece]);
    }
  }
  return [...cells.values()];
}

/**
 * A path context that writes rounded coordinates and drops points that land
 * within a fraction of a pixel of the previous one, so a whole globe of
 * outlines stays a compact string.
 */
class ThinPath {
  private parts: string[] = [];
  private lastX = Number.NaN;
  private lastY = Number.NaN;
  private pendingX = Number.NaN;
  private pendingY = Number.NaN;
  constructor(private readonly minStep: number) {}
  moveTo(x: number, y: number) {
    this.flushPending();
    this.parts.push(`M${x.toFixed(1)},${y.toFixed(1)}`);
    this.lastX = x;
    this.lastY = y;
  }
  lineTo(x: number, y: number) {
    if (Math.abs(x - this.lastX) < this.minStep && Math.abs(y - this.lastY) < this.minStep) {
      this.pendingX = x;
      this.pendingY = y;
      return;
    }
    this.parts.push(`L${x.toFixed(1)},${y.toFixed(1)}`);
    this.lastX = x;
    this.lastY = y;
    this.pendingX = Number.NaN;
  }
  closePath() {
    this.flushPending();
    this.parts.push('Z');
  }
  arc() {}
  rect() {}
  private flushPending() {
    if (!Number.isNaN(this.pendingX)) {
      this.parts.push(`L${this.pendingX.toFixed(1)},${this.pendingY.toFixed(1)}`);
      this.pendingX = Number.NaN;
    }
  }
  result(): string {
    this.flushPending();
    const out = this.parts.join('');
    this.parts = [];
    return out;
  }
}

/**
 * Country paths, borders and coastline for one projection. `detail` picks a
 * simplified level (in degrees) and `thin` drops sub-pixel steps; both are
 * used for the globe, which is rebuilt every frame as it turns.
 */
function buildGeometry(
  projection: GeoProjection,
  style: MapStyle,
  canvas: CanvasSettings,
  detail = 0,
  thin = 0,
  view: { center: LonLat; angle: number } | null = null,
): MapGeometry {
  // On the globe, anything wholly behind the horizon or outside the frame is skipped.
  const inView = (cap: SphericalCap | undefined): boolean =>
    !view || !cap || geoDistance(view.center, cap.center) - cap.radius < view.angle;
  const { showAntarctica } = style;
  const thinner = thin > 0 ? new ThinPath(thin) : null;
  const plain = geoPath(projection);
  const thinPath = thinner ? geoPath(projection, thinner as unknown as CanvasRenderingContext2D) : null;
  const path = (object: Parameters<typeof plain>[0]): string => {
    if (!thinPath || !thinner) return plain(object) ?? '';
    thinPath(object);
    return thinner.result();
  };
  const level = mapDetailLevel(detail);
  const caps = view ? mapDetailCaps(level) : null;
  const meta = new Map(mapCountries().map((country) => [country.id, country]));
  const countries: CountryShape[] = level.countries
    .filter((country, index) => (showAntarctica || country.id !== ANTARCTICA) && inView(caps?.countries[index]))
    .map((country) => {
      const info = meta.get(country.id)!;
      return {
        id: country.id,
        d: path({ type: 'MultiPolygon', coordinates: country.polygons }),
        colorGroup: info.colorGroup,
        continent: info.continent,
        labelPoint: info.labelPoint,
      };
    });
  const lines = level;
  const tiled = (list: LonLat[][], cell = 10, points = 160) => tileLines(list, cell, points).map((tile) => path({ type: 'MultiLineString', coordinates: tile })).filter(Boolean);
  const borderLines = (fine: boolean) => tiled(
    lines.borders
      .filter(
        (border, index) =>
          (showAntarctica || !border.countries.includes(ANTARCTICA)) && inView(caps?.borders[index]),
      )
      .map((border) => border.line),
    fine ? 4 : 10,
    fine ? 60 : 160,
  );
  const coastLines = (fine: boolean) => tiled(
    lines.coast
      .filter((line, index) => (showAntarctica || line.countryId !== ANTARCTICA) && inView(caps?.coast[index]))
      .map((line) => line.line),
    fine ? 4 : 10,
    fine ? 60 : 160,
  );
  const borders = tiled(
    lines.borders
      .filter(
        (border, index) =>
          (showAntarctica || !border.countries.includes(ANTARCTICA)) && inView(caps?.borders[index]),
      )
      .map((border) => border.line),
  );
  const coast = tiled(
    lines.coast
      .filter((line, index) => (showAntarctica || line.countryId !== ANTARCTICA) && inView(caps?.coast[index]))
      .map((line) => line.line),
  );
  return {
    projection,
    outline: worldOutlinePath(style, projection, canvas),
    countries,
    landPath: countries.map((country) => country.d).join(''),
    borders,
    coast,
    // The globe is rebuilt every frame and is never close in, so only the flat map gets fine tiles.
    bordersFine: view ? borders : borderLines(true),
    coastFine: view ? coast : coastLines(true),
  };
}

/**
 * All land, one path per country. A single path joining every country has to be drawn whole on
 * every frame, even zoomed in on one town, which made each frame of a zoom several times slower;
 * separate paths off screen are skipped by the browser.
 */
function landPaths(geometry: MapGeometry): React.ReactNode {
  return geometry.countries.map((country) => <path key={country.id} d={country.d} />);
}

/** Each country's longitude/latitude box, for picking the land near a shape. */
let countryBoxCache: Map<string, [number, number, number, number]> | null = null;
function countryBoxes(): Map<string, [number, number, number, number]> {
  if (countryBoxCache) return countryBoxCache;
  countryBoxCache = new Map(
    mapCountries().map((country) => {
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (const polygon of country.polygons) {
        for (const [lon, lat] of polygon[0] ?? []) {
          x0 = Math.min(x0, lon);
          x1 = Math.max(x1, lon);
          y0 = Math.min(y0, lat);
          y1 = Math.max(y1, lat);
        }
      }
      return [country.id, [x0, y0, x1, y1]] as const;
    }),
  );
  return countryBoxCache;
}

function polygonsBox(polygons: [number, number][][][], pad = 0): [number, number, number, number] {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const polygon of polygons) {
    for (const [lon, lat] of polygon[0] ?? []) {
      x0 = Math.min(x0, lon);
      x1 = Math.max(x1, lon);
      y0 = Math.min(y0, lat);
      y1 = Math.max(y1, lat);
    }
  }
  return [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
}

const boxesMeet = (a: [number, number, number, number], b: [number, number, number, number]) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
const samePolygons = (a: [number, number][][][], b: [number, number][][][]) =>
  a.length === b.length && a[0]?.[0]?.length === b[0]?.[0]?.length && a[0]?.[0]?.[0]?.[0] === b[0]?.[0]?.[0]?.[0] && a[0]?.[0]?.[0]?.[1] === b[0]?.[0]?.[0]?.[1];

/**
 * The paths that fill a historical country along the map's own coastline:
 * the modern land near it, the country itself, and its era neighbours. The
 * fill is the modern land, masked to the country grown a few pixels outward,
 * with the neighbours cut back out, so it meets the coast exactly (no spill
 * into the sea, no slivers of bare coast) while its inland frontiers stay
 * the era's.
 */
interface EraFillPaths {
  land: string;
  feature: string;
  neighbours: string;
  /** A drawn area: fill stops exactly at its edge. */
  exact?: boolean;
}

/** Two #rrggbb colours mixed, a of the way from the first to the second; null if either is another form. */
function mixHex(from: string, to: string, a: number): string {
  const p = /^#([0-9a-f]{6})$/i.exec(from);
  const q = /^#([0-9a-f]{6})$/i.exec(to);
  if (!p || !q) return from;
  const x = parseInt(p[1], 16);
  const y = parseInt(q[1], 16);
  const channel = (shift: number) => Math.round(((x >> shift) & 255) * (1 - a) + ((y >> shift) & 255) * a);
  return `#${[16, 8, 0].map((shift) => channel(shift).toString(16).padStart(2, '0')).join('')}`;
}
const isHex = (color: string) => /^#[0-9a-f]{6}$/i.test(color);

function landFill(style: MapStyle, country: CountryShape): string {
  const palette = style.colors.landPalette;
  if (style.landColorMode === 'single' || palette.length === 0) return style.colors.land;
  if (style.landColorMode === 'political') {
    return palette[(Math.max(1, country.colorGroup) - 1) % palette.length];
  }
  const index = Math.max(0, (CONTINENTS as readonly string[]).indexOf(country.continent));
  return palette[index % palette.length];
}

/* ------------------------------ Relief ------------------------------ */

const sourceCache = new Map<string, Promise<ImageData>>();

function loadReliefSource(asset: AssetRef): Promise<ImageData> {
  const key = `${asset.id}|${asset.bytes}`;
  const cached = sourceCache.get(key);
  if (cached) return cached;
  const job = new Promise<ImageData>((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d');
      if (!context) {
        reject(new Error('No 2D canvas is available to draw the relief image.'));
        return;
      }
      context.drawImage(image, 0, 0);
      resolve(context.getImageData(0, 0, canvas.width, canvas.height));
    };
    image.onerror = () => reject(new Error('The relief image could not be decoded.'));
    image.src = asset.dataUrl ?? '';
  });
  sourceCache.set(key, job);
  job.catch(() => sourceCache.delete(key));
  return job;
}

const flatReliefCache = new Map<string, Promise<string>>();

/**
 * A flat map's relief: reprojected once over the whole world rectangle, so the
 * camera can move anywhere without re-sampling, then drawn as an image.
 */
const FlatReliefLayer: React.FC<{
  asset: AssetRef;
  projection: GeoProjection;
  bounds: [Point, Point];
  quality: number;
  style: MapStyle;
  clipId: string;
  cacheKey: string;
}> = ({ asset, projection, bounds, quality, style, clipId, cacheKey }) => {
  const [href, setHref] = useState<string | null>(null);
  const [handle] = useState(() => delayRender('Reprojecting the relief image'));
  const [loaded, setLoaded] = useState(false);
  const [[x0, y0], [x1, y1]] = bounds;
  const width = x1 - x0;
  const height = y1 - y0;
  const scale = Math.min(quality, Math.sqrt(MAX_RELIEF_PIXELS / Math.max(1, width * height)));

  useEffect(() => {
    let active = true;
    let job = flatReliefCache.get(cacheKey);
    if (!job) {
      job = loadReliefSource(asset).then((source) => {
        const outWidth = Math.max(1, Math.round(width * scale));
        const outHeight = Math.max(1, Math.round(height * scale));
        const reprojected = reprojectEquirectangular(source, projection, outWidth, outHeight, scale, x0, y0);
        const canvas = document.createElement('canvas');
        canvas.width = outWidth;
        canvas.height = outHeight;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('No 2D canvas is available to draw the relief image.');
        context.putImageData(reprojected, 0, 0);
        return canvas.toDataURL('image/png');
      });
      flatReliefCache.set(cacheKey, job);
      job.catch(() => flatReliefCache.delete(cacheKey));
    }
    job
      .then((url) => {
        if (active) setHref(url);
      })
      .catch(() => {
        if (active) continueRender(handle);
      });
    return () => {
      active = false;
    };
    // The cache key captures every input that changes the reprojected image.
  }, [cacheKey]);

  useEffect(() => {
    if (loaded) continueRender(handle);
  }, [loaded, handle]);

  if (!href) return null;
  return (
    <image
      href={href}
      x={x0}
      y={y0}
      width={width}
      height={height}
      preserveAspectRatio="none"
      clipPath={`url(#${clipId})`}
      opacity={style.reliefOpacity}
      onLoad={() => setLoaded(true)}
      style={{
        filter: reliefFilter(style),
      }}
    />
  );
};

/**
 * The globe's relief, re-sampled for the visible hemisphere on every frame
 * because the globe turns. Drawn into a canvas behind the vector layers.
 */
const GlobeReliefLayer: React.FC<{
  asset: AssetRef;
  projection: GeoProjection;
  canvas: CanvasSettings;
  style: MapStyle;
  frameKey: string;
}> = ({ asset, projection, canvas, style, frameKey }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const [source, setSource] = useState<ImageData | null>(null);
  const [handle] = useState(() => delayRender('Loading the relief image'));

  useEffect(() => {
    let active = true;
    loadReliefSource(asset)
      .then((data) => {
        if (active) setSource(data);
      })
      .catch(() => continueRender(handle));
    return () => {
      active = false;
    };
  }, [asset, handle]);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || !source) return;
    const context = element.getContext('2d');
    if (!context) return;
    context.putImageData(
      reprojectEquirectangular(source, projection, canvas.width, canvas.height, 1),
      0,
      0,
    );
    continueRender(handle);
    // frameKey changes whenever the globe turns or zooms.
  }, [source, frameKey, canvas.width, canvas.height]);

  return (
    <canvas
      ref={ref}
      width={canvas.width}
      height={canvas.height}
      style={{
        position: 'absolute',
        inset: 0,
        width: canvas.width,
        height: canvas.height,
        opacity: style.reliefOpacity,
        filter: reliefFilter(style),
      }}
    />
  );
};
/**
 * Only when the relief is actually adjusted: an unchanged picture gets no
 * filter, so the browser does not re-filter the whole map as the camera moves.
 */
function reliefFilter(style: { reliefBrightness: number; reliefContrast: number; reliefSaturation: number }): string | undefined {
  if (style.reliefBrightness === 1 && style.reliefContrast === 1 && style.reliefSaturation === 1) return undefined;
  return `brightness(${style.reliefBrightness}) contrast(${style.reliefContrast}) saturate(${style.reliefSaturation})`;
}

const labelAnchor = (
  position: MapLabelStyle['position'],
): { textAnchor: 'start' | 'middle' | 'end'; baseline: 'middle' | 'auto' | 'hanging' } => {
  switch (position) {
    case 'left':
      return { textAnchor: 'end', baseline: 'middle' };
    case 'top':
      return { textAnchor: 'middle', baseline: 'auto' };
    case 'bottom':
      return { textAnchor: 'middle', baseline: 'hanging' };
    case 'center':
      return { textAnchor: 'middle', baseline: 'middle' };
    case 'right':
    default:
      return { textAnchor: 'start', baseline: 'middle' };
  }
};

/**
 * The map data also holds bases, buffer zones, glaciers and reefs as their own shapes; only real
 * countries and territories get a name (Kosovo, Somaliland and Northern Cyprus have no code but do).
 */
const UNCODED_NAMED = new Set(['Kosovo', 'Somaliland', 'N. Cyprus']);
const NEVER_NAMED = new Set(['Baikonur', 'Coral Sea Is.', 'Ashmore and Cartier Is.', 'U.S. Minor Outlying Is.', 'Heard I. and McDonald Is.']);
const namedOnMap = (country: { name: string; iso3: string }) =>
  !NEVER_NAMED.has(country.name) && (/^[A-Z]{3}$/.test(country.iso3) || UNCODED_NAMED.has(country.name));

/**
 * Quiet names on the map itself, the way a printed atlas carries them: every country in view in
 * spaced capitals, and once the camera is in close, the states and provinces in smaller italics.
 * Bigger countries name first and smaller ones join as the camera nears; names never overlap, and
 * a country highlighted by a beat is left to its own label.
 */
/**
 * Is a lon/lat on a country's land? A flat even-odd test on each polygon, after a box check: far quicker than
 * the spherical test, which matters because labels ask it many times on every frame of a zoom.
 */
const landShapes = new Map<string, { box: [number, number, number, number]; rings: [number, number][][] }[]>();
function onCountryLand(id: string, polygons: [number, number][][][], lon: number, lat: number): boolean {
  let shapes = landShapes.get(id);
  if (!shapes) {
    shapes = polygons.map((rings) => {
      const box: [number, number, number, number] = [180, 90, -180, -90];
      for (const [x, y] of rings[0] ?? []) {
        if (x < box[0]) box[0] = x;
        if (y < box[1]) box[1] = y;
        if (x > box[2]) box[2] = x;
        if (y > box[3]) box[3] = y;
      }
      return { box, rings: rings as [number, number][][] };
    });
    landShapes.set(id, shapes);
  }
  for (const shape of shapes) {
    const b = shape.box;
    if (lon < b[0] || lon > b[2] || lat < b[1] || lat > b[3]) continue;
    let inside = false;
    for (const ring of shape.rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
      }
    }
    if (inside) return true;
  }
  return false;
}

/** Each country's lon/lat box, worked out once: a cheap first test before the exact border test. */
const labelCountryBoxes = new Map<string, [number, number, number, number]>();
const labelCountryBox = (id: string) => {
  let box = labelCountryBoxes.get(id);
  if (!box) {
    const country = countryById(id);
    box = [180, 90, -180, -90];
    for (const polygon of country?.polygons ?? []) for (const [lon, lat] of polygon[0] ?? []) {
      box = [Math.min(box[0], lon), Math.min(box[1], lat), Math.max(box[2], lon), Math.max(box[3], lat)];
    }
    labelCountryBoxes.set(id, box);
  }
  return box;
};

const sortedStateCache = new WeakMap<MapStateLabel[], MapStateLabel[]>();
const sortedStates = (states: MapStateLabel[]) => {
  let sorted = sortedStateCache.get(states);
  if (!sorted) {
    sorted = [...states].sort((a, b) => a.rank - b.rank);
    sortedStateCache.set(states, sorted);
  }
  return sorted;
};

/**
 * The land grid: latitude and longitude lines every `step` degrees over a box of the world, cut to whole
 * 10-degree cells so a slow pan reuses the same path. Kept for a while, as the same few come back every frame.
 */
const landGridCache = new Map<string, string>();
function landGridPath(projection: GeoProjection, step: number, box: [number, number, number, number]): string {
  const cell = 10;
  const w = Math.max(-180, Math.floor(box[0] / cell) * cell);
  const s = Math.max(-80, Math.floor(box[1] / cell) * cell);
  const e = Math.min(180, Math.ceil(box[2] / cell) * cell);
  const n = Math.min(80, Math.ceil(box[3] / cell) * cell);
  const key = `${step}|${w}|${s}|${e}|${n}`;
  let d = landGridCache.get(key);
  if (d === undefined) {
    const lines = geoGraticule().step([step, step]).extentMinor([[w, s], [e, n + 1e-6]]).extentMajor([[w, s], [e, n + 1e-6]]).precision(step / 4);
    d = geoPath(projection)(lines()) ?? '';
    if (landGridCache.size > 40) landGridCache.delete(landGridCache.keys().next().value as string);
    landGridCache.set(key, d);
  }
  return d;
}

/** Grid spacings, coarse to fine, in degrees. */
const LAND_GRID_STEPS = [10, 5, 2, 1, 0.5, 0.25];

/** Each country's states, for telling which state a spot belongs to (the one whose name spot is nearest). */
const statesByCountryCache = new WeakMap<MapStateLabel[], Map<string, MapStateLabel[]>>();
const statesByCountry = (states: MapStateLabel[]) => {
  let map = statesByCountryCache.get(states);
  if (!map) {
    map = new Map();
    for (const state of states) {
      const list = map.get(state.country);
      if (list) list.push(state);
      else map.set(state.country, [state]);
    }
    statesByCountryCache.set(states, map);
  }
  return map;
};

/**
 * Spots a state's name could stand on when its usual spot is off screen: a fixed grid over its outline box
 * (fixed on the land, so a name put there stays pinned as the camera moves), nearest the usual spot first,
 * keeping only spots that belong to this state rather than a neighbour (their nearest name spot is its own).
 */
const stateSpotCache = new WeakMap<MapStateLabel, [number, number][]>();
function stateSpots(state: MapStateLabel, states: MapStateLabel[]): [number, number][] {
  let spots = stateSpotCache.get(state);
  if (spots) return spots;
  spots = [];
  if (state.bbox) {
    const [w, s, e, n] = state.bbox;
    const siblings = statesByCountry(states).get(state.country) ?? [state];
    const cos = Math.cos((state.lat * Math.PI) / 180);
    const steps = 10;
    for (let i = 0; i <= steps; i += 1) {
      for (let j = 0; j <= steps; j += 1) {
        const lon = w + ((e - w) * (i + 0.5)) / (steps + 1);
        const lat = s + ((n - s) * (j + 0.5)) / (steps + 1);
        let nearest = state;
        let best = Infinity;
        for (const other of siblings) {
          const d = ((other.lon - lon) * cos) ** 2 + (other.lat - lat) ** 2;
          if (d < best) {
            best = d;
            nearest = other;
          }
        }
        if (nearest === state) spots.push([lon, lat]);
      }
    }
    spots.sort((a, b) => ((a[0] - state.lon) * cos) ** 2 + (a[1] - state.lat) ** 2 - (((b[0] - state.lon) * cos) ** 2 + (b[1] - state.lat) ** 2));
  }
  stateSpotCache.set(state, spots);
  return spots;
}

/** The one size every country's name is set at, on screen, at every zoom. */
const COUNTRY_NAME_SIZE = 28;
const COUNTRY_NAME_WEIGHT = 600;
/** Names printed on the land (countries, provinces, big printed names): a serif, like a wall atlas. */
const MAP_SERIF = '"Source Serif 4 Variable", "Source Serif 4", Georgia, "Times New Roman", serif';
/** How far from something happening a province is still named: this many degrees divided by the zoom. */
const STATE_FOCUS_REACH = 14;

const BasemapLabels: React.FC<{
  screen: (lon: number, lat: number) => Point | null;
  /** Screen point back to lon/lat, for checking a name sits inside its borders (null on the globe). */
  toLonLat: ((point: Point) => [number, number] | null) | null;
  zoom: number;
  width: number;
  height: number;
  countries: boolean;
  states: MapStateLabel[] | null;
  /** Countries with their own label from a beat: their basemap name is left out. */
  skip: Set<string>;
  /** Names already on the map as sites, markers or badge plates (lower case): the basemap does not say them twice. */
  named?: Set<string>;
  /** Countries filled by a highlight: names on them are set in dark ink to stand out on the colour. */
  filled: Set<string>;
  color: string;
  inkOnFill: string;
  fontFamily: string;
  /** Big names on highlighted countries, as boxes on the flat map: the other names keep clear of them. */
  reserved?: { key: string; box: [number, number, number, number] }[];
  /** How strongly each country's big printed name shows: its ordinary name fades out under it. */
  wallShown?: Map<string, number>;
  /** Where something is happening now, in longitude and latitude (badges, towns, callouts): only provinces near these are named. */
  focus?: [number, number][];
  /** Places the beats name (lower case): a province by one of these names is named wherever it is in view. */
  mentioned?: Set<string>;
}> = ({ screen, toLonLat, zoom, width, height, countries, states, skip, named, filled, color, inkOnFill, fontFamily, reserved = [], wallShown, focus = [], mentioned }) => {
  // In a render, worked out from this frame alone: a render draws frames out of order and in several pages
  // at once, and anything carried over from frames drawn before made names come and go between
  // neighbouring frames (flicker the render then had to redraw). The preview plays in order, so there the
  // choice is kept while the view only moves or zooms a little, which keeps playback light, and a big
  // country name keeps its size relative to the map instead of stepping between sizes.
  const rendering = getRemotionEnvironment().isRendering;
  const memo = useRef<{ key: string; items: BasemapLabelItem[]; sticky: Map<string, number> } | null>(null);
  const decide = (sticky: Map<string, number>) =>
    decideBasemapLabels({ screen, toLonLat, zoom, width, height, countries, states, skip, named, filled, sticky, fontFamily, reserved: reserved.map((item) => item.box), focus, mentioned });
  let items: BasemapLabelItem[];
  if (rendering) items = decide(new Map<string, number>());
  else {
    const origin = screen(0, 0);
    const key = `${Math.round(Math.log(zoom) / Math.log(1.03))}|${origin ? Math.round(origin[0] / 24) : 'x'}|${origin ? Math.round(origin[1] / 24) : 'y'}|${countries}|${states?.length ?? 0}|${[...skip].join(',')}|${[...filled].join(',')}|${[...(named ?? [])].join(',')}|${reserved.map((item) => item.key).join(',')}|${focus.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(';')}`;
    if (!memo.current || memo.current.key !== key) {
      const sticky = memo.current?.sticky ?? new Map<string, number>();
      memo.current = { key, items: decide(sticky), sticky };
    }
    items = memo.current.items;
  }
  return (
    <g>
      {items.map((item) => {
        const at = screen(item.lon, item.lat);
        if (!at) return null;
        const size = item.scales ? item.size * zoom : item.size;
        // A country printed big across its land (the wall name) is not named a second time.
        const giveWay = item.country ? 1 - Math.min(1, wallShown?.get(item.country) ?? 0) : 1;
        if (giveWay <= 0.001) return null;
        return (
          <text
            key={item.key}
            x={at[0]}
            y={at[1]}
            textAnchor="middle"
            dominantBaseline="middle"
            fill={item.onFill ? inkOnFill : color}
            opacity={item.opacity * giveWay}
            fontFamily={fontFamily}
            fontSize={size}
            fontStyle={item.italic ? 'italic' : undefined}
            fontWeight={item.weight}
            letterSpacing={item.spacing}
          >
            {item.text.includes('\n')
              ? item.text.split('\n').map((line, index, lines) => (
                  <tspan key={index} x={at[0]} dy={index === 0 ? `${(-(lines.length - 1) * 1.2) / 2}em` : '1.2em'}>
                    {line}
                  </tspan>
                ))
              : item.text}
          </text>
        );
      })}
    </g>
  );
};

interface BasemapLabelItem {
  key: string;
  /** The country a country name belongs to. */
  country?: string;
  lon: number;
  lat: number;
  text: string;
  /** Pixels, or pixels per unit of zoom when the name scales with the map. */
  size: number;
  scales: boolean;
  onFill: boolean;
  opacity: number;
  weight: number;
  spacing: string;
  italic: boolean;
}

/**
 * Where a highlighted country's name may move when several are lit at once and its usual spot runs into
 * another name or over the sea: sideways in name widths, up and down in name heights, nearest first.
 */
const SHARED_NAME_NUDGES: [number, number][] = [
  [0, 0], [0.2, 0], [-0.2, 0], [0, 1.3], [0, -1.3], [0.2, 1.3], [-0.2, 1.3], [0.2, -1.3], [-0.2, -1.3], [0, 2.4], [0, -2.4], [0.35, 0], [-0.35, 0],
];

function decideBasemapLabels({ screen, toLonLat, zoom, width, height, countries, states, skip, named, filled, sticky, fontFamily, reserved, focus = [], mentioned }: {
  screen: (lon: number, lat: number) => Point | null;
  toLonLat: ((point: Point) => [number, number] | null) | null;
  zoom: number;
  width: number;
  height: number;
  countries: boolean;
  states: MapStateLabel[] | null;
  skip: Set<string>;
  named?: Set<string>;
  filled: Set<string>;
  /** Each big name's size per unit of zoom when last shown: it keeps it while it still fits. */
  sticky: Map<string, number>;
  fontFamily: string;
  reserved: [number, number, number, number][];
  focus?: [number, number][];
  mentioned?: Set<string>;
}): BasemapLabelItem[] {
  const taken: [number, number, number, number][] = [...reserved];
  const clearOfOthers = (box: [number, number, number, number]) =>
    box[0] >= 8 && box[1] >= 8 && box[2] <= width - 8 && box[3] <= height - 8 && !taken.some((other) => box[0] < other[2] && box[2] > other[0] && box[1] < other[3] && box[3] > other[1]);
  // The whole name must sit on the land it names: its ends, top, bottom and middle all inside the border.
  // A name too long for its country at this zoom would spill over the border or look squeezed, so it waits.
  const withinCountry = (id: string, box: [number, number, number, number]) => {
    if (!toLonLat) return true;
    const country = countryById(id);
    if (!country) return false;
    const [w, s, e, n] = labelCountryBox(id);
    const cx = (box[0] + box[2]) / 2;
    const cy = (box[1] + box[3]) / 2;
    const points: Point[] = [[box[0], cy], [box[2], cy], [cx, box[1]], [cx, box[3]], [cx, cy]];
    return points.every((point) => {
      const at = toLonLat(point);
      if (!at) return false;
      if (at[0] < w - 0.5 || at[0] > e + 0.5 || at[1] < s - 0.5 || at[1] > n + 0.5) return false;
      return onCountryLand(id, country.polygons as [number, number][][][], at[0], at[1]);
    });
  };
  const centredOnLand = (id: string, box: [number, number, number, number]) => {
    if (!toLonLat) return true;
    const country = countryById(id);
    if (!country) return false;
    const at = toLonLat([(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]);
    return !!at && onCountryLand(id, country.polygons as [number, number][][][], at[0], at[1]);
  };
  // Both ends of a name on lit-up land (its own or a highlighted neighbour's), so it never hangs out over the sea.
  const endsOnLitLand = (box: [number, number, number, number]) => {
    if (!toLonLat) return true;
    const cy = (box[1] + box[3]) / 2;
    const span = box[2] - box[0] - 12;
    const steps = Math.max(4, Math.ceil(span / 18));
    return (Array.from({ length: steps + 1 }, (_, i) => [box[0] + 6 + (span * i) / steps, cy]) as Point[]).every((point) => {
      const at = toLonLat(point);
      if (!at) return false;
      for (const id of filled) {
        const lit = countryById(id);
        if (lit && onCountryLand(id, lit.polygons as [number, number][][][], at[0], at[1])) return true;
      }
      return false;
    });
  };
  const out: BasemapLabelItem[] = [];
  // A highlighted country is named before anything else, at its full size like its neighbours: its provinces
  // then find room around its name rather than crowding it down to a small one.
  if (countries) placeCountries((id) => filled.has(id));
  // States first once zoomed in, so a country's own name gives way to its provinces only where they meet.
  const stateRank = zoom >= 5 ? 10 : zoom >= 3.5 ? 6 : zoom >= 2.4 ? 3 : -1;
  if (states && stateRank >= 0) {
    // The part of the world in view, in longitude and latitude: provinces outside it are passed over before
    // any projecting or measuring (thousands of them, on every decision during a zoom).
    const corners = toLonLat ? ([[0, 0], [width, 0], [0, height], [width, height], [width / 2, 0], [width / 2, height]] as Point[]).map((p) => toLonLat(p)) : [];
    const inView = corners.length && corners.every(Boolean)
      ? (() => {
          const lons = corners.map((c) => c![0]);
          const lats = corners.map((c) => c![1]);
          const [w, e, sLat, nLat] = [Math.min(...lons) - 1, Math.max(...lons) + 1, Math.min(...lats) - 1, Math.max(...lats) + 1];
          return e - w < 300 ? (lon: number, lat: number) => lon >= w && lon <= e && lat >= sLat && lat <= nLat : () => true;
        })()
      : () => true;
    const viewBox = corners.length && corners.every(Boolean)
      ? [Math.min(...corners.map((c) => c![0])), Math.min(...corners.map((c) => c![1])), Math.max(...corners.map((c) => c![0])), Math.max(...corners.map((c) => c![1]))]
      : null;
    const inViewBox = (b: [number, number, number, number]) => !viewBox || (b[0] < viewBox[2] && b[2] > viewBox[0] && b[1] < viewBox[3] && b[3] > viewBox[1]);
    for (const state of sortedStates(states)) {
      // In view by its name spot, or (close in) by its outline box: a big state can fill the frame with its
      // usual name spot far off screen.
      const boxInView = zoom >= 3.5 && state.bbox ? inViewBox(state.bbox) : false;
      if (!inView(state.lon, state.lat) && !boxInView) continue;
      // Provinces are named only where the story is: one the beats name, or one near something happening now.
      const lower = state.name.toLowerCase();
      const isMentioned = !!mentioned && [...mentioned].some((name) => name === lower || name.startsWith(`${lower} `) || name.endsWith(` ${lower}`));
      if (!isMentioned && focus.length === 0) continue;
      if ((!isMentioned && state.rank > stateRank) || named?.has(lower)) continue;
      const size = state.rank <= 2 ? 17 : 15;
      const w = measureText(state.name, size, 400, fontFamily, 0.04);
      const fits = (p: Point | null): p is Point => !!p && p[0] - w / 2 > 40 && p[0] + w / 2 < width - 40 && p[1] > 40 && p[1] < height - 40;
      let spot: [number, number] = [state.lon, state.lat];
      let at = screen(state.lon, state.lat);
      if (!fits(at)) {
        // Its usual spot is off screen (or right at the edge): close in, the name moves to a spot of its own
        // land that is in view, so the states the camera is looking at are still named.
        if (!boxInView || !toLonLat) continue;
        let found: Point | null = null;
        for (const candidate of stateSpots(state, states)) {
          const p = screen(candidate[0], candidate[1]);
          if (!fits(p)) continue;
          spot = candidate;
          found = p;
          break;
        }
        if (!found) continue;
        at = found;
      }
      // Near something happening: within a few degrees, fewer the closer the camera is.
      const reach = STATE_FOCUS_REACH / Math.max(1, zoom);
      const coslat = Math.cos((spot[1] * Math.PI) / 180);
      if (!isMentioned && !focus.some((f) => Math.hypot((f[0] - spot[0]) * coslat, f[1] - spot[1]) <= reach)) continue;
      const box: [number, number, number, number] = [at[0] - w / 2 - 4, at[1] - size * 0.7, at[0] + w / 2 + 4, at[1] + size * 0.7];
      if (!clearOfOthers(box)) continue;
      // The name must fit within the state's own outline box on screen...
      if (state.bbox) {
        const corners = [screen(state.bbox[0], state.bbox[1]), screen(state.bbox[2], state.bbox[3]), screen(state.bbox[0], state.bbox[3]), screen(state.bbox[2], state.bbox[1])].filter((p): p is Point => p !== null);
        if (corners.length < 2) continue;
        const xs = corners.map((p) => p[0]);
        const ys = corners.map((p) => p[1]);
        const spanX = Math.max(...xs) - Math.min(...xs);
        const spanY = Math.max(...ys) - Math.min(...ys);
        if (box[2] - box[0] > spanX * 0.8 || box[3] - box[1] > spanY * 0.7) continue;
      }
      // ...and stay on its country's land.
      if (state.country && countryById(state.country) && !withinCountry(state.country, box)) continue;
      taken.push(box);
      const onFill = filled.has(state.country);
      out.push({ key: `st-${state.country}-${state.name}`, lon: spot[0], lat: spot[1], text: state.name, size, scales: false, onFill, opacity: onFill ? 0.8 : 0.66, weight: onFill ? 500 : 400, spacing: '0.04em', italic: true });
    }
  }
  function placeCountries(which: (id: string) => boolean) {
    // How small a country gets a name at this zoom: the whole world names only the big ones.
    const rankLimit = zoom >= 6 ? 10 : zoom >= 3.5 ? 7 : zoom >= 2 ? 5 : zoom >= 1.4 ? 4 : 3;
    const list = mapCountries()
      .filter((country) => which(country.id) && country.labelRank <= rankLimit && !skip.has(country.id) && !named?.has(country.name.toLowerCase()) && namedOnMap(country))
      .sort((a, b) => a.labelRank - b.labelRank);
    // Several lit at once: the biggest lands are named first, so a small neighbour's name never takes the
    // room a big country needs.
    if (filled.size > 1 && list.length && filled.has(list[0].id)) {
      const extent = (id: string) => {
        const [w, s, e, n] = labelCountryBox(id);
        return (e - w) * Math.cos((((s + n) / 2) * Math.PI) / 180) * (n - s);
      };
      list.sort((a, b) => extent(b.id) - extent(a.id));
    }
    for (const country of list) {
      const at = screen(country.labelPoint[0], country.labelPoint[1]);
      if (!at) continue;
      const text = country.name.toLocaleUpperCase();
      // Every country's name is one fixed size at every zoom and angle, pinned to a spot on its own land: it
      // never grows or shrinks as the camera comes in or leans. A country highlighted on its own always shows
      // its name at its usual spot. When several are highlighted at once (a whole region lit up), names never
      // pile on top of each other: the bigger countries are named first, and a name that would run into one
      // already placed moves up or down within its own land to a clear spot, or is left off. Any other
      // country is named only where it fits clear of other names and inside its own land.
      const onFill = filled.has(country.id);
      const size = COUNTRY_NAME_SIZE;
      const w = measureText(text, size, COUNTRY_NAME_WEIGHT, fontFamily, 0.28);
      const boxAt = (p: Point): [number, number, number, number] => [p[0] - w / 2 - 6, p[1] - size * 0.62, p[0] + w / 2 + 6, p[1] + size * 0.62];
      let spot: [number, number] = [country.labelPoint[0], country.labelPoint[1]];
      let box = boxAt(at);
      let shown = text;
      const alone = onFill && filled.size <= 1;
      if (!alone) {
        if (onFill) {
          // A little room around each name, so neighbouring names read as separate words.
          const spaced = (b: [number, number, number, number]): [number, number, number, number] => [b[0] - 14, b[1] - 6, b[2] + 14, b[3] + 6];
          let found = false;
          // A long name of two or more words may also go on two lines, at the same size, to fit its land.
          const words = text.split(' ');
          const layouts: { text: string; w: number; lines: number }[] = [{ text, w, lines: 1 }];
          if (words.length > 1) {
            const cut = Math.ceil(words.length / 2);
            const lines = [words.slice(0, cut).join(' '), words.slice(cut).join(' ')];
            layouts.push({ text: lines.join('\n'), w: Math.max(...lines.map((line) => measureText(line, size, COUNTRY_NAME_WEIGHT, fontFamily, 0.28))), lines: 2 });
          }
          for (const layout of layouts) {
            const layoutBox = (p: Point): [number, number, number, number] => [p[0] - layout.w / 2 - 6, p[1] - size * 0.62 * layout.lines - (layout.lines - 1) * size * 0.1, p[0] + layout.w / 2 + 6, p[1] + size * 0.62 * layout.lines + (layout.lines - 1) * size * 0.1];
            for (const [dx, dy] of SHARED_NAME_NUDGES) {
              const p: Point = [at[0] + dx * layout.w, at[1] + dy * size];
              const candidate = layoutBox(p);
              if (!clearOfOthers(spaced(candidate)) || !centredOnLand(country.id, candidate) || !endsOnLitLand(candidate)) continue;
              const ll = dx === 0 && dy === 0 ? spot : toLonLat ? toLonLat(p) : null;
              if (!ll) continue;
              spot = [ll[0], ll[1]];
              box = candidate;
              shown = layout.text;
              found = true;
              break;
            }
            if (found) break;
          }
          if (!found) continue;
        } else if (!(clearOfOthers(box) && withinCountry(country.id, box))) continue;
      }
      taken.push(box);
      out.push({ key: `cn-${country.id}`, country: country.id, lon: spot[0], lat: spot[1], text: shown, size, scales: false, onFill, opacity: onFill ? 0.85 : 0.66, weight: COUNTRY_NAME_WEIGHT, spacing: '0.28em', italic: false });
    }
  }
  if (countries) placeCountries((id) => !filled.has(id));
  return out;
}

const MapLabel: React.FC<{
  at: Point;
  text: string;
  style: MapLabelStyle;
  gap: number;
  fallbackColor: string;
  haloColor: string;
  fontFamily: string;
  opacity: number;
}> = ({ at, text, style, gap, fallbackColor, haloColor, fontFamily, opacity }) => {
  if (opacity <= 0.001 || text.trim().length === 0) return null;
  const { textAnchor, baseline } = labelAnchor(style.position);
  const dx = style.position === 'right' ? gap : style.position === 'left' ? -gap : 0;
  const dy = style.position === 'top' ? -gap : style.position === 'bottom' ? gap : 0;
  const x = at[0] + dx + style.offsetX;
  const y = at[1] + dy + style.offsetY;
  const labelText = style.uppercase ? text.toLocaleUpperCase() : text;
  const boxWidth = measureText(labelText, style.size, style.weight, fontFamily, style.uppercase ? 0.06 : 0) + style.paddingX * 2;
  const boxHeight = style.size * 1.25 + style.paddingY * 2;
  const boxX = textAnchor === 'start' ? x : textAnchor === 'end' ? x - boxWidth : x - boxWidth / 2;
  const boxY = baseline === 'hanging' ? y - style.paddingY : baseline === 'middle' ? y - boxHeight / 2 : y - style.size * 0.9 - style.paddingY;
  return (
    <g opacity={opacity}>
      {style.backgroundColor ? <rect x={boxX} y={boxY} width={boxWidth} height={boxHeight} rx={Math.min(8, boxHeight * 0.2)} fill={style.backgroundColor} /> : null}
      <text
        x={x}
        y={y}
        textAnchor={textAnchor}
        dominantBaseline={baseline}
        fontFamily={fontFamily}
        fontSize={style.size}
        fontWeight={style.weight}
        fontStyle={style.italic ? 'italic' : undefined}
        fill={style.color ?? fallbackColor}
        stroke={style.halo ? haloColor : 'none'}
        strokeWidth={style.halo ? Math.max(2, style.size * 0.16) : 0}
        strokeLinejoin="round"
        paintOrder="stroke"
        style={{ letterSpacing: style.uppercase ? '0.06em' : 0 }}
      >
        {labelText}
      </text>
    </g>
  );
};

function markerShape(shape: string, size: number, color: string, strokeColor: string): React.ReactNode {
  const r = size / 2;
  switch (shape) {
    case 'hexagon':
      return <polygon points={hexPoints(size)} fill={color} stroke={strokeColor} strokeWidth={Math.max(1.5, size * 0.1)} />;
    case 'star':
      return <polygon points={starPoints(size)} fill={color} />;
    case 'none':
      return null;
    case 'ring':
      return <circle r={r} fill="none" stroke={color} strokeWidth={Math.max(2, size * 0.22)} />;
    case 'square':
      return <rect x={-r} y={-r} width={size} height={size} fill={color} stroke={strokeColor} strokeWidth={Math.max(1.5, size * 0.12)} />;
    case 'pin':
      return (
        <g transform={`translate(0, ${-size * 1.1})`}>
          <path
            d={`M0,${size * 1.1} C${-size * 0.15},${size * 0.55} ${-r},${size * 0.35} ${-r},0 A${r},${r} 0 1 1 ${r},0 C${r},${size * 0.35} ${size * 0.15},${size * 0.55} 0,${size * 1.1}Z`}
            fill={color}
            stroke={strokeColor}
            strokeWidth={Math.max(1.5, size * 0.1)}
          />
          <circle r={r * 0.38} fill={strokeColor} />
        </g>
      );
    case 'dot':
    default:
      return <circle r={r} fill={color} stroke={strokeColor} strokeWidth={Math.max(1.5, size * 0.16)} />;
  }
}

function starPoints(size: number): string {
  const outer = size / 2;
  return Array.from({ length: 10 }, (_, index) => {
    const radius = index % 2 === 0 ? outer : outer * 0.42;
    const angle = -Math.PI / 2 + (index * Math.PI) / 5;
    return `${(Math.cos(angle) * radius).toFixed(2)},${(Math.sin(angle) * radius).toFixed(2)}`;
  }).join(' ');
}

function hexPoints(size: number): string {
  const r = size / 2;
  return `${-r * 0.5},${-r} ${r * 0.5},${-r} ${r},${-r * 0.5} ${r},${r * 0.5} ${r * 0.5},${r} ${-r * 0.5},${r} ${-r},${r * 0.5} ${-r},${-r * 0.5}`;
}

const cornerPosition = (corner: MapCorner | MapTextPosition, canvas: CanvasSettings) => {
  const top = corner.startsWith('top');
  const align = corner.endsWith('left') ? 'left' : corner.endsWith('right') ? 'right' : 'center';
  return {
    top,
    align,
    x: align === 'left' ? EDGE_MARGIN : align === 'right' ? canvas.width - EDGE_MARGIN : canvas.width / 2,
    y: top ? EDGE_MARGIN : canvas.height - EDGE_MARGIN,
  } as const;
};

/** A built-in drawing on the map (factories, ships, offices), centred on a point. */
/**
 * Units on the move: one or several icons side by side at a point on a route,
 * mirrored when heading west so a tank never drives backwards.
 */
const UnitIcons: React.FC<{ icon: string; at: Point; angle: number; size: number; count: number; rotate?: boolean; color: string; heading?: number }> = ({ icon, at, angle, size, count, rotate, color, heading }) => {
  // Dark outlines and the unit's colour, so it reads over a filled country or the sea.
  const colours = { ink: '#232321', light: '#EDEBE3', mid: shade(color, 0.28), accent: color };
  // Which way the units face comes from the whole route (start to end), so a bend never flips them back and forth.
  const west = Math.cos(heading ?? angle) < -0.15;
  const across: Point = [-Math.sin(angle), Math.cos(angle)];
  const back: Point = [-Math.cos(angle), -Math.sin(angle)];
  const slots = Array.from({ length: Math.max(1, count) }, (_, index) => {
    // A small formation: the middle one leads, the others sit back and to the sides.
    const rank = index === 0 ? 0 : Math.ceil(index / 2) * (index % 2 === 1 ? 1 : -1);
    const spread = size * 0.85;
    return [
      at[0] + across[0] * rank * spread + back[0] * Math.abs(rank) * size * 0.45,
      at[1] + across[1] * rank * spread + back[1] * Math.abs(rank) * size * 0.45,
    ] as Point;
  });
  return (
    <g style={{ filter: 'drop-shadow(0px 3px 3px rgba(0,0,0,0.35))' }}>
      {slots.map((slot, index) => (
        <g
          key={index}
          transform={
            rotate
              ? `rotate(${((angle * 180) / Math.PI + 90).toFixed(2)} ${slot[0].toFixed(2)} ${slot[1].toFixed(2)})`
              : west
                ? `translate(${(slot[0] * 2).toFixed(2)} 0) scale(-1 1)`
                : undefined
          }
        >
          <MapIcon icon={icon} at={slot} size={size} colours={colours} />
        </g>
      ))}
    </g>
  );
};

const MapIcon: React.FC<{ icon: string; at: [number, number] | number[]; size: number; colours?: { ink: string; light: string; mid: string; accent: string } }> = ({ icon, at, size, colours }) => {
  // Drawn inline rather than loaded as a picture, so it is there on every rendered frame.
  const markup = iconMarkup(icon.startsWith('icon:') ? icon : `icon:${icon}`, colours);
  if (!markup) return null;
  return <svg x={at[0] - size / 2} y={at[1] - size / 2} width={size} height={size} viewBox="0 0 200 200" dangerouslySetInnerHTML={{ __html: markup }} />;
};

export const MapScene: React.FC<{ project: MapProject }> = ({ project }) => {
  const frame = useCurrentFrame();
  // Checked once per project, not on every frame.
  const problem = useMemo(() => {
    const parsed = parseMap(project);
    if (!parsed.ok) return `This map cannot be rendered: ${parsed.problems.join('; ')}`;
    const issues = validateMap({
      content: project.content,
      animation: project.animation,
      canvas: project.canvas,
      assets: project.assets,
    });
    const errors = issues.filter((issue) => issue.severity === 'error');
    return errors.length > 0 ? `This map cannot be rendered: ${errors.map((issue) => issue.message).join(' ')}` : null;
  }, [project]);
  if (problem) throw new Error(problem);

  return <MapView project={project} frame={frame} />;
};

/** Everything the layers need to know about the camera on this frame. */
interface FrameView {
  geometry: MapGeometry;
  transform: CameraTransform;
  /** Repeat width of a filling map, so it can be drawn three times side by side. */
  wrap: number | null;
  zoom: number;
  screen: (lon: number, lat: number) => Point | null;
  revealRoute: (route: MapRoute, index: number, progress: number) => RevealedPolyline;
  globe: GlobeState | null;
  /**
   * Where places land on another frame, and the camera's scale there (flat maps only; null on a globe).
   * Labels choose their spot once, at the moment they settle, then stay pinned to the land.
   */
  screenAt: ((frame: number) => { screen: (lon: number, lat: number) => Point | null; k: number; transform: CameraTransform }) | null;
}

const IDENTITY: CameraTransform = { k: 1, tx: 0, ty: 0 };

function useFrameView(project: MapProject, frame: number): FrameView {
  const { canvas, content } = project;
  const { style, camera } = content;
  const isGlobe = style.shape === 'globe';
  const flatKey = `${style.shape}|${style.projection}|${style.centralMeridian}|${style.showAntarctica}|${canvas.width}x${canvas.height}`;

  const flat = useMemo(() => {
    if (isGlobe) return null;
    const projection = createMapProjection(style, canvas);
    return {
      geometry: buildGeometry(projection, style, canvas),
      bounds: worldBounds(style, projection),
      wrap: wrapWidth(style, projection),
    };
    // flatKey captures every style field the flat geometry depends on.
  }, [isGlobe, flatKey]);

  const flatRoutes = useMemo(() => {
    if (!flat) return [];
    const { projection } = flat.geometry;
    return content.routes.map((route) =>
      flat.wrap ? unwrappedRouteSegments(route, projection, flat.wrap) : routeSegments(route, projection),
    );
  }, [flat, content.routes]);

  const globeState = isGlobe ? globeStateAt(frame, camera, style) : null;
  const globeKey = globeState
    ? `${globeState.lon.toFixed(4)}|${globeState.lat.toFixed(4)}|${globeState.zoom.toFixed(5)}|${style.globeSize}|${style.showAntarctica}|${canvas.width}x${canvas.height}`
    : '';
  const globeGeometry = useMemo(() => {
    if (!globeState) return null;
    const radius = globeRadius(style, canvas, globeState.zoom);
    const detail = detailForPixelsPerDegree((radius * Math.PI) / 180);
    // How far from the centre of view (in radians) the frame's corners reach on the globe.
    const reach = Math.hypot(canvas.width, canvas.height) / 2 + 64;
    const angle = reach >= radius ? Math.PI / 2 : Math.asin(reach / radius);
    return buildGeometry(createGlobeProjection(style, canvas, globeState), style, canvas, detail, 0.75, {
      center: [globeState.lon, globeState.lat],
      angle: Math.min(Math.PI / 2, angle) + 0.02,
    });
    // globeKey captures the globe's rotation, size and the layers it draws.
  }, [globeKey]);

  if (globeState && globeGeometry) {
    const { projection } = globeGeometry;
    return {
      geometry: globeGeometry,
      transform: IDENTITY,
      wrap: null,
      zoom: globeState.zoom,
      globe: globeState,
      screen: (lon, lat) => (onVisibleHemisphere(globeState, lon, lat) ? projectPoint(projection, lon, lat) : null),
      screenAt: null,
      revealRoute: (route, _index, progress) => globeRouteReveal(route, projection, globeState, progress),
    };
  }

  const base = flat!;
  const stateAt = (at: number) =>
    cameraStateAt(at, camera, base.geometry.projection, canvas, {
      wrap: base.wrap,
      bounds: style.shape === 'fill' ? base.bounds : null,
    });
  const state = stateAt(frame);
  const transform = cameraTransform(state, canvas);
  return {
    geometry: base.geometry,
    transform,
    wrap: base.wrap,
    zoom: state.zoom,
    globe: null,
    screen: (lon, lat) => {
      const point = projectPoint(base.geometry.projection, lon, lat);
      if (!point) return null;
      return toScreen([nearestWrap(point[0], state.cx, base.wrap), point[1]], transform);
    },
    screenAt: (at) => {
      const other = stateAt(at);
      const otherTransform = cameraTransform(other, canvas);
      return {
        k: otherTransform.k,
        transform: otherTransform,
        screen: (lon, lat) => {
          const point = projectPoint(base.geometry.projection, lon, lat);
          if (!point) return null;
          return toScreen([nearestWrap(point[0], other.cx, base.wrap), point[1]], otherTransform);
        },
      };
    },
    revealRoute: (_route, index, progress) => {
      let segments = flatRoutes[index] ?? [];
      if (base.wrap && segments.length > 0 && segments[0].length > 0) {
        const middle = segments[0][Math.floor(segments[0].length / 2)];
        const shift = nearestWrap(middle[0], state.cx, base.wrap) - middle[0];
        if (shift !== 0) segments = segments.map((segment) => segment.map(([x, y]) => [x + shift, y] as Point));
      }
      return revealPolyline(transformSegments(segments, transform), progress);
    },
  };
}

const MapView: React.FC<{ project: MapProject; frame: number }> = ({ project, frame }) => {
  const { canvas, content, animation, theme, background } = project;
  const { style, camera, choropleth, text } = content;
  const colors = style.colors;
  const view = useFrameView(project, frame);
  // How far the map leans back on this frame, for strikes and beats marked "3d".
  const pitch = mapPitchAt(content.story?.steps ?? [], frame / canvas.fps, content.story?.startWide === false);
  // Country names with no clear spot on their own land: drawn last, over badges and units, so the
  // name stays on its country instead of being pushed off it.
  const floatingLabels: { key: string; at: Point; text: string; style: MapLabelStyle; opacity: number }[] = [];
  /** Map words and site names on their dark plates, drawn upright above the map (see MapPlate). */
  const plateLabels: { key: string; at: Point; text: string; light: string; side: MapLabelStyle['position']; gap: number; opacity: number; rise: number }[] = [];
  /** Columns of light rising from towns ("beam"), drawn upright above the map (see LightBeam). */
  const beams: { key: string; at: Point; since: number; opacity: number }[] = [];
  // Where each label settled: worked out once (it depends only on the moment the label settles, not
  // on the frame being drawn), so playback does not redo the search on every frame.
  const labelPicks = useMemo(() => new Map<string, { chosen: [number, number]; floats: boolean }>(), [content, canvas.width, canvas.height]);
  const shapePicks = useMemo(() => new Map<number, Map<string, Point>>(), [content, canvas.width, canvas.height]);
  const wallPicks = useMemo(() => new Map<string, { pick: WallPick | null; last: number }>(), [content, canvas.width, canvas.height]);
  const { geometry, transform, screen } = view;
  const { projection } = geometry;
  const isGlobe = view.globe !== null;
  const displayFont = theme.typography.display;
  const bodyFont = theme.typography.body;
  const clipId = `map-outline-${project.id}`.replace(/[^a-zA-Z0-9_-]/g, '-');

  const graticule = useMemo(
    () => (style.showGraticule ? graticulePath(projection, style.graticuleStep) : ''),
    // For the globe the projection changes as it turns, so this follows it.
    [projection, style.showGraticule, style.graticuleStep],
  );
  const rivers = useMemo(() => {
    if (!style.showRivers) return [] as string[];
    const lines = mapRivers()
      .filter((river) => river.rank <= style.riverDetail)
      .flatMap((river) => river.lines);
    const path = geoPath(projection);
    return tileLines(lines).map((tile) => path({ type: 'MultiLineString', coordinates: tile }) ?? '').filter(Boolean);
  }, [projection, style.showRivers, style.riverDetail]);
  const choroplethParse = useMemo(
    () => (choropleth.enabled ? parseChoropleth(choropleth.rawInput) : null),
    [choropleth.enabled, choropleth.rawInput],
  );
  const fills = useMemo(
    () => (choroplethParse ? choroplethFills(choroplethParse, choropleth) : []),
    [choroplethParse, choropleth],
  );
  const legend = useMemo(
    () => (choroplethParse && choropleth.showLegend ? choroplethLegend(choroplethParse, choropleth) : null),
    [choroplethParse, choropleth],
  );

  const layerId = `map-layer-${project.id}`.replace(/[^a-zA-Z0-9_-]/g, '-');
  const shadeId = `${layerId}-shade`;
  const glowId = `${layerId}-glow`;

  const relief = style.mode === 'relief' ? mapReliefAsset(content, project.assets) : null;
  const maxZoom = camera.enabled
    ? Math.max(1, ...sortedCameraKeyframes(camera).map((keyframe) => keyframe.zoom))
    : Math.max(1, camera.keyframes[0]?.zoom ?? 1);
  const reliefQuality = Math.min(2.5, Math.max(1, Math.ceil(maxZoom * 4) / 4));
  const flatBounds: [Point, Point] | null = isGlobe ? null : worldBounds(style, projection);
  const reliefKey = relief
    ? `${relief.id}|${relief.bytes}|${style.shape}|${style.projection}|${style.centralMeridian}|${style.showAntarctica}|${canvas.width}x${canvas.height}|${reliefQuality}`
    : '';
  const globeRadiusPx = view.globe ? globeRadius(style, canvas, view.globe.zoom) : 0;

  const intro = animation.intro.durationInFrames > 0 ? progressAt(frame, animation.intro) : 1;
  const textIn = animation.text.durationInFrames > 0 ? progressAt(frame, animation.text) : 1;

  const highlightStates = content.highlights
    .filter((highlight) => highlight.enabled)
    .map((highlight) => ({
      highlight,
      countries: highlight.countryIds.map((id, index) => {
        const offset = index * Math.max(0, highlight.staggerFrames);
        const progress = entranceAt(frame, highlight.timing, offset);
        // "unlight" on a later beat: this one country goes dark on its own while the rest stay lit.
        const own = highlight.countryExits?.[id];
        const alone = own === undefined ? 1 : exitFactorAt(frame, own, Math.max(12, highlight.exitDuration), highlight.timing);
        const exit = exitFactorAt(frame, highlight.exitFrame, highlight.exitDuration, highlight.timing) * alone;
        // A spreading fill is solid where it has reached; a fading one is see-through until done.
        const visible =
          highlight.reveal === 'spread'
            ? progress > 0
              ? Math.min(1, progress * 3) * exit
              : 0
            : visibilityAt(frame, highlight.timing, highlight.exitFrame, highlight.exitDuration, offset) * alone;
        return { id, visible, progress, exit };
      }),
    }));

  // Spreads are clipped in the same coordinates the country is drawn in.
  const boundsPath = useMemo(() => geoPath(projection), [projection]);
  const spreadFor = (
    highlight: (typeof content.highlights)[number],
    id: string,
    progress: number,
  ): { clip: string; front: string } | null => {
    const country = countryById(id);
    if (!country) return null;
    const [[bx0, by0], [bx1, by1]] = boundsPath.bounds({ type: 'MultiPolygon', coordinates: highlight.eraShapes?.[id] ?? country.polygons });
    if (!Number.isFinite(bx0 + by0 + bx1 + by1)) return null;
    const place = highlight.spreadOrigin ?? { lon: country.labelPoint[0], lat: country.labelPoint[1] };
    const raw = projectPoint(projection, place.lon, place.lat) ?? [(bx0 + bx1) / 2, (by0 + by1) / 2];
    const origin: Point = [nearestWrap(raw[0], (bx0 + bx1) / 2, view.wrap), raw[1]];
    const path =
      highlight.spreadShape === 'path' && highlight.spreadPath && highlight.spreadPath.length >= 2
        ? highlight.spreadPath
            .map((stop) => projectPoint(projection, stop.lon, stop.lat))
            .filter((point): point is Point => Boolean(point))
            .map((point) => [nearestWrap(point[0], (bx0 + bx1) / 2, view.wrap), point[1]] as Point)
        : undefined;
    return spreadShapes({
      path,
      reach: highlight.spreadReach ?? 1,
      shape: highlight.spreadShape,
      origin,
      bounds: [
        [bx0, by0],
        [bx1, by1],
      ],
      progress,
      angle: highlight.spreadAngle,
      roughness: highlight.spreadRoughness,
      seed: hashSeed(`${highlight.id}|${id}`),
    });
  };
  const safeId = (text: string) => text.replace(/[^a-zA-Z0-9_-]/g, '-');
  const dim = Math.max(
    0,
    ...highlightStates.map(
      (state) => state.highlight.dimOthers * Math.max(0, ...state.countries.map((country) => country.visible)),
    ),
  );
  const countryShapes = new Map(geometry.countries.map((country) => [country.id, country]));
  // Which side copies of a wrapping map the frame can see.
  const worldSpan = useMemo(() => {
    const [[x0], [x1]] = geoPath(projection).bounds({ type: 'Sphere' });
    return [x0, x1] as const;
  }, [projection]);
  const wrapNeed = (() => {
    if (!view.wrap || !Number.isFinite(worldSpan[0] + worldSpan[1])) return { left: Boolean(view.wrap), right: Boolean(view.wrap) };
    const k = Math.max(1e-6, transform.k);
    const seenLeft = (0 - transform.tx) / k;
    const seenRight = (canvas.width - transform.tx) / k;
    const margin = 4 / k;
    return { left: seenLeft < worldSpan[0] + margin, right: seenRight > worldSpan[1] - margin };
  })();
  // While an era shows, a highlight fills each country in that year's outline.
  const eraHighlightPaths = useMemo(() => {
    const path = geoPath(projection);
    const out = new Map<string, string>();
    for (const highlight of content.highlights) {
      for (const [id, polygons] of Object.entries(highlight.eraShapes ?? {})) {
        out.set(`${highlight.id}|${id}`, path({ type: 'MultiPolygon', coordinates: polygons }) ?? '');
      }
    }
    return out;
  }, [projection, content.highlights]);
  const eraFills = useMemo(() => {
    const path = geoPath(projection);
    const eras = new Map((content.eras ?? []).map((era) => [era.id, era]));
    const landD = new Map(geometry.countries.map((country) => [country.id, country.d]));
    const boxes = countryBoxes();
    const build = (polygons: [number, number][][][], eraId: string | undefined, drawnArea = false): EraFillPaths | null => {
      const era = eraId ? eras.get(eraId) : undefined;
      if ((!era && !drawnArea) || polygons.length === 0) return null;
      const box = polygonsBox(polygons, 1.5);
      const land = [...boxes.entries()].filter(([, b]) => boxesMeet(b, box)).map(([id]) => landD.get(id) ?? '').join('');
      const neighbours = (era?.features ?? [])
        .filter((feature) => !samePolygons(feature.polygons, polygons) && boxesMeet(polygonsBox(feature.polygons), box))
        .map((feature) => path({ type: 'MultiPolygon', coordinates: feature.polygons }) ?? '')
        .join('');
      return { land, feature: path({ type: 'MultiPolygon', coordinates: polygons }) ?? '', neighbours, ...(drawnArea ? { exact: true } : {}) };
    };
    const out = new Map<string, EraFillPaths>();
    for (const highlight of content.highlights) {
      for (const [id, polygons] of Object.entries(highlight.eraShapes ?? {})) {
        const paths = build(polygons, highlight.eraId, Boolean(highlight.areaShape));
        if (paths) out.set(`hl|${highlight.id}|${id}`, paths);
      }
    }
    for (const shape of content.shapes ?? []) {
      if (shape.polygons && shape.eraId) {
        const paths = build(shape.polygons, shape.eraId);
        if (paths) out.set(`sh|${shape.id}`, paths);
      }
    }
    return out;
  }, [projection, geometry, content.highlights, content.shapes, content.eras]);
  /** Fills a historical country along the map's coastline (see EraFillPaths). */
  const eraFill = (key: string, paths: EraFillPaths, fill: string, fillOpacity: number, extra: { fill: string; opacity: number }[] = []) => {
    const mask = safeId(`${layerId}-eramask-${key}`);
    // A drawn area stops exactly at its edge (it may run close to another coast); an era's shape grows to meet the coastline.
    const grow = paths.exact ? 0 : 10 / Math.max(0.05, transform.k);
    return (
      <>
        <mask id={mask} maskUnits="userSpaceOnUse" x={-100000} y={-100000} width={200000} height={200000}>
          <path d={paths.feature} fill="#FFFFFF" stroke="#FFFFFF" strokeWidth={grow} strokeLinejoin="round" />
          {paths.neighbours ? <path d={paths.neighbours} fill="#000000" /> : null}
          <path d={paths.feature} fill="#FFFFFF" />
        </mask>
        <g mask={`url(#${mask})`}>
          {fillOpacity > 0 ? <path d={paths.land} fill={fill} fillOpacity={fillOpacity} /> : null}
          {extra.map((layer, index) => (layer.opacity > 0.01 ? <path key={index} d={paths.land} fill={layer.fill} opacity={layer.opacity} /> : null))}
        </g>
      </>
    );
  };
  const shapeOf = (highlight: { id: string }, id: string): { d: string } | undefined => {
    const era = eraHighlightPaths.get(`${highlight.id}|${id}`);
    return era ? { d: era } : countryShapes.get(id);
  };
  const reliefMode = style.mode === 'relief' && relief !== null;
  const landOpacity = reliefMode ? style.reliefLandTint : style.landOpacity;
  const strokeProps = { vectorEffect: 'non-scaling-stroke' as const, fill: 'none', strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  // Borders and coastlines take their width divided by the zoom instead of a non-scaling stroke: the
  // browser then skips every tile off screen, where a non-scaling stroke made it work through them all.
  // Plain joins: at a pixel wide nobody sees the difference, and round ones cost a quarter of the drawing.
  const mapStroke = { fill: 'none', strokeLinejoin: 'miter' as const, strokeLinecap: 'butt' as const };

  // Era overlays: the borders of another year, with today's fading while one shows.
  const eraStates = (content.eras ?? [])
    .filter((era) => era.enabled)
    .map((era) => ({ era, visible: visibilityAt(frame, era.timing, era.exitFrame, era.exitDuration) }))
    .filter((state) => state.visible > 0);
  const modernBorders = 1 - Math.max(0, ...eraStates.filter((state) => state.era.hideModernBorders).map((state) => state.visible));
  const eraPaths = useMemo(() => {
    const path = geoPath(projection);
    return new Map(
      (content.eras ?? [])
        .filter((era) => era.enabled)
        .map(
          (era) =>
            [
              era.id,
              tileLines(
                (era.borderLines as LonLat[][] | undefined) ??
                  era.features.flatMap((feature) => feature.polygons.flatMap((polygon) => polygon as LonLat[][])),
              )
                .map((tile) => path({ type: 'MultiLineString', coordinates: tile }) ?? '')
                .filter(Boolean),
            ] as const,
        ),
    );
  }, [projection, content.eras]);
  // Shapes: areas fill in map space; every outline, line, ring and measure draws on in screen space.
  const shapeStates = (content.shapes ?? [])
    .filter((shape) => shape.enabled)
    .map((shape) => ({
      shape,
      progress: entranceAt(frame, shape.timing),
      visible: visibilityAt(frame, shape.timing, shape.exitFrame, shape.exitDuration),
    }))
    .filter((state) => state.visible > 0);
  const areaPath = geoPath(projection);
  const toScreenRun = (line: [number, number][]): Point[][] => {
    const runs: Point[][] = [];
    let current: Point[] = [];
    for (const [lon, lat] of line) {
      const point = screen(lon, lat);
      const last = current[current.length - 1];
      if (!point || (last && Math.abs(point[0] - last[0]) > canvas.width * 0.5)) {
        if (current.length > 1) runs.push(current);
        current = point ? [point] : [];
        continue;
      }
      current.push(point);
    }
    if (current.length > 1) runs.push(current);
    return runs;
  };
  // Shape labels are placed one by one, moved off badges and earlier labels so nothing stacks.
  /**
   * Screen boxes taken by badges, parked units and named markers at any time between two frames, so
   * a label placed for that stretch keeps clear of them without hopping when one pops in.
   */
  const occupiedDuring = (firstShape: number, lastShape: number, screen = view.screen): [number, number, number, number][] => {
    const taken: [number, number, number, number][] = [];
    // Every badge that is on screen at any point while a shape shows counts, so a label does not
    // jump to a new spot the moment a badge pops in beside it.
    const during = (timing: { startFrame: number }, exitFrame: number | null, exitDuration: number) =>
      timing.startFrame <= lastShape && (exitFrame === null || exitFrame + exitDuration >= firstShape);
    for (const badge of content.badges ?? []) {
      if (!badge.enabled || !during(badge.timing, badge.exitFrame, badge.exitDuration)) continue;
      const at = screen(badge.place.lon, badge.place.lat);
      if (!at) continue;
      const half = badge.size * 0.6;
      const x = at[0] + badge.offsetX;
      const y = at[1] + badge.offsetY;
      taken.push([x - half, y - half, x + half, y + half * 1.9]);
    }
    // Units that stop where they arrive (tanks at the end of an invasion) hold that spot too.
    for (const route of content.routes) {
      if (!route.enabled || !route.holdTraveler || !route.travelerIcon || !during(route.timing, route.exitFrame, route.exitDuration)) continue;
      if (route.unitsUntil != null && route.unitsUntil <= firstShape) continue;
      const at = screen(route.to.lon, route.to.lat);
      if (!at) continue;
      const half = route.travelerSize * 2.6 * (0.6 + 0.55 * Math.max(0, (route.travelerCount ?? 1) - 1));
      taken.push([at[0] - half, at[1] - half, at[0] + half, at[1] + half]);
    }
    for (const marker of content.markers) {
      if (!marker.enabled || !marker.showLabel || !marker.place.label) continue;
      if (!during(marker.timing, marker.exitFrame, marker.exitDuration)) continue;
      const at = screen(marker.place.lon, marker.place.lat);
      if (!at) continue;
      const w = measureText(marker.place.label.toUpperCase(), marker.label.size, marker.label.weight, bodyFont, 0.06) / 2 + marker.label.paddingX;
      const h = (marker.label.size * 1.25) / 2 + marker.label.paddingY;
      const y = at[1] + marker.label.offsetY;
      taken.push([at[0] - w, y - h, at[0] + w, y + h]);
    }
    return taken;
  };
  /**
   * Zoomed in on a highlighted country, its name is printed big and spaced across the open part of
   * its land, like a wall map. The spot and size are chosen for the view the camera is heading to,
   * clear of the badges, places and units shown there, then stay printed on the land: the name moves
   * and scales with the map and never slides or jumps. When the camera moves on, the old name fades
   * as the new view's name fades in.
   */
  /** Whether a lon/lat lies on a country a highlight has filled on this frame. */
  const filledNow = highlightStates.flatMap(({ highlight, countries }) => (highlight.fill ? countries.filter((entry) => entry.visible > 0.5).map((entry) => entry.id) : []));
  const filledHere = (lon: number, lat: number) =>
    filledNow.some((id) => {
      const country = countryById(id);
      return !!country && onCountryLand(id, country.polygons as [number, number][][][], lon, lat);
    });
  /**
   * The views the camera stops at. Beats that keep the camera add keys that hold the same view; they are
   * one stop, so a big name chosen for it stays put through the whole hold. `from` is when the camera
   * arrives, `leaves` when it sets off for the next stop, `until` when it gets there.
   */
  const stopsMemo = useRef<{ content: unknown; stops: { from: number; leaves: number; until: number }[] } | null>(null);
  const cameraStops = (): { from: number; leaves: number; until: number }[] => {
    if (!view.screenAt) return [];
    if (stopsMemo.current?.content === content) return stopsMemo.current.stops;
    const stops = findCameraStops();
    stopsMemo.current = { content, stops };
    return stops;
  };
  const findCameraStops = (): { from: number; leaves: number; until: number }[] => {
    if (!view.screenAt) return [];
    const keys = sortedCameraKeyframes(content.camera).map((keyframe) => keyframe.frame);
    const sameView = (a: number, b: number) => {
      const p = view.screenAt!(a).transform;
      const q = view.screenAt!(b).transform;
      return Math.abs(p.k - q.k) < 1e-6 * p.k && Math.abs(p.tx - q.tx) < 0.5 && Math.abs(p.ty - q.ty) < 0.5;
    };
    const stops: { from: number; leaves: number; until: number }[] = [];
    for (const at of keys) {
      const last = stops[stops.length - 1];
      if (last && sameView(last.from, at)) last.leaves = at;
      else {
        if (last) last.until = at;
        stops.push({ from: at, leaves: at, until: Infinity });
      }
    }
    return stops;
  };
  const wallItems = (): (WallPick & { key: string; id: string; weight: number })[] => {
    const items: (WallPick & { key: string; id: string; weight: number })[] = [];
    // The highlighted country's own name is now printed big at its fixed spot (see BasemapLabels), so a
    // second big name placed elsewhere would move the name around: off.
    if (!SEPARATE_WALL_NAMES) return items;
    if (view.globe || !view.screenAt || !projection.invert) return items;
    const filledIds = [...new Set(highlightStates.flatMap(({ highlight, countries }) => (highlight.fill ? countries.filter((entry) => entry.visible > 0.01).map((entry) => entry.id) : [])))];
    if (filledIds.length === 0) return items;
    const stops = cameraStops();
    if (stops.length === 0) return items;
    // The stop the camera is heading for (or holding), and the one it is leaving.
    // The first stop the camera has not yet left: it is either holding there or on its way to it.
    let next = stops.findIndex((stop) => frame <= stop.leaves);
    if (next < 0) next = stops.length - 1;
    const arriving = frame < stops[next].from;
    const target = stops[next].from;
    const leaving = next > 0 && arriving ? stops[next - 1].from : null;
    const leftAt = next > 0 ? stops[next - 1].leaves : 0;
    const move = leaving === null ? 1 : Math.min(1, Math.max(0, (frame - leftAt) / Math.max(1, target - leftAt)));
    const ease = (t: number) => t * t * (3 - 2 * t);
    // The name for the view the camera is heading to is printed on the land from the moment the move
    // begins, so it is already there and grows with the zoom. Only a different name from the view being
    // left hands over to it, quickly, at the start of the move.
    const handover = ease(Math.min(1, move / 0.3));
    const views: { at: number; weight: number }[] = [{ at: target, weight: leaving === null ? 1 : handover }];
    if (leaving !== null) views.push({ at: leaving, weight: 1 - handover });
    for (const id of filledIds) {
      const country = countryById(id);
      if (!country) continue;
      const fill = Math.max(...highlightStates.map(({ highlight, countries }) => (highlight.fill ? countries.find((entry) => entry.id === id)?.visible ?? 0 : 0)));
      // A camera key that only holds the same view (a beat that keeps the camera) is no move at all.
      const picks = views.map((entry) => ({ ...entry, pick: stopPick(country, stops.findIndex((stop) => stop.from === entry.at)) }));
      if (picks.length === 2 && picks[0].pick && picks[1].pick && picks[0].pick.lon === picks[1].pick.lon && picks[0].pick.lat === picks[1].pick.lat && Math.abs(picks[0].pick.size / (picks[0].pick.k * picks[0].pick.mag) - picks[1].pick.size / (picks[1].pick.k * picks[1].pick.mag)) < 1e-6) {
        picks.splice(1, 1);
        picks[0].weight = 1;
      }
      // Nothing printed in the view being left: the new name needs no handover.
      if (picks.length === 2 && !picks[1].pick) picks[0].weight = 1;
      for (const { at, weight, pick } of picks) {
        if (weight <= 0.01 || !pick) continue;
        items.push({ ...pick, key: `wall-${id}-${at}`, id, weight: weight * fill });
      }
    }
    return items;
  };
  const wallNames = (): React.ReactNode => {
    const out: React.ReactNode[] = [];
    for (const item of walls) {
      const spot = screen(item.lon, item.lat);
      if (!spot) continue;
      // Printed on the land itself: it leans back with the map, and grows and shrinks with the zoom.
      const size = item.size * (view.transform.k / Math.max(1e-6, item.k));
      if (size < 8) continue;
      out.push(
        <text
          key={item.key}
          x={spot[0]}
          y={spot[1]}
          textAnchor="middle"
          dominantBaseline="middle"
          fill="#2E2B24"
          opacity={0.5 * item.weight}
          fontFamily={WALL_FONT}
          fontSize={size}
          fontWeight={WALL_WEIGHT}
          stroke="#0F1110"
          strokeWidth={size * WALL_STROKE}
          strokeLinejoin="round"
          paintOrder="stroke"
          letterSpacing={`${WALL_SPACING}em`}
        >
          {item.text}
        </text>,
      );
    }
    return out.length ? <g>{out}</g> : null;
  };
  type WallBox = [number, number, number, number];
  /**
   * One camera stop as the big name sees it: whether the camera is in close enough on the country, and
   * whether the name, printed at a spot of the flat map at a size, reads there (whole width in the frame,
   * the top well inside it, clear of other words, on the country's land).
   */
  const wallView = (country: NonNullable<ReturnType<typeof countryById>>, at: number, until: number) => {
    const settled = view.screenAt!(at);
    const t = settled.transform;
    const W = canvas.width;
    const H = canvas.height;
    // The lean the map has while it holds this view: once a tilt has eased in, before the camera leaves.
    const holdEnd = Number.isFinite(until) ? until : at + canvas.fps * 3;
    const lean = mapPitchAt(content.story?.steps ?? [], Math.min(at / canvas.fps + 1.6, Math.max(at, holdEnd - 1) / canvas.fps), content.story?.startWide === false);
    const seen = (p: Point): Point => (lean > 0.05 ? tiltPoint(p, lean, canvas) : p);
    const toLonLat = (point: Point): [number, number] | null => {
      const lonLat = projection.invert!([(point[0] - t.tx) / t.k, (point[1] - t.ty) / t.k]);
      return lonLat ? [((((lonLat[0] + 180) % 360) + 360) % 360) - 180, lonLat[1]] : null;
    };
    const seenBox = (box: WallBox): WallBox => {
      const corners = [seen([box[0], box[1]]), seen([box[2], box[1]]), seen([box[0], box[3]]), seen([box[2], box[3]])];
      const xs = corners.map((p) => p[0]);
      const ys = corners.map((p) => p[1]);
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    };
    const overlaps = (box: WallBox, list: WallBox[]) => list.some((o) => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1]);
    // Only once the camera is in on the country: it spans a good part of the frame.
    const [west, south, east, north] = labelCountryBox(country.id);
    const a = settled.screen(west, (south + north) / 2);
    const b = settled.screen(east, (south + north) / 2);
    const close = (a && b ? Math.abs(b[0] - a[0]) : 0) >= W * 0.32;
    // Other words on the map in that view, as they are seen: the name never sits on them.
    const words: WallBox[] = [];
    for (const marker of content.markers) {
      if (!marker.enabled || !marker.place.label) continue;
      if (marker.timing.startFrame > until || (marker.exitFrame !== null && marker.exitFrame + marker.exitDuration < at)) continue;
      const p = settled.screen(marker.place.lon, marker.place.lat);
      if (!p) continue;
      const tw = measureText(marker.label.uppercase ? marker.place.label.toUpperCase() : marker.place.label, marker.label.size, marker.label.weight, bodyFont, 0.06);
      const gap = marker.size / 2 + LABEL_GAP + 24;
      const th = marker.label.size * 0.8 + 24;
      const position = marker.labelSide ?? marker.label.position;
      const x0 = position === 'right' ? p[0] - marker.size : position === 'left' ? p[0] - gap - tw : p[0] - tw / 2 - 24;
      const x1 = position === 'right' ? p[0] + gap + tw : position === 'left' ? p[0] + marker.size : p[0] + tw / 2 + 24;
      const y0 = position === 'bottom' ? p[1] - marker.size : position === 'top' ? p[1] - gap - th * 2 : p[1] - th;
      const y1 = position === 'bottom' ? p[1] + gap + th * 2 : position === 'top' ? p[1] + marker.size : p[1] + th;
      words.push(seenBox([x0, y0, x1, y1]));
    }
    // Badges and units in that view, as they are seen: the name keeps clear of them where it can.
    const things = occupiedDuring(at, until, settled.screen).map(seenBox);
    for (const badge of content.badges ?? []) {
      if (!badge.enabled) continue;
      if (badge.timing.startFrame > until || (badge.exitFrame !== null && badge.exitFrame + badge.exitDuration < at)) continue;
      for (const place of [badge.place, badge.moveTo ?? null]) {
        const p = place ? settled.screen(place.lon, place.lat) : null;
        if (!p) continue;
        const v = seen(p);
        const half = badge.size * 0.7;
        things.push([v[0] - half, v[1] - badge.size * 1.6, v[0] + half, v[1] + half]);
        if (badge.label) {
          const w = measureText(badge.label.toUpperCase(), 22, 700, bodyFont, 0.06) / 2 + 30;
          words.push([v[0] - w, v[1] - 10, v[0] + w, v[1] + badge.size * 1.2]);
        }
      }
    }
    for (const route of content.routes) {
      if (!route.enabled) continue;
      for (const place of [route.from, route.to]) {
        const p = place ? settled.screen(place.lon, place.lat) : null;
        if (!p) continue;
        const v = seen(p);
        things.push([v[0] - 90, v[1] - 60, v[0] + 90, v[1] + 60]);
      }
    }
    const text = country.name.toLocaleUpperCase();
    const onLand = (point: Point) => {
      const lonLat = toLonLat(point);
      return !!lonLat && onCountryLand(country.id, country.polygons as [number, number][][][], lonLat[0], lonLat[1]);
    };
    const fits = (x: number, y: number, size: number): WallBox | null => {
      const w = measureText(text, size, WALL_WEIGHT, WALL_FONT, WALL_SPACING);
      const h = size * 0.74;
      const box: WallBox = [x - w / 2 - 16, y - h / 2 - 10, x + w / 2 + 16, y + h / 2 + 10];
      const view4 = [seen([box[0], box[1]]), seen([box[2], box[1]]), seen([box[0], box[3]]), seen([box[2], box[3]])];
      if (view4.some(([px]) => px < W * 0.02 || px > W * 0.98)) return null;
      const top = Math.min(view4[0][1], view4[1][1]);
      const bottom = Math.max(view4[2][1], view4[3][1]);
      if (top < H * 0.12 || top > H * 0.86 || bottom - H > (bottom - top) * 0.3) return null;
      if (overlaps(seenBox(box), words)) return null;
      // Only the part of the name in the frame needs land under it.
      for (let i = 0; i <= 8; i++) {
        for (const py of [box[1], y, box[3]]) {
          const probe: Point = [box[0] + ((box[2] - box[0]) * i) / 8, py];
          if (seen(probe)[1] <= H && !onLand(probe)) return null;
        }
      }
      return box;
    };
    const blocked = (box: WallBox) => overlaps(seenBox(box), things);
    return { at, k: t.k, W, H, close, text, seen, toLonLat, screen: settled.screen, fits, blocked };
  };
  /**
   * The big name for a run of camera stops on the same country, from stop `first`: one spot and one size,
   * chosen so the same printed name reads in every stop of the run. Through the zooms between them it only
   * grows and shrinks with the map; it never jumps, changes size on its own or swaps for another. Where no
   * single spot reads in every stop, the run is as long as one can cover.
   */
  const wallRun = (country: NonNullable<ReturnType<typeof countryById>>, first: number): { pick: WallPick | null; last: number } => {
    const cacheKey = `wall|${country.id}|${first}`;
    const cached = wallPicks.get(cacheKey);
    if (cached) return cached;
    const stops = cameraStops();
    const views: ReturnType<typeof wallView>[] = [];
    for (let j = first; j < stops.length; j++) {
      const v = wallView(country, stops[j].from, stops[j].until);
      if (!v.close) break;
      views.push(v);
    }
    let found: { pick: WallPick | null; last: number } = { pick: null, last: first };
    // A beat can pin the name for its hold ("wall at 30.62, 16.38 size 270"), so a sequence carries on with
    // the very name the one before it ended on. It holds for as many stops after as it still reads in.
    const pinStep = (content.story?.steps ?? []).find((step) => {
      if (!step.wall) return false;
      const at = Math.round(step.at * canvas.fps);
      return at <= stops[first].until && (first === 0 || at > stops[first - 1].until);
    });
    if (views.length > 0 && pinStep?.wall) {
      const start = views[0];
      const size = pinStep.wall.size ?? 200;
      let reach = 1;
      const p0 = start.screen(pinStep.wall.lon, pinStep.wall.lat);
      for (const later of views.slice(1)) {
        const p = later.screen(pinStep.wall.lon, pinStep.wall.lat);
        if (!p || !later.fits(p[0], p[1], size * (later.k / start.k))) break;
        reach += 1;
      }
      found = p0 ? { pick: { lon: pinStep.wall.lon, lat: pinStep.wall.lat, size, k: start.k, mag: 1, text: start.text }, last: first + reach - 1 } : found;
      wallPicks.set(cacheKey, found);
      return found;
    }
    if (views.length > 0) {
      const start = views[0];
      const { W, H } = start;
      type Spot = { x: number; y: number; size: number; reach: number; score: number };
      let best = null as Spot | null;
      // Printed on the land like a wall map: as big as the open land allows, centred across the frame (where
      // the lean does not slant the letters).
      const xs = [W / 2, W * 0.42, W * 0.58, W * 0.34, W * 0.66];
      for (const size of [380, 320, 270, 230, 195, 165, 140, 118, 100, 84, 70]) {
        for (const x of xs) {
          for (let gy = 0; gy <= 24; gy++) {
            const y = H * 0.12 + (H * 1.0 * gy) / 24;
            const box = start.fits(x, y, size);
            if (!box) continue;
            // How many of the following stops the same printed name also reads in.
            const lonLat = start.toLonLat([x, y]);
            if (!lonLat) continue;
            let reach = 1;
            let crowded = start.blocked(box) ? 1 : 0;
            for (const later of views.slice(1)) {
              const p = later.screen(lonLat[0], lonLat[1]);
              const there = p ? later.fits(p[0], p[1], size * (later.k / start.k)) : null;
              if (!there) break;
              if (later.blocked(there)) crowded += 1;
              reach += 1;
            }
            if (best && reach < best.reach) continue;
            const score = -crowded * W * 0.25 - Math.abs(x - W / 2) * 2 - Math.abs(start.seen([x, y])[1] - H * 0.72) * 0.4;
            if (!best || reach > best.reach || score > best.score) best = { x, y, size, reach, score };
          }
        }
        // The biggest size wins once the name reads through the whole run.
        if (best && best.reach === views.length) break;
      }
      const chosen = best as Spot | null;
      if (chosen) {
        const lonLat = start.toLonLat([chosen.x, chosen.y]);
        if (lonLat) found = { pick: { lon: lonLat[0], lat: lonLat[1], size: chosen.size, k: start.k, mag: 1, text: start.text }, last: first + chosen.reach - 1 };
      }
    }
    wallPicks.set(cacheKey, found);
    return found;
  };
  // Work out the big names for every camera stop ahead of time, a stop at a time while the page is
  // idle, so the preview never stalls on the frame a camera move begins.
  const warmWalls = useRef<(() => void) | null>(null);
  warmWalls.current = () => {
    if (!SEPARATE_WALL_NAMES || view.globe || !view.screenAt || !projection.invert) return;
    const ids = [...new Set(content.highlights.filter((highlight) => highlight.fill).flatMap((highlight) => highlight.countryIds))];
    const jobs = cameraStops().flatMap((_, index) => ids.map((id) => [id, index] as const));
    let index = 0;
    const step = () => {
      const job = jobs[index++];
      if (!job) return;
      const country = countryById(job[0]);
      if (country) stopPick(country, job[1]);
      setTimeout(step, 0);
    };
    setTimeout(step, 0);
  };
  useEffect(() => {
    warmWalls.current?.();
  }, [content]);
  /** The big name shown at a camera stop: the one printed for the run of stops it belongs to. */
  const stopPick = (country: NonNullable<ReturnType<typeof countryById>>, index: number): WallPick | null => {
    const stops = cameraStops();
    if (index < 0 || index >= stops.length) return null;
    let first = 0;
    while (first < stops.length) {
      const run = wallRun(country, first);
      if (index <= run.last) return index >= first ? run.pick : null;
      first = run.last + 1;
    }
    return null;
  };
  const walls = wallItems();
  // Where the big names are this frame, as boxes on the flat map, for the smaller names to avoid.
  const wallBoxes = walls.flatMap((item) => {
    const spot = screen(item.lon, item.lat);
    if (!spot) return [];
    const size = item.size * (view.transform.k / Math.max(1e-6, item.k));
    const w = measureText(item.text, size, WALL_WEIGHT, WALL_FONT, WALL_SPACING) / 2 + 12;
    const h = size * 0.5;
    return [{ key: item.key, box: [spot[0] - w, spot[1] - h, spot[0] + w, spot[1] + h] as [number, number, number, number] }];
  });
  // How strongly each country's wall name shows: its small name plate gives way to it.
  const wallShown = new Map<string, number>();
  for (const item of walls) wallShown.set(item.id, Math.max(wallShown.get(item.id) ?? 0, item.weight));
  const placeShapeLabels = (screen: (lon: number, lat: number) => Point | null) => {
    const taken = occupiedDuring(
      Math.min(Infinity, ...shapeStates.map(({ shape }) => shape.timing.startFrame)),
      Math.max(-Infinity, ...shapeStates.map(({ shape }) => (shape.exitFrame === null ? Infinity : shape.exitFrame + shape.exitDuration))),
      screen,
    );
    const overlaps = (box: [number, number, number, number]) =>
      taken.some((other) => box[0] < other[2] && box[2] > other[0] && box[1] < other[3] && box[3] > other[1]);
    const placed = new Map<string, Point>();
    for (const { shape } of shapeStates) {
      const text = shapeText(shape);
      if (!text) continue;
      const outline = shapeOutline(shape);
      let at: Point | null = null;
      let lift = 0;
      const sameLat = shape.kind === 'line' && shape.points.length >= 2 && shape.points.every((point) => Math.abs(point.lat - shape.points[0].lat) < 1e-6);
      const w = measureText(text.toUpperCase(), 30, 800, bodyFont, 0.06) + 24;
      const h = 30 * 1.25 + 10;
      if (sameLat) {
        // A parallel is named at its western end, sitting on the line, like on a printed map.
        const runs = toScreenRun(outline[0] ?? []);
        const start = runs[0]?.[0];
        if (start) at = [Math.max(EDGE_MARGIN + w / 2, start[0] + w / 2 + 8), start[1]];
      } else {
        const labelAt = shapeLabelPoint(shape);
        at = labelAt ? screen(labelAt.lon, labelAt.lat) : null;
        if (shape.kind === 'ring') lift = h / 2 + 6;
        if (shape.kind === 'measure') lift = h / 2 + shape.width + 6;
      }
      if (!at) continue;
      let point: Point = [at[0], at[1] - lift];
      // A steep measure is named beside its line rather than on top of it.
      if (shape.kind === 'measure' && shape.points.length >= 2) {
        const a = screen(shape.points[0].lon, shape.points[0].lat);
        const b = screen(shape.points[shape.points.length - 1].lon, shape.points[shape.points.length - 1].lat);
        if (a && b && Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]) * 0.5) {
          const towardsLeft = (a[0] + b[0]) / 2 > canvas.width / 2;
          point = [at[0] + (towardsLeft ? -1 : 1) * (w / 2 + shape.width + 14), at[1]];
        }
      }
      const boxAt = (p: Point): [number, number, number, number] => [p[0] - w / 2, p[1] - h / 2, p[0] + w / 2, p[1] + h / 2];
      // Try above, below, then further away, keeping the first spot that is clear.
      const tries = [0, -1, 1, -2, 2, -3, 3];
      for (const step of tries) {
        const candidate: Point = [point[0], point[1] + step * (h + 6)];
        if (!overlaps(boxAt(candidate))) {
          point = candidate;
          break;
        }
      }
      taken.push(boxAt(point));
      placed.set(shape.id, point);
    }
    return placed;
  };
  // Shape names are placed once, as the shapes settle, then stay pinned to the land as the camera moves,
  // so they never jump to a new spot mid-move. A parallel's name keeps to the frame's left edge.
  const shapeLabels = (() => {
    const now = placeShapeLabels(screen);
    const settleAt = Math.min(Infinity, ...shapeStates.map(({ shape }) => shape.timing.startFrame + shape.timing.durationInFrames));
    const settle = view.screenAt && Number.isFinite(settleAt) ? view.screenAt(settleAt) : null;
    if (!settle) return now;
    const ref = settle.transform;
    const picked = shapePicks.get(settleAt) ?? placeShapeLabels(settle.screen);
    shapePicks.set(settleAt, picked);
    const pinned = new Map<string, Point>();
    for (const { shape } of shapeStates) {
      const parallel = shape.kind === 'line' && shape.points.length >= 2 && shape.points.every((point) => Math.abs(point.lat - shape.points[0].lat) < 1e-6);
      const p = parallel ? now.get(shape.id) : picked.get(shape.id);
      if (!p) continue;
      pinned.set(shape.id, parallel ? p : [((p[0] - ref.tx) / ref.k) * transform.k + transform.tx, ((p[1] - ref.ty) / ref.k) * transform.k + transform.ty]);
    }
    return pinned;
  })();
  const shapePlate = defaultLabelStyle({
    size: 30,
    weight: 800,
    color: '#FFFFFF',
    backgroundColor: PLATE_COLOR,
    paddingX: 12,
    paddingY: 5,
    uppercase: true,
    halo: false,
    position: 'center',
  });
  const choroplethBase = choropleth.enabled ? entranceAt(frame, choropleth.timing) : 0;
  const sceneBackground = colors.background;
  /** The edit's atlas map (see palettes): flowing travel lines and a view that drifts. */
  const atlas = style.paletteId === EDIT_MAP_PALETTE.id;
  // Dimming the land around a highlight is mixed straight into each country's colour when nothing sits
  // between the land and the dim: one fill per country instead of a second see-through layer over all
  // the land, which halves the drawing on every frame of a zoom.
  const bakedDim =
    dim > 0 &&
    landOpacity >= 0.999 &&
    !(choropleth.enabled && (choroplethBase > 0 || fills.length > 0)) &&
    rivers.length === 0 &&
    isHex(sceneBackground) &&
    geometry.countries.every((country) => isHex(landFill(style, country)));
  // The land, borders and coastline are the same elements from frame to frame (only the camera moves),
  // so they are made once and React skips them, instead of comparing hundreds of paths on every frame.
  const dimMix = bakedDim ? Math.round(dim * 0.85 * 255) / 255 : 0;
  // The scale things are drawn at on screen (a tilted map is magnified toward the bottom of the frame).
  // The land and lines are the same elements from frame to frame (only the camera moves), so they are
  // made once. One level of detail throughout: swapping outlines part way through a zoom rewrote every
  // country's shape on that frame and made it stall.
  const drawn = geometry;
  const dimStep = Math.round(dimMix * 64) / 64;
  const landElements = useMemo(
    () =>
      geometry.countries.map((country) => (
        <path key={country.id} d={country.d} fill={dimStep > 0 ? mixHex(landFill(style, country), sceneBackground, dimStep) : landFill(style, country)} />
      )),
    [geometry, style, dimStep, sceneBackground],
  );
  const landShapes = useMemo(() => landPaths(drawn), [drawn]);
  // Borders and coastline in small tiles at every zoom: tiles off screen are skipped, and there is no
  // switch from big tiles to small ones (and its stall) part way through a zoom.
  const borderElements = useMemo(() => geometry.bordersFine.map((d, i) => <path key={`bd-${i}`} d={d} />), [geometry]);
  // Border lines fading away around some countries ("fade borders Libya, Egypt, Syria"), and how far.
  const borderFades = (() => {
    const amounts = new Map<string, number>();
    const seconds = frame / canvas.fps;
    for (const step of content.story?.steps ?? []) {
      if (!step.fadeBorders || seconds <= step.at) continue;
      const t = Math.min(1, (seconds - step.at) / Math.max(0.1, step.fadeBorders.seconds));
      const eased = t * t * (3 - 2 * t);
      for (const id of step.fadeBorders.countryIds) amounts.set(id, Math.max(amounts.get(id) ?? 0, eased));
    }
    return [...amounts.entries()].map(([id, amount]) => ({ id, amount }));
  })();
  const coastElements = useMemo(() => geometry.coastFine.map((d, i) => <path key={`cs-${i}`} d={d} />), [geometry]);
  // A shape laid over another country ("lay Italy over Libya") and a state's border drawn on the map
  // ("outline Sirte"): each from its beat until a later beat lifts it ("lift Italy") or clears the map.
  const shapeSeconds = frame / canvas.fps;
  const liftedAt = (name: string, after: number) => {
    const wanted = name.trim().toLowerCase();
    for (const step of content.story?.steps ?? []) {
      if (step.at <= after) continue;
      if (step.clearPrevious || (step.lift ?? []).some((item) => item.trim().toLowerCase() === wanted)) return step.at;
    }
    return Infinity;
  };
  const layOvers = (() => {
    type LayOver = { key: string; d: string; opacity: number; flag?: { url: string; x: number; y: number; width: number; height: number; drop: number } };
    if (isGlobe) return [] as LayOver[];
    const out: LayOver[] = [];
    for (const step of content.story?.steps ?? []) {
      if (!step.overlay || shapeSeconds < step.at) continue;
      const country = countryById(step.overlay.countryId);
      const onto = countryById(step.overlay.ontoId);
      if (!country || !onto) continue;
      const end = Math.min(liftedAt(country.name, step.at), liftedAt(`flag of ${country.name}`, step.at), liftedAt(`${country.name} flag`, step.at));
      const leaving = Math.max(0, Math.min(1, (shapeSeconds - end) / 1.0));
      if (leaving >= 1) continue;
      if (step.overlay.flag) {
        // The flag laid over the other country, cut to its shape: it comes down from the north like a cloth
        // being laid over the land, over about 1.6 s.
        const draw = geoPath(geometry.projection);
        const shape = { type: 'MultiPolygon', coordinates: mainPolygonsLonLat(onto.id) } as never;
        const d = draw(shape) ?? '';
        const [[x0, y0], [x1, y1]] = draw.bounds(shape);
        const flagInfo = findFlag(step.overlay.flagName ?? country.name);
        const url = flagInfo ? flagDataUrl(flagInfo.iso2) : null;
        if (!url) continue;
        const t = Math.max(0, Math.min(1, (shapeSeconds - step.at) / 1.6));
        const drop = 1 - Math.pow(1 - t, 3);
        out.push({ key: `lay-flag-${step.at}-${country.id}`, d, opacity: Math.min(1, t * 3) * (1 - leaving), flag: { url, x: x0, y: y0, width: x1 - x0, height: y1 - y0, drop } });
        continue;
      }
      // It lifts off its own place and glides across onto the other country, easing in to rest.
      const t = Math.max(0, Math.min(1, (shapeSeconds - step.at) / 2.2));
      const move = t * t * (3 - 2 * t);
      const dLon = (onto.labelPoint[0] - country.labelPoint[0]) * move;
      const dLat = (onto.labelPoint[1] - country.labelPoint[1]) * move;
      const polygons = mainPolygonsLonLat(country.id).map((polygon) => polygon.map((ring) => ring.map(([lon, lat]) => [lon + dLon, lat + dLat] as LonLat)));
      const d = geoPath(geometry.projection)({ type: 'MultiPolygon', coordinates: polygons } as never) ?? '';
      const appear = Math.min(1, (shapeSeconds - step.at) / 0.5);
      out.push({ key: `lay-${step.at}-${country.id}`, d, opacity: appear * (1 - leaving) });
    }
    return out;
  })();
  const stateOutlineShapes = useMemo(() => {
    const draw = geoPath(geometry.projection);
    const map = new Map<string, string>();
    for (const outline of content.stateOutlines ?? []) map.set(outline.name.toLowerCase(), draw({ type: 'MultiPolygon', coordinates: outline.polygons } as never) ?? '');
    return map;
  }, [geometry, content.stateOutlines]);
  const stateOutlinesNow = (() => {
    const out: { key: string; d: string; drawn: number; opacity: number }[] = [];
    for (const step of content.story?.steps ?? []) {
      if (!step.outline || shapeSeconds < step.at) continue;
      const d = stateOutlineShapes.get(step.outline.toLowerCase());
      if (!d) continue;
      const end = liftedAt(step.outline, step.at);
      const leaving = Math.max(0, Math.min(1, (shapeSeconds - end) / 1.0));
      if (leaving >= 1) continue;
      const t = Math.max(0, Math.min(1, (shapeSeconds - step.at) / 1.8));
      out.push({ key: `outline-${step.at}-${step.outline}`, d, drawn: 1 - Math.pow(1 - t, 3), opacity: 1 - leaving });
    }
    return out;
  })();
  // State and province borders (from a states lines file in the geojson folder), in small tiles like the
  // country borders. Flat maps only: a globe is never in close enough for them.
  const stateLineElements = useMemo(() => {
    const flat = content.stateLines;
    if (!flat?.length || style.shape === 'globe') return [];
    const lines: LonLat[][] = flat.map((line) => {
      const points: LonLat[] = [];
      for (let i = 0; i + 1 < line.length; i += 2) points.push([line[i], line[i + 1]] as LonLat);
      return points;
    });
    const draw = geoPath(geometry.projection);
    return tileLines(lines, 4, 60)
      .map((tile) => draw({ type: 'MultiLineString', coordinates: tile }) ?? '')
      .filter(Boolean)
      .map((d, i) => <path key={`sl-${i}`} d={d} />);
  }, [geometry, content.stateLines, style.shape]);
  // The land grid's levels at this zoom: each spacing fades in once its lines are far enough apart on screen
  // (about 70 to 150 pixels) and the finest stop once they are closer than that.
  // The part of the world in view (west, south, east, north), reaching well past the frame's corners as a
  // leaned map shows more of the world toward the top; and how many pixels a degree of longitude takes.
  const viewWorld = (() => {
    if (isGlobe || !projection.invert) return null;
    const corners: Point[] = [[0, 0], [canvas.width, 0], [0, canvas.height], [canvas.width, canvas.height]];
    const spots = corners
      .map((p) => projection.invert!([(p[0] - transform.tx) / transform.k, (p[1] - transform.ty) / transform.k]))
      .filter((p): p is [number, number] => Boolean(p) && Number.isFinite(p![0]) && Number.isFinite(p![1]));
    if (spots.length < 4) return null;
    const lons = spots.map((p) => p[0]);
    const lats = spots.map((p) => p[1]);
    const spanLon = Math.max(...lons) - Math.min(...lons);
    const spanLat = Math.max(...lats) - Math.min(...lats);
    const box: [number, number, number, number] = [Math.min(...lons) - spanLon * 0.6, Math.min(...lats) - spanLat * 0.6, Math.max(...lons) + spanLon * 0.6, Math.max(...lats) + spanLat * 1.6];
    return { box, pxPerDegree: canvas.width / Math.max(1e-6, spanLon) };
  })();
  const landGridLevels = (() => {
    if (!style.landGrid || !viewWorld) return [];
    const { box, pxPerDegree } = viewWorld;
    const out: { step: number; d: string; opacity: number }[] = [];
    for (const step of LAND_GRID_STEPS) {
      const spacing = step * pxPerDegree;
      const t = Math.max(0, Math.min(1, (spacing - 70) / 80));
      if (t <= 0.01) continue;
      out.push({ step, d: landGridPath(projection, step, box), opacity: 0.1 * t * t * (3 - 2 * t) });
    }
    return out;
  })();
  // They come in as the camera closes in on a region (where the state names start) and stay from there on.
  const stateLinesShown = (() => {
    const t = Math.max(0, Math.min(1, (view.zoom - 2.4) / 1.4));
    return t * t * (3 - 2 * t);
  })();

  const titlePos = cornerPosition(text.position, canvas);
  const textColor = text.color ?? (isDarkColor(text.panel ? text.panelColor : sceneBackground) ? '#F5F3EE' : theme.colors.ink);
  // How much sharper the leaned plane is drawn in a render (see the map plane below). The preview keeps it
  // at 1, as drawing four times the pixels on every frame would make playback stutter.
  const tiltDetail = getRemotionEnvironment().isRendering ? TILT_DETAIL : 1;
  const titleLines = [
    text.showTitle && text.title.trim() ? { key: 'title', value: text.title, size: text.titleSize, weight: 700, font: displayFont, opacity: 1 } : null,
    text.showSubtitle && text.subtitle.trim() ? { key: 'subtitle', value: text.subtitle, size: text.subtitleSize, weight: 500, font: bodyFont, opacity: 0.78 } : null,
  ].filter((line): line is NonNullable<typeof line> => line !== null);

  // The atlas edit map never sits still: the whole view breathes slowly in and out and drifts a little, and
  // while a travel line draws the view leans gently the way it is going, like a camera following it.
  const drift = (() => {
    if (!atlas) return undefined;
    const t = frame / canvas.fps;
    const s = 1.02 + 0.03 * (1 - Math.cos((2 * Math.PI * t) / 40));
    const roomX = ((s - 1) * canvas.width) / 2;
    const roomY = ((s - 1) * canvas.height) / 2;
    let px = roomX * 0.45 * Math.sin((2 * Math.PI * t) / 53);
    let py = roomY * 0.4 * Math.sin((2 * Math.PI * t) / 67 + 1);
    for (const route of content.routes) {
      if (!route.enabled || (route.style ?? 'line') !== 'line') continue;
      const progress = route.landedAgo != null ? 1 : entranceAt(frame, route.timing);
      const fade = exitFactorAt(frame, route.exitFrame, route.exitDuration, route.timing);
      if (progress <= 0 || fade <= 0) continue;
      const a = screen(route.from.lon, route.from.lat);
      const b = screen(route.to.lon, route.to.lat);
      if (!a || !b) continue;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const lp = Math.min(1, progress);
      const lean = (lp < 0.5 ? 4 * lp * lp * lp : 1 - (-2 * lp + 2) ** 3 / 2) * fade;
      // Leaning the way the line goes moves the map the other way, so the head comes toward the middle.
      px -= ((b[0] - a[0]) / len) * roomX * 0.5 * lean;
      py -= ((b[1] - a[1]) / len) * roomY * 0.5 * lean;
    }
    // A plane flying across the map is followed the same way.
    for (const badge of content.badges ?? []) {
      if (!badge.enabled || badge.kind !== 'icon' || (badge.builtIn ?? '').replace(/^icon:/, '') !== 'plane' || !badge.moveTo || badge.moveStart == null) continue;
      if (visibilityAt(frame, badge.timing, badge.exitFrame ?? null, badge.exitDuration) <= 0) continue;
      const a = screen(badge.place.lon, badge.place.lat);
      const b = screen(badge.moveTo.lon, badge.moveTo.lat);
      if (!a || !b) continue;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const lp = Math.max(0, Math.min(1, (frame - badge.moveStart) / Math.max(1, badge.moveFrames ?? 84)));
      const lean = lp < 0.5 ? 4 * lp * lp * lp : 1 - (-2 * lp + 2) ** 3 / 2;
      px -= ((b[0] - a[0]) / len) * roomX * 0.6 * lean;
      py -= ((b[1] - a[1]) / len) * roomY * 0.6 * lean;
    }
    px = Math.max(-roomX, Math.min(roomX, px));
    py = Math.max(-roomY, Math.min(roomY, py));
    return `translate(${px.toFixed(2)}px, ${py.toFixed(2)}px) scale(${s.toFixed(5)})`;
  })();

  return (
    <AbsoluteFill style={{ backgroundColor: sceneBackground, fontFamily: bodyFont, ...typographyVars(theme.typography), transform: drift, transformOrigin: '50% 50%' }}>
      {/* The map plane: flat by default, leaned back like a table under a low camera for a strike. */}
      {/* A leaned plane is drawn by the browser from a flat picture of the map, made at the plane's own size
          and then stretched by the perspective (most toward the bottom of the frame), which made a tilted map
          soft in renders. In a render the plane is laid out at TILT_DETAIL times the size and scaled back
          down by the same amount inside the lean: it lands in exactly the same place, from a sharper picture. */}
      <div
        // Chrome remembers how sharply it last drew a leaned layer, so the same frame could come out a little
        // different depending on which frames a render tab drew before it (seen as flicker). In a render the
        // leaned plane is a new layer on every frame, so each frame is drawn the same way however it is reached.
        key={tiltDetail > 1 && pitch > 0.05 ? `plane-${frame}` : 'plane'}
        style={{
          position: 'absolute',
          left: pitch > 0.05 ? ((1 - tiltDetail) * canvas.width) / 2 : 0,
          top: pitch > 0.05 ? (1 - tiltDetail) * TILT_ORIGIN_Y * canvas.height : 0,
          width: pitch > 0.05 ? canvas.width * tiltDetail : canvas.width,
          height: pitch > 0.05 ? canvas.height * tiltDetail : canvas.height,
          transformOrigin: `50% ${TILT_ORIGIN_Y * 100}%`,
          transform: pitch > 0.05 ? `perspective(${(canvas.height * 1.5).toFixed(0)}px) rotateX(${pitch.toFixed(2)}deg) scale(${(tiltScale(pitch, canvas) / tiltDetail).toFixed(4)})` : undefined,
        }}
      >
      <div style={{ position: 'absolute', left: 0, top: 0, width: canvas.width, height: canvas.height, zoom: pitch > 0.05 ? tiltDetail : 1 }}>
      {isGlobe && reliefMode && relief ? (
        <div style={{ position: 'absolute', inset: 0, opacity: intro }}>
          <GlobeReliefLayer
            asset={relief}
            projection={projection}
            canvas={canvas}
            style={style}
            frameKey={`${view.globe?.lon}|${view.globe?.lat}|${view.globe?.zoom}`}
          />
        </div>
      ) : null}
      <svg width={canvas.width} height={canvas.height} viewBox={`0 0 ${canvas.width} ${canvas.height}`} style={{ display: 'block', position: 'absolute', inset: 0 }}>
        <defs>
          <clipPath id={clipId}>
            <path d={geometry.outline} />
          </clipPath>
          {isGlobe ? (
            <>
              <radialGradient id={shadeId} cx="0.38" cy="0.32" r="0.75">
                <stop offset="0" stopColor="#FFFFFF" stopOpacity={0.28 * style.globeShading} />
                <stop offset="0.45" stopColor="#FFFFFF" stopOpacity={0} />
                <stop offset="0.8" stopColor="#000000" stopOpacity={0.18 * style.globeShading} />
                <stop offset="1" stopColor="#000000" stopOpacity={0.55 * style.globeShading} />
              </radialGradient>
              <filter id={glowId} x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation={Math.max(1, globeRadiusPx * 0.07)} />
              </filter>
            </>
          ) : null}
        </defs>
        {isGlobe && style.globeGlow > 0 ? (
          <circle
            cx={canvas.width / 2}
            cy={canvas.height / 2}
            r={globeRadiusPx * 1.04}
            fill={style.globeGlowColor}
            opacity={style.globeGlow * intro}
            filter={`url(#${glowId})`}
          />
        ) : null}
        <g
          transform={`translate(${transform.tx} ${transform.ty}) scale(${transform.k})`}
          opacity={intro}
        >
          <g id={layerId}>
          {(content.shapes ?? []).some((shape) => shape.kind === 'area') ? (
            <clipPath id={`${layerId}-landclip`}>{landShapes}</clipPath>
          ) : null}
          {style.showOcean && !reliefMode ? (
            <path d={geometry.outline} fill={colors.ocean} />
          ) : null}
          {!isGlobe && reliefMode && relief && flatBounds ? (
            <>
              <path d={geometry.outline} fill={colors.background} />
              <FlatReliefLayer
                asset={relief}
                projection={projection}
                bounds={flatBounds}
                quality={reliefQuality}
                style={style}
                clipId={clipId}
                cacheKey={reliefKey}
              />
            </>
          ) : null}
          {graticule ? (
            <path d={graticule} {...strokeProps} stroke={colors.graticule} strokeWidth={style.graticuleWidth} clipPath={`url(#${clipId})`} />
          ) : null}
          {landOpacity > 0 ? (
            <g opacity={landOpacity}>
              {landElements}
            </g>
          ) : null}
          {choropleth.enabled && choroplethBase > 0 ? (
            <g fill={choropleth.noDataColor} opacity={choroplethBase}>{landShapes}</g>
          ) : null}
          {fills.map((fill) => {
            const shape = countryShapes.get(fill.countryId);
            const visible = entranceAt(frame, choropleth.timing, fill.delay);
            if (!shape || visible <= 0) return null;
            return <path key={`ch-${fill.countryId}`} d={shape.d} fill={fill.color} opacity={visible} />;
          })}
          {rivers.length > 0
            ? rivers.map((d, index) => <path key={`rv-${index}`} d={d} {...strokeProps} stroke={colors.river} strokeWidth={style.riverWidth} />)
            : null}
          {dim > 0 && !bakedDim ? <g fill={sceneBackground} opacity={dim * 0.85}>{landShapes}</g> : null}
          {highlightStates.map(({ highlight, countries }) =>
            highlight.fill
              ? countries.map(({ id, visible, progress, exit }) => {
                  const shape = shapeOf(highlight, id);
                  if (!shape || visible <= 0) return null;
                  const eraPathsFor = eraFills.get(`hl|${highlight.id}|${id}`);
                  if (highlight.reveal === 'spread') {
                    // A path spread that only holds a corridor keeps its clip once it has finished.
                    const partial = highlight.spreadShape === 'path' && (highlight.spreadReach ?? 1) < 0.999;
                    const spread = progress < 1 || partial ? spreadFor(highlight, id, progress) : null;
                    if ((progress < 1 || partial) && (!spread || !spread.clip)) return null;
                    const clip = safeId(`${layerId}-spread-${highlight.id}-${id}`);
                    return (
                      <g key={`hl-${highlight.id}-${id}`}>
                        {spread ? (
                          <clipPath id={clip}>
                            <path d={spread.clip} />
                          </clipPath>
                        ) : null}
                        {eraPathsFor ? (
                          <g clipPath={spread ? `url(#${clip})` : undefined}>{eraFill(`${highlight.id}-${id}`, eraPathsFor, highlight.color, highlight.opacity * exit)}</g>
                        ) : (
                          <path
                            d={shape.d}
                            fill={highlight.color}
                            fillOpacity={highlight.opacity * exit}
                            clipPath={spread ? `url(#${clip})` : undefined}
                          />
                        )}
                      </g>
                    );
                  }
                  if (eraPathsFor) return <g key={`hl-${highlight.id}-${id}`}>{eraFill(`${highlight.id}-${id}`, eraPathsFor, highlight.color, highlight.opacity * visible)}</g>;
                  return (
                    <path
                      key={`hl-${highlight.id}-${id}`}
                      d={shape.d}
                      fill={highlight.color}
                      fillOpacity={highlight.opacity * visible}
                    />
                  );
                })
              : null,
          )}
          {shapeStates.map(({ shape, progress, visible }) => {
            if (shape.kind !== 'area' && shape.kind !== 'ring') return null;
            const geo = shapeGeometry(shape);
            const d = geo ? areaPath(geo as Parameters<typeof areaPath>[0]) : null;
            if (!d) return null;
            const fade = visible * Math.min(1, progress * 1.4);
            const hatch = safeId(`${layerId}-hatch-${shape.id}`);
            // Stripes are fixed to the map, so they move with it rather than crawling as the camera zooms.
            // Two stripe sizes, a power of two apart, blend into each other as the zoom changes, so the
            // stripes keep a steady size on screen without ever jumping from one size to the next.
            const level = Math.log2(Math.max(0.05, transform.k));
            const fine = Math.pow(2, Math.floor(level));
            const blend = level - Math.floor(level);
            const stripes = [
              { id: `${hatch}-a`, k: fine, weight: 1 - blend },
              { id: `${hatch}-b`, k: fine * 2, weight: blend },
            ];
            const patterns = shape.hatched
              ? stripes.map((stripe) => (
                  <pattern key={stripe.id} id={stripe.id} patternUnits="userSpaceOnUse" width={22 / stripe.k} height={22 / stripe.k} patternTransform="rotate(45)">
                    <rect width={8 / stripe.k} height={22 / stripe.k} fill={shade(shape.color, -0.35)} opacity={0.8} />
                  </pattern>
                ))
              : null;
            const historic = eraFills.get(`sh|${shape.id}`);
            if (historic) {
              // A historical country: filled like any lit country, along the map's own coastline.
              return (
                <g key={`sha-${shape.id}`} opacity={fade}>
                  {patterns}
                  {eraFill(
                    `sh-${shape.id}`,
                    historic,
                    shape.color,
                    shape.fillOpacity,
                    shape.hatched ? stripes.map((stripe) => ({ fill: `url(#${stripe.id})`, opacity: stripe.weight })) : [],
                  )}
                </g>
              );
            }
            // A drawn area stops at the coast; a range ring may cross the sea.
            const landOnly = shape.kind === 'area' ? `url(#${layerId}-landclip)` : undefined;
            return (
              <g key={`sha-${shape.id}`} opacity={fade} clipPath={landOnly}>
                {patterns}
                {shape.fillOpacity > 0 ? <path d={d} fill={shape.color} fillOpacity={shape.fillOpacity} /> : null}
                {shape.hatched
                  ? stripes.map((stripe) => (stripe.weight > 0.01 ? <path key={`f-${stripe.id}`} d={d} fill={`url(#${stripe.id})`} opacity={stripe.weight} /> : null))
                  : null}
              </g>
            );
          })}
          {style.showBorders && style.borderWidth > 0 && modernBorders > 0 ? (
            <>
              {/* "fade borders Libya, Egypt, Syria": a mask wipes the lines along those countries' outlines away. */}
              {borderFades.length > 0 ? (
                <mask id={`${layerId}-borderfade`} maskUnits="userSpaceOnUse" x={-1e6} y={-1e6} width={2e6} height={2e6}>
                  <rect x={-1e6} y={-1e6} width={2e6} height={2e6} fill="#FFFFFF" />
                  {borderFades.map(({ id, amount }) => {
                    const country = geometry.countries.find((entry) => entry.id === id);
                    return country ? (
                      <path key={id} d={country.d} fill="none" stroke="#000000" strokeOpacity={amount} strokeWidth={(style.borderWidth * 6 + 4) / transform.k} strokeLinejoin="round" />
                    ) : null;
                  })}
                </mask>
              ) : null}
              <g
                opacity={modernBorders}
                {...mapStroke}
                stroke={colors.border}
                strokeWidth={style.borderWidth / transform.k}
                mask={borderFades.length > 0 ? `url(#${layerId}-borderfade)` : undefined}
              >
                {borderElements}
              </g>
            </>
          ) : null}
          {style.terrain && viewWorld ? (
            // Shaded relief: light and shadow laid faintly over the land and any country's colour.
            <TerrainLayer projection={projection} k={transform.k} box={viewWorld.box} opacity={style.terrainStrength ?? 1} />
          ) : null}
          {landGridLevels.length > 0 ? (
            // The land grid: faint dark lines engraved into the land (and into a highlighted country's colour),
            // never over the sea. Coarse lines are drawn again at every finer level, so they read a little stronger.
            <g clipPath={`url(#${layerId}-gridclip)`} {...mapStroke} stroke="#050606" strokeWidth={1 / transform.k}>
              <clipPath id={`${layerId}-gridclip`}>{landShapes}</clipPath>
              {landGridLevels.map((level) => (
                <path key={level.step} d={level.d} opacity={level.opacity} />
              ))}
            </g>
          ) : null}
          {stateLineElements.length > 0 && stateLinesShown > 0.01 && style.showBorders ? (
            // Thinner and quieter than a country border, so the two never read as the same line.
            <g opacity={stateLinesShown * 0.8 * modernBorders} {...mapStroke} strokeLinejoin="round" stroke={colors.border} strokeWidth={(Math.max(0.6, style.borderWidth) * 0.6) / transform.k}>
              {stateLineElements}
            </g>
          ) : null}
          {style.showCoastline && style.coastlineWidth > 0 ? (
            <g {...mapStroke} stroke={colors.coastline} strokeWidth={style.coastlineWidth / transform.k}>
              {coastElements}
            </g>
          ) : null}
          {stateOutlinesNow.map((outline) => (
            // A state's border drawn round it like a pen line, with a faint wash inside.
            <g key={outline.key} opacity={outline.opacity}>
              <path d={outline.d} fill={colors.label} fillOpacity={0.06 * outline.drawn} stroke="none" />
              <path d={outline.d} fill="none" stroke={colors.label} strokeOpacity={0.14} strokeWidth={9 / transform.k} strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - outline.drawn} />
              <path d={outline.d} fill="none" stroke={colors.label} strokeWidth={2.6 / transform.k} strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - outline.drawn} />
            </g>
          ))}
          {layOvers.map((shape) =>
            shape.flag ? (
              // A flag laid over a country, cut to its shape and drawn down from its northern edge.
              <g key={shape.key} opacity={shape.opacity * 0.86}>
                <clipPath id={`${layerId}-${shape.key}`}>
                  <path d={shape.d} />
                </clipPath>
                <clipPath id={`${layerId}-${shape.key}-drop`}>
                  <rect x={shape.flag.x - 1} y={shape.flag.y - 1} width={shape.flag.width + 2} height={(shape.flag.height + 2) * shape.flag.drop} />
                </clipPath>
                <g clipPath={`url(#${layerId}-${shape.key}-drop)`}>
                  <image href={shape.flag.url} x={shape.flag.x} y={shape.flag.y} width={shape.flag.width} height={shape.flag.height} preserveAspectRatio="none" clipPath={`url(#${layerId}-${shape.key})`} />
                </g>
              </g>
            ) : (
              // A country's shape laid over another, in off-white with no outline and no name.
              <path key={shape.key} d={shape.d} fill="#ECE9E1" fillOpacity={0.8} opacity={shape.opacity} />
            ),
          )}
          {eraStates.length > 0 ? (
            <clipPath id={`${layerId}-land`}>{landShapes}</clipPath>
          ) : null}
          {eraStates.map(({ era, visible }) => (
            // Only the era's frontiers, and only over land: the map's own coastline does the rest.
            <g key={`era-${era.id}`} opacity={visible} clipPath={`url(#${layerId}-land)`}>
              {(eraPaths.get(era.id) ?? []).map((d, index) => (
                <path key={index} d={d} {...strokeProps} stroke={era.borderColor} strokeWidth={era.borderWidth} />
              ))}
            </g>
          ))}
          {highlightStates.map(({ highlight, countries }) =>
            highlight.outline
              ? countries.map(({ id, visible }) => {
                  const shape = shapeOf(highlight, id);
                  if (!shape || visible <= 0) return null;
                  const pulse = highlight.pulse && visible > 0.99 ? pulseAt(frame - highlight.timing.startFrame, 40) : 0;
                  return (
                    <path
                      key={`hlo-${highlight.id}-${id}`}
                      d={shape.d}
                      {...strokeProps}
                      stroke={highlight.outlineColor}
                      strokeWidth={highlight.outlineWidth * (1 + pulse * 1.2)}
                      opacity={visible}
                    />
                  );
                })
              : null,
          )}
          {highlightStates.map(({ highlight, countries }) =>
            highlight.reveal === 'spread' && highlight.showFront && highlight.frontWidth > 0
              ? countries.map(({ id, progress, exit }) => {
                  const shape = shapeOf(highlight, id);
                  if (!shape || progress <= 0 || progress >= 1) return null;
                  const spread = spreadFor(highlight, id, progress);
                  if (!spread || !spread.front) return null;
                  const clip = safeId(`${layerId}-front-${highlight.id}-${id}`);
                  return (
                    <g key={`hlf-${highlight.id}-${id}`}>
                      <clipPath id={clip}>
                        <path d={shape.d} />
                      </clipPath>
                      <path
                        d={spread.front}
                        {...strokeProps}
                        stroke={highlight.frontColor}
                        strokeWidth={highlight.frontWidth}
                        clipPath={`url(#${clip})`}
                        opacity={exit}
                      />
                    </g>
                  );
                })
              : null,
          )}
          </g>
          {/* The copies either side are drawn only when the view reaches past the map's edge (over the
              Pacific); drawing them every frame tripled the cost of each frame for nothing. */}
          {view.wrap && wrapNeed.left ? <use href={`#${layerId}`} transform={`translate(${-view.wrap} 0)`} /> : null}
          {view.wrap && wrapNeed.right ? <use href={`#${layerId}`} transform={`translate(${view.wrap} 0)`} /> : null}
          {isGlobe && style.globeShading > 0 ? (
            // The shading belongs to the whole ball, so it eases off as the camera moves in close.
            <path d={geometry.outline} fill={`url(#${shadeId})`} opacity={1 / Math.max(1, view.zoom)} />
          ) : null}
        </g>

        {/* Screen-space layers: sized in output pixels whatever the zoom. */}
        <g opacity={intro}>
          {style.basemapLabels && (style.basemapLabels.countries || style.basemapLabels.states) ? (
            <BasemapLabels
              screen={screen}
              toLonLat={
                isGlobe || !projection.invert
                  ? null
                  : (point) => {
                      const lonLat = projection.invert!([(point[0] - transform.tx) / transform.k, (point[1] - transform.ty) / transform.k]);
                      return lonLat ? [((((lonLat[0] + 180) % 360) + 360) % 360) - 180, lonLat[1]] : null;
                    }
              }
              zoom={view.zoom}
              width={canvas.width}
              height={canvas.height}
              countries={style.basemapLabels.countries}
              states={style.basemapLabels.states ? content.stateLabels ?? null : null}
              skip={new Set(highlightStates.flatMap(({ highlight, countries }) => (highlight.labelMode !== 'custom' ? [] : countries.filter((entry) => entry.visible > 0.2).map((entry) => entry.id))))}
              wallShown={wallShown}
              named={new Set([...content.markers.map((marker) => marker.place.label), ...(content.badges ?? []).map((badge) => badge.label ?? '')].map((name) => name.trim().toLowerCase()).filter(Boolean))}
              filled={new Set(highlightStates.flatMap(({ highlight, countries }) => (highlight.fill ? countries.filter((entry) => entry.visible > 0.5).map((entry) => entry.id) : [])))}
              color={colors.label}
              inkOnFill="#0F1110"
              fontFamily={MAP_SERIF}
              reserved={wallBoxes}
              focus={(() => {
                // Where something is happening now: badges (where they are along a move), towns and callouts.
                const points: [number, number][] = [];
                const add = (lon: number, lat: number) => {
                  points.push([lon, lat]);
                };
                for (const badge of content.badges ?? []) {
                  if (!badge.enabled || visibilityAt(frame, badge.timing, badge.exitFrame ?? null, badge.exitDuration) <= 0.2) continue;
                  const t = badge.moveTo && badge.moveFrames ? Math.max(0, Math.min(1, (frame - (badge.moveStart ?? 0)) / badge.moveFrames)) : 0;
                  add(badge.place.lon + ((badge.moveTo?.lon ?? badge.place.lon) - badge.place.lon) * t, badge.place.lat + ((badge.moveTo?.lat ?? badge.place.lat) - badge.place.lat) * t);
                }
                for (const marker of content.markers) {
                  if (marker.enabled === false || visibilityAt(frame, marker.timing, marker.exitFrame ?? null, marker.exitDuration) <= 0.2) continue;
                  add(marker.place.lon, marker.place.lat);
                }
                for (const callout of content.callouts ?? []) {
                  if (!callout.enabled || visibilityAt(frame, callout.timing, callout.exitFrame ?? null, callout.exitDuration) <= 0.2) continue;
                  add(callout.place.lon, callout.place.lat);
                }
                return points;
              })()}
              mentioned={new Set((content.story?.steps ?? []).flatMap((step) => [step.place?.label ?? '', step.label ?? '']).map((name) => name.trim().toLowerCase()).filter(Boolean))}
            />
          ) : null}
          {wallNames()}
          {choropleth.enabled && choropleth.showValues
            ? fills.map((fill) => {
                const country = countryById(fill.countryId);
                const at = country ? screen(country.labelPoint[0], country.labelPoint[1]) : null;
                if (!at) return null;
                return (
                  <MapLabel
                    key={`val-${fill.countryId}`}
                    at={at}
                    text={formatChoroplethValue(fill.value, choropleth)}
                    style={choropleth.valueLabel}
                    gap={LABEL_GAP}
                    fallbackColor={colors.label}
                    haloColor={colors.labelHalo}
                    fontFamily={bodyFont}
                    opacity={entranceAt(frame, choropleth.timing, fill.delay)}
                  />
                );
              })
            : null}

          {shapeStates.map(({ shape, progress, visible }) => {
            // Areas are outlined in map space, along the coast; here only lines, rings and measures draw on.
            if (shape.kind === 'area') {
              const text = shapeText(shape);
              const labelPoint = text ? (shapeLabels.get(shape.id) ?? null) : null;
              return labelPoint ? (
                <g key={`shl-${shape.id}`} opacity={visible}>
                  <MapLabel at={labelPoint} text={text} style={shapePlate} gap={0} fallbackColor={colors.label} haloColor={colors.labelHalo} fontFamily={bodyFont} opacity={Math.max(0, Math.min(1, (progress - 0.4) * 3))} />
                </g>
              ) : null;
            }
            const runs = shapeOutline(shape).flatMap(toScreenRun);
            if (runs.length === 0) return null;
            const drawn = shape.drawOn ? revealPolyline(runs, progress) : { segments: runs, tip: null, angle: 0, length: 0 };
            const width = shape.width;
            const dash =
              shape.dash === 'dashed' ? `${width * 3.2} ${width * 2.2}` : shape.dash === 'dotted' ? `0.1 ${width * 2.4}` : undefined;
            const text = shapeText(shape);
            const labelPoint = text ? (shapeLabels.get(shape.id) ?? null) : null;
            // A measure ends in short bars across the line, like a scale on a chart.
            const ends =
              shape.kind === 'measure' && shape.showEnds !== false && !(shape.showEnds === undefined && shape.dash === 'dotted')
                ? [runs[0][0], runs[runs.length - 1][runs[runs.length - 1].length - 1]]
                : [];
            // "flow": a small light keeps running from the start to wherever the line has grown to.
            const beam = (() => {
              if (!shape.flow || drawn.segments.length === 0) return null;
              const period = canvas.fps * 1.6;
              const phase = ((frame - shape.timing.startFrame) % period) / period;
              if (phase < 0) return null;
              const reach = revealPolyline(runs, Math.max(0.001, progress * phase));
              return reach.tip ? { at: reach.tip, fade: Math.sin(Math.PI * phase) } : null;
            })();
            const endAngle = (from: Point, to: Point) => Math.atan2(to[1] - from[1], to[0] - from[0]) + Math.PI / 2;
            const first = runs[0];
            const last = runs[runs.length - 1];
            return (
              <g key={`shl-${shape.id}`} opacity={visible}>
                {shape.ribbon ? (
                  // A ribbon: a broad, soft band of green, round at the ends, with a brighter core.
                  <>
                    <path d={polylinePath(drawn.segments)} fill="none" stroke={shape.color} strokeWidth={width * 7} strokeLinecap="round" strokeLinejoin="round" opacity={0.35} />
                    <path d={polylinePath(drawn.segments)} fill="none" stroke={shape.color} strokeWidth={width * 3.2} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} />
                  </>
                ) : null}
                {shape.ribbon ? null : <path
                  d={polylinePath(drawn.segments)}
                  fill="none"
                  stroke={shape.kind === 'line' || shape.kind === 'measure' ? colors.labelHalo : 'none'}
                  strokeWidth={width + 3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={dash}
                  opacity={0.7}
                />}
                {shape.ribbon ? null : <path
                  d={polylinePath(drawn.segments)}
                  fill="none"
                  stroke={shape.color}
                  strokeWidth={width}
                  strokeLinecap={shape.dash === 'dotted' ? 'round' : 'butt'}
                  strokeLinejoin="round"
                  strokeDasharray={dash}
                />}
                {ends.map((point, endIndex) => {
                  if (endIndex === 1 && progress < 0.999) return null;
                  const angle =
                    endIndex === 0
                      ? endAngle(first[0], first[Math.min(1, first.length - 1)])
                      : endAngle(last[Math.max(0, last.length - 2)], last[last.length - 1]);
                  const reach = width * 3.2;
                  return (
                    <line
                      key={endIndex}
                      x1={point[0] - Math.cos(angle) * reach}
                      y1={point[1] - Math.sin(angle) * reach}
                      x2={point[0] + Math.cos(angle) * reach}
                      y2={point[1] + Math.sin(angle) * reach}
                      stroke={shape.color}
                      strokeWidth={width}
                      strokeLinecap="round"
                    />
                  );
                })}
                {beam ? (
                  <g opacity={beam.fade}>
                    <circle cx={beam.at[0]} cy={beam.at[1]} r={width * 3.2} fill={colors.labelHalo} opacity={0.35} />
                    <circle cx={beam.at[0]} cy={beam.at[1]} r={width * 1.6} fill="#FFFFFF" />
                  </g>
                ) : null}
                {labelPoint ? (
                  <MapLabel
                    at={labelPoint}
                    text={text}
                    style={shapePlate}
                    gap={0}
                    fallbackColor={colors.label}
                    haloColor={colors.labelHalo}
                    fontFamily={bodyFont}
                    opacity={Math.max(0, Math.min(1, (progress - 0.55) * 3))}
                  />
                ) : null}
              </g>
            );
          })}

          {content.routes.map((route, index) => {
            if (!route.enabled) return null;
            // A strike that landed before the map's first frame is there from frame 0.
            const progress = route.landedAgo != null ? 1 : entranceAt(frame, route.timing);
            const fade = exitFactorAt(frame, route.exitFrame, route.exitDuration, route.timing);
            if (progress <= 0 || fade <= 0) return null;
            const revealed = view.revealRoute(route, index, progress);
            const start = screen(route.from.lon, route.from.lat);
            const end = screen(route.to.lon, route.to.lat);
            const dash =
              route.dash === 'dashed'
                ? `${route.width * 3} ${route.width * 2}`
                : route.dash === 'dotted'
                  ? `0.1 ${route.width * 2.2}`
                  : undefined;
            const tip = revealed.tip;
            const arrived = progress >= 0.999;
            // On the atlas edit map an ordinary travel line (not an army, a strike or a convoy) is the flowing brush stroke.
            const atlasTravel = atlas && (route.style ?? 'line') === 'line' && !route.convoy;
            const travelPoints =
              atlasTravel && start && end
                ? travelCurveThrough([start, ...(route.via ?? []).map((stop) => screen(stop.lon, stop.lat)).filter((p): p is Point => p !== null), end], index % 2 === 0 ? 1 : -1, TRAVEL_BEND)
                : null;
            // Each stop on the way is named as the line reaches it.
            const stopLabels =
              route.labelStops && (route.via ?? []).length > 0
                ? (() => {
                    const stops = [route.from, ...(route.via ?? []), route.to];
                    const legs = stops.slice(1).map((stop, k) => geoDistance([stops[k].lon, stops[k].lat], [stop.lon, stop.lat]));
                    const total = legs.reduce((sum, leg) => sum + leg, 0) || 1;
                    let walked = 0;
                    return (route.via ?? []).map((stop, k) => {
                      walked += legs[k];
                      const share = walked / total;
                      const at = screen(stop.lon, stop.lat);
                      // A point on the way with no name (bare coordinates) gets no dot either.
                      if (!at || progress < share || !stop.label) return null;
                      const shown = Math.min(1, (progress - share) * 12);
                      return (
                        <g key={`stop-${k}`} opacity={shown}>
                          <circle cx={at[0]} cy={at[1]} r={Math.max(4, route.endpointSize / 2)} fill={shade(route.color, -0.25)} stroke={colors.labelHalo} strokeWidth={2} />
                          {stop.label ? (
                            // Stops alternate below and above the line, so two close towns (Caen, Falaise) never sit on each other.
                            <MapLabel at={at} text={stop.label} style={{ ...route.label, position: k % 2 === 0 ? 'bottom' : 'top', offsetY: k % 2 === 0 ? 4 : route.label.offsetY }} gap={route.endpointSize / 2 + LABEL_GAP} fallbackColor={colors.label} haloColor={colors.labelHalo} fontFamily={bodyFont} opacity={1} />
                          ) : null}
                        </g>
                      );
                    });
                  })()
                : null;
            // Units ride a little behind the front, and stay where they arrive.
            const unitSize = route.travelerSize * 2.6;
            const lag = route.travelerLag ?? 0.07;
            const units =
              route.travelerIcon && (route.style === 'advance' || route.style === 'retreat' || route.style === 'invade')
                ? (() => {
                    const at = Math.max(0.001, Math.min(1, progress) - lag * Math.min(1, progress / Math.max(0.001, lag * 2)));
                    const placed = view.revealRoute(route, index, at);
                    if (!placed.tip || (!route.holdTraveler && progress >= 0.999)) return null;
                    if (route.unitsUntil != null && frame >= route.unitsUntil) return null;
                    return <UnitIcons icon={route.travelerIcon} at={placed.tip} angle={placed.angle} size={unitSize} count={route.travelerCount ?? 1} color={route.travelerColor} heading={start && end ? Math.atan2(end[1] - start[1], end[0] - start[0]) : undefined} />;
                  })()
                : null;
            if (route.style === 'invade') {
              return (
                <g key={route.id} opacity={fade}>
                  {units}
                  {stopLabels}
                  {(route.labelEnds === 'both' || route.labelEnds === 'start') && start ? (
                    <MapLabel at={start} text={route.from.label} style={route.label} gap={LABEL_GAP} fallbackColor={colors.label} haloColor={colors.labelHalo} fontFamily={bodyFont} opacity={Math.min(1, progress * 4)} />
                  ) : null}
                  {(route.labelEnds === 'both' || route.labelEnds === 'end') && end ? (
                    <MapLabel at={end} text={route.to.label} style={route.label} gap={LABEL_GAP} fallbackColor={colors.label} haloColor={colors.labelHalo} fontFamily={bodyFont} opacity={Math.max(0, (progress - 0.9) * 10)} />
                  ) : null}
                </g>
              );
            }
            if (route.style === 'strike' && route.trackless) {
              // A strike on a place: a bombing run. The jet flies slowly in from past the edge of the frame on a
              // straight line, lets a bomb go just before each spot it passes over, and flies on out. Each bomb
              // falls (shrinking as it drops away from the camera) and lands with its own flash, shockwaves and
              // scorch mark, one after another along the jet's path.
              const fps = canvas.fps;
              const flight = Math.max(1, route.timing.durationInFrames);
              const fall = Math.round(fps * 0.6);
              const spots = route.hits?.length
                ? route.hits.map((spot) => ({ lon: spot.lon, lat: spot.lat, land: spot.land ?? flight + fall }))
                : [{ lon: route.to.lon, lat: route.to.lat, land: flight + fall }];
              const lastLand = Math.max(...spots.map((spot) => spot.land));
              // Already landed before the map's first frame ("landed 15.6s ago"): only the marks and their pulse.
              const elapsed = route.landedAgo != null ? frame + route.landedAgo + lastLand : frame - route.timing.startFrame;
              // Where the jet is (in longitude and latitude) at a share k of its run in: 0 at its start, 1 over the target.
              const along = (k: number): Point | null =>
                screen(route.from.lon + (route.to.lon - route.from.lon) * k, route.from.lat + (route.to.lat - route.from.lat) * k);
              const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
              const smooth = (t: number) => t * t * (3 - 2 * t);
              const ease = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
              const jetK = elapsed / flight;
              // It flies on well past its last drop and fades as it leaves.
              const outK = (lastLand - fall) / flight + 0.75;
              const jetAt = along(jetK);
              const ahead = along(jetK + 0.02);
              const heading = jetAt && ahead ? Math.atan2(ahead[1] - jetAt[1], ahead[0] - jetAt[0]) : 0;
              const jetOpacity = jetK <= 0 ? 0 : (1 - smooth(clamp01((jetK - (outK - 0.3)) / 0.3))) * Math.min(1, jetK * 12);
              const payload = route.travelerIcon ?? 'icon:aerial-bomb';
              const jetSize = unitSize * 1.25;
              return (
                <g key={route.id} opacity={fade}>
                  {spots.map((spot, hitIndex) => {
                    const release = spot.land - fall;
                    const dropT = (elapsed - release) / fall;
                    if (route.blastOnly || dropT < 0 || dropT >= 1) return null;
                    const from = along(release / flight);
                    const to = screen(spot.lon, spot.lat);
                    if (!from || !to) return null;
                    const t = smooth(clamp01(dropT));
                    const at: Point = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
                    const scale = 1 - 0.55 * t;
                    return (
                      <g key={`bomb-${hitIndex}`} transform={`translate(${at[0].toFixed(2)} ${at[1].toFixed(2)}) scale(${scale.toFixed(3)}) translate(${(-at[0]).toFixed(2)} ${(-at[1]).toFixed(2)})`}>
                        <UnitIcons icon={payload} at={at} angle={heading} size={unitSize * 0.9} count={1} rotate color={route.travelerColor} />
                      </g>
                    );
                  })}
                  {!route.blastOnly && jetAt && jetOpacity > 0.01 && elapsed >= 0 ? (
                    <g opacity={jetOpacity}>
                      <UnitIcons icon="icon:fighter-jet" at={jetAt} angle={heading} size={jetSize} count={1} rotate color={route.travelerColor} />
                    </g>
                  ) : null}
                  {spots.map((spot, hitIndex) => {
                    const since = elapsed - spot.land;
                    const hitAt = screen(spot.lon, spot.lat);
                    if (since < 0 || !hitAt) return null;
                    const flash = since < 12 ? since / 12 : null;
                    const core = since < 18 ? since / 18 : null;
                    return (
                      <g key={`hit-${hitIndex}`}>
                        {/* What is left after the hit: a scorch mark and a dull ring. */}
                        <circle cx={hitAt[0]} cy={hitAt[1]} r={20} fill="none" stroke={route.color} strokeWidth={3} opacity={Math.min(0.7, since / 10)} />
                        <circle cx={hitAt[0]} cy={hitAt[1]} r={10} fill={shade(route.color, -0.55)} opacity={Math.min(0.95, since / 6)} />
                        {[0, 6].map((delay) => {
                          const t = (since - delay) / 30;
                          if (t < 0 || t > 1) return null;
                          return <circle key={delay} cx={hitAt[0]} cy={hitAt[1]} r={14 + 190 * ease(t)} fill="none" stroke="#FFFFFF" strokeWidth={Math.max(0.5, 6 * (1 - t))} opacity={(1 - t) * 0.9} />;
                        })}
                        {core !== null ? <circle cx={hitAt[0]} cy={hitAt[1]} r={16 + 34 * ease(core)} fill="#F28C28" opacity={(1 - core) * 0.95} /> : null}
                        {/* The spot it hit keeps pulsing for as long as the map stays on it. */}
                        {since > 30
                          ? [0, 0.5].map((shift) => {
                              const period = fps * 1.4;
                              const phase = (((since - 30) / period + shift) % 1 + 1) % 1;
                              return (
                                <circle
                                  key={`pulse-${shift}`}
                                  cx={hitAt[0]}
                                  cy={hitAt[1]}
                                  r={18 + 70 * ease(phase)}
                                  fill="none"
                                  stroke={route.color}
                                  strokeWidth={Math.max(1, 4 * (1 - phase))}
                                  opacity={(1 - phase) * 0.8 * Math.min(1, (since - 30) / 12)}
                                />
                              );
                            })
                          : null}
                        {flash !== null ? <circle cx={hitAt[0]} cy={hitAt[1]} r={24 + 110 * ease(flash)} fill="#FFF4C8" opacity={(1 - flash) * 0.9} /> : null}
                      </g>
                    );
                  })}
                </g>
              );
            }
            if (route.style === 'strike') {
              // An air strike: a fighter jet flies in on a straight line, lets the missile go just before
              // the target, and flies on out; the missile falls (shrinking as it drops away from the
              // camera) onto the target, then the flash, the shockwaves and a scorch mark.
              if (!start || !end) return null;
              const fps = canvas.fps;
              const flight = Math.max(1, route.timing.durationInFrames);
              const fall = Math.round(fps * 0.6);
              const onward = Math.round(fps * 1.2);
              // A strike that landed before the map's first frame ("landed 15.6s ago") carries on from there:
              // no jet or drop, just its mark and pulse, in step with the sequence before.
              const elapsed = route.landedAgo != null ? frame + route.landedAgo + flight + fall : frame - route.timing.startFrame;
              const dx = end[0] - start[0];
              const dy = end[1] - start[1];
              const span = Math.max(1, Math.hypot(dx, dy));
              const ux = dx / span;
              const uy = dy / span;
              const heading = Math.atan2(dy, dx);
              const drift = Math.min(60, span * 0.15);
              const release: Point = [end[0] - ux * drift, end[1] - uy * drift];
              const beyond = Math.min(420, Math.max(180, span * 0.35));
              const exitPoint: Point = [end[0] + ux * beyond, end[1] + uy * beyond];
              const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
              const smooth = (t: number) => t * t * (3 - 2 * t);
              let jet: Point;
              let jetOpacity = 1;
              if (elapsed <= flight) {
                const t = clamp01(elapsed / flight);
                jet = [start[0] + (release[0] - start[0]) * t, start[1] + (release[1] - start[1]) * t];
              } else {
                const t = clamp01((elapsed - flight) / onward);
                jet = [release[0] + (exitPoint[0] - release[0]) * t, release[1] + (exitPoint[1] - release[1]) * t];
                jetOpacity = 1 - smooth(clamp01((t - 0.55) / 0.45));
              }
              const dropT = (elapsed - flight) / fall;
              const since = elapsed - flight - fall;
              const trailFade = since > 0 ? Math.max(0, 1 - since / (fps * 1.5)) : 1;
              const ease = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
              const flash = since >= 0 && since < 12 ? since / 12 : null;
              const core = since >= 0 && since < 18 ? since / 18 : null;
              const payload = route.travelerIcon ?? 'icon:missile';
              const salvo = Math.max(1, route.travelerCount ?? 1);
              // Bombs on several spots ("hits …"): one bomb on each, all landing at once, each with its own blast.
              const targets: Point[] = route.hits?.length ? route.hits.map((spot) => screen(spot.lon, spot.lat)).filter((point): point is Point => Boolean(point)) : [end];
              const jetSize = unitSize * 1.25;
              const across: Point = [-uy, ux];
              return (
                <g key={route.id} opacity={fade}>
                  {/* The jet's dotted track, fading once the strike has landed (none for a strike on a place). */}
                  {route.trackless ? null : <path
                    d={`M${start[0].toFixed(1)},${start[1].toFixed(1)}L${jet[0].toFixed(1)},${jet[1].toFixed(1)}`}
                    fill="none"
                    stroke={route.color}
                    strokeWidth={route.width}
                    strokeLinecap="round"
                    strokeDasharray={`0.1 ${route.width * 3}`}
                    opacity={0.85 * trailFade * jetOpacity}
                  />}
                  {dropT >= 0 && dropT < 1
                    ? Array.from({ length: salvo }, (_, index) => {
                        const offset = (index - (salvo - 1) / 2) * unitSize * 0.7;
                        const t = smooth(clamp01(dropT));
                        const from: Point = [release[0] + across[0] * offset, release[1] + across[1] * offset];
                        const to: Point = route.hits?.length && targets[index] ? targets[index] : [end[0] + across[0] * offset * 0.6, end[1] + across[1] * offset * 0.6];
                        const at: Point = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
                        const scale = 1 - 0.55 * t;
                        return (
                          <g key={index} transform={`translate(${at[0].toFixed(2)} ${at[1].toFixed(2)}) scale(${scale.toFixed(3)}) translate(${(-at[0]).toFixed(2)} ${(-at[1]).toFixed(2)})`}>
                            <UnitIcons icon={payload} at={at} angle={heading} size={unitSize * 0.9} count={1} rotate color={route.travelerColor} />
                          </g>
                        );
                      })
                    : null}
                  {jetOpacity > 0.01 ? (
                    <g opacity={jetOpacity}>
                      <UnitIcons icon="icon:fighter-jet" at={jet} angle={heading} size={jetSize} count={1} rotate color={route.travelerColor} />
                    </g>
                  ) : null}
                  {since >= 0 ? (
                    <g>
                      {targets.map((hitAt, hitIndex) => (
                        <g key={`hit-${hitIndex}`}>
                      {/* What is left after the hit: a scorch mark and a dull ring. */}
                      <circle cx={hitAt[0]} cy={hitAt[1]} r={20} fill="none" stroke={route.color} strokeWidth={3} opacity={Math.min(0.7, since / 10)} />
                      <circle cx={hitAt[0]} cy={hitAt[1]} r={10} fill={shade(route.color, -0.55)} opacity={Math.min(0.95, since / 6)} />
                      {[0, 6].map((delay) => {
                        const t = (since - delay) / 30;
                        if (t < 0 || t > 1) return null;
                        return (
                          <circle key={delay} cx={hitAt[0]} cy={hitAt[1]} r={14 + 190 * ease(t)} fill="none" stroke="#FFFFFF" strokeWidth={Math.max(0.5, 6 * (1 - t))} opacity={(1 - t) * 0.9} />
                        );
                      })}
                      {core !== null ? <circle cx={hitAt[0]} cy={hitAt[1]} r={16 + 34 * ease(core)} fill="#F28C28" opacity={(1 - core) * 0.95} /> : null}
                      {/* A strike on a place keeps pulsing on the spot it hit for as long as the map stays on it. */}
                      {route.trackless && since > 30
                        ? [0, 0.5].map((shift) => {
                            const period = fps * 1.4;
                            const phase = (((since - 30) / period + shift) % 1 + 1) % 1;
                            return (
                              <circle
                                key={`pulse-${shift}`}
                                cx={hitAt[0]}
                                cy={hitAt[1]}
                                r={18 + 70 * ease(phase)}
                                fill="none"
                                stroke={route.color}
                                strokeWidth={Math.max(1, 4 * (1 - phase))}
                                opacity={(1 - phase) * 0.8 * Math.min(1, (since - 30) / 12)}
                              />
                            );
                          })
                        : null}
                      {flash !== null ? <circle cx={hitAt[0]} cy={hitAt[1]} r={24 + 110 * ease(flash)} fill="#FFF4C8" opacity={(1 - flash) * 0.9} /> : null}
                                            </g>
                      ))}
                    </g>
                  ) : null}
                  {(route.labelEnds === 'both' || route.labelEnds === 'end') ? (
                    <MapLabel at={end} text={route.to.label} style={route.label} gap={28 + LABEL_GAP} fallbackColor={colors.label} haloColor={colors.labelHalo} fontFamily={bodyFont} opacity={since >= 0 ? Math.min(1, since / 10) : 0} />
                  ) : null}
                </g>
              );
            }
            if (route.style === 'advance' || route.style === 'retreat') {
              // An army's movement: a solid line for an advance, a dotted one for a retreat, the units on
              // it, and a ring marking where it ends. No arrows.
              const retreat = route.style === 'retreat';
              const width = Math.max(3, route.width);
              const lineDash = retreat ? `0.1 ${width * 2.6}` : undefined;
              const d = polylinePath(revealed.segments);
              if (route.hideLine) {
                // Boats and ships: only the icons cross the water.
                return (
                  <g key={route.id} opacity={fade}>
                    {units}
                    {stopLabels}
                  </g>
                );
              }
              return (
                <g key={route.id} opacity={fade}>
                  <path d={d} fill="none" stroke={colors.labelHalo} strokeWidth={width + 3} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={retreat ? `0.1 ${width * 2.6}` : undefined} opacity={0.6} />
                  <path d={d} fill="none" stroke={shade(route.color, -0.25)} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={lineDash} />
                  {start ? <circle cx={start[0]} cy={start[1]} r={width * 1.3} fill={shade(route.color, -0.25)} stroke={colors.labelHalo} strokeWidth={2} /> : null}
                  {end && arrived ? (
                    <g>
                      <circle cx={end[0]} cy={end[1]} r={width * 3.2} fill="none" stroke={shade(route.color, -0.25)} strokeWidth={2.5} />
                      <circle cx={end[0]} cy={end[1]} r={width * 1.3} fill={shade(route.color, -0.25)} stroke={colors.labelHalo} strokeWidth={2} />
                    </g>
                  ) : null}
                  {units}
                  {stopLabels}
                  {(route.labelEnds === 'both' || route.labelEnds === 'start') && start ? (
                    <MapLabel at={start} text={route.from.label} style={route.label} gap={width * 1.3 + LABEL_GAP} fallbackColor={colors.label} haloColor={colors.labelHalo} fontFamily={bodyFont} opacity={Math.min(1, progress * 4)} />
                  ) : null}
                  {(route.labelEnds === 'both' || route.labelEnds === 'end') && end ? (
                    <MapLabel at={end} text={route.to.label} style={route.label} gap={width * 3.2 + LABEL_GAP} fallbackColor={colors.label} haloColor={colors.labelHalo} fontFamily={bodyFont} opacity={Math.max(0, (progress - 0.9) * 10)} />
                  ) : null}
                </g>
              );
            }
            // A convoy hit by a strike burns out: its vehicles and its line fade away just after the bomb lands,
            // leaving only the scorch mark and its pulse.
            const struck = route.convoy && route.unitsUntil != null ? Math.max(0, Math.min(1, 1 - (frame - route.unitsUntil) / (canvas.fps * 0.9))) : 1;
            if (struck <= 0) return null;
            return (
              <g key={route.id} opacity={fade * struck}>
                {route.hideLine ? null : travelPoints ? (
                  // The atlas travel line: one flowing S-curve brush stroke, thin where it sets off, swelling toward its head.
                  <TaperedLine
                    points={travelPoints}
                    progress={progress}
                    color={route.color}
                    maxWidth={Math.max(7, route.width * 2.8)}
                  />
                ) : (
                  <path
                    d={polylinePath(revealed.segments)}
                    fill="none"
                    stroke={route.color}
                    strokeWidth={route.width}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={dash}
                  />
                )}
                {route.showEndpoints && start ? (
                  <circle cx={start[0]} cy={start[1]} r={route.endpointSize / 2} fill={route.color} stroke={colors.labelHalo} strokeWidth={2} />
                ) : null}
                {route.showEndpoints && end && arrived ? (
                  <circle cx={end[0]} cy={end[1]} r={route.endpointSize / 2} fill={route.color} stroke={colors.labelHalo} strokeWidth={2} />
                ) : null}
                {route.arrowHead && tip ? (
                  <polygon
                    points={`0,0 ${-route.arrowSize},${route.arrowSize * 0.5} ${-route.arrowSize * 0.72},0 ${-route.arrowSize},${-route.arrowSize * 0.5}`}
                    fill={route.color}
                    transform={`translate(${tip[0]} ${tip[1]}) rotate(${(revealed.angle * 180) / Math.PI})`}
                  />
                ) : null}
                {route.traveler && tip && !arrived && !(atlasTravel && !route.travelerIcon) ? (
                  route.travelerIcon ? (
                    <MapIcon icon={route.travelerIcon} at={tip} size={route.travelerSize * 2.6} />
                  ) : (
                    <circle cx={tip[0]} cy={tip[1]} r={route.travelerSize / 2} fill={route.travelerColor} stroke={colors.labelHalo} strokeWidth={2} />
                  )
                ) : null}
                {route.convoy && route.travelerIcon
                  ? // A convoy: vehicles in single file, each a little behind the one ahead, as big as an army's units,
                    // so the eye follows them out along the line; they stay where they stop.
                    Array.from({ length: Math.max(1, route.travelerCount ?? 3) }, (_, k) => {
                      const gap = 0.07;
                      const at = Math.min(1, progress) - k * gap * Math.min(1, progress / (gap * 3));
                      if (at <= 0.001) return null;
                      const placed = view.revealRoute(route, index, at);
                      if (!placed.tip) return null;
                      return (
                        <UnitIcons
                          key={`convoy-${k}`}
                          icon={route.travelerIcon!}
                          at={placed.tip}
                          angle={placed.angle}
                          size={route.travelerSize * 2.6}
                          count={1}
                          color={route.travelerColor}
                          heading={start && end ? Math.atan2(end[1] - start[1], end[0] - start[0]) : undefined}
                        />
                      );
                    })
                  : null}
                {route.flow && arrived && !(travelPoints && !route.travelerIcon)
                  ? // Goods keep moving along the finished line, fading in and out at the ends.
                    [0, 1, 2].map((k) => {
                      const since = frame - (route.timing.startFrame + route.timing.durationInFrames);
                      const fraction = (since / (canvas.fps * 3.2) + k / 3) % 1;
                      const point = travelPoints ? travelPointAt(travelPoints, fraction)?.p ?? null : view.revealRoute(route, index, Math.max(0.001, fraction)).tip;
                      if (!point) return null;
                      const fadeEnds = Math.sin(Math.PI * fraction);
                      return route.travelerIcon ? (
                        <g key={k} opacity={fadeEnds}>
                          <MapIcon icon={route.travelerIcon} at={point} size={route.travelerSize * 2.6} />
                        </g>
                      ) : (
                        <circle key={k} cx={point[0]} cy={point[1]} r={route.travelerSize / 2} fill={route.travelerColor} stroke={colors.labelHalo} strokeWidth={2} opacity={fadeEnds} />
                      );
                    })
                  : null}
                {stopLabels}
                {(route.labelEnds === 'both' || route.labelEnds === 'start') && start ? (
                  <MapLabel at={start} text={route.from.label} style={route.label} gap={route.endpointSize / 2 + LABEL_GAP} fallbackColor={colors.label} haloColor={colors.labelHalo} fontFamily={bodyFont} opacity={Math.min(1, progress * 4)} />
                ) : null}
                {(route.labelEnds === 'both' || route.labelEnds === 'end') && end ? (
                  <MapLabel at={end} text={route.to.label} style={route.label} gap={route.endpointSize / 2 + LABEL_GAP} fallbackColor={colors.label} haloColor={colors.labelHalo} fontFamily={bodyFont} opacity={Math.max(0, (progress - 0.9) * 10)} />
                ) : null}
              </g>
            );
          })}

          {content.markers.map((marker) => {
            if (!marker.enabled) return null;
            const visible = visibilityAt(frame, marker.timing, marker.exitFrame, marker.exitDuration);
            if (visible <= 0) return null;
            const at = screen(marker.place.lon, marker.place.lat);
            if (!at) return null;
            // A marker already up before the map's first frame ("marked 42.6s ago") pulses on in step with the
            // sequence before.
            const grow = marker.shownAgo != null ? 1 : entranceAt(frame, marker.timing);
            const since = marker.shownAgo != null ? frame + marker.shownAgo : Math.max(0, frame - marker.timing.startFrame - marker.timing.durationInFrames);
            const period = Math.max(0.2, marker.pulseSpeed ?? 1) * canvas.fps;
            const pulse = (since % period) / period;
            const pulseColor = marker.pulseColor ?? marker.color;
            const pulseScale = Math.max(1, marker.pulseScale ?? 2.2);
            const baseRadius = marker.size / 2;
            return (
              <g key={marker.id} opacity={visible}>
                {marker.pulse && grow >= 1 ? (
                  (marker.pulseStyle ?? 'ring') === 'beacon' ? (
                    [0, 1, 2].map((k) => {
                      const phase = (pulse + k / 3) % 1;
                      return (
                        <circle
                          key={k}
                          cx={at[0]}
                          cy={at[1]}
                          r={baseRadius * (1 + phase * (pulseScale - 1))}
                          fill="none"
                          stroke={pulseColor}
                          strokeWidth={Math.max(1.5, marker.size * 0.1)}
                          opacity={(1 - phase) * 0.65}
                        />
                      );
                    })
                  ) : marker.pulseStyle === 'dashed' || marker.pulseStyle === 'burst' ? (
                    // A dashed white ring that grows and fades; a burst adds short radiating ticks.
                    <g>
                      {[0, 0.5].map((shift, k) => {
                        const phase = (pulse + shift) % 1;
                        const radius = baseRadius * (0.6 + phase * (pulseScale - 0.6));
                        return (
                          <circle
                            key={k}
                            cx={at[0]}
                            cy={at[1]}
                            r={radius}
                            fill="none"
                            stroke={pulseColor}
                            strokeWidth={Math.max(2, marker.size * 0.06)}
                            strokeDasharray={`${Math.max(3, radius * 0.16)} ${Math.max(2, radius * 0.1)}`}
                            opacity={(1 - phase) * 0.9}
                          />
                        );
                      })}
                      {marker.pulseStyle === 'burst'
                        ? Array.from({ length: 16 }, (_, k) => {
                            const angle = (k / 16) * Math.PI * 2;
                            const inner = baseRadius * (0.9 + pulse * 0.9);
                            const outer = inner + baseRadius * (k % 2 === 0 ? 0.45 : 0.28);
                            return (
                              <line
                                key={`t${k}`}
                                x1={at[0] + Math.cos(angle) * inner}
                                y1={at[1] + Math.sin(angle) * inner}
                                x2={at[0] + Math.cos(angle) * outer}
                                y2={at[1] + Math.sin(angle) * outer}
                                stroke={pulseColor}
                                strokeWidth={Math.max(2, marker.size * 0.05)}
                                strokeLinecap="round"
                                opacity={(1 - pulse) * 0.85}
                              />
                            );
                          })
                        : null}
                      <circle cx={at[0]} cy={at[1]} r={baseRadius * 0.55} fill={pulseColor} opacity={0.18} />
                    </g>
                  ) : (marker.pulseStyle ?? 'ring') === 'glow' ? (
                    [0.55, 0.32, 0.16].map((opacity, k) => (
                      <circle
                        key={k}
                        cx={at[0]}
                        cy={at[1]}
                        r={baseRadius * (1.4 + k * 0.75 + pulse * 0.35 * (pulseScale - 1))}
                        fill={pulseColor}
                        opacity={opacity * (0.7 + 0.3 * Math.sin(pulse * Math.PI * 2))}
                      />
                    ))
                  ) : (
                    <circle
                      cx={at[0]}
                      cy={at[1]}
                      r={baseRadius * (1 + pulse * (pulseScale - 1))}
                      fill="none"
                      stroke={pulseColor}
                      strokeWidth={2}
                      opacity={1 - pulse}
                    />
                  )
                ) : null}
                <g transform={`translate(${at[0]} ${at[1]}) scale(${0.4 + 0.6 * grow})`}>
                  {markerShape(marker.shape, marker.size, marker.color, colors.labelHalo)}
                </g>
                {marker.flag && findFlag(marker.flag) ? (
                  <g transform={`translate(${at[0] + marker.size * 0.7} ${at[1] - marker.size * 0.95}) scale(${grow})`}>
                    <rect x={-2} y={-2} width={marker.size * 2.4 + 4} height={marker.size * 1.64 + 4} rx={3} fill={colors.labelHalo} />
                    <svg x={0} y={0} width={marker.size * 2.4} height={marker.size * 1.6} viewBox="0 0 60 40" dangerouslySetInnerHTML={{ __html: flagMarkup(marker.flag ?? '') ?? '' }} />
                  </g>
                ) : null}
                {marker.icon ? (
                  // A small card with the drawing, hanging just below the point (names sit above).
                  <g transform={`translate(${at[0]} ${at[1]}) scale(${grow})`}>
                    <line x1={0} y1={marker.size * 0.5} x2={0} y2={marker.size * 1.1} stroke={marker.color} strokeWidth={2} />
                    <rect x={-marker.size * 1.6} y={marker.size * 1.1} width={marker.size * 3.2} height={marker.size * 3.2} rx={marker.size * 0.5} fill="#FFFFFF" stroke={marker.color} strokeWidth={2} />
                    <MapIcon icon={marker.icon} at={[0, marker.size * 2.7]} size={marker.size * 2.6} />
                  </g>
                ) : null}
                {marker.beam
                  ? (() => {
                      beams.push({ key: `beam-${marker.id}`, at, since: frame - marker.timing.startFrame, opacity: visible });
                      return null;
                    })()
                  : null}
                {marker.showLabel && (marker.plate || marker.beam) ? (
                  (() => {
                    // A town lit by a beam is named on a plate beside it, above the glow, so it still reads.
                    plateLabels.push({
                      key: `plate-${marker.id}`,
                      at,
                      text: marker.place.label,
                      light: marker.plateLight ?? '',
                      side: marker.labelSide ?? (marker.beam ? 'right' : marker.label.position),
                      gap: marker.beam ? 46 : marker.shape === 'none' ? 0 : marker.size / 2 + LABEL_GAP,
                      opacity: visible,
                      rise: grow,
                    });
                    return null;
                  })()
                ) : marker.showLabel ? (
                  (() => {
                    // A town's name is set exactly like the province names printed on the map: small italics, no
                    // halo, in dark ink on a highlighted country and in the map's own label colour elsewhere.
                    const town = marker.label.italic && !marker.label.halo;
                    const onFill = town && filledHere(marker.place.lon, marker.place.lat);
                    const own = marker.labelSide ? { ...marker.label, position: marker.labelSide } : marker.label;
                    const style = town ? { ...own, color: onFill ? '#0F1110' : own.color, weight: onFill ? 500 : 400 } : own;
                    return (
                      <MapLabel
                        at={marker.shape === 'pin' ? [at[0], at[1] - marker.size * 1.1] : at}
                        text={marker.place.label}
                        style={style}
                        // A side the beat chose ("label below") sets the name well off the spot, clear of the
                        // badges and lines that gather there (inland of a town on the coast, say).
                        gap={marker.size / 2 + LABEL_GAP + (marker.labelSide ? 52 : 0)}
                        fallbackColor={colors.label}
                        haloColor={colors.labelHalo}
                        fontFamily={bodyFont}
                        opacity={visible * (town ? (onFill ? 0.78 : 0.5) : 1)}
                      />
                    );
                  })()
                ) : null}
              </g>
            );
          })}

          {highlightStates.map(({ highlight, countries }) => {
            // A highlighted country is named like every other country on the map (see BasemapLabels), in
            // dark ink on its fill, not on a coloured tag; only a beat's own custom label gets a tag.
            if (highlight.labelMode === 'none' || highlight.labelMode === 'country-names') return null;
            // Fade labels in over the last 15% of zoom before the threshold.
            const zoomGate =
              highlight.labelMinZoom <= 0
                ? 1
                : Math.min(1, Math.max(0, (view.zoom - highlight.labelMinZoom * 0.85) / (highlight.labelMinZoom * 0.15)));
            if (zoomGate <= 0) return null;
            if (highlight.labelMode === 'custom') {
              const first = countries[0];
              const country = first ? countryById(first.id) : undefined;
              const at = country ? screen(country.labelPoint[0], country.labelPoint[1]) : null;
              if (!at || !first) return null;
              return (
                <MapLabel key={`hll-${highlight.id}`} at={at} text={highlight.labelText} style={highlight.label} gap={LABEL_GAP} fallbackColor={colors.label} haloColor={colors.labelHalo} fontFamily={bodyFont} opacity={first.visible * zoomGate} />
              );
            }
            // Country names keep clear of the badges and units around them, for as long as the highlight shows.
            // The spot is chosen once, as the highlight settles, and then kept on the land: as the camera
            // moves the name travels with its country and never jumps to a new spot or slides across it.
            const settle = view.screenAt ? view.screenAt(highlight.timing.startFrame + highlight.timing.durationInFrames) : null;
            const pickScreen = settle?.screen ?? screen;
            let occupiedCache: [number, number, number, number][] | null = null;
            const occupied = () => (occupiedCache ??= occupiedDuring(highlight.timing.startFrame, highlight.exitFrame === null ? Infinity : highlight.exitFrame + highlight.exitDuration, pickScreen));
            const ratio = settle ? view.transform.k / Math.max(1e-6, settle.k) : 1;
            return countries.map(({ id, visible }) => {
              const country = countryById(id);
              const at = country ? screen(country.labelPoint[0], country.labelPoint[1]) : null;
              const pickAt = country ? pickScreen(country.labelPoint[0], country.labelPoint[1]) : null;
              if (!country || !at || !pickAt) return null;
              const text = highlight.label.uppercase ? country.name.toLocaleUpperCase() : country.name;
              const w = measureText(text, highlight.label.size, highlight.label.weight, bodyFont, highlight.label.uppercase ? 0.06 : 0) + highlight.label.paddingX * 2 + 8;
              const h = highlight.label.size * 1.25 + highlight.label.paddingY * 2 + 6;
              const box = (point: Point): [number, number, number, number] => [point[0] - w / 2, point[1] - h / 2, point[0] + w / 2, point[1] + h / 2];
              const clear = (point: Point) => !occupied().some((other) => box(point)[0] < other[2] && box(point)[2] > other[0] && box(point)[1] < other[3] && box(point)[3] > other[1]);
              // A spot only counts if the whole name sits on the country's own land: the name may move
              // aside to make room, but never out over the sea or a neighbour.
              const pickTransform = settle?.transform ?? view.transform;
              const onLand = (point: Point) => {
                if (view.globe) return true;
                return [-w / 2 + 6, 0, w / 2 - 6].every((dx) => {
                  const mapPoint: [number, number] = [(point[0] + dx - pickTransform.tx) / pickTransform.k, (point[1] - pickTransform.ty) / pickTransform.k];
                  const lonLat = projection.invert ? projection.invert(mapPoint) : null;
                  if (!lonLat) return false;
                  const lon = ((((lonLat[0] + 180) % 360) + 360) % 360) - 180;
                  return onCountryLand(country.id, country.polygons as [number, number][][][], lon, lonLat[1]);
                });
              };
              const tries: [number, number][] = [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1], [0, 2], [0, -2]];
              // With no clear spot on its land, the name keeps its place on the country and is drawn on
              // top of whatever is there, rather than leaving the country.
              const cacheKey = settle ? `${highlight.id}|${id}` : '';
              let pick = cacheKey ? labelPicks.get(cacheKey) : undefined;
              if (!pick) {
                pick = { chosen: [0, 0], floats: true };
                for (const [sx, sy] of tries) {
                  const candidate: Point = [pickAt[0] + sx * w * 0.6, pickAt[1] + sy * h];
                  if (onLand(candidate) && clear(candidate)) {
                    pick = { chosen: [sx, sy], floats: false };
                    break;
                  }
                }
                if (cacheKey) labelPicks.set(cacheKey, pick);
              }
              const { chosen, floats } = pick;
              const placed: Point = [at[0] + chosen[0] * w * 0.6 * ratio, at[1] + chosen[1] * h * ratio];
              const plate = visible * zoomGate * (1 - (wallShown.get(id) ?? 0));
              if (plate <= 0.001) return null;
              if (floats) floatingLabels.push({ key: `hll-${highlight.id}-${id}`, at: placed, text: country.name, style: highlight.label, opacity: plate });
              if (floats) return null;
              return (
                <MapLabel key={`hll-${highlight.id}-${id}`} at={placed} text={country.name} style={highlight.label} gap={LABEL_GAP} fallbackColor={colors.label} haloColor={colors.labelHalo} fontFamily={bodyFont} opacity={plate} />
              );
            });
          })}
        </g>

        {legend && choroplethBase > 0 ? (
          <Legend
            legend={legend}
            title={choropleth.legendTitle}
            corner={choropleth.legendPosition}
            width={choropleth.legendWidth}
            canvas={canvas}
            ink={colors.label}
            halo={colors.labelHalo}
            font={bodyFont}
            opacity={choroplethBase}
          />
        ) : null}

        {titleLines.length > 0 || (text.showSource && text.source.trim()) ? (
          <TitleBlock
            lines={titleLines}
            source={text.showSource ? text.source : ''}
            sourceSize={text.sourceSize}
            position={titlePos}
            canvas={canvas}
            color={textColor}
            panel={text.panel}
            panelColor={text.panelColor}
            panelOpacity={text.panelOpacity}
            font={bodyFont}
            opacity={textIn}
          />
        ) : null}
      </svg>

      <Callouts
        callouts={content.callouts ?? []}
        frame={frame}
        fps={canvas.fps}
        canvas={canvas}
        screen={screen}
        dark={isDarkColor(sceneBackground)}
        font={bodyFont}
        hexagon={style.paletteId === EDIT_MAP_PALETTE.id}
      />

      </div>
      </div>

      {/* Badges stay upright: on a tilted map they are placed where their spot lands on the leaned plane,
          then drawn standing, above the map, rather than lying flat on it. */}
      <BadgeLayer
        content={content}
        assets={project.assets}
        frame={frame}
        canvas={canvas}
        screen={pitch > 0.05 ? tiltedScreen(screen, pitch, canvas) : screen}
        idPrefix={layerId}
        zoom={view.zoom}
        lift={Math.min(1, pitch / 45)}
      />

      {/* A layer of its own ('opacity'), so names and plates resting over the moving map are never folded in and
          out of the map's layers between frames, made new on every frame (see the year plate in MotionScene):
          a layer kept from the frame before can be dropped to make room for the new leaned map, and vanish. */}
      <svg key={`overlay-${frame}`} width={canvas.width} height={canvas.height} viewBox={`0 0 ${canvas.width} ${canvas.height}`} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible', willChange: 'opacity' }}>
        {floatingLabels.map((label) => (
          <MapLabel
            key={label.key}
            at={pitch > 0.05 ? tiltPoint(label.at, pitch, canvas) : label.at}
            text={label.text}
            style={label.style}
            gap={LABEL_GAP}
            fallbackColor={colors.label}
            haloColor={colors.labelHalo}
            fontFamily={bodyFont}
            opacity={label.opacity}
          />
        ))}
        {beams.map((beam) => (
          <LightBeam
            key={beam.key}
            at={beam.at}
            ground={pitch > 0.05 ? tiltPoint(beam.at, pitch, canvas) : beam.at}
            lean={Math.min(1, pitch / 45)}
            since={beam.since}
            opacity={beam.opacity}
            fps={canvas.fps}
            scale={canvas.height / 1080}
            id={`${layerId}-${beam.key}`}
          />
        ))}
        {plateLabels.map((plate) => (
          <MapPlate
            key={plate.key}
            at={pitch > 0.05 ? tiltPoint(plate.at, pitch, canvas) : plate.at}
            text={plate.text}
            light={plate.light}
            side={plate.side}
            gap={plate.gap}
            opacity={plate.opacity}
            rise={plate.rise}
            scale={canvas.height / 1080}
          />
        ))}
      </svg>

      <Watermark project={project} />

      <Headlines
        headlines={content.story?.headlines ?? []}
        frame={frame}
        fps={canvas.fps}
        canvas={canvas}
        accent={mapAccentsFor(style.paletteId, style.colors).highlight}
        dark={isDarkColor(sceneBackground)}
      />

      <BackgroundLayer
        settings={background}
        width={canvas.width}
        height={canvas.height}
        parts={movingTextureEnabled(background, false) ? ['moving', 'texture', 'particles', 'vignette'] : ['texture', 'particles', 'vignette']}
        tone={isDarkColor(sceneBackground) ? 'dark' : 'light'}
      />
    </AbsoluteFill>
  );
};

/** The same transform the tilted map plane uses, `perspective rotateX scale` about 50% 56%, as a function on points. */
const TILT_ORIGIN_Y = 0.56;
/** How many times its own size a tilted map plane is drawn at in a render, so the perspective doesn't soften it. */
const TILT_DETAIL = 2;
/**
 * How much the leaned-back map plane is enlarged: just enough that its far edge still reaches the top of
 * the frame, so the land runs on to the horizon instead of stopping under a dark band.
 */
export function tiltScale(pitch: number, canvas: { width: number; height: number }): number {
  const theta = (pitch * Math.PI) / 180;
  const reach = (canvas.height * TILT_ORIGIN_Y) / (canvas.height * 1.5);
  const need = 1 / Math.max(0.2, Math.cos(theta) - reach * Math.sin(theta));
  return Math.max(1, need * 1.03);
}
export function tiltPoint(point: Point, pitch: number, canvas: { width: number; height: number }): Point {
  const theta = (pitch * Math.PI) / 180;
  const s = tiltScale(pitch, canvas);
  const distance = canvas.height * 1.5;
  const ox = canvas.width / 2;
  const oy = canvas.height * TILT_ORIGIN_Y;
  const x = (point[0] - ox) * s;
  const y = (point[1] - oy) * s;
  const z = y * Math.sin(theta);
  const w = 1 - z / distance;
  return [ox + x / w, oy + (y * Math.cos(theta)) / w];
}

/** Undoes tiltPoint: where on the flat map a point seen on the leaned plane comes from. */
export function untiltPoint(point: Point, pitch: number, canvas: { width: number; height: number }): Point {
  const theta = (pitch * Math.PI) / 180;
  const s = tiltScale(pitch, canvas);
  const distance = canvas.height * 1.5;
  const ox = canvas.width / 2;
  const oy = canvas.height * TILT_ORIGIN_Y;
  const yv = point[1] - oy;
  const ys = yv / (Math.cos(theta) + (yv * Math.sin(theta)) / distance);
  const w = 1 - (ys * Math.sin(theta)) / distance;
  return [ox + ((point[0] - ox) * w) / s, oy + ys / s];
}

/** How much the lean magnifies the map side to side at a point (1 on a flat map). */
export function tiltMagnification(point: Point, pitch: number, canvas: { width: number; height: number }): number {
  if (pitch <= 0.05) return 1;
  const a = tiltPoint([point[0] - 0.5, point[1]], pitch, canvas);
  const b = tiltPoint([point[0] + 0.5, point[1]], pitch, canvas);
  return Math.max(1e-6, b[0] - a[0]);
}

/** A country's big name for one camera stop: where it is printed, how big, and the map's scale then. */
interface WallPick {
  lon: number;
  lat: number;
  size: number;
  k: number;
  /** How much the lean magnified that spot when the size was chosen. */
  mag: number;
  text: string;
}

/** Letter spacing of the big country names, in em: wide, like a wall map. */
const WALL_SPACING = 0.55;
/** The big country names are set heavy and thick: the boldest Montserrat, thickened with a stroke of the same ink. */
const WALL_FONT = '"Source Serif 4 Variable", "Source Serif 4", Georgia, serif';
const WALL_WEIGHT = 700;
const WALL_STROKE = 0.012;

/**
 * A column of light rising from a town ("beam"), like a searchlight from above marking the spot: it grows up
 * from the ground, a warm glow pools at its foot and slow rings spread out over the map from it.
 */
const LightBeam: React.FC<{ at: Point; ground: Point; lean: number; since: number; opacity: number; fps: number; scale: number; id: string }> = ({
  ground,
  lean,
  since,
  opacity,
  fps,
  scale,
  id,
}) => {
  if (opacity <= 0.001 || since < 0) return null;
  const grow = 1 - (1 - Math.min(1, since / (fps * 0.9))) ** 3;
  const height = 420 * scale * grow;
  const width = 38 * scale;
  const shimmer = 1 + 0.06 * Math.sin((since / fps) * Math.PI * 1.3);
  // Rings lie on the ground: squashed by the map's lean.
  const squash = 1 - 0.58 * lean;
  const period = fps * 1.8;
  const [x, y] = ground;
  return (
    <g opacity={opacity}>
      <defs>
        <linearGradient id={`${id}-col`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#FFF6D8" stopOpacity={0.75} />
          <stop offset="35%" stopColor="#FFF6D8" stopOpacity={0.32} />
          <stop offset="100%" stopColor="#FFF6D8" stopOpacity={0} />
        </linearGradient>
        <radialGradient id={`${id}-pool`}>
          <stop offset="0%" stopColor="#FFF6D8" stopOpacity={0.85} />
          <stop offset="60%" stopColor="#FFF6D8" stopOpacity={0.25} />
          <stop offset="100%" stopColor="#FFF6D8" stopOpacity={0} />
        </radialGradient>
      </defs>
      {[0, 1 / 3, 2 / 3].map((shift) => {
        const phase = ((since / period + shift) % 1 + 1) % 1;
        const r = (30 + 150 * (1 - (1 - phase) ** 2)) * scale;
        return (
          <ellipse key={shift} cx={x} cy={y} rx={r} ry={r * squash} fill="none" stroke="#FFF6D8" strokeWidth={Math.max(1, 3 * scale * (1 - phase))} opacity={(1 - phase) * 0.7 * grow} />
        );
      })}
      <ellipse cx={x} cy={y} rx={70 * scale * shimmer} ry={70 * scale * squash * shimmer} fill={`url(#${id}-pool)`} opacity={grow} />
      <path
        d={`M${(x - (width / 2) * shimmer).toFixed(1)},${y.toFixed(1)} L${(x - width * 0.9 * shimmer).toFixed(1)},${(y - height).toFixed(1)} L${(x + width * 0.9 * shimmer).toFixed(1)},${(y - height).toFixed(1)} L${(x + (width / 2) * shimmer).toFixed(1)},${y.toFixed(1)} Z`}
        fill={`url(#${id}-col)`}
      />
    </g>
  );
};

/**
 * Words on the map (map text, a site's name) on a dark rounded plate that stands upright above the map,
 * facing the camera: the first words bold, any second part lighter ("Fertile Crescent" "Plan").
 */
/** A second, separately placed big country name when zoomed in (off: the country's name stays at its spot). */
const SEPARATE_WALL_NAMES = false;
const PLATE_TEXT_FONT = '"Montserrat Variable", "Montserrat", "Inter Variable", sans-serif';
const MapPlate: React.FC<{
  at: Point;
  text: string;
  light: string;
  side: MapLabelStyle['position'];
  gap: number;
  opacity: number;
  rise: number;
  scale: number;
}> = ({ at, text, light, side, gap, opacity, rise, scale }) => {
  if (opacity <= 0.001 || !text.trim()) return null;
  const size = 30 * scale;
  const padX = 22 * scale;
  const padY = 13 * scale;
  const bold = text.trim();
  const rest = light.trim();
  const space = rest ? measureText(' ', size, 400, PLATE_TEXT_FONT, 0) : 0;
  const boldWidth = measureText(bold, size, 700, PLATE_TEXT_FONT, 0);
  const lightWidth = rest ? measureText(rest, size, 400, PLATE_TEXT_FONT, 0) : 0;
  const width = boldWidth + space + lightWidth + padX * 2;
  const height = size * 1.18 + padY * 2;
  const reach = gap * scale + 10 * scale;
  // Where the plate's top-left corner sits, from the side of the spot it is on.
  const [x, y] =
    side === 'left'
      ? [at[0] - reach - width, at[1] - height / 2]
      : side === 'top'
        ? [at[0] - width / 2, at[1] - reach - height]
        : side === 'bottom'
          ? [at[0] - width / 2, at[1] + reach]
          : side === 'right'
            ? [at[0] + reach, at[1] - height / 2]
            : [at[0] - width / 2, at[1] - height / 2];
  const e = 1 - (1 - Math.max(0, Math.min(1, rise))) ** 3;
  const lift = (1 - e) * 12 * scale;
  return (
    <g transform={`translate(${x.toFixed(2)} ${(y + lift).toFixed(2)})`} opacity={opacity * Math.min(1, e * 1.4)}>
      <rect
        width={width}
        height={height}
        rx={9 * scale}
        fill="#141615"
        fillOpacity={0.94}
        style={{ filter: `drop-shadow(0px ${(4 * scale).toFixed(1)}px ${(9 * scale).toFixed(1)}px rgba(0,0,0,0.35))` }}
      />
      <text x={padX} y={height / 2} dominantBaseline="central" fontFamily={PLATE_TEXT_FONT} fontSize={size} fill="#F4F1EA">
        <tspan fontWeight={700}>{bold}</tspan>
        {rest ? (
          <tspan fontWeight={400} fill="#CFCBC2">
            {' '}
            {rest}
          </tspan>
        ) : null}
      </text>
    </g>
  );
};

function tiltedScreen(screen: (lon: number, lat: number) => Point | null, pitch: number, canvas: { width: number; height: number }) {
  return (lon: number, lat: number) => {
    const at = screen(lon, lat);
    return at ? tiltPoint(at, pitch, canvas) : null;
  };
}

/** Degrees the map plane leans back by at a time: the tilt each beat asks for, eased in over about a second and a half. */
export function mapPitchAt(steps: MapStoryStep[], seconds: number, startTilted = false): number {
  const sorted = [...steps].sort((a, b) => a.at - b.at);
  const ease = (x: number) => x * x * (3 - 2 * x);
  const EASE_SECONDS = 1.5;
  let from = 0;
  let to = 0;
  let since = -Infinity;
  const valueAt = (time: number) => from + (to - from) * ease(Math.max(0, Math.min(1, (time - since) / EASE_SECONDS)));
  for (const step of sorted) {
    // Opening close, the first beat's tilt holds from the very first frame.
    const when = startTilted && since === -Infinity && step.at <= OPENING_SECONDS ? 0 : step.at;
    if (when > seconds) break;
    const target =
      typeof step.pitch === 'number' ? step.pitch : step.routeStyle === 'strike' ? 38 : !step.camera ? to : 0;
    if (target === to) continue;
    // A map that opens close ("map | start close") is already leaning on its first frame, so a sequence that
    // picks up a tilted map from the one before it does not start flat and tip back.
    const opening = startTilted && since === -Infinity && step.at <= OPENING_SECONDS;
    from = opening ? target : valueAt(step.at);
    to = target;
    since = step.at;
  }
  return valueAt(seconds);
}

/** The channel logo in a corner, from an upload named logo__… or the one picked in the panel. */
const Watermark: React.FC<{ project: MapProject }> = ({ project }) => {
  const watermark = project.content.watermark ?? defaultMapWatermark();
  if (!watermark.enabled) return null;
  const asset = watermarkAsset(project.assets, watermark);
  if (!asset?.dataUrl) return null;
  const { canvas } = project;
  const width = canvas.width * watermark.width;
  const margin = canvas.height * 0.045;
  const top = watermark.corner.startsWith('top');
  const left = watermark.corner.endsWith('left');
  return (
    <img
      src={asset.dataUrl}
      alt=""
      style={{
        position: 'absolute',
        width,
        height: 'auto',
        [top ? 'top' : 'bottom']: margin,
        [left ? 'left' : 'right']: margin * 1.2,
        opacity: watermark.opacity,
        pointerEvents: 'none',
      }}
    />
  );
};

const Legend: React.FC<{
  legend: NonNullable<ReturnType<typeof choroplethLegend>>;
  title: string;
  corner: MapCorner;
  width: number;
  canvas: CanvasSettings;
  ink: string;
  halo: string;
  font: string;
  opacity: number;
}> = ({ legend, title, corner, width, canvas, ink, halo, font, opacity }) => {
  const titleSize = 24;
  const labelSize = 19;
  const barHeight = 18;
  const hasTitle = title.trim().length > 0;
  const height = (hasTitle ? titleSize + 14 : 0) + barHeight + 10 + labelSize;
  const pos = cornerPosition(corner, canvas);
  const x = pos.align === 'right' ? canvas.width - EDGE_MARGIN - width : EDGE_MARGIN;
  const y = pos.top ? EDGE_MARGIN : canvas.height - EDGE_MARGIN - height;
  const barY = hasTitle ? titleSize + 14 : 0;
  const gradientId = 'map-legend-gradient';
  const blockWidth = width / Math.max(1, legend.stops.length);
  const textProps = {
    fontFamily: font,
    fill: ink,
    stroke: halo,
    strokeWidth: 4,
    paintOrder: 'stroke' as const,
    strokeLinejoin: 'round' as const,
  };
  return (
    <g transform={`translate(${x} ${y})`} opacity={opacity}>
      {hasTitle ? (
        <text x={0} y={titleSize} fontSize={titleSize} fontWeight={600} {...textProps}>
          {title}
        </text>
      ) : null}
      {legend.continuous ? (
        <>
          <defs>
            <linearGradient id={gradientId} x1="0" x2="1" y1="0" y2="0">
              {legend.stops.map((stop, index) => (
                <stop key={index} offset={index / (legend.stops.length - 1)} stopColor={stop.color} />
              ))}
            </linearGradient>
          </defs>
          <rect x={0} y={barY} width={width} height={barHeight} fill={`url(#${gradientId})`} />
          <text x={0} y={barY + barHeight + 10} fontSize={labelSize} dominantBaseline="hanging" {...textProps}>
            {legend.min}
          </text>
          <text x={width} y={barY + barHeight + 10} fontSize={labelSize} textAnchor="end" dominantBaseline="hanging" {...textProps}>
            {legend.max}
          </text>
        </>
      ) : (
        legend.stops.map((stop, index) => (
          <g key={index}>
            <rect x={index * blockWidth} y={barY} width={blockWidth - 2} height={barHeight} fill={stop.color} />
            <text x={index * blockWidth} y={barY + barHeight + 10} fontSize={labelSize * 0.9} dominantBaseline="hanging" {...textProps}>
              {stop.label}
            </text>
          </g>
        ))
      )}
    </g>
  );
};

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const easeOutBack = (t: number) => {
  const c = 1.4;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};

/** Stepped shadows under the letters so they read as raised off the map. */
const raised = (edge: string, depth: number) =>
  [
    ...Array.from({ length: depth }, (_, step) => `${(step + 1) * 0.6}px ${step + 1}px 0 ${edge}`),
    `0 ${depth * 2.4}px ${depth * 3.5}px rgba(0, 0, 0, 0.28)`,
  ].join(', ');

/** Figure, meter and flag cards anchored to places, with a thin leader line. */
const Callouts: React.FC<{
  callouts: NonNullable<MapProject['content']['callouts']>;
  frame: number;
  fps: number;
  canvas: CanvasSettings;
  screen: (lon: number, lat: number) => Point | null;
  dark: boolean;
  font: string;
  /** The edit's atlas map: a figure stands over its place as a big charcoal hexagon (a count, an amount). */
  hexagon?: boolean;
}> = ({ callouts, frame, fps, canvas, screen, dark, font, hexagon = false }) => {
  const visible = callouts.filter((callout) => callout.enabled);
  if (visible.length === 0) return null;
  const scale = canvas.height / 1080;
  const paper = dark ? 'rgba(24, 23, 21, 0.94)' : 'rgba(251, 248, 241, 0.95)';
  const ink = dark ? '#F4F1E8' : '#1C1C1E';
  const muted = dark ? '#A8A39A' : '#6E6A63';
  const track = dark ? '#4A4742' : '#D9D2C5';

  return (
    <AbsoluteFill style={{ pointerEvents: 'none', fontFamily: font }}>
      {visible.map((callout) => {
        const at = screen(callout.place.lon, callout.place.lat);
        if (!at) return null;
        const opacity = visibilityAt(frame, callout.timing, callout.exitFrame, callout.exitDuration);
        if (opacity <= 0.001) return null;
        const grow = entranceAt(frame, callout.timing);
        const shownValue = callout.value * Math.max(0, Math.min(1, grow));
        const valueText = formatMeterValue(shownValue, {
          prefix: callout.prefix,
          suffix: callout.suffix,
          decimals: callout.decimals,
        });
        const fraction = meterFraction(shownValue, callout.max);
        const width = Math.max(170, callout.width * scale);
        const side = at[0] > canvas.width * 0.6 ? 'left' : 'right';
        const leader = 38 * scale;
        const cardY = Math.min(canvas.height - 50 * scale, Math.max(50 * scale, at[1]));
        const flag = callout.style === 'flag' ? findFlag(callout.flag ?? '') : null;
        const icon = callout.icon && callout.icon !== 'none' ? iconDataUrl(callout.icon, { ink, accent: callout.color, light: paper, mid: track }) : null;
        const flagUrl = flag ? flagDataUrl(flag.iso2) : null;
        if (hexagon && callout.style === 'stat') {
          // A count or an amount: a big charcoal hexagon standing over its place, the figure in the channel
          // green and what it counts under it in small off-white capitals, with a thin stem down to the spot.
          const size = 236 * scale;
          const r = size / 2;
          const hex = Array.from({ length: 6 }, (_, i) => {
            const a = -Math.PI / 2 + (i * Math.PI) / 3;
            return `${(r + r * Math.cos(a)).toFixed(1)},${(r + r * Math.sin(a)).toFixed(1)}`;
          }).join(' ');
          const depth = 10 * scale;
          const lift = r * 1.32;
          const figure = callout.text || valueText;
          const caption = callout.subtext;
          const pop = 0.55 + 0.45 * grow;
          return (
            <div key={callout.id} style={{ position: 'absolute', left: 0, top: 0, width: canvas.width, height: canvas.height, opacity }}>
              <svg width={canvas.width} height={canvas.height} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
                <ellipse cx={at[0]} cy={at[1]} rx={r * 0.55 * grow} ry={r * 0.16 * grow} fill="#000000" opacity={0.22} />
                <line x1={at[0]} y1={at[1]} x2={at[0]} y2={at[1] - (lift - r * 0.9) * grow} stroke="#26272A" strokeWidth={3 * scale} />
                <g transform={`translate(${(at[0] - r * pop).toFixed(1)} ${(at[1] - lift - r * pop).toFixed(1)}) scale(${pop.toFixed(3)})`}>
                  <polygon points={hex} transform={`translate(0 ${depth.toFixed(1)})`} fill="#121314" opacity={0.9} />
                  <polygon points={hex} fill="#26272A" stroke="#3A3C3F" strokeWidth={2 * scale} strokeLinejoin="round" />
                  <text x={r} y={r - (caption ? 10 * scale : 0)} textAnchor="middle" dominantBaseline="central" fill="#00D45A" fontFamily={font} fontWeight={800} fontSize={(figure.length > 5 ? 52 : 64) * scale} style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {figure}
                  </text>
                  {caption ? (
                    <text x={r} y={r + 38 * scale} textAnchor="middle" dominantBaseline="central" fill="#F2EFE8" fontFamily={font} fontWeight={600} fontSize={15 * scale} letterSpacing="0.14em">
                      {caption.toLocaleUpperCase()}
                    </text>
                  ) : null}
                </g>
              </svg>
            </div>
          );
        }
        const ringSize = 64 * scale;
        const dash = gaugeDash(fraction, 24);
        const tip = gaugePoint(32, 32, 24, fraction);

        return (
          <React.Fragment key={callout.id}>
            <div
              style={{
                position: 'absolute',
                left: at[0],
                top: at[1],
                width: leader,
                height: 2,
                background: callout.color,
                transform: `translate(${side === 'right' ? 0 : -leader}px, -1px) scaleX(${grow})`,
                transformOrigin: side === 'right' ? '0 50%' : '100% 50%',
                opacity,
              }}
            />
            <div
              style={{
                position: 'absolute',
                left: at[0] + (side === 'right' ? leader : -leader),
                top: cardY,
                width,
                transform: `translate(${side === 'right' ? '0' : '-100%'}, -50%) translateY(${(1 - grow) * 16 * scale}px)`,
                opacity,
              }}
            >
              <div
                style={{
                  position: 'relative',
                  boxSizing: 'border-box',
                  background: paper,
                  border: `1px solid ${dark ? '#3A3833' : '#E2DBCD'}`,
                  borderLeft: `4px solid ${callout.color}`,
                  boxShadow: dark ? '0 12px 28px rgba(0,0,0,0.38)' : '0 12px 28px rgba(40,35,28,0.16)',
                  padding: `${14 * scale}px ${17 * scale}px`,
                  transform: `scale(${0.96 + 0.04 * grow})`,
                  transformOrigin: side === 'right' ? '0 50%' : '100% 50%',
                }}
              >
                {callout.style === 'flag' ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 13 * scale }}>
                    {flagUrl ? <img src={flagUrl} alt="" style={{ width: 74 * scale, height: 49 * scale, objectFit: 'cover', borderRadius: 2 * scale, boxShadow: `0 0 0 1px ${track}` }} /> : null}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ color: ink, fontFamily: font, fontSize: 24 * scale, fontWeight: 700, lineHeight: 1.08, letterSpacing: -0.3 * scale }}>
                        {callout.text || flag?.name || callout.place.label}
                      </div>
                      {callout.subtext ? <div style={{ color: muted, fontSize: 14 * scale, lineHeight: 1.25, marginTop: 3 * scale }}>{callout.subtext}</div> : null}
                      {callout.note ? <div style={{ color: callout.color, fontSize: 12 * scale, fontStyle: 'italic', lineHeight: 1.25, marginTop: 5 * scale }}>{callout.note}</div> : null}
                    </div>
                  </div>
                ) : (
                  <>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 * scale }}>
                      {icon ? <img src={icon} alt="" style={{ width: 38 * scale, height: 38 * scale, flexShrink: 0, opacity: 0.9 }} /> : null}
                      <div style={{ minWidth: 0, flex: 1 }}>
                        {callout.style === 'meter' ? (
                          <div style={{ color: muted, fontSize: 12 * scale, fontWeight: 700, letterSpacing: 1.1 * scale, lineHeight: 1.2, textTransform: 'uppercase' }}>
                            {callout.text || callout.place.label}
                          </div>
                        ) : null}
                        {callout.showValue ? (
                          <div style={{ color: ink, fontFamily: font, fontSize: (callout.style === 'meter' ? 38 : 48) * scale, fontWeight: 800, lineHeight: 1.02, letterSpacing: -1.1 * scale, fontVariantNumeric: 'tabular-nums' }}>
                            {callout.style === 'stat' ? callout.text || valueText : valueText}
                          </div>
                        ) : null}
                        {callout.subtext && callout.style !== 'stat' ? (
                          <div style={{ color: muted, fontSize: 13 * scale, lineHeight: 1.25, marginTop: 2 * scale }}>{callout.subtext}</div>
                        ) : callout.style === 'stat' && callout.subtext ? (
                          <div style={{ color: muted, fontSize: 14 * scale, lineHeight: 1.25, marginTop: 3 * scale }}>{callout.subtext}</div>
                        ) : null}
                      </div>
                      {callout.style === 'meter' && callout.meterStyle === 'ring' ? (
                        <svg width={ringSize} height={ringSize} viewBox="0 0 64 64" style={{ flexShrink: 0 }}>
                          <circle cx={32} cy={32} r={24} fill="none" stroke={track} strokeWidth={7} opacity={0.5} />
                          <circle
                            cx={32}
                            cy={32}
                            r={24}
                            fill="none"
                            stroke={callout.color}
                            strokeWidth={7}
                            strokeLinecap="round"
                            strokeDasharray={`${dash.dash} ${dash.circumference}`}
                            transform="rotate(-90 32 32)"
                          />
                          <circle cx={tip.x} cy={tip.y} r={4} fill={callout.color} />
                        </svg>
                      ) : null}
                    </div>
                    {callout.style === 'meter' && callout.meterStyle === 'bar' ? (
                      <div style={{ marginTop: 11 * scale, height: 10 * scale, background: track, borderRadius: 999, overflow: 'hidden' }}>
                        <div style={{ width: `${fraction * 100}%`, height: '100%', background: callout.color, borderRadius: 999 }} />
                      </div>
                    ) : null}
                    {callout.note ? (
                      <div style={{ color: muted, fontSize: 12 * scale, fontStyle: 'italic', lineHeight: 1.3, marginTop: 8 * scale }}>{callout.note}</div>
                    ) : null}
                  </>
                )}
              </div>
            </div>
          </React.Fragment>
        );
      })}
    </AbsoluteFill>
  );
};

/**
 * Big bold titles over the map, timed to the narration (story headlines).
 * Each one rises in with a small overshoot, tilted back as if lying on the
 * map, and fades out when the next starts or its own time runs out.
 */
const Headlines: React.FC<{
  headlines: MapHeadline[];
  frame: number;
  fps: number;
  canvas: { width: number; height: number };
  accent: string;
  dark: boolean;
}> = ({ headlines, frame, fps, canvas, accent, dark }) => {
  if (headlines.length === 0) return null;
  const scale = canvas.height / 1080;
  const sorted = [...headlines].sort((a, b) => a.at - b.at);
  const ink = dark ? '#F6F3EC' : '#1C1C1E';
  const inkEdge = dark ? '#8C8A85' : '#5E5E62';
  const accentEdge = shade(accent, -0.35);
  return (
    <AbsoluteFill style={{ pointerEvents: 'none', perspective: 1400 * scale }}>
      {sorted.map((headline, index) => {
        const start = headline.at * fps;
        const next = sorted[index + 1];
        // A headline without "until" holds for four seconds (less if the next one comes sooner), so a
        // title never sits over the rest of the video.
        const end = (headline.until ?? Math.min(headline.at + HEADLINE_HOLD_SECONDS, next ? next.at : Number.POSITIVE_INFINITY)) * fps;
        const inT = clamp01((frame - start) / (0.5 * fps));
        const outT = Number.isFinite(end) ? clamp01((end - frame) / (0.35 * fps)) : 1;
        if (frame < start || outT <= 0) return null;
        const grow = easeOutBack(inT);
        const opacity = Math.min(clamp01(inT * 2.2), outT);
        const lines = headline.main.split('/').map((line) => line.trim()).filter(Boolean);
        const mainSize = 104 * scale;
        return (
          <div
            key={headline.id}
            style={{
              position: 'absolute',
              left: headline.x * canvas.width,
              top: headline.y * canvas.height,
              transform: `translate(-50%, -50%) rotateX(${(14 - 6 * grow).toFixed(2)}deg) translateY(${((1 - grow) * 40 * scale).toFixed(2)}px) scale(${(0.82 + 0.18 * grow).toFixed(4)})`,
              transformOrigin: '50% 100%',
              opacity,
              textAlign: 'left',
              fontFamily: 'var(--font-display)',
              textTransform: 'uppercase',
              lineHeight: 0.98,
              whiteSpace: 'nowrap',
            }}
          >
            {headline.top ? (
              <div style={{ fontSize: mainSize * 0.72, fontWeight: 800, color: accent, letterSpacing: -0.5 * scale, textShadow: raised(accentEdge, 4) }}>
                {headline.top}
              </div>
            ) : null}
            {lines.map((line, lineIndex) => (
              <div key={lineIndex} style={{ fontSize: mainSize, fontWeight: 900, color: ink, letterSpacing: -1 * scale, textShadow: raised(inkEdge, 6) }}>
                {line}
              </div>
            ))}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

const TitleBlock: React.FC<{
  lines: { key: string; value: string; size: number; weight: number; font: string; opacity: number }[];
  source: string;
  sourceSize: number;
  position: ReturnType<typeof cornerPosition>;
  canvas: CanvasSettings;
  color: string;
  panel: boolean;
  panelColor: string;
  panelOpacity: number;
  font: string;
  opacity: number;
}> = ({ lines, source, sourceSize, position, canvas, color, panel, panelColor, panelOpacity, font, opacity }) => {
  const anchor = position.align === 'left' ? 'start' : position.align === 'right' ? 'end' : 'middle';
  const gap = 12;
  const heights = lines.map((line) => line.size * 1.15);
  const blockHeight = heights.reduce((sum, value) => sum + value + gap, 0);
  const startY = position.top ? position.y : position.y - blockHeight - (source.trim() ? sourceSize + 18 : 0);
  let cursor = startY;
  const rows = lines.map((line, index) => {
    const y = cursor + line.size;
    cursor += heights[index] + gap;
    return { ...line, y };
  });
  const sourceY = position.top ? canvas.height - EDGE_MARGIN : cursor + sourceSize;
  const longest = Math.max(0, ...lines.map((line) => line.value.length * line.size * 0.55));
  const padding = 28;
  const panelWidth = Math.min(canvas.width - EDGE_MARGIN * 2 + padding * 2, longest + padding * 2);
  const panelX =
    position.align === 'left'
      ? position.x - padding
      : position.align === 'right'
        ? position.x - panelWidth + padding
        : position.x - panelWidth / 2;
  const slide = (1 - opacity) * 16;
  return (
    <g opacity={opacity} transform={`translate(0 ${position.top ? -slide : slide})`}>
      {panel && lines.length > 0 ? (
        <rect x={panelX} y={startY - padding} width={panelWidth} height={blockHeight + padding * 2 - gap} fill={panelColor} opacity={panelOpacity} rx={4} />
      ) : null}
      {rows.map((row) => (
        <text key={row.key} x={position.x} y={row.y} textAnchor={anchor} fontFamily={row.font} fontSize={row.size} fontWeight={row.weight} fill={color} opacity={row.opacity}>
          {row.value}
        </text>
      ))}
      {source.trim() ? (
        <text x={position.x} y={sourceY} textAnchor={anchor} fontFamily={font} fontSize={sourceSize} fill={color} opacity={0.6}>
          {source}
        </text>
      ) : null}
    </g>
  );
};
