import fs from 'node:fs';

export const MIN_FREE_DISK_BYTES = 200 * 1024 * 1024;

const BYTES_PER_PIXEL_PER_FRAME = 0.04;

export function estimateOutputBytes(width: number, height: number, durationInFrames: number): number {
  return Math.max(1, Math.round(width * height * durationInFrames * BYTES_PER_PIXEL_PER_FRAME));
}

export function hasEnoughFreeSpace(freeBytes: number, neededBytes: number): boolean {
  return freeBytes - neededBytes >= MIN_FREE_DISK_BYTES;
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${Math.round(bytes / (1024 * 1024))} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} kB`;
  return `${bytes} B`;
}

export function freeDiskSpaceFor(dir: string): number | null {
  try {
    const stats = fs.statfsSync(dir);
    return stats.bavail * stats.bsize;
  } catch {
    return null;
  }
}

export function diskSpaceProblemFor(
  dir: string,
  width: number,
  height: number,
  durationInFrames: number,
): string | null {
  const freeBytes = freeDiskSpaceFor(dir);
  if (freeBytes === null) return null;
  const neededBytes = estimateOutputBytes(width, height, durationInFrames);
  if (hasEnoughFreeSpace(freeBytes, neededBytes)) return null;
  return `The output folder has ${formatBytes(freeBytes)} free, which is not enough for this render — it needs roughly ${formatBytes(neededBytes)} for the video plus ${formatBytes(MIN_FREE_DISK_BYTES)} of working room. Free up some disk space and try again.`;
}
