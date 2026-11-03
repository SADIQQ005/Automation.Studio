/**
 * Background textures drawn once into a bitmap instead of being worked out
 * by the browser on every frame.
 *
 * The old background stacked live SVG turbulence filters and full-frame
 * `mix-blend-mode` layers over the whole picture. Chrome has to re-raster
 * those in tiles whenever anything above them moves, and on a busy frame
 * it shows tiles that are not ready yet: grey or white boxes, or the top
 * corner of the frame repeated across the screen. Nothing here uses a
 * filter or a blend mode. A grey value g multiplied in at opacity o gives
 * B·(1 − o(1 − g)), which is exactly black drawn at alpha o(1 − g); screened
 * in, it is exactly white at alpha o·g. So each texture is baked as plain
 * black (or white) with alpha and laid on with ordinary blending: the same
 * picture, with nothing left for the compositor to recompute.
 */

export type BakeTone = 'multiply' | 'screen';

export interface NoiseSpec {
  baseFrequency: number | string;
  numOctaves: number;
  seed: number;
  speckle?: boolean;
}

/** The repeating tile size for generated noise. */
export const NOISE_TILE = 1024;

const hasCanvas = () => typeof document !== 'undefined' && typeof document.createElement === 'function';

const makeCanvas = (width: number, height: number): HTMLCanvasElement | null => {
  if (!hasCanvas()) return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

/** A small seeded random generator, so the same seed gives the same grain. */
const mulberry = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/**
 * Tileable gradient noise. The lattice wraps every `px` by `py` cells, so the
 * tile repeats without a seam.
 */
const makePerlin = (seed: number) => {
  const random = mulberry(seed * 9301 + 49297);
  const size = 256;
  const perm = new Uint8Array(size);
  for (let i = 0; i < size; i += 1) perm[i] = i;
  for (let i = size - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const swap = perm[i];
    perm[i] = perm[j];
    perm[j] = swap;
  }
  const gx = new Float32Array(size);
  const gy = new Float32Array(size);
  for (let i = 0; i < size; i += 1) {
    const angle = random() * Math.PI * 2;
    gx[i] = Math.cos(angle);
    gy[i] = Math.sin(angle);
  }
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const corner = (ix: number, iy: number, px: number, py: number) => perm[(perm[((ix % px) + px) % px & 255] + (((iy % py) + py) % py)) & 255];
  return (x: number, y: number, px: number, py: number) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const a = corner(x0, y0, px, py);
    const b = corner(x0 + 1, y0, px, py);
    const c = corner(x0, y0 + 1, px, py);
    const d = corner(x0 + 1, y0 + 1, px, py);
    const na = gx[a] * fx + gy[a] * fy;
    const nb = gx[b] * (fx - 1) + gy[b] * fy;
    const nc = gx[c] * fx + gy[c] * (fy - 1);
    const nd = gx[d] * (fx - 1) + gy[d] * (fy - 1);
    const u = fade(fx);
    const v = fade(fy);
    const top = na + (nb - na) * u;
    const bottom = nc + (nd - nc) * u;
    return top + (bottom - top) * v;
  };
};

const frequencies = (value: number | string): [number, number] => {
  const parts = String(value)
    .trim()
    .split(/[\s,]+/)
    .map(Number)
    .filter((part) => Number.isFinite(part) && part > 0);
  if (parts.length === 0) return [0.5, 0.5];
  return [parts[0], parts[1] ?? parts[0]];
};

/**
 * Grey values (0–1) for a fractal-noise tile: the same recipe as the SVG
 * turbulence it replaces (octaves doubling in frequency, halving in weight).
 */
export const noiseValues = (spec: NoiseSpec, size = NOISE_TILE): Float32Array => {
  const [fx, fy] = frequencies(spec.baseFrequency);
  const perlin = makePerlin(spec.seed);
  const out = new Float32Array(size * size);
  const octaves = Math.max(1, Math.min(6, Math.round(spec.numOctaves)));
  let amplitude = 1;
  let total = 0;
  for (let octave = 0; octave < octaves; octave += 1) {
    const scale = 2 ** octave;
    // Whole cells across the tile, so it wraps cleanly.
    const px = Math.max(1, Math.round(size * fx * scale));
    const py = Math.max(1, Math.round(size * fy * scale));
    const sx = px / size;
    const sy = py / size;
    for (let y = 0; y < size; y += 1) {
      const row = y * size;
      const ny = y * sy;
      for (let x = 0; x < size; x += 1) out[row + x] += amplitude * perlin(x * sx, ny, px, py);
    }
    total += amplitude;
    amplitude /= 2;
  }
  for (let i = 0; i < out.length; i += 1) {
    // Gradient noise sits roughly in ±0.7; spread it over 0–1 like fractalNoise.
    out[i] = Math.max(0, Math.min(1, 0.5 + (out[i] / total) * 0.75));
  }
  return out;
};

