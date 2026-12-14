export const SCHEMA_VERSION = 10;

export type CompositionType =
  | 'chart'
  | 'text-card'
  | 'article'
  | 'picture'
  | 'timeline'
  | 'map'
  | 'vintage'
  | 'motion'
  | 'screenshot'
  | 'matchcut';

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
  | 'ease-in-out-cubic'
  /** Constant speed with a short soft start and finish: an invasion pushing on through the narration. */
  | 'steady';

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
  /** Videos only: the clip's length in seconds, read when it comes in, so a shot can hold its last frame. */
  duration?: number | null;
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
  /** Carries the pair's accent face. */
  mono: string;
  /** Which of the studio's five font pairs these stacks come from. */
  pair?: string;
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
  /**
   * How a line chart is drawn. "labelled" (the default): smooth lines with a dot and its value on every point,
   * light vertical guides instead of a value axis, a ring round the main line's last value and a dot legend
   * under the chart. "classic": the value axis with horizontal gridlines and names at the line ends.
   */
  lineStyle?: 'labelled' | 'classic';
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
  /** A soft light in the middle of the frame, 0 to 100, like a lit studio wall. */
  glow?: number;
  /** Faint ruled lines across the page, like a notebook, 0 (none) to 100. */
  ruled?: number;
  /** No longer drawn (the red margin line was removed); kept so older files still open. */
  margin?: boolean;
  /** A faint graph-paper grid, strongest at the edges of the frame, 0 (none) to 100. */
  grid?: number;
}

/** The studio background every section starts with: the Marginal Notes page — warm paper white, faint ruled lines. */
export const STUDIO_BACKGROUND_COLOR = '#FCFBF8';

export const DEFAULT_BACKGROUND: BackgroundSettings = {
  color: STUDIO_BACKGROUND_COLOR,
  texture: 4,
  textureStyle: 'film',
  particles: 0,
  particleSpeed: 35,
  vignette: 5,
  glow: 40,
  ruled: 11,
  margin: false,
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
  /**
   * The picture on this year's card: an uploaded picture's id or a built-in
   * icon ("icon:factory"). Null picks one for the year automatically.
   */
  image?: string | null;
  /** What happened that year, for the picture and the optional caption. Null uses the built-in list. */
  caption?: string | null;
}

/**
 * stack: year cards fall one on another and pile up to the stop year (the
 * poster look). counter: one huge year in the background that rolls from
 * year to year, with the year's picture in front. strip: the original
 * scrolling strip with a pointer.
 */
export type TimelineStyle = 'stack' | 'counter' | 'strip';

