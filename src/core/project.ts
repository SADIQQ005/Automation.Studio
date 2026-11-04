import lineSample from '../../samples/projects/sample-line-chart.json';
import barSample from '../../samples/projects/sample-bar-chart.json';
import pieSample from '../../samples/projects/sample-pie-chart.json';
import textCardSample from '../../samples/projects/sample-text-card.json';
import pictureSample from '../../samples/projects/sample-picture.json';
import articleSample from '../../samples/projects/sample-article.json';
import timelineSample from '../../samples/projects/sample-timeline.json';
import mapSample from '../../samples/projects/sample-map.json';
import vintageSample from '../../samples/projects/sample-vintage.json';
import motionSample from '../../samples/projects/sample-motion.json';
import screenshotSample from '../../samples/projects/sample-screenshot.json';
import matchCutSample from '../../samples/projects/sample-matchcut.json';
import type {
  ArticleProject,
  ChartProject,
  ChartType,
  PictureProject,
  Project,
  TextCardProject,
  TimelineProject,
  MapProject,
  VintageProject,
  MotionProject,
  ScreenshotProject,
  MatchCutProject,
} from './types';
import { clearedMapContent } from './map/defaults';
import { parseProject } from './schema';

function loadSample<T extends Project>(props: unknown, file: string, compositionType: T['compositionType']): T {
  const wrapper = props as { project?: unknown };
  if (wrapper === null || typeof wrapper !== 'object' || !('project' in wrapper)) {
    throw new Error(
      `Sample props file ${file} must wrap the project under a "project" key so it can be passed straight to the Remotion CLI with --props.`,
    );
  }
  const result = parseProject(wrapper.project);
  if (!result.ok) {
    throw new Error(
      `Sample project ${file} does not match the project schema: ${result.problems.join('; ')}`,
    );
  }
  if (result.project.compositionType !== compositionType) {
    throw new Error(`Sample project ${file} is not a ${compositionType} project.`);
  }
  return result.project as T;
}

export const SAMPLE_LINE_PROJECT = loadSample<ChartProject>(
  lineSample,
  'samples/projects/sample-line-chart.json',
  'chart',
);
export const SAMPLE_BAR_PROJECT = loadSample<ChartProject>(
  barSample,
  'samples/projects/sample-bar-chart.json',
  'chart',
);
export const SAMPLE_PIE_PROJECT = loadSample<ChartProject>(
  pieSample,
  'samples/projects/sample-pie-chart.json',
  'chart',
);

export const SAMPLE_PROJECTS: Record<ChartType, ChartProject> = {
  line: SAMPLE_LINE_PROJECT,
  bar: SAMPLE_BAR_PROJECT,
  pie: SAMPLE_PIE_PROJECT,
};

export const SAMPLE_CHART_PROJECT = SAMPLE_LINE_PROJECT;

export const SAMPLE_TEXT_CARD_PROJECT = loadSample<TextCardProject>(
  textCardSample,
  'samples/projects/sample-text-card.json',
  'text-card',
);

export const SAMPLE_PICTURE_PROJECT = loadSample<PictureProject>(
  pictureSample,
  'samples/projects/sample-picture.json',
  'picture',
);

export const SAMPLE_ARTICLE_PROJECT = loadSample<ArticleProject>(
  articleSample,
  'samples/projects/sample-article.json',
  'article',
);

export const SAMPLE_TIMELINE_PROJECT = loadSample<TimelineProject>(
  timelineSample,
  'samples/projects/sample-timeline.json',
  'timeline',
);

export const SAMPLE_MAP_PROJECT = loadSample<MapProject>(
  mapSample,
  'samples/projects/sample-map.json',
  'map',
);

/** What the Map section opens with: the sample's look with nothing on the map yet. */
export const BLANK_MAP_PROJECT: MapProject = {
  ...SAMPLE_MAP_PROJECT,
  name: 'Map animation',
  content: clearedMapContent(SAMPLE_MAP_PROJECT.content),
};

export const SAMPLE_VINTAGE_PROJECT = loadSample<VintageProject>(
  vintageSample,
  'samples/projects/sample-vintage.json',
  'vintage',
);

export const SAMPLE_MOTION_PROJECT = loadSample<MotionProject>(
  motionSample,
  'samples/projects/sample-motion.json',
  'motion',
);

export const SAMPLE_SCREENSHOT_PROJECT = loadSample<ScreenshotProject>(
  screenshotSample,
  'samples/projects/sample-screenshot.json',
  'screenshot',
);

export const SAMPLE_MATCHCUT_PROJECT = loadSample<MatchCutProject>(
  matchCutSample,
  'samples/projects/sample-matchcut.json',
  'matchcut',
);
