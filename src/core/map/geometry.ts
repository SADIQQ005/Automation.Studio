import {
  geoDistance,
  geoEqualEarth,
  geoEquirectangular,
  geoGraticule,
  geoInterpolate,
  geoMercator,
  geoNaturalEarth1,
  geoOrthographic,
  geoPath,
  interpolateZoom,
} from 'd3';
import type { GeoPermissibleObjects, GeoProjection } from 'd3';
import { clamp, easingFn } from '../animation';
import type {
  CanvasSettings,
  MapCamera,
  MapCameraKeyframe,
  MapProjectionName,
  MapRoute,
  MapStyle,
} from '../types';
import type { LonLat } from './data';
import { MAP_ZOOM_MAX, MAP_ZOOM_MIN } from './defaults';

export type Point = [number, number];

export const MAP_PROJECTION_OPTIONS: { value: MapProjectionName; label: string }[] = [
  { value: 'natural-earth', label: 'Natural Earth' },
  { value: 'equal-earth', label: 'Equal Earth' },
  { value: 'equirectangular', label: 'Equirectangular' },
  { value: 'mercator', label: 'Mercator' },
];

/** Projections whose world view is a rectangle, so they can cover the frame. */
export const RECTANGULAR_PROJECTIONS: MapProjectionName[] = ['mercator', 'equirectangular'];

/**
 * The flat projection actually used. Filling the frame needs a rectangular
 * world, so an oval projection falls back to Equirectangular there (validation
 * says so).
 */
export function effectiveProjection(style: MapStyle): MapProjectionName {
  if (style.shape === 'fill' && !RECTANGULAR_PROJECTIONS.includes(style.projection)) {
    return 'equirectangular';
  }
  return style.projection;
}

/** Southern edge of the world view when Antarctica is hidden. */
export const MAP_SOUTH_EDGE = -58;
const MAP_NORTH_EDGE = 84;
const MERCATOR_SOUTH_WITH_ANTARCTICA = -80;

function baseProjection(name: MapProjectionName): GeoProjection {
  switch (name) {
    case 'equal-earth':
      return geoEqualEarth();
    case 'equirectangular':
      return geoEquirectangular();
    case 'mercator':
      return geoMercator();
    case 'natural-earth':
    default:
      return geoNaturalEarth1();
  }
}

/**
 * The outline the world view is fitted to: the whole sphere, or a band of
 * latitudes when Antarctica is hidden (and always for Mercator, whose poles
 * run off to infinity). The band is sampled as points so the fit works for any
 * rotation.
 */
function fitObject(style: MapStyle): GeoPermissibleObjects {
  // `style.projection` here is already the effective projection.
  const wholeSphere = style.showAntarctica && style.projection !== 'mercator';
  if (wholeSphere) return { type: 'Sphere' };
  const south = style.showAntarctica ? MERCATOR_SOUTH_WITH_ANTARCTICA : MAP_SOUTH_EDGE;
  const north = MAP_NORTH_EDGE;
  const center = style.centralMeridian;
  const points: LonLat[] = [];
  for (let step = -179.9; step <= 179.9; step += 4) {
    points.push([center + step, north], [center + step, south]);
  }
  for (let lat = south; lat <= north; lat += 4) {
    points.push([center - 179.9, lat], [center + 179.9, lat]);
  }
  points.push([center + 179.9, north], [center + 179.9, south]);
  return { type: 'MultiPoint', coordinates: points };
}

/**
 * The world-view projection: rotated to the central meridian and fitted inside
 * the canvas. The camera never changes this projection; it scales and moves the
 * projected drawing, so the expensive country paths are built once.
 */
export function createMapProjection(style: MapStyle, canvas: CanvasSettings): GeoProjection {
  const name = effectiveProjection(style);
  const fitted = { ...style, projection: name };
  const projection = baseProjection(name).rotate([-style.centralMeridian, 0, 0]);
  const object = fitObject(fitted);
  projection.fitExtent(
    [
      [0, 0],
      [canvas.width, canvas.height],
    ],
    object,
  );
  if (style.shape === 'fill') {
    // Cover instead of contain: scale up until the world rectangle overfills
    // the frame in both directions, then centre it.
    const [[x0, y0], [x1, y1]] = geoPath(projection).bounds(object);
    const k = Math.max(canvas.width / Math.max(1, x1 - x0), canvas.height / Math.max(1, y1 - y0));
    projection.scale(projection.scale() * k);
    const [[a0, b0], [a1, b1]] = geoPath(projection).bounds(object);
    const [tx, ty] = projection.translate();
    projection.translate([tx + canvas.width / 2 - (a0 + a1) / 2, ty + canvas.height / 2 - (b0 + b1) / 2]);
  }
  return projection;
}

