import { describe, expect, it } from 'vitest';
import { THUMB_HEIGHT, THUMB_WIDTH, shouldReplace, suspectFrames } from './frameCheck';

const flat = (value: number) => new Uint8Array(64).fill(value);
const ramp = (count: number) => Array.from({ length: count }, (_, i) => flat(100 + i));

describe('suspectFrames', () => {
  it('finds a single broken frame and a short broken run', () => {
    const frames = ramp(30);
    frames[10] = flat(10);
    frames[20] = flat(240);
    frames[21] = flat(230);
    expect(suspectFrames(frames)).toEqual([10, 20, 21]);
  });

  it('leaves real cuts and smooth movement alone', () => {
    const frames = [...ramp(10), ...Array.from({ length: 10 }, () => flat(20))];
    expect(suspectFrames(frames)).toEqual([]);
  });

  it('checks the first and last frames', () => {
    const frames = ramp(10);
    frames[0] = flat(250);
    frames[9] = flat(0);
    expect(suspectFrames(frames)).toEqual([0, 9]);
  });
});

describe('shouldReplace', () => {
  it('replaces a broken frame with a clean redo', () => {
    expect(shouldReplace(flat(10), flat(110), [flat(109), flat(111)])).toBe(true);
  });
  it('keeps a frame that renders the same again', () => {
    expect(shouldReplace(flat(110), flat(111), [flat(109)])).toBe(false);
  });
  it('does not swap in a redo that is broken too', () => {
    expect(shouldReplace(flat(10), flat(250), [flat(109), flat(111)])).toBe(false);
  });
});

describe('suspectFrames on a grid', () => {
  const page = (shift: number, withNumber: boolean) => {
    const thumb = new Uint8Array(THUMB_WIDTH * THUMB_HEIGHT).fill(240 - shift);
    if (withNumber) for (let y = 80; y < 100; y += 1) for (let x = 20; x < 60; x += 1) thumb[y * THUMB_WIDTH + x] = 30;
    return thumb;
  };
  it('finds a number that vanishes for one frame while the rest stays still', () => {
    const frames = Array.from({ length: 12 }, (_, i) => page(i % 2, true));
    frames[6] = page(0, false);
    expect(suspectFrames(frames)).toEqual([6]);
  });
  it('finds a blink confined to a few fine text strokes', () => {
    const frames = Array.from({ length: 8 }, () => new Uint8Array(THUMB_WIDTH * THUMB_HEIGHT).fill(245));
    // A tiny 2 × 2 dark glyph detail would be diluted below the jump threshold
    // by the old 12 × 12 cells, despite being a visible flash at playback size.
    for (let y = 40; y < 42; y += 1) {
      for (let x = 80; x < 82; x += 1) frames[3][y * THUMB_WIDTH + x] = 20;
    }
    expect(suspectFrames(frames)).toEqual([3]);
  });
  it('finds a one-pixel blink in a fine progress segment', () => {
    const frames = Array.from({ length: 8 }, () => new Uint8Array(THUMB_WIDTH * THUMB_HEIGHT).fill(245));
    frames[3][40 * THUMB_WIDTH + 80] = 20;
    expect(suspectFrames(frames)).toEqual([3]);
  });
  it('does not flag a number that appears and stays', () => {
    const frames = Array.from({ length: 12 }, (_, i) => page(0, i >= 6));
    expect(suspectFrames(frames)).toEqual([]);
  });
});
