import { describe, expect, it } from 'vitest';
import type { AssetRef, MatchCutProject, MotionProject, VintageProject } from '../types';
import { buildMotionStory } from './story';
import { parseProject } from '../schema';
import { SAMPLE_MOTION_PROJECT } from '../project';
import { mediaUrl, safeFootageName } from '../vintage/media';
import { picturesToPull } from './folderPictures';

const picture = (name: string): AssetRef => ({ id: `asset-${name}`, kind: 'image', name, relativePath: `embedded/${name}`, mimeType: 'image/png', width: 1920, height: 1080, dataUrl: 'data:image/png;base64,', bytes: 1 });
const clip = (name: string, duration = 12): AssetRef => ({ id: `footage-${name}`, kind: 'video', name, relativePath: `footage/${name}`, mimeType: 'video/mp4', width: 1920, height: 1080, dataUrl: null, bytes: 1000, duration });
const canvas = { width: 1920, height: 1080 };
const defaults = { storyEnter: 'fade' as const, storyEnterSeconds: 0.6 };
const assets = [picture('Tripoli 1969.jpg'), picture('Coin.png'), clip('Port of Rotterdam.mp4', 20), clip('Oil tanker.mp4', 8)];
const build = (script: string) => buildMotionStory(script, assets, canvas, defaults);
const shots = (script: string) => build(script).elements.filter((element) => element.kind === 'parallax');

describe('video clips in shots', () => {
  it('plays a clip as a shot, holding still unless a move is named', () => {
    const built = build('0:00 shot "Port of Rotterdam" | from 0:12 | speed 0.5\n0:06 shot "Tripoli 1969"\n0:10 end');
    expect(built.problems).toEqual([]);
    const [first, second] = built.elements.filter((element) => element.kind === 'parallax');
    expect(first.parallax!.layers[0]).toMatchObject({ assetId: 'footage-Port of Rotterdam.mp4', from: 12, speed: 0.5, fill: true });
    expect(first.parallax!.move).toBe('hold');
    // A picture still gets a camera move, and no clip settings.
    expect(second.parallax!.move).not.toBe('hold');
    expect(second.parallax!.layers[0].from).toBeUndefined();
  });

  it('keeps a named camera move on a clip, and reads slow motion', () => {
    const [shot] = shots('0:00 shot "Oil tanker" | push in | slow motion');
    expect(shot.parallax!.move).toBe('push-in');
    expect(shot.parallax!.layers[0].speed).toBe(0.5);
  });

  it('gives each clip of a split its own start', () => {
    const [split] = shots('0:00 split "Port of Rotterdam" "Oil tanker" | from 0:03 0:10');
    expect(split.parallax!.layers.map((layer) => layer.from)).toEqual([3, 10]);
  });

  it('puts a clip in an inset', () => {
    const built = build('0:00 shot "Tripoli 1969"\n0:02 inset "Oil tanker"');
    const inset = built.elements.find((element) => element.parallax?.layout === 'inset');
    expect(inset?.parallax!.layers[0].assetId).toBe('footage-Oil tanker.mp4');
  });

  it('survives the project check (clip settings, backdrop and separate are kept)', () => {
    const built = build('0:00 shot "Port of Rotterdam" | from 0:04 | backdrop\n0:05 parallax "Tripoli 1969" + "Coin" right | separate');
    const project: MotionProject = { ...SAMPLE_MOTION_PROJECT, assets, content: { ...SAMPLE_MOTION_PROJECT.content, elements: built.elements } } as MotionProject;
    const parsed = parseProject(project);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok || parsed.project.compositionType !== 'motion') return;
    const kept = parsed.project.content.elements.filter((element) => element.kind === 'parallax');
    expect(kept[0].parallax!.layers[0].from).toBe(4);
    expect(kept[0].parallax!.backdrop).toBe(true);
    expect(kept[1].parallax!.separate).toBe(true);
    expect(parsed.project.assets.find((asset) => asset.kind === 'video')?.duration).toBe(20);
  });
});

