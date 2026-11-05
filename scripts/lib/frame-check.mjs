import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const compositor = path.join(root, 'node_modules/@remotion/compositor-darwin-arm64');
export const ffmpeg = path.join(compositor, 'ffmpeg');

const WIDTH = 480;
const HEIGHT = 270;
const TOTAL = WIDTH * HEIGHT;

const BACKGROUND = [247, 245, 240];
const ACCENT = [217, 119, 54];
/** The first colours of the newsroom chart palette: deep blue, sky and teal. */
const CHART_SERIES = [
  [0, 107, 162],
  [62, 188, 210],
  [55, 154, 139],
];

const near = (r, g, b, target, tolerance) =>
  Math.abs(r - target[0]) <= tolerance &&
  Math.abs(g - target[1]) <= tolerance &&
  Math.abs(b - target[2]) <= tolerance;

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

export function decodePng(file) {
  const data = fs.readFileSync(file);
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < signature.length; i += 1) {
    if (data[i] !== signature[i]) throw new Error(`${file} is not a PNG file`);
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idat = [];

  while (offset < data.length) {
    const length = data.readUInt32BE(offset);
    const type = data.toString('ascii', offset + 4, offset + 8);
    const start = offset + 8;
    if (type === 'IHDR') {
      width = data.readUInt32BE(start);
      height = data.readUInt32BE(start + 4);
      bitDepth = data[start + 8];
      colorType = data[start + 9];
      interlace = data[start + 12];
    } else if (type === 'IDAT') {
      idat.push(data.subarray(start, start + length));
    } else if (type === 'IEND') {
      break;
    }
    offset = start + length + 4;
  }

  if (bitDepth !== 8) throw new Error(`Unsupported PNG bit depth ${bitDepth}`);
  if (interlace !== 0) throw new Error('Interlaced PNG is not supported');
  if (colorType !== 2 && colorType !== 6) throw new Error(`Unsupported PNG colour type ${colorType}`);

  const channels = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = Buffer.alloc(width * height * 3);

  let previous = Buffer.alloc(stride);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    const filter = raw[rowStart];
    const line = Buffer.from(raw.subarray(rowStart + 1, rowStart + 1 + stride));

    for (let x = 0; x < stride; x += 1) {
      const a = x >= channels ? line[x - channels] : 0;
      const b = previous[x];
      const c = x >= channels ? previous[x - channels] : 0;
      let value = line[x];
      if (filter === 1) value += a;
      else if (filter === 2) value += b;
      else if (filter === 3) value += Math.floor((a + b) / 2);
      else if (filter === 4) value += paethPredictor(a, b, c);
      else if (filter !== 0) throw new Error(`Unsupported PNG filter ${filter}`);
      line[x] = value & 255;
    }

    for (let x = 0; x < width; x += 1) {
      const source = x * channels;
      const target = (y * width + x) * 3;
      out[target] = line[source];
      out[target + 1] = line[source + 1];
      out[target + 2] = line[source + 2];
    }
    previous = line;
  }

  return { width, height, pixels: out };
}

function extractFrame(video, seconds, destination, size = null) {
  const width = size?.width ?? WIDTH;
  const height = size?.height ?? HEIGHT;
  execFileSync(
    ffmpeg,
    [
      '-v', 'error',
      '-ss', String(seconds),
      '-i', video,
      '-frames:v', '1',
      '-vf', `scale=${width}:${height}`,
      '-vcodec', 'png',
      '-y', destination,
    ],
    { env: { ...process.env, DYLD_LIBRARY_PATH: compositor }, maxBuffer: 8 * 1024 * 1024 },
  );
}

