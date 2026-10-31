import type {
  AnnotationShape,
  ArticleAnimation,
  ArticleContent,
  AssetRef,
  CanvasSettings,
  KeyframeTiming,
} from '../types';
import { MAX_ZOOM, MIN_ZOOM, cameraKeyframes, clampFocus } from '../picture/camera';
import { ANNOTATION_MIN_POINTS } from './annotations';

export interface ArticleIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  hint?: string;
}

export interface ArticleValidationInput {
  content: ArticleContent;
  animation: ArticleAnimation;
  canvas: CanvasSettings;
  assets: AssetRef[];
}

const error = (code: string, message: string, hint?: string): ArticleIssue => ({
  severity: 'error',
  code,
  message,
  hint,
});

const warning = (code: string, message: string, hint?: string): ArticleIssue => ({
  severity: 'warning',
  code,
  message,
  hint,
});

const MAX_EMBEDDED_BYTES = 12 * 1024 * 1024;
const BLOCKING_CODES = new Set([
  'no-image',
  'image-missing',
  'image-data-missing',
  'no-text',
]);

export function articleAsset(content: ArticleContent, assets: AssetRef[]): AssetRef | null {
  if (!content.assetId) return null;
  return assets.find((asset) => asset.id === content.assetId) ?? null;
}

export function validateTiming(
  timing: KeyframeTiming,
  canvas: CanvasSettings,
  index: number,
): ArticleIssue[] {
  const issues: ArticleIssue[] = [];
  const end = timing.startFrame + timing.durationInFrames;
  if (timing.startFrame < 0 || end > canvas.durationInFrames) {
    issues.push(
      error(
        'annotation-timing-range',
        `Annotation ${index + 1} runs from frame ${timing.startFrame} to ${end}, outside 0–${canvas.durationInFrames}.`,
        'Move its start or shorten its duration to fit the composition.',
      ),
    );
  }
  if (timing.durationInFrames <= 0) {
    issues.push(
      error(
        'annotation-duration',
        `Annotation ${index + 1} must draw for at least one frame.`,
        'Increase the draw duration in the annotation panel.',
      ),
    );
  }
  if (timing.startFrame < 0) {
    issues.push(
      error(
        'annotation-start-negative',
        `Annotation ${index + 1} starts before the composition.`,
        'Set the start frame to 0 or later.',
      ),
    );
  }
  return issues;
}

export function validateAnnotations(input: ArticleValidationInput): ArticleIssue[] {
  const { content, canvas } = input;
  const issues: ArticleIssue[] = [];
  const annotations = content.annotations;

  if (annotations.length > 32) {
    issues.push(
      warning(
        'annotations-many',
        `${annotations.length} annotations are stacked on this clip.`,
        'Previews and exports stay correct, but fewer marks keep the timeline readable.',
      ),
    );
  }

  const idCounts = new Map<string, number>();
  annotations.forEach((annotation, index) => {
    const label = `Annotation ${index + 1}`;
    idCounts.set(annotation.id, (idCounts.get(annotation.id) ?? 0) + 1);
    issues.push(...validateTiming(annotation.timing, canvas, index));

    if (annotation.points.length < ANNOTATION_MIN_POINTS) {
      issues.push(
        error(
          'annotation-points',
          `${label} needs at least ${ANNOTATION_MIN_POINTS} points to be drawn as a ${annotation.kind}.`,
          'Redraw the shape, or delete it and add it again.',
        ),
      );
    }

    annotation.points.forEach((point, pointIndex) => {
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
        issues.push(
          error(
            'annotation-point-invalid',
            `${label} has an invalid coordinate at point ${pointIndex + 1}.`,
            'Redraw the shape so its points sit on the document.',
          ),
        );
      } else if (point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) {
        issues.push(
          warning(
            'annotation-point-clamped',
            `${label} has a point outside the 0–1 document space.`,
            'Points are clamped while drawing, but keeping them on the page makes the maths easier to follow.',
          ),
        );
      }
    });

    if (annotation.kind === 'highlight' && annotation.style.opacity < 0.25) {
      issues.push(
        warning(
          'highlight-faint',
          `${label} is drawn at ${Math.round(annotation.style.opacity * 100)}% opacity and may be hard to see over the page.`,
          'Raise the opacity above 25% so the band reads as a deliberate mark.',
        ),
      );
    }

    if (annotation.timing.durationInFrames < 6) {
      issues.push(
        warning(
          'annotation-fast',
          `${label} draws in ${annotation.timing.durationInFrames} frames, which is barely readable at 30 fps.`,
          'Give a drawn mark at least 8–12 frames so the stroke is visible.',
        ),
      );
    }
  });

  idCounts.forEach((count, id) => {
    if (count > 1) {
      issues.push(
        error(
          'annotation-id-duplicate',
          `Two annotations share the id "${id}".`,
          'Delete one of them; both point at the same shape and edits would be ambiguous.',
        ),
      );
    }
  });

  return issues;
}

