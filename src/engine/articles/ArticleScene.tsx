import React from 'react';
import { AbsoluteFill, Img, useCurrentFrame } from 'remotion';
import type { AnnotationShape, ArticleProject, AssetRef } from '../../core/types';
import { parseArticle } from '../../core/schema';
import { articleAsset, articleHasErrors, validateArticle } from '../../core/article/validate';
import {
  annotationGeometry,
  annotationOpacity,
  annotationProgress,
  strokeWidthInImagePx,
} from '../../core/article/annotations';
import { resolveCamera, type FramingContext } from '../../core/picture/camera';
import { isDarkColor } from '../../core/utils';
import { withAdaptiveTheme } from '../../core/colors';
import { movingTextureEnabled } from '../../core/background';
import { highlightWashGradient } from '../../core/highlight';
import { BackgroundLayer } from '../background/BackgroundLayer';

const HEAD_START = 0.72;
const PAGE_PADDING_X = 160;
const PAGE_PADDING_TOP = 130;
const MIN_FONT_SIZE = 18;
const MAX_FONT_SIZE = 46;

const ReTypesetPage: React.FC<{
  project: ArticleProject;
  width: number;
  height: number;
}> = ({ project, width, height }) => {
  const { sourceText } = project.content;
  const measure = Math.max(200, width - PAGE_PADDING_X * 2);
  const bodyHeight = Math.max(120, height - PAGE_PADDING_TOP - 100);
  const characters = Math.max(1, sourceText.length);
  const fitted = Math.sqrt((bodyHeight * measure) / (0.8 * characters));
  const fontSize = Math.round(Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, fitted)));

  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width,
        height,
        boxSizing: 'border-box',
        padding: `${PAGE_PADDING_TOP}px ${PAGE_PADDING_X}px`,
        backgroundColor: project.theme.colors.surface,
        color: project.theme.colors.ink,
        fontFamily: project.theme.typography.body,
        fontSize,
        lineHeight: 1.6,
        whiteSpace: 'pre-wrap',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: PAGE_PADDING_X,
          right: PAGE_PADDING_X,
          top: 92,
          height: 6,
          backgroundColor: project.theme.colors.ink,
        }}
      />
      {sourceText}
    </div>
  );
};

/**
 * The highlight bands. They are painted between the page and the pen marks
 * and blended with `multiply`, so the words of the page stay exactly as dark
 * as they were and only the paper around them takes on the colour.
 */
const HighlightLayer: React.FC<{
  annotations: AnnotationShape[];
  context: FramingContext;
}> = ({ annotations, context }) => {
  const frame = useCurrentFrame();

  return (
    <>
      {annotations.map((annotation) => {
        if (annotation.kind !== 'highlight') return null;
        if (annotation.enabled === false) return null;
        const opacity = annotationOpacity(frame, annotation);
        const progress = annotationProgress(frame, annotation);
        if (opacity <= 0 || progress <= 0) return null;

        const geometry = annotationGeometry(annotation, context);
        if (!geometry.band) return null;
        const band = geometry.band;

        return (
          <div
            key={annotation.id}
            style={{
              position: 'absolute',
              left: band.left,
              top: band.top,
              width: Math.max(0, band.width * progress),
              height: band.height,
              background: highlightWashGradient(
                annotation.style.color,
                annotation.style.opacity,
              ),
              mixBlendMode: 'multiply',
              opacity,
              pointerEvents: 'none',
            }}
          />
        );
      })}
    </>
  );
};

const AnnotationLayer: React.FC<{
  annotations: AnnotationShape[];
  context: FramingContext;
}> = ({ annotations, context }) => {
  const frame = useCurrentFrame();

  return (
    <g>
      {annotations.map((annotation) => {
        if (annotation.enabled === false) return null;
        if (annotation.kind === 'highlight') return null;
        const opacity = annotationOpacity(frame, annotation);
        const progress = annotationProgress(frame, annotation);
        if (opacity <= 0 || progress <= 0) return null;

        const geometry = annotationGeometry(annotation, context);
        const stroke = strokeWidthInImagePx(annotation, context);
        const color = annotation.style.color;
        const common = {
          fill: 'none',
          stroke: color,
          strokeWidth: stroke,
          strokeLinecap: 'round' as const,
          strokeLinejoin: 'round' as const,
          pathLength: 1,
        };

        return (
          <g key={annotation.id} opacity={opacity * annotation.style.opacity}>
            <path
              {...common}
              d={geometry.strokePath}
              strokeDasharray="1 1"
              strokeDashoffset={
                1 - (geometry.kind === 'arrow' ? Math.min(1, progress / HEAD_START) : progress)
              }
            />
            {geometry.headPath && progress > HEAD_START ? (
              <path
                {...common}
                d={geometry.headPath}
                strokeDasharray="1 1"
                strokeDashoffset={1 - (progress - HEAD_START) / (1 - HEAD_START)}
              />
            ) : null}
          </g>
        );
      })}
    </g>
  );
};

