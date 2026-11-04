import type {
  MatchCutWords,
  MatchCutAnimation,
  MatchCutContent,
  MatchCutFinish,
  MatchCutShot,
  MatchCutStyle,
  MatchCutTransition,
} from '../types';

export function defaultMatchCutShot(anchorX = 0.5, anchorY = 0.5): MatchCutShot {
  return {
    kind: 'image',
    assetId: null,
    videoDuration: null,
    trimStart: 0,
    fit: 'cover',
    anchorX,
    anchorY,
    anchorSize: 0.25,
    rotation: 0,
    drift: 1.04,
  };
}

export function defaultMatchCutTransition(): MatchCutTransition {
  return {
    style: 'zoom',
    cutAt: 2.5,
    duration: 1.2,
    ramp: 'slow-fast-slow',
    rampStrength: 3,
    intensity: 3,
    direction: 'left',
    spinDegrees: 90,
  };
}

export function defaultMatchCutFinish(): MatchCutFinish {
  return MATCH_CUT_PRESETS[0].finish();
}

export function defaultMatchCutWords(): MatchCutWords {
  return {
    word: 'manufacturing',
    highlightStyle: 'marker',
    highlightColor: '#FFD23F',
    wordColor: '#111111',
    textColor: '#1C1C1C',
    pageColor: '#F4F1EA',
    pageTone: 'mixed',
    wordSize: 120,
    textScale: 0.62,
    cards: 10,
    sequenceSeconds: 3.5,
    mixFonts: true,
    lockWordFont: false,
    variation: 0.5,
    push: 1.04,
    source: 'random',
    customText: '',
    relatedWords: '',
    blur: 6,
    focusShape: 'spot',
    focusSize: 0.3,
    focusSoftness: 0.6,
    cutBlur: 0.3,
    roughness: 0.6,
    boil: true,
    seed: 1,
  };
}

export function defaultMatchCutContent(): MatchCutContent {
  return {
    mode: 'shots',
    words: defaultMatchCutWords(),
    shotA: defaultMatchCutShot(0.5, 0.5),
    shotB: defaultMatchCutShot(0.5, 0.5),
    transition: defaultMatchCutTransition(),
    finish: defaultMatchCutFinish(),
  };
}

export function defaultMatchCutAnimation(): MatchCutAnimation {
  return { fadeIn: 0.3, fadeOut: 0.4 };
}

export interface MatchCutPreset {
  id: string;
  label: string;
  description: string;
  /** The move this preset is built for; applying it switches to it. */
  style: MatchCutStyle;
  transition: Partial<MatchCutTransition>;
  finish: () => MatchCutFinish;
}

const finish = (patch: Partial<MatchCutFinish> & { presetId: string }): MatchCutFinish => ({
  motionBlur: 0.6,
  flash: 0,
  flashColor: '#FFFFFF',
  chromatic: 0.15,
  grain: 0.25,
  grainSize: 1.2,
  texture: 'none',
  textureAmount: 0.3,
  vignette: 0.25,
  lightLeak: 0,
  lightLeakColor: '#FF9A4A',
  shake: 0.15,
  ...patch,
});

/** Starting points that set the move and the finish together; everything stays editable. */
export const MATCH_CUT_PRESETS: MatchCutPreset[] = [
  {
    id: 'clean-zoom',
    label: 'Clean zoom',
    description: 'Push into the matching point and land on it in the next shot. Soft blur, light grain.',
    style: 'zoom',
    transition: { ramp: 'slow-fast-slow', rampStrength: 3, intensity: 3, duration: 1.2 },
    finish: () => finish({ presetId: 'clean-zoom' }),
  },
  {
    id: 'punch-in',
    label: 'Punch-in',
    description: 'Builds slowly then snaps through the cut with a flash, fringes and a jolt.',
    style: 'zoom',
    transition: { ramp: 'slow-fast', rampStrength: 4, intensity: 4.5, duration: 0.9 },
    finish: () => finish({ presetId: 'punch-in', motionBlur: 0.9, flash: 0.55, chromatic: 0.5, shake: 0.45, grain: 0.3 }),
  },
  {
    id: 'whip-pan',
    label: 'Whip pan',
    description: 'A fast sideways smear from one shot into the next.',
    style: 'whip',
    transition: { ramp: 'slow-fast-slow', rampStrength: 4, intensity: 1.5, duration: 0.7, direction: 'left' },
    finish: () => finish({ presetId: 'whip-pan', motionBlur: 1, chromatic: 0.3, shake: 0.2 }),
  },
  {
    id: 'spin-through',
    label: 'Spin through',
    description: 'Zoom with a quarter turn, for round shapes that match.',
    style: 'spin',
    transition: { ramp: 'slow-fast-slow', rampStrength: 3, intensity: 2.5, duration: 1.1, spinDegrees: 90 },
    finish: () => finish({ presetId: 'spin-through', motionBlur: 0.8, chromatic: 0.3 }),
  },
  {
    id: 'iris-open',
    label: 'Iris open',
    description: 'The next shot opens out of the matching shape.',
    style: 'iris',
    transition: { ramp: 'fast-slow', rampStrength: 2.5, intensity: 1.6, duration: 1.2 },
    finish: () => finish({ presetId: 'iris-open', motionBlur: 0.3, chromatic: 0.1, shake: 0 }),
  },
  {
    id: 'archive-film',
    label: 'Archive film',
    description: 'A match dissolve on paper-textured, grainy film with a warm light leak.',
    style: 'dissolve',
    transition: { ramp: 'slow-fast-slow', rampStrength: 2, intensity: 1.5, duration: 1.6 },
    finish: () =>
      finish({
        presetId: 'archive-film',
        motionBlur: 0.3,
        chromatic: 0,
        grain: 0.55,
        grainSize: 1.8,
        texture: 'paper',
        textureAmount: 0.45,
        vignette: 0.5,
        lightLeak: 0.45,
        shake: 0,
      }),
  },
  {
    id: 'dreamy',
    label: 'Dreamy',
    description: 'Slow match dissolve with a bloom of light at the cut.',
    style: 'dissolve',
    transition: { ramp: 'fast-slow', rampStrength: 2, intensity: 1.3, duration: 2 },
    finish: () => finish({ presetId: 'dreamy', motionBlur: 0.5, flash: 0.3, flashColor: '#FFF4E0', chromatic: 0.1, lightLeak: 0.3, shake: 0 }),
  },
];

export function matchCutPresetById(id: string): MatchCutPreset | null {
  return MATCH_CUT_PRESETS.find((preset) => preset.id === id) ?? null;
}

export const MATCH_CUT_LIMITS = {
  durationMin: 0.2,
  durationMax: 6,
  intensityMin: 1,
  intensityMax: 8,
  rampMin: 1,
  rampMax: 6,
} as const;
