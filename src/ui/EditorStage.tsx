import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Player, type PlayerRef } from '@remotion/player';
import { useWorkspace } from '../core/store';
import type { Project } from '../core/types';
import { ChartScene } from '../engine/charts/ChartScene';
import { TextCardScene } from '../engine/text/TextCardScene';
import { PictureScene } from '../engine/pictures/PictureScene';
import { ArticleScene } from '../engine/articles/ArticleScene';
import { TimelineScene } from '../engine/timeline/TimelineScene';
import { MapScene } from '../engine/maps/MapScene';
import { VintageScene } from '../engine/vintage/VintageScene';
import { MotionScene } from '../engine/motion/MotionScene';
import { ScreenshotScene } from '../engine/screenshot/ScreenshotScene';
import { MatchCutScene } from '../engine/matchcut/MatchCutScene';
import { IssueList } from './IssueList';
import { ModulePlaceholder } from './ModulePlaceholder';
import { Notice } from './primitives';
import { Timeline } from './Timeline';
import { ArticleDrawingLayer, ArticleToolbar } from './ArticleDrawing';
import { RenderControls } from './RenderControls';
import { requestEditBuild } from './MotionEditor';
import { COMPOSITION_LABEL } from '../core/types';
import { durationInSeconds, formatSeconds, validateFilename, validateOutputDirectory } from '../core/utils';
import { Hammer } from 'lucide-react';

/**
 * The bar over the preview: what is on screen and how long it runs, with the actions you reach for
 * while watching it — Build on the Edit page, and Render MP4 on every page.
 */
const StageToolbar: React.FC<{ project: Project; module: string; isMotion: boolean }> = ({ project, module, isMotion }) => {
  const filenameError = validateFilename(project.exportSettings.filename);
  const directoryError = validateOutputDirectory(project.exportSettings.outputDirectory);
  const reason = filenameError ?? directoryError ?? undefined;
  const label = (COMPOSITION_LABEL as Record<string, string>)[module]?.replace(' Studio', '') ?? '';
  return (
    <div className="flex h-11 shrink-0 items-center gap-3 border-b border-[var(--studio-border)] bg-[var(--studio-surface)] px-4">
      <span className="text-[12px] font-semibold text-[var(--studio-ink)]">{label}</span>
      <span className="font-mono text-[11px] text-[var(--studio-ink-muted)]">
        {project.canvas.width}×{project.canvas.height} · {project.canvas.fps}fps · {formatSeconds(durationInSeconds(project.canvas))}
      </span>
      <div className="ml-auto flex items-center gap-2">
        {isMotion ? (
          <button
            type="button"
            onClick={requestEditBuild}
            title="Build the beats again (Ctrl or ⌘ + Enter in the beats)"
            className="flex items-center gap-1.5 rounded-sm border border-[var(--studio-border)] px-3 py-1.5 text-[12px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)]"
          >
            <Hammer size={12} strokeWidth={2} />
            Build
          </button>
        ) : null}
        <span className="hidden max-w-[180px] truncate font-mono text-[11px] text-[var(--studio-ink-muted)] xl:inline" title="Change the name and folder under Export">
          {project.exportSettings.filename}
        </span>
        <RenderControls project={project} disabled={!!reason} disabledReason={reason} compact />
      </div>
    </div>
  );
};

function useElementSize<T extends HTMLElement>() {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const observerRef = useRef<ResizeObserver | null>(null);

  const ref = useCallback((element: T | null) => {
    observerRef.current?.disconnect();
    observerRef.current = null;
    if (!element) return;
    const update = (width: number, height: number) =>
      setSize((current) =>
        current.width === width && current.height === height ? current : { width, height },
      );
    update(element.clientWidth, element.clientHeight);
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0].contentRect;
      update(rect.width, rect.height);
    });
    observer.observe(element);
    observerRef.current = observer;
  }, []);

  return { ref, size };
}

const ChartPreview: React.FC<{ project: Project }> = ({ project }) =>
  project.compositionType === 'chart' ? <ChartScene project={project} /> : null;

const TextCardPreview: React.FC<{ project: Project }> = ({ project }) =>
  project.compositionType === 'text-card' ? <TextCardScene project={project} /> : null;

const PicturePreview: React.FC<{ project: Project }> = ({ project }) =>
  project.compositionType === 'picture' ? <PictureScene project={project} /> : null;

