import { z } from 'zod';
import { DEFAULT_BACKGROUND } from './types';
import { HIGHLIGHT_DEFAULT_OPACITY } from './highlight';
import { DEFAULT_TIMELINE_POSTER, TIMELINE_SPEED_DEFAULT, TIMELINE_SPEED_MAX, TIMELINE_SPEED_MIN } from './timeline/timeline';
import {
  MAP_STAGGER_MAX,
  MAP_ZOOM_MAX,
  MAP_ZOOM_MIN,
  defaultChoropleth,
  defaultLabelStyle,
  defaultMapAnimation,
  defaultMapCamera,
  defaultMapStory,
  defaultMapStyle,
  defaultMapText,
} from './map/defaults';
import {
  defaultVintageAnimation,
  defaultVintageContent,
  defaultVintageText,
  defaultVintageTvFrame,
  defaultVintageFocusBox,
  defaultVintageSourceLabel,
  defaultVintageWatermark,
  VINTAGE_PLAYBACK_MAX,
  VINTAGE_PLAYBACK_MIN,
} from './vintage/defaults';
import { defaultVintageLook } from './vintage/presets';
import { defaultMapWatermark } from './map/badges';
import { defaultTextCounter } from './text/counter';
import { defaultChartLook } from './chart/look';
import { MOTION_ELEMENT_DEFAULTS, defaultMotionContent } from './motion/defaults';
import { defaultScreenshotContent } from './screenshot/clean';
import { defaultMatchCutContent, defaultMatchCutShot, defaultMatchCutWords } from './matchcut/defaults';
import type { ChartContent, Project } from './types';

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Expected a #rrggbb colour.');

export const canvasSchema = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  fps: z.number().int().positive(),
  durationInFrames: z.number().int().positive(),
});

export const easingNameSchema = z.enum([
  'linear',
  'ease-in',
  'ease-out',
  'ease-in-out',
  'ease-out-cubic',
  'ease-in-out-cubic',
  'steady',
]);

export const keyframeTimingSchema = z.object({
  startFrame: z.number().int().min(0),
  // 0 means "already there on its first frame" (a map that opens close lights its first country at once).
  durationInFrames: z.number().int().min(0),
  easing: easingNameSchema,
});

export const animationSchema = z.object({
  entrance: keyframeTimingSchema,
  reveal: keyframeTimingSchema,
  emphasis: keyframeTimingSchema,
  holdFrames: z.number().int().min(0),
});

export const textAnimationPresetSchema = z.enum([
  'fade-in',
  'slide-in',
  'mask-reveal',
  'line-by-line',
  'word-by-word',
  'typewriter',
  'highlight-bar',
  'counter-tag',
]);

const counterDefaults = defaultTextCounter();

export const textCounterSchema = z.object({
  useTitle: z.boolean().default(counterDefaults.useTitle),
  to: z.number().finite().default(counterDefaults.to),
  prefix: z.string().max(12).default(counterDefaults.prefix),
  suffix: z.string().max(12).default(counterDefaults.suffix),
  decimals: z.number().int().min(0).max(6).default(counterDefaults.decimals),
  from: z.number().finite().default(counterDefaults.from),
  separator: z.enum(['comma', 'dot', 'space', 'none']).default(counterDefaults.separator),
  scramble: z.boolean().default(counterDefaults.scramble),
  keepCounting: z.boolean().default(counterDefaults.keepCounting),
  perSecond: z.number().finite().default(counterDefaults.perSecond),
  entrance: z.enum(['pop', 'slide-up', 'drop', 'fade', 'none']).default(counterDefaults.entrance),
  entranceFrames: z.number().int().min(0).default(counterDefaults.entranceFrames),
  x: z.number().min(0).max(1).default(counterDefaults.x),
  y: z.number().min(0).max(1).default(counterDefaults.y),
  fontFamily: z.string().min(1).default(counterDefaults.fontFamily),
  fontWeight: z.number().int().min(100).max(900).default(counterDefaults.fontWeight),
  fontSize: z.number().min(8).max(600).default(counterDefaults.fontSize),
  squeeze: z.number().min(0.4).max(1.2).default(counterDefaults.squeeze),
  letterSpacing: z.number().min(-20).max(60).default(counterDefaults.letterSpacing),
  textColor: hexColor.default(counterDefaults.textColor),
  tagColor: hexColor.default(counterDefaults.tagColor),
  paddingX: z.number().min(0).max(400).default(counterDefaults.paddingX),
  paddingY: z.number().min(0).max(400).default(counterDefaults.paddingY),
  fixedWidth: z.boolean().default(counterDefaults.fixedWidth),
  tilt: z.number().min(-30).max(30).default(counterDefaults.tilt),
  shadowColor: hexColor.default(counterDefaults.shadowColor),
  shadowOffsetX: z.number().min(-200).max(200).default(counterDefaults.shadowOffsetX),
  shadowOffsetY: z.number().min(-200).max(200).default(counterDefaults.shadowOffsetY),
  stipple: z.number().min(0).max(1).default(counterDefaults.stipple),
  stippleColor: hexColor.default(counterDefaults.stippleColor),
  roughness: z.number().min(0).max(1).default(counterDefaults.roughness),
  confetti: z.boolean().default(counterDefaults.confetti),
  confettiColor: hexColor.default(counterDefaults.confettiColor),
  confettiCount: z.number().int().min(0).max(2000).default(counterDefaults.confettiCount),
  confettiLength: z.number().min(1).max(200).default(counterDefaults.confettiLength),
  confettiThickness: z.number().min(0.5).max(60).default(counterDefaults.confettiThickness),
  confettiBoil: z.number().min(0).max(1).default(counterDefaults.confettiBoil),
  confettiBoilRate: z.number().min(0).max(60).default(counterDefaults.confettiBoilRate),
  seed: z.number().int().default(counterDefaults.seed),
});

export const textCardSectionAnimationSchema = z.object({
  enabled: z.boolean().default(true),
  preset: textAnimationPresetSchema,
  startFrame: z.number().int().min(0),
  durationInFrames: z.number().int().min(1),
  easing: easingNameSchema,
});

export const textCardFormSchema = z.enum([
  'title',
  'title-subtitle',
  'title-subtitle-description',
]);

export const textCardTextureSchema = z.enum(['none', 'grain', 'distressed', 'stamped']);

export const textCardRuleStyleSchema = z.enum(['accent-bar', 'accent-and-line', 'double-line']);

export const textCardSectionStyleSchema = z.object({
  fontFamily: z.string().min(1).optional(),
  fontSize: z.number().positive().optional(),
  fontWeight: z.number().int().positive().optional(),
  italic: z.boolean().optional(),
  color: hexColor.optional(),
  letterSpacing: z.number().optional(),
  textTransform: z.enum(['none', 'uppercase', 'lowercase', 'capitalize']).optional(),
  texture: textCardTextureSchema.optional(),
  textureStrength: z.number().min(0).max(100).optional(),
});

export const textCardAnimationSchema = z.object({
  preset: textAnimationPresetSchema,
  startFrame: z.number().int().min(0),
  durationInFrames: z.number().int().min(1),
  easing: easingNameSchema,
  holdFrames: z.number().int().min(0),
  scope: z.enum(['block', 'per-section']).default('block'),
  sections: z
    .record(z.string(), textCardSectionAnimationSchema.partial())
    .optional(),
  counter: textCounterSchema.default(() => defaultTextCounter()),
});

export const themeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  colors: z.object({
    background: hexColor,
    surface: hexColor,
    ink: hexColor,
    inkMuted: hexColor,
    accent: hexColor,
    border: hexColor,
    grid: hexColor,
    highlight: hexColor,
    series: z.array(hexColor).min(1),
  }),
  typography: z.object({
    display: z.string().min(1),
    body: z.string().min(1),
    mono: z.string().min(1),
    pair: z.string().optional(),
  }),
});

export const assetRefSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['image', 'document', 'pdf-page', 'data', 'font', 'video']),
  name: z.string().min(1),
  relativePath: z.string(),
  mimeType: z.string().nullable(),
  width: z.number().nullable(),
  height: z.number().nullable(),
  dataUrl: z.string().nullable().default(null),
  bytes: z.number().int().min(0).nullable().default(null),
  duration: z.number().min(0).nullable().optional(),
});

export const exportSettingsSchema = z.object({
  filename: z.string().min(1),
  outputDirectory: z.string().min(1),
  container: z.literal('mp4'),
  videoCodec: z.literal('h264'),
  pixelFormat: z.literal('yuv420p'),
  includeAudio: z.boolean(),
});

export const chartTypeSchema = z.enum(['line', 'bar', 'pie']);

export const barOrientationSchema = z.enum(['vertical', 'horizontal']);

export const chartAnnotationKindSchema = z.enum(['label', 'callout', 'marker']);

export const chartAnnotationSchema = z.object({
  id: z.string().min(1),
  kind: chartAnnotationKindSchema.default('label'),
  text: z.string().default(''),
  x: z.number().min(0).max(1).default(0.5),
  y: z.number().min(0).max(1).default(0.5),
  color: hexColor.nullable().default(null),
  opacity: z.number().min(0).max(1).default(1),
  fontSize: z.number().positive().default(28),
  fontWeight: z.number().int().positive().default(600),
  timing: keyframeTimingSchema,
  enabled: z.boolean().default(true),
});

export const chartSeriesSchema = z.object({
  name: z.string().min(1),
  values: z.array(z.number().nullable()).min(1),
});

export const chartDatasetSchema = z.object({
  categories: z.array(z.string().min(1)).min(1),
  series: z.array(chartSeriesSchema).min(1),
  unit: z.string(),
  source: z.object({
    kind: z.enum(['sample', 'pasted', 'csv']),
    label: z.string(),
  }),
});

export const pieTotalStyleSchema = z.object({
  enabled: z.boolean().default(true),
  label: z.string().default('TOTAL'),
  color: hexColor.nullable().default(null),
  labelColor: hexColor.nullable().default(null),
  fontFamily: z.string().default(''),
  fontSize: z.number().positive().default(96),
  fontWeight: z.number().int().positive().default(800),
  labelSize: z.number().positive().default(30),
  labelWeight: z.number().int().positive().default(600),
});

const chartLookDefaults = defaultChartLook();

