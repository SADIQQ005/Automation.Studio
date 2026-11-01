export const SCHEMA_VERSION = 9;

export type CompositionType =
  | 'chart'
  | 'text-card'
  | 'article'
  | 'picture'
  | 'timeline'
  | 'map'
  | 'vintage';

export interface CanvasSettings {
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
}

export type EasingName =
  | 'linear'
  | 'ease-in'
  | 'ease-out'
  | 'ease-in-out'
  | 'ease-out-cubic'
  | 'ease-in-out-cubic';

export interface KeyframeTiming {
  startFrame: number;
  durationInFrames: number;
  easing: EasingName;
}

export interface AnimationSettings {
  entrance: KeyframeTiming;
  reveal: KeyframeTiming;
  emphasis: KeyframeTiming;
  holdFrames: number;
}

export type TextAnimationPreset =
  | 'fade-in'
  | 'slide-in'
  | 'mask-reveal'
  | 'line-by-line'
  | 'word-by-word'
  | 'typewriter'
  | 'highlight-bar'
  | 'counter-tag';

/** How the counting number groups its thousands. */
export type CounterSeparator = 'comma' | 'dot' | 'space' | 'none';

/** How the number tag arrives on screen. */
export type CounterEntrance = 'pop' | 'slide-up' | 'drop' | 'fade' | 'none';

/**
 * The counting number on a printed tag: a cream label with a stippled offset
 * shadow over a field of scattered dashes, the number rolling up to its value.
 */
export interface TextCounterSettings {
  /** Read the final number, its symbol and decimals from the title. */
  useTitle: boolean;
  /** The final number when not read from the title. */
  to: number;
  prefix: string;
  suffix: string;
  decimals: number;
  /** The number the count starts from. */
  from: number;
  separator: CounterSeparator;
  /** Spin the low digits while a fast count is running, instead of showing 000. */
  scramble: boolean;
  /** Keep climbing after the count lands, like a debt clock. */
  keepCounting: boolean;
  /** How much it climbs each second once the count has landed. */
  perSecond: number;
  entrance: CounterEntrance;
  entranceFrames: number;
  /** Where the tag's centre sits, 0 to 1 across and down the frame. */
  x: number;
  y: number;
  fontFamily: string;
  fontWeight: number;
  fontSize: number;
  /** Horizontal squeeze of the digits for a condensed poster look, 0.5 to 1. */
  squeeze: number;
  letterSpacing: number;
  textColor: string;
  tagColor: string;
  paddingX: number;
  paddingY: number;
  /** The tag stays the width of the final number so it does not grow while counting. */
  fixedWidth: boolean;
  tilt: number;
  shadowColor: string;
  shadowOffsetX: number;
  shadowOffsetY: number;
  /** Density of the printed dots on the shadow, 0 to 1. */
  stipple: number;
  stippleColor: string;
  /** Printed roughness on the tag and digits, 0 to 1. */
  roughness: number;
  confetti: boolean;
  confettiColor: string;
  confettiCount: number;
  confettiLength: number;
  confettiThickness: number;
  /** How much the dashes shiver from drawing to drawing, 0 to 1. */
  confettiBoil: number;
  /** How many times a second the dashes are redrawn. */
  confettiBoilRate: number;
  seed: number;
}

export type TextPartKind = 'title' | 'subtitle' | 'body' | 'footnote';

export type TextCardForm = 'title' | 'title-subtitle' | 'title-subtitle-description';

export type TextCardTexture = 'none' | 'grain' | 'distressed' | 'stamped';

export type TextCardRuleStyle = 'accent-bar' | 'accent-and-line' | 'double-line';

export interface TextCardSectionStyle {
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  italic?: boolean;
  color?: string;
  letterSpacing?: number;
  textTransform?: 'none' | 'uppercase' | 'lowercase' | 'capitalize';
  texture?: TextCardTexture;
  textureStrength?: number;
}

export interface TextCardSectionAnimation {
  enabled: boolean;
  preset: TextAnimationPreset;
  startFrame: number;
  durationInFrames: number;
  easing: EasingName;
}

export interface TextCardAnimation {
  preset: TextAnimationPreset;
  startFrame: number;
  durationInFrames: number;
  easing: EasingName;
  holdFrames: number;
  scope: 'block' | 'per-section';
  sections?: Partial<Record<TextPartKind, TextCardSectionAnimation>>;
  /** Settings for the counter tag preset; filled in with defaults when missing. */
  counter?: TextCounterSettings;
}