/** The projected world rectangle (or oval's bounding box) in world-view pixels. */
export function worldBounds(style: MapStyle, projection: GeoProjection): [Point, Point] {
  const [[x0, y0], [x1, y1]] = geoPath(projection).bounds(
    fitObject({ ...style, projection: effectiveProjection(style) }),
  );
  return [
    [x0, y0],
    [x1, y1],
  ];
}

/**
 * How far apart the repeated copies of a filling map sit: one full turn of
 * longitude in world-view pixels. Only the fill shape wraps sideways.
 */
export function wrapWidth(style: MapStyle, projection: GeoProjection): number | null {
  if (style.shape !== 'fill') return null;
  return projection.scale() * 2 * Math.PI;
}

/** The outline of the projected world (sphere or band), for the ocean fill. */
export function worldOutlinePath(style: MapStyle, projection: GeoProjection, canvas: CanvasSettings): string {
  if (style.shape === 'globe') return geoPath(projection)({ type: 'Sphere' }) ?? '';
  if (effectiveProjection(style) === 'mercator') {
    const north = projection([style.centralMeridian, MAP_NORTH_EDGE]);
    const south = projection([
      style.centralMeridian,
      style.showAntarctica ? MERCATOR_SOUTH_WITH_ANTARCTICA : MAP_SOUTH_EDGE,
    ]);
    const west = projection([style.centralMeridian - 179.999, 0]);
    const east = projection([style.centralMeridian + 179.999, 0]);
    if (!north || !south || !west || !east) return `M0,0H${canvas.width}V${canvas.height}H0Z`;
    return `M${west[0]},${north[1]}H${east[0]}V${south[1]}H${west[0]}Z`;
  }
  return geoPath(projection)({ type: 'Sphere' }) ?? '';
}

export function graticulePath(projection: GeoProjection, step: number): string {
  const safeStep = clamp(Number.isFinite(step) ? step : 20, 2, 90);
  const graticule = geoGraticule()
    .step([safeStep, safeStep])
    .extentMajor([
      [-180, -90 + 1e-6],
      [180, 90 - 1e-6],
    ]);
  return geoPath(projection)(graticule()) ?? '';
}

export function project(projection: GeoProjection, lon: number, lat: number): Point | null {
  const point = projection([lon, lat]);
  if (!point || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) return null;
  return [point[0], point[1]];
}

/** The lon/lat at the centre of the world view, i.e. where zoom 1 is aimed. */
export function homeView(
  projection: GeoProjection,
  canvas: CanvasSettings,
  style?: MapStyle,
): { lon: number; lat: number } {
  if (style?.shape === 'globe') return { lon: style.centralMeridian, lat: 20 };
  const center = projection.invert?.([canvas.width / 2, canvas.height / 2]);
  if (!center) return { lon: 0, lat: 0 };
  return { lon: Math.round(center[0] * 100) / 100, lat: Math.round(center[1] * 100) / 100 };
}

export interface CameraState {
  /** The point of the world view (in fitted pixels) at the centre of the frame. */
  cx: number;
  cy: number;
  zoom: number;
}

export interface CameraTransform {
  k: number;
  tx: number;
  ty: number;
}

export function sortedCameraKeyframes(camera: MapCamera): MapCameraKeyframe[] {
  return [...camera.keyframes]
    .filter((keyframe) => Number.isFinite(keyframe.frame))
    .sort((a, b) => a.frame - b.frame);
}

const safeZoom = (zoom: number): number =>
  clamp(Number.isFinite(zoom) ? zoom : 1, MAP_ZOOM_MIN, MAP_ZOOM_MAX);

