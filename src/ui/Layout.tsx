import React from 'react';
import { useWorkspace } from '../core/store';
import { isDarkColor } from '../core/utils';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { project } = useWorkspace();
  const colors = project.theme.colors;

  const rootStyle: React.CSSProperties & Record<string, string> = {
    fontFamily: project.theme.typography.body,
    colorScheme: isDarkColor(colors.background) ? 'dark' : 'light',
    '--studio-bg': colors.background,
    '--studio-surface': colors.surface,
    '--studio-ink': colors.ink,
    '--studio-ink-muted': colors.inkMuted,
    '--studio-accent': colors.accent,
    '--studio-border': colors.border,
    '--studio-grid': colors.grid,
  };

  return (
    <div
      style={rootStyle}
      className="flex h-screen w-full flex-col overflow-hidden bg-[var(--studio-bg)] text-[var(--studio-ink)]"
    >
      {children}
    </div>
  );
};