export type AssetKind = 'image' | 'document' | 'pdf-page' | 'data' | 'font' | 'video';

export interface AssetRef {
  id: string;
  kind: AssetKind;
  name: string;
  relativePath: string;
  mimeType: string | null;
  width: number | null;
  height: number | null;
  dataUrl: string | null;
  bytes: number | null;
}

export interface ThemeColors {
  background: string;
  surface: string;
  ink: string;
  inkMuted: string;
  accent: string;
  border: string;
  grid: string;
  highlight: string;
  series: string[];
}

export interface ThemeTypography {
  display: string;
  body: string;
  mono: string;
}

export interface ThemeSettings {
  id: string;
  name: string;
  description: string;
  colors: ThemeColors;
  typography: ThemeTypography;
}

export interface ExportSettings {
  filename: string;
  outputDirectory: string;
  container: 'mp4';
  videoCodec: 'h264';
  pixelFormat: 'yuv420p';
  includeAudio: boolean;
}

export type ChartType = 'line' | 'bar' | 'pie';

export type BarOrientation = 'vertical' | 'horizontal';

export type ChartAnnotationKind = 'label' | 'callout' | 'marker';

export type DataSourceKind = 'sample' | 'pasted' | 'csv';

export interface ChartDataSource {
  kind: DataSourceKind;
  label: string;
}

export interface ChartSeries {
  name: string;
  values: Array<number | null>;
}

export interface ChartDataset {
  categories: string[];
  series: ChartSeries[];
  unit: string;
  source: ChartDataSource;
}

export interface ChartCallout {
  category: string;
  text: string;
}

export interface ChartAnnotation {
  id: string;
  kind: ChartAnnotationKind;
  text: string;
  x: number;
  y: number;
  color: string | null;
  opacity: number;
  fontSize: number;
  fontWeight: number;
  timing: KeyframeTiming;
  enabled: boolean;
}

export interface PieTotalStyle {
  enabled: boolean;
  label: string;
  color: string | null;
  labelColor: string | null;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  labelSize: number;
  labelWeight: number;
}

/** Whether colours follow the series, or every category (each bar or slice) gets its own. */
export type ChartColorBy = 'auto' | 'series' | 'category';

/** The chart's colours and finish, in the style of newsroom and explainer charts. */
export interface ChartLook {
  /** The palette last applied, or 'custom' once a colour is edited. */
  paletteId: string;
  /** Colours for the series, or for each category when colouring by category. */
  colors: string[];
  colorBy: ChartColorBy;
  /** Colour of circles, arrows, period shading and the title tag. */
  accentColor: string;
  /** A short bold bar above the title, as in newspaper charts. */
  accentTag: boolean;
  lineWidth: number;
  /** Write the series name next to its last value, in the series colour, instead of a legend. */
  endLabelNames: boolean;
  /** Vertical gridlines on line charts (editorial charts usually leave them out). */
  verticalGridlines: boolean;
  /** Rounded corners on bars, in pixels. */
  barRadius: number;
  /** A thin gap between pie slices, in pixels. */
  sliceGap: number;
}

/** How a moment points something out. */
export type ChartMomentKind = 'circle' | 'arrow' | 'highlight' | 'period';

export type ChartMomentSide = 'auto' | 'above' | 'below' | 'left' | 'right';

/**
 * A moment in the narration where the chart points something out — circles a
 * value, points an arrow at it, highlights it or shades a period — and then
 * lets go, so the chart returns to normal before the next one.
 */
export interface ChartMoment {
  id: string;
  enabled: boolean;
  kind: ChartMomentKind;
  /** The category pointed at, or where a period starts. */
  category: string;
  /** Where a period ends. */
  categoryEnd: string | null;
  /** The series pointed at; null uses the first (or the whole category for bars). */
  series: string | null;
  /** The label; {value}, {category} and {series} are filled in. Empty for none. */
  text: string;
  /** Seconds from the start of the clip, matching the narration. */
  at: number;
  /** When it lets go, in seconds; null holds it to the end. */
  until: number | null;
  /** How long the circle or arrow takes to draw, in seconds. */
  drawSeconds: number;
  /** How long it takes to let go, in seconds. */
  fadeSeconds: number;
  /** How far everything else fades back while it is on, 0 to 1. */
  dimOthers: number;
  /** Push in on the point: 1 is no zoom. */
  zoom: number;
  /** Colour, or null for the chart's accent colour. */
  color: string | null;
  labelSide: ChartMomentSide;
}

