import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WIDTH = 2304;
const HEIGHT = 1536;
const CANVAS = { width: 1920, height: 1080, fps: 30, durationInFrames: 150 };
const BACKGROUND_INK = [32, 32, 32];

const here = dirname(fileURLToPath(import.meta.url));
const output = resolve(here, '../samples/projects/sample-picture.json');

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

const MARKERS = [
  { x: 24, y: 24, color: [179, 58, 43] },
  { x: WIDTH - 144, y: 24, color: [47, 111, 107] },
  { x: 24, y: HEIGHT - 144, color: [217, 119, 54] },
  { x: WIDTH - 144, y: HEIGHT - 144, color: [27, 27, 27] },
];

function pattern(x, y) {
  for (const marker of MARKERS) {
    if (x >= marker.x && x < marker.x + 120 && y >= marker.y && y < marker.y + 120) {
      return marker.color;
    }
  }

  if (y > HEIGHT - 40) {
    return Math.floor(x / 32) % 2 === 0 ? [245, 241, 232] : [27, 27, 27];
  }

  const targetX = Math.round(WIDTH * 0.32);
  const targetY = Math.round(HEIGHT * 0.42);
  const dx = x - targetX;
  const dy = y - targetY;
  const distance = Math.sqrt(dx * dx + dy * dy);
  if (distance < 128) {
    return Math.floor(distance / 24) % 2 === 0
      ? [245, 241, 232]
      : [27, 27, 27];
  }

  if ((x + y) % 64 < 2) {
    return [27, 27, 27];
  }

  return [
    40 + Math.round((150 * x) / WIDTH),
    90 + Math.round((60 * y) / HEIGHT),
    170 - Math.round((90 * x) / WIDTH),
  ];
}

function buildPixels() {
  const pixels = Buffer.alloc(WIDTH * HEIGHT * 4);
  let inkHits = 0;
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const [r, g, b] = pattern(x, y);
      if (r === BACKGROUND_INK[0] && g === BACKGROUND_INK[1] && b === BACKGROUND_INK[2]) inkHits += 1;
      const offset = (y * WIDTH + x) * 4;
      pixels[offset] = r;
      pixels[offset + 1] = g;
      pixels[offset + 2] = b;
      pixels[offset + 3] = 255;
    }
  }
  if (inkHits > 0) {
    throw new Error(
      `The generated pattern contains ${inkHits} pixels equal to the scene background colour, which would make blank-edge detection ambiguous.`,
    );
  }
  return pixels;
}

function sampleProject(dataUrl) {
  return {
    project: {
      id: 'sample-picture',
      schemaVersion: 2,
      name: 'Sample Picture Clip',
      compositionType: 'picture',
      canvas: CANVAS,
      theme: {
        id: 'documentary-warm',
        name: 'Documentary Warm',
        description:
          'Paper-white surfaces, warm accent, restrained cultural-documentary palette.',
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
          id: 'pic-sample-still',
          kind: 'image',
          name: 'Synthetic test pattern (generated)',
          relativePath: 'embedded/sample-picture.png',
          mimeType: 'image/png',
          width: WIDTH,
          height: HEIGHT,
          dataUrl,
          bytes: dataUrl.length,
        },
      ],
      exportSettings: {
        filename: 'sample-picture.mp4',
        outputDirectory: './out',
        container: 'mp4',
        videoCodec: 'h264',
        pixelFormat: 'yuv420p',
        includeAudio: false,
      },
      content: {
        assetId: 'pic-sample-still',
        camera: {
          start: { frame: 15, zoom: 1.2, focusX: 0.4167, focusY: 0.42 },
          end: { frame: 105, zoom: 1.2, focusX: 0.5833, focusY: 0.42 },
          intermediates: [],
          easing: 'ease-in-out',
          clampToBounds: true,
        },
        focalPoint: { x: 0.32, y: 0.42 },
        treatments: {
          brightness: 0,
          contrast: 0,
          saturation: 0,
          vignette: 0,
          filmGrain: 0,
          blur: 0,
        },
      },
      animation: {
        preset: 'pan-left-to-right',
        startFrame: 15,
        durationInFrames: 90,
        easing: 'ease-in-out',
        holdFrames: 30,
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

const png = encodePng(WIDTH, HEIGHT, buildPixels());
const dataUrl = `data:image/png;base64,${png.toString('base64')}`;
const project = sampleProject(dataUrl);
writeFileSync(output, `${JSON.stringify(project, null, 2)}\n`, 'utf8');

console.log(
  `Wrote ${output} with a ${WIDTH}×${HEIGHT} generated PNG (${(png.length / 1024).toFixed(1)} KiB raw, ${(
    dataUrl.length / 1024
  ).toFixed(1)} KiB embedded).`,
);