function cameraKeyframeIssues(
  keyframes: ReturnType<typeof cameraKeyframes>,
  canvas: CanvasSettings,
): ArticleIssue[] {
  const issues: ArticleIssue[] = [];
  keyframes.forEach((keyframe, index) => {
    if (keyframe.frame < 0 || keyframe.frame > canvas.durationInFrames) {
      issues.push(
        error(
          'keyframe-range',
          `Keyframe ${index + 1} sits at frame ${Math.round(keyframe.frame)}, outside the 0–${canvas.durationInFrames} composition.`,
          'Move the keyframe inside the clip or extend the composition duration.',
        ),
      );
    }
    if (keyframe.zoom < MIN_ZOOM) {
      issues.push(
        error(
          'zoom-too-low',
          `Keyframe ${index + 1} uses ${keyframe.zoom.toFixed(2)}× zoom, which is smaller than the frame and would show blank edges.`,
          `Camera zoom cannot go below ${MIN_ZOOM.toFixed(2)}×; the page always covers the frame.`,
        ),
      );
    }
    if (keyframe.zoom > MAX_ZOOM) {
      issues.push(
        warning(
          'zoom-too-high',
          `Keyframe ${index + 1} zooms to ${keyframe.zoom.toFixed(2)}×, past the ${MAX_ZOOM}× studio limit.`,
          `The render will cap the zoom at ${MAX_ZOOM}×.`,
        ),
      );
    }
  });
  return issues;
}

function cameraShapeIssues(camera: ArticleContent['camera']): ArticleIssue[] {
  const ordered = [camera.start, ...camera.intermediates, camera.end];
  const frames = ordered.map((keyframe) => keyframe.frame);
  const sorted = [...frames].sort((a, b) => a - b);
  const issues: ArticleIssue[] = [];
  if (frames.some((frame, index) => frame !== sorted[index])) {
    issues.push(
      warning(
        'keyframe-order',
        'The camera keyframes are not listed in ascending frame order.',
        'The render sorts them by frame, so the move stays the same, but reordering keeps the timeline readable.',
      ),
    );
  }
  if (new Set(frames).size !== frames.length) {
    issues.push(
      warning(
        'keyframe-duplicate',
        'Two camera keyframes share the same frame number.',
        'Delete one of them, or move it to another frame, so the move has a single value at that time.',
      ),
    );
  }
  return issues;
}

function animationIssues(animation: ArticleAnimation, canvas: CanvasSettings): ArticleIssue[] {
  const issues: ArticleIssue[] = [];
  const { startFrame, durationInFrames, holdFrames } = animation;
  if (startFrame < 0 || startFrame >= canvas.durationInFrames) {
    issues.push(
      error(
        'animation-start',
        `The camera move starts at frame ${startFrame}, outside the 0–${canvas.durationInFrames} composition.`,
        'Set the start frame inside the clip.',
      ),
    );
  }
  if (durationInFrames <= 0) {
    issues.push(
      error(
        'animation-duration',
        'The camera move has no duration.',
        'Give the move at least a few frames, or switch the preset off.',
      ),
    );
  }
  const end = startFrame + durationInFrames;
  if (durationInFrames > 0 && end > canvas.durationInFrames) {
    issues.push(
      error(
        'animation-window',
        `The camera move runs from frame ${startFrame} to ${end}, past the ${canvas.durationInFrames}-frame composition.`,
        'Shorten the move, move it earlier, or extend the composition length.',
      ),
    );
  }
  if (holdFrames < 0) {
    issues.push(
      error(
        'animation-hold-negative',
        `The hold after the move is ${holdFrames} frames.`,
        'Set the hold to 0 or more.',
      ),
    );
  }
  if (holdFrames > 0 && end + holdFrames > canvas.durationInFrames) {
    issues.push(
      warning(
        'animation-hold-clipped',
        `The ${holdFrames}-frame hold runs past the end of the clip and will be cut short.`,
        'Shorten the hold or the move so the ending is intentional.',
      ),
    );
  }
  return issues;
}