/** The look of the year cards. */
export interface TimelinePoster {
  /** The page behind the cards. */
  background: string;
  /** The block the year sits on. */
  card: string;
  /** The year's figures. */
  number: string;
  /** The paper behind each picture. */
  photoPaper: string;
  /** Pictures in black and white, like the printed poster. */
  grayscale: boolean;
  /** Prints what happened under each picture. */
  showCaptions: boolean;
  /** Height of a card, in pixels on a 1080-high frame. */
  cardHeight: number;
  /** The last card lands at a tilt, like the top of the poster. */
  tiltLast: boolean;
  /** Counter style: the big year's colour. */
  counterColor: string;
  /** Counter style: also count through the years between the ones listed. */
  countBetween: boolean;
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
  style: TimelineStyle;
  poster: TimelinePoster;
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

/** 'star' is a named site (a facility, a city), 'none' draws only the label (a country plate) or the pulse. */
export type MapMarkerShape = 'dot' | 'ring' | 'pin' | 'square' | 'hexagon' | 'star' | 'none';

/** 'dashed' is a dashed ring that grows and fades; 'burst' adds radiating ticks for an event at a place. */
export type MapPulseStyle = 'ring' | 'beacon' | 'glow' | 'dashed' | 'burst';

export type MapCalloutStyle = 'stat' | 'meter' | 'flag';

export type MapCalloutMeterStyle = 'bar' | 'ring';

export interface MapCallout {
  id: string;
  place: MapPlace;
  style: MapCalloutStyle;
  text: string;
  subtext: string;
  note: string;
  value: number;
  max: number;
  prefix: string;
  suffix: string;
  decimals: number;
  meterStyle: MapCalloutMeterStyle;
  /** A built-in drawing ("icon:factory") shown beside the figure. */
  icon: string | null;
  /** A built-in country flag (ISO alpha-2), for the flag style. */
  flag: string | null;
  color: string;
  showValue: boolean;
  width: number;
  timing: KeyframeTiming;
  exitFrame: number | null;
  exitDuration: number;
  enabled: boolean;
}

/* ---------------------------- Map shapes --------------------------- */

/**
 * Drawn in map coordinates, so they move and scale with the camera:
 * - area: any region by its corner points (a redoubt, a beachhead, a
 *   disputed sector), or a historical country from an era overlay
 * - line: a front, wall, ceasefire line or parallel through any points
 * - ring: a true-distance circle round a place (range, reach, exclusion zone)
 * - measure: a distance line between two places with its length
 */
export type MapShapeKind = 'area' | 'line' | 'ring' | 'measure';

export interface MapOverlayShape {
  id: string;
  kind: MapShapeKind;
  /** A small light running along a drawn line or measure, again and again. */
  flow?: boolean;
  /** The short bars across a measure's ends; undefined shows them except on a dotted measure. */
  showEnds?: boolean;
  /** Shown only when set; a measure with no label shows its length. */
  label: string;
  /** Area outline, line path, ring centre, or the two ends of a measure. */
  points: MapPlace[];
  /** A historical country's outline from an era overlay, used instead of points for an area. */
  polygons?: [number, number][][][];
  /** The era a historic country comes from, so it fills along the map's own coastline. */
  eraId?: string;
  /** Ring radius in kilometres. */
  radiusKm: number;
  color: string;
  /** Area fill opacity, 0 to 1 (0 is outline only). */
  fillOpacity: number;
  /** Diagonal stripes over the area, for occupied or contested ground. */
  hatched: boolean;
  /** "ribbon": a line drawn as a broad soft band in the highlight green. */
  ribbon?: boolean;
  /** Line width in pixels at 1080p. */
  width: number;
  dash: MapStrokeDash;
  /** Lines and rings draw on along their length; areas fill in. */
  drawOn: boolean;
  /** Show the measured length on a measure (unless a label replaces it). */
  showLength: boolean;
  timing: KeyframeTiming;
  exitFrame: number | null;
  exitDuration: number;
  enabled: boolean;
}

/** One country or territory in an era overlay. */
export interface MapEraFeature {
  name: string;
  polygons: [number, number][][][];
}

/**
 * The borders of another time, imported from a GeoJSON file (for example the
 * historical-basemaps world_1938 file). While it shows, today's borders fade
 * out so the map reads as that year.
 */
export interface MapEra {
  id: string;
  /** e.g. "world_1938": what a beat calls it with "era 1938". */
  name: string;
  features: MapEraFeature[];
  /**
   * The era's borders between countries only (no coastlines), worked out on
   * import, so the era draws its frontiers over the map's own coastline
   * rather than a second, coarser one.
   */
  borderLines?: [number, number][][];
  borderColor: string;
  borderWidth: number;
  /** Fade today's borders while this era shows. */
  hideModernBorders: boolean;
  timing: KeyframeTiming;
  exitFrame: number | null;
  exitDuration: number;
  /** Off until a story beat or the editor turns it on. */
  enabled: boolean;
}

/** A shape a story beat asks for, as typed. */
export interface MapShapeRequest {
  kind: MapShapeKind;
  label: string;
  /** The whole option as typed ("area \"ZONE\" 51,2; 49,-1; 47,6"), written back out unchanged. */
  at: string;
  points: MapPlace[];
  radiusKm: number;
  dash: MapStrokeDash | null;
  hatched: boolean;
  ribbon?: boolean;
  /** A historical country named with "historic". */
  historic?: string | null;
  showLength?: boolean;
  /** "over 6s": how long the line takes to grow, at an even pace, so it can follow the narration. */
  drawSeconds?: number | null;
  /** "flow": a small light runs along the drawn line. */
  flow?: boolean;
  /** "water": the line is drawn in water blue (a pipeline, a river, a canal). */
  water?: boolean;
  /** "ends" / "no ends": the short bars across each end of a measure (a dotted measure has none unless asked). */
  ends?: boolean | null;
}

/* ---------------------------- Map badges --------------------------- */

/** What a hexagon badge holds: a person's photo, an organisation's logo, a flag, or an icon. */
export type MapBadgeKind = 'portrait' | 'org' | 'flag' | 'icon';

/** How a badge arrives: pop with a small overshoot, rim draws on first, drops in, or flips round. */
export type MapBadgeEntrance = 'pop' | 'draw' | 'drop' | 'flip';

/** How the label plate under a badge arrives. */
export type MapPlateEntrance = 'slide' | 'wipe' | 'type';

/** How a badge leaves: shrinks to its point, fades, or flips away. */
/** 'break': cracks in two and the halves fall apart (a badge hit by a strike). */
export type MapBadgeExit = 'shrink' | 'fade' | 'flip' | 'break';

/** The side a badge belongs to: its rim and tint use that side's colour for the whole video. */
export type MapBadgeSide = 'a' | 'b' | 'c' | 'neutral';

/**
 * A polygon badge on the map with a picture inside and a black label plate
 * under it. The picture is found by name: an upload called
 * `portrait__kim-il-sung.jpg` fills every badge whose kind is portrait and
 * slug is kim-il-sung. Until one arrives, the badge shows the side colour
 * with the initials, so a draft still plays.
 */
export interface MapBadge {
  id: string;
  kind: MapBadgeKind;
  /** The name the beat script asked for, e.g. "kim-il-sung" (an "@1994" ending asks for a dated photo). */
  slug: string;
  /** Pins one upload; null finds the picture by name. */
  assetId: string | null;
  /** Used when no upload matches: a built-in icon ("icon:factory") or flag (ISO alpha-2). */
  builtIn: string | null;
  /** The plate text; empty shows no plate. */
  label: string;
  place: MapPlace;
  /** Nudge from the place, in pixels at 1080p. */
  offsetX: number;
  offsetY: number;
  /** Badge width in pixels at 1080p. */
  size: number;
  /** 6 for a hexagon, 7 for a heptagon. */
  sides: number;
  side: MapBadgeSide;
  rimColor: string;
  rimWidth: number;
  /** Behind a logo or icon. */
  fillColor: string;
  /** How strongly a portrait is tinted in its side colour, 0 to 1. */
  tint: number;
  /** Colour of a built-in icon. */
  iconColor: string;
  /** A soft white glow behind the badge (used for flags). */
  halo: boolean;
  /**
   * The country the person or organisation belongs to (ISO alpha-2, or a
   * name like "north-korea"). Until their picture is uploaded the badge
   * shows that country's flag instead of initials.
   */
  country: string | null;
  /** Show the country's flag while the picture is missing. */
  flagFallback: boolean;
  /**
   * The camera zoom the badge was placed at. When the camera pulls back wider
   * the badge shrinks with the map (down to under half), so badges kept on
   * screen from an earlier beat do not crowd a wider shot. Null keeps one size.
   */
  baseZoom?: number | null;
  /** An icon drawn on its own, with no hexagon (tanks, ships, aircraft, missiles). */
  bare?: boolean;
  /** Where the badge moves to, from its place, starting at moveStart (frames) over moveFrames. */
  moveTo?: MapPlace | null;
  moveStart?: number;
  moveFrames?: number;
  entrance: MapBadgeEntrance;
  plateEntrance: MapPlateEntrance;
  exit: MapBadgeExit;
  timing: KeyframeTiming;
  exitFrame: number | null;
  exitDuration: number;
  enabled: boolean;
  /** The frame the badge is cancelled ("cross" on a later beat): it goes grey, drops as if it fell and fades out. */
  crossFrame?: number | null;
  /** Rings spreading out on the ground under the badge, like a broadcast going out ("waves"). */
  waves?: boolean;
  /** The colour of those rings: ink, or the danger red on a tense beat. */
  waveColor?: string;
  /** "bar": a slim bar beside the badge rises from low to full from this frame (a price or fee going up). */
  barFrame?: number | null;
  /** A short figure on a plate over the bar's top ("+30¢"). */
  barLabel?: string;
}

/** A line between two badges: solid for a documented link, dashed for a reported or uncertain one. */
export interface MapConnector {
  id: string;
  /** Badge ids or slugs at each end. */
  from: string;
  to: string;
  dash: 'solid' | 'dashed';
  color: string;
  width: number;
  /** How far the line bows, as a share of its length (0 is straight). */
  bend: number;
  /** A dot runs along the line while it draws. */
  dot: boolean;
  timing: KeyframeTiming;
  exitFrame: number | null;
  exitDuration: number;
  enabled: boolean;
}

/** The channel logo in a corner of the frame. */
export interface MapWatermark {
  enabled: boolean;
  /** Pins one upload; null uses an upload named logo__<anything>. */
  assetId: string | null;
  corner: MapCorner;
  /** Width as a share of the frame width. */
  width: number;
  opacity: number;
}

/** A badge a story beat asks for, as typed: `[PORTRAIT:kim-il-sung] "KIM IL SUNG" at Pyongyang side b flip`. */
export interface MapBadgeRequest {
  kind: MapBadgeKind;
  slug: string;
  label: string;
  /** The place as typed after "at", or null to sit on the beat's own place. */
  at: string | null;
  place: MapPlace | null;
  side: MapBadgeSide | null;
  entrance: MapBadgeEntrance | null;
  /** The flag to show until the picture arrives, as typed after "flag" (else the country at the place). */
  country?: string | null;
  /** Size against the usual one for its kind: 0.75 for "small", 1.3 for "large", or "size 80%". */
  scale?: number | null;
  /** true "bare" draws an icon with no hexagon; false "hex" keeps one; null lets the icon decide. */
  bare?: boolean | null;
  /** "waves": rings spread out on the ground under the badge, like a signal going out. */
  waves?: boolean | null;
  /** "bar" / "bar "+30¢"": a slim bar beside the badge rises, with an optional figure over it. */
  bar?: boolean | null;
  barLabel?: string | null;
  /** "at A -> B": the badge moves from A to B (troops closing in), leaving a dotted trail. */
  moveTo?: MapPlace | null;
  /** "replace": any badge already standing on the spot goes as this one comes in (a new leader for an old one). */
  replace?: boolean | null;
  /** "capture": a badge standing where this one moves to fades away as it arrives (a city taken). */
  capture?: boolean | null;
  /** "[PHOTO:…]" or "square": an archive photo standing as a square instead of a hexagon. */
  square?: boolean | null;
}

/** How an uploaded picture sits in a badge: the point kept in the middle and how far in. */
export interface MapAssetFraming {
  /** The point of the picture kept in the badge's centre, as shares of its width and height. */
  x: number;
  y: number;
  /** 1 fills the badge with the picture's short side; 2 is twice as close. */
  zoom: number;
}

/** A link a story beat asks for: `link kim-il-sung -> bill-clinton` or `dashed a -> b`. */
export interface MapLinkRequest {
  from: string;
  to: string;
  dash: 'solid' | 'dashed';
}

/** A named site a story beat asks for: a star and a plain label, no plate. */
export interface MapSiteRequest {
  label: string;
  at: string | null;
  place: MapPlace | null;
  /** Which side of the point the name sits on (right by default): "marker "XIAMEN" at Xiamen left". */
  side?: 'left' | 'right' | 'top' | 'bottom' | null;
  /** "text": the words alone on a plate, with no star or point under them. */
  textOnly?: boolean;
  /** A second quoted part, set lighter after the first: text "Fertile Crescent" "Plan". */
  light?: string;
}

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
export type MapSpreadShape = 'radial' | 'sweep' | 'path';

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
  /** A very faint latitude and longitude grid on the land only, finer as the camera comes in. */
  landGrid?: boolean;
  /** Shaded relief laid faintly over the land (from the terrain/ folder), and how strongly (0–1). */
  terrain?: boolean;
  terrainStrength?: number;
  graticuleStep: number;
  graticuleWidth: number;
  showRivers: boolean;
  /** Quiet names on the map itself: every country in view, and states or provinces once zoomed in. */
  basemapLabels?: { countries: boolean; states: boolean };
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
  /** Solid rectangular tag behind the label, or null for no tag. */
  backgroundColor: string | null;
  paddingX: number;
  paddingY: number;
  position: MapLabelPosition;
  offsetX: number;
  offsetY: number;
  uppercase: boolean;
  halo: boolean;
  /** Set in italics, like a town's name printed on a wall map. */
  italic?: boolean;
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
  /** For a 'path' spread: the stops the front pushes through, in order. */
  spreadPath?: MapPlace[];
  /** While an era's borders show: the country's outline in that year, used instead of today's (by country id). */
  eraShapes?: Record<string, [number, number][][][]>;
  /** Frames on which single countries of this fill go dark ("unlight" on a later beat), by country id; the rest stay lit. */
  countryExits?: Record<string, number>;
  /** The era shapes are a drawn region ("invade area"), filled along today's coastline with no era. */
  areaShape?: boolean;
  /** The era those outlines come from, so the fill can follow the map's own coastline. */
  eraId?: string;
  /** How much of the country a path spread ends up holding: 1 takes it all, less leaves a corridor for the next beat to widen. */
  spreadReach?: number;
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
  pulseStyle: MapPulseStyle;
  /** Ring cycles per second. */
  pulseSpeed: number;
  /** Frames the marker had already been showing before frame 0 (a sequence carrying on), for its pulse. */
  shownAgo?: number | null;
  /** How far the pulse grows past the marker, 1 to 4. */
  pulseScale: number;
  /** Ring colour; null uses the marker colour. */
  pulseColor: string | null;
  showLabel: boolean;
  /** The name is set on a dark plate standing upright above the map (map text and sites), not printed on it. */
  plate?: boolean;
  /** Words set lighter after the name on its plate ("Plan" in "Fertile Crescent Plan"). */
  plateLight?: string;
  /** A column of light rises from the marker's spot. */
  beam?: boolean;
  /** Which side of the spot its name goes ("label below"), when the beat says. */
  labelSide?: 'top' | 'bottom' | 'left' | 'right';
  /** A built-in drawing ("icon:factory") shown on a small card above the point. */
  icon?: string | null;
  /** A built-in country flag (ISO alpha-2) beside the point. */
  flag?: string | null;
  /** An uploaded portrait or organisation image, shown inside a hexagon marker. */
  photoAssetId?: string | null;
  label: MapLabelStyle;
  timing: KeyframeTiming;
  exitFrame: number | null;
  exitDuration: number;
  enabled: boolean;
}