function analyze(image, label) {
  const buffer = image.pixels;
  let background = 0;
  let ink = 0;
  let accent = 0;
  let series = 0;
  let minX = WIDTH;
  let minY = HEIGHT;
  let maxX = -1;
  let maxY = -1;

  for (let pixel = 0; pixel < TOTAL; pixel += 1) {
    const i = pixel * 3;
    const r = buffer[i];
    const g = buffer[i + 1];
    const b = buffer[i + 2];
    if (near(r, g, b, BACKGROUND, 10)) background += 1;
    else {
      const x = pixel % WIDTH;
      const y = Math.floor(pixel / WIDTH);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    if (r < 95 && g < 95 && b < 95) ink += 1;
    if (near(r, g, b, ACCENT, 45)) accent += 1;
    if (CHART_SERIES.some((colour) => near(r, g, b, colour, 40))) series += 1;
  }

  const percent = (value) => (value / TOTAL) * 100;
  return {
    label,
    ink: percent(ink),
    accent: percent(accent),
    series: percent(series),
    background: percent(background),
    drawn: contentCoverage(image),
    contentWidth: maxX >= 0 ? (maxX - minX + 1) / WIDTH : 0,
    contentHeight: maxY >= 0 ? (maxY - minY + 1) / HEIGHT : 0,
  };
}

const CONTENT_BLOCK = 4;
const CONTENT_THRESHOLD = 3;

/**
 * How much of the frame carries something drawn on top of the background.
 *
 * The background layer adds a texture, particles and a vignette, so a frame is
 * never a flat colour and no single reference pixel can tell content from
 * background. Comparing every pixel with the average of its own block does:
 * smooth gradients vanish, while type, bars and marks stand out.
 */
function contentCoverage(image) {
  const { width, height, pixels } = image;
  const blocksX = Math.ceil(width / CONTENT_BLOCK);
  const blocksY = Math.ceil(height / CONTENT_BLOCK);
  const sums = new Float64Array(blocksX * blocksY);
  const counts = new Float64Array(blocksX * blocksY);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const block = Math.floor(y / CONTENT_BLOCK) * blocksX + Math.floor(x / CONTENT_BLOCK);
      const offset = (y * width + x) * 3;
      sums[block] += (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
      counts[block] += 1;
    }
  }

  const averages = sums.map((sum, index) => (counts[index] > 0 ? sum / counts[index] : 0));

  let drawn = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const block = Math.floor(y / CONTENT_BLOCK) * blocksX + Math.floor(x / CONTENT_BLOCK);
      const offset = (y * width + x) * 3;
      const luma = (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
      if (Math.abs(luma - averages[block]) > CONTENT_THRESHOLD) drawn += 1;
    }
  }

  return (drawn / (width * height)) * 100;
}

export const DEFAULT_SAMPLE_TIMES = [
  { seconds: 0.5, label: 't=0.5s entrance' },
  { seconds: 2.2, label: 't=2.2s reveal' },
  { seconds: 4.5, label: 't=4.5s emphasis' },
];

export const TEXT_SAMPLE_TIMES = [
  { seconds: 0.2, label: 't=0.2s mask starts' },
  { seconds: 1.0, label: 't=1.0s mask midway' },
  { seconds: 4.0, label: 't=4.0s settled' },
];

