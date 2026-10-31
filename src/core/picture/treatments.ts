import type { PictureTreatmentKeyframe, PictureTreatments } from '../types';
import { clamp } from '../animation';

export interface TreatmentField {
  id: keyof PictureTreatments;
  label: string;
  min: number;
  max: number;
  step: number;
  suffix: string;
  hint: string;
}

export const TREATMENT_FIELDS: TreatmentField[] = [
  {
    id: 'brightness',
    label: 'Brightness',
    min: -60,
    max: 60,
    step: 1,
    suffix: '%',
    hint: 'Lifts or lowers the whole frame without clipping the source.',
  },
  {
    id: 'contrast',
    label: 'Contrast',
    min: -60,
    max: 60,
    step: 1,
    suffix: '%',
    hint: 'Separates the midtones; useful for flat scans and archive frames.',
  },
  {
    id: 'saturation',
    label: 'Saturation',
    min: -100,
    max: 60,
    step: 1,
    suffix: '%',
    hint: 'Drains colour at -100 for newsprint or archive treatments.',
  },
  {
    id: 'vignette',
    label: 'Vignette',
    min: 0,
    max: 100,
    step: 1,
    suffix: '%',
    hint: 'Darkens the corners to pull the eye toward the focal point.',
  },
  {
    id: 'filmGrain',
    label: 'Film grain',
    min: 0,
    max: 100,
    step: 1,
    suffix: '%',
    hint: 'Deterministic grain, so every export is byte-for-byte repeatable.',
  },
  {
    id: 'blur',
    label: 'Gentle blur',
    min: 0,
    max: 20,
    step: 0.5,
    suffix: 'px',
    hint: 'Softens the source; the focal point stays sharp when framed tight.',
  },
];

export function defaultTreatments(): PictureTreatments {
  return {
    brightness: 0,
    contrast: 0,
    saturation: 0,
    vignette: 0,
    filmGrain: 0,
    blur: 0,
  };
}

export function treatmentsAreIdentity(treatments: PictureTreatments): boolean {
  return TREATMENT_FIELDS.every((field) => treatments[field.id] === 0);
}

export function activeTreatmentLabels(treatments: PictureTreatments): string[] {
  return TREATMENT_FIELDS.filter((field) => treatments[field.id] !== 0).map(
    (field) => field.label,
  );
}

function fieldClamp(id: keyof PictureTreatments, value: number): number {
  const field = TREATMENT_FIELDS.find((entry) => entry.id === id);
  if (!field) return value;
  return clamp(value, field.min, field.max);
}

export interface TreatmentStyle {
  filter: string;
  vignetteOpacity: number;
  grainOpacity: number;
}

export function treatmentsAt(
  base: PictureTreatments,
  keyframes: PictureTreatmentKeyframe[] | undefined,
  frame: number,
): PictureTreatments {
  if (!keyframes || keyframes.length === 0) return base;
  const sorted = [...keyframes].sort((a, b) => a.frame - b.frame);
  const fields: (keyof PictureTreatments)[] = [
    'brightness',
    'contrast',
    'saturation',
    'vignette',
    'filmGrain',
    'blur',
  ];
  const next: PictureTreatments = { ...base };
  if (frame <= sorted[0].frame) {
    const kf = sorted[0];
    for (const field of fields) {
      if (kf[field] !== undefined) next[field] = kf[field] as number;
    }
    return next;
  }
  const last = sorted[sorted.length - 1];
  if (frame >= last.frame) {
    for (const field of fields) {
      if (last[field] !== undefined) next[field] = last[field] as number;
    }
    return next;
  }
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (frame >= a.frame && frame <= b.frame) {
      const span = Math.max(1, b.frame - a.frame);
      const t = (frame - a.frame) / span;
      for (const field of fields) {
        const av = a[field];
        const bv = b[field];
        if (av !== undefined && bv !== undefined) {
          next[field] = av + (bv - av) * t;
        } else if (av !== undefined) {
          next[field] = av;
        }
      }
      break;
    }
  }
  return next;
}

export function treatmentStyle(treatments: PictureTreatments): TreatmentStyle {
  const brightness = fieldClamp('brightness', treatments.brightness) / 100;
  const contrast = fieldClamp('contrast', treatments.contrast) / 100;
  const saturation = fieldClamp('saturation', treatments.saturation) / 100;
  const blur = fieldClamp('blur', treatments.blur);

  const filters: string[] = [];
  if (blur > 0) filters.push(`blur(${blur}px)`);
  if (brightness !== 0) filters.push(`brightness(${(1 + brightness).toFixed(3)})`);
  if (contrast !== 0) filters.push(`contrast(${(1 + contrast).toFixed(3)})`);
  if (saturation !== 0) filters.push(`saturate(${(1 + saturation).toFixed(3)})`);

  return {
    filter: filters.length > 0 ? filters.join(' ') : 'none',
    vignetteOpacity: (fieldClamp('vignette', treatments.vignette) / 100) * 0.85,
    grainOpacity: (fieldClamp('filmGrain', treatments.filmGrain) / 100) * 0.4,
  };
}
