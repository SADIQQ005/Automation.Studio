import type { AssetRef, CanvasSettings } from '../types';

export const MAX_PICTURE_BYTES = 40 * 1024 * 1024;
export const EMBED_LONG_EDGE_FACTOR = 1.5;
export const JPEG_QUALITY = 0.9;

export const ACCEPTED_PICTURE_TYPES = ['image/png', 'image/jpeg'];

export interface ImportedPicture {
  asset: AssetRef;
  sourceWidth: number;
  sourceHeight: number;
  downscaled: boolean;
}

export type ImportPictureResult =
  | { ok: true; result: ImportedPicture }
  | { ok: false; problem: string };

function slug(value: string): string {
  const base = value.toLowerCase().replace(/\.[^.]+$/, '');
  return base.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'still';
}

const EXTENSION_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.pdf': 'application/pdf',
};

export function fileMimeType(file: File): string {
  if (file.type !== '') return file.type;
  const match = /\.[a-z0-9]+$/i.exec(file.name);
  if (match === null) return '';
  return EXTENSION_TYPES[match[0].toLowerCase()] ?? '';
}

async function decode(file: File): Promise<HTMLCanvasElement | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const source = document.createElement('canvas');
    source.width = bitmap.width;
    source.height = bitmap.height;
    const context = source.getContext('2d');
    if (!context) {
      bitmap.close();
      return null;
    }
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    return source;
  } catch {
    return null;
  }
}

function hasAlpha(canvas: HTMLCanvasElement): boolean {
  const context = canvas.getContext('2d');
  if (!context) return false;
  const { width, height } = canvas;
  const data = context.getImageData(0, 0, width, height).data;
  const step = Math.max(1, Math.floor((width * height) / 20000)) * 4;
  for (let index = 3; index < data.length; index += step) {
    if (data[index] < 250) return true;
  }
  return false;
}

export async function importPictureFile(
  file: File,
  canvas: CanvasSettings,
): Promise<ImportPictureResult> {
  const fileType = fileMimeType(file);
  if (!ACCEPTED_PICTURE_TYPES.includes(fileType)) {
    return {
      ok: false,
      problem: `${file.name} is ${fileType || file.type || 'an unknown type'}. Import PNG or JPEG stills.`,
    };
  }
  if (file.size > MAX_PICTURE_BYTES) {
    return {
      ok: false,
      problem: `${file.name} is ${(file.size / 1024 / 1024).toFixed(1)} MB. Imports are limited to ${
        MAX_PICTURE_BYTES / 1024 / 1024
      } MB so the project file stays workable.`,
    };
  }

  const sourceCanvas = await decode(file);
  if (sourceCanvas === null) {
    return {
      ok: false,
      problem: `${file.name} could not be decoded as an image. The file may be corrupt, truncated, or not actually a PNG or JPEG.`,
    };
  }
  const maxLongEdge = Math.round(
    Math.max(canvas.width, canvas.height) * EMBED_LONG_EDGE_FACTOR,
  );
  const longEdge = Math.max(sourceCanvas.width, sourceCanvas.height);
  const scale = longEdge > maxLongEdge ? maxLongEdge / longEdge : 1;

  const output = document.createElement('canvas');
  output.width = Math.max(1, Math.round(sourceCanvas.width * scale));
  output.height = Math.max(1, Math.round(sourceCanvas.height * scale));
  const context = output.getContext('2d');
  if (!context) {
    return { ok: false, problem: 'This browser could not give the importer a 2D canvas context.' };
  }
  context.imageSmoothingQuality = 'high';
  context.drawImage(sourceCanvas, 0, 0, output.width, output.height);

  const keepAlpha = fileType === 'image/png' && hasAlpha(output);
  const mimeType = keepAlpha ? 'image/png' : 'image/jpeg';
  const dataUrl = keepAlpha
    ? output.toDataURL('image/png')
    : output.toDataURL('image/jpeg', JPEG_QUALITY);

  if (!dataUrl.startsWith('data:')) {
    return { ok: false, problem: `${file.name} could not be embedded into the project.` };
  }

  const asset: AssetRef = {
    id: `pic-${slug(file.name)}-${file.size.toString(36)}`,
    kind: 'image',
    name: file.name,
    relativePath: `embedded/${slug(file.name)}.${keepAlpha ? 'png' : 'jpg'}`,
    mimeType,
    width: output.width,
    height: output.height,
    dataUrl,
    bytes: dataUrl.length,
  };

  return {
    ok: true,
    result: {
      asset,
      sourceWidth: sourceCanvas.width,
      sourceHeight: sourceCanvas.height,
      downscaled: scale < 1,
    },
  };
}
