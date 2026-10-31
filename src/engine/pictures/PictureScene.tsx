import React from 'react';
import { AbsoluteFill, Img, useCurrentFrame } from 'remotion';
import type { AssetRef, PictureProject } from '../../core/types';
import { parsePicture } from '../../core/schema';
import { pictureAsset, validatePicture, pictureHasErrors } from '../../core/picture/validate';
import { resolveCamera } from '../../core/picture/camera';
import { treatmentStyle, treatmentsAt } from '../../core/picture/treatments';
import { isDarkColor } from '../../core/utils';
import { movingTextureEnabled } from '../../core/background';
import { BackgroundLayer } from '../background/BackgroundLayer';

const GRAIN_SEED = 7;

const grainFilters = (
  <defs>
    <filter id="picture-grain" x="0" y="0" width="100%" height="100%">
      <feTurbulence
        type="fractalNoise"
        baseFrequency="0.9"
        numOctaves={2}
        seed={GRAIN_SEED}
        stitchTiles="stitch"
      />
      <feColorMatrix type="saturate" values="0" />
    </filter>
  </defs>
);

const PictureView: React.FC<{ project: PictureProject; asset: AssetRef }> = ({
  project,
  asset,
}) => {
  const frame = useCurrentFrame();
  const { canvas, content } = project;
  const image = {
    width: asset.width ?? canvas.width,
    height: asset.height ?? canvas.height,
  };
  const camera = resolveCamera(content.camera, frame, { canvas, image });
  const treatments = treatmentStyle(
    treatmentsAt(content.treatments, content.treatmentKeyframes, frame),
  );
  const sceneBackground = project.background.color ?? project.theme.colors.background;
  const showMoving = movingTextureEnabled(project.background, false);

  return (
    <AbsoluteFill style={{ backgroundColor: sceneBackground, overflow: 'hidden' }}>
      {showMoving ? (
        <BackgroundLayer
          settings={project.background}
          width={canvas.width}
          height={canvas.height}
          parts={['moving']}
          tone={isDarkColor(sceneBackground) ? 'dark' : 'light'}
        />
      ) : null}
      {asset.dataUrl ? (
        <Img
          src={asset.dataUrl}
          style={{
            position: 'absolute',
            left: camera.rect.left,
            top: camera.rect.top,
            width: camera.rect.width,
            height: camera.rect.height,
            filter: treatments.filter,
          }}
        />
      ) : null}
      {treatments.vignetteOpacity > 0 ? (
        <AbsoluteFill
          style={{
            background: `radial-gradient(ellipse at ${Math.round(camera.focusX * 100)}% ${Math.round(
              camera.focusY * 100,
            )}%, rgba(0,0,0,0) 35%, rgba(0,0,0,0.9) 100%)`,
            opacity: treatments.vignetteOpacity,
          }}
        />
      ) : null}
      {treatments.grainOpacity > 0 ? (
        <svg
          width={canvas.width}
          height={canvas.height}
          style={{ position: 'absolute', left: 0, top: 0, opacity: treatments.grainOpacity }}
        >
          {grainFilters}
          <rect width={canvas.width} height={canvas.height} filter="url(#picture-grain)" />
        </svg>
      ) : null}
      <BackgroundLayer
        settings={project.background}
        width={canvas.width}
        height={canvas.height}
        parts={['texture', 'particles', 'vignette']}
        tone={isDarkColor(sceneBackground) ? 'dark' : 'light'}
      />
    </AbsoluteFill>
  );
};

export const PictureScene: React.FC<{ project: PictureProject }> = ({ project }) => {
  const parsed = parsePicture(project);
  if (!parsed.ok) {
    throw new Error(
      `This picture project does not match the project schema, so it cannot be rendered: ${parsed.problems.join('; ')}`,
    );
  }

  const nextProject: PictureProject = {
    ...project,
    content: parsed.content,
    animation: parsed.animation,
  };

  const issues = validatePicture({
    content: parsed.content,
    canvas: project.canvas,
    assets: project.assets,
  });
  if (pictureHasErrors(issues)) {
    throw new Error(
      `This picture clip cannot be rendered: ${issues
        .filter((issue) => issue.severity === 'error')
        .map((issue) => issue.message)
        .join(' ')}`,
    );
  }

  const asset = pictureAsset(parsed.content, project.assets);
  if (!asset) {
    throw new Error('This picture clip cannot be rendered: the still has not been imported.');
  }

  return <PictureView project={nextProject} asset={asset} />;
};
