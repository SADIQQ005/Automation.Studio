import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { relativeLuminance } from './colors';
import { timelineScrollEnd } from './timeline/timeline';
import type {
  AnimationSettings,
  CanvasSettings,
  CameraKeyframe,
  KeyframeTiming,
  PictureAnimation,
  Project,
  TextCardAnimation,
  TimelineAnimation,
} from './types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function isDarkColor(color: string): boolean {
  const luminance = relativeLuminance(color);
  return luminance !== null && luminance < 0.4;
}

export function durationInSeconds(canvas: CanvasSettings): number {
  if (canvas.fps <= 0) return 0;
  return canvas.durationInFrames / canvas.fps;
}

export function formatSeconds(value: number): string {
  return `${value.toFixed(2)}s`;
}

export function startEndLabel(label: string, timing: KeyframeTiming): string {
  const from = Math.round(timing.startFrame);
  const to = Math.round(timing.startFrame + Math.max(0, timing.durationInFrames));
  return `${label} ${from}–${to}`;
}

const UNSAFE_FILENAME = /[^A-Za-z0-9._ -]/;
const SAFE_ARG = /^[A-Za-z0-9_./:@%+=,-]+$/;

export function validateFilename(filename: string): string | null {
  const trimmed = filename.trim();
  if (trimmed.length === 0) {
    return 'Enter a filename for the rendered clip.';
  }
  if (trimmed.includes('/') || trimmed.includes('\\')) {
    return 'The filename cannot contain path separators. Use the output directory field instead.';
  }
  if (trimmed.includes('..')) {
    return 'The filename cannot contain "..".';
  }
  if (UNSAFE_FILENAME.test(trimmed)) {
    return 'Use letters, numbers, spaces, dots, underscores and hyphens only.';
  }
  if (!trimmed.toLowerCase().endsWith('.mp4')) {
    return 'The filename must end with .mp4 for the H.264 MP4 export.';
  }
  return null;
}

export function validateOutputDirectory(directory: string): string | null {
  const trimmed = directory.trim();
  if (trimmed.length === 0) {
    return 'Enter an output directory for the rendered clip.';
  }
  if (/[\n\r\0]/.test(trimmed)) {
    return 'The output directory cannot contain line breaks or null bytes.';
  }
  if (trimmed.split('/').includes('..')) {
    return 'The output directory cannot contain ".." path segments.';
  }
  if (!trimmed.startsWith('/') && !trimmed.startsWith('./') && !trimmed.startsWith('~/')) {
    return 'Use a folder on your computer such as "~/Downloads/Marginal Mind" or "/Users/you/Movies", or a project folder starting with "./".';
  }
  return null;
}

export function joinOutputPath(directory: string, filename: string): string {
  const trimmed = directory.replace(/\/+$/, '');
  return `${trimmed}/${filename}`;
}

