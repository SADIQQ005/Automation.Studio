import type { AssetRef, CanvasSettings, MatchCutContent, MatchCutShot } from '../types';
import { mediaUrl } from '../vintage/media';
import { cutWindow } from './transition';
import { customMatches } from './words';

export interface MatchCutIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  hint?: string;
}

export function shotAsset(shot: MatchCutShot, assets: AssetRef[]): AssetRef | null {
  if (!shot.assetId) return null;
  return assets.find((asset) => asset.id === shot.assetId) ?? null;
}

export function validateMatchCut(input: { content: MatchCutContent; canvas: CanvasSettings; assets: AssetRef[] }): MatchCutIssue[] {
  const { content, canvas, assets } = input;
  const issues: MatchCutIssue[] = [];
  const clip = canvas.durationInFrames / canvas.fps;

  if (content.mode === 'words') {
    const { words } = content;
    if (words.word.trim() === '') {
      issues.push({ severity: 'error', code: 'word-empty', message: 'Type the word that stays in the middle.' });
    }
    if (words.source === 'custom' && words.word.trim() !== '' && customMatches(words).length === 0) {
      issues.push({
        severity: 'warning',
        code: 'word-not-in-text',
        message: `None of your text contains “${words.word.trim()}”, so text written for the word is used instead.`,
        hint: 'Paste sentences or headlines that use the word.',
      });
    }
    if (words.sequenceSeconds > clip) {
      issues.push({
        severity: 'warning',
        code: 'sequence-long',
        message: `The cuts run for ${words.sequenceSeconds.toFixed(2)}s but the clip is ${clip.toFixed(2)}s, so the last cards never show.`,
        hint: 'Shorten the sequence or lengthen the clip.',
      });
    }
    return issues;
  }

  (['A', 'B'] as const).forEach((side) => {
    const shot = side === 'A' ? content.shotA : content.shotB;
    const name = side === 'A' ? 'The first shot' : 'The second shot';
    if (!shot.assetId) {
      issues.push({ severity: 'warning', code: `shot-${side}-empty`, message: `${name} is empty.`, hint: 'Import a picture or a video for it. A placeholder stands in until then.' });
      return;
    }
    const asset = shotAsset(shot, assets);
    if (!asset) {
      issues.push({ severity: 'error', code: `shot-${side}-missing`, message: `${name} points to a file that is not in the project.`, hint: 'Import it again.' });
      return;
    }
    if (shot.kind === 'image' && !asset.dataUrl) {
      issues.push({ severity: 'error', code: `shot-${side}-pixels`, message: `${name} (${asset.name}) has no embedded pixels.`, hint: 'Import it again.' });
    }
    if (shot.kind === 'video' && !mediaUrl(asset.relativePath)) {
      issues.push({ severity: 'error', code: `shot-${side}-video`, message: `${name} (${asset.name}) is not in this project’s media folder.`, hint: 'Import the video again.' });
    }
  });

  const win = cutWindow(content);
  if (content.transition.cutAt <= 0 || content.transition.cutAt >= clip) {
    issues.push({
      severity: 'error',
      code: 'cut-outside',
      message: `The cut is set at ${content.transition.cutAt.toFixed(2)}s, outside this ${clip.toFixed(2)}s clip.`,
      hint: 'Move the cut inside the clip or lengthen the clip.',
    });
  } else if (win.start < 0 || win.end > clip) {
    issues.push({
      severity: 'warning',
      code: 'move-clipped',
      message: `The move runs from ${win.start.toFixed(2)}s to ${win.end.toFixed(2)}s, past the edge of the clip, so part of it is cut off.`,
      hint: 'Shorten the move, move the cut, or lengthen the clip.',
    });
  }
  return issues;
}
