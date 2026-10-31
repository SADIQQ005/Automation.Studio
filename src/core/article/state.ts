import type {
  AssetRef,
  ArticleAnimation,
  ArticleProject,
  CameraMove,
  PictureCameraPreset,
} from '../types';
import type { FramingContext, ImageSize } from '../picture/camera';
import { presetCameraMove, windowForAnimation } from '../picture/camera';

export function documentAsset(project: ArticleProject): AssetRef | null {
  const { assetId } = project.content;
  if (!assetId) return null;
  return project.assets.find((asset) => asset.id === assetId) ?? null;
}

export function articleImageSize(project: ArticleProject): ImageSize {
  if (project.content.layoutMode === 'source-image') {
    const asset = documentAsset(project);
    if (asset && asset.width && asset.height) {
      return { width: asset.width, height: asset.height };
    }
    return { width: project.canvas.width, height: project.canvas.height };
  }
  return { width: project.canvas.width, height: project.canvas.height };
}

export function articleFramingContext(project: ArticleProject): FramingContext {
  return { canvas: project.canvas, image: articleImageSize(project) };
}

export function newArticleAnimation(
  preset: PictureCameraPreset,
  durationInFrames: number,
): ArticleAnimation {
  const startFrame = Math.round(durationInFrames * 0.1);
  const holdFrames = Math.round(durationInFrames * 0.2);
  return {
    preset,
    startFrame,
    durationInFrames: Math.max(30, durationInFrames - startFrame - holdFrames),
    easing: 'ease-in-out',
    holdFrames,
  };
}

export function articleCameraForPreset(
  project: ArticleProject,
  preset: PictureCameraPreset,
  overrides?: { animation?: ArticleAnimation; focalPoint?: { x: number; y: number } },
): CameraMove {
  const animation = overrides?.animation ?? project.animation;
  const framing = articleFramingContext(project);
  return presetCameraMove(preset, {
    ...framing,
    focalPoint: overrides?.focalPoint ?? { x: 0.5, y: 0.5 },
    window: windowForAnimation(animation),
  });
}

export function defaultArticleAnimation(durationInFrames: number): ArticleAnimation {
  return newArticleAnimation('push-in', durationInFrames);
}
