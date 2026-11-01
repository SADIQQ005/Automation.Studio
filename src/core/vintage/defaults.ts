import type { VintageAnimation, VintageContent, VintageText } from '../types';
import { defaultVintageLook } from './presets';

export function defaultVintageContent(): VintageContent {
  return {
    sourceKind: 'image',
    assetId: null,
    fit: 'cover',
    aspect: '4:3',
    trimStart: 0,
    videoDuration: null,
    playbackRate: 1,
    keepAudio: true,
    volume: 1,
    zoomStart: 1,
    zoomEnd: 1.08,
    focusX: 0.5,
    focusY: 0.5,
    fillBehind: 'black',
    look: defaultVintageLook(),
    text: defaultVintageText(),
  };
}

export function defaultVintageText(): VintageText {
  return {
    show: true,
    text: 'The Marginal Mind',
    subtext: 'presents',
    position: 'top',
    font: 'serif',
    size: 58,
    subSize: 30,
    color: '#EDE6D6',
    letterSpacing: 0.18,
    uppercase: true,
    frame: 'lines',
    backing: 'shade',
    backingOpacity: 0.6,
    margin: 70,
    onFilm: true,
    startFrame: 6,
    fadeFrames: 14,
    endFrame: null,
  };
}

export function defaultVintageAnimation(): VintageAnimation {
  return { fadeInFrames: 12, fadeOutFrames: 12 };
}

export const VINTAGE_PLAYBACK_MIN = 0.25;
export const VINTAGE_PLAYBACK_MAX = 4;
