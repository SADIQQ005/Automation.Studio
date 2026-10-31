import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, FolderOpen, Loader2, OctagonX, Play } from 'lucide-react';
import {
  cancelRender,
  isRenderServerAvailable,
  isTerminalStatus,
  revealRender,
  startRender,
  subscribeToRender,
  type RenderUpdate,
} from '../core/renderJob';
import type { Project } from '../core/types';
import { Notice, ProgressBar } from './primitives';

export const RenderControls: React.FC<{ project: Project; disabled: boolean }> = ({
  project,
  disabled,
}) => {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [update, setUpdate] = useState<RenderUpdate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revealError, setRevealError] = useState<string | null>(null);
  const unsubscribe = useRef<(() => void) | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      unsubscribe.current?.();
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

  const start = useCallback(async () => {
    setError(null);
    setRevealError(null);
    setUpdate(null);
    try {
      const id = await startRender(project);
      if (!mounted.current) return;
      setJobId(id);
      unsubscribe.current = subscribeToRender(id, (next) => {
        if (mounted.current) setUpdate(next);
      });
    } catch (caught) {
      if (mounted.current) setError(caught instanceof Error ? caught.message : String(caught));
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

  return (
    <div className="space-y-3">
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
          {running ? 'Rendering' : 'Render MP4'}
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
