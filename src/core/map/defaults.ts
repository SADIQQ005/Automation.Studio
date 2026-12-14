import { defaultMapWatermark } from './badges';
import type {
  KeyframeTiming,
  MapAnimation,
  MapCamera,
  MapCallout,
  MapCameraKeyframe,
  MapChoropleth,
  MapContent,
  MapHighlight,
  MapLabelStyle,
  MapMarker,
  MapPlace,
  MapRoute,
  MapStory,
  MapStyle,
  MapText,
} from '../types';
import { DEFAULT_MAP_PALETTE_ID, clonePaletteColors, mapAccentsFor, mapPaletteById, MAP_PALETTES } from './palettes';

const ACCENTS = mapAccentsFor(DEFAULT_MAP_PALETTE_ID);

let idCounter = 0;

/** A unique id for a new map item. Only called from the editor, never from a composition. */
export function mapItemId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

export const MAP_ZOOM_MIN = 0.5;
export const MAP_ZOOM_MAX = 2500;
export const MAP_STAGGER_MAX = 600;

export function defaultLabelStyle(overrides: Partial<MapLabelStyle> = {}): MapLabelStyle {
  return {
    size: 30,
    weight: 600,
    color: null,
    backgroundColor: null,
    paddingX: 8,
    paddingY: 4,
    position: 'right',
    offsetX: 0,
    offsetY: 0,
    uppercase: false,
    halo: true,
    ...overrides,
  };
}

export function defaultMapStyle(): MapStyle {
  const palette = mapPaletteById(DEFAULT_MAP_PALETTE_ID) ?? MAP_PALETTES[0];
  return {
    shape: 'fill',
    mode: 'vector',
    projection: 'mercator',
    centralMeridian: 10,
    paletteId: palette.id,
    colors: clonePaletteColors(palette),
    landColorMode: 'single',
    landOpacity: 1,
    showOcean: true,
    showBorders: true,
    borderWidth: 1,
    showCoastline: true,
    coastlineWidth: 1.2,
    showGraticule: false,
    graticuleStep: 20,
    graticuleWidth: 0.8,
    showRivers: false,
    riverWidth: 1,
    riverDetail: 4,
    showAntarctica: false,
    reliefAssetId: null,
    reliefOpacity: 1,
    reliefBrightness: 1,
    reliefContrast: 1,
    reliefSaturation: 1,
    reliefLandTint: 0,
    globeSize: 0.86,
    globeShading: 0.45,
    globeGlow: 0.35,
    globeGlowColor: '#9FC3D9',
  };
}

const timing = (startFrame: number, durationInFrames: number): KeyframeTiming => ({
  startFrame,
  durationInFrames,
  easing: 'ease-in-out-cubic',
});

export function newCameraKeyframe(
  frame: number,
  lon: number,
  lat: number,
  zoom: number,
): MapCameraKeyframe {
  return { id: mapItemId('cam'), frame, lon, lat, zoom };
}

export function defaultMapCamera(): MapCamera {
  return {
    enabled: true,
    keyframes: [
      { id: 'cam-start', frame: 0, lon: 10, lat: 15, zoom: 1 },
      { id: 'cam-end', frame: 120, lon: 115, lat: 32, zoom: 3 },
    ],
    easing: 'ease-in-out-cubic',
    path: 'fly',
    flyCurvature: 1.2,
  };
}

export function newHighlight(
  countryIds: string[] = [],
  overrides: Partial<MapHighlight> = {},
): MapHighlight {
  return {
    id: mapItemId('hl'),
    name: 'Highlight',
    countryIds,
    fill: true,
    color: ACCENTS.highlight,
    opacity: 0.9,
    reveal: 'fade',
    spreadShape: 'radial',
    spreadOrigin: null,
    spreadAngle: 0,
    spreadRoughness: 0.5,
    showFront: true,
    frontColor: ACCENTS.front,
    frontWidth: 2.5,
    timing: timing(30, 20),
    staggerFrames: 8,
    exitFrame: null,
    exitDuration: 15,
    outline: true,
    outlineColor: ACCENTS.highlightOutline,
    outlineWidth: 1.5,
    dimOthers: 0,
    pulse: false,
    labelMode: 'country-names',
    labelText: '',
    labelMinZoom: 0,
    label: defaultLabelStyle({ position: 'center', size: 28 }),
    enabled: true,
    ...overrides,
  };
}

export function newMarker(place: MapPlace, overrides: Partial<MapMarker> = {}): MapMarker {
  return {
    id: mapItemId('mk'),
    place,
    shape: 'dot',
    color: ACCENTS.marker,
    size: 14,
    pulse: true,
    pulseStyle: 'ring',
    pulseSpeed: 1,
    pulseScale: 2.2,
    pulseColor: null,
    showLabel: true,
    icon: null,
    flag: null,
    photoAssetId: null,
    label: defaultLabelStyle({ size: 26, position: 'right', offsetX: 6 }),
    timing: timing(40, 15),
    exitFrame: null,
    exitDuration: 15,
    enabled: true,
    ...overrides,
  };
}