export const chartLookSchema = z.object({
  paletteId: z.string().default(chartLookDefaults.paletteId),
  colors: z.array(hexColor).min(1).default(() => [...chartLookDefaults.colors]),
  colorBy: z.enum(['auto', 'series', 'category']).default(chartLookDefaults.colorBy),
  accentColor: hexColor.default(chartLookDefaults.accentColor),
  accentTag: z.boolean().default(chartLookDefaults.accentTag),
  lineWidth: z.number().min(1).max(30).default(chartLookDefaults.lineWidth),
  endLabelNames: z.boolean().default(chartLookDefaults.endLabelNames),
  verticalGridlines: z.boolean().default(chartLookDefaults.verticalGridlines),
  lineStyle: z.enum(['labelled', 'classic']).optional(),
  barRadius: z.number().min(0).max(60).default(chartLookDefaults.barRadius),
  sliceGap: z.number().min(0).max(30).default(chartLookDefaults.sliceGap),
});

export const chartMomentSchema = z.object({
  id: z.string().min(1),
  enabled: z.boolean().default(true),
  kind: z.enum(['circle', 'arrow', 'highlight', 'period']).default('circle'),
  category: z.string(),
  categoryEnd: z.string().nullable().default(null),
  series: z.string().nullable().default(null),
  text: z.string().default(''),
  at: z.number().min(0),
  until: z.number().min(0).nullable().default(null),
  drawSeconds: z.number().min(0).max(20).default(0.7),
  fadeSeconds: z.number().min(0).max(20).default(0.5),
  dimOthers: z.number().min(0).max(1).default(0.6),
  zoom: z.number().min(1).max(4).default(1),
  color: hexColor.nullable().default(null),
  labelSide: z.enum(['auto', 'above', 'below', 'left', 'right']).default('auto'),
});

export const chartContentSchema = z.object({
  chartType: chartTypeSchema,
  barOrientation: barOrientationSchema.default('vertical'),
  title: z.string(),
  subtitle: z.string(),
  dataset: chartDatasetSchema,
  xAxisLabel: z.string(),
  showGridlines: z.boolean(),
  areaStyle: z.enum(['none', 'area', 'stacked-area']).default('none'),
  showMarkers: z.boolean(),
  showEndLabels: z.boolean(),
  showSource: z.boolean().default(true),
  sourceText: z.string().default(''),
  highlightCategory: z.string().nullable(),
  callout: z
    .object({
      category: z.string().min(1),
      text: z.string(),
    })
    .nullable(),
  annotations: z.array(chartAnnotationSchema).default([]),
  pieTotal: pieTotalStyleSchema.default({
    enabled: true,
    label: 'TOTAL',
    color: null,
    labelColor: null,
    fontFamily: '',
    fontSize: 96,
    fontWeight: 800,
    labelSize: 30,
    labelWeight: 600,
  }),
  rawInput: z.string(),
  look: chartLookSchema.default(() => defaultChartLook()),
  moments: z.array(chartMomentSchema).default([]),
});

export const textCardContentSchema = z.object({
  title: z.string(),
  body: z.string(),
  subtitle: z.string(),
  footnote: z.string(),
  emphasizedPhrases: z.array(z.string()),
});

export const textCardLayoutSchema = z.object({
  fontFamily: z.string().min(1),
  fontSize: z.number().positive(),
  fontWeight: z.number().int().positive(),
  textAlign: z.enum(['left', 'center', 'right']),
  lineHeight: z.number().positive(),
  letterSpacing: z.number(),
  maxWidth: z.number().positive(),
  offsetX: z.number(),
  offsetY: z.number(),
  background: hexColor,
  accentColor: hexColor,
  showRules: z.boolean(),
  cardForm: textCardFormSchema.default('title-subtitle-description'),
  ruleStyle: textCardRuleStyleSchema.default('accent-and-line'),
  highlightOpacity: z.number().min(0).max(1).default(HIGHLIGHT_DEFAULT_OPACITY),
  sections: z
    .record(z.string(), textCardSectionStyleSchema.partial())
    .optional(),
});

export const cameraKeyframeSchema = z.object({
  frame: z.number().int().min(0),
  zoom: z.number().positive(),
  focusX: z.number(),
  focusY: z.number(),
});

export const cameraMoveSchema = z.object({
  start: cameraKeyframeSchema,
  end: cameraKeyframeSchema,
  intermediates: z.array(cameraKeyframeSchema),
  easing: easingNameSchema,
  clampToBounds: z.boolean(),
});

export const annotationShapeSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['ink', 'circle', 'rectangle', 'arrow', 'highlight']),
  points: z.array(z.object({ x: z.number(), y: z.number() })),
  style: z.object({
    color: hexColor,
    strokeWidth: z.number().positive(),
    opacity: z.number().min(0).max(1),
  }),
  timing: keyframeTimingSchema,
  persistAfter: z.boolean(),
  enabled: z.boolean().default(true),
});

export const articleContentSchema = z.object({
  layoutMode: z.enum(['source-image', 're-typeset']),
  assetId: z.string().nullable(),
  camera: cameraMoveSchema,
  cameraEnabled: z.boolean().default(true),
  annotations: z.array(annotationShapeSchema),
  sourceText: z.string(),
});

export const pictureTreatmentKeyframeSchema = z.object({
  frame: z.number().int().min(0),
  brightness: z.number().optional(),
  contrast: z.number().optional(),
  saturation: z.number().optional(),
  vignette: z.number().optional(),
  filmGrain: z.number().optional(),
  blur: z.number().optional(),
});

export const pictureTreatmentsSchema = z.object({
  brightness: z.number(),
  contrast: z.number(),
  saturation: z.number(),
  vignette: z.number(),
  filmGrain: z.number(),
  blur: z.number(),
});

export const pictureContentSchema = z.object({
  assetId: z.string().nullable(),
  camera: cameraMoveSchema,
  focalPoint: z.object({ x: z.number(), y: z.number() }),
  treatments: pictureTreatmentsSchema,
  treatmentKeyframes: z.array(pictureTreatmentKeyframeSchema).default([]).optional(),
});

export const pictureCameraPresetSchema = z.enum([
  'push-in',
  'pull-back',
  'pan-left-to-right',
  'pan-right-to-left',
  'tilt-up',
  'tilt-down',
  'custom',
]);

export const cameraPresetAnimationSchema = z.object({
  preset: pictureCameraPresetSchema,
  startFrame: z.number().int().min(0),
  durationInFrames: z.number().int().min(1),
  easing: easingNameSchema,
  holdFrames: z.number().int().min(0),
});

export const pictureAnimationSchema = cameraPresetAnimationSchema;

export const articleAnimationSchema = cameraPresetAnimationSchema;

export const backgroundTextureSchema = z.enum([
  'film',
  'paper',
  'canvas',
  'grunge',
  'speckle',
  'dust-paper',
  'paper-sheet',
]);

export const movingTextureStyleSchema = z.enum(['dotted-motion']);

export const backgroundSettingsSchema = z.object({
  texture: z.number().min(0).max(100),
  textureStyle: backgroundTextureSchema.default('film'),
  particles: z.number().min(0).max(100),
  particleSpeed: z.number().min(0).max(100),
  vignette: z.number().min(0).max(100),
  color: hexColor.optional(),
  movingTexture: z.boolean().optional(),
  movingTextureStyle: movingTextureStyleSchema.default('dotted-motion'),
  movingTextureOpacity: z.number().min(0).max(100).default(30),
  movingTextureSpeed: z.number().min(0).max(100).default(30),
  glow: z.number().min(0).max(100).optional(),
  ruled: z.number().min(0).max(100).optional(),
  grid: z.number().min(0).max(100).optional(),
  margin: z.boolean().optional(),
});

export const timelineEntrySchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  image: z.string().nullable().default(null),
  caption: z.string().nullable().default(null),
});

export const timelinePosterSchema = z.object({
  background: hexColor.default(DEFAULT_TIMELINE_POSTER.background),
  card: hexColor.default(DEFAULT_TIMELINE_POSTER.card),
  number: hexColor.default(DEFAULT_TIMELINE_POSTER.number),
  photoPaper: hexColor.default(DEFAULT_TIMELINE_POSTER.photoPaper),
  grayscale: z.boolean().default(DEFAULT_TIMELINE_POSTER.grayscale),
  showCaptions: z.boolean().default(DEFAULT_TIMELINE_POSTER.showCaptions),
  cardHeight: z.number().min(40).max(400).default(DEFAULT_TIMELINE_POSTER.cardHeight),
  tiltLast: z.boolean().default(DEFAULT_TIMELINE_POSTER.tiltLast),
  counterColor: hexColor.default(DEFAULT_TIMELINE_POSTER.counterColor),
  countBetween: z.boolean().default(DEFAULT_TIMELINE_POSTER.countBetween),
});

export const timelineColorOverridesSchema = z.object({
  bar: hexColor.nullable().default(null),
  track: hexColor.nullable().default(null),
  pointer: hexColor.nullable().default(null),
  focusLabel: hexColor.nullable().default(null),
  mutedLabel: hexColor.nullable().default(null),
  title: hexColor.nullable().default(null),
  subtitle: hexColor.nullable().default(null),
});

export const timelineContentSchema = z.object({
  title: z.string(),
  subtitle: z.string(),
  entries: z.array(timelineEntrySchema).min(1),
  startEntryId: z.string().nullable().default(null),
  stopEntryId: z.string().nullable().default(null),
  yearSpacing: z.number().positive().default(420),
  colors: timelineColorOverridesSchema.default({
    bar: null,
    track: null,
    pointer: null,
    focusLabel: null,
    mutedLabel: null,
    title: null,
    subtitle: null,
  }),
  style: z.enum(['stack', 'counter', 'strip']).default('stack'),
  poster: timelinePosterSchema.default(() => ({ ...DEFAULT_TIMELINE_POSTER })),
});

export const timelineAnimationSchema = z.object({
  startFrame: z.number().int().min(0),
  durationInFrames: z.number().int().min(1),
  easing: easingNameSchema,
  holdFrames: z.number().int().min(0),
  dwellRatio: z.number().min(0).max(0.9).default(0.55),
  speed: z
    .number()
    .min(TIMELINE_SPEED_MIN)
    .max(TIMELINE_SPEED_MAX)
    .default(TIMELINE_SPEED_DEFAULT),
});

/** Map timings may have a duration of 0, which means "appear at once". */
export const mapTimingSchema = z.object({
  startFrame: z.number().int().min(0),
  durationInFrames: z.number().int().min(0),
  easing: easingNameSchema,
});