export function analyseRender(video, sampleTimes = DEFAULT_SAMPLE_TIMES) {
  if (!fs.existsSync(video)) {
    throw new Error(`Missing render output: ${video}`);
  }
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'render-check-'));
  try {
    return sampleTimes.map(({ seconds, label }, index) => {
      const file = path.join(tempDir, `frame-${index}.png`);
      extractFrame(video, seconds, file);
      return analyze(decodePng(file), label);
    });
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

export function evaluateRender(rows) {
  const [first, , last] = rows;
  const failures = [];

  if (!(last.drawn > first.drawn)) {
    failures.push(
      `Expected more drawn content at the end of the clip than at the start (drawn ${first.drawn.toFixed(2)}% -> ${last.drawn.toFixed(2)}%).`,
    );
  }
  if (!(last.accent > 0.1 || last.series > 0.1)) {
    failures.push('Expected the coloured series to be visible in the final frame.');
  }
  if (last.background > 97) {
    failures.push('Final frame is almost entirely background - the chart is likely not drawn.');
  }
  if (last.contentWidth < 0.5) {
    failures.push(
      `Expected drawn content to span at least half the canvas width (got ${(last.contentWidth * 100).toFixed(0)}%).`,
    );
  }
  if (last.contentHeight < 0.3) {
    failures.push(
      `Expected drawn content to span at least 30% of the canvas height (got ${(last.contentHeight * 100).toFixed(0)}%).`,
    );
  }
  return failures;
}

export function evaluateTextRender(rows) {
  const [first, , last] = rows;
  const failures = [];

  if (!(last.drawn > first.drawn)) {
    failures.push(
      `Expected the card to reveal more text as the clip runs (drawn ${first.drawn.toFixed(2)}% -> ${last.drawn.toFixed(2)}%).`,
    );
  }
  if (!(last.drawn > 1.5)) {
    failures.push(
      `Expected the settled card to cover at least 1.5% of the frame with type (got ${last.drawn.toFixed(2)}%).`,
    );
  }
  if (!(last.accent > 0.02)) {
    failures.push(
      `Expected the emphasised phrase or accent bar to show accent colour in the final frame (got ${last.accent.toFixed(2)}%).`,
    );
  }
  if (last.contentWidth < 0.4) {
    failures.push(
      `Expected the text block to span at least 40% of the canvas width (got ${(last.contentWidth * 100).toFixed(0)}%).`,
    );
  }
  if (last.contentHeight < 0.4) {
    failures.push(
      `Expected the text block to span at least 40% of the canvas height (got ${(last.contentHeight * 100).toFixed(0)}%).`,
    );
  }
  return failures;
}

export function printRows(rows) {
  for (const row of rows) {
    console.log(
      `${row.label.padEnd(24)} ink=${`${row.ink.toFixed(2)}%`.padStart(7)}  accent=${`${row.accent.toFixed(2)}%`.padStart(7)}  drawn=${`${row.drawn.toFixed(2)}%`.padStart(7)}  background=${`${row.background.toFixed(2)}%`.padStart(7)}  content=${(row.contentWidth * 100).toFixed(0)}%x${(row.contentHeight * 100).toFixed(0)}%`,
    );
  }
}

const PICTURE_BLOCK_GRID = 8;
const SCENE_INK = [32, 32, 32];
const MARKER_INK = [166, 61, 47];

function pictureSignature(image) {
  const blocks = new Array(PICTURE_BLOCK_GRID * PICTURE_BLOCK_GRID).fill(0);
  const counts = new Array(blocks.length).fill(0);
  const blockWidth = image.width / PICTURE_BLOCK_GRID;
  const blockHeight = image.height / PICTURE_BLOCK_GRID;

  for (let y = 0; y < image.height; y += 1) {
    const row = Math.min(PICTURE_BLOCK_GRID - 1, Math.floor(y / blockHeight));
    for (let x = 0; x < image.width; x += 1) {
      const column = Math.min(PICTURE_BLOCK_GRID - 1, Math.floor(x / blockWidth));
      const index = row * PICTURE_BLOCK_GRID + column;
      const offset = (y * image.width + x) * 3;
      const luma =
        0.2126 * image.pixels[offset] +
        0.7152 * image.pixels[offset + 1] +
        0.0722 * image.pixels[offset + 2];
      blocks[index] += luma;
      counts[index] += 1;
    }
  }

  return blocks.map((total, index) => (counts[index] > 0 ? total / counts[index] : 0));
}

function analysePicture(image, label) {
  const { width, height, pixels } = image;
  const total = width * height;
  const border = Math.max(1, Math.round(Math.min(width, height) * 0.01));

  let borderInk = 0;
  let borderCount = 0;
  let accent = 0;
  let marker = 0;
  let lumaTotal = 0;
  let chromaTotal = 0;
  let noiseTotal = 0;
  let noiseCount = 0;
  let cornerLumaTotal = 0;
  let cornerCount = 0;
  const cornerSize = Math.max(1, Math.round(Math.min(width, height) * 0.12));

  const isCorner = (x, y) =>
    (x < cornerSize || x >= width - cornerSize) &&
    (y < cornerSize || y >= height - cornerSize);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 3;
      const r = pixels[offset];
      const g = pixels[offset + 1];
      const b = pixels[offset + 2];
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      lumaTotal += luma;
      chromaTotal += Math.max(r, g, b) - Math.min(r, g, b);

      if (isCorner(x, y)) {
        cornerLumaTotal += luma;
        cornerCount += 1;
      }

      if (x + 1 < width) {
        const rightOffset = (y * width + x + 1) * 3;
        const rightLuma =
          0.2126 * pixels[rightOffset] +
          0.7152 * pixels[rightOffset + 1] +
          0.0722 * pixels[rightOffset + 2];
        noiseTotal += Math.abs(rightLuma - luma);
        noiseCount += 1;
      }

      if (near(r, g, b, ACCENT, 45) || (r > 180 && g > 100 && g < 140 && b < 80)) accent += 1;
      if (near(r, g, b, MARKER_INK, 60)) marker += 1;

      const onBorder = x < border || y < border || x >= width - border || y >= height - border;
      if (onBorder) {
        borderCount += 1;
        if (near(r, g, b, SCENE_INK, 3)) borderInk += 1;
      }
    }
  }

  const signature = pictureSignature(image);
  const mean = signature.reduce((sum, value) => sum + value, 0) / signature.length;
  const spread = Math.sqrt(
    signature.reduce((sum, value) => sum + (value - mean) ** 2, 0) / signature.length,
  );

  return {
    label,
    borderInk: borderCount > 0 ? borderInk / borderCount : 0,
    accent: (accent / total) * 100,
    marker: (marker / total) * 100,
    meanLuma: lumaTotal / total,
    chroma: chromaTotal / total,
    noise: noiseCount > 0 ? noiseTotal / noiseCount : 0,
    cornerLuma: cornerCount > 0 ? cornerLumaTotal / cornerCount : 0,
    spread,
    signature,
  };
}

