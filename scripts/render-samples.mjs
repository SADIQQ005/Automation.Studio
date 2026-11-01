import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  ARTICLE_SAMPLE_TIMES,
  DEFAULT_SAMPLE_TIMES,
  PICTURE_SAMPLE_TIMES,
  TEXT_SAMPLE_TIMES,
  TIMELINE_SAMPLE_TIMES,
  MAP_SAMPLE_TIMES,
  VINTAGE_SAMPLE_TIMES,
  analyseVintageRender,
  evaluateVintageRender,
  printVintageRows,
  analyseArticleRender,
  analyseMapRender,
  analysePictureRender,
  analyseRender,
  analyseTimelineRender,
  compositor,
  evaluateArticleRender,
  evaluatePictureRender,
  evaluateRender,
  evaluateTextRender,
  evaluateTimelineRender,
  evaluateMapRender,
  printArticleRows,
  printMapRows,
  printPictureRows,
  printRows,
  printTimelineRows,
  root,
} from './lib/frame-check.mjs';

const remotion = path.join(root, 'node_modules/.bin/remotion');
const entry = 'src/engine/index.ts';

const SAMPLES = [
  { key: 'line', composition: 'ChartScene', stem: 'sample-line-chart', check: 'chart' },
  { key: 'bar', composition: 'ChartScene', stem: 'sample-bar-chart', check: 'chart' },
  { key: 'pie', composition: 'ChartScene', stem: 'sample-pie-chart', check: 'chart' },
  { key: 'picture', composition: 'PictureScene', stem: 'sample-picture', check: 'picture' },
  { key: 'timeline', composition: 'TimelineScene', stem: 'sample-timeline', check: 'timeline' },
  { key: 'map', composition: 'MapScene', stem: 'sample-map', check: 'map' },
  { key: 'vintage', composition: 'VintageScene', stem: 'sample-vintage', check: 'vintage' },
  { key: 'motion', composition: 'MotionScene', stem: 'sample-motion', check: 'scene' },
  { key: 'screenshot', composition: 'ScreenshotScene', stem: 'sample-screenshot', check: 'scene' },
];

const names = SAMPLES.map((sample) => sample.key);
const only = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
const selected = only.length > 0 ? SAMPLES.filter((sample) => only.includes(sample.key)) : SAMPLES;

for (const type of only) {
  if (!names.includes(type)) {
    console.error(`Unknown sample "${type}". Use ${names.join(', ')}.`);
    process.exit(1);
  }
}

fs.mkdirSync(path.join(root, 'out'), { recursive: true });

/** A scene with pictures and text: something must be drawn, and more of it once things have entered. */
const SCENE_TIMES = [
  { seconds: 0.05, label: 't=0.05s opening' },
  { seconds: 2.5, label: 't=2.5s building' },
  { seconds: 5.5, label: 't=5.5s full' },
];
const evaluateSceneRender = (rows) => {
  const failures = [];
  const [first, , last] = rows;
  if (!(last.drawn > first.drawn)) failures.push(`Expected more on screen later in the clip (drawn ${first.drawn.toFixed(2)}% -> ${last.drawn.toFixed(2)}%).`);
  if (!(last.drawn > 1)) failures.push('Expected pictures or text on screen by 5.5 seconds.');
  return failures;
};

const CHECKS = {
  scene: {
    times: SCENE_TIMES,
    analyse: analyseRender,
    evaluate: evaluateSceneRender,
    print: printRows,
  },
  chart: {
    times: DEFAULT_SAMPLE_TIMES,
    analyse: analyseRender,
    evaluate: evaluateRender,
    print: printRows,
  },
  text: {
    times: TEXT_SAMPLE_TIMES,
    analyse: analyseRender,
    evaluate: evaluateTextRender,
    print: printRows,
  },
  picture: {
    times: PICTURE_SAMPLE_TIMES,
    analyse: analysePictureRender,
    evaluate: evaluatePictureRender,
    print: printPictureRows,
  },
  article: {
    times: ARTICLE_SAMPLE_TIMES,
    analyse: analyseArticleRender,
    evaluate: evaluateArticleRender,
    print: printArticleRows,
  },
  timeline: {
    times: TIMELINE_SAMPLE_TIMES,
    analyse: analyseTimelineRender,
    evaluate: evaluateTimelineRender,
    print: printTimelineRows,
  },
  vintage: {
    times: VINTAGE_SAMPLE_TIMES,
    analyse: analyseVintageRender,
    evaluate: evaluateVintageRender,
    print: printVintageRows,
  },
  map: {
    times: MAP_SAMPLE_TIMES,
    analyse: analyseMapRender,
    evaluate: evaluateMapRender,
    print: printMapRows,
  },
};

let failed = false;

for (const sample of selected) {
  const props = path.join('samples/projects', `${sample.stem}.json`);
  const output = path.join('out', `${sample.stem}.mp4`);
  const absoluteOutput = path.resolve(root, output);

  console.log(`\n=== Rendering ${sample.key} sample -> ${output} ===`);
  execFileSync(
    remotion,
    [
      'render',
      entry,
      sample.composition,
      output,
      `--props=${props}`,
      '--pixel-format=yuv420p',
      '--color-space=bt709',
      '--chrome-mode=chrome-for-testing',
    ],
    { cwd: root, stdio: 'inherit', env: { ...process.env, DYLD_LIBRARY_PATH: compositor } },
  );

  const check = CHECKS[sample.check];
  const rows = check.analyse(absoluteOutput, check.times);
  check.print(rows);
  const failures = check.evaluate(rows);
  if (failures.length > 0) {
    failed = true;
    console.error(`\n${sample.key} sample render smoke check FAILED:`);
    for (const failure of failures) console.error(` - ${failure}`);
  } else {
    console.log(`${sample.key} sample render smoke check passed.`);
  }
}

if (failed) {
  process.exit(1);
}

console.log('\nAll sample renders passed.');