/** SVG filters work in linear light; the page shows sRGB. */
const toSrgb = (value: number) => (value <= 0.0031308 ? 12.92 * value : 1.055 * Math.pow(value, 1 / 2.4) - 0.055);

const noiseCache = new Map<string, HTMLCanvasElement | null>();

/**
 * The noise tile as a canvas of black (multiply) or white (screen) with
 * alpha. Opacity is left to the caller, so one tile serves every strength.
 */
export const noiseTile = (spec: NoiseSpec, tone: BakeTone): HTMLCanvasElement | null => {
  const key = `${spec.baseFrequency}|${spec.numOctaves}|${spec.seed}|${spec.speckle ? 1 : 0}|${tone}`;
  if (noiseCache.has(key)) return noiseCache.get(key) ?? null;
  const canvas = makeCanvas(NOISE_TILE, NOISE_TILE);
  const context = canvas?.getContext('2d');
  if (!canvas || !context) {
    noiseCache.set(key, null);
    return null;
  }
  const values = noiseValues(spec);
  const image = context.createImageData(NOISE_TILE, NOISE_TILE);
  const data = image.data;
  const lit = tone === 'screen';
  const steps = lit ? [0.3, 0.6, 0.85, 1] : [0, 0.05, 0.1, 0.18];
  const ink = lit ? 255 : 0;
  for (let i = 0; i < values.length; i += 1) {
    const g = values[i];
    let grey: number;
    let alpha: number;
    if (spec.speckle) {
      grey = toSrgb(steps[Math.min(3, Math.floor(g * 4))]);
      alpha = Math.floor(g * 7) >= 6 ? 0.85 : 0;
    } else {
      grey = toSrgb(Math.pow(g, lit ? 0.55 : 1.9));
      alpha = 1;
    }
    const strength = alpha * (lit ? grey : 1 - grey);
    const o = i * 4;
    data[o] = ink;
    data[o + 1] = ink;
    data[o + 2] = ink;
    data[o + 3] = Math.round(strength * 255);
  }
  context.putImageData(image, 0, 0);
  noiseCache.set(key, canvas);
  return canvas;
};

const imageCache = new Map<string, Promise<HTMLCanvasElement | null>>();
const imageReady = new Map<string, HTMLCanvasElement | null>();

/**
 * A photographed texture turned into black (multiply) or white (screen)
 * with alpha. Loading is asynchronous; `bakedImageNow` returns the result
 * once it is ready.
 */
export const bakeImage = (src: string, tone: BakeTone): Promise<HTMLCanvasElement | null> => {
  const key = `${tone}|${src}`;
  const known = imageCache.get(key);
  if (known) return known;
  const promise = new Promise<HTMLCanvasElement | null>((resolve) => {
    if (!hasCanvas() || typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const picture = new Image();
    picture.crossOrigin = 'anonymous';
    picture.onload = () => {
      const width = picture.naturalWidth || 1;
      const height = picture.naturalHeight || 1;
      const canvas = makeCanvas(width, height);
      const context = canvas?.getContext('2d', { willReadFrequently: true });
      if (!canvas || !context) {
        resolve(null);
        return;
      }
      context.drawImage(picture, 0, 0);
      let image: ImageData;
      try {
        image = context.getImageData(0, 0, width, height);
      } catch {
        resolve(null);
        return;
      }
      const data = image.data;
      const lit = tone === 'screen';
      const ink = lit ? 255 : 0;
      for (let o = 0; o < data.length; o += 4) {
        const g = (0.2126 * data[o] + 0.7152 * data[o + 1] + 0.0722 * data[o + 2]) / 255;
        const a = data[o + 3] / 255;
        data[o] = ink;
        data[o + 1] = ink;
        data[o + 2] = ink;
        data[o + 3] = Math.round(a * (lit ? g : 1 - g) * 255);
      }
      context.putImageData(image, 0, 0);
      imageReady.set(key, canvas);
      resolve(canvas);
    };
    picture.onerror = () => {
      imageReady.set(key, null);
      resolve(null);
    };
    picture.src = src;
  });
  imageCache.set(key, promise);
  return promise;
};

export const bakedImageNow = (src: string, tone: BakeTone): HTMLCanvasElement | null | undefined => imageReady.get(`${tone}|${src}`);