const exitFrameSchema = z.number().int().min(0).nullable().default(null);

export const mapColorsSchema = z.object({
  background: hexColor,
  ocean: hexColor,
  land: hexColor,
  border: hexColor,
  coastline: hexColor,
  graticule: hexColor,
  river: hexColor,
  label: hexColor,
  labelHalo: hexColor,
  landPalette: z.array(hexColor).max(24),
});

const styleDefaults = defaultMapStyle();

export const mapStyleSchema = z.object({
  shape: z.enum(['fill', 'oval', 'globe']).default('fill'),
  mode: z.enum(['vector', 'relief']).default('vector'),
  projection: z.enum(['natural-earth', 'equal-earth', 'equirectangular', 'mercator']).default('natural-earth'),
  centralMeridian: z.number().min(-180).max(180).default(styleDefaults.centralMeridian),
  paletteId: z.string().default(styleDefaults.paletteId),
  colors: mapColorsSchema.default(() => defaultMapStyle().colors),
  landColorMode: z.enum(['single', 'political', 'continent']).default('single'),
  landOpacity: z.number().min(0).max(1).default(1),
  showOcean: z.boolean().default(true),
  showBorders: z.boolean().default(true),
  borderWidth: z.number().min(0).max(20).default(styleDefaults.borderWidth),
  showCoastline: z.boolean().default(true),
  coastlineWidth: z.number().min(0).max(20).default(styleDefaults.coastlineWidth),
  showGraticule: z.boolean().default(false),
  landGrid: z.boolean().optional(),
  terrain: z.boolean().optional(),
  terrainStrength: z.number().min(0).max(1).optional(),
  graticuleStep: z.number().min(2).max(90).default(styleDefaults.graticuleStep),
  graticuleWidth: z.number().min(0).max(20).default(styleDefaults.graticuleWidth),
  showRivers: z.boolean().default(false),
      basemapLabels: z.object({ countries: z.boolean(), states: z.boolean() }).optional(),
  riverWidth: z.number().min(0).max(20).default(styleDefaults.riverWidth),
  riverDetail: z.number().min(0).max(10).default(styleDefaults.riverDetail),
  showAntarctica: z.boolean().default(false),
  reliefAssetId: z.string().nullable().default(null),
  reliefOpacity: z.number().min(0).max(1).default(1),
  reliefBrightness: z.number().min(0).max(3).default(1),
  reliefContrast: z.number().min(0).max(3).default(1),
  reliefSaturation: z.number().min(0).max(3).default(1),
  reliefLandTint: z.number().min(0).max(1).default(0),
  globeSize: z.number().min(0.2).max(2).default(styleDefaults.globeSize),
  globeShading: z.number().min(0).max(1).default(styleDefaults.globeShading),
  globeGlow: z.number().min(0).max(1).default(styleDefaults.globeGlow),
  globeGlowColor: hexColor.default(styleDefaults.globeGlowColor),
});

export const mapCameraKeyframeSchema = z.object({
  id: z.string().min(1),
  frame: z.number().min(0),
  lon: z.number().min(-180).max(180),
  lat: z.number().min(-90).max(90),
  zoom: z.number().min(MAP_ZOOM_MIN).max(MAP_ZOOM_MAX),
});

export const mapCameraSchema = z.object({
  enabled: z.boolean().default(true),
  keyframes: z.array(mapCameraKeyframeSchema),
  easing: easingNameSchema.default('ease-in-out-cubic'),
  path: z.enum(['direct', 'fly']).default('fly'),
  flyCurvature: z.number().min(0.05).max(4).default(1.2),
});

const labelPositionSchema = z.enum(['right', 'left', 'top', 'bottom', 'center']);

export const mapLabelStyleSchema = z.object({
  size: z.number().min(4).max(400),
  weight: z.number().min(100).max(900),
  color: hexColor.nullable().default(null),
  backgroundColor: hexColor.nullable().default(null),
  paddingX: z.number().min(0).max(100).default(8),
  paddingY: z.number().min(0).max(100).default(4),
  position: labelPositionSchema.default('right'),
  offsetX: z.number().default(0),
  offsetY: z.number().default(0),
  uppercase: z.boolean().default(false),
  halo: z.boolean().default(true),
  italic: z.boolean().optional(),
});

const labelDefault = (overrides: Parameters<typeof defaultLabelStyle>[0] = {}) =>
  mapLabelStyleSchema.default(() => defaultLabelStyle(overrides));

export const mapPlaceSchema = z.object({
  label: z.string(),
  lon: z.number().min(-180).max(180),
  lat: z.number().min(-90).max(90),
});

export const mapHighlightSchema = z.object({
  id: z.string().min(1),
  name: z.string().default('Highlight'),
  countryIds: z.array(z.string()),
  fill: z.boolean().default(true),
  color: hexColor,
  opacity: z.number().min(0).max(1).default(0.9),
  reveal: z.enum(['fade', 'spread']).default('fade'),
  spreadShape: z.enum(['radial', 'sweep', 'path']).default('radial'),
  spreadPath: z.array(mapPlaceSchema).optional(),
  spreadReach: z.number().min(0).max(1).optional(),
  eraId: z.string().optional(),
  eraShapes: z.record(z.string(), z.array(z.array(z.array(z.tuple([z.number(), z.number()]))))).optional(),
  countryExits: z.record(z.string(), z.number()).optional(),
  areaShape: z.boolean().optional(),
  spreadOrigin: mapPlaceSchema.nullable().default(null),
  spreadAngle: z.number().min(-360).max(720).default(0),
  spreadRoughness: z.number().min(0).max(1).default(0.5),
  showFront: z.boolean().default(true),
  frontColor: hexColor.default('#5A1E06'),
  frontWidth: z.number().min(0).max(30).default(2.5),
  timing: mapTimingSchema,
  staggerFrames: z.number().min(0).max(MAP_STAGGER_MAX).default(0),
  exitFrame: exitFrameSchema,
  exitDuration: z.number().int().min(0).default(15),
  outline: z.boolean().default(true),
  outlineColor: hexColor.default('#8A3F12'),
  outlineWidth: z.number().min(0).max(30).default(1.5),
  dimOthers: z.number().min(0).max(1).default(0),
  pulse: z.boolean().default(false),
  labelMode: z.enum(['none', 'country-names', 'custom']).default('country-names'),
  labelText: z.string().default(''),
  labelMinZoom: z.number().min(0).max(MAP_ZOOM_MAX).default(0),
  label: labelDefault({ position: 'center', size: 28 }),
  enabled: z.boolean().default(true),
});

export const mapCalloutSchema = z.object({
  id: z.string().min(1),
  place: mapPlaceSchema,
  style: z.enum(['stat', 'meter', 'flag']).default('stat'),
  text: z.string().default(''),
  subtext: z.string().default(''),
  note: z.string().default(''),
  value: z.number().default(0),
  max: z.number().positive().default(100),
  prefix: z.string().default(''),
  suffix: z.string().default(''),
  decimals: z.number().int().min(0).max(6).default(0),
  meterStyle: z.enum(['bar', 'ring']).default('bar'),
  icon: z.string().nullable().default(null),
  flag: z.string().nullable().default(null),
  color: hexColor.default('#C8402B'),
  showValue: z.boolean().default(true),
  width: z.number().min(120).max(1200).default(360),
  timing: mapTimingSchema,
  exitFrame: exitFrameSchema,
  exitDuration: z.number().int().min(0).default(15),
  enabled: z.boolean().default(true),
});

export const mapMarkerSchema = z.object({
  id: z.string().min(1),
  place: mapPlaceSchema,
  shape: z.enum(['dot', 'ring', 'pin', 'square', 'hexagon', 'star', 'none']).default('dot'),
  color: hexColor,
  size: z.number().min(1).max(200),
  pulse: z.boolean().default(false),
  pulseStyle: z.enum(['ring', 'beacon', 'glow', 'dashed', 'burst']).default('ring'),
  pulseSpeed: z.number().min(0.1).max(5).default(1),
  shownAgo: z.number().nullable().optional(),
  pulseScale: z.number().min(1).max(6).default(2.2),
  pulseColor: z.string().nullable().default(null),
  showLabel: z.boolean().default(true),
  plate: z.boolean().optional(),
  plateLight: z.string().optional(),
  beam: z.boolean().optional(),
  labelSide: z.enum(['top', 'bottom', 'left', 'right']).optional(),
  icon: z.string().nullable().default(null),
  flag: z.string().nullable().default(null),
  photoAssetId: z.string().nullable().default(null),
  label: labelDefault({ size: 26, position: 'right', offsetX: 6 }),
  timing: mapTimingSchema,
  exitFrame: exitFrameSchema,
  exitDuration: z.number().int().min(0).default(15),
  enabled: z.boolean().default(true),
});

export const mapRouteSchema = z.object({
  id: z.string().min(1),
  name: z.string().default(''),
  from: mapPlaceSchema,
  to: mapPlaceSchema,
  curve: z.enum(['great-circle', 'arc', 'straight']).default('great-circle'),
  arcHeight: z.number().min(-0.8).max(0.8).default(0.25),
  stayOnMap: z.boolean().default(false),
  color: hexColor,
  width: z.number().min(0.5).max(60),
  dash: z.enum(['solid', 'dashed', 'dotted']).default('solid'),
  via: z.array(mapPlaceSchema).optional(),
  style: z.enum(['line', 'advance', 'retreat', 'invade', 'strike']).optional(),
  travelerCount: z.number().int().min(1).max(6).optional(),
  travelerLag: z.number().min(0).max(0.5).optional(),
  holdTraveler: z.boolean().optional(),
  unitsUntil: z.number().nullable().optional(),
  landedAgo: z.number().nullable().optional(),
  blastOnly: z.boolean().optional(),
  hits: z.array(z.object({ lon: z.number(), lat: z.number(), land: z.number().optional() })).nullable().optional(),
  hideLine: z.boolean().optional(),
  labelStops: z.boolean().optional(),
  arrowHead: z.boolean().default(true),
  arrowSize: z.number().min(2).max(200).default(18),
  traveler: z.boolean().default(false),
  travelerColor: hexColor.default('#202020'),
  travelerSize: z.number().min(1).max(100).default(9),
  flow: z.boolean().default(false),
  travelerIcon: z.string().nullable().default(null),
  showEndpoints: z.boolean().default(true),
  endpointSize: z.number().min(0).max(100).default(9),
  labelEnds: z.enum(['both', 'start', 'end', 'none']).default('both'),
  label: labelDefault({ size: 24, position: 'top', offsetY: -6 }),
  timing: mapTimingSchema,
  exitFrame: exitFrameSchema,
  exitDuration: z.number().int().min(0).default(15),
  enabled: z.boolean().default(true),
});