export interface ChartContent {
  chartType: ChartType;
  barOrientation: BarOrientation;
  title: string;
  subtitle: string;
  dataset: ChartDataset;
  xAxisLabel: string;
  areaStyle: 'none' | 'area' | 'stacked-area';
  showGridlines: boolean;
  showMarkers: boolean;
  showEndLabels: boolean;
  showSource: boolean;
  sourceText: string;
  highlightCategory: string | null;
  callout: ChartCallout | null;
  annotations: ChartAnnotation[];
  pieTotal: PieTotalStyle;
  rawInput: string;
  /** Colours and finish; filled in with the newsroom look when missing. */
  look?: ChartLook;
  /** Things to point out in time with the narration. */
  moments?: ChartMoment[];
}

export interface TextCardContent {
  title: string;
  body: string;
  subtitle: string;
  footnote: string;
  emphasizedPhrases: string[];
}

export type TextAlign = 'left' | 'center' | 'right';

export interface TextCardLayout {
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  textAlign: TextAlign;
  lineHeight: number;
  letterSpacing: number;
  maxWidth: number;
  offsetX: number;
  offsetY: number;
  background: string;
  accentColor: string;
  showRules: boolean;
  cardForm: TextCardForm;
  ruleStyle: TextCardRuleStyle;
  /** How strongly the highlight wash sits behind the text. */
  highlightOpacity: number;
  sections?: Partial<Record<TextPartKind, TextCardSectionStyle>>;
}

export interface CameraKeyframe {
  frame: number;
  zoom: number;
  focusX: number;
  focusY: number;
}

export interface CameraMove {
  start: CameraKeyframe;
  end: CameraKeyframe;
  intermediates: CameraKeyframe[];
  easing: EasingName;
  clampToBounds: boolean;
}

export type AnnotationKind = 'ink' | 'circle' | 'rectangle' | 'arrow' | 'highlight';

export interface AnnotationStyle {
  color: string;
  strokeWidth: number;
  opacity: number;
}

export interface AnnotationShape {
  id: string;
  kind: AnnotationKind;
  points: Array<{ x: number; y: number }>;
  style: AnnotationStyle;
  timing: KeyframeTiming;
  persistAfter: boolean;
  enabled: boolean;
}

export interface ArticleAnimation {
  preset: PictureCameraPreset;
  startFrame: number;
  durationInFrames: number;
  easing: EasingName;
  holdFrames: number;
}

export interface ArticleContent {
  layoutMode: 'source-image' | 're-typeset';
  assetId: string | null;
  camera: CameraMove;
  cameraEnabled: boolean;
  annotations: AnnotationShape[];
  sourceText: string;
}

export interface PictureTreatments {
  brightness: number;
  contrast: number;
  saturation: number;
  vignette: number;
  filmGrain: number;
  blur: number;
}

export interface PictureTreatmentKeyframe {
  frame: number;
  brightness?: number;
  contrast?: number;
  saturation?: number;
  vignette?: number;
  filmGrain?: number;
  blur?: number;
}

export interface PictureContent {
  assetId: string | null;
  camera: CameraMove;
  focalPoint: { x: number; y: number };
  treatments: PictureTreatments;
  treatmentKeyframes?: PictureTreatmentKeyframe[];
}

export type PictureCameraPreset =
  | 'push-in'
  | 'pull-back'
  | 'pan-left-to-right'
  | 'pan-right-to-left'
  | 'tilt-up'
  | 'tilt-down'
  | 'custom';

export interface PictureAnimation {
  preset: PictureCameraPreset;
  startFrame: number;
  durationInFrames: number;
  easing: EasingName;
  holdFrames: number;
}

export type BackgroundTexture =
  | 'film'
  | 'paper'
  | 'canvas'
  | 'grunge'
  | 'speckle'
  | 'dust-paper'
  | 'paper-sheet';

/** The image textures that drift behind a composition. */
export type MovingTextureStyle = 'dotted-motion';

export interface BackgroundSettings {
  texture: number;
  textureStyle: BackgroundTexture;
  particles: number;
  particleSpeed: number;
  vignette: number;
  color?: string;
  /**
   * The moving background. Left undefined so each composition can decide its
   * own default: articles drift by default, everything else is opt in.
   */
  movingTexture?: boolean;
  movingTextureStyle: MovingTextureStyle;
  movingTextureOpacity: number;
  movingTextureSpeed: number;
}

