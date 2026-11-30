/**
 * Text widths for label plates. Measured with a canvas when the page has one
 * (the preview and the render both do), so a plate hugs its words in whatever
 * font the machine draws; an estimate otherwise.
 */
let context: CanvasRenderingContext2D | null | undefined;
const cache = new Map<string, number>();

export function measureText(text: string, size: number, weight: number, family: string, letterSpacingEm = 0): number {
  // Widths grow in step with the size, so each text is measured once at 100px and scaled: a label whose
  // size follows the camera (a country name growing as the map zooms in) then costs nothing per frame.
  const key = `${text}|${weight}|${family}`;
  let base = cache.get(key);
  if (base === undefined) {
    if (context === undefined) {
      context = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
    }
    if (context) {
      context.font = `${weight} 100px ${family}`;
      base = context.measureText(text).width;
    } else {
      base = text.length * 100 * 0.62;
    }
    cache.set(key, base);
  }
  return (base * size) / 100 + Math.max(0, text.length - 1) * letterSpacingEm * size;
}

/** Narrow bold capitals for plates and badge labels: DIN Condensed on a Mac, then the usual condensed faces, then Inter. */
export const PLATE_FONT_STACK =
  '"DIN Condensed", "Oswald", "Bebas Neue", "Roboto Condensed", "Arial Narrow", "Inter Variable", Inter, sans-serif';
