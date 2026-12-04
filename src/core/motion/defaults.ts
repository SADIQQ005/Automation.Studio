import type {
  MotionAnchor,
  MotionAnimation,
  MotionCameraKey,
  MotionContent,
  MotionElement,
  MotionElementKind,
  MotionPalette,
} from '../types';

let counter = 0;

/** A unique id for a new element; only called from the editor and the story builder, never while rendering. */
export function motionId(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}

/** Flat infographic colours: dark ink, a warm field, and restrained berry and teal accents. */
export function defaultMotionPalette(): MotionPalette {
  return {
    accent: '#963A5B',
    ink: '#292927',
    muted: '#6F777C',
    onAccent: '#FFFFFF',
    card: '#F1F1EB',
    highlight: '#5D9296',
    pen: '#963A5B',
  };
}

export function anchorAt(x: number, y: number): MotionAnchor {
  return { elementId: null, side: 'auto', x, y };
}

export function anchorTo(elementId: string, side: MotionAnchor['side'] = 'auto'): MotionAnchor {
  return { elementId, side, x: 0, y: 0 };
}

const BASE: Omit<MotionElement, 'id' | 'name' | 'kind'> = {
  enabled: true,
  x: 960,
  y: 540,
  width: 420,
  height: 320,
  rotation: 0,
  opacity: 1,
  enter: 'fade',
  enterAt: 0.5,
  enterDuration: 0.6,
  exit: 'fade',
  exitAt: null,
  exitDuration: 0.4,
  easing: 'ease-out-cubic',
  loop: 'none',
  loopAmount: 0.5,
  assetId: null,
  fit: 'contain',
  blendWhite: true,
  grayscale: 0,
  cornerRadius: 0,
  shadow: false,
  disc: false,
  discColor: null,
  discScale: 0.9,
  text: '',
  subtext: '',
  note: '',
  textStyle: 'plain',
  font: 'sans',
  fontSize: 44,
  fontWeight: 600,
  color: null,
  fill: null,
  align: 'center',
  uppercase: false,
  letterSpacing: 0,
  countUp: false,
  iconAssetId: null,
  from: anchorAt(560, 540),
  to: anchorAt(1360, 540),
  sources: [],
  curve: 0.25,
  arrowStyle: 'editorial',
  strokeWidth: 4,
  strokeColor: null,
  head: true,
  waviness: 0.5,
  dotStart: false,
  dotEnd: false,
  shape: 'disc',
  softness: 0,
  meterStyle: 'bar',
  value: 72,
  valueMax: 100,
  valuePrefix: '',
  valueSuffix: '%',
  valueDecimals: 0,
  segments: 0,
  trackColor: null,
  showValue: true,
  flagCode: 'US',
  flagShape: 'rect',
  flagPole: false,
  pulseStyle: 'ring',
  pulseColor: null,
  pulseSpeed: 0.9,
  pulseIntensity: 1.2,
  pulseTarget: null,
};