/** A thin line, or a broad tapered arrow like an army's advance on a military map (retreat is the same, paler and dashed). */
/** line: a plain route; advance/retreat: a broad army arrow; invade: no line, just the units behind a spreading fill; strike: a missile on a high arc with an impact. */
export type MapRouteStyle = 'line' | 'advance' | 'retreat' | 'invade' | 'strike';

export interface MapRoute {
  id: string;
  name: string;
  /** Several vehicles in single file along the line, each a little behind the one ahead, stopping where they arrive. */
  convoy?: boolean;
  /** A strike on a place: the jet comes in from off the map edge with no dotted track behind it. */
  trackless?: boolean;
  from: MapPlace;
  to: MapPlace;
  /** Places the route passes through on the way, in order. */
  via?: MapPlace[];
  style?: MapRouteStyle;
  curve: MapRouteCurve;
  /** Bend of an arc route as a share of its length, 0 to 0.8. */
  arcHeight: number;
  /**
   * Keep the line on the visible map: a great circle that would run off one
   * edge and come back on the other (China to New York over the Pacific) is
   * drawn as an arc across the map instead.
   */
  stayOnMap?: boolean;
  color: string;
  width: number;
  dash: MapStrokeDash;
  arrowHead: boolean;
  arrowSize: number;
  traveler: boolean;
  travelerColor: string;
  travelerSize: number;
  /** Once drawn, goods keep moving along the line: small dots, or the drawing in travelerIcon. */
  flow?: boolean;
  travelerIcon?: string | null;
  /** How many icons travel side by side (a plural in the beat: "tanks"). */
  travelerCount?: number;
  /** How far the icons run behind the front, as a share of the route. */
  travelerLag?: number;
  /** Name each stop on the way (with "names" or the story's labels on), not just the ends. */
  labelStops?: boolean;
  /** Keep the icons at the end once they arrive, rather than letting them vanish. */
  holdTraveler?: boolean;
  /** Frame from which the held icons are gone: a later move carries the same units on from here. */
  unitsUntil?: number | null;
  /** A strike that had already landed this many frames before frame 0: drawn as its mark and pulse only. */
  landedAgo?: number | null;
  /** "blast": only the explosion, at the beat's time, with no jet flying in and no bomb falling. */
  blastOnly?: boolean;
  /** A strike's bombs, one per spot, each landing `land` frames after the run in starts (as the jet passes over). */
  hits?: { lon: number; lat: number; land?: number }[] | null;
  /** Ships and boats move on the water with no line under them: only the icons show the way they go. */
  hideLine?: boolean;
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
  /** "no labels": this beat shows no names even when the story names every beat. */
  hideLabels?: boolean;
  /** "danger" / "tension": the beat's highlight, town and rings in the danger red instead of green. */
  danger?: boolean;
  /** Which palette colour to use, or null for the next in turn. */
  colorIndex: number | null;
  /** A built-in drawing: on a card above a place, or moving along a route. */
  icon: string | null;
  /** A figure, meter, or flag card anchored to this beat's place. */
  callout?: MapCallout | null;
  /**
   * Leans the map back like a table seen from a low camera ("3d", "tilt 50"); 0 is flat ("flat").
   * Null: a strike tilts, a beat that keeps the camera keeps the last tilt, any other beat goes flat.
   */
  pitch?: number | null;
  /** "no line": a route's travellers move with no line drawn under them (a walker beside a dotted measure). */
  routeLine?: boolean;
  /** "dotted" / "dashed": how a route's line is drawn. */
  routeDash?: 'dotted' | 'dashed' | null;
  /** "curved": the route bows in a gentle arc instead of running straight. */
  routeCurved?: boolean;
  /** Hexagon badges (people, organisations, flags, icons) this beat brings on. */
  badges?: MapBadgeRequest[];
  /** Lines between badges. */
  links?: MapLinkRequest[];
  /** A named site: a star and a plain caps label. */
  site?: MapSiteRequest | null;
  /** A ring (or a burst) at the beat's place: a test, a launch, an announcement. */
  pulse?: 'ring' | 'burst' | null;
  /** Where the pulse goes, as typed after "at"; null puts it on the beat's place. */
  pulseAt?: string | null;
  pulsePlace?: MapPlace | null;
  /** A large black country plate at the beat's place. */
  plate?: string | null;
  /** Stops a route passes through on its way, in order. */
  via?: MapPlace[];
  /** Draw this beat's route as a thin line, an advance arrow, or a retreat. */
  routeStyle?: MapRouteStyle | null;
  /** "| invade Poland" on a route: the countries the front spreads into along it (empty works them out from the stops). */
  invade?: string[] | null;
  /** "invade area a; b; c": the spread fills this drawn region (cut to the land) instead of whole countries. */
  invadeArea?: MapPlace[] | null;
  /** "| spread from Germany": where an invasion comes from. */
  spreadFrom?: MapPlace | null;
  /** "| for 8s": how long the invasion's spread takes; later beats wait until it has finished. */
  spreadSeconds?: number | null;
  /** Several icons ("icon tanks"). */
  iconCount?: number;
  /** Areas, lines, rings and measures this beat draws. */
  shapes?: MapShapeRequest[];
  /** Switches to the borders of an era overlay from this beat ("era 1938"), or back to today's ("era off"). */
  era?: string | null;
  /** Clears what earlier beats left on the map as this beat starts. */
  clearPrevious?: boolean;
  /** "unlight": the beat's countries lose the fill an earlier beat gave them, one by one, while the others stay lit. */
  unlight?: boolean;
  /** Leaves earlier beats' badges on even though this beat brings its own. */
  keepPrevious?: boolean;
  /** Seconds after it comes in that the beat's site or map text fades out ("fade after 5s"). */
  fadeAfter?: number;
  /** A strike that already landed this many seconds before the map's first frame ("landed 15.6s ago"): no jet,
   *  only its mark and pulse, carrying on from the sequence before. */
  landedAgo?: number;
  /** "blast" / "explodes": an explosion on the place at the beat's time, with no jet (an airliner blown up). */
  blastOnly?: boolean;
  /** Pins the big country name for this beat's camera hold ("wall at 30.62, 16.38 size 270"): where it is
   *  printed and how big (pixels at this beat's zoom), so a sequence can carry on with the name the one before
   *  it ended on. */
  wall?: { lat: number; lon: number; size?: number };
  /** The beat's town marker had already been showing this many seconds before the map's first frame
   *  ("marked 42.6s ago"), so its pulse carries on in step with the sequence before. */
  markedAgo?: number;
  /** How long the camera takes to reach this beat's view ("pan over 6s"), for a slow, even pan. */
  travelSeconds?: number;
  /** Where a strike's bombs land, one bomb each, all at once ("hits 31.30, 15.55; 31.22, 16.05"). */
  hits?: MapPlace[];
  /** "clear badges": every badge, token and portrait on the map fades out here; fills and lines stay. */
  clearBadges?: boolean;
  /** "fade borders Libya, Egypt, Syria": the border lines around these countries fade away slowly. */
  fadeBorders?: { countryIds: string[]; seconds: number };
  /** "beam": a column of light rises from the beat's town, as if lit from above. */
  beam?: boolean;
  /** "label below" (above, left, right): which side of the town its name goes, e.g. inland of a coastal town. */
  labelSide?: 'top' | 'bottom' | 'left' | 'right';
  /** "lay Italy over Libya": a country's shape lifts off its own place and settles over another. */
  overlay?: { countryId: string; ontoId: string; flag?: boolean; flagName?: string };
  /** "outline Sirte": a state's or province's border drawn on the map (from the states shapes file). */
  outline?: string;
  /** "lift Italy", "lift Sirte": a laid-over shape or a drawn border fades away. */
  lift?: string[];
  /** "cross 31.0, 16.6" (or "cancel"): the badge standing on each spot goes grey, drops and fades out. */
  cross?: MapPlace[];
}

