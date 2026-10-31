import { describe, expect, it } from 'vitest';
import { SAMPLE_PICTURE_PROJECT } from '../project';
import { presetCameraMove } from './camera';
import { presetContext } from './state';
import { treatmentsAreIdentity } from './treatments';
import { validatePicture } from './validate';

describe('picture sample project', () => {
  const project = SAMPLE_PICTURE_PROJECT;

  it('ships with treatments switched off', () => {
    expect(treatmentsAreIdentity(project.content.treatments)).toBe(true);
  });

  it('embeds a generated still with pixel dimensions', () => {
    const asset = project.assets[0];
    expect(project.compositionType).toBe('picture');
    expect(asset.kind).toBe('image');
    expect(asset.dataUrl?.startsWith('data:image/png;base64,')).toBe(true);
    expect(asset.width).toBe(2304);
    expect(asset.height).toBe(1536);
  });

  it('validates without errors', () => {
    const issues = validatePicture({
      content: project.content,
      canvas: project.canvas,
      assets: project.assets,
    });
    expect(issues.filter((issue) => issue.severity === 'error')).toEqual([]);
  });

  it('keeps the stored keyframes in step with the declared preset', () => {
    const context = presetContext(project);
    expect(context).not.toBeNull();
    if (!context) return;
    const generated = presetCameraMove(project.animation.preset, context);
    const pairs: Array<[typeof generated.start, typeof generated.start]> = [
      [project.content.camera.start, generated.start],
      [project.content.camera.end, generated.end],
    ];
    for (const [stored, expected] of pairs) {
      expect(stored.frame).toBe(expected.frame);
      expect(stored.zoom).toBeCloseTo(expected.zoom, 3);
      expect(stored.focusX).toBeCloseTo(expected.focusX, 3);
      expect(stored.focusY).toBeCloseTo(expected.focusY, 3);
    }
  });
});
