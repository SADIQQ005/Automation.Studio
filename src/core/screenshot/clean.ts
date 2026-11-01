import type { ScreenshotClean, ScreenshotContent } from '../types';

export function defaultScreenshotClean(): ScreenshotClean {
  return {
    autoDetect: true,
    backgroundColor: '#F1EDE4',
    tolerance: 10,
    feather: 10,
    whitenLight: true,
    lightThreshold: 86,
    darkenText: 0.25,
    grayscale: false,
  };
}

export function defaultScreenshotContent(): ScreenshotContent {
  return {
    sourceAssetId: null,
    cleanedAssetId: null,
    clean: defaultScreenshotClean(),
    fit: 'contain',
    padding: 80,
    shadow: true,
    whiteFrame: false,
    zoomStart: 1,
    zoomEnd: 1.06,
    focusX: 0.5,
    focusY: 0.35,
  };
}

const hex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')}`.toUpperCase();

export function parseHex(color: string): [number, number, number] {
  const match = /^#?([0-9a-f]{6})$/i.exec(color.trim());
  if (!match) return [255, 255, 255];
  const n = parseInt(match[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * The page colour of a screenshot: the most common colour along its edges,
 * in coarse buckets so slight noise or JPEG artefacts still agree.
 */
export function detectBackground(data: Uint8ClampedArray, width: number, height: number): string {
  const buckets = new Map<number, { count: number; r: number; g: number; b: number }>();
  const sample = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    if (data[i + 3] < 128) return;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const bucket = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    bucket.count += 1;
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    buckets.set(key, bucket);
  };
  const stepX = Math.max(1, Math.floor(width / 400));
  const stepY = Math.max(1, Math.floor(height / 400));
  const inset = Math.min(3, Math.floor(Math.min(width, height) / 10));
  for (let x = 0; x < width; x += stepX) {
    sample(x, inset);
    sample(x, height - 1 - inset);
  }
  for (let y = 0; y < height; y += stepY) {
    sample(inset, y);
    sample(width - 1 - inset, y);
  }
  let best: { count: number; r: number; g: number; b: number } | null = null;
  for (const bucket of buckets.values()) if (!best || bucket.count > best.count) best = bucket;
  if (!best) return '#FFFFFF';
  return hex(best.r / best.count, best.g / best.count, best.b / best.count);
}

/** Perceptual-ish distance between two colours, 0 (same) to about 100 (black vs white). */
export function colorDistance(a: [number, number, number], b: [number, number, number]): number {
  const rMean = (a[0] + b[0]) / 2;
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  const d = Math.sqrt((2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db);
  return (d / 764.8) * 100;
}

/**
 * Turns the page colour of a screenshot white, in place. Pixels within the
 * tolerance of the page colour become white; those a little further blend
 * smoothly, so letter edges keep their anti-aliasing. Optionally any very
 * light pixel (pale panels and highlights) whitens too, the remaining text is
 * pushed towards black, and colour is removed.
 */
export function whitenScreenshot(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  clean: ScreenshotClean,
): { background: string } {
  const background = clean.autoDetect ? detectBackground(data, width, height) : clean.backgroundColor.toUpperCase();
  const bg = parseHex(background);
  const tolerance = Math.max(0, clean.tolerance);
  const feather = Math.max(0.001, clean.feather);
  const lightCut = 255 * (Math.max(0, Math.min(100, clean.lightThreshold)) / 100);
  const darken = Math.max(0, Math.min(1, clean.darkenText));
  for (let i = 0; i < width * height * 4; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];
    // How far towards white this pixel goes, 0 to 1.
    const distance = colorDistance([r, g, b], bg);
    let white = distance <= tolerance ? 1 : distance >= tolerance + feather ? 0 : 1 - (distance - tolerance) / feather;
    if (clean.whitenLight) {
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const lightness = luma >= lightCut ? 1 : luma <= lightCut - 30 ? 0 : 1 - (lightCut - luma) / 30;
      white = Math.max(white, lightness);
    }
    if (clean.grayscale) {
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      r = g = b = luma;
    }
    if (darken > 0 && white < 1) {
      // Deepen what is left (text, lines) in proportion to how dark it already is.
      const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const factor = 1 - darken * (1 - luma) * 0.9;
      r *= factor;
      g *= factor;
      b *= factor;
    }
    data[i] = r + (255 - r) * white;
    data[i + 1] = g + (255 - g) * white;
    data[i + 2] = b + (255 - b) * white;
    data[i + 3] = 255;
  }
  return { background };
}
