import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { compositor, measurePicture, root } from './lib/frame-check.mjs';

const remotion = path.join(root, 'node_modules/.bin/remotion');
const entry = 'src/engine/index.ts';
const sample = JSON.parse(
  fs.readFileSync(path.join(root, 'samples/projects/sample-picture.json'), 'utf8'),
);

const BASE_TREATMENTS = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  vignette: 0,
  filmGrain: 0,
  blur: 0,
};

const VARIANTS = [
  { key: 'base', treatments: {} },
  { key: 'bright', treatments: { brightness: 40 } },
  { key: 'desaturated', treatments: { saturation: -100 } },
  { key: 'vignette-grain', treatments: { vignette: 100, filmGrain: 100 } },
];

const frame = 60;
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'picture-treatments-'));
const size = {
  width: sample.project.canvas.width,
  height: sample.project.canvas.height,
};
const results = new Map();

try {
  for (const variant of VARIANTS) {
    const props = {
      ...sample,
      project: {
        ...sample.project,
        content: {
          ...sample.project.content,
          treatments: { ...BASE_TREATMENTS, ...variant.treatments },
        },
      },
    };
    const propsFile = path.join(tempDir, `${variant.key}.json`);
    const output = path.join(tempDir, `${variant.key}.mp4`);
    fs.writeFileSync(propsFile, JSON.stringify(props));

    console.log(`\n=== Rendering ${variant.key} treatments -> frame ${frame} ===`);
    execFileSync(
      remotion,
      [
        'render',
        entry,
        'PictureScene',
        output,
        `--props=${propsFile}`,
        `--frames=${frame}-${frame}`,
        '--chrome-mode=chrome-for-testing',
      ],
      { cwd: root, stdio: 'inherit', env: { ...process.env, DYLD_LIBRARY_PATH: compositor } },
    );

    results.set(variant.key, measurePicture(output, 0, variant.key, size));
  }
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}

const base = results.get('base');
const failures = [];

for (const [key, row] of results) {
  console.log(
    `${key.padEnd(15)} meanLuma=${row.meanLuma.toFixed(1).padStart(6)}  chroma=${row.chroma.toFixed(1).padStart(6)}  noise=${row.noise.toFixed(2).padStart(6)}  cornerLuma=${row.cornerLuma.toFixed(1).padStart(6)}`,
  );
}

const bright = results.get('bright');
if (!(bright.meanLuma > base.meanLuma + 8)) {
  failures.push(
    `brightness +40 should lift the frame (base ${base.meanLuma.toFixed(1)} -> bright ${bright.meanLuma.toFixed(1)}).`,
  );
}

const desaturated = results.get('desaturated');
if (!(desaturated.chroma < base.chroma * 0.4)) {
  failures.push(
    `saturation -100 should flatten colour (base chroma ${base.chroma.toFixed(1)} -> desaturated ${desaturated.chroma.toFixed(1)}).`,
  );
}

const vignetteGrain = results.get('vignette-grain');
if (!(vignetteGrain.cornerLuma < base.cornerLuma - 8)) {
  failures.push(
    `vignette 100 should darken the corners (base ${base.cornerLuma.toFixed(1)} -> ${vignetteGrain.cornerLuma.toFixed(1)}).`,
  );
}
if (!(vignetteGrain.meanLuma < base.meanLuma - 3)) {
  failures.push(
    `vignette 100 should lower the overall exposure (base ${base.meanLuma.toFixed(1)} -> ${vignetteGrain.meanLuma.toFixed(1)}).`,
  );
}
if (!(vignetteGrain.noise > base.noise * 1.4)) {
  failures.push(
    `film grain 100 should raise pixel noise (base ${base.noise.toFixed(2)} -> ${vignetteGrain.noise.toFixed(2)}).`,
  );
}

if (failures.length > 0) {
  console.error('\nTreatments check FAILED:');
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}

console.log('\nTreatments check passed.');
