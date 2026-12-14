import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { CheckCircle2, FolderOpen, Loader2, OctagonX, Play } from 'lucide-react';
import {
  cancelRender,
  isRenderServerAvailable,
  isTerminalStatus,
  revealRender,
  startRender,
  subscribeToRender,
  type RenderQuality,
  type RenderUpdate,
} from '../core/renderJob';
import type { Project } from '../core/types';
import { Notice, ProgressBar } from './primitives';

/**
 * One render at a time, shared by every render button (the one over the preview and the one under
 * Export), so both show the same progress and either can cancel it.
 */
interface RenderState {
  jobId: string | null;
  update: RenderUpdate | null;
  error: string | null;
  quality: RenderQuality;
}
const QUALITY_KEY = 'automation-studio:render-quality';
const savedQuality = (): RenderQuality => {
  try {
    return localStorage.getItem(QUALITY_KEY) === 'final' ? 'final' : 'draft';
  } catch {
    return 'draft';
  }
};
let renderState: RenderState = { jobId: null, update: null, error: null, quality: savedQuality() };
let stopWatching: (() => void) | null = null;
const listeners = new Set<() => void>();
const setRenderState = (patch: Partial<RenderState>) => {
  renderState = { ...renderState, ...patch };
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const useRenderState = () => useSyncExternalStore(subscribe, () => renderState);
const setQuality = (quality: RenderQuality) => {
  setRenderState({ quality });
  try {
    localStorage.setItem(QUALITY_KEY, quality);
  } catch {
    // Without storage the choice simply lasts until the page reloads.
  }
};

/** Draft (half size, quick, for checking timing) or Final (full size, every frame checked). */
const QualitySwitch: React.FC<{ quality: RenderQuality; disabled: boolean }> = ({ quality, disabled }) => (
  <div className="flex overflow-hidden rounded-sm border border-[var(--studio-border)]" role="group" aria-label="Render quality">
    {(['draft', 'final'] as const).map((option) => (
      <button
        key={option}
        type="button"
        disabled={disabled}
        aria-pressed={quality === option}
        onClick={() => setQuality(option)}
        title={option === 'draft' ? 'Half size, drawn on the GPU, not flicker-checked: quick, for checking timing' : 'Full size, every frame checked: the one to upload'}
        className="px-2 py-1 text-[11px] capitalize transition-colors disabled:cursor-not-allowed"
        style={quality === option ? { backgroundColor: 'var(--studio-accent)', color: 'white' } : { color: 'var(--studio-ink-muted)' }}
      >
        {option}
      </button>
    ))}
  </div>
);

export const RenderControls: React.FC<{ project: Project; disabled: boolean; compact?: boolean; disabledReason?: string }> = ({
  project,
  disabled,
  compact = false,
  disabledReason,
}) => {
  const [available, setAvailable] = useState<boolean | null>(null);
  const { jobId, update, error, quality } = useRenderState();
  const [revealError, setRevealError] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const check = useCallback(async () => {
    const ok = await isRenderServerAvailable();
    if (mounted.current) setAvailable(ok);
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  const running = update !== null && !isTerminalStatus(update.status);

  const start = useCallback(async (force = false) => {
    setRevealError(null);
    stopWatching?.();
    stopWatching = null;
    setRenderState({ error: null, update: null });
    try {
      const id = await startRender(project, renderState.quality, force);
      setRenderState({ jobId: id });
      stopWatching = subscribeToRender(id, (next) => setRenderState({ update: next }));
    } catch (caught) {
      setRenderState({ error: caught instanceof Error ? caught.message : String(caught) });
    }
  }, [project]);

  const stop = useCallback(async () => {
    if (jobId === null) return;
    await cancelRender(jobId);
  }, [jobId]);

  const reveal = useCallback(async () => {
    if (jobId === null) return;
    setRevealError(null);
    try {
      await revealRender(jobId);
    } catch (caught) {
      setRevealError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [jobId]);

  if (compact) {
    // One line over the preview: the button, then the progress or the finished file.
    if (available === false) {
      return (
        <span className="text-[11px] text-[var(--studio-ink-muted)]" title="Start the editor with npm run dev to render from here">
          Render server not running
        </span>
      );
    }
    const done = update?.status === 'done' && update.outputPath !== null;
    return (
      <div className="flex min-w-0 items-center gap-2">
        <QualitySwitch quality={quality} disabled={running} />
        {update !== null && !done && update.status !== 'failed' && update.status !== 'cancelled' ? (
          <div className="flex w-[160px] items-center gap-2">
            <div className="min-w-0 flex-1">
              <ProgressBar value={update.overallProgress} />
            </div>
            <span className="font-mono text-[10px] text-[var(--studio-ink-muted)]">{Math.round(update.overallProgress * 100)}%</span>
          </div>
        ) : null}
        {done ? (
          <button
            type="button"
            onClick={() => void reveal()}
            title={update!.outputPath!}
            className="flex items-center gap-1 rounded-sm border border-[var(--studio-border)] px-2 py-1 text-[11px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)]"
          >
            <CheckCircle2 size={12} strokeWidth={2} />
            Show the MP4
          </button>
        ) : null}
        {update?.status === 'failed' || error ? (
          <span className="max-w-[220px] truncate text-[11px] text-[var(--studio-danger)]" title={update?.error ?? error ?? ''}>
            Render failed
          </span>
        ) : null}
        {running ? (
          <button
            type="button"
            onClick={() => void stop()}
            className="flex items-center gap-1 rounded-sm border border-[var(--studio-border)] px-2 py-1 text-[11px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-danger)]"
          >
            <OctagonX size={12} strokeWidth={2} />
            Cancel
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void start()}
            disabled={disabled || available === null}
            title={disabled ? disabledReason ?? 'Fix the problems under Export first' : `Render ${quality === 'draft' ? 'a draft of ' : ''}${project.exportSettings.filename}`}
            className="flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed"
            style={{ backgroundColor: disabled ? 'var(--studio-ink-muted)' : 'var(--studio-accent)' }}
          >
            <Play size={12} strokeWidth={2} />
            {quality === 'draft' ? 'Render draft' : 'Render final'}
          </button>
        )}
        {revealError ? <span className="text-[11px] text-[var(--studio-danger)]">{revealError}</span> : null}
      </div>
    );
  }

  if (available === false) {
    return (
      <div className="space-y-3">
        <Notice tone="pending">
          The render process is not reachable on this address, so the in-app render button is
          hidden rather than shown broken. Start the editor with{' '}
          <span className="font-mono">npm run dev</span> (it serves the render process alongside
          the app), or use the manual command below.
        </Notice>
        <button
          type="button"
          onClick={() => void check()}
          className="w-full rounded-sm border border-[var(--studio-border)] px-3 py-2 text-[12px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)]"
        >
          Check again
        </button>
      </div>
    );
  }

  const reused = update?.status === 'done' && update.stage.startsWith('Unchanged');
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--studio-ink-muted)]">
        <span>{quality === 'draft' ? 'Draft: half size, quick, for checking timing' : 'Final: full size, every frame checked'}</span>
        <QualitySwitch quality={quality} disabled={running} />
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => void start()}
          disabled={disabled || running || available === null}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-sm px-3 py-2 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed"
          style={{ backgroundColor: disabled || running ? 'var(--studio-ink-muted)' : 'var(--studio-accent)' }}
        >
          {running ? (
            <Loader2 size={13} strokeWidth={2} className="animate-spin" />
          ) : (
            <Play size={13} strokeWidth={2} />
          )}
          {running ? 'Rendering' : quality === 'draft' ? 'Render draft' : 'Render final'}
        </button>
        {running ? (
          <button
            type="button"
            onClick={() => void stop()}
            className="flex items-center justify-center gap-1.5 rounded-sm border border-[var(--studio-border)] px-3 py-2 text-[12px] font-medium text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-danger)]"
          >
            <OctagonX size={13} strokeWidth={2} />
            Cancel
          </button>
        ) : null}
      </div>

      {update !== null ? (
        <div className="space-y-2 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-bg)] p-2.5">
          <div className="flex items-baseline justify-between gap-2 text-[11px]">
            <span className="text-[var(--studio-ink)]">{update.stage}</span>
            <span className="font-mono text-[var(--studio-ink-muted)]">
              {Math.round(update.overallProgress * 100)}%
            </span>
          </div>
          <ProgressBar value={update.overallProgress} />
          {update.status === 'done' && update.outputPath !== null ? (
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--studio-ink)]">
                <CheckCircle2 size={12} strokeWidth={2} />
                {update.outputPath}
              </span>
              <button
                type="button"
                onClick={() => void reveal()}
                className="flex items-center gap-1 rounded-sm border border-[var(--studio-border)] px-2 py-1 text-[11px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)]"
              >
                <FolderOpen size={12} strokeWidth={2} />
                Reveal
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {reused ? (
        <button
          type="button"
          onClick={() => void start(true)}
          className="w-full rounded-sm border border-[var(--studio-border)] px-3 py-1.5 text-[11px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)]"
        >
          Render again anyway
        </button>
      ) : null}

      {update?.status === 'failed' && update.error !== null ? (
        <Notice tone="error">{update.error}</Notice>
      ) : null}
      {update?.status === 'cancelled' ? (
        <Notice>The render was cancelled and no file was written.</Notice>
      ) : null}
      {error !== null ? <Notice tone="error">{error}</Notice> : null}
      {revealError !== null ? <Notice tone="error">{revealError}</Notice> : null}
    </div>
  );
};
