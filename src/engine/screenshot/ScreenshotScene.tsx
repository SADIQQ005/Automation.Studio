import React from 'react';
import { AbsoluteFill, Img, useCurrentFrame } from 'remotion';
import type { ScreenshotProject } from '../../core/types';
import { parseProject } from '../../core/schema';
import { isDarkColor } from '../../core/utils';
import { BackgroundLayer } from '../background/BackgroundLayer';
import { easingFn } from '../../core/animation';

/**
 * A cleaned screenshot: the page on white (or on the studio background as a
 * sheet of paper), with an optional slow push-in towards a focus point.
 */
export const ScreenshotView: React.FC<{ project: ScreenshotProject }> = ({ project }) => {
  const frame = useCurrentFrame();
  const { canvas, content, animation, background, assets } = project;
  const t = frame / canvas.fps;
  const clipSeconds = canvas.durationInFrames / canvas.fps;
  const asset = assets.find((entry) => entry.id === (content.cleanedAssetId ?? content.sourceAssetId));
  const src = asset?.dataUrl ?? null;
  const sceneBackground = content.whiteFrame ? '#FFFFFF' : (background.color ?? '#E5E1DA');
  const tone = isDarkColor(sceneBackground) ? 'dark' : 'light';

  const progress = easingFn('ease-in-out-cubic')(Math.max(0, Math.min(1, t / Math.max(0.1, clipSeconds))));
  const zoom = content.zoomStart + (content.zoomEnd - content.zoomStart) * progress;
  const fadeIn = animation.fadeIn > 0 ? Math.min(1, t / animation.fadeIn) : 1;
  const fadeOut = animation.fadeOut > 0 ? Math.min(1, (clipSeconds - t) / animation.fadeOut) : 1;

  const areaW = canvas.width - content.padding * 2;
  const areaH = canvas.height - content.padding * 2;
  const imageW = asset?.width ?? 1600;
  const imageH = asset?.height ?? 1000;
  const scale =
    content.fit === 'cover'
      ? Math.max(areaW / imageW, areaH / imageH)
      : content.fit === 'width'
        ? areaW / imageW
        : Math.min(areaW / imageW, areaH / imageH);
  const width = imageW * scale;
  const height = imageH * scale;
  // A page taller than the frame (fit to width) scrolls from its top towards the focus point.
  const overflow = Math.max(0, height - areaH);
  const top = content.padding + (height > areaH ? -overflow * content.focusY * progress : (areaH - height) / 2);
  const left = content.padding + (areaW - width) / 2;
  const originX = left + width * content.focusX;
  const originY = top + height * content.focusY;

  return (
    <AbsoluteFill style={{ backgroundColor: sceneBackground, overflow: 'hidden' }}>
      {content.whiteFrame ? null : (
        // The vignette sits under the page here, so the page itself stays white.
        <BackgroundLayer settings={background} width={canvas.width} height={canvas.height} parts={['texture', 'particles', 'vignette']} tone={tone} />
      )}
      <AbsoluteFill style={{ opacity: Math.max(0, Math.min(fadeIn, fadeOut)) }}>
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: canvas.width,
            height: canvas.height,
            transformOrigin: `${originX}px ${originY}px`,
            transform: `scale(${zoom})`,
          }}
        >
          {src ? (
            <Img
              src={src}
              style={{
                position: 'absolute',
                left,
                top,
                width,
                height,
                boxShadow: content.shadow && !content.whiteFrame ? '0 24px 60px rgba(0,0,0,0.22), 0 4px 12px rgba(0,0,0,0.12)' : undefined,
              }}
            />
          ) : (
            <div
              style={{
                position: 'absolute',
                inset: content.padding,
                border: '3px dashed #9A948C',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: 'Inter Variable, Inter, sans-serif',
                fontSize: 34,
                color: '#6A655E',
              }}
            >
              Import a screenshot to clean it
            </div>
          )}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const ScreenshotScene: React.FC<{ project: ScreenshotProject }> = ({ project }) => {
  const parsed = parseProject(project);
  if (!parsed.ok || parsed.project.compositionType !== 'screenshot') {
    throw new Error(`This screenshot project does not match the project schema: ${parsed.ok ? 'wrong type' : parsed.problems.join('; ')}`);
  }
  return <ScreenshotView project={parsed.project} />;
};
