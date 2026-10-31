import fs from 'node:fs';
import path from 'node:path';
import {
  ARTICLE_SAMPLE_TIMES,
  DEFAULT_SAMPLE_TIMES,
  PICTURE_SAMPLE_TIMES,
  TEXT_SAMPLE_TIMES,
  analyseArticleRender,
  analysePictureRender,
  analyseRender,
  evaluateArticleRender,
  evaluatePictureRender,
  evaluateRender,
  evaluateTextRender,
  printArticleRows,
  printPictureRows,
  printRows,
  root,
} from './lib/frame-check.mjs';

const args = process.argv.slice(2);
const typeArg = args.find((arg) => arg.startsWith('--type='));
const type = typeArg ? typeArg.split('=')[1] : null;
const videoArg = args.find((arg) => !arg.startsWith('--'));
const TYPES = ['line', 'bar', 'pie', 'text', 'picture', 'article'];

if (type !== null && !TYPES.includes(type)) {
  console.error(`Unknown --type=${type}. Use ${TYPES.join(', ')}.`);
  process.exit(1);
}

const STEM = {
  text: 'sample-text-card',
  picture: 'sample-picture',
  article: 'sample-article',
};
const fallback = type ? `out/${STEM[type] ?? `sample-${type}-chart`}.mp4` : 'out/chart.mp4';
const relative = videoArg ?? fallback;
const video = path.resolve(root, relative);

if (!fs.existsSync(video)) {
  console.error(`Missing render output: ${video}`);
  console.error('Render it first, for example: npm run remotion:render (or npm run render:samples)');
  process.exit(1);
}

const picture = type === 'picture';
const article = type === 'article';
const rows = picture
  ? analysePictureRender(video, PICTURE_SAMPLE_TIMES)
  : article
    ? analyseArticleRender(video, ARTICLE_SAMPLE_TIMES)
    : analyseRender(video, type === 'text' ? TEXT_SAMPLE_TIMES : DEFAULT_SAMPLE_TIMES);
console.log(`Render: ${path.relative(root, video)}`);
if (picture) printPictureRows(rows);
else if (article) printArticleRows(rows);
else printRows(rows);

const failures = picture
  ? evaluatePictureRender(rows)
  : article
    ? evaluateArticleRender(rows)
    : type === 'text'
      ? evaluateTextRender(rows)
      : evaluateRender(rows);
if (failures.length > 0) {
  console.error('\nRender smoke check FAILED:');
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}

console.log('\nRender smoke check passed.');
