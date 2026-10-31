import type {
  CameraMove,
  PictureAnimation,
  PictureCameraPreset,
  PictureProject,
} from '../types';
import type { FramingContext, PresetContext } from './camera';
import { presetCameraMove, windowForAnimation } from './camera';
import { pictureAsset } from './validate';

export function pictureImageSize(
  project: PictureProject,
): { width: number; height: number } | null {
  const asset = pictureAsset(project.content, project.assets);
  if (!asset) return null;
  return {
    width: asset.width ?? project.canvas.width,
    height: asset.height ?? project.canvas.height,
  };
}

export function pictureFramingContext(project: PictureProject): FramingContext | null {
  const image = pictureImageSize(project);
  if (!image) return null;
  return { canvas: project.canvas, image };
}

export function presetContext(project: PictureProject): PresetContext | null {
  const framing = pictureFramingContext(project);
  if (!framing) return null;
  return {
    ...framing,
    focalPoint: project.content.focalPoint,
    window: windowForAnimation(project.animation),
  };
}

export function cameraForPreset(
  project: PictureProject,
  preset: PictureCameraPreset,
  overrides?: { focalPoint?: { x: number; y: number }; animation?: PictureAnimation },
): CameraMove {
  const framing = pictureFramingContext(project);
  const animation = overrides?.animation ?? project.animation;
  if (!framing) return project.content.camera;
  return presetCameraMove(preset, {
    ...framing,
    focalPoint: overrides?.focalPoint ?? project.content.focalPoint,
    window: windowForAnimation(animation),
  });
}

export function cameraForAnimation(
  project: PictureProject,
  animation: PictureAnimation,
  focalPoint?: { x: number; y: number },
): CameraMove {
  if (animation.preset === 'custom') return project.content.camera;
  return cameraForPreset(project, animation.preset, { animation, focalPoint });
}

export function defaultAnimation(durationInFrames: number): PictureAnimation {
  const startFrame = Math.round(durationInFrames * 0.1);
  const holdFrames = Math.round(durationInFrames * 0.2);
  return {
    preset: 'push-in',
    startFrame,
    durationInFrames: Math.max(30, durationInFrames - startFrame - holdFrames),
    easing: 'ease-in-out',
    holdFrames,
  };
}

export function newPictureAnimation(
  preset: PictureCameraPreset,
  durationInFrames: number,
): PictureAnimation {
  return { ...defaultAnimation(durationInFrames), preset };
}
