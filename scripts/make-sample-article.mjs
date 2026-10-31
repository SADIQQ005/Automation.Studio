import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WIDTH = 1600;
const HEIGHT = 2200;
const CANVAS = { width: 1920, height: 1080, fps: 30, durationInFrames: 150 };
const SCENE_INK = [32, 32, 32];

const here = dirname(fileURLToPath(import.meta.url));
const output = resolve(here, '../samples/projects/sample-article.json');

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c;
  }
  return table;
})();

function crc32(buffer) {
  let crc = -1;
  for (const byte of buffer) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ -1) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeAndData = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeAndData), 0);
  return Buffer.concat([length, typeAndData, crc]);
}

function encodePng(width, height, pixels) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const PAPER = [251, 249, 244];
const RULE_DARK = [27, 27, 27];
const BAR = [180, 174, 161];
const BAR_DARK = [138, 132, 120];
const BOX_FILL = [233, 228, 216];
const BOX_EDGE = [201, 195, 180];
const CHART_LINE = [78, 124, 123];
const MARKER = [166, 61, 47];
const ACCENT = [217, 119, 54];
const MUTED = [107, 104, 98];
const CALLOUT_FILL = [243, 240, 232];
const QUOTE_FILL = [241, 237, 227];

const pixels = Buffer.alloc(WIDTH * HEIGHT * 4);

function setPixel(x, y, color) {
  const px = Math.round(x);
  const py = Math.round(y);
  if (px < 0 || py < 0 || px >= WIDTH || py >= HEIGHT) return;
  const offset = (py * WIDTH + px) * 4;
  pixels[offset] = color[0];
  pixels[offset + 1] = color[1];
  pixels[offset + 2] = color[2];
  pixels[offset + 3] = 255;
}

function fill(x, y, width, height, color) {
  const left = Math.max(0, Math.round(x));
  const top = Math.max(0, Math.round(y));
  const right = Math.min(WIDTH, Math.round(x + width));
  const bottom = Math.min(HEIGHT, Math.round(y + height));
  for (let py = top; py < bottom; py += 1) {
    for (let px = left; px < right; px += 1) setPixel(px, py, color);
  }
}

function outline(x, y, width, height, thickness, color) {
  fill(x, y, width, thickness, color);
  fill(x, y + height - thickness, width, thickness, color);
  fill(x, y, thickness, height, color);
  fill(x + width - thickness, y, thickness, height, color);
}

function segment(x0, y0, x1, y1, thickness, color) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  const count = Math.max(1, Math.round(steps));
  for (let step = 0; step <= count; step += 1) {
    const t = step / count;
    const cx = x0 + (x1 - x0) * t;
    const cy = y0 + (y1 - y0) * t;
    fill(cx - thickness / 2, cy - thickness / 2, thickness, thickness, color);
  }
}

function ring(cx, cy, radius, thickness, color) {
  const outer = radius + thickness / 2;
  const inner = radius - thickness / 2;
  const limit = Math.ceil(outer) + 1;
  for (let dy = -limit; dy <= limit; dy += 1) {
    for (let dx = -limit; dx <= limit; dx += 1) {
      const distance = Math.hypot(dx, dy);
      if (distance <= outer && distance >= inner) setPixel(cx + dx, cy + dy, color);
    }
  }
}

function disc(cx, cy, radius, color) {
  const limit = Math.ceil(radius) + 1;
  for (let dy = -limit; dy <= limit; dy += 1) {
    for (let dx = -limit; dx <= limit; dx += 1) {
      if (Math.hypot(dx, dy) <= radius) setPixel(cx + dx, cy + dy, color);
    }
  }
}

