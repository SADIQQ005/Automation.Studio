import { describe, expect, it } from 'vitest';
import path from 'node:path';
import {
  MIN_FREE_DISK_BYTES,
  diskSpaceProblemFor,
  estimateOutputBytes,
  formatBytes,
  freeDiskSpaceFor,
  hasEnoughFreeSpace,
} from './diskSpace';

describe('estimateOutputBytes', () => {
  it('scales with pixels and frames', () => {
    const small = estimateOutputBytes(1280, 720, 30);
    const large = estimateOutputBytes(1920, 1080, 300);
    expect(small).toBeGreaterThan(0);
    expect(large).toBeGreaterThan(small);
  });

  it('estimates a 1080p 5-second clip in a workable range', () => {
    const estimate = estimateOutputBytes(1920, 1080, 150);
    expect(estimate).toBeGreaterThan(5 * 1024 * 1024);
    expect(estimate).toBeLessThan(100 * 1024 * 1024);
  });

  it('never returns zero for degenerate inputs', () => {
    expect(estimateOutputBytes(0, 0, 0)).toBe(1);
  });
});

describe('hasEnoughFreeSpace', () => {
  it('requires the floor plus the estimate', () => {
    const needed = 50 * 1024 * 1024;
    const exact = MIN_FREE_DISK_BYTES + needed;
    expect(hasEnoughFreeSpace(exact, needed)).toBe(true);
    expect(hasEnoughFreeSpace(exact - 1, needed)).toBe(false);
  });

  it('fails when free space is below the floor even with no estimate', () => {
    expect(hasEnoughFreeSpace(MIN_FREE_DISK_BYTES - 1, 0)).toBe(false);
    expect(hasEnoughFreeSpace(MIN_FREE_DISK_BYTES, 0)).toBe(true);
  });
});

describe('formatBytes', () => {
  it('formats each magnitude', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(4096)).toBe('4 kB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5 MB');
    expect(formatBytes(3 * 1024 * 1024 * 1024)).toBe('3.0 GB');
  });
});

describe('freeDiskSpaceFor', () => {
  it('reports the real free space of an existing directory', () => {
    const free = freeDiskSpaceFor(process.cwd());
    expect(free).not.toBeNull();
    expect(free).toBeGreaterThan(0);
  });

  it('returns null for a path that does not exist', () => {
    expect(freeDiskSpaceFor(path.join(process.cwd(), 'no-such-dir-anywhere'))).toBeNull();
  });
});

describe('diskSpaceProblemFor', () => {
  it('returns null when there is enough room', () => {
    expect(diskSpaceProblemFor(process.cwd(), 1920, 1080, 150)).toBeNull();
  });

  it('returns null rather than throwing for a missing directory', () => {
    expect(
      diskSpaceProblemFor(path.join(process.cwd(), 'no-such-dir-anywhere'), 1920, 1080, 150),
    ).toBeNull();
  });
});