export function measurePicture(video, seconds, label = `t=${seconds}s`, size = null) {
  if (!fs.existsSync(video)) {
    throw new Error(`Missing render output: ${video}`);
  }
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'picture-measure-'));
  try {
    const file = path.join(tempDir, 'frame.png');
    extractFrame(video, seconds, file, size);
    return analysePicture(decodePng(file), label);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

function signatureDelta(a, b) {
  let total = 0;
  for (let index = 0; index < a.length; index += 1) {
    total += Math.abs(a[index] - b[index]);
  }
  return total / a.length;
}

export const PICTURE_SAMPLE_TIMES = [
  { seconds: 0.6, label: 't=0.6s start framing' },
  { seconds: 2.0, label: 't=2.0s mid move' },
  { seconds: 4.6, label: 't=4.6s end framing' },
];

export function analysePictureRender(video, sampleTimes = PICTURE_SAMPLE_TIMES) {
  if (!fs.existsSync(video)) {
    throw new Error(`Missing render output: ${video}`);
  }
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'picture-check-'));
  try {
    return sampleTimes.map(({ seconds, label }, index) => {
      const file = path.join(tempDir, `frame-${index}.png`);
      extractFrame(video, seconds, file);
      return analysePicture(decodePng(file), label);
    });
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

export function evaluatePictureRender(rows) {
  const failures = [];

  if (rows.length < 3) {
    return ['Expected at least three sample frames to check a camera move.'];
  }

  for (const row of rows) {
    if (row.borderInk > 0.5) {
      failures.push(
        `${row.label}: ${(row.borderInk * 100).toFixed(0)}% of the frame border is the scene background, so the still is not covering the frame.`,
      );
    }
    if (!(row.meanLuma > 60)) {
      failures.push(
        `${row.label}: the frame is as dark as the empty scene background (luma ${row.meanLuma.toFixed(1)}), so the still is not rendering.`,
      );
    }
    if (!(row.spread > 8)) {
      failures.push(
        `${row.label}: the frame is nearly flat (block spread ${row.spread.toFixed(1)}), which suggests an empty or single-colour frame.`,
      );
    }
  }

  const bestAccent = rows.reduce((best, row) => Math.max(best, row.accent), 0);
  if (!(bestAccent > 0.5)) {
    failures.push(
      `Expected the warm accent of the still to be visible somewhere in the clip (best ${bestAccent.toFixed(2)}%).`,
    );
  }

  const first = rows[0];
  const last = rows[rows.length - 1];
  const delta = signatureDelta(first.signature, last.signature);
  if (!(delta > 3)) {
    failures.push(
      `Expected the framing to change over the clip (block delta ${delta.toFixed(2)} between the first and last frame).`,
    );
  }

  return failures;
}

export function printPictureRows(rows) {
  for (const row of rows) {
    console.log(
      `${row.label.padEnd(24)} borderInk=${`${(row.borderInk * 100).toFixed(1)}%`.padStart(7)}  accent=${`${row.accent.toFixed(2)}%`.padStart(7)}  marker=${`${row.marker.toFixed(2)}%`.padStart(7)}  meanLuma=${row.meanLuma.toFixed(1).padStart(6)}  spread=${row.spread.toFixed(1).padStart(5)}`,
    );
  }
  console.log(
    `${'block delta first->last'.padEnd(24)} ${signatureDelta(
      rows[0].signature,
      rows[rows.length - 1].signature,
    ).toFixed(2)}`,
  );
}

export const ARTICLE_SAMPLE_TIMES = [
  { seconds: 0.6, label: 't=0.6s first marks' },
  { seconds: 2.0, label: 't=2.0s mid move' },
  { seconds: 4.6, label: 't=4.6s last marks' },
];

export function analyseArticleRender(video, sampleTimes = ARTICLE_SAMPLE_TIMES) {
  return analysePictureRender(video, sampleTimes);
}

export function evaluateArticleRender(rows) {
  const failures = evaluatePictureRender(rows);
  if (rows.length < 3) return failures;

  const first = rows[0];
  const last = rows[rows.length - 1];
  if (!(last.marker > 0.05)) {
    failures.push(
      `Expected the drawn annotation marks to be visible at ${last.label} (marker ${last.marker.toFixed(3)}%).`,
    );
  }
  if (!(last.marker > first.marker * 2)) {
    failures.push(
      `Expected the annotation marks to accumulate over the clip (${first.marker.toFixed(
        3,
      )}% at ${first.label} -> ${last.marker.toFixed(3)}% at ${last.label}).`,
    );
  }
  return failures;
}

export function printArticleRows(rows) {
  printPictureRows(rows);
}

export const TIMELINE_SAMPLE_TIMES = [
  { seconds: 0.2, label: 't=0.2s entrance' },
  { seconds: 2.0, label: 't=2.0s scrolling' },
  { seconds: 4.4, label: 't=4.4s settled' },
];

const TIMELINE_POINTER_ROWS = [184, 195];
const TIMELINE_LABEL_ROWS = [200, 214];
const TIMELINE_BAR_ROWS = [234, 240];

const isAccent = (r, g, b) =>
  near(r, g, b, ACCENT, 45) || (r - b > 60 && r > 150 && g > 90 && g < r);

function accentCentre(pixels, rows) {
  let total = 0;
  let weighted = 0;
  for (let y = rows[0]; y <= rows[1]; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const offset = (y * WIDTH + x) * 3;
      const r = pixels[offset];
      const g = pixels[offset + 1];
      const b = pixels[offset + 2];
      if (isAccent(r, g, b)) {
        total += 1;
        weighted += x;
      }
    }
  }
  return { count: total, centre: total > 0 ? weighted / total : null };
}

