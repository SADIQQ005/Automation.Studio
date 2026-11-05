/**
 * Text widths for label plates. Measured with a canvas when the page has one
 * (the preview and the render both do), so a plate hugs its words in whatever
 * font the machine draws; an estimate otherwise.
 */
let context: CanvasRenderingContext2D | null | undefined;
const cache = new Map<string, number>();

export function measureText(text: string, size: number, weight: number, family: string, letterSpacingEm = 0): number {
  const key = `${text}|${size}|${weight}|${family}|${letterSpacingEm}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  if (context === undefined) {
    context = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
  }
  let width: number;
  if (context) {
    context.font = `${weight} ${size}px ${family}`;
    width = context.measureText(text).width;
  } else {
    width = text.length * size * 0.62;
  }
  width += Math.max(0, text.length - 1) * letterSpacingEm * size;
  cache.set(key, width);
  return width;
}

/** Narrow bold capitals for plates and badge labels: DIN Condensed on a Mac, then the usual condensed faces, then Inter. */
export const PLATE_FONT_STACK =
  '"DIN Condensed", "Oswald", "Bebas Neue", "Roboto Condensed", "Arial Narrow", "Inter Variable", Inter, sans-serif';
