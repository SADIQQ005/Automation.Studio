import type { AssetRef, CanvasSettings, VintageAnimation, VintageContent } from '../types';
import { mediaUrl } from './media';

export interface VintageIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  hint?: string;
}

export interface VintageValidationInput {
  content: VintageContent;
  animation: VintageAnimation;
  canvas: CanvasSettings;
  assets: AssetRef[];
}

const asError = (code: string, message: string, hint?: string): VintageIssue => ({ severity: 'error', code, message, hint });
const asWarning = (code: string, message: string, hint?: string): VintageIssue => ({ severity: 'warning', code, message, hint });

export function vintageAsset(content: VintageContent, assets: AssetRef[]): AssetRef | null {
  if (!content.assetId) return null;
  return assets.find((asset) => asset.id === content.assetId) ?? null;
}

/** How many composition frames of the source video are available after the trim. */
export function vintageVideoFrames(content: VintageContent, fps: number): number | null {
  if (content.sourceKind !== 'video' || !content.videoDuration) return null;
  const seconds = Math.max(0, content.videoDuration - content.trimStart) / Math.max(0.01, content.playbackRate);
  return Math.max(1, Math.floor(seconds * fps));
}

export function validateVintage(input: VintageValidationInput): VintageIssue[] {
  const { content, animation, canvas, assets } = input;
  const issues: VintageIssue[] = [];
  const asset = vintageAsset(content, assets);
  const noun = content.sourceKind === 'video' ? 'video' : 'image';

  if (!content.assetId) {
    issues.push(
      asError(
        'no-source',
        `No ${noun} has been imported yet.`,
        content.sourceKind === 'video'
          ? 'Import an MP4, MOV or WebM. It is copied into this project’s media folder.'
          : 'Import a PNG or JPEG. It is embedded into the project so exports stay repeatable.',
      ),
    );
    return issues;
  }
  if (!asset) {
    issues.push(asError('source-missing', `The ${noun} this clip points to is not in the project.`, `Import the ${noun} again.`));
    return issues;
  }
  if (content.sourceKind === 'image' && !asset.dataUrl) {
    issues.push(asError('image-data-missing', `The image ${asset.name} is referenced but its pixels are not embedded.`, 'Import it again.'));
  }
  if (content.sourceKind === 'video') {
    if (asset.kind !== 'video' || !mediaUrl(asset.relativePath)) {
      issues.push(
        asError('video-path', `The video ${asset.name} is not stored in this project’s media folder.`, 'Import the video again from this editor.'),
      );
    }
    const frames = vintageVideoFrames(content, canvas.fps);
    if (content.videoDuration !== null && content.trimStart >= content.videoDuration) {
      issues.push(asError('trim-past-end', `The clip starts at ${content.trimStart.toFixed(2)}s, but the video is only ${content.videoDuration.toFixed(2)}s long.`));
    } else if (frames !== null && frames < canvas.durationInFrames) {
      issues.push(
        asWarning(
          'video-shorter',
          `After the trim the video runs ${(frames / canvas.fps).toFixed(2)}s, shorter than the ${(canvas.durationInFrames / canvas.fps).toFixed(2)}s clip; the last picture holds until the end.`,
          'Shorten the clip, trim less, or slow the playback down.',
        ),
      );
    }
  }
  if (content.sourceKind === 'image' && asset.kind === 'video') {
    issues.push(asError('wrong-kind', 'The clip is set to an image but points to a video. Import an image.'));
  }
  if (animation.fadeInFrames + animation.fadeOutFrames > canvas.durationInFrames) {
    issues.push(
      asWarning(
        'fades-overlap',
        `The fade in (${animation.fadeInFrames}) and fade out (${animation.fadeOutFrames}) add up to more than the ${canvas.durationInFrames}-frame clip, so it never reaches full brightness.`,
      ),
    );
  }
  if (content.look.filmRate > 0 && content.look.filmRate >= canvas.fps) {
    issues.push(asWarning('film-rate', `A film rate of ${content.look.filmRate} fps is not below the ${canvas.fps} fps output, so there is no judder.`));
  }
  return issues;
}