function analyseTimeline(image, label) {
  const { pixels } = image;
  const pointer = accentCentre(pixels, TIMELINE_POINTER_ROWS);
  const focusLabel = accentCentre(pixels, TIMELINE_LABEL_ROWS);

  let barColumns = 0;
  for (let x = 0; x < WIDTH; x += 1) {
    let drawn = false;
    for (let y = TIMELINE_BAR_ROWS[0]; y <= TIMELINE_BAR_ROWS[1]; y += 1) {
      const offset = (y * WIDTH + x) * 3;
      const r = pixels[offset];
      const g = pixels[offset + 1];
      const b = pixels[offset + 2];
      if (!near(r, g, b, BACKGROUND, 26)) {
        drawn = true;
        break;
      }
    }
    if (drawn) barColumns += 1;
  }

  return {
    label,
    pointerPixels: pointer.count,
    pointerCentre: pointer.centre,
    focusLabelPixels: focusLabel.count,
    focusLabelCentre: focusLabel.centre,
    barCoverage: barColumns / WIDTH,
  };
}

export function analyseTimelineRender(video, sampleTimes = TIMELINE_SAMPLE_TIMES) {
  if (!fs.existsSync(video)) {
    throw new Error(`Missing render output: ${video}`);
  }
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'timeline-check-'));
  try {
    return sampleTimes.map(({ seconds, label }, index) => {
      const file = path.join(tempDir, `frame-${index}.png`);
      extractFrame(video, seconds, file);
      return analyseTimeline(decodePng(file), label);
    });
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

export function evaluateTimelineRender(rows) {
  const failures = [];
  const middle = WIDTH / 2;

  for (const row of rows) {
    if (!(row.pointerPixels > 4)) {
      failures.push(
        `${row.label}: no accent-coloured pointer found in the middle of the frame (${row.pointerPixels} pixels).`,
      );
      continue;
    }
    if (Math.abs(row.pointerCentre - middle) > 4) {
      failures.push(
        `${row.label}: the pointer sits at x=${row.pointerCentre.toFixed(1)} instead of the centre (${middle}), so it is not anchored.`,
      );
    }
  }

  const last = rows[rows.length - 1];
  if (last && last.focusLabelPixels > 4 && Math.abs(last.focusLabelCentre - middle) > 6) {
    failures.push(
      `Expected the year in focus to settle under the pointer, but it sits at x=${last.focusLabelCentre.toFixed(1)} (centre ${middle}).`,
    );
  }
  if (last && !(last.barCoverage > 0.8)) {
    failures.push(
      `Expected the timeline bar to run across the frame, but it only covers ${(last.barCoverage * 100).toFixed(0)}% of the width.`,
    );
  }

  return failures;
}

export function printTimelineRows(rows) {
  for (const row of rows) {
    const centre = (value) => (value === null ? '   —' : value.toFixed(1).padStart(5));
    console.log(
      `${row.label.padEnd(24)} pointer=${centre(row.pointerCentre)}  focus=${centre(row.focusLabelCentre)}  bar=${`${(row.barCoverage * 100).toFixed(0)}%`.padStart(4)}`,
    );
  }
}

// ---------------------------------------------------------------------------
// Map sample: the world view is drawn, the camera moves, the highlight fills
// and the routes draw in the accent colour.

export const MAP_SAMPLE_TIMES = [
  { seconds: 0.3, label: 't=0.3s world view' },
  { seconds: 3.3, label: 't=3.3s East Asia filled' },
  { seconds: 7.6, label: 't=7.6s routes drawn' },
];

// The sample's paper palette under its light paper texture and vignette:
// the sea is a pale blue-grey, the land a near-white warm neutral.
const isMapOcean = (r, g, b) => b - r >= 3 && r >= 175 && r <= 228 && g >= r;
const isMapLand = (r, g, b) => Math.min(r, g, b) >= 214 && Math.max(r, g, b) - Math.min(r, g, b) <= 14;

// The map sample marks East Asia in its own warm highlight salmon and draws
// routes in blue. The generic chart orange was retired with that palette, so
// count the colours the sample actually uses.
const MAP_HIGHLIGHT = [240, 123, 116];
const MAP_ROUTE = [47, 110, 186];
const isMapAccent = (r, g, b) => near(r, g, b, MAP_HIGHLIGHT, 45) || near(r, g, b, MAP_ROUTE, 45);

export function analyseMap(image, label) {
  const { pixels } = image;
  let ocean = 0;
  let land = 0;
  let accent = 0;
  for (let index = 0; index < pixels.length; index += 3) {
    const r = pixels[index];
    const g = pixels[index + 1];
    const b = pixels[index + 2];
    if (isMapOcean(r, g, b)) ocean += 1;
    else if (isMapLand(r, g, b)) land += 1;
    else if (isMapAccent(r, g, b)) accent += 1;
  }
  return {
    label,
    ocean: (ocean / TOTAL) * 100,
    land: (land / TOTAL) * 100,
    accent: (accent / TOTAL) * 100,
    signature: pictureSignature(image),
  };
}

export function analyseMapRender(video, sampleTimes = MAP_SAMPLE_TIMES) {
  if (!fs.existsSync(video)) {
    throw new Error(`Missing render output: ${video}`);
  }
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'map-check-'));
  try {
    return sampleTimes.map(({ seconds, label }, index) => {
      const file = path.join(tempDir, `frame-${index}.png`);
      extractFrame(video, seconds, file);
      return analyseMap(decodePng(file), label);
    });
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

export function evaluateMapRender(rows) {
  const failures = [];
  const [first, middle, last] = rows;
  for (const row of rows) {
    if (!(row.ocean > 5)) failures.push(`${row.label}: the sea fill is missing (${row.ocean.toFixed(1)}% of the frame).`);
    if (!(row.land > 5)) failures.push(`${row.label}: the land fill is missing (${row.land.toFixed(1)}% of the frame).`);
  }
  if (first && first.accent > 1) {
    failures.push(`${first.label}: the highlight is already showing before it is timed to start (${first.accent.toFixed(2)}% accent).`);
  }
  if (middle && !(middle.accent > 2)) {
    failures.push(`${middle.label}: expected the East Asia highlight to fill in the accent colour (${middle.accent.toFixed(2)}%).`);
  }
  if (last && !(last.accent > 0.5)) {
    failures.push(`${last.label}: expected the highlight and routes in the accent colour (${last.accent.toFixed(2)}%).`);
  }
  if (first && middle && signatureDelta(first.signature, middle.signature) < 4) {
    failures.push('The frame barely changes between the world view and East Asia, so the camera did not move.');
  }
  return failures;
}

export function printMapRows(rows) {
  for (const row of rows) {
    console.log(
      `${row.label.padEnd(26)} ocean=${`${row.ocean.toFixed(1)}%`.padStart(6)}  land=${`${row.land.toFixed(1)}%`.padStart(6)}  accent=${`${row.accent.toFixed(2)}%`.padStart(7)}`,
    );
  }
}

// ---------------------------------------------------------------------------
// Vintage sample: black and white (only a light tint), dark bars beside a 4:3
// picture, a shadow box darker at the edges than the centre, and wear that
// changes from frame to frame.

export const VINTAGE_SAMPLE_TIMES = [
  { seconds: 1.0, label: 't=1.0s' },
  { seconds: 2.5, label: 't=2.5s' },
  { seconds: 4.0, label: 't=4.0s' },
];

export function analyseVintage(image, label) {
  const { pixels } = image;
  const luma = (x, y) => {
    const o = (y * WIDTH + x) * 3;
    return 0.2126 * pixels[o] + 0.7152 * pixels[o + 1] + 0.0722 * pixels[o + 2];
  };
  let chroma = 0;
  let count = 0;
  const left = Math.round(WIDTH * 0.125);
  const right = WIDTH - left;
  for (let y = 0; y < HEIGHT; y += 2) {
    for (let x = left + 4; x < right - 4; x += 2) {
      const o = (y * WIDTH + x) * 3;
      chroma += Math.max(pixels[o], pixels[o + 1], pixels[o + 2]) - Math.min(pixels[o], pixels[o + 1], pixels[o + 2]);
      count += 1;
    }
  }
  const mean = (x0, y0, x1, y1) => {
    let sum = 0;
    let n = 0;
    for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) { sum += luma(x, y); n += 1; }
    return n ? sum / n : 0;
  };
  return {
    label,
    chroma: chroma / Math.max(1, count),
    bars: Math.max(mean(0, 0, left - 4, HEIGHT), mean(right + 4, 0, WIDTH, HEIGHT)),
    edge: (mean(left + 2, 10, left + 14, HEIGHT - 10) + mean(right - 14, 10, right - 2, HEIGHT - 10)) / 2,
    centre: mean(WIDTH / 2 - 40, HEIGHT / 2 - 30, WIDTH / 2 + 40, HEIGHT / 2 + 30),
    signature: pictureSignature(image),
  };
}

