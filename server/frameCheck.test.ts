import { describe, expect, it } from 'vitest';
import { shouldReplace, suspectFrames } from './frameCheck';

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