describe('vintage beats', () => {
  it('builds an old-film shot from a still with a look, a frame and a title', () => {
    const built = build('0:00 vintage "Tripoli 1969" | silent | 4:3 | title "LIBYA" "1969" | dissolve\n0:06 end');
    expect(built.problems).toEqual([]);
    const shot = built.elements.find((element) => element.parallax?.layout === 'vintage')!;
    const scene = shot.parallax!.scene as VintageProject;
    expect(scene.compositionType).toBe('vintage');
    expect(scene.content.look.presetId).toBe('silent-1920s');
    expect(scene.content.aspect).toBe('4:3');
    expect(scene.content.sourceKind).toBe('image');
    expect(scene.content.text).toMatchObject({ show: true, text: 'LIBYA', subtext: '1969' });
    expect(scene.content.watermark?.enabled).toBe(false);
    expect(scene.canvas.durationInFrames).toBe(180);
    expect(shot.parallax!.transition?.kind).toBe('dissolve');
    expect(parseProject(scene).ok).toBe(true);
  });

  it('plays a clip in the old-TV window with archival television by default', () => {
    const shot = shots('0:00 vintage "Oil tanker" | tv | from 0:02\n0:05 end')[0];
    const scene = shot.parallax!.scene as VintageProject;
    expect(scene.content).toMatchObject({ sourceKind: 'video', aspect: 'tv', trimStart: 2, videoDuration: 8, keepAudio: false });
    expect(scene.content.look.presetId).toBe('archival-television');
    expect(scene.assets.map((asset) => asset.id)).toEqual(['footage-Oil tanker.mp4']);
    expect(parseProject(scene).ok).toBe(true);
  });

  it('names what it does not know, and a missing picture', () => {
    const built = build('0:00 vintage "Nowhere" | glitter');
    expect(built.problems.some((problem) => problem.includes('"Nowhere"'))).toBe(true);
    expect(built.problems.some((problem) => problem.includes('"glitter"'))).toBe(true);
  });
});

describe('match cut beats', () => {
  it('joins two shots on a matching point', () => {
    const built = build('0:00 matchcut "Coin" "Oil tanker" | style whip right | match 40% 50% -> 60% 45% | size 30% | cut at 2.5s | over 0.8s | from 0:01 0:03\n0:06 end');
    expect(built.problems).toEqual([]);
    const shot = built.elements.find((element) => element.parallax?.layout === 'matchcut')!;
    const scene = shot.parallax!.scene as MatchCutProject;
    expect(scene.content.mode).toBe('shots');
    expect(scene.content.transition).toMatchObject({ style: 'whip', direction: 'right', cutAt: 2.5, duration: 0.8 });
    expect(scene.content.shotA).toMatchObject({ kind: 'image', assetId: 'asset-Coin.png', anchorX: 0.4, anchorY: 0.5, anchorSize: 0.3 });
    expect(scene.content.shotB).toMatchObject({ kind: 'video', assetId: 'footage-Oil tanker.mp4', anchorX: 0.6, anchorY: 0.45, trimStart: 3, videoDuration: 8 });
    expect(scene.content.finish.grain).toBe(0);
    expect(parseProject(scene).ok).toBe(true);
  });

  it('puts the cut in the middle when no time is given', () => {
    const scene = shots('0:00 matchcut "Coin" "Tripoli 1969"\n0:04 end')[0].parallax!.scene as MatchCutProject;
    expect(scene.content.transition.cutAt).toBeCloseTo(2, 5);
    expect(scene.content.transition.style).toBe('zoom');
  });

  it('holds one word still in the edit colours', () => {
    const scene = shots('0:00 matchcut word "OIL" | cards 8 | over 3s | lines "Prices of oil rose." ; "Oil moved markets."\n0:05 end')[0].parallax!.scene as MatchCutProject;
    expect(scene.content.mode).toBe('words');
    expect(scene.content.words).toMatchObject({ word: 'OIL', cards: 8, sequenceSeconds: 3, highlightColor: '#00D45A', pageTone: 'dark', source: 'custom' });
    expect(scene.content.words.customText.split('\n')).toHaveLength(2);
    expect(parseProject(scene).ok).toBe(true);
  });

  it('needs two pictures for a shot match cut', () => {
    expect(build('0:00 matchcut "Coin"').problems.some((problem) => problem.includes('two pictures'))).toBe(true);
  });
});

describe('the footage folder', () => {
  it('serves clips by file name, spaces included, and nothing outside the folder', () => {
    expect(mediaUrl('footage/Port of Rotterdam.mp4')).toBe('/api/footage/Port%20of%20Rotterdam.mp4');
    expect(mediaUrl('footage/Port.mp4', 'http://localhost:3000/')).toBe('http://localhost:3000/api/footage/Port.mp4');
    expect(safeFootageName('../secret.mp4')).toBeNull();
    expect(safeFootageName('a/b.mp4')).toBeNull();
    expect(safeFootageName('.hidden.mp4')).toBeNull();
    expect(safeFootageName('notes.txt')).toBeNull();
  });

  it('pulls only the clips a beat names', () => {
    const files = [{ name: 'Port of Rotterdam.mp4', bytes: 1, modified: 1 }, { name: 'Unused.mp4', bytes: 1, modified: 1 }];
    expect(picturesToPull('0:00 shot "Port of Rotterdam"', files, []).map((file) => file.name)).toEqual(['Port of Rotterdam.mp4']);
  });
});
