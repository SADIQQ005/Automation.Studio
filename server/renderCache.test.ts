import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SAMPLE_MOTION_PROJECT } from '../src/core/project';
import type { Project } from '../src/core/types';
import { cachedClipPath, findCachedClip, mediaStamps, outputFor, pruneCache, renderCacheKey, storeCachedClip } from './renderCache';

const project = SAMPLE_MOTION_PROJECT as Project;
const tempRoot = () => fs.mkdtempSync(path.join(os.tmpdir(), 'render-cache-'));

describe('render cache key', () => {
  it('stays the same when only the output file or project name changes', () => {
    const renamed = { ...project, name: 'Another name', exportSettings: { ...project.exportSettings, filename: 'other.mp4', outputDirectory: 'elsewhere' } } as Project;
    expect(renderCacheKey(renamed, 'final', [], 1)).toBe(renderCacheKey(project, 'final', [], 1));
  });

  it('changes with the picture, the mode, the media files and the app code', () => {
    const base = renderCacheKey(project, 'final', [], 1);
    const longer = { ...project, canvas: { ...project.canvas, durationInFrames: project.canvas.durationInFrames + 1 } } as Project;
    expect(renderCacheKey(longer, 'final', [], 1)).not.toBe(base);
    expect(renderCacheKey(project, 'draft', [], 1)).not.toBe(base);
    expect(renderCacheKey(project, 'final', [{ path: 'footage/a.mp4', bytes: 10, modified: 5 }], 1)).not.toBe(base);
    expect(renderCacheKey(project, 'final', [], 2)).not.toBe(base);
  });
});

describe('media stamps', () => {
  it('reads the size and time of clips in media/ and footage/ only', () => {
    const root = tempRoot();
    fs.mkdirSync(path.join(root, 'footage'));
    fs.writeFileSync(path.join(root, 'footage', 'Port.mp4'), 'abcd');
    const withClips = {
      ...project,
      assets: [
        { id: 'a', kind: 'video', name: 'Port.mp4', relativePath: 'footage/Port.mp4', mimeType: 'video/mp4', width: 1, height: 1, dataUrl: null, bytes: 4 },
        { id: 'b', kind: 'video', name: 'Gone.mp4', relativePath: 'media/Gone.mp4', mimeType: 'video/mp4', width: 1, height: 1, dataUrl: null, bytes: 4 },
        { id: 'c', kind: 'image', name: 'x.png', relativePath: 'embedded/x.png', mimeType: 'image/png', width: 1, height: 1, dataUrl: 'data:', bytes: 1 },
        { id: 'd', kind: 'video', name: 'Escape.mp4', relativePath: 'footage/../../Escape.mp4', mimeType: 'video/mp4', width: 1, height: 1, dataUrl: null, bytes: 1 },
      ],
    } as Project;
    const stamps = mediaStamps(withClips, root);
    expect(stamps.map((stamp) => stamp.path)).toEqual(['footage/Port.mp4', 'media/Gone.mp4']);
    expect(stamps[0].bytes).toBe(4);
    expect(stamps[1].bytes).toBe(-1);
  });
});

describe('storing and finding clips', () => {
  it('keeps a finished render, finds it by key, and trims to the newest', () => {
    const root = tempRoot();
    const output = path.join(root, 'out.mp4');
    fs.writeFileSync(output, 'video');
    expect(findCachedClip(root, 'abc')).toBeNull();
    storeCachedClip(root, 'abc', output);
    expect(findCachedClip(root, 'abc')).toBe(cachedClipPath(root, 'abc'));
    for (const key of ['k1', 'k2', 'k3']) storeCachedClip(root, key, output, 100);
    const folder = path.dirname(cachedClipPath(root, 'abc'));
    const old = cachedClipPath(root, 'abc');
    fs.utimesSync(old, new Date(1000), new Date(1000));
    expect(pruneCache(folder, 3)).toEqual([old]);
    expect(findCachedClip(root, 'abc')).toBeNull();
  });

  it('writes drafts beside the final, never over it', () => {
    expect(outputFor('/x/Seq 1.mp4', 'draft')).toBe('/x/Seq 1-draft.mp4');
    expect(outputFor('/x/Seq 1.MP4', 'draft')).toBe('/x/Seq 1-draft.mp4');
    expect(outputFor('/x/Seq 1.mp4', 'final')).toBe('/x/Seq 1.mp4');
  });
});