export function analyseVintageRender(video, sampleTimes = VINTAGE_SAMPLE_TIMES) {
  if (!fs.existsSync(video)) throw new Error(`Missing render output: ${video}`);
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vintage-check-'));
  try {
    return sampleTimes.map(({ seconds, label }, index) => {
      const file = path.join(tempDir, `frame-${index}.png`);
      extractFrame(video, seconds, file);
      return analyseVintage(decodePng(file), label);
    });
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

export function evaluateVintageRender(rows) {
  const failures = [];
  for (const row of rows) {
    if (row.chroma > 28) failures.push(`${row.label}: the picture still carries colour (chroma ${row.chroma.toFixed(1)}), so it is not black and white.`);
    if (row.bars > 12) failures.push(`${row.label}: the bars beside the 4:3 frame are not black (luma ${row.bars.toFixed(1)}).`);
    if (!(row.edge < row.centre * 0.8)) failures.push(`${row.label}: the edges (${row.edge.toFixed(1)}) are not darker than the centre (${row.centre.toFixed(1)}), so the shadow box is missing.`);
  }
  if (rows.length > 1 && signatureDelta(rows[0].signature, rows[1].signature) < 0.5) {
    failures.push('The picture is identical between samples, so grain, flicker and the push-in are not moving.');
  }
  return failures;
}

export function printVintageRows(rows) {
  for (const row of rows) {
    console.log(`${row.label.padEnd(10)} chroma=${row.chroma.toFixed(1).padStart(5)}  bars=${row.bars.toFixed(1).padStart(5)}  edge=${row.edge.toFixed(1).padStart(6)}  centre=${row.centre.toFixed(1).padStart(6)}`);
  }
}
