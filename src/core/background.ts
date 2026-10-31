import type { BackgroundSettings } from './types';

/**
 * Whether the moving background should be drawn.
 *
 * The setting is deliberately optional so each composition can pick its own
 * default: articles drift behind the page unless the editor turns it off,
 * and every other composition stays still unless it is asked for.
 */
export function movingTextureEnabled(settings: BackgroundSettings, fallback = false): boolean {
  return settings.movingTexture ?? fallback;
}