/**
 * A big bold title over the map, timed to the narration: an optional small
 * line in the accent colour above one or two heavy lines, with a stepped
 * shadow so it reads as raised off the map.
 */
export interface MapHeadline {
  id: string;
  /** Seconds from the start of the clip. */
  at: number;
  /** When it leaves; null holds it until the next headline or the end. */
  until: number | null;
  /** The small accent line above; may be empty. */
  top: string;
  /** The main line; a "/" breaks it onto two lines. */
  main: string;
  /** Centre of the block, as a share of the frame (0–1). */
  x: number;
  y: number;
}

export interface MapStory {
  steps: MapStoryStep[];
  /** Big titles timed to the narration. */
  headlines: MapHeadline[];
  /** How long the camera takes to travel between steps. */
  travelSeconds: number;
  /** How long a highlight takes to appear. */
  revealSeconds: number;
  /**
   * Earlier steps: auto keeps them while the camera still shows them (pulling
   * out to the world, zooming out to a country around a city, drawing routes)
   * and fades them when the camera moves somewhere they are not; fade always
   * fades them as the next step starts; keep leaves everything on.
   */
  previous: 'auto' | 'fade' | 'keep';
  /** Building clears every highlight, route and marker first, not just what an earlier build made. */
  replaceAll: boolean;
  /** The clip length in seconds; null fits it to the story. */
  clipSeconds: number | null;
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
  /** Every badge's size against the usual one, 0.4 to 2. */
  badgeScale?: number;
  /** Beats with several badges make them smaller, so they leave the map readable. */
  badgeCrowdShrink?: boolean;
  /** Name what each beat shows (countries, cities, a route's stops); a beat can say "no labels". On unless turned off. */
  labelBeats?: boolean;
}

/** One state or province name: where it sits and how important it is (lower ranks show first). */
/** A state's or province's own shape, from the states shapes file in the geojson folder. */
export interface MapStateShape {
  name: string;
  /** Its English name, when the file gives one (Surt is Sirte). */
  nameEn: string;
  /** The country's three-letter code (LBY, USA). */
  country: string;
  /** Polygons of rings of [longitude, latitude] points. */
  polygons: number[][][][];
}

export interface MapStateLabel {
  name: string;
  lon: number;
  lat: number;
  rank: number;
  country: string;
  /** The state's outline box, west, south, east, north: a name only shows when it fits inside it. */
  bbox?: [number, number, number, number];
}

export interface MapContent {
  style: MapStyle;
  camera: MapCamera;
  highlights: MapHighlight[];
  markers: MapMarker[];
  routes: MapRoute[];
  choropleth: MapChoropleth;
  text: MapText;
  /** Stat, meter and flag cards anchored to places on the map. */
  callouts?: MapCallout[];
  /** Steps timed to the narration that build the camera moves and highlights. */
  story?: MapStory;
  /** Hexagon badges for people, organisations, flags and icons. */
  badges?: MapBadge[];
  /** Lines between badges. */
  connectors?: MapConnector[];
  /** Other names an upload may carry for a slug: { "kim-il-sung": ["president-kim"] }. */
  assetAliases?: Record<string, string[]>;
  /** Areas, lines, range rings and measures drawn on the map. */
  shapes?: MapOverlayShape[];
  /** Historical border overlays imported from GeoJSON. */
  eras?: MapEra[];
  /** Where state and province names sit, from a states file in the geojson folder (labels only, no borders). */
  stateLabels?: MapStateLabel[];
  /**
   * State and province border lines near the places the story visits, from a states lines file in the
   * geojson folder: each line is longitude, latitude, longitude, latitude... Drawn thin once in close.
   */
  stateLines?: number[][];
  /** The shapes of the states a beat outlines ("outline Sirte"), by the name the beat used. */
  stateOutlines?: { name: string; polygons: number[][][][] }[];
  /** How each uploaded picture is framed in its badges, by asset id; set once, used by every badge. */
  assetFraming?: Record<string, MapAssetFraming>;
  /** The channel logo in a corner. */
  watermark?: MapWatermark;
}

export interface MapAnimation {
  /** The base map fading in. A duration of 0 shows it from the first frame. */
  intro: KeyframeTiming;
  /** The title, subtitle and source fading in. */
  text: KeyframeTiming;
}

/** The picture area: the whole frame, or a narrower old-film frame with black bars at the sides. */
/** 'tv' is a rounded old-television window on black, smaller than the frame, with a thin cream-gold border. */
export type VintageAspect = 'full' | '4:3' | '1.37:1' | 'tv';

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

/** The old-television window: its size and place, border, screen curve and how it arrives and leaves. */
export interface VintageTvFrame {
  /** Window height as a share of the frame height. */
  height: number;
  /** Window width over height. */
  ratio: number;
  /** Shift from the centre as a share of the frame width (negative is left). */
  offsetX: number;
  borderColor: string;
  borderWidth: number;
  /** A gentle bulge of the screen and darker corners, 0 to 1. */
  curvature: number;
  /** Arrives with a short flicker up from black, or a plain fade. */
  transitionIn: 'flicker' | 'fade';
  /** Leaves with a quick roll and flicker, or a plain fade. */
  transitionOut: 'roll' | 'fade';
}