const choroplethDefaults = defaultChoropleth();

export const mapChoroplethSchema = z.object({
  enabled: z.boolean().default(false),
  rawInput: z.string().default(''),
  unit: z.string().default(''),
  scale: z.enum(['linear', 'log', 'quantile']).default('linear'),
  steps: z.number().int().min(0).max(9).default(0),
  colorLow: hexColor.default(choroplethDefaults.colorLow),
  colorMid: hexColor.default(choroplethDefaults.colorMid),
  colorHigh: hexColor.default(choroplethDefaults.colorHigh),
  useMid: z.boolean().default(false),
  noDataColor: hexColor.default(choroplethDefaults.noDataColor),
  domainMin: z.number().nullable().default(null),
  domainMax: z.number().nullable().default(null),
  timing: mapTimingSchema.default(() => ({ ...choroplethDefaults.timing })),
  order: z.enum(['together', 'ascending', 'descending', 'west-to-east', 'table']).default('together'),
  staggerFrames: z.number().min(0).max(MAP_STAGGER_MAX).default(0),
  showLegend: z.boolean().default(true),
  legendTitle: z.string().default(''),
  legendPosition: z.enum(['top-left', 'top-right', 'bottom-left', 'bottom-right']).default('bottom-left'),
  legendWidth: z.number().min(80).max(1600).default(choroplethDefaults.legendWidth),
  decimals: z.number().int().min(0).max(6).default(1),
  prefix: z.string().default(''),
  showValues: z.boolean().default(false),
  valueLabel: labelDefault({ size: 22, position: 'center', weight: 600 }),
});

export const mapTextSchema = z.object({
  title: z.string().default(''),
  subtitle: z.string().default(''),
  source: z.string().default(''),
  showTitle: z.boolean().default(true),
  showSubtitle: z.boolean().default(true),
  showSource: z.boolean().default(true),
  position: z
    .enum(['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right'])
    .default('top-left'),
  titleSize: z.number().min(8).max(400).default(64),
  subtitleSize: z.number().min(6).max(300).default(32),
  sourceSize: z.number().min(6).max(200).default(20),
  color: hexColor.nullable().default(null),
  panel: z.boolean().default(false),
  panelColor: hexColor.default('#F7F5F0'),
  panelOpacity: z.number().min(0).max(1).default(0.85),
});

const storyDefaults = defaultMapStory();

const lonLatSchema = z.tuple([z.number(), z.number()]);
const polygonsSchema = z.array(z.array(z.array(lonLatSchema)));

export const mapShapeSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['area', 'line', 'ring', 'measure']),
  label: z.string().default(''),
  points: z.array(mapPlaceSchema).default([]),
  eraId: z.string().optional(),
  polygons: polygonsSchema.optional(),
  radiusKm: z.number().min(0).max(20000).default(0),
  color: hexColor.default('#B5655A'),
  fillOpacity: z.number().min(0).max(1).default(0.35),
  hatched: z.boolean().default(false),
  ribbon: z.boolean().optional(),
  width: z.number().min(0.5).max(40).default(3),
  dash: z.enum(['solid', 'dashed', 'dotted']).default('solid'),
  drawOn: z.boolean().default(true),
  showLength: z.boolean().default(true),
  timing: mapTimingSchema,
  exitFrame: exitFrameSchema,
  exitDuration: z.number().int().min(0).default(12),
  enabled: z.boolean().default(true),
});

export const mapEraSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  features: z.array(z.object({ name: z.string(), polygons: polygonsSchema })).default([]),
  borderLines: z.array(z.array(lonLatSchema)).optional(),
  borderColor: hexColor.default('#5E4B3C'),
  borderWidth: z.number().min(0.2).max(10).default(1.6),
  hideModernBorders: z.boolean().default(true),
  timing: mapTimingSchema,
  exitFrame: exitFrameSchema,
  exitDuration: z.number().int().min(0).default(15),
  enabled: z.boolean().default(false),
});

export const mapShapeRequestSchema = z.object({
  kind: z.enum(['area', 'line', 'ring', 'measure']),
  label: z.string().default(''),
  at: z.string().default(''),
  points: z.array(mapPlaceSchema).default([]),
  radiusKm: z.number().min(0).default(0),
  dash: z.enum(['solid', 'dashed', 'dotted']).nullable().default(null),
  hatched: z.boolean().default(false),
  ribbon: z.boolean().optional(),
  historic: z.string().nullable().optional(),
  showLength: z.boolean().optional(),
});

const badgeKindSchema = z.enum(['portrait', 'org', 'flag', 'icon']);
const badgeSideSchema = z.enum(['a', 'b', 'c', 'neutral']);
const badgeEntranceSchema = z.enum(['pop', 'draw', 'drop', 'flip']);

export const mapBadgeSchema = z.object({
  id: z.string().min(1),
  kind: badgeKindSchema,
  slug: z.string().default(''),
  assetId: z.string().nullable().default(null),
  builtIn: z.string().nullable().default(null),
  label: z.string().default(''),
  place: mapPlaceSchema,
  offsetX: z.number().default(0),
  offsetY: z.number().default(0),
  size: z.number().min(20).max(600).default(166),
  sides: z.number().int().min(4).max(8).default(6),
  side: badgeSideSchema.default('a'),
  rimColor: hexColor.default('#D6453D'),
  rimWidth: z.number().min(0).max(30).default(3),
  fillColor: hexColor.default('#D6453D'),
  tint: z.number().min(0).max(1).default(0.32),
  iconColor: hexColor.default('#F2C230'),
  halo: z.boolean().default(false),
  country: z.string().nullable().default(null),
  flagFallback: z.boolean().default(true),
  baseZoom: z.number().positive().nullable().optional(),
  bare: z.boolean().optional(),
  entrance: badgeEntranceSchema.default('pop'),
  plateEntrance: z.enum(['slide', 'wipe', 'type']).default('slide'),
  exit: z.enum(['shrink', 'fade', 'flip', 'break']).default('shrink'),
  timing: mapTimingSchema,
  exitFrame: exitFrameSchema,
  exitDuration: z.number().int().min(0).default(12),
  enabled: z.boolean().default(true),
  crossFrame: z.number().nullable().optional(),
  waves: z.boolean().optional(),
  waveColor: z.string().optional(),
  barFrame: z.number().nullable().optional(),
  barLabel: z.string().optional(),
});

export const mapConnectorSchema = z.object({
  id: z.string().min(1),
  from: z.string(),
  to: z.string(),
  dash: z.enum(['solid', 'dashed']).default('solid'),
  color: hexColor.default('#D6453D'),
  width: z.number().min(0.5).max(30).default(3),
  bend: z.number().min(-1).max(1).default(0.18),
  dot: z.boolean().default(true),
  timing: mapTimingSchema,
  exitFrame: exitFrameSchema,
  exitDuration: z.number().int().min(0).default(12),
  enabled: z.boolean().default(true),
});

export const mapWatermarkSchema = z.object({
  enabled: z.boolean().default(true),
  assetId: z.string().nullable().default(null),
  corner: z.enum(['top-left', 'top-right', 'bottom-left', 'bottom-right']).default('top-left'),
  width: z.number().min(0.01).max(0.5).default(0.06),
  opacity: z.number().min(0).max(1).default(0.7),
});

export const mapBadgeRequestSchema = z.object({
  kind: badgeKindSchema,
  slug: z.string(),
  label: z.string().default(''),
  at: z.string().nullable().default(null),
  place: mapPlaceSchema.nullable().default(null),
  side: badgeSideSchema.nullable().default(null),
  entrance: badgeEntranceSchema.nullable().default(null),
  country: z.string().nullable().optional(),
  scale: z.number().min(0.2).max(3).nullable().optional(),
  bare: z.boolean().nullable().optional(),
  square: z.boolean().nullable().optional(),
});

export const mapLinkRequestSchema = z.object({
  from: z.string(),
  to: z.string(),
  dash: z.enum(['solid', 'dashed']).default('solid'),
});

export const mapSiteRequestSchema = z.object({
  label: z.string(),
  at: z.string().nullable().default(null),
  place: mapPlaceSchema.nullable().default(null),
  side: z.enum(['left', 'right', 'top', 'bottom']).nullable().optional(),
  textOnly: z.boolean().optional(),
  light: z.string().optional(),
});

export const mapStoryStepSchema = z.object({
  id: z.string().min(1),
  at: z.number().min(0),
  kind: z.enum(['world', 'countries', 'place', 'route']),
  countryIds: z.array(z.string()).default([]),
  place: mapPlaceSchema.nullable().default(null),
  from: mapPlaceSchema.nullable().default(null),
  label: z.string().default(''),
  camera: z.boolean().default(true),
  zoom: z.number().min(0.5).max(MAP_ZOOM_MAX).nullable().default(null),
  highlight: z.boolean().default(true),
  reveal: z.enum(['fade', 'spread']).default('fade'),
  showLabels: z.boolean().default(true),
  colorIndex: z.number().int().min(0).max(20).nullable().default(null),
  icon: z.string().nullable().default(null),
  callout: mapCalloutSchema.nullable().optional(),
  badges: z.array(mapBadgeRequestSchema).optional(),
  links: z.array(mapLinkRequestSchema).optional(),
  site: mapSiteRequestSchema.nullable().optional(),
  pulse: z.enum(['ring', 'burst']).nullable().optional(),
  pulseAt: z.string().nullable().optional(),
  pulsePlace: mapPlaceSchema.nullable().optional(),
  plate: z.string().nullable().optional(),
  clearPrevious: z.boolean().optional(),
  unlight: z.boolean().optional(),
  keepPrevious: z.boolean().optional(),
  fadeAfter: z.number().positive().optional(),
  landedAgo: z.number().nonnegative().optional(),
  blastOnly: z.boolean().optional(),
  wall: z.object({ lat: z.number(), lon: z.number(), size: z.number().positive().optional() }).optional(),
  markedAgo: z.number().nonnegative().optional(),
  travelSeconds: z.number().positive().optional(),
  hits: z.array(mapPlaceSchema).optional(),
  clearBadges: z.boolean().optional(),
  fadeBorders: z.object({ countryIds: z.array(z.string()), seconds: z.number().positive() }).optional(),
  overlay: z.object({ countryId: z.string(), ontoId: z.string(), flag: z.boolean().optional(), flagName: z.string().optional() }).optional(),
  outline: z.string().optional(),
  lift: z.array(z.string()).optional(),
  cross: z.array(mapPlaceSchema).optional(),
  beam: z.boolean().optional(),
  labelSide: z.enum(['top', 'bottom', 'left', 'right']).optional(),
  via: z.array(mapPlaceSchema).optional(),
  routeStyle: z.enum(['line', 'advance', 'retreat', 'invade', 'strike']).nullable().optional(),
  invade: z.array(z.string()).nullable().optional(),
  invadeArea: z.array(mapPlaceSchema).nullable().optional(),
  spreadFrom: mapPlaceSchema.nullable().optional(),
  iconCount: z.number().int().min(1).max(6).optional(),
  spreadSeconds: z.number().min(0.5).max(120).nullable().optional(),
  hideLabels: z.boolean().optional(),
  danger: z.boolean().optional(),
  shapes: z.array(mapShapeRequestSchema).optional(),
  era: z.string().nullable().optional(),
});

