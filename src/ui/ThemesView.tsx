import React from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { useWorkspace } from '../core/store';
import { THEMES } from '../core/theme';
import { FONT_PAIRS, fontFace } from '../core/fonts';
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
  const { project, applyTheme, applyFontPair, selectView } = useWorkspace();
  const activeId = project.theme.id;
  const activePair = project.theme.typography.pair ?? null;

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

      <div className="border-b border-[var(--studio-border)] p-6">
        <h3 className="mb-1 text-[13px] font-semibold text-[var(--studio-ink)]">Font pair</h3>
        <p className="mb-4 max-w-[760px] text-[11px] leading-snug text-[var(--studio-ink-muted)]">
          One pair sets titles, body text and accents in every module and every render. A beat can switch pairs for its part of the
          story with <span className="font-mono">fonts impact/poppins</span>, or set one face on a single element with{' '}
          <span className="font-mono">| font bebas</span>.
          {!activePair ? ' This project still uses its older fonts; pick a pair to bring it in line.' : ''}
        </p>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
          {FONT_PAIRS.map((pair) => {
            const active = pair.id === activePair;
            const faces = [fontFace(pair.display), fontFace(pair.body), fontFace(pair.accent)];
            const standIns = faces.filter((face, index) => face.source === 'licensed' && faces.findIndex((other) => other.id === face.id) === index);
            return (
              <button
                key={pair.id}
                type="button"
                onClick={() => applyFontPair(pair.id)}
                className="relative overflow-hidden rounded-sm border bg-[var(--studio-surface)] p-3 text-left transition-colors"
                style={{ borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)' }}
              >
                <div className="truncate text-[26px] leading-tight text-[var(--studio-ink)]" style={{ fontFamily: faces[0].stack, fontWeight: faces[0].source === 'bundled' ? 700 : 400 }}>
                  The Price of Rice
                </div>
                <div className="mt-1 text-[12px] leading-snug text-[var(--studio-ink)]" style={{ fontFamily: faces[1].stack }}>
                  In 1978 a farmer earned less than a dollar a week.
                </div>
                <div className="mt-1 truncate text-[18px] text-[var(--studio-ink-muted)]" style={{ fontFamily: faces[2].stack }}>
                  Deng Xiaoping, 1978
                </div>
                <div className="mt-3 border-t border-[var(--studio-border)] pt-2">
                  <div className="text-[12px] font-semibold text-[var(--studio-ink)]">{pair.label}</div>
                  <p className="mt-0.5 text-[10.5px] leading-snug text-[var(--studio-ink-muted)]">{pair.mood}</p>
                  {standIns.length ? (
                    <p className="mt-1 text-[10px] leading-snug text-[var(--studio-ink-muted)]">
                      {standIns.map((face) => `${face.label} is a paid font: ${face.standIn} stands in until it is installed.`).join(' ')}
                    </p>
                  ) : null}
                </div>
                {active ? (
                  <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full" style={{ backgroundColor: 'var(--studio-accent)', color: '#FFFFFF' }}>
                    <Check size={12} strokeWidth={3} />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-6">
        <div className="mb-5 max-w-[760px]">
          <Notice>
            Each theme is one set of colours; the font pair above is chosen separately and kept when you switch theme. The same composition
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

