import type {
  AssetRef,
  CanvasSettings,
  PictureContent,
  PictureTreatments,
} from '../types';
import { MAX_ZOOM, MIN_ZOOM, cameraKeyframes, clampFocus } from './camera';
import { TREATMENT_FIELDS } from './treatments';

export interface PictureIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  hint?: string;
}

export interface PictureValidationInput {
  content: PictureContent;
  canvas: CanvasSettings;
  assets: AssetRef[];
}

const asError = (code: string, message: string, hint?: string): PictureIssue => ({
  severity: 'error',
  code,
  message,
  hint,
});

const asWarning = (code: string, message: string, hint?: string): PictureIssue => ({
  severity: 'warning',
  code,
  message,
  hint,
});

const MAX_EMBEDDED_BYTES = 12 * 1024 * 1024;

export function pictureAsset(content: PictureContent, assets: AssetRef[]): AssetRef | null {
  if (!content.assetId) return null;
  return assets.find((asset) => asset.id === content.assetId) ?? null;
}

export function validatePicture(input: PictureValidationInput): PictureIssue[] {
  const { content, canvas, assets } = input;
  const issues: PictureIssue[] = [];

  const asset = pictureAsset(content, assets);
  if (!content.assetId) {
    issues.push(
      asError(
        'no-image',
        'No still has been imported for this clip yet.',
        'Import a PNG or JPEG. It is embedded into the project so exports stay repeatable.',
      ),
    );
    return issues;
  }
  if (!asset) {
    issues.push(
      asError(
        'image-missing',
        `The project references asset "${content.assetId}" but it is not in the asset list.`,
        'Import the still again to rebuild the asset entry.',
      ),
    );
    return issues;
  }
  if (!asset.dataUrl) {
    issues.push(
      asError(
        'image-data-missing',
        `"${asset.name}" has no embedded image data.`,
        'Re-import the file so the pixels are stored inside the project.',
      ),
    );
    return issues;
  }

  const keyframes = cameraKeyframes(content.camera);
  keyframes.forEach((keyframe, index) => {
    if (keyframe.frame < 0 || keyframe.frame > canvas.durationInFrames) {
      issues.push(
        asError(
          'keyframe-range',
          `Keyframe ${index + 1} sits at frame ${Math.round(keyframe.frame)}, outside the 0–${canvas.durationInFrames} composition.`,
          'Move the keyframe inside the clip or extend the composition duration.',
        ),
      );
    }
    if (keyframe.zoom < MIN_ZOOM) {
      issues.push(
        asError(
          'zoom-too-low',
          `Keyframe ${index + 1} uses ${keyframe.zoom.toFixed(2)}× zoom, which is smaller than the frame and would show blank edges.`,
          'Camera zoom cannot go below 1.00×; the still always covers the frame.',
        ),
      );
    }
    if (keyframe.zoom > MAX_ZOOM) {
      issues.push(
        asWarning(
          'zoom-too-high',
          `Keyframe ${index + 1} zooms to ${keyframe.zoom.toFixed(2)}×, past the ${MAX_ZOOM}× studio limit.`,
          `The render will cap the zoom at ${MAX_ZOOM}×.`,
        ),
      );
    }
  });

  const ordered = [content.camera.start, ...content.camera.intermediates, content.camera.end];
  const frames = ordered.map((keyframe) => keyframe.frame);
  const sorted = [...frames].sort((a, b) => a - b);
  if (frames.some((frame, index) => frame !== sorted[index])) {
    issues.push(
      asWarning(
        'keyframe-order',
        'The keyframes are not listed in ascending frame order.',
        'The render sorts them by frame, so the move stays the same, but reordering keeps the timeline readable.',
      ),
    );
  }
  if (new Set(frames).size !== frames.length) {
    issues.push(
      asWarning(
        'keyframe-duplicate',
        'Two keyframes share the same frame number.',
        'Delete one of them, or move it to another frame, so the move has a single value at that time.',
      ),
    );
  }

  const imageSize = {
    width: asset.width ?? canvas.width,
    height: asset.height ?? canvas.height,
  };

  if (!asset.width || !asset.height) {
    issues.push(
      asWarning(
        'image-dimensions-unknown',
        `"${asset.name}" has no stored pixel dimensions.`,
        'Re-import the still so the framing preview and resolution checks are exact.',
      ),
    );
  }

  const clamped = keyframes.some((keyframe) => {
    const result = clampFocus(
      { x: keyframe.focusX, y: keyframe.focusY },
      canvas,
      imageSize,
      Math.min(Math.max(keyframe.zoom, MIN_ZOOM), MAX_ZOOM),
    );
    return result.clamped;
  });
  if (clamped) {
    issues.push(
      asWarning(
        'focus-clamped',
        'At least one keyframe points outside the safe area, so the camera is pulled back to the nearest edge.',
        'The frame stays covered but the shot drifts from the value you typed. Move the focus point inward.',
      ),
    );
  }

  if (!content.camera.clampToBounds) {
    issues.push(
      asWarning(
        'bounds-unlocked',
        'Safe bounds are switched off in this project file.',
        'The renderer still keeps the still covering the frame, so the setting has no visible effect.',
      ),
    );
  }

  const maxZoom = keyframes.reduce((peak, keyframe) => Math.max(peak, keyframe.zoom), MIN_ZOOM);
  if (asset.width && asset.width < canvas.width * maxZoom) {
    issues.push(
      asWarning(
        'resolution-low',
        `At ${maxZoom.toFixed(2)}× the still is shown ${Math.round(canvas.width * maxZoom)}px wide from a ${asset.width}px source, so it is upscaled.`,
        'Import a larger source, or lower the zoom to keep the picture sharp.',
      ),
    );
  }

  const bytes = asset.bytes ?? asset.dataUrl.length;
  if (bytes > MAX_EMBEDDED_BYTES) {
    issues.push(
      asWarning(
        'asset-large',
        `"${asset.name}" is embedded at ${(bytes / (1024 * 1024)).toFixed(1)} MB.`,
        'Large embedded stills slow down previews and exports. Re-import at a smaller size.',
      ),
    );
  }

  issues.push(...treatmentIssues(content.treatments));
  return issues;
}

