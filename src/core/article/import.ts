import type { AssetRef, CanvasSettings } from '../types';
import {
  EMBED_LONG_EDGE_FACTOR,
  JPEG_QUALITY,
  MAX_PICTURE_BYTES,
  fileMimeType,
} from '../picture/importImage';

export const MAX_DOCUMENT_BYTES = MAX_PICTURE_BYTES;
export { EMBED_LONG_EDGE_FACTOR };

export const ACCEPTED_DOCUMENT_TYPES = ['image/png', 'image/jpeg', 'application/pdf'];

export interface ImportedDocument {
  asset: AssetRef;
  sourceWidth: number;
  sourceHeight: number;
  downscaled: boolean;
  pageCount: number;
  pageNumber: number;
}

export type ImportDocumentResult =
  | { ok: true; result: ImportedDocument }
  | { ok: false; problem: string };

export type InspectPdfResult =
  | { ok: true; pageCount: number }
  | { ok: false; problem: string };

function slug(value: string): string {
  const base = value.toLowerCase().replace(/\.[^.]+$/, '');
  return base.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'page';
}

async function decodeImage(file: File): Promise<HTMLCanvasElement | null> {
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

async function embedImageFile(file: File, canvas: CanvasSettings): Promise<ImportDocumentResult> {
  const sourceCanvas = await decodeImage(file);
  if (sourceCanvas === null) {
    return {
      ok: false,
      problem: `${file.name} could not be decoded as an image. The file may be corrupt, truncated, or not actually a PNG or JPEG.`,
    };
  }
  const maxLongEdge = Math.round(Math.max(canvas.width, canvas.height) * EMBED_LONG_EDGE_FACTOR);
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

  const keepAlpha = fileMimeType(file) === 'image/png' && hasAlpha(output);
  const dataUrl = keepAlpha
    ? output.toDataURL('image/png')
    : output.toDataURL('image/jpeg', JPEG_QUALITY);
  if (!dataUrl.startsWith('data:')) {
    return { ok: false, problem: `${file.name} could not be embedded into the project.` };
  }

  const asset: AssetRef = {
    id: `doc-${slug(file.name)}-${file.size.toString(36)}`,
    kind: 'document',
    name: file.name,
    relativePath: `embedded/${slug(file.name)}.${keepAlpha ? 'png' : 'jpg'}`,
    mimeType: keepAlpha ? 'image/png' : 'image/jpeg',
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
      pageCount: 1,
      pageNumber: 1,
    },
  };
}

async function loadPdfjs() {
  const pdfjs = await import('pdfjs-dist');
  if (!pdfjs.GlobalWorkerOptions.workerPort) {
    const { default: PdfWorker } = await import('pdfjs-dist/build/pdf.worker.min.mjs?worker');
    pdfjs.GlobalWorkerOptions.workerPort = new PdfWorker();
  }
  return pdfjs;
}

function pdfProblem(file: File, error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  const message = error instanceof Error ? error.message : String(error);
  if (name === 'PasswordException') {
    return `${file.name} is password protected. Remove the password or export the page as an image first.`;
  }
  if (name === 'InvalidPDFException') {
    return `${file.name} is not a readable PDF. The file may be incomplete or corrupt.`;
  }
  return `${file.name} could not be converted: ${message}`;
}

export async function inspectPdf(file: File): Promise<InspectPdfResult> {
  if (fileMimeType(file) !== 'application/pdf') {
    return { ok: false, problem: `${file.name} is not a PDF.` };
  }
  try {
    const pdfjs = await loadPdfjs();
    const bytes = new Uint8Array(await file.arrayBuffer());
    const pdfDocument = await pdfjs.getDocument({ data: bytes }).promise;
    const pageCount = pdfDocument.numPages;
    await pdfDocument.destroy();
    return { ok: true, pageCount };
  } catch (error) {
    return { ok: false, problem: pdfProblem(file, error) };
  }
}

export async function importPdfPage(
  file: File,
  canvas: CanvasSettings,
  pageNumber = 1,
): Promise<ImportDocumentResult> {
  if (fileMimeType(file) !== 'application/pdf') {
    return { ok: false, problem: `${file.name} is not a PDF.` };
  }
  if (file.size > MAX_DOCUMENT_BYTES) {
    return {
      ok: false,
      problem: `${file.name} is ${(file.size / 1024 / 1024).toFixed(1)} MB. Imports are limited to ${
        MAX_DOCUMENT_BYTES / 1024 / 1024
      } MB so the project file stays workable.`,
    };
  }

  try {
    const pdfjs = await loadPdfjs();
    const bytes = new Uint8Array(await file.arrayBuffer());
    const pdfDocument = await pdfjs.getDocument({ data: bytes }).promise;
    const pageCount = pdfDocument.numPages;
    const index = Math.min(Math.max(1, Math.round(pageNumber)), pageCount);
    const page = await pdfDocument.getPage(index);
    const natural = page.getViewport({ scale: 1 });
    const maxLongEdge = Math.round(Math.max(canvas.width, canvas.height) * EMBED_LONG_EDGE_FACTOR);
    const scale = Math.min(6, maxLongEdge / Math.max(natural.width, natural.height));
    const viewport = page.getViewport({ scale: Math.max(scale, 0.05) });

    const output = document.createElement('canvas');
    output.width = Math.max(1, Math.floor(viewport.width));
    output.height = Math.max(1, Math.floor(viewport.height));
    const context = output.getContext('2d');
    if (!context) {
      await pdfDocument.destroy();
      return { ok: false, problem: 'This browser could not give the importer a 2D canvas context.' };
    }
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, output.width, output.height);
    await page.render({ canvasContext: context, viewport }).promise;

    const dataUrl = output.toDataURL('image/jpeg', JPEG_QUALITY);
    await pdfDocument.destroy();
    if (!dataUrl.startsWith('data:')) {
      return { ok: false, problem: `Page ${index} of ${file.name} could not be embedded into the project.` };
    }

    const asset: AssetRef = {
      id: `pdf-${slug(file.name)}-p${index}-${file.size.toString(36)}`,
      kind: 'pdf-page',
      name: `${file.name} — page ${index}`,
      relativePath: `embedded/${slug(file.name)}-page-${index}.jpg`,
      mimeType: 'image/jpeg',
      width: output.width,
      height: output.height,
      dataUrl,
      bytes: dataUrl.length,
    };

    return {
      ok: true,
      result: {
        asset,
        sourceWidth: Math.round(natural.width),
        sourceHeight: Math.round(natural.height),
        downscaled: false,
        pageCount,
        pageNumber: index,
      },
    };
  } catch (error) {
    return { ok: false, problem: pdfProblem(file, error) };
  }
}

export async function importDocumentFile(
  file: File,
  canvas: CanvasSettings,
): Promise<ImportDocumentResult> {
  const mimeType = fileMimeType(file);
  if (mimeType === 'application/pdf') {
    return importPdfPage(file, canvas, 1);
  }
  if (mimeType !== 'image/png' && mimeType !== 'image/jpeg') {
    return {
      ok: false,
      problem: `${file.name} is ${mimeType || file.type || 'an unknown type'}. Import a PNG or JPEG image, or a PDF page.`,
    };
  }
  if (file.size > MAX_DOCUMENT_BYTES) {
    return {
      ok: false,
      problem: `${file.name} is ${(file.size / 1024 / 1024).toFixed(1)} MB. Imports are limited to ${
        MAX_DOCUMENT_BYTES / 1024 / 1024
      } MB so the project file stays workable.`,
    };
  }
  return embedImageFile(file, canvas);
}
