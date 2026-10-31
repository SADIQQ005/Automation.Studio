import { describe, expect, it } from 'vitest';
import { SAMPLE_ARTICLE_PROJECT } from '../project';
import { parseArticle } from '../schema';
import { articleImageSize } from './state';
import { validateArticle } from './validate';

describe('article sample project', () => {
  const project = SAMPLE_ARTICLE_PROJECT;

  it('embeds a generated document page with pixel dimensions', () => {
    const asset = project.assets[0];
    expect(project.compositionType).toBe('article');
    expect(asset.kind).toBe('document');
    expect(asset.dataUrl?.startsWith('data:image/png;base64,')).toBe(true);
    expect(asset.width).toBe(1600);
    expect(asset.height).toBe(2200);
    expect(project.content.layoutMode).toBe('source-image');
    expect(project.content.assetId).toBe(asset.id);
  });

  it('validates without errors', () => {
    const issues = validateArticle({
      content: project.content,
      animation: project.animation,
      canvas: project.canvas,
      assets: project.assets,
    });
    expect(issues.filter((issue) => issue.severity === 'error')).toEqual([]);
  });

  it('ships without default marks', () => {
    expect(project.content.annotations).toEqual([]);
  });

  it('keeps the camera move inside the composition', () => {
    const { camera } = project.content;
    const keyframes = [camera.start, ...camera.intermediates, camera.end];
    keyframes.forEach((keyframe) => {
      expect(keyframe.frame).toBeGreaterThanOrEqual(0);
      expect(keyframe.frame).toBeLessThanOrEqual(project.canvas.durationInFrames);
      expect(keyframe.zoom).toBeGreaterThanOrEqual(1);
    });
    const { startFrame, durationInFrames, holdFrames } = project.animation;
    expect(startFrame + durationInFrames + holdFrames).toBeLessThanOrEqual(
      project.canvas.durationInFrames,
    );
  });

  it('frames the portrait page from the portrait source, not the canvas', () => {
    expect(articleImageSize(project)).toEqual({ width: 1600, height: 2200 });
  });

  it('round-trips through the project parser', () => {
    const result = parseArticle({
      content: project.content,
      animation: project.animation,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.content.annotations).toHaveLength(0);
    expect(result.animation.preset).toBe('custom');
  });
});
