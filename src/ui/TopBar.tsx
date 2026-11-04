import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Eraser, Film, FolderOpen, Globe, LineChart, Palette, Scissors, Sparkles, Timer } from 'lucide-react';
import { useWorkspace } from '../core/store';
import { COMPOSITION_LABEL } from '../core/types';
import type { CompositionType } from '../core/types';
import { durationInSeconds, formatSeconds } from '../core/utils';
import { cn } from '../core/utils';

const MODULES: { id: CompositionType; icon: React.ElementType; note: string }[] = [
  { id: 'motion', icon: Sparkles, note: 'Pictures, text, arrows and flows on the narration' },
  { id: 'chart', icon: LineChart, note: 'Line, bar and pie charts from your data' },
  { id: 'timeline', icon: Timer, note: 'Years scrolling past to a stop' },
  { id: 'map', icon: Globe, note: 'Highlights, fly-tos, routes and data maps' },
  { id: 'matchcut', icon: Scissors, note: 'Join two shots on a shape they share' },
  { id: 'vintage', icon: Film, note: 'Old film look for photos and video' },
  { id: 'screenshot', icon: Eraser, note: 'Turn a page screenshot clean and white' },
];

const sectionName = (id: CompositionType) => COMPOSITION_LABEL[id].replace(' Studio', '');

/** The sections as one menu, so the bar stays short however many there are. */
const SectionMenu: React.FC = () => {
  const { view, module, selectModule } = useWorkspace();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement | null>(null);
  const current = MODULES.find((entry) => entry.id === module) ?? MODULES[0];
  const CurrentIcon = current.icon;

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event: PointerEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative flex items-stretch">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'relative flex items-center gap-2 px-4 py-2.5 text-[13px] font-medium transition-colors',
          view === 'editor' ? 'text-[var(--studio-ink)]' : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]',
        )}
      >
        <CurrentIcon size={15} strokeWidth={1.75} />
        {sectionName(current.id)}
        <ChevronDown size={14} strokeWidth={2} className={cn('transition-transform', open ? 'rotate-180' : '')} />
        {view === 'editor' ? (
          <span className="absolute inset-x-2 bottom-0 h-[2px]" style={{ backgroundColor: 'var(--studio-accent)' }} />
        ) : null}
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute left-0 top-full z-50 mt-1 w-[320px] overflow-hidden rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] py-1 shadow-[0_12px_32px_rgba(0,0,0,0.16)]"
        >
          {MODULES.map(({ id, icon: Icon, note }) => {
            const active = view === 'editor' && module === id;
            return (
              <button
                key={id}
                type="button"
                role="menuitem"
                onClick={() => {
                  selectModule(id);
                  setOpen(false);
                }}
                className={cn(
                  'flex w-full items-start gap-3 px-3 py-2 text-left transition-colors hover:bg-[var(--studio-bg)]',
                  active ? 'text-[var(--studio-ink)]' : 'text-[var(--studio-ink-muted)]',
                )}
              >
                <Icon size={15} strokeWidth={1.75} className="mt-0.5 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium text-[var(--studio-ink)]">{sectionName(id)}</span>
                  <span className="block text-[11px] leading-snug">{note}</span>
                </span>
                {active ? <Check size={14} strokeWidth={2} className="mt-0.5 shrink-0 text-[var(--studio-accent)]" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
};

export const TopBar: React.FC = () => {
  const { view, project, selectView } = useWorkspace();
  const seconds = formatSeconds(durationInSeconds(project.canvas));

  const navButton = (active: boolean) =>
    cn(
      'relative flex items-center gap-2 px-3 py-2.5 text-[13px] font-medium transition-colors',
      active ? 'text-[var(--studio-ink)]' : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]',
    );

  return (
    <header className="flex h-12 shrink-0 items-stretch border-b border-[var(--studio-border)] bg-[var(--studio-surface)]">
      <div className="flex items-center gap-2.5 border-r border-[var(--studio-border)] px-4">
        <span
          className="h-3.5 w-3.5 rounded-[2px]"
          style={{ backgroundColor: 'var(--studio-accent)' }}
        />
        <span className="text-[13px] font-semibold tracking-tight text-[var(--studio-ink)]">
          Documentary Motion Studio
        </span>
      </div>

      <nav className="flex items-stretch">
        <SectionMenu />
      </nav>

      <div className="ml-auto flex items-stretch">
        <button
          type="button"
          onClick={() => selectView('projects')}
          className={navButton(view === 'projects')}
        >
          <FolderOpen size={15} strokeWidth={1.75} />
          Projects
        </button>
        <button
          type="button"
          onClick={() => selectView('themes')}
          className={navButton(view === 'themes')}
        >
          <Palette size={15} strokeWidth={1.75} />
          Themes
        </button>
        <div className="flex items-center gap-4 border-l border-[var(--studio-border)] px-4 font-mono text-[11px] text-[var(--studio-ink-muted)]">
          <span>
            {project.canvas.width}×{project.canvas.height} · {project.canvas.fps}fps · {seconds}
          </span>
          <span className="hidden lg:inline">{project.theme.name}</span>
        </div>
      </div>
    </header>
  );
};
