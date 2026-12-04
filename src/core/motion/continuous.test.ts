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

describe('making room in the same context', () => {
  it('pushes what is on screen back, keeping it in frame', () => {
    const built = build('0:00 title "First" | at 50% 40%\n0:00 corner "Note"\n0:03 push back\n0:03.3 title "Second" | at 50% 40%');
    expect(built.problems).toEqual([]);
    const first = built.elements.find((element) => element.text === 'First')!;
    expect(first.exitAt).toBeNull();
    expect(first.moves).toHaveLength(1);
    expect(first.moves![0].scale).toBeLessThan(1);
    expect(first.moves![0].blur).toBeGreaterThan(0);
    // The new title and the corner note are left alone.
    expect(built.elements.find((element) => element.text === 'Second')!.moves).toBeUndefined();
    expect(built.elements.find((element) => element.name === 'corner')!.moves).toBeUndefined();
  });

  it('slides aside and stacks the new things in the space it freed', () => {
    const built = build('0:00 title "Left" \n0:03 slide left\n0:03.3 text "One"\n0:03.6 text "Two"');
    expect(built.problems).toEqual([]);
    const left = built.elements.find((element) => element.text === 'Left')!;
    expect(left.moves![0].dx).toBeLessThan(0);
    const one = built.elements.find((element) => element.text === 'One')!;
    const two = built.elements.find((element) => element.text === 'Two')!;
    expect(one.x).toBeGreaterThan(1920 * 0.6);
    expect(two.x).toBe(one.x);
    expect(two.y).toBeGreaterThan(one.y);
  });

  it('keeps a caption with the object it belongs to', () => {
    const built = build('0:00 title "Top"\n0:02 push up\n0:02.3 image factory | as factory\n0:03 portion factory 40% "of the land"');
    const factory = built.elements.find((element) => element.name === 'factory')!;
    const caption = built.elements.find((element) => element.text === 'of the land')!;
    expect(Math.abs(caption.x - factory.x)).toBeLessThan(2);
    expect(caption.y).toBeGreaterThan(factory.y);
  });
});

describe('photo cards', () => {
  it('takes a name and a description, small, in the picture\'s shape', () => {
    const built = build('0:00 subject "Golden Temple" "Pilgrims at the sacred pool"');
    const card = built.elements[0];
    expect(card.kind).toBe('person');
    expect(card.text).toBe('Golden Temple');
    expect(card.subtext).toBe('Pilgrims at the sacred pool');
    expect(card.photoAspect).toBeLessThan(1);
    expect(card.width).toBeLessThanOrEqual(440);
    // Centred.
    expect(card.x).toBe(960);
    expect(built.missingPictures).toEqual(['Golden Temple']);
  });
});