export const mapHeadlineSchema = z.object({
  id: z.string(),
  at: z.number().min(0),
  until: z.number().min(0).nullable().default(null),
  top: z.string().default(''),
  main: z.string().default(''),
  x: z.number().min(0).max(1).default(0.5),
  y: z.number().min(0).max(1).default(0.22),
});

export const mapStorySchema = z.object({
  steps: z.array(mapStoryStepSchema).default([]),
  headlines: z.array(mapHeadlineSchema).default([]),
  travelSeconds: z.number().min(0.1).max(30).default(storyDefaults.travelSeconds),
  revealSeconds: z.number().min(0.05).max(30).default(storyDefaults.revealSeconds),
  previous: z.enum(['auto', 'fade', 'keep']).default(storyDefaults.previous),
  replaceAll: z.boolean().default(true),
  clipSeconds: z.number().min(0.5).max(3600).nullable().default(null),
  startWide: z.boolean().default(storyDefaults.startWide),
  colorMode: z.enum(['single', 'cycle']).default(storyDefaults.colorMode),
  padding: z.number().min(0).max(3).default(storyDefaults.padding),
  dimOthers: z.number().min(0).max(1).default(storyDefaults.dimOthers),
  placeZoom: z.number().min(1).max(MAP_ZOOM_MAX).default(storyDefaults.placeZoom),
  endHoldSeconds: z.number().min(0).max(60).default(storyDefaults.endHoldSeconds),
  badgeScale: z.number().min(0.4).max(2).optional(),
  badgeCrowdShrink: z.boolean().optional(),
  labelBeats: z.boolean().optional(),
});

export const mapContentSchema = z.object({
  style: mapStyleSchema.default(() => defaultMapStyle()),
  camera: mapCameraSchema.default(() => defaultMapCamera()),
  highlights: z.array(mapHighlightSchema).default([]),
  markers: z.array(mapMarkerSchema).default([]),
  routes: z.array(mapRouteSchema).default([]),
  choropleth: mapChoroplethSchema.default(() => defaultChoropleth()),
  text: mapTextSchema.default(() => defaultMapText()),
  callouts: z.array(mapCalloutSchema).default([]),
  story: mapStorySchema.default(() => defaultMapStory()),
  badges: z.array(mapBadgeSchema).default([]),
  connectors: z.array(mapConnectorSchema).default([]),
  shapes: z.array(mapShapeSchema).default([]),
  stateLabels: z.array(z.object({ name: z.string(), lon: z.number(), lat: z.number(), rank: z.number(), country: z.string(), bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional() })).optional(),
  stateLines: z.array(z.array(z.number())).optional(),
  stateOutlines: z.array(z.object({ name: z.string(), polygons: z.array(z.array(z.array(z.array(z.number())))) })).optional(),
    eras: z.array(mapEraSchema).default([]),
  assetAliases: z.record(z.string(), z.array(z.string())).default({}),
  assetFraming: z
    .record(z.string(), z.object({ x: z.number().min(0).max(1).default(0.5), y: z.number().min(0).max(1).default(0.5), zoom: z.number().min(1).max(6).default(1) }))
    .default({}),
  watermark: mapWatermarkSchema.default(() => defaultMapWatermark()),
});

export const mapAnimationSchema = z.object({
  intro: mapTimingSchema.default(() => defaultMapAnimation().intro),
  text: mapTimingSchema.default(() => defaultMapAnimation().text),
});

const lookDefaults = defaultVintageLook();
const vintageDefaults = defaultVintageContent();

export const vintageLookSchema = z.object({
  presetId: z.string().default('custom'),
  monochrome: z.number().min(0).max(1).default(lookDefaults.monochrome),
  tintColor: hexColor.default(lookDefaults.tintColor),
  tintStrength: z.number().min(0).max(1).default(lookDefaults.tintStrength),
  brightness: z.number().min(0).max(3).default(lookDefaults.brightness),
  contrast: z.number().min(0).max(3).default(lookDefaults.contrast),
  fade: z.number().min(0).max(1).default(lookDefaults.fade),
  blur: z.number().min(0).max(20).default(lookDefaults.blur),
  vignetteShape: z.enum(['box', 'oval']).default(lookDefaults.vignetteShape),
  vignetteAmount: z.number().min(0).max(1).default(lookDefaults.vignetteAmount),
  vignetteSize: z.number().min(0).max(1).default(lookDefaults.vignetteSize),
  vignetteSoftness: z.number().min(0).max(1).default(lookDefaults.vignetteSoftness),
  cornerRadius: z.number().min(0).max(400).default(lookDefaults.cornerRadius),
  edgeSoftness: z.number().min(0).max(300).default(lookDefaults.edgeSoftness),
  grainAmount: z.number().min(0).max(1).default(lookDefaults.grainAmount),
  grainSize: z.number().min(0.5).max(3).default(lookDefaults.grainSize),
  flicker: z.number().min(0).max(1).default(lookDefaults.flicker),
  weave: z.number().min(0).max(30).default(lookDefaults.weave),
  scratches: z.number().min(0).max(1).default(lookDefaults.scratches),
  dust: z.number().min(0).max(1).default(lookDefaults.dust),
  filmRate: z.union([z.literal(0), z.literal(12), z.literal(16), z.literal(18), z.literal(24)]).default(lookDefaults.filmRate),
});

const textDefaults = defaultVintageText();

export const vintageTextSchema = z.object({
  show: z.boolean().default(textDefaults.show),
  text: z.string().default(textDefaults.text),
  subtext: z.string().default(textDefaults.subtext),
  position: z.enum(['top', 'bottom']).default('top'),
  font: z.enum(['serif', 'sans']).default('serif'),
  size: z.number().min(6).max(400).default(textDefaults.size),
  subSize: z.number().min(6).max(300).default(textDefaults.subSize),
  color: hexColor.default(textDefaults.color),
  letterSpacing: z.number().min(-0.1).max(1).default(textDefaults.letterSpacing),
  uppercase: z.boolean().default(textDefaults.uppercase),
  frame: z.enum(['none', 'lines', 'box']).default(textDefaults.frame),
  backing: z.enum(['none', 'shade', 'band']).default(textDefaults.backing),
  backingOpacity: z.number().min(0).max(1).default(textDefaults.backingOpacity),
  margin: z.number().min(0).max(1000).default(textDefaults.margin),
  onFilm: z.boolean().default(textDefaults.onFilm),
  startFrame: z.number().int().min(0).default(textDefaults.startFrame),
  fadeFrames: z.number().int().min(0).default(textDefaults.fadeFrames),
  endFrame: z.number().int().min(0).nullable().default(null),
});

export const vintageContentSchema = z.object({
  sourceKind: z.enum(['image', 'video']).default('image'),
  assetId: z.string().nullable().default(null),
  fit: z.enum(['cover', 'contain']).default('cover'),
  aspect: z.enum(['full', '4:3', '1.37:1', 'tv']).default(vintageDefaults.aspect),
  trimStart: z.number().min(0).default(0),
  videoDuration: z.number().positive().nullable().default(null),
  playbackRate: z.number().min(VINTAGE_PLAYBACK_MIN).max(VINTAGE_PLAYBACK_MAX).default(1),
  keepAudio: z.boolean().default(true),
  volume: z.number().min(0).max(2).default(1),
  zoomStart: z.number().min(0.5).max(5).default(vintageDefaults.zoomStart),
  zoomEnd: z.number().min(0.5).max(5).default(vintageDefaults.zoomEnd),
  focusX: z.number().min(0).max(1).default(0.5),
  focusY: z.number().min(0).max(1).default(0.5),
  fillBehind: z.enum(['black', 'blur']).default('black'),
  look: vintageLookSchema.default(() => defaultVintageLook()),
  text: vintageTextSchema.default(() => defaultVintageText()),
  tv: z
    .object({
      height: z.number().min(0.3).max(1).default(0.88),
      ratio: z.number().min(0.5).max(3).default(1.38),
      offsetX: z.number().min(-0.5).max(0.5).default(0),
      borderColor: hexColor.default('#C9B48A'),
      borderWidth: z.number().min(0).max(20).default(2),
      curvature: z.number().min(0).max(1).default(0.5),
      transitionIn: z.enum(['flicker', 'fade']).default('flicker'),
      transitionOut: z.enum(['roll', 'fade']).default('roll'),
    })
    .default(() => defaultVintageTvFrame()),
  focusBox: z
    .object({
      enabled: z.boolean().default(false),
      x: z.number().min(0).max(1).default(0.1),
      y: z.number().min(0).max(1).default(0.3),
      width: z.number().min(0.01).max(1).default(0.2),
      height: z.number().min(0.01).max(1).default(0.35),
      color: hexColor.default('#C9B48A'),
      startFrame: z.number().int().min(0).default(30),
      drawFrames: z.number().int().min(0).default(14),
      endFrame: z.number().int().min(0).nullable().default(null),
    })
    .default(() => defaultVintageFocusBox()),
  sourceLabel: z
    .object({
      text: z.string().default(''),
      startFrame: z.number().int().min(0).default(12),
      holdFrames: z.number().int().min(0).nullable().default(120),
    })
    .default(() => defaultVintageSourceLabel()),
  watermark: z
    .object({
      enabled: z.boolean().default(true),
      assetId: z.string().nullable().default(null),
      width: z.number().min(0.01).max(0.5).default(0.06),
      opacity: z.number().min(0).max(1).default(0.7),
    })
    .default(() => defaultVintageWatermark()),
});

