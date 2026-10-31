import React from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { useWorkspace } from '../core/store';
import { THEMES } from '../core/theme';
import { Notice } from './primitives';

const SWATCH_KEYS = [
  { key: 'background', label: 'bg' },
  { key: 'surface', label: 'surface' },
  { key: 'ink', label: 'ink' },
  { key: 'inkMuted', label: 'muted' },
  { key: 'accent', label: 'accent' },
  { key: 'grid', label: 'grid' },
] as const;

export const ThemesView: React.FC = () => {
  const { project, applyTheme, selectView } = useWorkspace();
  const activeId = project.theme.id;

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-y-auto bg-[var(--studio-bg)]">
      <div className="flex items-center gap-3 border-b border-[var(--studio-border)] bg-[var(--studio-surface)] px-6 py-3">
        <button
          type="button"
          onClick={() => selectView('editor')}
          className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
        >
          <ArrowLeft size={14} strokeWidth={2} />
          Back to editor
        </button>
        <h2 className="text-[13px] font-semibold text-[var(--studio-ink)]">Themes</h2>
        <span className="ml-auto font-mono text-[11px] text-[var(--studio-ink-muted)]">
          {project.theme.name} active
        </span>
      </div>

      <div className="p-6">
        <div className="mb-5 max-w-[760px]">
          <Notice>
            Each theme is one configuration object: colors plus font stacks. The same composition
            components render every theme, so selecting a theme changes the preview and the exported
            clip without any separate implementation. Editing individual theme values is not
            implemented yet.
          </Notice>
        </div>

        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {THEMES.map((theme) => {
            const active = theme.id === activeId;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => applyTheme(theme)}
                className="group overflow-hidden rounded-sm border text-left transition-colors"
                style={{
                  borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                  backgroundColor: 'var(--studio-surface)',
                }}
              >
                <div
                  className="relative flex h-32 flex-col justify-between p-3"
                  style={{ backgroundColor: theme.colors.background }}
                >
                  <div
                    className="text-[15px] font-semibold tracking-tight"
                    style={{ color: theme.colors.ink }}
                  >
                    Title style
                  </div>
                  <div>
                    <div
                      className="mb-2 h-[3px] w-12"
                      style={{ backgroundColor: theme.colors.accent }}
                    />
                    <div
                      className="text-[11px]"
                      style={{ color: theme.colors.inkMuted }}
                    >
                      Body copy sample
                    </div>
                  </div>
                  {active ? (
                    <span
                      className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full"
                      style={{ backgroundColor: theme.colors.accent, color: '#FFFFFF' }}
                    >
                      <Check size={12} strokeWidth={3} />
                    </span>
                  ) : null}
                </div>

                <div className="flex items-center gap-1.5 border-t border-[var(--studio-border)] p-2.5">
                  {SWATCH_KEYS.map(({ key, label }) => (
                    <span
                      key={key}
                      title={`${key}: ${theme.colors[key]}`}
                      className="h-4 w-4 rounded-full border border-[var(--studio-border)]"
                      style={{ backgroundColor: theme.colors[key] }}
                    />
                  ))}
                  <span className="ml-auto font-mono text-[10px] text-[var(--studio-ink-muted)]">
                    {theme.colors.series.length} series colors
                  </span>
                </div>

                <div className="border-t border-[var(--studio-border)] p-3">
                  <div className="text-[13px] font-semibold text-[var(--studio-ink)]">
                    {theme.name}
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
                    {theme.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

