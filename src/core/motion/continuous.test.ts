import { describe, expect, it } from 'vitest';
import { buildMotionStory } from './story';

const canvas = { width: 1920, height: 1080 };
const defaults = { storyEnter: 'fade' as const, storyEnterSeconds: 0.6 };
const build = (script: string) => buildMotionStory(script, [], canvas, defaults);

describe('filling a real object', () => {
  it('fills a country by a percentage, with a caption under it', () => {
    const built = build('0:00 style clean\n0:01 portion china 31% "of the world\'s manufacturing"');
    expect(built.problems).toEqual([]);
    const country = built.elements.find((element) => element.kind === 'country')!;
    expect(country.level).toBeCloseTo(0.31);
    expect(country.levelLabel).toBe('31%');
    expect(built.elements.some((element) => element.text === "of the world's manufacturing")).toBe(true);
  });

  it('fills what is already on screen, without adding a second copy', () => {
    const built = build('0:00 image oil barrel | as barrel\n0:02 portion barrel 60%');
    expect(built.problems).toEqual([]);
    expect(built.elements).toHaveLength(1);
    expect(built.elements[0].level).toBeCloseTo(0.6);
  });

  it('never fills a line of text that happens to share a word', () => {
    const built = build('0:00 text "Eight in ten people lived in the countryside"\n0:01 portion people 8 in 10');
    expect(built.elements[0].level).toBeUndefined();
    const crowd = built.elements.find((element) => element.kind === 'grid')!;
    expect(crowd.count).toBe(10);
    expect(crowd.level).toBeCloseTo(0.8);
    expect(crowd.levelLabel).toBe('8 in 10');
    // One row of figures, not a wall of them.
    expect(crowd.width).toBeGreaterThan(crowd.height * 5);
  });
});

describe('one continuous board', () => {
  it('glides to the next panel instead of cutting', () => {
    const built = build('0:00 title "First" | at 50% 30%\n0:00 corner "Simplified explanation"\n0:04 next\n0:04.5 title "Second" | at 50% 30%');
    expect(built.problems).toEqual([]);
    const first = built.elements.find((element) => element.text === 'First')!;
    const second = built.elements.find((element) => element.text === 'Second')!;
    expect(second.x - first.x).toBe(1920);
    // The first panel leaves only after the camera has carried it off screen.
    expect(first.exitAt).toBeCloseTo(5.6);
    const key = built.camera.find((entry) => entry.x === 960 + 1920)!;
    expect(key.at).toBeCloseTo(5.3);
    // The corner note stays put on screen.
    const corner = built.elements.find((element) => element.name === 'corner')!;
    expect(corner.pinned).toBe(true);
    expect(corner.exitAt).toBeNull();
  });

  it('can glide down too', () => {
    const built = build('0:00 title "Top" | at 50% 30%\n0:03 next down\n0:03.5 title "Below" | at 50% 30%');
    const [top, below] = built.elements;
    expect(below.y - top.y).toBe(1080);
  });
});