export function validateArticle(input: ArticleValidationInput): ArticleIssue[] {
  const { content, animation, canvas, assets } = input;
  const issues: ArticleIssue[] = [];

  if (content.layoutMode === 're-typeset') {
    if (!content.sourceText.trim()) {
      issues.push(
        error(
          'no-text',
          'No text has been pasted for this re-typeset page yet.',
          'Paste the source text exactly as written, or switch back to the source image.',
        ),
      );
      return issues;
    }
    issues.push(...cameraKeyframeIssues(cameraKeyframes(content.camera), canvas));
    issues.push(...cameraShapeIssues(content.camera));
    issues.push(...validateAnnotations(input));
    issues.push(...animationIssues(animation, canvas));
    return issues;
  }

  const asset = articleAsset(content, assets);
  if (!content.assetId) {
    issues.push(
      error(
        'no-image',
        'No document page has been imported for this clip yet.',
        'Import a PNG or JPEG page, or a PDF page. It is embedded into the project so exports stay repeatable.',
      ),
    );
    return issues;
  }
  if (!asset) {
    issues.push(
      error(
        'image-missing',
        `This project references asset "${content.assetId}" but it is not in the asset list.`,
        'Import the page again to rebuild the asset entry.',
      ),
    );
    return issues;
  }
  if (!asset.dataUrl) {
    issues.push(
      error(
        'image-data-missing',
        `"${asset.name}" has no embedded page data.`,
        'Re-import the page so its pixels are stored inside the project.',
      ),
    );
    return issues;
  }

  const imageSize = {
    width: asset.width ?? canvas.width,
    height: asset.height ?? canvas.height,
  };

  if (!asset.width || !asset.height) {
    issues.push(
      warning(
        'image-dimensions-unknown',
        `"${asset.name}" has no stored pixel dimensions.`,
        'Re-import the page so the framing preview and resolution checks are exact.',
      ),
    );
  }

  const keyframes = cameraKeyframes(content.camera);
  issues.push(...cameraKeyframeIssues(keyframes, canvas));
  issues.push(...cameraShapeIssues(content.camera));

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
      warning(
        'focus-clamped',
        'At least one camera keyframe points outside the safe area, so the camera is pulled back to the nearest edge.',
        'The page stays covering the frame, but the shot drifts from the value you typed. Move the focus point inward.',
      ),
    );
  }

  if (!content.camera.clampToBounds) {
    issues.push(
      warning(
        'bounds-unlocked',
        'Safe bounds are switched off in this project file.',
        'The renderer still keeps the page covering the frame, so the setting has no visible effect.',
      ),
    );
  }

  const maxZoom = keyframes.reduce((peak, keyframe) => Math.max(peak, keyframe.zoom), MIN_ZOOM);
  if (asset.width && asset.width < canvas.width * maxZoom) {
    issues.push(
      warning(
        'resolution-low',
        `At ${maxZoom.toFixed(2)}× the page is shown ${Math.round(canvas.width * maxZoom)}px wide from a ${asset.width}px source, so it is upscaled.`,
        'Import a higher-resolution page, or lower the zoom to keep the page sharp.',
      ),
    );
  }

  const bytes = asset.bytes ?? asset.dataUrl.length;
  if (bytes > MAX_EMBEDDED_BYTES) {
    issues.push(
      warning(
        'asset-large',
        `"${asset.name}" is embedded at ${(bytes / (1024 * 1024)).toFixed(1)} MB.`,
        'Large embedded pages slow down previews and exports. Re-import at a smaller size.',
      ),
    );
  }

  issues.push(...validateAnnotations(input));
  issues.push(...animationIssues(animation, canvas));
  return issues;
}

export function articleHasErrors(issues: ArticleIssue[]): boolean {
  return issues.some((issue) => issue.severity === 'error');
}

export function articleHasBlockingIssues(issues: ArticleIssue[]): boolean {
  return issues.some((issue) => issue.severity === 'error' && BLOCKING_CODES.has(issue.code));
}
