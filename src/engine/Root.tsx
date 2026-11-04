import React from 'react';
import { Composition } from 'remotion';
import { EditorialTitle } from './Composition';
import { ChartScene } from './charts/ChartScene';
import { TimelineScene } from './timeline/TimelineScene';
import { MapScene } from './maps/MapScene';
import { VintageScene } from './vintage/VintageScene';
import { MotionScene } from './motion/MotionScene';
import { ScreenshotScene } from './screenshot/ScreenshotScene';
import { MatchCutScene } from './matchcut/MatchCutScene';
import {
  SAMPLE_CHART_PROJECT,
  SAMPLE_TIMELINE_PROJECT,
  SAMPLE_MAP_PROJECT,
  SAMPLE_VINTAGE_PROJECT,
  SAMPLE_MOTION_PROJECT,
  SAMPLE_SCREENSHOT_PROJECT,
  SAMPLE_MATCHCUT_PROJECT,
} from '../core/project';

export const RemotionRoot: React.FC = () => {
  const { canvas } = SAMPLE_CHART_PROJECT;
  const timelineCanvas = SAMPLE_TIMELINE_PROJECT.canvas;
  const mapCanvas = SAMPLE_MAP_PROJECT.canvas;
  const vintageCanvas = SAMPLE_VINTAGE_PROJECT.canvas;

  return (
    <>
      <Composition
        id="ChartScene"
        component={ChartScene}
        durationInFrames={canvas.durationInFrames}
        fps={canvas.fps}
        width={canvas.width}
        height={canvas.height}
        defaultProps={{ project: SAMPLE_CHART_PROJECT }}
      />
      <Composition
        id="TimelineScene"
        component={TimelineScene}
        durationInFrames={timelineCanvas.durationInFrames}
        fps={timelineCanvas.fps}
        width={timelineCanvas.width}
        height={timelineCanvas.height}
        defaultProps={{ project: SAMPLE_TIMELINE_PROJECT }}
      />
      <Composition
        id="MapScene"
        component={MapScene}
        durationInFrames={mapCanvas.durationInFrames}
        fps={mapCanvas.fps}
        width={mapCanvas.width}
        height={mapCanvas.height}
        defaultProps={{ project: SAMPLE_MAP_PROJECT }}
      />
      <Composition
        id="VintageScene"
        component={VintageScene}
        durationInFrames={vintageCanvas.durationInFrames}
        fps={vintageCanvas.fps}
        width={vintageCanvas.width}
        height={vintageCanvas.height}
        defaultProps={{ project: SAMPLE_VINTAGE_PROJECT }}
      />
      <Composition
        id="MotionScene"
        component={MotionScene}
        durationInFrames={SAMPLE_MOTION_PROJECT.canvas.durationInFrames}
        fps={SAMPLE_MOTION_PROJECT.canvas.fps}
        width={SAMPLE_MOTION_PROJECT.canvas.width}
        height={SAMPLE_MOTION_PROJECT.canvas.height}
        defaultProps={{ project: SAMPLE_MOTION_PROJECT }}
      />
      <Composition
        id="ScreenshotScene"
        component={ScreenshotScene}
        durationInFrames={SAMPLE_SCREENSHOT_PROJECT.canvas.durationInFrames}
        fps={SAMPLE_SCREENSHOT_PROJECT.canvas.fps}
        width={SAMPLE_SCREENSHOT_PROJECT.canvas.width}
        height={SAMPLE_SCREENSHOT_PROJECT.canvas.height}
        defaultProps={{ project: SAMPLE_SCREENSHOT_PROJECT }}
      />
      <Composition
        id="MatchCutScene"
        component={MatchCutScene}
        durationInFrames={SAMPLE_MATCHCUT_PROJECT.canvas.durationInFrames}
        fps={SAMPLE_MATCHCUT_PROJECT.canvas.fps}
        width={SAMPLE_MATCHCUT_PROJECT.canvas.width}
        height={SAMPLE_MATCHCUT_PROJECT.canvas.height}
        defaultProps={{ project: SAMPLE_MATCHCUT_PROJECT }}
      />
      <Composition
        id="EditorialTitle"
        component={EditorialTitle}
        durationInFrames={150}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{
          title: 'Automation.Studio',
          subtitle: 'Local-First Documentary Motion Graphics',
        }}
      />
    </>
  );
};