function keyframeState(
  keyframe: MapCameraKeyframe,
  projection: GeoProjection,
  canvas: CanvasSettings,
): CameraState {
  const point = project(projection, keyframe.lon, keyframe.lat) ?? [
    canvas.width / 2,
    canvas.height / 2,
  ];
  return { cx: point[0], cy: point[1], zoom: safeZoom(keyframe.zoom) };
}

/**
 * Where the camera is on a frame. Between two keyframes it either glides
 * straight (position eased, zoom eased geometrically so it feels even) or flies
 * along a van Wijk zoom path that pulls out and comes back in.
 */
export interface FlatCameraOptions {
  /** Repeat width of a wrapping map; the camera then takes the short way round. */
  wrap?: number | null;
  /** Keep the view inside these bounds (fill shape), never showing past the map edge. */
  bounds?: [Point, Point] | null;
}

/** Keeps a filling map's view inside the map: zoom at least 1, top and bottom edges never in view. */
export function clampCameraState(
  state: CameraState,
  canvas: CanvasSettings,
  options: FlatCameraOptions,
): CameraState {
  const { bounds, wrap } = options;
  if (!bounds) return state;
  const [[x0, y0], [x1, y1]] = bounds;
  const minZoom = Math.max(canvas.width / Math.max(1, wrap ?? x1 - x0), canvas.height / Math.max(1, y1 - y0));
  const zoom = Math.max(state.zoom, minZoom * 0.999999);
  const halfH = canvas.height / 2 / zoom;
  const cy = Math.min(Math.max(state.cy, y0 + halfH), y1 - halfH);
  let cx = state.cx;
  if (wrap) {
    // Bring the centre back into the primary copy; the copies either side fill the rest.
    cx = x0 + ((((cx - x0) % wrap) + wrap) % wrap);
  } else {
    const halfW = canvas.width / 2 / zoom;
    cx = Math.min(Math.max(cx, x0 + halfW), x1 - halfW);
  }
  return { cx, cy, zoom };
}

export function cameraStateAt(
  frame: number,
  camera: MapCamera,
  projection: GeoProjection,
  canvas: CanvasSettings,
  options: FlatCameraOptions = {},
): CameraState {
  return clampCameraState(rawCameraStateAt(frame, camera, projection, canvas, options.wrap ?? null), canvas, options);
}

function rawCameraStateAt(
  frame: number,
  camera: MapCamera,
  projection: GeoProjection,
  canvas: CanvasSettings,
  wrap: number | null,
): CameraState {
  const home: CameraState = { cx: canvas.width / 2, cy: canvas.height / 2, zoom: 1 };
  const keyframes = sortedCameraKeyframes(camera);
  if (keyframes.length === 0) return home;
  // On a wrapping map each keyframe is moved by whole turns so the camera
  // always travels the short way round (Shanghai to Los Angeles over the Pacific).
  const states: CameraState[] = [];
  for (const keyframe of keyframes) {
    const state = keyframeState(keyframe, projection, canvas);
    const previous = states[states.length - 1];
    if (wrap && previous) {
      state.cx += Math.round((previous.cx - state.cx) / wrap) * wrap;
    }
    states.push(state);
  }
  if (!camera.enabled || keyframes.length === 1 || frame <= keyframes[0].frame) {
    return states[0];
  }
  const last = keyframes[keyframes.length - 1];
  if (frame >= last.frame) return states[states.length - 1];

  let index = 0;
  while (index < keyframes.length - 1 && keyframes[index + 1].frame <= frame) index += 1;
  const fromKey = keyframes[index];
  const toKey = keyframes[index + 1];
  const from = states[index];
  const to = states[index + 1];
  const span = toKey.frame - fromKey.frame;
  if (span <= 0) return to;
  const t = easingFn(camera.easing)(clamp((frame - fromKey.frame) / span, 0, 1));

  if (camera.path === 'fly') {
    // The d3 typings put `rho` on the interpolator; at runtime it lives on the factory.
    const factory = interpolateZoom as unknown as {
      rho(rho: number): typeof interpolateZoom;
    };
    const interpolate = factory.rho(clamp(camera.flyCurvature, 0.05, 4))(
      [from.cx, from.cy, canvas.width / from.zoom],
      [to.cx, to.cy, canvas.width / to.zoom],
    );
    const [cx, cy, w] = interpolate(t);
    return { cx, cy, zoom: safeZoom(canvas.width / w) };
  }

  const zoom = from.zoom * Math.pow(to.zoom / from.zoom, t);
  // With a big change of zoom, moving the centre at an even pace in map units makes the screen lurch:
  // almost nothing happens, then everything swings past at the end. Moving it in step with what the
  // screen shows keeps a deep zoom (country to city) smooth from start to finish.
  const ratio = to.zoom / from.zoom;
  const along = Math.abs(ratio - 1) < 0.05 ? t : (1 - from.zoom / zoom) / (1 - 1 / ratio);
  return {
    cx: from.cx + (to.cx - from.cx) * along,
    cy: from.cy + (to.cy - from.cy) * along,
    zoom,
  };
}

