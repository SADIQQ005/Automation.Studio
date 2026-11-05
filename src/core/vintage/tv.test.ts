import { describe, expect, it } from 'vitest';
import { pictureArea, tvWindow } from './effects';
import { defaultVintageContent, defaultVintageTvFrame } from './defaults';
import { parseVintage } from '../schema';
import { vintagePresetById } from './presets';

const canvas = { width: 1920, height: 1080, fps: 30, durationInFrames: 150 };

describe('old-television window', () => {
  it('is 88% of the frame height, centred, at its own width', () => {
    const area = pictureArea('tv', canvas, defaultVintageTvFrame());
    expect(area.height).toBe(Math.round(1080 * 0.88));
    expect(area.width).toBe(Math.round(area.height * 1.38));
    expect(area.x).toBe(Math.round((1920 - area.width) / 2));
    expect(area.y).toBe(Math.round((1080 - area.height) / 2));
  });

  it('can shift sideways but never off the frame', () => {
    const left = tvWindow({ height: 0.88, ratio: 1.38, offsetX: -0.05 }, canvas);
    const centred = tvWindow({ height: 0.88, ratio: 1.38, offsetX: 0 }, canvas);
    expect(left.x).toBeLessThan(centred.x);
    const far = tvWindow({ height: 0.88, ratio: 1.38, offsetX: -0.5 }, canvas);
    expect(far.x).toBe(0);
  });

  it('loads older projects with the new settings filled in', () => {
    const { tv, focusBox, sourceLabel, watermark, ...older } = defaultVintageContent();
    void tv;
    void focusBox;
    void sourceLabel;
    void watermark;
    const parsed = parseVintage({ content: { ...older, aspect: 'tv' }, animation: {} });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.content.tv?.height).toBe(0.88);
      expect(parsed.content.tv?.borderColor).toBe('#C9B48A');
      expect(parsed.content.focusBox?.enabled).toBe(false);
    }
  });

  it('has an archival television look with colour pulled back and lifted blacks', () => {
    const look = vintagePresetById('archival-television')?.look;
    expect(look?.monochrome).toBeGreaterThanOrEqual(0.2);
    expect(look?.monochrome).toBeLessThanOrEqual(0.3);
    expect(look?.fade).toBeGreaterThan(0.1);
  });
});
