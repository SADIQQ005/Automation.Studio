import type { ChartProject, MotionProject, Project } from './types';
import { DEFAULT_BACKGROUND } from './types';
import { THEMES } from './theme';
import { chartPaletteById, lookWithPalette } from './chart/look';
import { defaultMotionPalette } from './motion/defaults';
import { buildMotionStory, withoutStoryElements } from './motion/story';
import { clearedMapContent } from './map/defaults';
import type { MapProject } from './types';

/** The defaults before the Marginal Notes look, recognised so only untouched settings are changed. */
const OLD_BACKGROUND_COLORS = ['#F4F3F0', '#F7F5F0'];
const OLD_MOTION_ACCENT = '#D0764B';
const OLD_MOTION_INK = '#2A2724';
const OLD_DEFAULT_THEME = 'documentary-warm';
const OLD_DEFAULT_CHART_PALETTE = 'newsroom';

/**
 * A project last saved before the Marginal Notes look has no ruled-lines
 * setting yet; that is how an older project is recognised (once upgraded,
 * the setting is there and it is never touched again).
 */
export function needsLookUpgrade(project: Project): boolean {
  return project.background.ruled === undefined;
}

/**
 * Moves a project saved under the old look onto the Marginal Notes look:
 * the ruled page, the new theme for charts, maps and motion graphics, the
 * new chart palette and motion colours where the old defaults were still in
 * use, and a fresh build of the story beats so they take the new styles.
 * Colours and settings the user changed by hand are kept.
 */
export function upgradeLook(project: Project): Project {
  if (!needsLookUpgrade(project)) return project;
  const color = project.background.color;
  const background = {
    ...project.background,
    ruled: DEFAULT_BACKGROUND.ruled,
    margin: DEFAULT_BACKGROUND.margin,
    color: !color || OLD_BACKGROUND_COLORS.includes(color.toUpperCase()) ? DEFAULT_BACKGROUND.color : color,
  };
  const type = project.compositionType;
  const theme = (type === 'chart' || type === 'map' || type === 'motion') && project.theme.id === OLD_DEFAULT_THEME ? THEMES[0] : project.theme;
  let next = { ...project, background, theme } as Project;

  if (next.compositionType === 'chart') {
    const chart = next as ChartProject;
    const palette = chartPaletteById('marginal');
    if (palette && chart.content.look && chart.content.look.paletteId === OLD_DEFAULT_CHART_PALETTE) {
      next = { ...chart, content: { ...chart.content, look: lookWithPalette(chart.content.look, palette) } };
    }
  }

  if (next.compositionType === 'motion') {
    const motion = next as MotionProject;
    let content = motion.content;
    const oldPalette = content.palette.accent.toUpperCase() === OLD_MOTION_ACCENT && content.palette.ink.toUpperCase() === OLD_MOTION_INK;
    if (oldPalette) content = { ...content, palette: defaultMotionPalette(), echo: { ...content.echo, enabled: false } };
    if (content.story.trim()) {
      const built = buildMotionStory(content.story, motion.assets, motion.canvas, content);
      if (built.problems.length === 0) {
        const kept = withoutStoryElements(content);
        content = { ...content, elements: [...kept.elements, ...built.elements], camera: [...kept.camera, ...built.camera] };
      }
    }
    next = { ...motion, content };
  }
  return next;
}

/** The old Map section opened on a sample (Shanghai's shipping routes); that sample is cleared so the map starts empty. */
const OLD_MAP_SAMPLE_TITLE = "Where Shanghai's cargo goes";

export function clearMapSample(project: Project): Project {
  if (project.compositionType !== 'map') return project;
  const map = project as MapProject;
  const untouched = map.content.text.title === OLD_MAP_SAMPLE_TITLE && (map.content.story?.steps.length ?? 0) === 0;
  return untouched ? { ...map, content: clearedMapContent(map.content) } : project;
}
