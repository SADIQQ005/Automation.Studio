import type { VintageAnimation, VintageContent, VintageFocusBox, VintageSourceLabel, VintageText, VintageTvFrame, VintageWatermark } from '../types';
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
    tv: defaultVintageTvFrame(),
    focusBox: defaultVintageFocusBox(),
    sourceLabel: defaultVintageSourceLabel(),
    watermark: defaultVintageWatermark(),
  };
}

/** A rounded old-television window, about 88% of the frame height, with a thin cream-gold border. */
export function defaultVintageTvFrame(): VintageTvFrame {
  return {
    height: 0.88,
    ratio: 1.38,
    offsetX: 0,
    borderColor: '#C9B48A',
    borderWidth: 2,
    curvature: 0.5,
    transitionIn: 'flicker',
    transitionOut: 'roll',
  };
}

export function defaultVintageFocusBox(): VintageFocusBox {
  return { enabled: false, x: 0.1, y: 0.3, width: 0.2, height: 0.35, color: '#C9B48A', startFrame: 30, drawFrames: 14, endFrame: null };
}

export function defaultVintageSourceLabel(): VintageSourceLabel {
  return { text: '', startFrame: 12, holdFrames: 120 };
}

export function defaultVintageWatermark(): VintageWatermark {
  return { enabled: true, assetId: null, width: 0.06, opacity: 0.7 };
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