/** Sensible starting values for each kind, so a new element looks right before it is touched. */
const KIND_DEFAULTS: Record<MotionElementKind, Partial<MotionElement>> = {
  image: { width: 520, height: 400, enter: 'fade', loop: 'drift', loopAmount: 0.3 },
  text: { width: 760, height: 80, enter: 'rise', text: 'Your text', textStyle: 'highlight', font: 'serif', fontSize: 44, fontWeight: 700 },
  stat: {
    width: 560,
    height: 270,
    enter: 'rise',
    text: '4.2 MILLION',
    subtext: 'Scientists & engineers',
    note: 'Largest workforce in the EU',
    textStyle: 'number',
    font: 'serif',
    fontSize: 64,
    fontWeight: 700,
    align: 'left',
    countUp: true,
  },
  meter: {
    width: 560,
    height: 170,
    enter: 'fade',
    text: 'Renewable electricity',
    subtext: 'Share of the grid',
    note: '',
    font: 'sans',
    fontSize: 46,
    fontWeight: 700,
    align: 'left',
    value: 72,
    valueMax: 100,
    valueSuffix: '%',
    countUp: true,
  },
  flag: {
    width: 300,
    height: 230,
    enter: 'pop',
    flagCode: 'US',
    text: 'United States',
    font: 'sans',
    fontSize: 30,
    fontWeight: 600,
    align: 'center',
    blendWhite: false,
    cornerRadius: 4,
  },
  pulse: {
    width: 280,
    height: 280,
    enter: 'fade',
    pulseStyle: 'ring',
    pulseSpeed: 0.9,
    pulseIntensity: 1.2,
    strokeWidth: 4,
    opacity: 1,
  },
  arrow: { enter: 'draw', enterDuration: 0.8, width: 0, height: 0, arrowStyle: 'editorial', strokeWidth: 4, curve: 0.3 },
  flow: { enter: 'draw', enterDuration: 1.6, width: 0, height: 0, strokeWidth: 22, waviness: 0.55, head: true, curve: 0 },
  line: { enter: 'draw', enterDuration: 0.5, width: 0, height: 0, arrowStyle: 'dashed', strokeWidth: 2, head: false, dotEnd: true, curve: 0 },
  shape: { width: 260, height: 150, enter: 'draw', enterDuration: 0.7, shape: 'pen-circle', strokeWidth: 6, softness: 0, opacity: 1 },
  country: { width: 560, height: 520, enter: 'pop', enterDuration: 0.7, countryId: 'FRA', text: 'FRANCE', font: 'condensed', fontSize: 64, fontWeight: 700, uppercase: true },
  branches: { width: 760, height: 420, enter: 'draw', enterDuration: 0.9, font: 'condensed', fontSize: 44, fontWeight: 700, uppercase: true, align: 'left', strokeWidth: 4, items: [] },
  person: { width: 300, height: 560, enter: 'rise', enterDuration: 0.6, text: 'First Last', subtext: '', font: 'sans', fontSize: 34, fontWeight: 700 },
  node: { width: 220, height: 220, enter: 'pop', enterDuration: 0.5, text: '', font: 'sans', fontSize: 30, fontWeight: 600 },
  wire: { width: 10, height: 10, enter: 'draw', enterDuration: 0.7, text: '', font: 'sans', fontSize: 26, fontWeight: 700, strokeWidth: 3.5, curve: 0 },
  tray: { width: 420, height: 160, enter: 'pop', enterDuration: 0.5, text: '', font: 'sans', fontSize: 26, fontWeight: 600, items: [] },
  grid: { width: 520, height: 650, enter: 'pop', enterDuration: 1.2, count: 12 },
  parallax: { width: 1920, height: 1080, enter: 'fade', enterDuration: 0.5 },
  compare: { width: 1920, height: 1080, enter: 'fade', enterDuration: 0.5 },
  hexagon: { width: 1920, height: 1080, enter: 'fade', enterDuration: 0.6 },
  stack: { width: 380, height: 260, enter: 'rise', enterDuration: 1.2, count: 8 },
  chain: { width: 1000, height: 420, enter: 'type', enterDuration: 0.9, font: 'mono', fontSize: 46, fontWeight: 600, align: 'center', strokeWidth: 3, items: [] },
  balance: {
    width: 900,
    height: 620,
    enter: 'rise',
    enterDuration: 0.8,
    panLeft: null,
    panRight: null,
    pansLoadAt: null,
    tip: 0,
    tipAt: null,
    tipSeconds: 1.4,
    panSwapSide: null,
    panSwapFrom: null,
    panSwapAt: null,
    panSwapSeconds: 0.6,
  },
};

export function newMotionElement(kind: MotionElementKind, overrides: Partial<MotionElement> = {}): MotionElement {
  return {
    ...BASE,
    ...KIND_DEFAULTS[kind],
    from: { ...BASE.from },
    to: { ...BASE.to },
    sources: [],
    id: motionId(kind),
    name: overrides.name ?? kind,
    kind,
    ...overrides,
  };
}

export function newCameraKey(at: number, x = 960, y = 540, zoom = 1): MotionCameraKey {
  return { id: motionId('cam'), at, x, y, zoom };
}

export function defaultMotionContent(): MotionContent {
  return {
    elements: [],
    camera: [],
    cameraEasing: 'ease-in-out-cubic',
    drift: 0.04,
    // The blurred echo belonged to the old look; it stays available but starts off.
    echo: { enabled: false, opacity: 0.1, blur: 12, scale: 1.3 },
    palette: defaultMotionPalette(),
    story: '',
    storyEnter: 'fade',
    storyEnterSeconds: 0.6,
  };
}

export function defaultMotionAnimation(): MotionAnimation {
  return { fadeIn: 0.3, fadeOut: 0.4 };
}

/** Every element the schema has to fill in for an older or hand-written project. */
export const MOTION_ELEMENT_DEFAULTS = BASE;
