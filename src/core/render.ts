import type { Project } from './types';
import { buildRenderCommand, joinOutputPath } from './utils';

export const RENDER_ENTRY = 'src/engine/index.ts';
export const RENDER_COMPOSITION_ID = 'ChartScene';
export const TEXT_CARD_COMPOSITION_ID = 'TextCardScene';
export const PICTURE_COMPOSITION_ID = 'PictureScene';
export const ARTICLE_COMPOSITION_ID = 'ArticleScene';
export const TIMELINE_COMPOSITION_ID = 'TimelineScene';
export const MAP_COMPOSITION_ID = 'MapScene';
export const VINTAGE_COMPOSITION_ID = 'VintageScene';
export const MOTION_COMPOSITION_ID = 'MotionScene';
export const SCREENSHOT_COMPOSITION_ID = 'ScreenshotScene';
export const MATCHCUT_COMPOSITION_ID = 'MatchCutScene';
export const RENDER_PROPS_PATH = 'render-props.json';
export const CHROME_MODE = 'chrome-for-testing';

export function compositionIdFor(project: Project): string {
  if (project.compositionType === 'chart') return RENDER_COMPOSITION_ID;
  if (project.compositionType === 'text-card') return TEXT_CARD_COMPOSITION_ID;
  if (project.compositionType === 'picture') return PICTURE_COMPOSITION_ID;
  if (project.compositionType === 'article') return ARTICLE_COMPOSITION_ID;
  if (project.compositionType === 'timeline') return TIMELINE_COMPOSITION_ID;
  if (project.compositionType === 'map') return MAP_COMPOSITION_ID;
  if (project.compositionType === 'vintage') return VINTAGE_COMPOSITION_ID;
  if (project.compositionType === 'motion') return MOTION_COMPOSITION_ID;
  if (project.compositionType === 'screenshot') return SCREENSHOT_COMPOSITION_ID;
  if (project.compositionType === 'matchcut') return MATCHCUT_COMPOSITION_ID;
  throw new Error(
    `No renderable composition is registered for this project type. Registered compositions: ${[
      RENDER_COMPOSITION_ID,
      TEXT_CARD_COMPOSITION_ID,
      PICTURE_COMPOSITION_ID,
      ARTICLE_COMPOSITION_ID,
      TIMELINE_COMPOSITION_ID,
      MAP_COMPOSITION_ID,
      VINTAGE_COMPOSITION_ID,
      MOTION_COMPOSITION_ID,
      SCREENSHOT_COMPOSITION_ID,
      MATCHCUT_COMPOSITION_ID,
    ].join(', ')}.`,
  );
}

export function buildProjectProps(project: Project): string {
  return JSON.stringify({ project }, null, 2);
}

export function renderOutputPath(project: Project): string {
  return joinOutputPath(project.exportSettings.outputDirectory, project.exportSettings.filename);
}

export function renderCommand(project: Project): string {
  return buildRenderCommand({
    entry: RENDER_ENTRY,
    compositionId: compositionIdFor(project),
    outputPath: renderOutputPath(project),
    propsPath: RENDER_PROPS_PATH,
    chromeMode: CHROME_MODE,
  });
}