function seeded(seed) {
  const value = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function textLines(x, yStart, yEnd, columnWidth, seed) {
  const lines = [];
  let index = 0;
  for (let y = yStart; y + 14 <= yEnd; y += 26) {
    const paragraphEnd = index % 7 === 6;
    const factor = paragraphEnd
      ? 0.32 + 0.24 * seeded(seed + index + 900)
      : 0.62 + 0.38 * seeded(seed + index);
    lines.push({
      x,
      y,
      width: Math.round(columnWidth * factor),
      height: 14,
      color: index % 7 === 0 ? BAR_DARK : BAR,
    });
    index += 1;
  }
  return lines;
}

function drawBars(lines) {
  lines.forEach((line) => fill(line.x, line.y, line.width, line.height, line.color));
}

function registrationMark(cx, cy) {
  fill(cx - 16, cy - 2, 32, 4, MARKER);
  fill(cx - 2, cy - 16, 4, 32, MARKER);
}

function buildPage() {
  fill(0, 0, WIDTH, HEIGHT, PAPER);

  registrationMark(58, 58);
  registrationMark(WIDTH - 58, 58);
  registrationMark(58, HEIGHT - 58);
  registrationMark(WIDTH - 58, HEIGHT - 58);

  fill(100, 100, 1400, 10, RULE_DARK);
  [MARKER, CHART_LINE, ACCENT, RULE_DARK].forEach((color, index) => {
    fill(100 + index * 60, 126, 44, 44, color);
  });
  fill(100, 190, 1400, 3, MUTED);

  fill(100, 240, 680, 400, BOX_FILL);
  outline(100, 240, 680, 400, 3, BOX_EDGE);
  fill(140, 596, 605, 3, BOX_EDGE);

  const chartY = [560, 520, 540, 500, 520, 470, 430, 500, 470, 520, 490, 540];
  const chartX = chartY.map((_, index) => 140 + index * 55);
  for (let index = 0; index < chartY.length - 1; index += 1) {
    segment(chartX[index], chartY[index], chartX[index + 1], chartY[index + 1], 6, CHART_LINE);
  }
  disc(470, 430, 11, MARKER);

  fill(100, 664, 420, 22, BAR);
  fill(100, 694, 240, 14, BAR);

  drawBars(textLines(100, 744, 784, 680, 11));
  fill(100, 790, 680, 170, CALLOUT_FILL);
  outline(100, 790, 680, 170, 2, BOX_EDGE);
  ring(440, 850, 50, 5, CHART_LINE);
  disc(440, 850, 12, MARKER);
  drawBars(textLines(100, 980, 1500, 680, 41));

  drawBars(textLines(860, 240, 780, 640, 71));
  fill(860, 820, 460, 240, QUOTE_FILL);
  outline(860, 820, 460, 240, 4, ACCENT);
  [860, 900, 940, 980].forEach((y, index) => {
    fill(900, y, index === 3 ? 300 : 380, 14, BAR_DARK);
  });
  fill(900, 1020, 70, 14, ACCENT);
  drawBars(textLines(860, 1100, 1500, 640, 101));

  fill(100, 1560, 1400, 300, CALLOUT_FILL);
  outline(100, 1560, 1400, 300, 3, MUTED);
  for (let row = 0; row < 3; row += 1) {
    for (let column = 0; column < 9; column += 1) {
      const x = 170 + column * 130;
      const y = 1610 + row * 70;
      const accent = row === 1 && column === 4;
      fill(x, y, 60, 60, accent ? MARKER : (row + column) % 2 === 0 ? BOX_FILL : BOX_EDGE);
    }
  }

  for (let x = 100; x <= 1460; x += 40) fill(x, 1960, 3, 40, MUTED);
  fill(100, 2050, 1400, 3, RULE_DARK);
  fill(100, 2080, 24, 24, RULE_DARK);
  fill(140, 2086, 200, 14, BAR);
}

function sampleProject(dataUrl) {
  return {
    project: {
      id: 'sample-article',
      schemaVersion: 2,
      name: 'Sample Article Clip',
      compositionType: 'article',
      canvas: CANVAS,
      theme: {
        id: 'documentary-warm',
        name: 'Documentary Warm',
        description: 'Paper-white surfaces, warm accent, restrained cultural-documentary palette.',
        colors: {
          background: '#F7F5F0',
          surface: '#FCFBF8',
          ink: '#202020',
          inkMuted: '#6B6862',
          accent: '#D97736',
          border: '#E4DFD5',
          grid: '#DEDAD0',
          highlight: '#F2C9A6',
          series: ['#202020', '#D97736', '#6B6862', '#4E7C7B', '#A63D2F'],
        },
        typography: {
          display: '"Source Serif 4 Variable", Georgia, serif',
          body: '"Inter Variable", system-ui, sans-serif',
          mono: '"SFMono-Regular", "Menlo", monospace',
        },
      },
      assets: [
        {
          id: 'doc-sample-page',
          kind: 'document',
          name: 'Synthetic document test page (generated)',
          relativePath: 'embedded/sample-article-page.png',
          mimeType: 'image/png',
          width: WIDTH,
          height: HEIGHT,
          dataUrl,
          bytes: dataUrl.length,
        },
      ],
      exportSettings: {
        filename: 'sample-article.mp4',
        outputDirectory: './out',
        container: 'mp4',
        videoCodec: 'h264',
        pixelFormat: 'yuv420p',
        includeAudio: false,
      },
      content: {
        layoutMode: 'source-image',
        assetId: 'doc-sample-page',
        camera: {
          start: { frame: 10, zoom: 1, focusX: 0.5, focusY: 0.3 },
          intermediates: [{ frame: 70, zoom: 1.35, focusX: 0.48, focusY: 0.45 }],
          end: { frame: 130, zoom: 1.7, focusX: 0.5, focusY: 0.55 },
          easing: 'ease-in-out',
          clampToBounds: true,
        },
        annotations: [],
        sourceText: '',
      },
      animation: {
        preset: 'custom',
        startFrame: 10,
        durationInFrames: 120,
        easing: 'ease-in-out',
        holdFrames: 20,
      },
      background: {
        texture: 20,
        particles: 12,
        particleSpeed: 35,
        vignette: 30,
      },
    },
  };
}

buildPage();

let sceneInkHits = 0;
let alphaMisses = 0;
for (let index = 0; index < pixels.length; index += 4) {
  if (
    pixels[index] === SCENE_INK[0] &&
    pixels[index + 1] === SCENE_INK[1] &&
    pixels[index + 2] === SCENE_INK[2]
  ) {
    sceneInkHits += 1;
  }
  if (pixels[index + 3] !== 255) alphaMisses += 1;
}
if (sceneInkHits > 0) {
  throw new Error(
    `The generated page contains ${sceneInkHits} pixels equal to the scene background colour, which would make blank-edge detection ambiguous.`,
  );
}
if (alphaMisses > 0) {
  throw new Error(`The generated page contains ${alphaMisses} pixels with partial alpha.`);
}

const png = encodePng(WIDTH, HEIGHT, pixels);
const dataUrl = `data:image/png;base64,${png.toString('base64')}`;
const project = sampleProject(dataUrl);
writeFileSync(output, `${JSON.stringify(project, null, 2)}\n`, 'utf8');

console.log(
  `Wrote ${output} with a ${WIDTH}×${HEIGHT} generated PNG (${(png.length / 1024).toFixed(1)} KiB raw, ${(
    dataUrl.length / 1024
  ).toFixed(1)} KiB embedded, no default marks).`,
);