/** A thin rounded box drawn on over a person or detail the narration names, then faded. */
export interface VintageFocusBox {
  enabled: boolean;
  /** Box position and size as shares of the picture (0–1). */
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  startFrame: number;
  /** Frames the box takes to draw on. */
  drawFrames: number;
  /** Frame it fades on, or null to keep it. */
  endFrame: number | null;
}

/** A short source label in the lower-left corner, shown on first use of a clip. */
export interface VintageSourceLabel {
  text: string;
  startFrame: number;
  /** How long it stays, in frames; null keeps it. */
  holdFrames: number | null;
}

/** The channel logo over the black surround. */
export interface VintageWatermark {
  enabled: boolean;
  /** Pins one upload; null uses an upload named logo__<anything>. */
  assetId: string | null;
  /** Width as a share of the frame width. */
  width: number;
  opacity: number;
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
  /** With "show all": fill the space around the picture with a blurred copy of it, or leave it black. */
  fillBehind: 'black' | 'blur';
  look: VintageLook;
  text: VintageText;
  /** Used when the frame is the old-television window. */
  tv?: VintageTvFrame;
  focusBox?: VintageFocusBox;
  sourceLabel?: VintageSourceLabel;
  watermark?: VintageWatermark;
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

/* ------------------------------------------------------------------ */
/* Motion Graphics                                                      */
/* ------------------------------------------------------------------ */

export type MotionElementKind =
  | 'image'
  | 'text'
  | 'stat'
  | 'meter'
  | 'flag'
  | 'pulse'
  | 'arrow'
  | 'flow'
  | 'line'
  | 'shape'
  | 'country'
  | 'compare'
  | 'hexagon'
  | 'branches'
  | 'person'
  | 'chain'
  | 'node'
  | 'wire'
  | 'tray'
  | 'grid'
  | 'stack'
  | 'balance'
  | 'parallax';

/**
 * How text is dressed: plain words, a bold heading, an orange tag, a label
 * with a rule under it, a white caption box with a title and body, or a big
 * accent-coloured number.
 */
/**
 * How a piece of text is set. The first six are the original styles; the rest
 * are the Marginal Notes styles: a highlighter swipe, a red-pen underline,
 * small caps with a caption, a red italic margin note, a numbered callout, a
 * ledger figure with a double rule, a red chapter kicker, a section mark (§3)
 * and a footnote.
 */
export type MotionTextStyle =
  | 'plain'
  | 'heading'
  | 'tag'
  | 'label'
  | 'caption'
  | 'number'
  | 'highlight'
  | 'underline'
  | 'smallcaps'
  | 'note'
  | 'callout'
  | 'ledger'
  | 'kicker'
  | 'section'
  | 'footnote'
  | 'box'
  | 'mono'
  | 'lower'
  | 'dateline'
  /** The year being talked about, on a dark plate in the top right corner ("year 1969"). */
  | 'year'
  /** A short statement on a dark card high in the frame ("card "42 Years""); "danger" edges it in red. */
  | 'card';

export type MotionFont = 'sans' | 'serif' | 'condensed' | 'mono';

export type MotionEnter =
  | 'none'
  | 'fade'
  | 'rise'
  | 'drop'
  | 'from-left'
  | 'from-right'
  | 'pop'
  | 'zoom'
  | 'wipe'
  | 'draw'
  | 'type'
  | 'blur';

export type MotionExit = 'none' | 'fade' | 'sink' | 'to-left' | 'to-right' | 'shrink' | 'blur';

/** Movement while on screen: none, a gentle float, a soft pulse, or a slow push-in. */
export type MotionLoop = 'none' | 'float' | 'pulse' | 'drift';

export type MotionAnchorSide = 'auto' | 'center' | 'top' | 'bottom' | 'left' | 'right';

/**
 * bold/thin/dashed are the original strokes. editorial: a dot at the start, a
 * thin curve and a small solid head. pen: a tapered red-pen stroke with an
 * open hooked head. route: a dashed path with a token travelling along it.
 * brace: a curly bracket from one end to the other, for grouping.
 */
export type MotionArrowStyle = 'bold' | 'thin' | 'dashed' | 'editorial' | 'pen' | 'route' | 'brace' | 'rail';

/**
 * One entry in a branch tree or a chain of statements. An entry filled in later
 * shows its placeholder faded until then; ticks and strike-throughs land at their own times.
 */
export interface MotionItem {
  text: string;
  /** Faded text shown until the entry is filled in (e.g. "Condition 2"). */
  placeholder: string;
  /** Seconds the real text replaces the placeholder; null shows it from the start. */
  revealAt: number | null;
  /** Seconds a tick appears beside it. */
  checkAt: number | null;
  /** Seconds a red highlighter strikes it through. */
  strikeAt: number | null;
}

/** pen-circle is a hand-drawn ring that draws itself around something. */
export type MotionShape = 'disc' | 'ring' | 'rect' | 'rounded' | 'pen-circle';

/** A horizontal progress bar, or a ring gauge that fills clockwise. */
export type MotionMeterStyle = 'bar' | 'ring';

/** A plain rectangle flag, or a round badge. */
export type MotionFlagShape = 'rect' | 'round';

/** An expanding ring, a beacon of several rings, or a soft glow. */
export type MotionPulseStyle = 'ring' | 'beacon' | 'glow';

/** One end of an arrow, flow or line: an element's edge, or a fixed point in the frame. */
export interface MotionAnchor {
  elementId: string | null;
  side: MotionAnchorSide;
  /** Used when no element is chosen (frame pixels), and as a nudge from the element's edge otherwise. */
  x: number;
  y: number;
}

/**
 * One thing on screen. Every kind shares placement and timing; the rest of
 * the fields are used by the kinds that need them and ignored by the others.
 */
export interface MotionElement {
  id: string;
  /** The name beats refer to, e.g. "factory". */
  name: string;
  kind: MotionElementKind;
  enabled: boolean;
  /** Centre of the element, in frame pixels. */
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  /** Seconds, matching the narration. */
  enter: MotionEnter;
  enterAt: number;
  enterDuration: number;
  exit: MotionExit;
  exitAt: number | null;
  exitDuration: number;
  easing: EasingName;
  loop: MotionLoop;
  loopAmount: number;

  /* image */
  assetId: string | null;
  fit: 'contain' | 'cover';
  /** Multiply the picture onto the background so white paper behind a sketch disappears. */
  blendWhite: boolean;
  /** 0 keeps colour, 1 is black and white. */
  grayscale: number;
  cornerRadius: number;
  shadow: boolean;
  /** A soft accent-coloured circle behind the element. */
  disc: boolean;
  discColor: string | null;
  discScale: number;

  /* text and stat */
  text: string;
  subtext: string;
  note: string;
  textStyle: MotionTextStyle;
  font: MotionFont;
  fontSize: number;
  fontWeight: number;
  color: string | null;
  fill: string | null;
  align: 'left' | 'center' | 'right';
  uppercase: boolean;
  letterSpacing: number;
  /** Count any number in the text up from zero as it enters. */
  countUp: boolean;
  iconAssetId: string | null;

  /* arrow, flow and line */
  from: MotionAnchor;
  to: MotionAnchor;
  /** Flow: where each ribbon starts. */
  sources: MotionAnchor[];
  /** How much an arrow bends, -1 to 1. */
  curve: number;
  arrowStyle: MotionArrowStyle;
  strokeWidth: number;
  strokeColor: string | null;
  head: boolean;
  /** How much flow ribbons weave, 0 to 1. */
  waviness: number;
  dotStart: boolean;
  dotEnd: boolean;

  /* shape */
  shape: MotionShape;
  /** Blur of a shape's edge, in pixels. */
  softness: number;

