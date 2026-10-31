import { describe, expect, it } from 'vitest';
import { SAMPLE_VINTAGE_PROJECT } from '../project';
import { parseProject } from '../schema';
import type { VintageProject } from '../types';
import { withScaledDuration } from '../utils';
import {
  blackOverlayAt,
  dustAt,
  edgeMaskStyle,
  filmFrameAt,
  flickerAt,
  mediaRect,
  pictureArea,
  pictureFilter,
  scratchesAt,
  textOpacityAt,
  vignetteStyle,
  weaveAt,
  zoomAt,
} from './effects';
import { mediaRelativePath, mediaUrl, safeMediaFileName, videoMimeFor } from './media';
import { VINTAGE_PRESETS, defaultVintageLook, vintagePresetById } from './presets';
import { validateVintage, vintageVideoFrames } from './validate';
import { parseRange, storedMediaName } from '../../../server/mediaApi';

const canvas = { width: 1920, height: 1080, fps: 30, durationInFrames: 150 };

describe('vintage effects', () => {
  it('holds pictures at a low film rate and plays every frame when smooth', () => {
    expect(filmFrameAt(10, 30, 0)).toEqual({ index: 10, sourceFrame: 10 });
    const held = [0, 1, 2, 3, 4].map((frame) => filmFrameAt(frame, 30, 15).index);
    expect(held).toEqual([0, 0, 1, 1, 2]);
    expect(filmFrameAt(5, 30, 15).sourceFrame).toBe(4);
    expect(filmFrameAt(5, 30, 30).index).toBe(5);
  });

  it('is deterministic: the same film frame always gets the same wear', () => {
    expect(flickerAt(17, 0.6)).toBe(flickerAt(17, 0.6));
    expect(weaveAt(17, 3)).toEqual(weaveAt(17, 3));
    expect(scratchesAt(17, 0.8, 1440, 1080)).toEqual(scratchesAt(17, 0.8, 1440, 1080));
    expect(dustAt(17, 0.8, 1440, 1080)).toEqual(dustAt(17, 0.8, 1440, 1080));
  });

  it('switches every effect off at zero and keeps them within sensible bounds', () => {
    expect(flickerAt(3, 0)).toBe(1);
    expect(weaveAt(3, 0)).toEqual({ x: 0, y: 0 });
    expect(scratchesAt(3, 0, 100, 100)).toHaveLength(0);
    expect(dustAt(3, 0, 100, 100)).toHaveLength(0);
    for (let index = 0; index < 200; index += 1) {
      const flicker = flickerAt(index, 1);
      expect(flicker).toBeGreaterThan(0.75);
      expect(flicker).toBeLessThan(1.25);
      const weave = weaveAt(index, 2);
      expect(Math.abs(weave.x)).toBeLessThanOrEqual(2);
      for (const scratch of scratchesAt(index, 1, 1440, 1080)) {
        expect(scratch.bottom).toBeGreaterThan(scratch.top);
        expect(scratch.bottom).toBeLessThanOrEqual(1080);
      }
    }
  });

  it('shows more scratches and dust as the amount rises', () => {
    const count = (amount: number, fn: (index: number, amount: number, width: number, height: number) => unknown[]) =>
      Array.from({ length: 300 }, (_, index) => fn(index, amount, 1440, 1080).length).reduce((a, b) => a + b, 0);
    expect(count(1, scratchesAt)).toBeGreaterThan(count(0.2, scratchesAt));
    expect(count(1, dustAt)).toBeGreaterThan(count(0.2, dustAt));
  });

  it('centres an old-film frame with bars at the sides', () => {
    expect(pictureArea('full', canvas)).toEqual({ x: 0, y: 0, width: 1920, height: 1080 });
    const academy = pictureArea('4:3', canvas);
    expect(academy.height).toBe(1080);
    expect(academy.width).toBe(1440);
    expect(academy.x).toBe(240);
  });

  it('fits the source by cover or contain and never shows an edge when covering', () => {
    const area = { x: 0, y: 0, width: 1440, height: 1080 };
    const cover = mediaRect('cover', area, 1920, 1080, 1, 0, 0.5);
    expect(cover.height).toBeCloseTo(1080);
    expect(cover.x).toBeLessThanOrEqual(0);
    expect(cover.x + cover.width).toBeGreaterThanOrEqual(1440);
    const contain = mediaRect('contain', area, 1920, 1080);
    expect(contain.width).toBeCloseTo(1440);
    expect(contain.y).toBeGreaterThan(0);
    const zoomed = mediaRect('cover', area, 1920, 1080, 1.5, 1, 1);
    expect(zoomed.x + zoomed.width).toBeCloseTo(1440);
    expect(zoomed.y + zoomed.height).toBeCloseTo(1080);
  });

  it('pushes in on a still and fades from and to black', () => {
    expect(zoomAt(0, 100, 1, 1.2)).toBeCloseTo(1);
    expect(zoomAt(99, 100, 1, 1.2)).toBeCloseTo(1.2);
    const animation = { fadeInFrames: 10, fadeOutFrames: 10 };
    expect(blackOverlayAt(0, 100, animation)).toBe(1);
    expect(blackOverlayAt(50, 100, animation)).toBe(0);
    expect(blackOverlayAt(99, 100, animation)).toBe(1);
    expect(blackOverlayAt(5, 100, animation)).toBeCloseTo(0.5);
  });

  it('builds a box or oval shadow and the picture filter', () => {
    const look = defaultVintageLook();
    expect(vignetteStyle(look, { x: 0, y: 0, width: 1440, height: 1080 }).boxShadow).toContain('inset');
    expect(vignetteStyle({ ...look, vignetteShape: 'oval' }, { x: 0, y: 0, width: 1440, height: 1080 }).background).toContain('radial-gradient');
    expect(Object.keys(vignetteStyle({ ...look, vignetteAmount: 0 }, { x: 0, y: 0, width: 10, height: 10 }))).toHaveLength(0);
    expect(pictureFilter(look, 1)).toContain('grayscale(1.000)');
  });
});

