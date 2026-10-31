import { describe, expect, it } from 'vitest';
import type { AssetRef, CanvasSettings, PictureTreatments } from '../types';
import { defaultTreatments, treatmentStyle, treatmentsAreIdentity } from './treatments';
import { treatmentIssues, validatePicture } from './validate';
import type { PictureContent } from '../types';

const canvas: CanvasSettings = { width: 1920, height: 1080, fps: 30, durationInFrames: 150 };

const asset: AssetRef = {
  id: 'still',
  kind: 'image',
  name: 'Still.png',
  relativePath: 'embedded/still.png',
  mimeType: 'image/png',
  width: 2400,
  height: 1600,
  dataUrl: 'data:image/png;base64,AAAA',
  bytes: 4096,
};

function content(overrides: Partial<PictureContent> = {}): PictureContent {
  return {
    assetId: 'still',
    camera: {
      start: { frame: 15, zoom: 1, focusX: 0.5, focusY: 0.5 },
      end: { frame: 105, zoom: 1.25, focusX: 0.5, focusY: 0.5 },
      intermediates: [],
      easing: 'ease-in-out',
      clampToBounds: true,
    },
    focalPoint: { x: 0.5, y: 0.5 },
    treatments: defaultTreatments(),
    ...overrides,
  };
}

const codes = (issues: { code: string }[]) => issues.map((issue) => issue.code);
const errors = (issues: { severity: string }[]) =>
  issues.filter((issue) => issue.severity === 'error');

describe('validatePicture', () => {
  it('accepts a framed still with no treatments', () => {
    const issues = validatePicture({ content: content(), canvas, assets: [asset] });
    expect(issues).toEqual([]);
  });

  it('reports an error when nothing has been imported', () => {
    const issues = validatePicture({
      content: content({ assetId: null }),
      canvas,
      assets: [asset],
    });
    expect(errors(issues)).toHaveLength(1);
    expect(codes(issues)).toContain('no-image');
  });

  it('reports an error when the referenced asset is missing', () => {
    const issues = validatePicture({ content: content(), canvas, assets: [] });
    expect(codes(issues)).toContain('image-missing');
    expect(errors(issues)).toHaveLength(1);
  });

  it('reports an error when the asset has no embedded pixels', () => {
    const issues = validatePicture({
      content: content(),
      canvas,
      assets: [{ ...asset, dataUrl: null }],
    });
    expect(codes(issues)).toContain('image-data-missing');
  });

  it('rejects a zoom that would show blank edges', () => {
    const issues = validatePicture({
      content: content({
        camera: {
          start: { frame: 0, zoom: 0.8, focusX: 0.5, focusY: 0.5 },
          end: { frame: 30, zoom: 1, focusX: 0.5, focusY: 0.5 },
          intermediates: [],
          easing: 'linear',
          clampToBounds: true,
        },
      }),
      canvas,
      assets: [asset],
    });
    expect(codes(issues)).toContain('zoom-too-low');
  });

  it('warns about keyframes outside the composition', () => {
    const issues = validatePicture({
      content: content({
        camera: {
          start: { frame: 0, zoom: 1, focusX: 0.5, focusY: 0.5 },
          end: { frame: 400, zoom: 1.2, focusX: 0.5, focusY: 0.5 },
          intermediates: [],
          easing: 'linear',
          clampToBounds: true,
        },
      }),
      canvas,
      assets: [asset],
    });
    expect(codes(issues)).toContain('keyframe-range');
  });

  it('warns when a keyframe has to be clamped back inside the safe area', () => {
    const issues = validatePicture({
      content: content({
        camera: {
          start: { frame: 0, zoom: 1.4, focusX: 0.02, focusY: 0.5 },
          end: { frame: 30, zoom: 1.4, focusX: 0.98, focusY: 0.5 },
          intermediates: [],
          easing: 'linear',
          clampToBounds: true,
        },
      }),
      canvas,
      assets: [asset],
    });
    expect(codes(issues)).toContain('focus-clamped');
    expect(errors(issues)).toHaveLength(0);
  });

  it('warns when a tight zoom upscales a small source', () => {
    const issues = validatePicture({
      content: content(),
      canvas,
      assets: [{ ...asset, width: 1200, height: 800 }],
    });
    expect(codes(issues)).toContain('resolution-low');
  });

  it('warns about duplicate and unsorted keyframes', () => {
    const issues = validatePicture({
      content: content({
        camera: {
          start: { frame: 60, zoom: 1.2, focusX: 0.5, focusY: 0.5 },
          end: { frame: 20, zoom: 1.2, focusX: 0.5, focusY: 0.5 },
          intermediates: [{ frame: 20, zoom: 1.1, focusX: 0.5, focusY: 0.5 }],
          easing: 'linear',
          clampToBounds: true,
        },
      }),
      canvas,
      assets: [asset],
    });
    expect(codes(issues)).toContain('keyframe-order');
    expect(codes(issues)).toContain('keyframe-duplicate');
    expect(errors(issues)).toHaveLength(0);
  });

  it('warns about a very large embedded still', () => {
    const issues = validatePicture({
      content: content(),
      canvas,
      assets: [{ ...asset, dataUrl: 'x'.repeat(13 * 1024 * 1024), bytes: null }],
    });
    expect(codes(issues)).toContain('asset-large');
  });
});

describe('treatmentStyle', () => {
  it('is disabled at the defaults', () => {
    const style = treatmentStyle(defaultTreatments());
    expect(treatmentsAreIdentity(defaultTreatments())).toBe(true);
    expect(style.filter).toBe('none');
    expect(style.vignetteOpacity).toBe(0);
    expect(style.grainOpacity).toBe(0);
  });

  it('maps each treatment to a CSS effect', () => {
    const style = treatmentStyle({
      brightness: 20,
      contrast: -10,
      saturation: -100,
      vignette: 50,
      filmGrain: 50,
      blur: 4,
    });
    expect(style.filter).toBe('blur(4px) brightness(1.200) contrast(0.900) saturate(0.000)');
    expect(style.vignetteOpacity).toBeCloseTo(0.425, 6);
    expect(style.grainOpacity).toBeCloseTo(0.2, 6);
  });

  it('clamps values that fall outside the studio range', () => {
    const inside = treatmentStyle(defaultTreatments());
    const outside = treatmentStyle({
      brightness: 400,
      contrast: -400,
      saturation: 5,
      vignette: 900,
      filmGrain: -5,
      blur: 99,
    });
    expect(inside.filter).toBe('none');
    expect(outside.filter).toBe('blur(20px) brightness(1.600) contrast(0.400) saturate(1.050)');
    expect(outside.vignetteOpacity).toBeCloseTo(0.85, 6);
    expect(outside.grainOpacity).toBe(0);
  });
});

describe('treatmentIssues', () => {
  it('flags out-of-range values and non-numbers', () => {
    const issues = treatmentIssues({
      brightness: 120,
      contrast: Number.NaN,
      saturation: 0,
      vignette: 0,
      filmGrain: 0,
      blur: 0,
    } as PictureTreatments);
    expect(codes(issues)).toEqual(['treatment-out-of-range', 'treatment-invalid']);
  });

  it('warns when heavy blur and grain are stacked', () => {
    const issues = treatmentIssues({
      brightness: 0,
      contrast: 0,
      saturation: 0,
      vignette: 0,
      filmGrain: 80,
      blur: 14,
    });
    expect(codes(issues)).toContain('treatments-heavy');
  });
});