  /* meter */
  /** A horizontal bar or a ring gauge. */
  meterStyle: MotionMeterStyle;
  /** The value shown and filled; it counts up from zero as the element enters. */
  value: number;
  valueMax: number;
  valuePrefix: string;
  valueSuffix: string;
  valueDecimals: number;
  /** Split a bar into this many blocks; 0 draws one smooth bar. */
  segments: number;
  /** The unfilled part of a bar or ring; null uses a faint palette tint. */
  trackColor: string | null;
  showValue: boolean;

  /* flag */
  /** ISO2 code of a country in the built-in flag set. */
  flagCode: string;
  flagShape: MotionFlagShape;
  /** Hang the flag from a pole. */
  flagPole: boolean;

  /* pulse */
  /** A ring, a beacon of rings, or a soft glow for tense moments. */
  pulseStyle: MotionPulseStyle;
  pulseColor: string | null;
  /** Cycles per second. */
  pulseSpeed: number;
  /** How far the emphasis grows: 1 is gentle, 2.5 is urgent. */
  pulseIntensity: number;
  /** The element to pulse around; null uses this element's own box. */
  pulseTarget: string | null;

  /* clean explainer pieces (all optional, so older projects open unchanged) */
  /** Branch tree and chain entries. */
  items?: MotionItem[];
  /** Country shape: the country's id or name in the map data. */
  countryId?: string;
  /** "compare Libya "679,362 SQ MI" vs Alaska "665,384 SQ MI"": shapes side by side at their true sizes. */
  compareItems?: { name: string; size: string; countryId?: string; polygons?: number[][][][] }[];
  /** A big hexagon photo's width in pixels ("hexagon"). */
  hexSize?: number;
  /** Two hexagons side by side ("hexagon" with two pictures): each photo and its name; the second comes in `delay` seconds after the first. */
  hexItems?: { assetId: string | null; label: string; delay: number; note?: string; noteAt?: number }[];
  /** "split": a country and a company's logo side by side, each filled to its share (50% / 50%), which may move later. */
  /** "cutoff": a row of icons over the blurred shot, each named under it and crossed out in red at its time. */
  hexIcons?: { icon: string; label: string; at: number | null; note?: string }[];
  /** "icons": the row's icons come in one by one at their own seconds and are never crossed out. */
  hexIconsAppear?: boolean;
  /** "chapter": a chapter card, the note above in small light capitals and the text under it large and heavy. */
  hexChapter?: boolean;
  /** How hard the shot behind a chapter card is blurred, in pixels (28 unless the beat says `blur N`). */
  hexBlur?: number;
  hexSplit?: { countryId: string; label: string; share: number; assetId: string | null; otherLabel: string; to?: number | null; at?: number | null };
  /**
   * "hierarchy": a party or organisation drawn as rows of small postcards joined by thin lines, over the blurred
   * shot. Cards named in `suspects` (row, card, from 1) get a green border at `suspectAt` and flip to new members
   * at `replaceAt`; at `cellsAt` the rows under the top break up into separate cells of five whose lines upward
   * fade out, so no member can see who is above them.
   */
  hexTree?: {
    title: string;
    rows: number[];
    labels: string[];
    pictures: (string | null)[];
    top?: string;
    suspects: [number, number][];
    suspectAt: number | null;
    replaceAt: number | null;
    cellsAt: number | null;
    cells: number;
    cellsLabel?: string;
    /** A name under each card, in reading order ("" for none); `fresh` names the new members after the flip. */
    names?: string[];
    fresh?: string;
  };
  /**
   * A hall seen from above over the blurred, darkened shot: a stage at the top (with an optional small postcard on
   * it) and curved rows of seats. At each of `calls` (seconds from the line's start) one seat turns red and walks out
   * down the nearest aisle, leaving an empty seat; from `dreadAt` every seat still filled pulses a faint red.
   */
  /**
   * A crowd counted out over the blurred, darkened shot: `total` small figures on the left; at `outAt` the `out`
   * of them turn grey and walk across into a group on the right; at `redAt` the first `red` of that group turn
   * red; at `greenAt` `green` of those left behind turn green; at `fallAt` the red ones tip forward and fade.
   * Each group has its line of words under it, replaced as the story moves on.
   */
  hexTally?: { title: string; total: number; totalLabel?: string; out: number; outLabel?: string; outAt: number | null; red: number; redLabel?: string; redAt: number | null; green: number; greenLabel?: string; greenAt: number | null; fallAt: number | null };
  hexHall?: { title: string; note?: string; seats: number; picture: string | null; calls: number[]; dreadAt: number | null; camera?: boolean };
  /** A line under a single hexagon's name ("AGE 27"). */
  hexNote?: string;
  /** The name under the postcard is set in red (a WANTED notice). */
  hexRed?: boolean;
  /** Titles listed under a single postcard's name, each coming in at its own second ("PRESIDENT OF THE REPUBLIC" at 2.7s). */
  hexTitles?: { text: string; at: number }[];
  /** A rank crossed out and replaced under the hexagon: the old one is struck through `at` seconds in, the new one written under it. */
  hexRank?: { from: string; to: string; at: number };
  /** Seconds a red pen X is drawn across the element. */
  crossAt?: number | null;
  /** Seconds the element fades back to grey, once the story has moved past it. */
  dimAt?: number | null;
  /** A rail connector carries a small document with this title along it. */
  carry?: string;
  /** Grid: how many tiles; stack: how many layers of bundles. */
  count?: number;
  /** Wire and tray: the symbol printed on each coin ($, €, ¥…); empty draws a plain coin. */
  token?: string;
  /** Wire: coins sent along it (back runs from the far end to the near end). */
  sends?: MotionSend[];
  /** Wire: pixels it sits to one side of the straight line, so two can run side by side. */
  lane?: number;
  /** A small badge (a document, by default) stuck on the corner, or on every tile of a grid. */
  stampAt?: number | null;
  stampUntil?: number | null;
  stampIcon?: string;
  /** Node: a ring that sweeps round it to single it out. */
  spotAt?: number | null;
  /** Stack: layers lifted off the top (drawn as pale ghosts) and when. */
  taken?: number;
  takenAt?: number | null;
  /** Stack: slides in from this element's place (the stack it was taken from). */
  fromId?: string | null;
  /* balance scale */
  /** Balance: the drawing or photo resting in the left and right pans (asset ids). */
  panLeft?: string | null;
  panRight?: string | null;
  /** Balance: seconds both pans fill; null fills them with the scale. */
  pansLoadAt?: number | null;
  /** Balance: degrees the beam tips at rest; positive drops the right pan. */
  tip?: number;
  /** Balance: seconds the tip begins; null never tips. */
  tipAt?: number | null;
  /** Balance: seconds the tip takes. */
  tipSeconds?: number;
  /** Balance: a pan that swaps its drawing part-way through (which side). */
  panSwapSide?: 'left' | 'right' | null;
  /** Balance: the drawing that was in that pan before the swap (asset id). */
  panSwapFrom?: string | null;
  /** Balance: seconds the swap begins; null never swaps. */
  panSwapAt?: number | null;
  /** Balance: seconds the swap takes. */
  panSwapSeconds?: number;
  /** Parallax: a photo split into layers that the camera drifts through. */
  parallax?: MotionParallax;
  /** One of the five font pairs, for this element only (set by a "fonts" beat). */
  fontPair?: string;
  /** One face for every role of this element ("| font bebas"). */
  fontFace?: string;
  /** "portion": the object fills from the bottom up to this share (0 to 1)… */
  level?: number;
  /** …starting at this second… */
  levelAt?: number | null;
  /** …from this share, when a later "portion" line moves an object already filled (0.5 → 0.55). */
  levelFrom?: number | null;
  /** …with this figure riding the fill line ("72%", "7 in 10"). */
  levelLabel?: string;
  /** Stays fixed on screen while the camera moves (the corner note). */
  pinned?: boolean;
  /** Photo card: the photo's height as a share of its width (taken from the picture itself). */
  photoAspect?: number;
  /** Making room on screen ("push back", "push up", "slide left"): each eases in over about a second. */
  moves?: MotionMove[];
}

/** One "make room" move: where the element goes on screen, how much smaller, how far it fades. */
export interface MotionMove {
  at: number;
  /** Shift on screen, in pixels of the frame. */
  dx: number;
  dy: number;
  /** Size afterwards, as a share of its size before. */
  scale: number;
  /** Opacity afterwards, as a share of before. */
  fade: number;
  /** Soft focus added, in pixels (pushed-back things go a little out of focus). */
  blur: number;
}

/** One picture in a parallax shot, back to front. */
export interface MotionParallaxLayer {
  assetId: string | null;
  /** The picture's name, kept so a missing upload can still be named on screen. */
  name: string;
  /** How far it moves with the camera: about 0.3 for the far background, 1 for the subject, 1.6+ for the foreground. */
  depth: number;
  /** Cut-outs: where across the frame (0 left … 1 right) and how tall (part of the frame height). */
  x: number;
  height: number;
  /** The first layer fills the frame; later layers are cut-outs standing on the bottom edge. */
  fill: boolean;
  /** Video clips only: where in the clip the shot starts, in seconds ("from 0:12"). */
  from?: number;
  /** Video clips only: playback speed, 1 is real time ("speed 0.5" for slow motion). */
  speed?: number;
}

/** A 2.5D shot: layers, a slow camera move through them, and the film finish on top. */
export interface MotionParallax {
  layers: MotionParallaxLayer[];
  /**
   * "separate": cut-outs float at their own depth and slide against the background (the old 2.5D look).
   * By default a cut-out is fixed on its background and the two move as one picture.
   */
  separate?: boolean;
  /** "backdrop": the picture eases soft and darker a moment after it opens, so words set over it stand out. */
  backdrop?: boolean;
  /** push-in, pull-out, pan-left, pan-right, rise, sink, orbit or drift. */
  move: string;
  /** How far the move goes (1 is the house amount). */
  strength: number;
  /** film, bw, sepia, warm, cold or none. */
  grade: string;
  /** Big words floating between the background and the subject. */
  title: string;
  /** A small line in the lower left. */
  caption: string;
  grain: boolean;
  dust: boolean;
  shake: boolean;
  leak: boolean;
  fog: boolean;
  /** How this shot arrives from the one before it (a shot beat). */
  transition?: MotionTransition;
  /** How it leaves, set by the shot after it. */
  outro?: MotionTransition;
  /** Where the camera pushes towards, as parts of the frame (0.5, 0.5 is the middle). */
  focusX?: number;
  focusY?: number;
  /** Not a plain shot: a split screen, a collage grid, a picture-in-picture inset, or letterbox bars. */
  layout?: 'split' | 'grid' | 'inset' | 'letterbox' | 'map' | 'chart' | 'timeline' | 'article' | 'vintage' | 'matchcut';
  /** Article shots: the source's own words set on a tilted page. */
  article?: MotionArticle;
  /**
   * Map, chart, timeline, vintage and match cut shots: the whole scene, built from the beats in the edit
   * look (vintage and match cut were their own pages; now a beat line drives them).
   */
  scene?: MapProject | ChartProject | TimelineProject | VintageProject | MatchCutProject;
  /** Split screens: stacked top and bottom instead of side by side. */
  rows?: boolean;
  /** Insets: which corner, and whether a larger one. */
  side?: 'left' | 'right';
  top?: boolean;
  big?: boolean;
  /** Split screens and collages: seconds between one panel coming in and the next. */
  stagger?: number;
  /** Letterbox: the frame shape the bars close to (2.39 is scope). */
  bars?: number;
  /** Starts soft and pulls into focus. */
  pull?: boolean;
  /** Goes soft before it ends. */
  defocus?: boolean;
  /** "censor": the picture stays heavily blurred the whole time (violence or blood is never shown sharp). */
  censor?: boolean | 'light';
  /** A soft band of light passes across once. */
  sweep?: boolean;
}

/**
 * A newspaper, journal or report quoted on screen: its source, headline and byline over the
 * paragraphs, on a page tilted one way that drifts slowly the same way, with green highlights
 * sweeping over the words in context. Times are seconds from the start of the shot.
 */
export interface MotionArticle {
  source: string;
  headline: string;
  byline: string;
  date: string;
  section: string;
  tilt: 'up' | 'down' | 'left' | 'right' | 'flat';
  /** A cream newsprint page with dark ink, instead of off-white words on black. */
  paper: boolean;
  paragraphs: { at: number; text: string }[];
  highlights: { at: number; phrase: string }[];
}

/** A cut between shots: cut, dissolve, dip, whip, push, slide, zoom, flash, burn or glide. */
export interface MotionTransition {
  kind: string;
  seconds: number;
  /** For whips, pushes, slides and glides: which way the picture travels. */
  direction: 'left' | 'right' | 'up' | 'down';
}

/** Coins sent along a wire. */
export interface MotionSend {
  at: number;
  count: number;
  back: boolean;
  /** Keep sending for as long as the wire is on screen. */
  steady: boolean;
}

export interface MotionCameraKey {
  id: string;
  at: number;
  /** The point at the centre of the frame, in frame pixels. */
  x: number;
  y: number;
  zoom: number;
}

export interface MotionPalette {
  accent: string;
  ink: string;
  muted: string;
  /** Text on tags and accent fills. */
  onAccent: string;
  /** Fill of caption boxes and stat cards. */
  card: string;
  /** Highlighter swipes, and the bright fill in built-in icons. */
  highlight: string;
  /** Red-pen marks: underlines, margin notes, pen arrows, circles, section marks. */
  pen: string;
  /** "clean" draws icons as flat tonal shapes with fine lines, in the deep, tone and pale blues below. */
  look?: 'notes' | 'clean' | 'edit';
  /** Darkest tone: icon lines and shading. */
  deep?: string;
  /** Middle tone: icon bodies. */
  tone?: string;
  /** Lightest tone: icon faces and windows. */
  pale?: string;
  /** Ticks. */
  good?: string;
  /** Yellow highlighter behind words that need attention ("*words*" in a beat). */
  marker?: string;
  /** Red for heavy words: shocking, dangerous, anxious ("!!words!!" in a beat). */
  alarm?: string;
}

export interface MotionEcho {
  /** A faded, blurred, enlarged copy of the scene behind it, as in documentary explainers. */
  enabled: boolean;
  opacity: number;
  blur: number;
  scale: number;
}

export interface MotionContent {
  elements: MotionElement[];
  camera: MotionCameraKey[];
  cameraEasing: EasingName;
  /** A slow push-in across the whole clip, 0 (none) to 0.2. */
  drift: number;
  echo: MotionEcho;
  palette: MotionPalette;
  /** The beats last typed in the Story box. */
  story: string;
  /** Entrance and length a beat gets when it does not say. */
  storyEnter: MotionEnter;
  storyEnterSeconds: number;
}

export interface MotionAnimation {
  /** Seconds to fade up from the background at the start, and down at the end. */
  fadeIn: number;
  fadeOut: number;
}

export interface MotionProject extends ProjectCommon {
  compositionType: 'motion';
  content: MotionContent;
  animation: MotionAnimation;
}

/* ------------------------------------------------------------------ */
/* Clean Screenshot                                                     */
/* ------------------------------------------------------------------ */

export interface ScreenshotClean {
  /** Detect the background colour from the image's edges, or use the picked colour. */
  autoDetect: boolean;
  backgroundColor: string;
  /** How far a colour can be from the background and still turn white, 0 to 100. */
  tolerance: number;
  /** A soft blend over this much further distance, so letter edges stay smooth, 0 to 100. */
  feather: number;
  /** Also whiten any very light pixel, whatever its colour (pale panels and boxes). */
  whitenLight: boolean;
  lightThreshold: number;
  /** Darken the remaining text towards black, 0 to 1. */
  darkenText: number;
  /** Remove all colour from what remains. */
  grayscale: boolean;
}

export interface ScreenshotContent {
  /** The original screenshot. */
  sourceAssetId: string | null;
  /** The whitened result, regenerated whenever the settings change. */
  cleanedAssetId: string | null;
  clean: ScreenshotClean;
  /** How the cleaned page sits in the frame. */
  fit: 'contain' | 'cover' | 'width';
  padding: number;
  /** A soft shadow under the page so it reads as paper on the background. */
  shadow: boolean;
  /** Fill the whole frame with white, or sit the page on the shared background. */
  whiteFrame: boolean;
  zoomStart: number;
  zoomEnd: number;
  focusX: number;
  focusY: number;
}

export interface ScreenshotAnimation {
  fadeIn: number;
  fadeOut: number;
}

export interface ScreenshotProject extends ProjectCommon {
  compositionType: 'screenshot';
  content: ScreenshotContent;
  animation: ScreenshotAnimation;
}


/* ------------------------------------------------------------------ */
/* Match Cut                                                            */
/* ------------------------------------------------------------------ */

/** One side of the cut: a still or a video, and the point in it that matches the other shot. */
export interface MatchCutShot {
  kind: 'image' | 'video';
  assetId: string | null;
  /** Video only: the source length in seconds, read on import. */
  videoDuration: number | null;
  /** Video only: where in the source this shot starts, in seconds. */
  trimStart: number;
  fit: 'cover' | 'contain';
  /** The matching point, as a fraction of the picture across (0 left, 1 right). */
  anchorX: number;
  /** The matching point, as a fraction of the picture down (0 top, 1 bottom). */
  anchorY: number;
  /** How big the matching thing is, as a fraction of the frame height. The two shots are scaled so these meet at the cut. */
  anchorSize: number;
  /** Turn the shot so the matching shapes line up, in degrees. */
  rotation: number;
  /** A slow drift while the shot is held: 1 is still, above 1 pushes in. */
  drift: number;
}

/**
 * How the first shot hands over to the second:
 * - zoom: punch into the matching point, land on the same point in the next shot
 * - whip: a fast pan that smears across the frame
 * - spin: zoom with a turn
 * - iris: the next shot opens from the matching shape outwards
 * - dissolve: both shots lined up on the matching point and cross-faded
 */
export type MatchCutStyle = 'zoom' | 'whip' | 'spin' | 'iris' | 'dissolve';

/** The speed ramp across the transition. */
export type MatchCutRamp = 'slow-fast' | 'fast-slow' | 'slow-fast-slow' | 'even';

export type MatchCutDirection = 'left' | 'right' | 'up' | 'down';

export type MatchCutTexture = 'none' | 'paper' | 'dust' | 'dots';

export interface MatchCutTransition {
  style: MatchCutStyle;
  /** When the cut lands, in seconds from the start of the clip. */
  cutAt: number;
  /** How long the move lasts, in seconds (half before the cut, half after for an even ramp). */
  duration: number;
  ramp: MatchCutRamp;
  /** How hard the ramp bites: 1 is gentle, 5 is a snap. */
  rampStrength: number;
  /** How hard the move pushes: the zoom factor at the cut, or for a whip how long the smear is. */
  intensity: number;
  direction: MatchCutDirection;
  /** Spin only: degrees turned through the cut. */
  spinDegrees: number;
}

export interface MatchCutFinish {
  /** The preset last applied, or 'custom' once anything is edited. */
  presetId: string;
  /** Motion blur that follows the speed of the move, 0 to 1. */
  motionBlur: number;
  /** A flash of light on the cut, 0 to 1. */
  flash: number;
  flashColor: string;
  /** Red and blue fringes pulling apart at speed, 0 to 1. */
  chromatic: number;
  grain: number;
  /** Grain size, 0.5 (fine) to 3 (coarse). */
  grainSize: number;
  texture: MatchCutTexture;
  textureAmount: number;
  vignette: number;
  /** A warm wash of light sweeping through the cut, 0 to 1. */
  lightLeak: number;
  lightLeakColor: string;
  /** A short camera shake as the cut lands, 0 to 1. */
  shake: number;
}


/** A match cut between two shots, or a word match cut: one word held still while the text around it changes. */
export type MatchCutMode = 'shots' | 'words';

/** How the held word is marked: a highlighter swipe, a box around it, a thick underline, or just its colour. */
export type WordHighlightStyle = 'marker' | 'box' | 'underline' | 'colour';

/** The page the text sits on for each card: always the set colour, or a varied mix of paper tones. */
export type WordPageTone = 'fixed' | 'mixed' | 'dark';

export interface MatchCutWords {
  /** The word (or short phrase) that stays fixed in the centre of every card. */
  word: string;
  highlightStyle: WordHighlightStyle;
  highlightColor: string;
  /** The held word's own colour (for the colour style this is the highlight). */
  wordColor: string;
  textColor: string;
  pageColor: string;
  pageTone: WordPageTone;
  /** Size of the held word, in pixels. */
  wordSize: number;
  /** Size of the surrounding text compared with the word, 0.3 to 1.2. */
  textScale: number;
  /** How many cards (cuts) the sequence runs through. */
  cards: number;
  /** Seconds the cutting sequence lasts; the last card holds to the end of the clip. */
  sequenceSeconds: number;
  /** Change the font from card to card. */
  mixFonts: boolean;
  /** Keep the held word in one font even when the surrounding text changes font. */
  lockWordFont: boolean;
  /** How much each card differs (tilt, size, line spacing, paper), 0 to 1. */
  variation: number;
  /** A slow push in on the word while each card is up, 1 is still. */
  push: number;
  /** Where the surrounding text comes from: generated filler, or lines you paste in. */
  source: 'random' | 'custom';
  /** Your own text (sentences or headlines) used around the word when the source is custom. */
  customText: string;
  /** Words on the same subject (comma separated) that the generated sentences talk about. Empty uses general economics. */
  relatedWords: string;
  /** How soft the text around the word goes, in pixels of blur (0 keeps everything sharp). */
  blur: number;
  /** What stays sharp: a spot around the word, or the word's whole line. */
  focusShape: 'spot' | 'line';
  /** How big the sharp area is, 0 (just the word) to 1 (most of the frame). */
  focusSize: number;
  /** How gradually sharp turns to soft, 0 (a hard edge) to 1 (very gradual). */
  focusSoftness: number;
  /** An extra burst of blur over everything on each cut, 0 to 1. */
  cutBlur: number;
  /** How hand-drawn the highlight looks: 0 is a clean edge, 1 a rough, wobbly pen line. */
  roughness: number;
  /** Redraw the highlight's rough edge a few times a second, like hand-drawn animation. */
  boil: boolean;
  /** Change it to reshuffle the random text, fonts and tilts. */
  seed: number;
}

export interface MatchCutContent {
  mode: MatchCutMode;
  words: MatchCutWords;
  shotA: MatchCutShot;
  shotB: MatchCutShot;
  transition: MatchCutTransition;
  finish: MatchCutFinish;
}

export interface MatchCutAnimation {
  /** Seconds fading up at the start. */
  fadeIn: number;
  /** Seconds fading down at the end. */
  fadeOut: number;
}

export interface MatchCutProject extends ProjectCommon {
  compositionType: 'matchcut';
  content: MatchCutContent;
  animation: MatchCutAnimation;
}

export type Project =
  | MotionProject
  | MatchCutProject
  | ScreenshotProject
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
  motion: 'Edit Studio',
  screenshot: 'Clean Screenshot Studio',
  matchcut: 'Match Cut Studio',
};

export const MODULE_PHASE: Record<CompositionType, number> = {
  chart: 2,
  'text-card': 3,
  picture: 4,
  article: 5,
  timeline: 7,
  map: 8,
  vintage: 9,
  motion: 10,
  screenshot: 10,
  matchcut: 11,
};
