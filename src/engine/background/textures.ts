import type { BackgroundTexture, MovingTextureStyle } from '../../core/types';
import dottedMotion from '../../assets/textures/dotted-motion.jpeg';
import dustPaper from '../../assets/textures/dust-paper.jpg';
import paperSheet from '../../assets/textures/paper-sheet.jpeg';

export type TextureBlend = 'normal' | 'multiply' | 'screen' | 'overlay' | 'soft-light';

export interface BackgroundTextureOption {
  value: BackgroundTexture;
  label: string;
  description: string;
}

/**
 * The procedural textures are generated frame by frame, so they cost nothing
 * to ship. The image textures below are photographs of real material and are
 * bundled with the app.
 */
export const BACKGROUND_TEXTURE_OPTIONS: BackgroundTextureOption[] = [
  { value: 'film', label: 'Film grain', description: 'Fine documentary grain with soft mottling.' },
  { value: 'paper', label: 'Paper', description: 'Laid paper with visible fibres.' },
  { value: 'canvas', label: 'Canvas', description: 'Woven canvas with crossed threads.' },
  { value: 'grunge', label: 'Grunge', description: 'Heavy blotchy weathering.' },
  { value: 'speckle', label: 'Dust', description: 'Scattered dust specks over a light ground.' },
  {
    value: 'dust-paper',
    label: 'Dust paper',
    description: 'Photographed dust and fibre lifted from a printed sheet.',
  },
  {
    value: 'paper-sheet',
    label: 'Paper sheet',
    description: 'A scanned sheet of paper with soft mottling and deckle tone.',
  },
];

export interface ImageTextureSpec {
  id: BackgroundTexture;
  label: string;
  description: string;
  src: string;
  blend: TextureBlend;
  /** How much of the texture amount this texture actually uses. */
  weight: number;
}

export const IMAGE_TEXTURES: Partial<Record<BackgroundTexture, ImageTextureSpec>> = {
  'dust-paper': {
    id: 'dust-paper',
    label: 'Dust paper',
    description: 'Photographed dust and fibre lifted from a printed sheet.',
    src: dustPaper,
    blend: 'multiply',
    weight: 0.25,
  },
  'paper-sheet': {
    id: 'paper-sheet',
    label: 'Paper sheet',
    description: 'A scanned sheet of paper with soft mottling and deckle tone.',
    src: paperSheet,
    blend: 'multiply',
    weight: 0.5,
  },
};

export interface MovingTextureSpec {
  id: MovingTextureStyle;
  label: string;
  description: string;
  src: string;
  blend: TextureBlend;
  /** How much larger than the frame the texture is drawn, so it can drift. */
  scale: number;
  /** How far the texture drifts sideways for every unit it drifts downwards. */
  drift: number;
}

export const MOVING_TEXTURES: Record<MovingTextureStyle, MovingTextureSpec> = {
  'dotted-motion': {
    id: 'dotted-motion',
    label: 'Dotted drift',
    description: 'A dotted grid that slides slowly across the frame behind the page.',
    src: dottedMotion,
    blend: 'multiply',
    scale: 1.2,
    drift: 0.4,
  },
};

export const MOVING_TEXTURE_OPTIONS = Object.values(MOVING_TEXTURES).map((spec) => ({
  value: spec.id,
  label: spec.label,
  description: spec.description,
}));

export function imageTextureFor(style: BackgroundTexture): ImageTextureSpec | null {
  return IMAGE_TEXTURES[style] ?? null;
}

export function movingTextureFor(style: MovingTextureStyle): MovingTextureSpec {
  return MOVING_TEXTURES[style] ?? MOVING_TEXTURES['dotted-motion'];
}
