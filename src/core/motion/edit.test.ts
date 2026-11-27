import { describe, expect, it } from 'vitest';
import type { AssetRef } from '../types';
import { buildMotionStory, readTransition, STORY_STYLE_PALETTES } from './story';

const asset = (name: string): AssetRef => ({ id: `asset-${name}`, kind: 'image', name, relativePath: `embedded/${name}`, mimeType: 'image/png', width: 1920, height: 1080, dataUrl: 'data:image/png;base64,', bytes: 1 });
const canvas = { width: 1920, height: 1080 };
const defaults = { storyEnter: 'fade' as const, storyEnterSeconds: 0.6 };
const assets = [asset('Shenzhen 1980.jpg'), asset('Party official.png'), asset('Dock worker.png')];
const build = (script: string) => buildMotionStory(script, assets, canvas, defaults);

describe('the edit look', () => {
  it('is the default: charcoal, off-white and one green for every mark', () => {
    const built = build('0:00 text "Hello *world*"');
    expect(built.palette?.look).toBe('edit');
    expect(built.background?.color).toBe('#1B1C1E');
    const p = STORY_STYLE_PALETTES.edit;
    expect([p.highlight, p.marker, p.alarm, p.pen, p.accent]).toEqual(Array(5).fill('#00D45A'));
  });
});

describe('shots and cuts', () => {
  it('reads cut words', () => {
    expect(readTransition('dissolve')).toEqual({ kind: 'dissolve', seconds: 0.8, direction: 'left' });
    expect(readTransition('whip right 0.5s')).toEqual({ kind: 'whip', seconds: 0.5, direction: 'right' });
    expect(readTransition('dip to black')?.kind).toBe('dip');
    expect(readTransition('zoom through')?.kind).toBe('zoom');
    expect(readTransition('film burn')?.kind).toBe('burn');
    expect(readTransition('push in')).toBeNull();
  });

  it('hands each shot over to the next with its cut, and varies the moves', () => {
    const built = build('0:00 shot "Shenzhen 1980"\n0:04 shot "Dock worker" | dissolve\n0:08 shot "Party official" | whip left\n0:12 shot "Shenzhen 1980"');
    expect(built.problems).toEqual([]);
    const shots = built.elements.filter((element) => element.kind === 'parallax');
    expect(shots).toHaveLength(4);
    expect(shots[0].exitAt).toBeCloseTo(4.8);
    expect(shots[0].parallax!.outro?.kind).toBe('dissolve');
    expect(shots[1].parallax!.transition?.kind).toBe('dissolve');
    expect(shots[1].exitAt).toBeCloseTo(8.36);
    expect(shots[2].exitAt).toBe(12);
    expect(shots[3].exitAt).toBeNull();
    for (let i = 1; i < shots.length; i += 1) expect(shots[i].parallax!.move).not.toBe(shots[i - 1].parallax!.move);
    // The global texture layer does the grain, so shots carry none of their own.
    expect(shots.every((shot) => !shot.parallax!.grain)).toBe(true);
  });

  it('takes a named move, a focus point and a grade', () => {
    const shot = build('0:00 shot "Dock worker" | punch in | focus 30% 40% | archival').elements[0];
    expect(shot.parallax!.move).toBe('punch-in');
    expect(shot.parallax!.focusX).toBeCloseTo(0.3);
    expect(shot.parallax!.focusY).toBeCloseTo(0.4);
    expect(shot.parallax!.grade).toBe('archival');
  });

  it('clears the last shot\'s words when the next shot cuts in', () => {
    const built = build('0:00 shot "Shenzhen 1980"\n0:01 text "A fishing town"\n0:04 shot "Dock worker" | dissolve');
    const text = built.elements.find((element) => element.kind === 'text')!;
    expect(text.exitAt).toBeCloseTo(4.4);
  });
});

describe('lower thirds and datelines', () => {
  it('fixes them to the frame and lets them go after a few seconds', () => {
    const built = build('0:00 shot "Dock worker"\n0:01 lower "Chen Wei" "Dock worker"\n0:01 dateline "Shenzhen" "1980"');
    const lower = built.elements.find((element) => element.textStyle === 'lower')!;
    const dateline = built.elements.find((element) => element.textStyle === 'dateline')!;
    expect(lower.text).toBe('Chen Wei');
    expect(lower.subtext).toBe('Dock worker');
    expect(lower.pinned).toBe(true);
    expect(lower.exitAt).toBe(6);
    expect(lower.y).toBeGreaterThan(800);
    expect(dateline.subtext).toBe('1980');
    expect(dateline.y).toBeLessThan(200);
  });
});
