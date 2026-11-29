import React, { useEffect, useRef, useState } from 'react';
import { Download, Send, Upload } from 'lucide-react';
import { useWorkspace } from '../core/store';
import type { AssetRef, ScreenshotClean, ScreenshotProject } from '../core/types';
import { defaultScreenshotClean, whitenScreenshot } from '../core/screenshot/clean';
import { importMotionAsset, processImageData } from '../core/motion/importAsset';
import { DropTarget, usePageDrop } from './FileDrop';
import { cn } from '../core/utils';
import { ColorField, Notice, NumberField, SegmentedControl, SliderField, ToggleRow } from './primitives';

const button =
  'flex items-center justify-center gap-1.5 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 py-2 text-[12px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)] disabled:opacity-50';

const SubHeading: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="mb-2 mt-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--studio-ink-muted)] first:mt-0">
    {children}
  </div>
);

const download = (dataUrl: string, name: string) => {
  const anchor = document.createElement('a');
  anchor.href = dataUrl;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
};

/** Import a screenshot and turn its page colour (and pale boxes) white. Re-cleans whenever a setting changes. */
export const ScreenshotMaterial: React.FC<{ project: ScreenshotProject }> = ({ project }) => {
  const { updateScreenshot, updateMotion } = useWorkspace();
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [detected, setDetected] = useState<string | null>(null);
  const { content } = project;
  const source = project.assets.find((asset) => asset.id === content.sourceAssetId) ?? null;
  const cleaned = project.assets.find((asset) => asset.id === content.cleanedAssetId) ?? null;
  const setClean = (patch: Partial<ScreenshotClean>) =>
    updateScreenshot((current) => ({ ...current, content: { ...current.content, clean: { ...current.content.clean, ...patch } } }));

  // Clean again, a moment after the last change, so sliders stay smooth.
  const cleanKey = JSON.stringify(content.clean) + (source?.id ?? '');
  useEffect(() => {
    if (!source?.dataUrl) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setBusy(true);
      try {
        let background = '';
        const result = await processImageData(source.dataUrl as string, (data, width, height) => {
          background = whitenScreenshot(data, width, height, content.clean).background;
        });
        if (cancelled) return;
        setDetected(background);
        const asset: AssetRef = {
          id: `${source.id}-white`,
          kind: 'image',
          name: source.name.replace(/(\.[a-z0-9]+)?$/i, '-white.png'),
          relativePath: `embedded/${source.id}-white.png`,
          mimeType: 'image/png',
          width: result.width,
          height: result.height,
          dataUrl: result.dataUrl,
          bytes: result.dataUrl.length,
        };
        updateScreenshot((current) => ({
          ...current,
          assets: [...current.assets.filter((entry) => entry.id !== asset.id && entry.id !== current.content.cleanedAssetId), asset],
          content: { ...current.content, cleanedAssetId: asset.id },
        }));
      } catch {
        if (!cancelled) setProblem('The screenshot could not be cleaned in this browser.');
      } finally {
        if (!cancelled) setBusy(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleanKey]);

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    const result = await importMotionAsset(file);
    if (!result.ok) {
      setProblem(result.problem);
      return;
    }
    if (result.asset.mimeType === 'image/svg+xml') {
      setProblem('Import a screenshot (PNG, JPEG or WebP) rather than a vector.');
      return;
    }
    updateScreenshot((current) => ({
      ...current,
      assets: [result.asset],
      content: { ...current.content, sourceAssetId: result.asset.id, cleanedAssetId: null },
    }));
  };

  const SHOT_ACCEPT = '.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp';
  // A screenshot dropped anywhere on this page is the one to clean.
  const pageDrop = usePageDrop({ accept: SHOT_ACCEPT, label: 'Drop the screenshot anywhere to clean it', onFiles: (files) => void importFile(files[0]) });

  return (
    <div>
      {pageDrop}
      <p className="mb-3 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
        Import a screenshot of an article, report or web page. Its page colour — cream, grey, blue, any colour — turns white, and pale
        boxes can go white too, leaving clean black text.
      </p>
      <input ref={input} type="file" accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => {
        void importFile(event.target.files?.[0]);
        event.target.value = '';
      }} />
      <DropTarget accept={SHOT_ACCEPT} onFiles={(files) => void importFile(files[0])} label="Drop to clean this screenshot" className="mb-3">
        <button type="button" className={cn(button, 'w-full')} onClick={() => input.current?.click()}>
          <Upload size={13} strokeWidth={2} /> {source ? 'Replace the screenshot' : 'Import a screenshot'}
        </button>
      </DropTarget>
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      {source ? (
        <div className="mb-3 grid grid-cols-2 gap-2">
          <figure>
            <div className="flex h-24 items-center justify-center overflow-hidden border border-[var(--studio-border)]">
              {source.dataUrl ? <img src={source.dataUrl} alt="Original" className="max-h-full max-w-full" /> : null}
            </div>
            <figcaption className="mt-1 text-[10px] text-[var(--studio-ink-muted)]">Original</figcaption>
          </figure>
          <figure>
            <div className="flex h-24 items-center justify-center overflow-hidden border border-[var(--studio-border)]">
              {cleaned?.dataUrl ? <img src={cleaned.dataUrl} alt="White" className="max-h-full max-w-full" /> : null}
            </div>
            <figcaption className="mt-1 text-[10px] text-[var(--studio-ink-muted)]">{busy ? 'Cleaning…' : 'White'}</figcaption>
          </figure>
        </div>
      ) : null}

      <SubHeading>Cleaning</SubHeading>
      <ToggleRow label="Find the page colour automatically" checked={content.clean.autoDetect} onChange={(autoDetect) => setClean({ autoDetect })} />
      {content.clean.autoDetect ? (
        detected ? (
          <p className="-mt-1 mb-2 flex items-center gap-2 text-[11px] text-[var(--studio-ink-muted)]">
            <span className="h-3.5 w-3.5 rounded-sm border border-[var(--studio-border)]" style={{ background: detected }} /> Found {detected}
            <button type="button" className="text-[var(--studio-accent)] underline decoration-dotted" onClick={() => setClean({ autoDetect: false, backgroundColor: detected })}>
              Use and adjust
            </button>
          </p>
        ) : null
      ) : (
        <ColorField label="Page colour to remove" value={content.clean.backgroundColor} onChange={(value) => /^#[0-9a-fA-F]{6}$/.test(value) && setClean({ backgroundColor: value.toUpperCase() })} />
      )}
      <SliderField label="How close a colour must be" value={content.clean.tolerance} min={0} max={60} hint="Raise it if patches of the old colour remain." onChange={(tolerance) => setClean({ tolerance })} />
      <SliderField label="Soft edge" value={content.clean.feather} min={1} max={60} hint="Keeps letter edges smooth." onChange={(feather) => setClean({ feather })} />
      <ToggleRow label="Also whiten pale boxes and panels of any colour" checked={content.clean.whitenLight} onChange={(whitenLight) => setClean({ whitenLight })} />
      {content.clean.whitenLight ? (
        <SliderField label="Pale means lighter than" value={content.clean.lightThreshold} min={50} max={99} suffix="%" hint="Lower it to whiten darker boxes too; photos in the page may lighten." onChange={(lightThreshold) => setClean({ lightThreshold })} />
      ) : null}
      <SliderField label="Darken the text" value={Math.round(content.clean.darkenText * 100)} min={0} max={100} suffix="%" onChange={(value) => setClean({ darkenText: value / 100 })} />
      <ToggleRow label="Remove all colour (black text only)" checked={content.clean.grayscale} onChange={(grayscale) => setClean({ grayscale })} />
      <button type="button" className="mb-3 text-[11px] text-[var(--studio-accent)] underline decoration-dotted" onClick={() => setClean(defaultScreenshotClean())}>
        Reset the cleaning
      </button>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={button} disabled={!cleaned?.dataUrl} onClick={() => cleaned?.dataUrl && download(cleaned.dataUrl, cleaned.name)}>
          <Download size={13} strokeWidth={2} /> Save PNG
        </button>
        <button
          type="button"
          className={button}
          disabled={!cleaned?.dataUrl}
          onClick={() => {
            if (!cleaned) return;
            const asset = { ...cleaned, id: `asset-${cleaned.id}-${Date.now().toString(36)}` };
            updateMotion((current) => ({ ...current, assets: [...current.assets, asset] }));
            setSent(true);
          }}
        >
          <Send size={13} strokeWidth={2} /> To Edit
        </button>
      </div>
      {sent ? <p className="mt-2 text-[11px] text-[var(--studio-ink-muted)]">Added to the Edit pictures as {cleaned?.name}.</p> : null}
    </div>
  );
};

/** How the cleaned page sits in the clip. */
export const ScreenshotFramingPanel: React.FC<{ project: ScreenshotProject }> = ({ project }) => {
  const { updateScreenshot } = useWorkspace();
  const { content, animation } = project;
  const set = (patch: Partial<ScreenshotProject['content']>) => updateScreenshot((current) => ({ ...current, content: { ...current.content, ...patch } }));
  const finite = (value: number, fallback: number) => (Number.isFinite(value) ? value : fallback);
  return (
    <div>
      <ToggleRow label="Whole frame white" checked={content.whiteFrame} onChange={(whiteFrame) => set({ whiteFrame })} />
      <p className="-mt-1 mb-2 text-[11px] text-[var(--studio-ink-muted)]">Off: the page sits on the studio background like a sheet of paper.</p>
      <SegmentedControl
        label="Fit"
        value={content.fit}
        options={[
          { value: 'contain', label: 'Whole page' },
          { value: 'width', label: 'Fill the width' },
          { value: 'cover', label: 'Fill the frame' },
        ]}
        onChange={(fit) => set({ fit })}
      />
      <SliderField label="Margin" value={content.padding} min={0} max={400} suffix="px" onChange={(padding) => set({ padding })} />
      <ToggleRow label="Shadow under the page" checked={content.shadow} onChange={(shadow) => set({ shadow })} />
      <SubHeading>Camera</SubHeading>
      <div className="grid grid-cols-2 gap-x-3">
        <NumberField label="Zoom at start" value={content.zoomStart} min={0.2} max={10} step={0.01} onChange={(zoomStart) => set({ zoomStart: Math.max(0.2, finite(zoomStart, 1)) })} />
        <NumberField label="Zoom at end" value={content.zoomEnd} min={0.2} max={10} step={0.01} onChange={(zoomEnd) => set({ zoomEnd: Math.max(0.2, finite(zoomEnd, 1)) })} />
      </div>
      <SliderField label="Focus across" value={Math.round(content.focusX * 100)} min={0} max={100} suffix="%" onChange={(value) => set({ focusX: value / 100 })} />
      <SliderField label="Focus down" value={Math.round(content.focusY * 100)} min={0} max={100} suffix="%" hint="Where the push-in heads; a tall page fitted to the width scrolls towards it." onChange={(value) => set({ focusY: value / 100 })} />
      <div className="grid grid-cols-2 gap-x-3">
        <NumberField label="Fade up (s)" value={animation.fadeIn} min={0} step={0.1} onChange={(fadeIn) => updateScreenshot((current) => ({ ...current, animation: { ...current.animation, fadeIn: Math.max(0, finite(fadeIn, 0.3)) } }))} />
        <NumberField label="Fade down (s)" value={animation.fadeOut} min={0} step={0.1} onChange={(fadeOut) => updateScreenshot((current) => ({ ...current, animation: { ...current.animation, fadeOut: Math.max(0, finite(fadeOut, 0.3)) } }))} />
      </div>
    </div>
  );
};