export function cameraTransform(state: CameraState, canvas: CanvasSettings): CameraTransform {
  return {
    k: state.zoom,
    tx: canvas.width / 2 - state.cx * state.zoom,
    ty: canvas.height / 2 - state.cy * state.zoom,
  };
}

export function toScreen(point: Point, transform: CameraTransform): Point {
  return [point[0] * transform.k + transform.tx, point[1] * transform.k + transform.ty];
}

/** Collects the line segments d3 streams out, so a path can be measured and partly drawn. */
function collectSegments(
  projection: GeoProjection,
  object: GeoPermissibleObjects,
): Point[][] {
  const segments: Point[][] = [];
  let current: Point[] | null = null;
  const context = {
    moveTo(x: number, y: number) {
      current = [[x, y]];
      segments.push(current);
    },
    lineTo(x: number, y: number) {
      if (!current) {
        current = [];
        segments.push(current);
      }
      current.push([x, y]);
    },
    closePath() {},
    arc() {},
    rect() {},
  };
  geoPath(projection, context as unknown as CanvasRenderingContext2D)(object);
  return segments.filter((segment) => segment.length >= 2);
}

const ROUTE_SAMPLES = 96;

/**
 * A route as polylines in world-view pixels. Great-circle routes follow the
 * shortest path on the globe (and split where they cross the map edge); arcs
 * bow sideways by `arcHeight` of their length; straight routes are one line.
 */
function singleRouteSegments(route: MapRoute, projection: GeoProjection): Point[][] {
  const fromLL: LonLat = [route.from.lon, route.from.lat];
  const toLL: LonLat = [route.to.lon, route.to.lat];
  if (route.curve === 'great-circle') {
    const interpolate = geoInterpolate(fromLL, toLL);
    const coordinates: LonLat[] = [];
    for (let index = 0; index <= ROUTE_SAMPLES; index += 1) {
      coordinates.push(interpolate(index / ROUTE_SAMPLES) as LonLat);
    }
    const segments = collectSegments(projection, { type: 'LineString', coordinates });
    // Cut at the map edge: keep it on the map as an arc instead, if asked.
    if (!(route.stayOnMap && segments.length > 1)) return segments;
  }
  const a = project(projection, fromLL[0], fromLL[1]);
  const b = project(projection, toLL[0], toLL[1]);
  if (!a || !b) return [];
  return arcOrStraight(route, a, b);
}

export function polylineLength(segments: Point[][]): number {
  let total = 0;
  for (const segment of segments) {
    for (let index = 1; index < segment.length; index += 1) {
      total += Math.hypot(
        segment[index][0] - segment[index - 1][0],
        segment[index][1] - segment[index - 1][1],
      );
    }
  }
  return total;
}

export interface RevealedPolyline {
  segments: Point[][];
  tip: Point | null;
  /** Direction of travel at the tip, in radians. */
  angle: number;
  length: number;
}