export const vintageAnimationSchema = z.object({
  fadeInFrames: z.number().int().min(0).default(defaultVintageAnimation().fadeInFrames),
  fadeOutFrames: z.number().int().min(0).default(defaultVintageAnimation().fadeOutFrames),
});

const motionBase = MOTION_ELEMENT_DEFAULTS;
const motionAnchorSchema = z.object({
  elementId: z.string().nullable().default(null),
  side: z.enum(['auto', 'center', 'top', 'bottom', 'left', 'right']).default('auto'),
  x: z.number().default(0),
  y: z.number().default(0),
});
const motionEnterSchema = z.enum(['none', 'fade', 'rise', 'drop', 'from-left', 'from-right', 'pop', 'zoom', 'wipe', 'draw', 'type', 'blur']);
const motionExitSchema = z.enum(['none', 'fade', 'sink', 'to-left', 'to-right', 'shrink', 'blur']);

export const motionElementSchema = z.object({
  id: z.string().min(1),
  name: z.string().default(''),
  kind: z.enum(['image', 'text', 'stat', 'meter', 'flag', 'pulse', 'arrow', 'flow', 'line', 'shape', 'country', 'compare', 'hexagon', 'branches', 'person', 'chain', 'node', 'wire', 'tray', 'grid', 'stack', 'balance', 'parallax']),
  enabled: z.boolean().default(true),
  x: z.number().default(motionBase.x),
  y: z.number().default(motionBase.y),
  width: z.number().min(0).max(20000).default(motionBase.width),
  height: z.number().min(0).max(20000).default(motionBase.height),
  rotation: z.number().min(-360).max(360).default(0),
  opacity: z.number().min(0).max(1).default(1),
  enter: motionEnterSchema.default(motionBase.enter),
  enterAt: z.number().min(0).default(motionBase.enterAt),
  enterDuration: z.number().min(0).max(60).default(motionBase.enterDuration),
  exit: motionExitSchema.default(motionBase.exit),
  exitAt: z.number().min(0).nullable().default(null),
  exitDuration: z.number().min(0).max(60).default(motionBase.exitDuration),
  easing: easingNameSchema.default(motionBase.easing),
  loop: z.enum(['none', 'float', 'pulse', 'drift']).default('none'),
  loopAmount: z.number().min(0).max(5).default(motionBase.loopAmount),
  assetId: z.string().nullable().default(null),
  fit: z.enum(['contain', 'cover']).default('contain'),
  blendWhite: z.boolean().default(motionBase.blendWhite),
  grayscale: z.number().min(0).max(1).default(0),
  cornerRadius: z.number().min(0).max(2000).default(0),
  shadow: z.boolean().default(false),
  disc: z.boolean().default(false),
  discColor: hexColor.nullable().default(null),
  discScale: z.number().min(0.1).max(4).default(motionBase.discScale),
  text: z.string().default(''),
  subtext: z.string().default(''),
  note: z.string().default(''),
  textStyle: z
    .enum(['plain', 'heading', 'tag', 'label', 'caption', 'number', 'highlight', 'underline', 'smallcaps', 'note', 'callout', 'ledger', 'kicker', 'section', 'footnote', 'box', 'mono', 'lower', 'dateline', 'year', 'card'])
    .default('plain'),
  font: z.enum(['sans', 'serif', 'condensed', 'mono']).default('sans'),
  fontSize: z.number().min(4).max(600).default(motionBase.fontSize),
  fontWeight: z.number().int().min(100).max(900).default(motionBase.fontWeight),
  color: hexColor.nullable().default(null),
  fill: hexColor.nullable().default(null),
  align: z.enum(['left', 'center', 'right']).default('center'),
  uppercase: z.boolean().default(false),
  letterSpacing: z.number().min(-20).max(60).default(0),
  countUp: z.boolean().default(false),
  iconAssetId: z.string().nullable().default(null),
  from: motionAnchorSchema.default(() => ({ ...motionBase.from })),
  to: motionAnchorSchema.default(() => ({ ...motionBase.to })),
  sources: z.array(motionAnchorSchema).default([]),
  curve: z.number().min(-1).max(1).default(motionBase.curve),
  arrowStyle: z.enum(['bold', 'thin', 'dashed', 'editorial', 'pen', 'route', 'brace', 'rail']).default(motionBase.arrowStyle),
  strokeWidth: z.number().min(0.5).max(200).default(motionBase.strokeWidth),
  strokeColor: hexColor.nullable().default(null),
  head: z.boolean().default(true),
  waviness: z.number().min(0).max(1).default(motionBase.waviness),
  dotStart: z.boolean().default(false),
  dotEnd: z.boolean().default(false),
  shape: z.enum(['disc', 'ring', 'rect', 'rounded', 'pen-circle']).default('disc'),
  softness: z.number().min(0).max(300).default(0),
  meterStyle: z.enum(['bar', 'ring']).default(motionBase.meterStyle),
  value: z.number().min(0).max(1e15).default(motionBase.value),
  valueMax: z.number().positive().max(1e15).default(motionBase.valueMax),
  valuePrefix: z.string().default(motionBase.valuePrefix),
  valueSuffix: z.string().default(motionBase.valueSuffix),
  valueDecimals: z.number().int().min(0).max(6).default(motionBase.valueDecimals),
  segments: z.number().int().min(0).max(100).default(motionBase.segments),
  trackColor: hexColor.nullable().default(null),
  showValue: z.boolean().default(motionBase.showValue),
  flagCode: z.string().default(motionBase.flagCode),
  flagShape: z.enum(['rect', 'round']).default(motionBase.flagShape),
  flagPole: z.boolean().default(motionBase.flagPole),
  pulseStyle: z.enum(['ring', 'beacon', 'glow']).default(motionBase.pulseStyle),
  pulseColor: hexColor.nullable().default(null),
  pulseSpeed: z.number().min(0.1).max(5).default(motionBase.pulseSpeed),
  pulseIntensity: z.number().min(0).max(4).default(motionBase.pulseIntensity),
  pulseTarget: z.string().nullable().default(null),
  items: z
    .array(
      z.object({
        text: z.string().default(''),
        placeholder: z.string().default(''),
        revealAt: z.number().min(0).nullable().default(null),
        checkAt: z.number().min(0).nullable().default(null),
        strikeAt: z.number().min(0).nullable().default(null),
      }),
    )
    .optional(),
  countryId: z.string().optional(),
  hexSize: z.number().optional(),
  hexItems: z.array(z.object({ assetId: z.string().nullable(), label: z.string(), delay: z.number(), note: z.string().optional(), noteAt: z.number().optional() })).optional(),
  hexIcons: z.array(z.object({ icon: z.string(), label: z.string(), at: z.number().nullable(), note: z.string().optional() })).optional(),
  hexIconsAppear: z.boolean().optional(),
  hexChapter: z.boolean().optional(),
  hexBlur: z.number().min(0).max(80).optional(),
  hexSplit: z
    .object({ countryId: z.string(), label: z.string(), share: z.number(), assetId: z.string().nullable(), otherLabel: z.string(), to: z.number().nullable().optional(), at: z.number().nullable().optional() })
    .optional(),
  hexTree: z
    .object({
      title: z.string(),
      rows: z.array(z.number().int().min(1).max(8)).min(1).max(5),
      labels: z.array(z.string()),
      pictures: z.array(z.string().nullable()),
      top: z.string().optional(),
      suspects: z.array(z.tuple([z.number().int(), z.number().int()])),
      suspectAt: z.number().nullable(),
      replaceAt: z.number().nullable(),
      cellsAt: z.number().nullable(),
      cells: z.number().int().min(1).max(6),
      cellsLabel: z.string().optional(),
      names: z.array(z.string()).optional(),
      fresh: z.string().optional(),
    })
    .optional(),
  hexTally: z
    .object({ title: z.string(), total: z.number().int().min(10).max(600), totalLabel: z.string().optional(), out: z.number().int().min(0), outLabel: z.string().optional(), outAt: z.number().nullable(), red: z.number().int().min(0), redLabel: z.string().optional(), redAt: z.number().nullable(), green: z.number().int().min(0), greenLabel: z.string().optional(), greenAt: z.number().nullable(), fallAt: z.number().nullable() })
    .optional(),
  hexHall: z
    .object({ title: z.string(), note: z.string().optional(), seats: z.number().int().min(20).max(600), picture: z.string().nullable(), calls: z.array(z.number().min(0)), dreadAt: z.number().nullable(), camera: z.boolean().optional() })
    .optional(),
  hexNote: z.string().optional(),
  hexRed: z.boolean().optional(),
  hexTitles: z.array(z.object({ text: z.string(), at: z.number() })).optional(),
  hexRank: z.object({ from: z.string(), to: z.string(), at: z.number() }).optional(),
  compareItems: z.array(z.object({ name: z.string(), size: z.string(), countryId: z.string().optional(), polygons: z.array(z.array(z.array(z.array(z.number())))).optional() })).optional(),
  crossAt: z.number().min(0).nullable().optional(),
  dimAt: z.number().min(0).nullable().optional(),
  carry: z.string().optional(),
  count: z.number().int().min(0).max(400).optional(),
  token: z.string().max(4).optional(),
  sends: z
    .array(z.object({ at: z.number().min(0), count: z.number().int().min(1).max(60).default(3), back: z.boolean().default(false), steady: z.boolean().default(false) }))
    .optional(),
  lane: z.number().optional(),
  stampAt: z.number().min(0).nullable().optional(),
  stampUntil: z.number().min(0).nullable().optional(),
  stampIcon: z.string().optional(),
  spotAt: z.number().min(0).nullable().optional(),
  taken: z.number().int().min(0).optional(),
  takenAt: z.number().min(0).nullable().optional(),
  fromId: z.string().nullable().optional(),
  panLeft: z.string().nullable().optional(),
  panRight: z.string().nullable().optional(),
  pansLoadAt: z.number().min(0).nullable().optional(),
  tip: z.number().min(-45).max(45).optional(),
  tipAt: z.number().min(0).nullable().optional(),
  tipSeconds: z.number().min(0.1).max(10).optional(),
  panSwapSide: z.enum(['left', 'right']).nullable().optional(),
  panSwapFrom: z.string().nullable().optional(),
  panSwapAt: z.number().min(0).nullable().optional(),
  panSwapSeconds: z.number().min(0.1).max(10).optional(),
  fontPair: z.string().optional(),
  fontFace: z.string().optional(),
  level: z.number().min(0).max(1).optional(),
  levelAt: z.number().min(0).nullable().optional(),
  levelFrom: z.number().min(0).max(1).nullable().optional(),
  levelLabel: z.string().optional(),
  pinned: z.boolean().optional(),
  photoAspect: z.number().min(0.3).max(3).optional(),
  moves: z
    .array(z.object({ at: z.number().min(0), dx: z.number(), dy: z.number(), scale: z.number().min(0.05).max(4), fade: z.number().min(0).max(1), blur: z.number().min(0).max(20) }))
    .optional(),
  parallax: z
    .object({
      layers: z.array(
        z.object({
          assetId: z.string().nullable(),
          name: z.string().default(''),
          depth: z.number().min(0).max(5),
          x: z.number().min(-0.5).max(1.5).default(0.5),
          height: z.number().min(0.05).max(2).default(0.9),
          fill: z.boolean().default(false),
          from: z.number().min(0).optional(),
          speed: z.number().min(0.1).max(8).optional(),
        }),
      ),
      separate: z.boolean().optional(),
      backdrop: z.boolean().optional(),
      move: z.string().default('push-in'),
      strength: z.number().min(0).max(4).default(1),
      grade: z.string().default('film'),
      title: z.string().default(''),
      caption: z.string().default(''),
      grain: z.boolean().default(true),
      dust: z.boolean().default(true),
      shake: z.boolean().default(true),
      leak: z.boolean().default(false),
      fog: z.boolean().default(false),
      transition: z.object({ kind: z.string(), seconds: z.number().min(0).max(10), direction: z.enum(['left', 'right', 'up', 'down']) }).optional(),
      outro: z.object({ kind: z.string(), seconds: z.number().min(0).max(10), direction: z.enum(['left', 'right', 'up', 'down']) }).optional(),
      focusX: z.number().min(0).max(1).optional(),
      focusY: z.number().min(0).max(1).optional(),
      layout: z.enum(['split', 'grid', 'inset', 'letterbox', 'map', 'chart', 'timeline', 'article', 'vintage', 'matchcut']).optional(),
      article: z.any().optional(),
      scene: z.any().optional(),
      rows: z.boolean().optional(),
      side: z.enum(['left', 'right']).optional(),
      top: z.boolean().optional(),
      big: z.boolean().optional(),
      stagger: z.number().min(0).max(5).optional(),
      bars: z.number().min(1).max(4).optional(),
      pull: z.boolean().optional(),
      defocus: z.boolean().optional(),
      censor: z.union([z.boolean(), z.literal('light')]).optional(),
      sweep: z.boolean().optional(),
    })
    .optional(),
});