export const DEFAULT_BACKGROUND: BackgroundSettings = {
  texture: 20,
  textureStyle: 'film',
  particles: 12,
  particleSpeed: 35,
  vignette: 30,
  movingTextureStyle: 'dotted-motion',
  movingTextureOpacity: 30,
  movingTextureSpeed: 30,
};

/**
 * The way the strip travels. It is derived from the start and stop years
 * rather than chosen on its own.
 */
export type TimelineDirection = 'forward' | 'backward';

export interface TimelineEntry {
  id: string;
  label: string;
}

export interface TimelineColorOverrides {
  bar: string | null;
  track: string | null;
  pointer: string | null;
  focusLabel: string | null;
  mutedLabel: string | null;
  title: string | null;
  subtitle: string | null;
}

export interface TimelineContent {
  title: string;
  subtitle: string;
  entries: TimelineEntry[];
  startEntryId: string | null;
  stopEntryId: string | null;
  yearSpacing: number;
  colors: TimelineColorOverrides;
}

export interface TimelineAnimation {
  startFrame: number;
  durationInFrames: number;
  easing: EasingName;
  holdFrames: number;
  dwellRatio: number;
  speed: number;
}

export type MapProjectionName = 'natural-earth' | 'equal-earth' | 'equirectangular' | 'mercator';

/**
 * The overall shape of the map: a flat map that always covers the frame, the
 * whole world as an outline with background around it, or a 3D globe.
 */
export type MapShape = 'fill' | 'oval' | 'globe';

/** Clean vector drawing, or an imported relief image underneath the vector layers. */
export type MapStyleMode = 'vector' | 'relief';

/** How the land is coloured in the vector style. */
export type MapLandColorMode = 'single' | 'political' | 'continent';

/** A direct glide between camera keyframes, or a zoom-out-and-in flight. */
export type MapCameraPath = 'direct' | 'fly';

export type MapLabelPosition = 'right' | 'left' | 'top' | 'bottom' | 'center';

export type MapMarkerShape = 'dot' | 'ring' | 'pin' | 'square';

export type MapRouteCurve = 'great-circle' | 'arc' | 'straight';

export type MapStrokeDash = 'solid' | 'dashed' | 'dotted';

export type MapRouteLabelEnds = 'both' | 'start' | 'end' | 'none';

export type MapCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export type MapTextPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export type MapChoroplethScale = 'linear' | 'log' | 'quantile';

/** The order the shaded countries fill in. */
export type MapRevealOrder = 'together' | 'ascending' | 'descending' | 'west-to-east' | 'table';

export type MapHighlightLabelMode = 'none' | 'country-names' | 'custom';

/** How a highlight appears: fading in, or spreading across the country like an advancing front. */
export type MapHighlightReveal = 'fade' | 'spread';

/** A spread grows outward from a point, or sweeps across as a straight front. */
export type MapSpreadShape = 'radial' | 'sweep';

export interface MapColors {
  /** Outside the map's outline, where the projection does not cover the frame. */
  background: string;
  ocean: string;
  land: string;
  border: string;
  coastline: string;
  graticule: string;
  river: string;
  label: string;
  labelHalo: string;
  /** The fills used by the political and continent colouring modes. */
  landPalette: string[];
}

export interface MapStyle {
  shape: MapShape;
  mode: MapStyleMode;
  projection: MapProjectionName;
  /** Longitude placed at the centre of the world view, -180 to 180. */
  centralMeridian: number;
  /** The palette preset last applied, or 'custom' once any colour is edited. */
  paletteId: string;
  colors: MapColors;
  landColorMode: MapLandColorMode;
  landOpacity: number;
  showOcean: boolean;
  showBorders: boolean;
  borderWidth: number;
  showCoastline: boolean;
  coastlineWidth: number;
  showGraticule: boolean;
  graticuleStep: number;
  graticuleWidth: number;
  showRivers: boolean;
  riverWidth: number;
  /** Rivers up to this Natural Earth rank are drawn, 0 (major only) to 10 (all). */
  riverDetail: number;
  showAntarctica: boolean;
  reliefAssetId: string | null;
  reliefOpacity: number;
  reliefBrightness: number;
  reliefContrast: number;
  reliefSaturation: number;
  /** How strongly the vector land colour tints the relief image, 0 to 1. */
  reliefLandTint: number;
  /** Globe diameter at zoom 1, as a share of the frame height. */
  globeSize: number;
  /** Light-and-shadow shading across the globe, 0 (flat) to 1. */
  globeShading: number;
  /** Soft glow around the globe, 0 (none) to 1. */
  globeGlow: number;
  globeGlowColor: string;
}

