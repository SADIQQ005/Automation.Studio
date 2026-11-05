import type { VintageLook } from '../types';

export interface VintageLookPreset {
  id: string;
  name: string;
  description: string;
  look: VintageLook;
}

const base: Omit<VintageLook, 'presetId'> = {
  monochrome: 1,
  tintColor: '#704214',
  tintStrength: 0,
  brightness: 1,
  contrast: 1.2,
  fade: 0.08,
  blur: 0.4,
  vignetteShape: 'box',
  vignetteAmount: 0.75,
  vignetteSize: 0.3,
  vignetteSoftness: 0.7,
  cornerRadius: 36,
  edgeSoftness: 22,
  grainAmount: 0.35,
  grainSize: 1.2,
  flicker: 0.25,
  weave: 1,
  scratches: 0.2,
  dust: 0.25,
  filmRate: 0,
};

const preset = (
  id: string,
  name: string,
  description: string,
  look: Partial<Omit<VintageLook, 'presetId'>>,
): VintageLookPreset => ({ id, name, description, look: { ...base, ...look, presetId: id } });

/**
 * Starting points only: every value stays editable, and editing one marks the
 * look as custom.
 */
export const VINTAGE_PRESETS: VintageLookPreset[] = [
  preset('silent-1920s', '1920s silent film', 'Warm-toned black and white, a heavy shadow box, rounded gate, strong flicker, scratches and dust, 18 fps judder.', {
    tintColor: '#704214',
    tintStrength: 0.3,
    brightness: 1.05,
    contrast: 1.35,
    fade: 0.12,
    blur: 0.7,
    vignetteShape: 'box',
    vignetteAmount: 0.9,
    vignetteSize: 0.36,
    vignetteSoftness: 0.75,
    cornerRadius: 56,
    edgeSoftness: 34,
    grainAmount: 0.55,
    grainSize: 1.6,
    flicker: 0.55,
    weave: 2.5,
    scratches: 0.55,
    dust: 0.6,
    filmRate: 18,
  }),
  preset('newsreel-1940s', '1940s newsreel', 'Crisp neutral black and white, a firm shadow box, light flicker and wear.', {
    tintStrength: 0,
    contrast: 1.28,
    fade: 0.05,
    blur: 0.35,
    vignetteAmount: 0.75,
    vignetteSize: 0.28,
    vignetteSoftness: 0.65,
    cornerRadius: 40,
    edgeSoftness: 24,
    grainAmount: 0.4,
    grainSize: 1.2,
    flicker: 0.3,
    weave: 1.2,
    scratches: 0.25,
    dust: 0.3,
    filmRate: 24,
  }),
  preset('archival-television', 'Archival television', 'Worn broadcast footage for the old-TV window: colour pulled back by a quarter, lifted blacks, warm highlights, fine grain, the odd dust speck and one-frame scratch, a light flicker.', {
    monochrome: 0.25,
    tintColor: '#A0783C',
    tintStrength: 0.1,
    brightness: 1.03,
    contrast: 1.1,
    fade: 0.16,
    blur: 0.5,
    vignetteShape: 'box',
    vignetteAmount: 0.35,
    vignetteSize: 0.22,
    vignetteSoftness: 0.75,
    cornerRadius: 40,
    edgeSoftness: 0,
    grainAmount: 0.3,
    grainSize: 1.3,
    flicker: 0.12,
    weave: 0.6,
    scratches: 0.1,
    dust: 0.22,
    filmRate: 0,
  }),
  preset('faded-photo', 'Faded photograph', 'Soft, milky blacks and a gentle oval vignette, no film movement. Best for stills.', {
    tintColor: '#8A6A4A',
    tintStrength: 0.22,
    contrast: 1.02,
    fade: 0.3,
    blur: 0.3,
    vignetteShape: 'oval',
    vignetteAmount: 0.6,
    vignetteSize: 0.42,
    vignetteSoftness: 0.9,
    cornerRadius: 24,
    edgeSoftness: 18,
    grainAmount: 0.28,
    grainSize: 1,
    flicker: 0,
    weave: 0,
    scratches: 0,
    dust: 0.12,
  }),
  preset('sepia-archive', 'Sepia archive', 'Brown-toned archive print with an oval vignette and light wear.', {
    tintColor: '#6B4423',
    tintStrength: 0.62,
    contrast: 1.15,
    fade: 0.14,
    vignetteShape: 'oval',
    vignetteAmount: 0.7,
    vignetteSize: 0.38,
    vignetteSoftness: 0.8,
    cornerRadius: 40,
    edgeSoftness: 26,
    grainAmount: 0.35,
    flicker: 0.12,
    weave: 0.5,
    scratches: 0.1,
    dust: 0.25,
  }),
  preset('clean-bw', 'Clean black and white', 'A modern black and white grade with a light shadow box and fine grain.', {
    tintStrength: 0,
    contrast: 1.15,
    fade: 0,
    blur: 0,
    vignetteAmount: 0.45,
    vignetteSize: 0.22,
    vignetteSoftness: 0.85,
    cornerRadius: 24,
    edgeSoftness: 12,
    grainAmount: 0.15,
    grainSize: 0.9,
    flicker: 0,
    weave: 0,
    scratches: 0,
    dust: 0,
  }),
  preset('worn-reel', 'Worn reel', 'A badly worn print: deep shadow box, heavy grain, scratches, dust and unsteady exposure.', {
    tintColor: '#5C4A32',
    tintStrength: 0.2,
    brightness: 1.08,
    contrast: 1.45,
    fade: 0.18,
    blur: 0.9,
    vignetteAmount: 1,
    vignetteSize: 0.42,
    vignetteSoftness: 0.7,
    cornerRadius: 64,
    edgeSoftness: 42,
    grainAmount: 0.75,
    grainSize: 2,
    flicker: 0.8,
    weave: 3.5,
    scratches: 0.85,
    dust: 0.9,
    filmRate: 16,
  }),
];

export const DEFAULT_VINTAGE_PRESET_ID = 'silent-1920s';

export function vintagePresetById(id: string): VintageLookPreset | undefined {
  return VINTAGE_PRESETS.find((entry) => entry.id === id);
}

export function defaultVintageLook(): VintageLook {
  return { ...(vintagePresetById(DEFAULT_VINTAGE_PRESET_ID) ?? VINTAGE_PRESETS[0]).look };
}
