import React from 'react';
import { Eraser, Film, FolderOpen, Globe, Image, LineChart, Palette, Sparkles, Timer } from 'lucide-react';
import { useWorkspace } from '../core/store';
import { COMPOSITION_LABEL } from '../core/types';
import type { CompositionType } from '../core/types';
import { durationInSeconds, formatSeconds } from '../core/utils';
import { cn } from '../core/utils';

const MODULES: { id: CompositionType; icon: React.ElementType }[] = [
  { id: 'motion', icon: Sparkles },
  { id: 'chart', icon: LineChart },
  { id: 'picture', icon: Image },
  { id: 'timeline', icon: Timer },
  { id: 'map', icon: Globe },
  { id: 'vintage', icon: Film },
  { id: 'screenshot', icon: Eraser },
];

export const TopBar: React.FC = () => {
  const { view, module, project, selectModule, selectView } = useWorkspace();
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
        {MODULES.map(({ id, icon: Icon }) => {
          const active = view === 'editor' && module === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => selectModule(id)}
              className={navButton(active)}
            >
              <Icon size={15} strokeWidth={1.75} />
              {COMPOSITION_LABEL[id].replace(' Studio', '')}
              {active ? (
                <span
                  className="absolute inset-x-2 bottom-0 h-[2px]"
                  style={{ backgroundColor: 'var(--studio-accent)' }}
                />
              ) : null}
            </button>
          );
        })}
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
