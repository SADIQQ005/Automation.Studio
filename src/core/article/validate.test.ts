import { describe, expect, it } from 'vitest';
import type {
  AnnotationShape,
  ArticleAnimation,
  ArticleContent,
  AssetRef,
  CameraMove,
  CanvasSettings,
} from '../types';
import {
  articleHasBlockingIssues,
  articleHasErrors,
  validateArticle,
} from './validate';

const canvas: CanvasSettings = { width: 1920, height: 1080, fps: 30, durationInFrames: 150 };

const pageAsset: AssetRef = {
  id: 'doc-page',
  kind: 'document',
  name: 'Page.png',
  relativePath: 'embedded/page.png',
  mimeType: 'image/png',
  width: 1600,
  height: 2200,
  dataUrl: 'data:image/png;base64,AAAA',
  bytes: 4096,
};

const assets: AssetRef[] = [pageAsset];

function camera(): CameraMove {
  return {
    start: { frame: 10, zoom: 1, focusX: 0.5, focusY: 0.5 },
    end: { frame: 120, zoom: 1.8, focusX: 0.5, focusY: 0.55 },
    intermediates: [],
    easing: 'ease-in-out',
    clampToBounds: true,
  };
}

function animation(overrides: Partial<ArticleAnimation> = {}): ArticleAnimation {
  return {
    preset: 'push-in',
    startFrame: 10,
    durationInFrames: 110,
    easing: 'ease-in-out',
    holdFrames: 30,
    ...overrides,
  };
}

function annotation(overrides: Partial<AnnotationShape> = {}): AnnotationShape {
  return {
    id: 'ann-1',
    kind: 'circle',
    points: [
      { x: 0.4, y: 0.3 },
      { x: 0.5, y: 0.36 },
    ],
    style: { color: '#A63D2F', strokeWidth: 5, opacity: 1 },
    timing: { startFrame: 20, durationInFrames: 24, easing: 'ease-out' },
    persistAfter: true,
    enabled: true,
    ...overrides,
  };
}

function content(overrides: Partial<ArticleContent> = {}): ArticleContent {
  return {
    layoutMode: 'source-image',
    assetId: 'doc-page',
    camera: camera(),
    cameraEnabled: true,
    annotations: [],
    sourceText: '',
    ...overrides,
  };
}

const codes = (issues: { code: string }[]) => issues.map((issue) => issue.code);
const run = (
  value: ArticleContent,
  valueAnimation: ArticleAnimation = animation(),
  valueAssets: AssetRef[] = assets,
) => validateArticle({ content: value, animation: valueAnimation, canvas, assets: valueAssets });

describe('validateArticle', () => {
  it('accepts a well-formed source image project', () => {
    const issues = run(content({ annotations: [annotation()] }));
    expect(issues.filter((issue) => issue.severity === 'error')).toEqual([]);
    expect(articleHasErrors(issues)).toBe(false);
    expect(articleHasBlockingIssues(issues)).toBe(false);
  });

  it('blocks when no page has been imported', () => {
    const issues = run(content({ assetId: null }));
    expect(codes(issues)).toContain('no-image');
    expect(articleHasBlockingIssues(issues)).toBe(true);
    expect(articleHasErrors(issues)).toBe(true);
  });

  it('blocks when the referenced page is not in the asset list', () => {
    const issues = run(content({ assetId: 'missing' }));
    expect(codes(issues)).toContain('image-missing');
    expect(articleHasBlockingIssues(issues)).toBe(true);
  });

  it('blocks when the page asset carries no pixels', () => {
    const stripped = { ...pageAsset, dataUrl: null };
    const issues = run(content(), animation(), [stripped]);
    expect(codes(issues)).toContain('image-data-missing');
    expect(articleHasBlockingIssues(issues)).toBe(true);
  });

  it('blocks a re-typeset page without any pasted text', () => {
    const issues = run(content({ layoutMode: 're-typeset', assetId: null, sourceText: '   ' }));
    expect(codes(issues)).toContain('no-text');
    expect(articleHasBlockingIssues(issues)).toBe(true);
  });

  it('accepts a re-typeset page with pasted text and no asset', () => {
    const issues = run(
      content({ layoutMode: 're-typeset', assetId: null, sourceText: 'Source text as written.' }),
    );
    expect(articleHasErrors(issues)).toBe(false);
  });

  it('reports annotations that fall outside the composition', () => {
    const issues = run(
      content({
        annotations: [
          annotation({ timing: { startFrame: 140, durationInFrames: 30, easing: 'ease-out' } }),
        ],
      }),
    );
    const issue = issues.find((entry) => entry.code === 'annotation-timing-range');
    expect(issue?.severity).toBe('error');
    expect(articleHasBlockingIssues(issues)).toBe(false);
  });

  it('rejects an annotation with fewer than two points', () => {
    const issues = run(content({ annotations: [annotation({ points: [{ x: 0.5, y: 0.5 }] })] }));
    expect(codes(issues)).toContain('annotation-points');
  });

  it('rejects two annotations that share an id', () => {
    const issues = run(content({ annotations: [annotation(), annotation({ id: 'ann-1' })] }));
    expect(codes(issues)).toContain('annotation-id-duplicate');
    expect(articleHasErrors(issues)).toBe(true);
  });

  it('warns when a faint highlight is unlikely to be seen', () => {
    const issues = run(
      content({ annotations: [annotation({ kind: 'highlight', style: { color: '#F2C9A6', strokeWidth: 4, opacity: 0.1 } })] }),
    );
    const issue = issues.find((entry) => entry.code === 'highlight-faint');
    expect(issue?.severity).toBe('warning');
  });

  it('rejects a camera move that runs past the end of the clip', () => {
    const issues = run(content(), animation({ startFrame: 60, durationInFrames: 120 }));
    expect(codes(issues)).toContain('animation-window');
    expect(articleHasErrors(issues)).toBe(true);
  });

  it('warns when the hold after the move is cut short', () => {
    const issues = run(content(), animation({ startFrame: 10, durationInFrames: 130, holdFrames: 30 }));
    expect(codes(issues)).toContain('animation-hold-clipped');
  });

  it('rejects a camera keyframe below the cover zoom', () => {
    const broken = camera();
    broken.start.zoom = 0.5;
    const issues = run(content({ camera: broken }));
    expect(codes(issues)).toContain('zoom-too-low');
  });

  it('warns about duplicated camera keyframes', () => {
    const broken = camera();
    broken.intermediates = [{ frame: 10, zoom: 1.2, focusX: 0.5, focusY: 0.5 }];
    const issues = run(content({ camera: broken }));
    expect(codes(issues)).toContain('keyframe-duplicate');
  });

  it('warns when a keyframe needs to be pulled back to stay covered', () => {
    const broken = camera();
    broken.end.focusX = 4;
    const issues = run(content({ camera: broken }));
    expect(codes(issues)).toContain('focus-clamped');
  });

  it('warns when the page is upscaled at the peak zoom', () => {
    const narrow = { ...pageAsset, width: 900 };
    const broken = camera();
    broken.end.zoom = 8;
    const issues = run(content({ camera: broken }), animation(), [narrow]);
    expect(codes(issues)).toContain('resolution-low');
  });
});