export interface MapCameraKeyframe {
  id: string;
  frame: number;
  lon: number;
  lat: number;
  /** 1 shows the whole world; 4 is four times closer. */
  zoom: number;
}

export interface MapCamera {
  enabled: boolean;
  keyframes: MapCameraKeyframe[];
  easing: EasingName;
  path: MapCameraPath;
  /** How far a flight pulls out between keyframes, 0.2 (barely) to 3 (a lot). */
  flyCurvature: number;
}

export interface MapLabelStyle {
  size: number;
  weight: number;
  color: string | null;
  position: MapLabelPosition;
  offsetX: number;
  offsetY: number;
  uppercase: boolean;
  halo: boolean;
}

export interface MapHighlight {
  id: string;
  name: string;
  countryIds: string[];
  /** Fill the countries with the colour. Turn off for an outline-only highlight. */
  fill: boolean;
  color: string;
  opacity: number;
  reveal: MapHighlightReveal;
  spreadShape: MapSpreadShape;
  /** Where a radial spread starts; null starts from the middle of each country. */
  spreadOrigin: MapPlace | null;
  /** Direction a sweeping front travels, in degrees: 0 east, 90 north, 180 west, 270 south. */
  spreadAngle: number;
  /** How ragged the advancing edge is, 0 to 1. */
  spreadRoughness: number;
  showFront: boolean;
  frontColor: string;
  frontWidth: number;
  timing: KeyframeTiming;
  /** Frames between one country filling and the next. */
  staggerFrames: number;
  /** Frame the highlight fades away on, or null to keep it to the end. */
  exitFrame: number | null;
  exitDuration: number;
  outline: boolean;
  outlineColor: string;
  outlineWidth: number;
  /** How much every other country fades back while this highlight is on, 0 to 1. */
  dimOthers: number;
  pulse: boolean;
  labelMode: MapHighlightLabelMode;
  labelText: string;
  /** Labels only show once the camera is at least this close, so a wide shot stays uncluttered. */
  labelMinZoom: number;
  label: MapLabelStyle;
  enabled: boolean;
}

export interface MapPlace {
  label: string;
  lon: number;
  lat: number;
}

export interface MapMarker {
  id: string;
  place: MapPlace;
  shape: MapMarkerShape;
  color: string;
  size: number;
  pulse: boolean;
  showLabel: boolean;
  label: MapLabelStyle;
  timing: KeyframeTiming;
  exitFrame: number | null;
  exitDuration: number;
  enabled: boolean;
}

export interface MapRoute {
  id: string;
  name: string;
  from: MapPlace;
  to: MapPlace;
  curve: MapRouteCurve;
  /** Bend of an arc route as a share of its length, 0 to 0.8. */
  arcHeight: number;
  color: string;
  width: number;
  dash: MapStrokeDash;
  arrowHead: boolean;
  arrowSize: number;
  traveler: boolean;
  travelerColor: string;
  travelerSize: number;
  showEndpoints: boolean;
  endpointSize: number;
  /** Which ends of the route carry their place name. */
  labelEnds: MapRouteLabelEnds;
  label: MapLabelStyle;
  timing: KeyframeTiming;
  exitFrame: number | null;
  exitDuration: number;
  enabled: boolean;
}

export interface MapChoropleth {
  enabled: boolean;
  /** Country and value table, one row per country. */
  rawInput: string;
  unit: string;
  scale: MapChoroplethScale;
  /** 0 shades on a continuous ramp, 2 to 9 splits the values into that many classes. */
  steps: number;
  colorLow: string;
  colorMid: string;
  colorHigh: string;
  useMid: boolean;
  noDataColor: string;
  domainMin: number | null;
  domainMax: number | null;
  timing: KeyframeTiming;
  order: MapRevealOrder;
  staggerFrames: number;
  showLegend: boolean;
  legendTitle: string;
  legendPosition: MapCorner;
  legendWidth: number;
  decimals: number;
  prefix: string;
  showValues: boolean;
  valueLabel: MapLabelStyle;
}

