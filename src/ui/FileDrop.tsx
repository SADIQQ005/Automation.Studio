import React, { useEffect, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { cn } from '../core/utils';

/**
 * Drag and drop for every upload in the app. A drop target wraps an upload button so files can be
 * dropped on it as well as chosen; a page drop takes files dropped anywhere on a page that has one
 * obvious place for them (the Edit page's pictures, the screenshot, the vintage source, projects).
 */

/** True when a drag carries files from the computer (not text or a dragged element). */
const carriesFiles = (event: DragEvent | React.DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes('Files');

/** Keeps the files an input's accept list allows: ".png,.jpg,image/png,video/*" and so on. */
export function acceptedFiles(files: FileList | File[] | null | undefined, accept: string): File[] {
  const list = Array.from(files ?? []);
  const rules = accept
    .split(',')
    .map((rule) => rule.trim().toLowerCase())
    .filter(Boolean);
  if (rules.length === 0) return list;
  return list.filter((file) => {
    const name = file.name.toLowerCase();
    const type = (file.type || '').toLowerCase();
    return rules.some((rule) =>
      rule.startsWith('.') ? name.endsWith(rule) : rule.endsWith('/*') ? type.startsWith(rule.slice(0, -1)) : type === rule,
    );
  });
}

/** Says what an accept list takes, in words: "PNG, JPEG or PDF". */
export function acceptWords(accept: string): string {
  const exts = Array.from(
    new Set(
      accept
        .split(',')
        .map((rule) => rule.trim().toLowerCase())
        .filter((rule) => rule.startsWith('.'))
        .map((rule) => (rule === '.jpeg' || rule === '.jpg' ? 'JPEG' : rule === '.m4v' || rule === '.mov' ? 'MOV' : rule.slice(1).toUpperCase())),
    ),
  );
  if (exts.length <= 1) return exts[0] ?? 'files';
  return `${exts.slice(0, -1).join(', ')} or ${exts[exts.length - 1]}`;
}

/** Stops the browser opening a file dropped outside a drop target in place of the app. Mount once. */
export function useNoFileNavigation() {
  useEffect(() => {
    const guard = (event: DragEvent) => {
      if (carriesFiles(event)) event.preventDefault();
    };
    window.addEventListener('dragover', guard);
    window.addEventListener('drop', guard);
    return () => {
      window.removeEventListener('dragover', guard);
      window.removeEventListener('drop', guard);
    };
  }, []);
}

/** Wraps an upload button (or any block) so files can be dropped on it; it lights up while files hover. */
export const DropTarget: React.FC<{
  accept: string;
  onFiles: (files: File[]) => void;
  multiple?: boolean;
  disabled?: boolean;
  /** Shown over the block while files hover: "Drop pictures to add them". */
  label?: string;
  /** Show the small "or drop … here" line under the block. */
  hint?: boolean;
  className?: string;
  children: React.ReactNode;
}> = ({ accept, onFiles, multiple = false, disabled = false, label, hint = true, className, children }) => {
  const [over, setOver] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const depth = useRef(0);

  const reset = () => {
    depth.current = 0;
    setOver(false);
  };

  return (
    <div
      className={cn('relative', className)}
      onDragEnter={(event) => {
        if (disabled || !carriesFiles(event)) return;
        event.preventDefault();
        depth.current += 1;
        setOver(true);
        setRefused(null);
      }}
      onDragOver={(event) => {
        if (disabled || !carriesFiles(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
      }}
      onDragLeave={() => {
        if (disabled) return;
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setOver(false);
      }}
      onDrop={(event) => {
        if (disabled || !carriesFiles(event)) return;
        event.preventDefault();
        // This drop is handled here, so a page drop around it does not take it as well.
        event.stopPropagation();
        reset();
        const files = acceptedFiles(event.dataTransfer.files, accept);
        if (files.length === 0) {
          setRefused(`That file can't be used here. Drop a ${acceptWords(accept)}.`);
          return;
        }
        onFiles(multiple ? files : files.slice(0, 1));
      }}
    >
      {children}
      {over ? (
        <div className="pointer-events-none absolute -inset-1 z-20 flex items-center justify-center rounded-sm border-2 border-dashed border-[var(--studio-accent)] bg-[var(--studio-surface)]/90 text-[12px] font-medium text-[var(--studio-ink)]">
          <Upload size={14} strokeWidth={2} className="mr-1.5" />
          {label ?? (multiple ? 'Drop to import them' : 'Drop to import it')}
        </div>
      ) : null}
      {hint && !disabled ? (
        <p className="mt-1 text-center text-[10px] text-[var(--studio-ink-muted)]">
          or drag {multiple ? 'files' : 'a file'} here ({acceptWords(accept)})
        </p>
      ) : null}
      {refused ? <p className="mt-1 text-[11px] text-[var(--studio-danger)]">{refused}</p> : null}
    </div>
  );
};

/**
 * Files dropped anywhere on the page go to one handler, with a frame-wide overlay while they hover.
 * Drop targets inside the page still take their own drops first.
 */
export function usePageDrop(options: { accept: string; onFiles: (files: File[]) => void; label: string; multiple?: boolean; disabled?: boolean }) {
  const [over, setOver] = useState(false);
  const latest = useRef(options);
  latest.current = options;

  useEffect(() => {
    if (options.disabled) return undefined;
    let depth = 0;
    const enter = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      depth += 1;
      setOver(true);
    };
    const leave = () => {
      depth = Math.max(0, depth - 1);
      if (depth === 0) setOver(false);
    };
    const drop = (event: DragEvent) => {
      depth = 0;
      setOver(false);
      if (!carriesFiles(event)) return;
      event.preventDefault();
      const { accept, onFiles, multiple } = latest.current;
      const files = acceptedFiles(event.dataTransfer?.files, accept);
      if (files.length) onFiles(multiple ? files : files.slice(0, 1));
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, [options.disabled]);

  const overlay = over ? (
    <div className="pointer-events-none fixed inset-3 z-[100] flex items-center justify-center rounded-md border-2 border-dashed border-[var(--studio-accent)] bg-black/45">
      <div className="flex items-center gap-2 rounded-sm bg-[var(--studio-surface)] px-4 py-3 text-[13px] font-medium text-[var(--studio-ink)] shadow-lg">
        <Upload size={16} strokeWidth={2} />
        {options.label}
      </div>
    </div>
  ) : null;

  return overlay;
}