export function shellQuote(argument: string): string {
  if (SAFE_ARG.test(argument)) return argument;
  return `'${argument.replace(/'/g, `'\\''`)}'`;
}

export interface RenderCommandOptions {
  entry: string;
  compositionId: string;
  outputPath: string;
  propsPath: string;
  chromeMode: string;
}

export function buildRenderCommand(options: RenderCommandOptions): string {
  return [
    'npx remotion render',
    shellQuote(options.entry),
    shellQuote(options.compositionId),
    shellQuote(options.outputPath),
    `--chrome-mode=${shellQuote(options.chromeMode)}`,
    '--gl=swangle',
    '--concurrency=1',
    `--props=${shellQuote(options.propsPath)}`,
  ].join(' ');
}

export function validateAnimation(
  animation: AnimationSettings,
  canvas: CanvasSettings,
): string[] {
  const problems: string[] = [];
  const parts: Array<[string, AnimationSettings['entrance']]> = [
    ['Entrance', animation.entrance],
    ['Reveal', animation.reveal],
    ['Emphasis', animation.emphasis],
  ];

  for (const [label, timing] of parts) {
    if (!Number.isFinite(timing.startFrame) || timing.startFrame < 0) {
      problems.push(`${label} start frame must be 0 or greater.`);
    }
    if (!Number.isFinite(timing.durationInFrames) || timing.durationInFrames <= 0) {
      problems.push(`${label} duration must be at least 1 frame.`);
    }
    if (timing.startFrame + timing.durationInFrames > canvas.durationInFrames) {
      problems.push(
        `${label} ends at frame ${Math.round(timing.startFrame + timing.durationInFrames)}, past the ${canvas.durationInFrames} frame composition. Shorten it or extend the duration.`,
      );
    }
  }

  if (animation.reveal.startFrame < animation.entrance.startFrame) {
    problems.push('Reveal cannot start before the entrance begins.');
  }
  if (animation.emphasis.startFrame < animation.reveal.startFrame) {
    problems.push('Emphasis cannot start before the reveal begins.');
  }
  if (!Number.isFinite(animation.holdFrames) || animation.holdFrames < 0) {
    problems.push('Hold frames must be 0 or greater.');
  }

  const emphasisEnd = animation.emphasis.startFrame + animation.emphasis.durationInFrames;
  if (emphasisEnd + animation.holdFrames > canvas.durationInFrames) {
    problems.push(
      `Emphasis ends at frame ${Math.round(emphasisEnd)} and holds ${animation.holdFrames} frames, which overruns the ${canvas.durationInFrames} frame composition. Reduce hold frames to ${Math.max(0, canvas.durationInFrames - emphasisEnd)}.`,
    );
  }

  return problems;
}

export function validateTextCardAnimation(
  animation: TextCardAnimation,
  canvas: CanvasSettings,
): string[] {
  const problems: string[] = [];
  if (!Number.isFinite(animation.startFrame) || animation.startFrame < 0) {
    problems.push('Start frame must be 0 or greater.');
  }
  if (!Number.isFinite(animation.durationInFrames) || animation.durationInFrames <= 0) {
    problems.push('Duration must be at least 1 frame.');
  }
  const end = animation.startFrame + animation.durationInFrames;
  if (end > canvas.durationInFrames) {
    problems.push(
      `The preset ends at frame ${Math.round(end)}, past the ${canvas.durationInFrames} frame composition. Shorten it or extend the duration.`,
    );
  }
  if (!Number.isFinite(animation.holdFrames) || animation.holdFrames < 0) {
    problems.push('Hold frames must be 0 or greater.');
  }
  if (end + animation.holdFrames > canvas.durationInFrames) {
    problems.push(
      `The preset ends at frame ${Math.round(end)} and holds ${animation.holdFrames} frames, which overruns the ${canvas.durationInFrames} frame composition. Reduce hold frames to ${Math.max(0, canvas.durationInFrames - end)}.`,
    );
  }
  return problems;
}

export function validateTimelineAnimation(
  animation: TimelineAnimation,
  canvas: CanvasSettings,
): string[] {
  const problems: string[] = [];
  if (!Number.isFinite(animation.startFrame) || animation.startFrame < 0) {
    problems.push('Start frame must be 0 or greater.');
  }
  if (!Number.isFinite(animation.durationInFrames) || animation.durationInFrames <= 0) {
    problems.push('Duration must be at least 1 frame.');
  }
  const end = timelineScrollEnd(animation);
  if (end > canvas.durationInFrames) {
    problems.push(
      `The scroll ends at frame ${Math.round(end)}, past the ${canvas.durationInFrames} frame composition. Shorten it, raise the speed, or extend the duration.`,
    );
  }
  if (!Number.isFinite(animation.holdFrames) || animation.holdFrames < 0) {
    problems.push('Hold frames must be 0 or greater.');
  }
  if (end + animation.holdFrames > canvas.durationInFrames) {
    problems.push(
      `The scroll ends at frame ${Math.round(end)} and holds ${animation.holdFrames} frames, which overruns the ${canvas.durationInFrames} frame composition. Reduce hold frames to ${Math.max(0, canvas.durationInFrames - end)}.`,
    );
  }
  return problems;
}

export function validatePictureAnimation(
  animation: PictureAnimation,
  canvas: CanvasSettings,
): string[] {
  const problems: string[] = [];
  if (!Number.isFinite(animation.startFrame) || animation.startFrame < 0) {
    problems.push('Start frame must be 0 or greater.');
  }
  if (!Number.isFinite(animation.durationInFrames) || animation.durationInFrames <= 0) {
    problems.push('Duration must be at least 1 frame.');
  }
  const end = animation.startFrame + animation.durationInFrames;
  if (end > canvas.durationInFrames) {
    problems.push(
      `The camera move ends at frame ${Math.round(end)}, past the ${canvas.durationInFrames} frame composition. Shorten it or extend the duration.`,
    );
  }
  if (!Number.isFinite(animation.holdFrames) || animation.holdFrames < 0) {
    problems.push('Hold frames must be 0 or greater.');
  }
  if (end + animation.holdFrames > canvas.durationInFrames) {
    problems.push(
      `The camera move ends at frame ${Math.round(end)} and holds ${animation.holdFrames} frames, which overruns the ${canvas.durationInFrames} frame composition. Reduce hold frames to ${Math.max(0, canvas.durationInFrames - end)}.`,
    );
  }
  return problems;
}

export function validateRenderProps(
  filename: string,
  outputDirectory: string,
  animation: AnimationSettings,
  canvas: CanvasSettings,
): string[] {
  const problems: string[] = [];
  const filenameProblem = validateFilename(filename);
  if (filenameProblem) problems.push(filenameProblem);
  const directoryProblem = validateOutputDirectory(outputDirectory);
  if (directoryProblem) problems.push(directoryProblem);
  problems.push(...validateAnimation(animation, canvas));
  return problems;
}
export function withScaledDuration(project: Project, targetFrames: number): Project {
  if (project.canvas.durationInFrames <= 0) {
    return { ...project, canvas: { ...project.canvas, durationInFrames: targetFrames } };
  }
  const ratio = targetFrames / project.canvas.durationInFrames;
  if (!Number.isFinite(ratio) || ratio <= 0) {
    return { ...project, canvas: { ...project.canvas, durationInFrames: targetFrames } };
  }
  const scaleFrame = (frame: number): number => Math.max(0, Math.round(frame * ratio));
  const scaleTiming = (timing: KeyframeTiming): KeyframeTiming => ({
    ...timing,
    startFrame: scaleFrame(timing.startFrame),
    durationInFrames: Math.max(1, Math.round(timing.durationInFrames * ratio)),
  });
  const scaleCameraKeyframe = (keyframe: CameraKeyframe): CameraKeyframe => ({
    ...keyframe,
    frame: scaleFrame(keyframe.frame),
  });
  const nextCanvas = { ...project.canvas, durationInFrames: targetFrames };
  // Motion graphics and screenshots are timed in seconds against the narration, so nothing stretches.
  if (project.compositionType === 'motion' || project.compositionType === 'screenshot' || project.compositionType === 'matchcut') {
    return { ...project, canvas: nextCanvas };
  }
  if (project.compositionType === 'chart') {
    return {
      ...project,
      canvas: nextCanvas,
      animation: {
        entrance: scaleTiming(project.animation.entrance),
        reveal: scaleTiming(project.animation.reveal),
        emphasis: scaleTiming(project.animation.emphasis),
        holdFrames: Math.max(0, Math.round(project.animation.holdFrames * ratio)),
      },
    };
  }
  if (project.compositionType === 'text-card') {
    const sections = project.animation.sections
      ? Object.fromEntries(
          Object.entries(project.animation.sections).map(([kind, section]) => [
            kind,
            section
              ? {
                  ...section,
                  startFrame: scaleFrame(section.startFrame),
                  durationInFrames: Math.max(1, Math.round(section.durationInFrames * ratio)),
                }
              : section,
          ]),
        )
      : project.animation.sections;
    return {
      ...project,
      canvas: nextCanvas,
      animation: {
        ...project.animation,
        startFrame: scaleFrame(project.animation.startFrame),
        durationInFrames: Math.max(1, Math.round(project.animation.durationInFrames * ratio)),
        holdFrames: Math.max(0, Math.round(project.animation.holdFrames * ratio)),
        sections,
      },
    };
  }
  if (project.compositionType === 'picture') {
    return {
      ...project,
      canvas: nextCanvas,
      animation: {
        ...project.animation,
        startFrame: scaleFrame(project.animation.startFrame),
        durationInFrames: Math.max(1, Math.round(project.animation.durationInFrames * ratio)),
        holdFrames: Math.max(0, Math.round(project.animation.holdFrames * ratio)),
      },
      content: {
        ...project.content,
        camera: {
          ...project.content.camera,
          start: scaleCameraKeyframe(project.content.camera.start),
          end: scaleCameraKeyframe(project.content.camera.end),
          intermediates: project.content.camera.intermediates.map(scaleCameraKeyframe),
        },
        treatmentKeyframes: project.content.treatmentKeyframes?.map((keyframe) => ({
          ...keyframe,
          frame: scaleFrame(keyframe.frame),
        })),
      },
    };
  }
  if (project.compositionType === 'article') {
    return {
      ...project,
      canvas: nextCanvas,
      animation: {
        ...project.animation,
        startFrame: scaleFrame(project.animation.startFrame),
        durationInFrames: Math.max(1, Math.round(project.animation.durationInFrames * ratio)),
        holdFrames: Math.max(0, Math.round(project.animation.holdFrames * ratio)),
      },
      content: {
        ...project.content,
        camera: {
          ...project.content.camera,
          start: scaleCameraKeyframe(project.content.camera.start),
          end: scaleCameraKeyframe(project.content.camera.end),
          intermediates: project.content.camera.intermediates.map(scaleCameraKeyframe),
        },
        annotations: project.content.annotations.map((annotation) => ({
          ...annotation,
          timing: {
            ...annotation.timing,
            startFrame: scaleFrame(annotation.timing.startFrame),
            durationInFrames: Math.max(1, Math.round(annotation.timing.durationInFrames * ratio)),
          },
        })),
      },
    };
  }
  if (project.compositionType === 'timeline') {
    return {
      ...project,
      canvas: nextCanvas,
      animation: {
        ...project.animation,
        startFrame: scaleFrame(project.animation.startFrame),
        durationInFrames: Math.max(1, Math.round(project.animation.durationInFrames * ratio)),
        holdFrames: Math.max(0, Math.round(project.animation.holdFrames * ratio)),
      },
    };
  }
  if (project.compositionType === 'vintage') {
    return {
      ...project,
      canvas: nextCanvas,
      content: {
        ...project.content,
        text: {
          ...project.content.text,
          startFrame: scaleFrame(project.content.text.startFrame),
          fadeFrames: Math.max(0, Math.round(project.content.text.fadeFrames * ratio)),
          endFrame: project.content.text.endFrame === null ? null : scaleFrame(project.content.text.endFrame),
        },
      },
      animation: {
        fadeInFrames: Math.max(0, Math.round(project.animation.fadeInFrames * ratio)),
        fadeOutFrames: Math.max(0, Math.round(project.animation.fadeOutFrames * ratio)),
      },
    };
  }
  if (project.compositionType === 'map') {
    const scaleMapTiming = (timing: KeyframeTiming): KeyframeTiming => ({
      ...timing,
      startFrame: scaleFrame(timing.startFrame),
      durationInFrames: Math.max(0, Math.round(timing.durationInFrames * ratio)),
    });
    const scaleExit = (frame: number | null) => (frame === null ? null : scaleFrame(frame));
    const scaleCount = (frames: number) => Math.max(0, Math.round(frames * ratio));
    const { content } = project;
    return {
      ...project,
      canvas: nextCanvas,
      animation: {
        intro: scaleMapTiming(project.animation.intro),
        text: scaleMapTiming(project.animation.text),
      },
      content: {
        ...content,
        camera: {
          ...content.camera,
          keyframes: content.camera.keyframes.map((keyframe) => ({
            ...keyframe,
            frame: scaleFrame(keyframe.frame),
          })),
        },
        highlights: content.highlights.map((item) => ({
          ...item,
          timing: scaleMapTiming(item.timing),
          staggerFrames: scaleCount(item.staggerFrames),
          exitFrame: scaleExit(item.exitFrame),
          exitDuration: scaleCount(item.exitDuration),
        })),
        markers: content.markers.map((item) => ({
          ...item,
          timing: scaleMapTiming(item.timing),
          exitFrame: scaleExit(item.exitFrame),
          exitDuration: scaleCount(item.exitDuration),
        })),
        routes: content.routes.map((item) => ({
          ...item,
          timing: scaleMapTiming(item.timing),
          exitFrame: scaleExit(item.exitFrame),
          exitDuration: scaleCount(item.exitDuration),
        })),
        choropleth: {
          ...content.choropleth,
          timing: scaleMapTiming(content.choropleth.timing),
          staggerFrames: scaleCount(content.choropleth.staggerFrames),
        },
      },
    };
  }
  return project;
}