export interface MapText {
  title: string;
  subtitle: string;
  source: string;
  showTitle: boolean;
  showSubtitle: boolean;
  showSource: boolean;
  position: MapTextPosition;
  titleSize: number;
  subtitleSize: number;
  sourceSize: number;
  color: string | null;
  panel: boolean;
  panelColor: string;
  panelOpacity: number;
}

/** What a story step shows. */
export type MapStoryStepKind = 'world' | 'countries' | 'place' | 'route';

/** One beat of the narration: at this time, go here and show this. */
export interface MapStoryStep {
  id: string;
  /** Seconds from the start of the clip, matching the narration. */
  at: number;
  kind: MapStoryStepKind;
  countryIds: string[];
  /** The place for a place step, or the destination of a route step. */
  place: MapPlace | null;
  /** Where a route step starts; null starts from the previous step. */
  from: MapPlace | null;
  /** Custom label; empty uses the country or place names. */
  label: string;
  /** Move the camera to frame this step. */
  camera: boolean;
  /** Camera zoom, or null to frame the step automatically. */
  zoom: number | null;
  /** Fill the countries, or drop a marker on the place. */
  highlight: boolean;
  reveal: MapHighlightReveal;
  showLabels: boolean;
  /** Which palette colour to use, or null for the next in turn. */
  colorIndex: number | null;
}

export interface MapStory {
  steps: MapStoryStep[];
  /** How long the camera takes to travel between steps. */
  travelSeconds: number;
  /** How long a highlight takes to appear. */
  revealSeconds: number;
  /** Earlier steps fade as the next one starts, or stay on screen. */
  previous: 'fade' | 'keep';
  /** Open on the whole world before the first step. */
  startWide: boolean;
  /** Every highlight in the main colour, or each in the next palette colour. */
  colorMode: 'single' | 'cycle';
  /** Space around the framed area, as a share of its size. */
  padding: number;
  /** How far other countries fade back while a step is highlighted, 0 to 1. */
  dimOthers: number;
  /** Zoom used for a single city or point. */
  placeZoom: number;
  /** Seconds the last shot holds when the clip length is set from the story. */
  endHoldSeconds: number;
}

export interface MapContent {
  style: MapStyle;
  camera: MapCamera;
  highlights: MapHighlight[];
  markers: MapMarker[];
  routes: MapRoute[];
  choropleth: MapChoropleth;
  text: MapText;
  /** Steps timed to the narration that build the camera moves and highlights. */
  story?: MapStory;
}

export interface MapAnimation {
  /** The base map fading in. A duration of 0 shows it from the first frame. */
  intro: KeyframeTiming;
  /** The title, subtitle and source fading in. */
  text: KeyframeTiming;
}

/** The picture area: the whole frame, or a narrower old-film frame with black bars at the sides. */
export type VintageAspect = 'full' | '4:3' | '1.37:1';

export type VintageVignetteShape = 'box' | 'oval';

/** 0 plays every frame; 12–24 holds frames like a hand-cranked or early sound-era projector. */
export type VintageFilmRate = 0 | 12 | 16 | 18 | 24;

export interface VintageLook {
  /** The preset last applied, or 'custom' once anything is edited. */
  presetId: string;
  /** 0 keeps the source colours, 1 is fully black and white. */
  monochrome: number;
  tintColor: string;
  /** How strongly the tint colours the black and white image, 0 to 1. */
  tintStrength: number;
  brightness: number;
  contrast: number;
  /** Lifts the blacks towards grey, like faded print stock, 0 to 1. */
  fade: number;
  /** Softness in pixels. */
  blur: number;
  vignetteShape: VintageVignetteShape;
  /** How dark the shadow box gets at the edges, 0 to 1. */
  vignetteAmount: number;
  /** How far the darkness reaches into the picture, 0 to 1. */
  vignetteSize: number;
  /** How gradually it fades, 0 (hard edge) to 1 (very soft). */
  vignetteSoftness: number;
  /** Rounded corners of the picture, like a projector gate, in pixels. */
  cornerRadius: number;
  /** How far the picture's edges fade softly into black, in pixels (0 is a hard edge). */
  edgeSoftness: number;
  grainAmount: number;
  /** Grain size, 0.5 (fine) to 3 (coarse). */
  grainSize: number;
  flicker: number;
  /** Gate weave: how far the picture wanders, in pixels. */
  weave: number;
  scratches: number;
  dust: number;
  filmRate: VintageFilmRate;
}