const ArticlePreview: React.FC<{ project: Project }> = ({ project }) =>
  project.compositionType === 'article' ? <ArticleScene project={project} /> : null;

const TimelinePreview: React.FC<{ project: Project }> = ({ project }) =>
  project.compositionType === 'timeline' ? <TimelineScene project={project} /> : null;

const MapPreview: React.FC<{ project: Project }> = ({ project }) =>
  project.compositionType === 'map' ? <MapScene project={project} /> : null;

const VintagePreview: React.FC<{ project: Project }> = ({ project }) =>
  project.compositionType === 'vintage' ? <VintageScene project={project} /> : null;

const MotionPreview: React.FC<{ project: Project }> = ({ project }) =>
  project.compositionType === 'motion' ? <MotionScene project={project} /> : null;

const ScreenshotPreview: React.FC<{ project: Project }> = ({ project }) =>
  project.compositionType === 'screenshot' ? <ScreenshotScene project={project} /> : null;

const MatchCutPreview: React.FC<{ project: Project }> = ({ project }) =>
  project.compositionType === 'matchcut' ? <MatchCutScene project={project} /> : null;

const PlayerError: React.FC<{ error: Error }> = ({ error }) => (
  <div
    style={{
      width: '100%',
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      gap: 28,
      padding: '0 120px',
      backgroundColor: 'var(--studio-bg)',
      fontFamily: '"Inter Variable", Inter, system-ui, sans-serif',
    }}
  >
    <p style={{ margin: 0, fontSize: 46, fontWeight: 600, color: 'var(--studio-danger)' }}>
      This composition could not be rendered.
    </p>
    <p style={{ margin: 0, fontSize: 34, lineHeight: 1.4, color: 'var(--studio-ink)' }}>
      {error.message}
    </p>
  </div>
);