/** The first `fraction` of a polyline by length, plus where its tip is and which way it points. */
export function revealPolyline(segments: Point[][], fraction: number): RevealedPolyline {
  const total = polylineLength(segments);
  const target = clamp(fraction, 0, 1) * total;
  const out: Point[][] = [];
  let walked = 0;
  let tip: Point | null = null;
  let angle = 0;
  for (const segment of segments) {
    if (walked >= target && out.length > 0) break;
    const part: Point[] = [segment[0]];
    for (let index = 1; index < segment.length; index += 1) {
      const a = segment[index - 1];
      const b = segment[index];
      const step = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (step > 0) angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
      if (walked + step >= target) {
        const t = step === 0 ? 0 : (target - walked) / step;
        const end: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        part.push(end);
        tip = end;
        walked = target;
        break;
      }
      part.push(b);
      walked += step;
      tip = b;
    }
    out.push(part);
    if (walked >= target) break;
  }
  return { segments: target <= 0 ? [] : out, tip: target <= 0 ? null : tip, angle, length: total };
}

export function polylinePath(segments: Point[][]): string {
  return segments
    .filter((segment) => segment.length >= 2)
    .map(
      (segment) =>
        `M${segment[0][0].toFixed(2)},${segment[0][1].toFixed(2)}` +
        segment
          .slice(1)
          .map((point) => `L${point[0].toFixed(2)},${point[1].toFixed(2)}`)
          .join(''),
    )
    .join('');
}

export function transformSegments(segments: Point[][], transform: CameraTransform): Point[][] {
  return segments.map((segment) => segment.map((point) => toScreen(point, transform)));
}

/** The copy of a wrapping map's x that sits nearest the view centre. */
export function nearestWrap(x: number, centre: number, wrap: number | null): number {
  if (!wrap) return x;
  return x + Math.round((centre - x) / wrap) * wrap;
}

/**
 * A route on a wrapping map as one continuous polyline: points are projected
 * one by one and unwrapped, so a route over the antimeridian stays in one
 * piece instead of being cut at the map edge.
 */
function singleUnwrappedRouteSegments(route: MapRoute, projection: GeoProjection, wrap: number): Point[][] {
  const fromLL: LonLat = [route.from.lon, route.from.lat];
  const toLL: LonLat = [route.to.lon, route.to.lat];
  const unwrap = (points: Point[]): Point[] => {
    const out: Point[] = [];
    for (const point of points) {
      const previous = out[out.length - 1];
      out.push(previous ? [nearestWrap(point[0], previous[0], wrap), point[1]] : point);
    }
    return out;
  };
  if (route.curve === 'great-circle') {
    const interpolate = geoInterpolate(fromLL, toLL);
    const points: Point[] = [];
    for (let index = 0; index <= ROUTE_SAMPLES; index += 1) {
      const ll = interpolate(index / ROUTE_SAMPLES) as LonLat;
      const point = project(projection, ll[0], ll[1]);
      if (point) points.push(point);
    }
    const line = points.length >= 2 ? unwrap(points) : [];
    const end = project(projection, toLL[0], toLL[1]);
    // A great circle that leaves the map and comes back on the far side would
    // end on another copy of the world; if asked, draw an arc across the map.
    const leaves = route.stayOnMap && end && line.length > 0 && Math.abs(line[line.length - 1][0] - end[0]) > wrap / 2;
    if (!leaves) return line.length >= 2 ? [line] : [];
  }
  const a = project(projection, fromLL[0], fromLL[1]);
  const bRaw = project(projection, toLL[0], toLL[1]);
  if (!a || !bRaw) return [];
  const b: Point = route.stayOnMap ? bRaw : [nearestWrap(bRaw[0], a[0], wrap), bRaw[1]];
  return arcOrStraight(route, a, b);
}

function arcOrStraight(route: MapRoute, a: Point, b: Point): Point[][] {
  if (route.curve === 'straight') return [[a, b]];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = Math.hypot(dx, dy);
  if (length === 0) return [[a, b]];
  const bend = clamp(route.arcHeight, -0.8, 0.8) * length;
  let nx = dy / length;
  let ny = -dx / length;
  if (ny > 0) {
    nx = -nx;
    ny = -ny;
  }
  const control: Point = [(a[0] + b[0]) / 2 + nx * bend, (a[1] + b[1]) / 2 + ny * bend];
  const points: Point[] = [];
  for (let index = 0; index <= ROUTE_SAMPLES; index += 1) {
    const t = index / ROUTE_SAMPLES;
    const u = 1 - t;
    points.push([
      u * u * a[0] + 2 * u * t * control[0] + t * t * b[0],
      u * u * a[1] + 2 * u * t * control[1] + t * t * b[1],
    ]);
  }
  return [points];
}