export function newCallout(place: MapPlace, overrides: Partial<MapCallout> = {}): MapCallout {
  return {
    id: mapItemId('cl'),
    place,
    style: 'stat',
    text: '',
    subtext: '',
    note: '',
    value: 0,
    max: 100,
    prefix: '',
    suffix: '',
    decimals: 0,
    meterStyle: 'bar',
    icon: null,
    flag: null,
    color: ACCENTS.highlight,
    showValue: true,
    width: 360,
    timing: timing(40, 20),
    exitFrame: null,
    exitDuration: 15,
    enabled: true,
    ...overrides,
  };
}

export function newRoute(from: MapPlace, to: MapPlace, overrides: Partial<MapRoute> = {}): MapRoute {
  return {
    id: mapItemId('rt'),
    name: `${from.label} → ${to.label}`,
    from,
    to,
    curve: 'great-circle',
    arcHeight: 0.25,
    stayOnMap: false,
    color: ACCENTS.route,
    width: 4,
    dash: 'solid',
    arrowHead: true,
    arrowSize: 18,
    traveler: true,
    travelerColor: ACCENTS.traveler,
    travelerSize: 9,
    flow: false,
    travelerIcon: null,
    showEndpoints: true,
    endpointSize: 9,
    labelEnds: 'both',
    label: defaultLabelStyle({ size: 24, position: 'top', offsetY: -6 }),
    timing: timing(60, 45),
    exitFrame: null,
    exitDuration: 15,
    enabled: true,
    ...overrides,
  };
}

export const SAMPLE_CHOROPLETH_INPUT = [
  'Country,Value',
  'China,4.9',
  'United States,2.5',
  'Germany,-0.3',
  'Japan,1.9',
  'India,8.2',
  'United Kingdom,0.1',
  'France,0.9',
  'Brazil,2.9',
  'Nigeria,2.9',
  'South Africa,0.6',
  'Indonesia,5.0',
  'Mexico,3.2',
  'Australia,2.0',
  'Canada,1.1',
  'Russia,3.6',
  'Saudi Arabia,-0.8',
  'Turkey,4.5',
  'Argentina,-1.6',
  'Egypt,3.8',
  'Vietnam,5.1',
].join('\n');

export function defaultChoropleth(): MapChoropleth {
  return {
    enabled: false,
    rawInput: SAMPLE_CHOROPLETH_INPUT,
    unit: '%',
    scale: 'linear',
    steps: 0,
    colorLow: ACCENTS.dataLow,
    colorMid: ACCENTS.dataMid,
    colorHigh: ACCENTS.dataHigh,
    useMid: false,
    noDataColor: ACCENTS.noData,
    domainMin: null,
    domainMax: null,
    timing: timing(20, 30),
    order: 'ascending',
    staggerFrames: 2,
    showLegend: true,
    legendTitle: 'GDP growth',
    legendPosition: 'bottom-right',
    legendWidth: 420,
    decimals: 1,
    prefix: '',
    showValues: false,
    valueLabel: defaultLabelStyle({ size: 22, position: 'center', weight: 600 }),
  };
}

export function defaultMapText(): MapText {
  return {
    title: '',
    subtitle: '',
    source: '',
    showTitle: true,
    showSubtitle: true,
    showSource: true,
    position: 'top-left',
    titleSize: 64,
    subtitleSize: 32,
    sourceSize: 20,
    color: null,
    panel: false,
    panelColor: '#F7F5F0',
    panelOpacity: 0.85,
  };
}

export function defaultMapContent(): MapContent {
  return {
    style: defaultMapStyle(),
    camera: defaultMapCamera(),
    highlights: [],
    markers: [],
    routes: [],
    choropleth: defaultChoropleth(),
    text: defaultMapText(),
    callouts: [],
    story: defaultMapStory(),
    badges: [],
    connectors: [],
    assetAliases: {},
    watermark: defaultMapWatermark(),
  };
}

export function defaultMapAnimation(): MapAnimation {
  return {
    intro: timing(0, 0),
    text: timing(0, 18),
  };
}

/** Story settings with no steps yet. */
export function defaultMapStory(): MapStory {
  return {
    steps: [],
    headlines: [],
    travelSeconds: 1.6,
    revealSeconds: 0.8,
    previous: 'auto',
    replaceAll: true,
    clipSeconds: null,
    startWide: true,
    colorMode: 'single',
    padding: 0.35,
    dimOthers: 0.35,
    placeZoom: 6,
    endHoldSeconds: 2,
    badgeScale: 1,
    badgeCrowdShrink: true,
  };
}

/**
 * A map with nothing on it: no title, highlights, routes or markers, and the
 * camera resting on the whole world, ready for a story to be pasted in. The
 * look (style, palette, projection) is kept.
 */
export function clearedMapContent(content: MapContent): MapContent {
  return {
    ...content,
    camera: { ...content.camera, enabled: false, keyframes: [] },
    highlights: [],
    markers: [],
    routes: [],
    choropleth: { ...content.choropleth, enabled: false },
    text: { ...content.text, title: '', subtitle: '' },
    callouts: [],
    story: { ...defaultMapStory() },
    badges: [],
    connectors: [],
  };
}