export const EditorStage: React.FC = () => {
  const { module, project, chartAnalysis, textIssues, pictureIssues, articleIssues, mapIssues, vintageIssues } =
    useWorkspace();
  const playerRef = useRef<PlayerRef>(null);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const { ref: stageRef, size } = useElementSize<HTMLDivElement>();

  const isChartModule = module === 'chart' && project.compositionType === 'chart';
  const isTextCardModule = module === 'text-card' && project.compositionType === 'text-card';
  const isPictureModule = module === 'picture' && project.compositionType === 'picture';
  const isArticleModule = module === 'article' && project.compositionType === 'article';
  const isTimelineModule = module === 'timeline' && project.compositionType === 'timeline';
  const isMapModule = module === 'map' && project.compositionType === 'map';
  const isVintageModule = module === 'vintage' && project.compositionType === 'vintage';
  const isMotionModule = module === 'motion' && project.compositionType === 'motion';
  const isScreenshotModule = module === 'screenshot' && project.compositionType === 'screenshot';
  const isMatchCutModule = module === 'matchcut' && project.compositionType === 'matchcut';
  const isRenderableModule =
    isMatchCutModule ||
    isMotionModule ||
    isScreenshotModule ||
    isVintageModule ||
    isChartModule ||
    isTextCardModule ||
    isPictureModule ||
    isArticleModule ||
    isTimelineModule ||
    isMapModule;

  const blockingIssues = isChartModule
    ? (chartAnalysis?.issues.filter((issue) => issue.severity === 'error') ?? [])
    : isTextCardModule
      ? (textIssues?.filter((issue) => issue.severity === 'error') ?? [])
      : isPictureModule
        ? (pictureIssues?.filter((issue) => issue.severity === 'error') ?? [])
        : isArticleModule
          ? (articleIssues?.filter((issue) => issue.severity === 'error') ?? [])
          : isMapModule
            ? (mapIssues?.filter((issue) => issue.severity === 'error') ?? [])
            : isVintageModule
              ? (vintageIssues?.filter((issue) => issue.severity === 'error') ?? [])
              : [];
  const canPreview = isRenderableModule && blockingIssues.length === 0;

  useEffect(() => {
    const player = playerRef.current;
    if (!player || !canPreview) {
      setFrame(0);
      setPlaying(false);
      return undefined;
    }
    const onFrame = (event: { detail: { frame: number } }) => setFrame(event.detail.frame);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    player.addEventListener('frameupdate', onFrame);
    player.addEventListener('seeked', onFrame);
    player.addEventListener('play', onPlay);
    player.addEventListener('pause', onPause);
    return () => {
      player.removeEventListener('frameupdate', onFrame);
      player.removeEventListener('seeked', onFrame);
      player.removeEventListener('play', onPlay);
      player.removeEventListener('pause', onPause);
    };
  }, [canPreview, module]);

  if (!isRenderableModule) {
    return (
      <main className="flex min-w-0 flex-1 flex-col bg-[var(--studio-bg)]">
        <div className="flex-1 overflow-hidden">
          <ModulePlaceholder module={module} />
        </div>
        <Timeline playerRef={playerRef} frame={0} playing={false} project={project} />
      </main>
    );
  }

  if (blockingIssues.length > 0) {
    return (
      <main className="flex min-w-0 flex-1 flex-col bg-[var(--studio-bg)]">
        <div className="flex flex-1 items-start justify-center overflow-auto p-6">
          <div className="w-full max-w-[560px] space-y-3">
            <Notice tone="error">
              {isChartModule ? (
                <>
                  The preview is paused until the data can be charted. Fix the items below and the{' '}
                  {project.content.chartType} chart will render again.
                </>
              ) : isPictureModule ? (
                <>
                  The preview is paused until the still can be framed. Fix the items below and the
                  camera move will play again.
                </>
              ) : isArticleModule ? (
                <>
                  The preview is paused until the page can be shown. Fix the items below and the
                  page, camera move and marks will render again.
                </>
              ) : isVintageModule ? (
                <>
                  The preview is paused until there is a picture to age. Import an image or a video
                  and the old-film look will play.
                </>
              ) : isMapModule ? (
                <>
                  The preview is paused until the map can be drawn. Fix the items below and the map
                  will play again.
                </>
              ) : (
                <>
                  The preview is paused until the card can be rendered. Fix the items below and the
                  text card will appear again.
                </>
              )}
            </Notice>
            <IssueList issues={blockingIssues} />
          </div>
        </div>
        <Timeline playerRef={playerRef} frame={0} playing={false} project={project} />
      </main>
    );
  }

  const { canvas } = project;
  const scale =
    size.width > 0 && size.height > 0
      ? Math.min(size.width / canvas.width, size.height / canvas.height)
      : 0;
  const fittedWidth = Math.max(1, Math.floor(canvas.width * scale));
  const fittedHeight = Math.max(1, Math.floor(canvas.height * scale));
  const Scene = isTextCardModule
    ? TextCardPreview
    : isPictureModule
      ? PicturePreview
      : isArticleModule
        ? ArticlePreview
        : isTimelineModule
          ? TimelinePreview
          : isMapModule
            ? MapPreview
            : isVintageModule
              ? VintagePreview
              : isMotionModule
                ? MotionPreview
                : isScreenshotModule
                  ? ScreenshotPreview
                  : isMatchCutModule
                    ? MatchCutPreview
                    : ChartPreview;

  return (
    <main className="flex min-w-0 flex-1 flex-col bg-[var(--studio-bg)]">
      <StageToolbar project={project} module={module} isMotion={isMotionModule} />
      {isArticleModule ? <ArticleToolbar /> : null}
      <div className="flex flex-1 items-center justify-center overflow-hidden p-6">
        <div ref={stageRef} className="flex h-full w-full items-center justify-center">
          <div
            className="relative overflow-hidden border border-[var(--studio-border)]"
            style={{ width: fittedWidth, height: fittedHeight }}
          >
            <Player
              ref={playerRef}
              component={Scene}
              inputProps={{ project }}
              durationInFrames={project.canvas.durationInFrames}
              fps={project.canvas.fps}
              compositionWidth={project.canvas.width}
              compositionHeight={project.canvas.height}
              controls={false}
              clickToPlay
              doubleClickToFullscreen={false}
              spaceKeyToPlayOrPause={false}
              loop
              acknowledgeRemotionLicense
              errorFallback={({ error }) => <PlayerError error={error} />}
              style={{ width: fittedWidth, height: fittedHeight }}
            />
            {isArticleModule ? (
              <ArticleDrawingLayer
                project={project}
                frame={frame}
                width={fittedWidth}
                height={fittedHeight}
                onPause={() => playerRef.current?.pause()}
              />
            ) : null}
          </div>
        </div>
      </div>

      <Timeline playerRef={playerRef} frame={frame} playing={playing} project={project} />
    </main>
  );
};