/* ------------------------------- Globe ------------------------------- */

export interface GlobeState {
  lon: number;
  lat: number;
  zoom: number;
}

/**
 * Where the globe camera is on a frame. The view centre travels along the
 * great circle between keyframes; a flight additionally pulls out in the
 * middle, further for places that are further apart.
 */
export function globeStateAt(frame: number, camera: MapCamera, style: MapStyle): GlobeState {
  const keyframes = sortedCameraKeyframes(camera);
  const asState = (keyframe: MapCameraKeyframe): GlobeState => ({
    lon: keyframe.lon,
    lat: keyframe.lat,
    zoom: safeZoom(keyframe.zoom),
  });
  if (keyframes.length === 0) return { lon: style.centralMeridian, lat: 20, zoom: 1 };
  if (!camera.enabled || keyframes.length === 1 || frame <= keyframes[0].frame) return asState(keyframes[0]);
  const last = keyframes[keyframes.length - 1];
  if (frame >= last.frame) return asState(last);
  let index = 0;
  while (index < keyframes.length - 1 && keyframes[index + 1].frame <= frame) index += 1;
  const from = keyframes[index];
  const to = keyframes[index + 1];
  const span = to.frame - from.frame;
  if (span <= 0) return asState(to);
  const t = easingFn(camera.easing)(clamp((frame - from.frame) / span, 0, 1));
  const [lon, lat] = geoInterpolate([from.lon, from.lat], [to.lon, to.lat])(t);
  const z0 = safeZoom(from.zoom);
  const z1 = safeZoom(to.zoom);
  let zoom = z0 * Math.pow(z1 / z0, t);
  if (camera.path === 'fly') {
    const distance = geoDistance([from.lon, from.lat], [to.lon, to.lat]);
    zoom /= 1 + clamp(camera.flyCurvature, 0.05, 4) * (distance / Math.PI) * 2 * Math.sin(Math.PI * t);
  }
  return { lon, lat, zoom: safeZoom(zoom) };
}

export function globeRadius(style: MapStyle, canvas: CanvasSettings, zoom: number): number {
  return (Math.min(canvas.width, canvas.height) / 2) * clamp(style.globeSize, 0.2, 2) * zoom;
}

/** The globe as seen on a frame: orthographic, centred on the camera's place, sized by its zoom. */
export function createGlobeProjection(style: MapStyle, canvas: CanvasSettings, state: GlobeState): GeoProjection {
  return geoOrthographic()
    .rotate([-state.lon, -state.lat, 0])
    .scale(globeRadius(style, canvas, state.zoom))
    .translate([canvas.width / 2, canvas.height / 2])
    .clipAngle(90)
    // The outlines are already dense, so adaptive resampling only costs time;
    // clipping to the frame keeps off-screen coastline out of the paths when zoomed in.
    .precision(0)
    .clipExtent([
      [-64, -64],
      [canvas.width + 64, canvas.height + 64],
    ]);
}

/** Whether a place is on the side of the globe facing the camera. */
export function onVisibleHemisphere(state: GlobeState, lon: number, lat: number): boolean {
  return geoDistance([state.lon, state.lat], [lon, lat]) < Math.PI / 2 - 0.01;
}

/**
 * A route drawn on the globe: the first `fraction` of its great circle, clipped
 * to the visible hemisphere. Arc and straight routes follow the great circle
 * too, since "straight" has no other meaning on a sphere.
 */
function singleGlobeRouteReveal(
  route: MapRoute,
  projection: GeoProjection,
  state: GlobeState,
  fraction: number,
): RevealedPolyline {
  const f = clamp(fraction, 0, 1);
  if (f <= 0) return { segments: [], tip: null, angle: 0, length: 0 };
  const interpolate = geoInterpolate([route.from.lon, route.from.lat], [route.to.lon, route.to.lat]);
  const count = Math.max(2, Math.ceil(ROUTE_SAMPLES * f));
  const coordinates: LonLat[] = [];
  for (let index = 0; index <= count; index += 1) {
    coordinates.push(interpolate((index / count) * f) as LonLat);
  }
  const segments = collectSegments(projection, { type: 'LineString', coordinates });
  const end = coordinates[coordinates.length - 1];
  const before = coordinates[coordinates.length - 2];
  let tip: Point | null = null;
  let angle = 0;
  if (onVisibleHemisphere(state, end[0], end[1])) {
    tip = project(projection, end[0], end[1]);
    const back = project(projection, before[0], before[1]);
    if (tip && back) angle = Math.atan2(tip[1] - back[1], tip[0] - back[0]);
  }
  return { segments, tip, angle, length: polylineLength(segments) };
}