const motionDefaults = defaultMotionContent();

export const motionContentSchema = z.object({
  elements: z.array(motionElementSchema).default([]),
  camera: z
    .array(z.object({ id: z.string().min(1), at: z.number().min(0), x: z.number(), y: z.number(), zoom: z.number().min(0.2).max(20) }))
    .default([]),
  cameraEasing: easingNameSchema.default(motionDefaults.cameraEasing),
  drift: z.number().min(0).max(0.3).default(motionDefaults.drift),
  echo: z
    .object({
      enabled: z.boolean().default(motionDefaults.echo.enabled),
      opacity: z.number().min(0).max(1).default(motionDefaults.echo.opacity),
      blur: z.number().min(0).max(80).default(motionDefaults.echo.blur),
      scale: z.number().min(1).max(3).default(motionDefaults.echo.scale),
    })
    .default(() => ({ ...motionDefaults.echo })),
  palette: z
    .object({
      accent: hexColor.default(motionDefaults.palette.accent),
      ink: hexColor.default(motionDefaults.palette.ink),
      muted: hexColor.default(motionDefaults.palette.muted),
      onAccent: hexColor.default(motionDefaults.palette.onAccent),
      card: hexColor.default(motionDefaults.palette.card),
      highlight: hexColor.default(motionDefaults.palette.highlight),
      pen: hexColor.default(motionDefaults.palette.pen),
      look: z.enum(['notes', 'clean', 'edit']).optional(),
      deep: hexColor.optional(),
      tone: hexColor.optional(),
      pale: hexColor.optional(),
      good: hexColor.optional(),
      marker: hexColor.optional(),
      alarm: hexColor.optional(),
    })
    .default(() => ({ ...motionDefaults.palette })),
  story: z.string().default(''),
  storyEnter: motionEnterSchema.default(motionDefaults.storyEnter),
  storyEnterSeconds: z.number().min(0).max(20).default(motionDefaults.storyEnterSeconds),
});

export const motionAnimationSchema = z.object({
  fadeIn: z.number().min(0).max(30).default(0.3),
  fadeOut: z.number().min(0).max(30).default(0.4),
});

const screenshotDefaults = defaultScreenshotContent();

export const screenshotContentSchema = z.object({
  sourceAssetId: z.string().nullable().default(null),
  cleanedAssetId: z.string().nullable().default(null),
  clean: z
    .object({
      autoDetect: z.boolean().default(screenshotDefaults.clean.autoDetect),
      backgroundColor: hexColor.default(screenshotDefaults.clean.backgroundColor),
      tolerance: z.number().min(0).max(100).default(screenshotDefaults.clean.tolerance),
      feather: z.number().min(0).max(100).default(screenshotDefaults.clean.feather),
      whitenLight: z.boolean().default(screenshotDefaults.clean.whitenLight),
      lightThreshold: z.number().min(0).max(100).default(screenshotDefaults.clean.lightThreshold),
      darkenText: z.number().min(0).max(1).default(screenshotDefaults.clean.darkenText),
      grayscale: z.boolean().default(screenshotDefaults.clean.grayscale),
    })
    .default(() => ({ ...screenshotDefaults.clean })),
  fit: z.enum(['contain', 'cover', 'width']).default(screenshotDefaults.fit),
  padding: z.number().min(0).max(800).default(screenshotDefaults.padding),
  shadow: z.boolean().default(screenshotDefaults.shadow),
  whiteFrame: z.boolean().default(screenshotDefaults.whiteFrame),
  zoomStart: z.number().min(0.2).max(10).default(screenshotDefaults.zoomStart),
  zoomEnd: z.number().min(0.2).max(10).default(screenshotDefaults.zoomEnd),
  focusX: z.number().min(0).max(1).default(screenshotDefaults.focusX),
  focusY: z.number().min(0).max(1).default(screenshotDefaults.focusY),
});

export const screenshotAnimationSchema = z.object({
  fadeIn: z.number().min(0).max(30).default(0.3),
  fadeOut: z.number().min(0).max(30).default(0.3),
});


const matchCutDefaults = defaultMatchCutContent();
const matchCutShotDefaults = defaultMatchCutShot();

export const matchCutShotSchema = z.object({
  kind: z.enum(['image', 'video']).default('image'),
  assetId: z.string().nullable().default(null),
  videoDuration: z.number().positive().nullable().default(null),
  trimStart: z.number().min(0).default(0),
  fit: z.enum(['cover', 'contain']).default(matchCutShotDefaults.fit),
  anchorX: z.number().min(0).max(1).default(0.5),
  anchorY: z.number().min(0).max(1).default(0.5),
  anchorSize: z.number().min(0.01).max(2).default(matchCutShotDefaults.anchorSize),
  rotation: z.number().min(-360).max(360).default(0),
  drift: z.number().min(0.5).max(2).default(matchCutShotDefaults.drift),
});

const matchCutWordDefaults = defaultMatchCutWords();

export const matchCutWordsSchema = z.object({
  word: z.string().max(60).default(matchCutWordDefaults.word),
  highlightStyle: z.enum(['marker', 'box', 'underline', 'colour']).default(matchCutWordDefaults.highlightStyle),
  highlightColor: hexColor.default(matchCutWordDefaults.highlightColor),
  wordColor: hexColor.default(matchCutWordDefaults.wordColor),
  textColor: hexColor.default(matchCutWordDefaults.textColor),
  pageColor: hexColor.default(matchCutWordDefaults.pageColor),
  pageTone: z.enum(['fixed', 'mixed', 'dark']).default(matchCutWordDefaults.pageTone),
  wordSize: z.number().min(20).max(400).default(matchCutWordDefaults.wordSize),
  textScale: z.number().min(0.2).max(1.5).default(matchCutWordDefaults.textScale),
  cards: z.number().int().min(2).max(60).default(matchCutWordDefaults.cards),
  sequenceSeconds: z.number().min(0.2).max(120).default(matchCutWordDefaults.sequenceSeconds),
  mixFonts: z.boolean().default(matchCutWordDefaults.mixFonts),
  lockWordFont: z.boolean().default(matchCutWordDefaults.lockWordFont),
  variation: z.number().min(0).max(1).default(matchCutWordDefaults.variation),
  push: z.number().min(0.5).max(2).default(matchCutWordDefaults.push),
  source: z.enum(['random', 'custom']).default(matchCutWordDefaults.source),
  customText: z.string().max(20000).default(''),
  relatedWords: z.string().max(2000).default(''),
  blur: z.number().min(0).max(40).default(matchCutWordDefaults.blur),
  focusShape: z.enum(['spot', 'line']).default(matchCutWordDefaults.focusShape),
  focusSize: z.number().min(0).max(1).default(matchCutWordDefaults.focusSize),
  focusSoftness: z.number().min(0).max(1).default(matchCutWordDefaults.focusSoftness),
  cutBlur: z.number().min(0).max(1).default(matchCutWordDefaults.cutBlur),
  roughness: z.number().min(0).max(1).default(matchCutWordDefaults.roughness),
  boil: z.boolean().default(matchCutWordDefaults.boil),
  seed: z.number().int().min(0).max(1000000).default(1),
});