export function treatmentIssues(treatments: PictureTreatments): PictureIssue[] {
  const issues: PictureIssue[] = [];
  TREATMENT_FIELDS.forEach((field) => {
    const value = treatments[field.id];
    if (!Number.isFinite(value)) {
      issues.push(
        asError(
          'treatment-invalid',
          `The ${field.label.toLowerCase()} treatment is not a number.`,
          'Set it back to 0 to switch the treatment off.',
        ),
      );
      return;
    }
    if (value < field.min || value > field.max) {
      issues.push(
        asWarning(
          'treatment-out-of-range',
          `The ${field.label.toLowerCase()} treatment is ${value}${field.suffix}, outside the ${field.min}–${field.max}${field.suffix} studio range.`,
          `The render clamps it to the range. Set the slider back inside ${field.min}–${field.max}${field.suffix}.`,
        ),
      );
    }
  });

  if (treatments.blur > 0 && treatments.blur >= 12 && treatments.filmGrain >= 70) {
    issues.push(
      asWarning(
        'treatments-heavy',
        'Heavy blur and grain are stacked on the same shot.',
        'The source stops being readable. Lighten one of the two treatments.',
      ),
    );
  }

  return issues;
}

export function pictureHasErrors(issues: PictureIssue[]): boolean {
  return issues.some((issue) => issue.severity === 'error');
}

export function pictureHasBlockingIssues(issues: PictureIssue[]): boolean {
  const blocking = new Set(['no-image', 'image-missing', 'image-data-missing']);
  return issues.some((issue) => issue.severity === 'error' && blocking.has(issue.code));
}