/* ------------------------------------------------------------------ */
/* Routes through several places                                       */
/* ------------------------------------------------------------------ */

/** A route split into its legs: from, through each stop in "via", to the end. One leg when there are no stops. */
export function routeLegs(route: MapRoute): MapRoute[] {
  const stops = route.via ?? [];
  if (stops.length === 0) return [route];
  const places = [route.from, ...stops, route.to];
  return places.slice(1).map((to, index) => ({ ...route, from: places[index], to, via: [] }));
}

/** Joins legs end to end into one polyline where they meet, so a route through several places reads as one line. */
function joinLegs(legs: Point[][][]): Point[][] {
  const out: Point[][] = [];
  for (const segments of legs) {
    for (const segment of segments) {
      const last = out[out.length - 1];
      const tail = last?.[last.length - 1];
      if (last && tail && segment[0] && Math.hypot(tail[0] - segment[0][0], tail[1] - segment[0][1]) < 1.5) {
        last.push(...segment.slice(1));
      } else out.push([...segment]);
    }
  }
  return out;
}

/**
 * A route as polylines in world-view pixels. Great-circle routes follow the
 * earth's curve; a route with stops is drawn leg by leg, joined into one line.
 */
export function routeSegments(route: MapRoute, projection: GeoProjection): Point[][] {
  const legs = routeLegs(route);
  if (legs.length === 1) return singleRouteSegments(route, projection);
  return joinLegs(legs.map((leg) => singleRouteSegments(leg, projection)));
}

/** routeSegments for a wrapping map: each leg starts on the copy of the world where the one before it ended. */
export function unwrappedRouteSegments(route: MapRoute, projection: GeoProjection, wrap: number): Point[][] {
  const legs = routeLegs(route);
  if (legs.length === 1) return singleUnwrappedRouteSegments(route, projection, wrap);
  const placed: Point[][][] = [];
  let end: Point | null = null;
  for (const leg of legs) {
    let segments = singleUnwrappedRouteSegments(leg, projection, wrap);
    const first = segments[0]?.[0];
    if (end && first) {
      const shift = nearestWrap(first[0], end[0], wrap) - first[0];
      if (shift !== 0) segments = segments.map((segment) => segment.map(([x, y]) => [x + shift, y] as Point));
    }
    const lastSegment = segments[segments.length - 1];
    end = lastSegment ? lastSegment[lastSegment.length - 1] : end;
    placed.push(segments);
  }
  return joinLegs(placed);
}

/** The first share of a globe route; a route with stops is shared out between its legs by their length on the earth. */
export function globeRouteReveal(route: MapRoute, projection: GeoProjection, state: GlobeState, fraction: number): RevealedPolyline {
  const legs = routeLegs(route);
  if (legs.length === 1) return singleGlobeRouteReveal(route, projection, state, fraction);
  const lengths = legs.map((leg) => Math.max(1e-9, geoDistance([leg.from.lon, leg.from.lat], [leg.to.lon, leg.to.lat])));
  const total = lengths.reduce((sum, value) => sum + value, 0);
  let remaining = clamp(fraction, 0, 1) * total;
  const parts: Point[][][] = [];
  let last: RevealedPolyline = { segments: [], tip: null, angle: 0, length: 0 };
  legs.forEach((leg, index) => {
    if (remaining <= 0) return;
    const share = Math.min(1, remaining / lengths[index]);
    remaining -= lengths[index];
    last = singleGlobeRouteReveal(leg, projection, state, share);
    parts.push(last.segments);
  });
  const segments = joinLegs(parts);
  return { segments, tip: last.tip, angle: last.angle, length: polylineLength(segments) };
}
