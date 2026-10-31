import React from 'react';
import { Composition } from 'remotion';
import { EditorialTitle } from './Composition';
import { ChartScene } from './charts/ChartScene';
import { TextCardScene } from './text/TextCardScene';
import { PictureScene } from './pictures/PictureScene';
import { ArticleScene } from './articles/ArticleScene';
import { TimelineScene } from './timeline/TimelineScene';
import { MapScene } from './maps/MapScene';
import { VintageScene } from './vintage/VintageScene';
import {
  SAMPLE_ARTICLE_PROJECT,
  SAMPLE_CHART_PROJECT,
  SAMPLE_PICTURE_PROJECT,
  SAMPLE_TEXT_CARD_PROJECT,
  SAMPLE_TIMELINE_PROJECT,
  SAMPLE_MAP_PROJECT,
  SAMPLE_VINTAGE_PROJECT,
} from '../core/project';

export const RemotionRoot: React.FC = () => {
  const { canvas } = SAMPLE_CHART_PROJECT;
  const textCanvas = SAMPLE_TEXT_CARD_PROJECT.canvas;
  const pictureCanvas = SAMPLE_PICTURE_PROJECT.canvas;
  const articleCanvas = SAMPLE_ARTICLE_PROJECT.canvas;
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
        id="TextCardScene"
        component={TextCardScene}
        durationInFrames={textCanvas.durationInFrames}
        fps={textCanvas.fps}
        width={textCanvas.width}
        height={textCanvas.height}
        defaultProps={{ project: SAMPLE_TEXT_CARD_PROJECT }}
      />
      <Composition
        id="PictureScene"
        component={PictureScene}
        durationInFrames={pictureCanvas.durationInFrames}
        fps={pictureCanvas.fps}
        width={pictureCanvas.width}
        height={pictureCanvas.height}
        defaultProps={{ project: SAMPLE_PICTURE_PROJECT }}
      />
      <Composition
        id="ArticleScene"
        component={ArticleScene}
        durationInFrames={articleCanvas.durationInFrames}
        fps={articleCanvas.fps}
        width={articleCanvas.width}
        height={articleCanvas.height}
        defaultProps={{ project: SAMPLE_ARTICLE_PROJECT }}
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