describe('vintage presets', () => {
  it('offers complete presets that all parse', () => {
    expect(VINTAGE_PRESETS.length).toBeGreaterThanOrEqual(5);
    for (const preset of VINTAGE_PRESETS) {
      expect(vintagePresetById(preset.id)?.look.presetId).toBe(preset.id);
      const result = parseProject({
        ...SAMPLE_VINTAGE_PROJECT,
        content: { ...SAMPLE_VINTAGE_PROJECT.content, look: preset.look },
      });
      expect(result.ok).toBe(true);
    }
  });
});

describe('vintage media', () => {
  it('only accepts plain file names inside media/', () => {
    expect(safeMediaFileName('abc123-street.mp4')).toBe('abc123-street.mp4');
    expect(safeMediaFileName('../secret.mp4')).toBeNull();
    expect(safeMediaFileName('a/b.mp4')).toBeNull();
    expect(safeMediaFileName('.hidden.mp4')).toBeNull();
    expect(mediaUrl(mediaRelativePath('abc-x.mp4'))).toBe('/api/media/abc-x.mp4');
    expect(mediaUrl('media/abc-x.mp4', 'http://localhost:3000/')).toBe('http://localhost:3000/api/media/abc-x.mp4');
    expect(mediaUrl('embedded/x.mp4')).toBeNull();
    expect(mediaUrl('media/../x.mp4')).toBeNull();
    expect(videoMimeFor('Clip.MOV')).toBe('video/quicktime');
    expect(videoMimeFor('clip.avi')).toBeNull();
  });

  it('stores uploads under a content hash with a cleaned name', () => {
    expect(storedMediaName('My Street Scene!.MP4', 'a1b2c3d4e5f6a7b8')).toBe('a1b2c3d4e5f6-my-street-scene.mp4');
    expect(storedMediaName('notes.txt', 'a1b2c3d4e5f6')).toBeNull();
  });

  it('parses byte ranges for seeking', () => {
    expect(parseRange(undefined, 100)).toBeNull();
    expect(parseRange('bytes=0-9', 100)).toEqual({ start: 0, end: 9 });
    expect(parseRange('bytes=90-', 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange('bytes=-10', 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange('bytes=100-120', 100)).toBe('invalid');
    expect(parseRange('items=0-1', 100)).toBe('invalid');
  });
});

describe('vintage project', () => {
  it('ships a valid image sample with no blocking issues', () => {
    expect(SAMPLE_VINTAGE_PROJECT.compositionType).toBe('vintage');
    const issues = validateVintage({
      content: SAMPLE_VINTAGE_PROJECT.content,
      animation: SAMPLE_VINTAGE_PROJECT.animation,
      canvas: SAMPLE_VINTAGE_PROJECT.canvas,
      assets: SAMPLE_VINTAGE_PROJECT.assets,
    });
    expect(issues.filter((issue) => issue.severity === 'error')).toHaveLength(0);
  });

  it('blocks a clip with nothing imported and checks video trims', () => {
    const empty = validateVintage({
      content: { ...SAMPLE_VINTAGE_PROJECT.content, assetId: null },
      animation: SAMPLE_VINTAGE_PROJECT.animation,
      canvas,
      assets: [],
    });
    expect(empty[0].code).toBe('no-source');
    const videoAsset = {
      id: 'v',
      kind: 'video' as const,
      name: 'clip.mp4',
      relativePath: 'media/abc-clip.mp4',
      mimeType: 'video/mp4',
      width: 1920,
      height: 1080,
      dataUrl: null,
      bytes: 10,
    };
    const video = { ...SAMPLE_VINTAGE_PROJECT.content, sourceKind: 'video' as const, assetId: 'v', videoDuration: 4 };
    expect(vintageVideoFrames(video, 30)).toBe(120);
    expect(vintageVideoFrames({ ...video, playbackRate: 2 }, 30)).toBe(60);
    const short = validateVintage({ content: video, animation: SAMPLE_VINTAGE_PROJECT.animation, canvas, assets: [videoAsset] });
    expect(short.some((issue) => issue.code === 'video-shorter')).toBe(true);
    const past = validateVintage({ content: { ...video, trimStart: 5 }, animation: SAMPLE_VINTAGE_PROJECT.animation, canvas, assets: [videoAsset] });
    expect(past.some((issue) => issue.code === 'trim-past-end' && issue.severity === 'error')).toBe(true);
    const outside = validateVintage({
      content: video,
      animation: SAMPLE_VINTAGE_PROJECT.animation,
      canvas,
      assets: [{ ...videoAsset, relativePath: '/Users/someone/clip.mp4' }],
    });
    expect(outside.some((issue) => issue.code === 'video-path')).toBe(true);
  });

  it('scales its fades with the clip length', () => {
    const scaled = withScaledDuration(SAMPLE_VINTAGE_PROJECT, 300) as VintageProject;
    expect(scaled.animation.fadeInFrames).toBe(SAMPLE_VINTAGE_PROJECT.animation.fadeInFrames * 2);
    expect(scaled.content.text.fadeFrames).toBe(SAMPLE_VINTAGE_PROJECT.content.text.fadeFrames * 2);
  });
});

describe('vintage soft edges and title', () => {
  it('feathers the picture edges only when softness is set', () => {
    expect(edgeMaskStyle(1920, 1080, 40, 0)).toEqual({});
    const mask = edgeMaskStyle(1920, 1080, 40, 30);
    expect(mask.maskImage).toContain('data:image/svg+xml');
    expect(mask.maskImage).toContain('feGaussianBlur');
    expect(mask.WebkitMaskImage).toBe(mask.maskImage);
  });

  it('fades the title in and out on its own timing', () => {
    const text = { show: true, startFrame: 10, fadeFrames: 10, endFrame: null as number | null };
    expect(textOpacityAt(0, text)).toBe(0);
    expect(textOpacityAt(15, text)).toBeCloseTo(0.5, 1);
    expect(textOpacityAt(200, text)).toBe(1);
    expect(textOpacityAt(15, { ...text, show: false })).toBe(0);
    const out = { ...text, endFrame: 100 };
    expect(textOpacityAt(100, out)).toBe(1);
    expect(textOpacityAt(105, out)).toBeCloseTo(0.5, 1);
    expect(textOpacityAt(120, out)).toBe(0);
  });

  it('fills in title and edge settings for older projects', () => {
    const raw = JSON.parse(JSON.stringify(SAMPLE_VINTAGE_PROJECT));
    delete raw.content.text;
    delete raw.content.look.edgeSoftness;
    const result = parseProject(raw);
    if (!result.ok) throw new Error(result.problems.join('; '));
    const parsed = result.project as VintageProject;
    expect(parsed.content.text.show).toBe(true);
    expect(parsed.content.text.position).toBe('top');
    expect(parsed.content.text.backing).toBe('shade');
    expect(parsed.content.look.edgeSoftness).toBeGreaterThanOrEqual(0);
  });
});
