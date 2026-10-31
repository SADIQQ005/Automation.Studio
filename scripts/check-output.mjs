import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const SAMPLES = [
  'sample-line-chart',
  'sample-bar-chart',
  'sample-pie-chart',
  'sample-text-card',
  'sample-picture',
  'sample-article',
];

function findFfprobe() {
  const remotionDir = path.join(root, 'node_modules', '@remotion');
  const entries = fs.existsSync(remotionDir) ? fs.readdirSync(remotionDir) : [];
  for (const entry of entries) {
    if (!entry.startsWith('compositor-')) continue;
    const candidate = path.join(remotionDir, entry, 'ffprobe');
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function probe(ffprobe, file) {
  const output = execFileSync(ffprobe, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file], {
    cwd: root,
    encoding: 'utf8',
    env: {
      ...process.env,
      DYLD_LIBRARY_PATH: path.dirname(ffprobe),
      LD_LIBRARY_PATH: path.dirname(ffprobe),
    },
  });
  return JSON.parse(output);
}

function readCanvas(stem) {
  const propsPath = path.join(root, 'samples', 'projects', `${stem}.json`);
  try {
    const parsed = JSON.parse(fs.readFileSync(propsPath, 'utf8'));
    const project = parsed.project ?? parsed;
    return project.canvas ?? null;
  } catch {
    return null;
  }
}

const ffprobe = findFfprobe();
if (ffprobe === null) {
  console.error('check-output: no Remotion ffprobe binary found under node_modules/@remotion.');
  process.exit(1);
}

const args = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
const files = args.length > 0 ? args.map((file) => path.resolve(root, file)) : SAMPLES.map((stem) => path.join(root, 'out', `${stem}.mp4`));

let failed = false;

for (const file of files) {
  const label = path.relative(root, file);
  const problems = [];

  if (!fs.existsSync(file)) {
    problems.push('file is missing — render it first with npm run render:samples');
    failed = true;
    console.error(`\nFAIL ${label}`);
    for (const problem of problems) console.error(` - ${problem}`);
    continue;
  }

  const { streams = [], format = {} } = probe(ffprobe, file);
  const video = streams.find((stream) => stream.codec_type === 'video');
  const audio = streams.filter((stream) => stream.codec_type === 'audio');

  if (video === undefined) {
    problems.push('no video stream');
  } else {
    if (video.codec_name !== 'h264') problems.push(`codec is ${video.codec_name}, expected h264`);
    if (video.pix_fmt !== 'yuv420p') problems.push(`pixel format is ${video.pix_fmt}, expected yuv420p (DaVinci Resolve compatible)`);
    if (video.color_range !== undefined && video.color_range !== 'tv') problems.push(`color range is ${video.color_range}, expected tv (limited range)`);
    if (video.color_space !== undefined && video.color_space !== 'bt709') problems.push(`color space is ${video.color_space}, expected bt709`);
    if (video.width !== 1920 || video.height !== 1080) problems.push(`size is ${video.width}×${video.height}, expected 1920×1080`);
    if (video.r_frame_rate !== '30/1') problems.push(`frame rate is ${video.r_frame_rate}, expected 30/1`);

    const stem = path.basename(file, '.mp4');
    const canvas = readCanvas(stem);
    if (canvas !== null) {
      const expectedFrames = String(canvas.durationInFrames);
      if (video.nb_frames !== expectedFrames) {
        problems.push(`frame count is ${video.nb_frames}, expected ${expectedFrames} from the sample project`);
      }
      const expectedDuration = canvas.durationInFrames / canvas.fps;
      const duration = Number(video.duration ?? format.duration);
      if (Math.abs(duration - expectedDuration) > 0.05) {
        problems.push(`duration is ${duration}s, expected about ${expectedDuration}s`);
      }
    }
  }

  if (audio.length > 0) problems.push(`${audio.length} audio stream(s) present, expected a silent video`);
  if (!String(format.format_name ?? '').includes('mp4')) problems.push(`container is ${format.format_name}, expected mp4`);
  const size = Number(format.size ?? 0);
  if (!(size > 0)) problems.push('container reports no bytes');

  if (problems.length > 0) {
    failed = true;
    console.error(`\nFAIL ${label}`);
    for (const problem of problems) console.error(` - ${problem}`);
  } else {
    console.log(
      `PASS ${label} — h264 yuv420p ${video.width}×${video.height} @ ${video.r_frame_rate}, ${video.nb_frames} frames, no audio, mp4, ${(size / 1024).toFixed(0)} kB`,
    );
  }
}

if (failed) {
  console.error('\nOutput compatibility check FAILED.');
  process.exit(1);
}
console.log('\nOutput compatibility check passed — every file matches the DaVinci Resolve contract (h264, yuv420p, 1920×1080, 30 fps, silent, mp4).');