const ArticleView: React.FC<{ project: ArticleProject; asset: AssetRef | null }> = ({
  project,
  asset,
}) => {
  const frame = useCurrentFrame();
  const { canvas, content } = project;
  const image =
    asset && asset.width && asset.height
      ? { width: asset.width, height: asset.height }
      : { width: canvas.width, height: canvas.height };
  const context: FramingContext = { canvas, image };
  const camera = resolveCamera(
    content.cameraEnabled === false
      ? { ...content.camera, start: { ...content.camera.start, zoom: 1, focusX: 0.5, focusY: 0.5 }, end: { ...content.camera.end, zoom: 1, focusX: 0.5, focusY: 0.5 }, intermediates: [] }
      : content.camera,
    frame,
    context,
  );
  const scale = image.width > 0 ? camera.rect.width / image.width : 1;
  const sceneBackground = project.background.color ?? project.theme.colors.background;
  const showMoving = movingTextureEnabled(project.background, true);

  return (
    <AbsoluteFill style={{ backgroundColor: sceneBackground, overflow: 'hidden' }}>
      <BackgroundLayer
        settings={project.background}
        width={canvas.width}
        height={canvas.height}
        parts={['texture', 'particles']}
        tone={isDarkColor(sceneBackground) ? 'dark' : 'light'}
      />
      <div
        style={{
          position: 'absolute',
          left: camera.rect.left,
          top: camera.rect.top,
          width: camera.rect.width,
          height: camera.rect.height,
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: image.width,
            height: image.height,
            transform: `scale(${scale})`,
            transformOrigin: '0 0',
          }}
        >
          {asset && asset.dataUrl ? (
            <Img
              src={asset.dataUrl}
              style={{ display: 'block', width: image.width, height: image.height }}
            />
          ) : (
            <ReTypesetPage project={project} width={image.width} height={image.height} />
          )}
          <HighlightLayer annotations={content.annotations} context={context} />
        </div>
      </div>
      {showMoving ? (
        <BackgroundLayer
          settings={project.background}
          width={canvas.width}
          height={canvas.height}
          parts={['moving']}
          tone={isDarkColor(project.theme.colors.surface) ? 'dark' : 'light'}
        />
      ) : null}
      <svg
        width={canvas.width}
        height={canvas.height}
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          overflow: 'visible',
          pointerEvents: 'none',
        }}
      >
        <g
          transform={`translate(${camera.rect.left} ${camera.rect.top}) scale(${scale})`}
        >
          <AnnotationLayer annotations={content.annotations} context={context} />
        </g>
      </svg>
      <BackgroundLayer
        settings={project.background}
        width={canvas.width}
        height={canvas.height}
        parts={['vignette']}
        tone={isDarkColor(sceneBackground) ? 'dark' : 'light'}
      />
    </AbsoluteFill>
  );
};

export const ArticleScene: React.FC<{ project: ArticleProject }> = ({ project }) => {
  const parsed = parseArticle(project);
  if (!parsed.ok) {
    throw new Error(
      `This article project does not match the project schema, so it cannot be rendered: ${parsed.problems.join('; ')}`,
    );
  }

  const nextProject: ArticleProject = {
    ...project,
    content: parsed.content,
    animation: parsed.animation,
    theme: withAdaptiveTheme(project.theme, project.background.color),
  };

  const issues = validateArticle({
    content: parsed.content,
    animation: parsed.animation,
    canvas: project.canvas,
    assets: project.assets,
  });
  if (articleHasErrors(issues)) {
    throw new Error(
      `This article clip cannot be rendered: ${issues
        .filter((issue) => issue.severity === 'error')
        .map((issue) => issue.message)
        .join(' ')}`,
    );
  }

  if (parsed.content.layoutMode === 'source-image') {
    const asset = articleAsset(parsed.content, project.assets);
    if (!asset || !asset.dataUrl) {
      throw new Error('This article clip cannot be rendered: the page has not been imported.');
    }
    return <ArticleView project={nextProject} asset={asset} />;
  }

  return <ArticleView project={nextProject} asset={null} />;
};
