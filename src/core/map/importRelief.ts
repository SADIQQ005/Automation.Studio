import type { AssetRef } from '../types';
import { ACCEPTED_PICTURE_TYPES, JPEG_QUALITY, MAX_PICTURE_BYTES, fileMimeType } from '../picture/importImage';

/** How large the embedded relief may be along its long edge. Larger stays sharper when zoomed in. */
export const RELIEF_SIZE_OPTIONS = [
  { value: '4096', label: '4096 px — small project file' },
  { value: '6144', label: '6144 px — balanced' },
  { value: '8192', label: '8192 px — sharpest zooms, large file' },
];

export const DEFAULT_RELIEF_LONG_EDGE = 6144;

export type ImportReliefResult =
  | { ok: true; asset: AssetRef; sourceWidth: number; sourceHeight: number; downscaled: boolean }
  | { ok: false; problem: string };

function slug(value: string): string {
  const base = value.toLowerCase().replace(/\.[^.]+$/, '');
  return base.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'relief';
}

/**
 * Embeds a world relief image for the map's relief style. Unlike a picture
 * still it is kept large (up to `maxLongEdge`) because the camera zooms into
 * it, and it is always stored as JPEG because relief has no transparency.
 */
export async function importReliefFile(file: File, maxLongEdge: number): Promise<ImportReliefResult> {
  const type = fileMimeType(file);
  if (!ACCEPTED_PICTURE_TYPES.includes(type)) {
    return { ok: false, problem: `${file.name} is ${type || 'an unknown type'}. Import a PNG or JPEG relief image.` };
  }
  if (file.size > MAX_PICTURE_BYTES * 4) {
    return {
      ok: false,
      problem: `${file.name} is ${(file.size / 1024 / 1024).toFixed(0)} MB. Reduce it below ${
        (MAX_PICTURE_BYTES * 4) / 1024 / 1024
      } MB first (a TIFF from Natural Earth can be exported as a JPEG at 8192 × 4096).`,
    };
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return { ok: false, problem: `${file.name} could not be decoded as an image.` };
  }
  const scale = Math.min(1, maxLongEdge / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  if (!context) {
    bitmap.close();
    return { ok: false, problem: 'This browser could not give the importer a 2D canvas context.' };
  }
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const sourceWidth = bitmap.width;
  const sourceHeight = bitmap.height;
  bitmap.close();
  const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  if (!dataUrl.startsWith('data:')) {
    return { ok: false, problem: `${file.name} could not be embedded into the project.` };
  }
  return {
    ok: true,
    asset: {
      id: `relief-${slug(file.name)}-${file.size.toString(36)}`,
      kind: 'image',
      name: file.name,
      relativePath: `embedded/${slug(file.name)}.jpg`,
      mimeType: 'image/jpeg',
      width: canvas.width,
      height: canvas.height,
      dataUrl,
      bytes: dataUrl.length,
    },
    sourceWidth,
    sourceHeight,
    downscaled: scale < 1,
  };
}
