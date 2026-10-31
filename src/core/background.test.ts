import { describe, expect, it } from 'vitest';
import { movingTextureEnabled } from './background';
import { DEFAULT_BACKGROUND } from './types';

describe('movingTextureEnabled', () => {
  it('uses the fallback when the project has not chosen', () => {
    expect(movingTextureEnabled({ ...DEFAULT_BACKGROUND }, true)).toBe(true);
    expect(movingTextureEnabled({ ...DEFAULT_BACKGROUND }, false)).toBe(false);
  });

  it('obeys an explicit choice over the fallback', () => {
    expect(movingTextureEnabled({ ...DEFAULT_BACKGROUND, movingTexture: false }, true)).toBe(false);
    expect(movingTextureEnabled({ ...DEFAULT_BACKGROUND, movingTexture: true }, false)).toBe(true);
  });
});
