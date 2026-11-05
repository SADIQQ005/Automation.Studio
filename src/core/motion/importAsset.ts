import type { AssetRef } from '../types';

/** Pictures for motion graphics are embedded at a size that stays sharp at full frame without bloating the project. */
export const MOTION_ASSET_LONG_EDGE = 1600;
export const MOTION_ASSET_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
};

export type ImportMotionAssetResult = { ok: true; asset: AssetRef } | { ok: false; problem: string };

const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48) || 'picture';

const readAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.readAsDataURL(file);
  });

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('decode failed'));
    image.src = src;
  });

/** Reads an image, icon or vector the user supplies and embeds it in the project. */
export async function importMotionAsset(file: File, longEdge = MOTION_ASSET_LONG_EDGE): Promise<ImportMotionAssetResult> {
  const extension = (/\.[a-z0-9]+$/i.exec(file.name)?.[0] ?? '').toLowerCase();
  const mimeType = MOTION_ASSET_TYPES[extension];
  if (!mimeType) return { ok: false, problem: `${file.name} is not a PNG, JPEG, WebP, GIF or SVG picture.` };
  if (file.size > 40 * 1024 * 1024) return { ok: false, problem: `${file.name} is over 40 MB.` };
  let original: string;
  try {
    original = await readAsDataUrl(file);
  } catch {
    return { ok: false, problem: `${file.name} could not be read.` };
  }
  let image: HTMLImageElement;
  try {
    image = await loadImage(original);
  } catch {
    return { ok: false, problem: `${file.name} could not be decoded as a picture.` };
  }
  const width = image.naturalWidth || 800;
  const height = image.naturalHeight || 600;
  const id = `asset-${slug(file.name)}-${Date.now().toString(36)}`;

  // Vectors stay vectors: sharp at any zoom, and small.
  if (mimeType === 'image/svg+xml' || mimeType === 'image/gif') {
    return {
      ok: true,
      asset: { id, kind: 'image', name: file.name, relativePath: `embedded/${slug(file.name)}${extension}`, mimeType, width, height, dataUrl: original, bytes: original.length },
    };
  }

  const scale = Math.min(1, longEdge / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d');
  if (!context) return { ok: false, problem: 'This browser could not give the importer a canvas.' };
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  // Keep transparency when the picture has any; otherwise JPEG keeps the project small.
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  let transparent = false;
  for (let index = 3; index < pixels.length; index += 4 * 97) {
    if (pixels[index] < 250) {
      transparent = true;
      break;
    }
  }
  const outType = transparent ? 'image/png' : 'image/jpeg';
  const dataUrl = transparent ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.9);
  return {
    ok: true,
    asset: {
      id,
      kind: 'image',
      name: file.name,
      relativePath: `embedded/${slug(file.name)}.${transparent ? 'png' : 'jpg'}`,
      mimeType: outType,
      width: canvas.width,
      height: canvas.height,
      dataUrl,
      bytes: dataUrl.length,
    },
  };
}

/** Cleans a screenshot in the browser and returns it as a PNG data URL. */
export async function processImageData(
  src: string,
  process: (data: Uint8ClampedArray, width: number, height: number) => void,
  maxEdge = 2400,
): Promise<{ dataUrl: string; width: number; height: number }> {
  const image = await loadImage(src);
  const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No canvas');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
  process(imageData.data, canvas.width, canvas.height);
  context.putImageData(imageData, 0, 0);
  return { dataUrl: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height };
}