export type VintageTextPosition = 'top' | 'bottom';

export type VintageTextFont = 'serif' | 'sans';

/** Decoration around the title: none, thin rules above and below, or a double-line intertitle box. */
export type VintageTextFrame = 'none' | 'lines' | 'box';

/** What sits behind the title so it reads on bright footage: nothing, a soft dark shade, or a dark band across the picture. */
export type VintageTextBacking = 'none' | 'shade' | 'band';

export interface VintageText {
  show: boolean;
  text: string;
  /** A smaller second line under the main text (left empty to hide it). */
  subtext: string;
  position: VintageTextPosition;
  font: VintageTextFont;
  size: number;
  subSize: number;
  color: string;
  /** Letter spacing in em. */
  letterSpacing: number;
  uppercase: boolean;
  frame: VintageTextFrame;
  backing: VintageTextBacking;
  /** How dark the backing is, 0 to 1. */
  backingOpacity: number;
  /** Distance from the top (or bottom) edge of the picture, in pixels. */
  margin: number;
  /** Printed on the film: the text flickers, wobbles and carries grain with the picture. */
  onFilm: boolean;
  startFrame: number;
  fadeFrames: number;
  /** Frame the text fades away on, or null to keep it to the end. */
  endFrame: number | null;
}

export interface VintageContent {
  sourceKind: 'image' | 'video';
  assetId: string | null;
  fit: 'cover' | 'contain';
  aspect: VintageAspect;
  /** Video only: where in the source the clip starts, in seconds. */
  trimStart: number;
  /** Video only: the source length in seconds, read on import. */
  videoDuration: number | null;
  playbackRate: number;
  keepAudio: boolean;
  volume: number;
  /** Image only: a slow push in (or pull back) from this zoom to the end zoom. */
  zoomStart: number;
  zoomEnd: number;
  focusX: number;
  focusY: number;
  look: VintageLook;
  text: VintageText;
}

export interface VintageAnimation {
  /** Frames fading up from black at the start. */
  fadeInFrames: number;
  /** Frames fading down to black at the end. */
  fadeOutFrames: number;
}

export interface ProjectCommon {
  id: string;
  schemaVersion: number;
  name: string;
  compositionType: CompositionType;
  canvas: CanvasSettings;
  theme: ThemeSettings;
  background: BackgroundSettings;
  assets: AssetRef[];
  exportSettings: ExportSettings;
}

export interface ChartProject extends ProjectCommon {
  compositionType: 'chart';
  content: ChartContent;
  animation: AnimationSettings;
}

export interface TextCardProject extends ProjectCommon {
  compositionType: 'text-card';
  content: TextCardContent;
  layout: TextCardLayout;
  animation: TextCardAnimation;
}

export interface ArticleProject extends ProjectCommon {
  compositionType: 'article';
  content: ArticleContent;
  animation: ArticleAnimation;
}

export interface PictureProject extends ProjectCommon {
  compositionType: 'picture';
  content: PictureContent;
  animation: PictureAnimation;
}

export interface TimelineProject extends ProjectCommon {
  compositionType: 'timeline';
  content: TimelineContent;
  animation: TimelineAnimation;
}

export interface MapProject extends ProjectCommon {
  compositionType: 'map';
  content: MapContent;
  animation: MapAnimation;
}

export interface VintageProject extends ProjectCommon {
  compositionType: 'vintage';
  content: VintageContent;
  animation: VintageAnimation;
}

export type Project =
  | VintageProject
  | ChartProject
  | TextCardProject
  | ArticleProject
  | PictureProject
  | TimelineProject
  | MapProject;

export const COMPOSITION_LABEL: Record<CompositionType, string> = {
  chart: 'Chart Studio',
  'text-card': 'Text Card Studio',
  article: 'Article & Newspaper Studio',
  picture: 'Picture Animation Studio',
  timeline: 'Timeline Animation Studio',
  map: 'Map Animation Studio',
  vintage: 'Vintage Film Studio',
};

export const MODULE_PHASE: Record<CompositionType, number> = {
  chart: 2,
  'text-card': 3,
  picture: 4,
  article: 5,
  timeline: 7,
  map: 8,
  vintage: 9,
};