export const matchCutContentSchema = z.object({
  mode: z.enum(['shots', 'words']).default('shots'),
  words: matchCutWordsSchema.default(() => defaultMatchCutWords()),
  shotA: matchCutShotSchema.default(() => defaultMatchCutShot()),
  shotB: matchCutShotSchema.default(() => defaultMatchCutShot()),
  transition: z
    .object({
      style: z.enum(['zoom', 'whip', 'spin', 'iris', 'dissolve']).default(matchCutDefaults.transition.style),
      cutAt: z.number().min(0).max(600).default(matchCutDefaults.transition.cutAt),
      duration: z.number().min(0.05).max(20).default(matchCutDefaults.transition.duration),
      ramp: z.enum(['slow-fast', 'fast-slow', 'slow-fast-slow', 'even']).default(matchCutDefaults.transition.ramp),
      rampStrength: z.number().min(1).max(8).default(matchCutDefaults.transition.rampStrength),
      intensity: z.number().min(1).max(12).default(matchCutDefaults.transition.intensity),
      direction: z.enum(['left', 'right', 'up', 'down']).default(matchCutDefaults.transition.direction),
      spinDegrees: z.number().min(-720).max(720).default(matchCutDefaults.transition.spinDegrees),
    })
    .default(() => ({ ...matchCutDefaults.transition })),
  finish: z
    .object({
      presetId: z.string().default(matchCutDefaults.finish.presetId),
      motionBlur: z.number().min(0).max(1).default(matchCutDefaults.finish.motionBlur),
      flash: z.number().min(0).max(1).default(matchCutDefaults.finish.flash),
      flashColor: hexColor.default(matchCutDefaults.finish.flashColor),
      chromatic: z.number().min(0).max(1).default(matchCutDefaults.finish.chromatic),
      grain: z.number().min(0).max(1).default(matchCutDefaults.finish.grain),
      grainSize: z.number().min(0.5).max(3).default(matchCutDefaults.finish.grainSize),
      texture: z.enum(['none', 'paper', 'dust', 'dots']).default(matchCutDefaults.finish.texture),
      textureAmount: z.number().min(0).max(1).default(matchCutDefaults.finish.textureAmount),
      vignette: z.number().min(0).max(1).default(matchCutDefaults.finish.vignette),
      lightLeak: z.number().min(0).max(1).default(matchCutDefaults.finish.lightLeak),
      lightLeakColor: hexColor.default(matchCutDefaults.finish.lightLeakColor),
      shake: z.number().min(0).max(1).default(matchCutDefaults.finish.shake),
    })
    .default(() => ({ ...matchCutDefaults.finish })),
});

export const matchCutAnimationSchema = z.object({
  fadeIn: z.number().min(0).max(30).default(0.3),
  fadeOut: z.number().min(0).max(30).default(0.4),
});

const projectCommonShape = {
  id: z.string().min(1),
  schemaVersion: z.number().int().min(1),
  name: z.string().min(1),
  canvas: canvasSchema,
  theme: themeSchema,
  background: backgroundSettingsSchema.default(() => ({ ...DEFAULT_BACKGROUND })),
  assets: z.array(assetRefSchema),
  exportSettings: exportSettingsSchema,
};

export const projectSchema = z.discriminatedUnion('compositionType', [
  z.object({
    ...projectCommonShape,
    compositionType: z.literal('motion'),
    content: motionContentSchema,
    animation: motionAnimationSchema.default(() => ({ fadeIn: 0.3, fadeOut: 0.4 })),
  }),
  z.object({
    ...projectCommonShape,
    compositionType: z.literal('matchcut'),
    content: matchCutContentSchema,
    animation: matchCutAnimationSchema.default(() => ({ fadeIn: 0.3, fadeOut: 0.4 })),
  }),
  z.object({
    ...projectCommonShape,
    compositionType: z.literal('screenshot'),
    content: screenshotContentSchema,
    animation: screenshotAnimationSchema.default(() => ({ fadeIn: 0.3, fadeOut: 0.3 })),
  }),
  z.object({
    ...projectCommonShape,
    compositionType: z.literal('chart'),
    content: chartContentSchema,
    animation: animationSchema,
  }),
  z.object({
    ...projectCommonShape,
    compositionType: z.literal('text-card'),
    content: textCardContentSchema,
    layout: textCardLayoutSchema,
    animation: textCardAnimationSchema,
  }),
  z.object({
    ...projectCommonShape,
    compositionType: z.literal('article'),
    content: articleContentSchema,
    animation: articleAnimationSchema,
  }),
  z.object({
    ...projectCommonShape,
    compositionType: z.literal('picture'),
    content: pictureContentSchema,
    animation: pictureAnimationSchema,
  }),
  z.object({
    ...projectCommonShape,
    compositionType: z.literal('timeline'),
    content: timelineContentSchema,
    animation: timelineAnimationSchema,
  }),
  z.object({
    ...projectCommonShape,
    compositionType: z.literal('vintage'),
    content: vintageContentSchema,
    animation: vintageAnimationSchema,
  }),
  z.object({
    ...projectCommonShape,
    compositionType: z.literal('map'),
    content: mapContentSchema,
    animation: mapAnimationSchema,
  }),
]);

export function formatIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const location = issue.path.length > 0 ? issue.path.join('.') : 'project';
    return `${location}: ${issue.message}`;
  });
}

export type ParseProjectResult =
  | { ok: true; project: Project }
  | { ok: false; problems: string[] };

export function parseProject(input: unknown): ParseProjectResult {
  const result = projectSchema.safeParse(input);
  if (!result.success) {
    return { ok: false, problems: formatIssues(result.error) };
  }
  return { ok: true, project: result.data as Project };
}

export type ParseChartContentResult =
  | { ok: true; content: ChartContent }
  | { ok: false; problems: string[] };

export function parseChartContent(input: unknown): ParseChartContentResult {
  const result = chartContentSchema.safeParse(input);
  if (!result.success) {
    return { ok: false, problems: formatIssues(result.error) };
  }
  return { ok: true, content: result.data as ChartContent };
}

export type ParseTextCardResult =
  | {
      ok: true;
      content: z.infer<typeof textCardContentSchema>;
      layout: z.infer<typeof textCardLayoutSchema>;
      animation: z.infer<typeof textCardAnimationSchema>;
    }
  | { ok: false; problems: string[] };

export function parseTextCard(parts: {
  content: unknown;
  layout: unknown;
  animation: unknown;
}): ParseTextCardResult {
  const content = textCardContentSchema.safeParse(parts.content);
  const layout = textCardLayoutSchema.safeParse(parts.layout);
  const animation = textCardAnimationSchema.safeParse(parts.animation);
  if (!content.success || !layout.success || !animation.success) {
    return {
      ok: false,
      problems: [
        ...(content.success ? [] : formatIssues(content.error)),
        ...(layout.success ? [] : formatIssues(layout.error)),
        ...(animation.success ? [] : formatIssues(animation.error)),
      ],
    };
  }
  return {
    ok: true,
    content: content.data,
    layout: layout.data,
    animation: animation.data,
  };
}

export type ParsePictureResult =
  | {
      ok: true;
      content: z.infer<typeof pictureContentSchema>;
      animation: z.infer<typeof pictureAnimationSchema>;
    }
  | { ok: false; problems: string[] };

export function parsePicture(parts: {
  content: unknown;
  animation: unknown;
}): ParsePictureResult {
  const content = pictureContentSchema.safeParse(parts.content);
  const animation = pictureAnimationSchema.safeParse(parts.animation);
  if (!content.success || !animation.success) {
    return {
      ok: false,
      problems: [
        ...(content.success ? [] : formatIssues(content.error)),
        ...(animation.success ? [] : formatIssues(animation.error)),
      ],
    };
  }
  return { ok: true, content: content.data, animation: animation.data };
}

export type ParseArticleResult =
  | {
      ok: true;
      content: z.infer<typeof articleContentSchema>;
      animation: z.infer<typeof articleAnimationSchema>;
    }
  | { ok: false; problems: string[] };

export function parseArticle(parts: {
  content: unknown;
  animation: unknown;
}): ParseArticleResult {
  const content = articleContentSchema.safeParse(parts.content);
  const animation = articleAnimationSchema.safeParse(parts.animation);
  if (!content.success || !animation.success) {
    return {
      ok: false,
      problems: [
        ...(content.success ? [] : formatIssues(content.error)),
        ...(animation.success ? [] : formatIssues(animation.error)),
      ],
    };
  }
  return { ok: true, content: content.data, animation: animation.data };
}

export type ParseTimelineResult =
  | {
      ok: true;
      content: z.infer<typeof timelineContentSchema>;
      animation: z.infer<typeof timelineAnimationSchema>;
    }
  | { ok: false; problems: string[] };

export function parseTimeline(parts: {
  content: unknown;
  animation: unknown;
}): ParseTimelineResult {
  const content = timelineContentSchema.safeParse(parts.content);
  const animation = timelineAnimationSchema.safeParse(parts.animation);
  if (!content.success || !animation.success) {
    return {
      ok: false,
      problems: [
        ...(content.success ? [] : formatIssues(content.error)),
        ...(animation.success ? [] : formatIssues(animation.error)),
      ],
    };
  }
  return { ok: true, content: content.data, animation: animation.data };
}

export type ParseMapResult =
  | {
      ok: true;
      content: z.infer<typeof mapContentSchema>;
      animation: z.infer<typeof mapAnimationSchema>;
    }
  | { ok: false; problems: string[] };

export function parseMap(parts: { content: unknown; animation: unknown }): ParseMapResult {
  const content = mapContentSchema.safeParse(parts.content);
  const animation = mapAnimationSchema.safeParse(parts.animation);
  if (!content.success || !animation.success) {
    return {
      ok: false,
      problems: [
        ...(content.success ? [] : formatIssues(content.error)),
        ...(animation.success ? [] : formatIssues(animation.error)),
      ],
    };
  }
  return { ok: true, content: content.data, animation: animation.data };
}

export type ParseVintageResult =
  | {
      ok: true;
      content: z.infer<typeof vintageContentSchema>;
      animation: z.infer<typeof vintageAnimationSchema>;
    }
  | { ok: false; problems: string[] };

export function parseVintage(parts: { content: unknown; animation: unknown }): ParseVintageResult {
  const content = vintageContentSchema.safeParse(parts.content);
  const animation = vintageAnimationSchema.safeParse(parts.animation);
  if (!content.success || !animation.success) {
    return {
      ok: false,
      problems: [
        ...(content.success ? [] : formatIssues(content.error)),
        ...(animation.success ? [] : formatIssues(animation.error)),
      ],
    };
  }
  return { ok: true, content: content.data, animation: animation.data };
}
