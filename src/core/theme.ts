import type { ThemeSettings } from './types';
import { SANS_FONT_STACK, SERIF_FONT_STACK } from './fonts';

export const THEMES: ThemeSettings[] = [
  {
    id: 'marginal-notes',
    name: 'Marginal Notes',
    description: 'Default studio theme. Navy ink on paper white, serif titles, a red pen for call-outs and a yellow highlighter.',
    colors: {
      background: '#FCFBF8',
      surface: '#FFFFFF',
      ink: '#1E2840',
      inkMuted: '#5C6478',
      accent: '#C8402B',
      border: '#E3E1DA',
      grid: '#E4E2DB',
      highlight: '#FFDF5E',
      series: ['#1E2840', '#5B7DB1', '#E0A526', '#3F8C84', '#8A5A7A'],
    },
    typography: {
      display: SERIF_FONT_STACK,
      body: SANS_FONT_STACK,
      mono: 'ui-monospace, SFMono-Regular, monospace',
    },
  },
  {
    id: 'documentary-warm',
    name: 'Warm Documentary',
    description: 'Warm off-white paper with restrained orange.',
    colors: {
      background: '#F7F5F0',
      surface: '#FCFBF8',
      ink: '#202020',
      inkMuted: '#6B6862',
      accent: '#D97736',
      border: '#E4DFD5',
      grid: '#DEDAD0',
      highlight: '#F2C9A6',
      series: ['#202020', '#D97736', '#6B6862', '#4E7C7B', '#A63D2F'],
    },
    typography: {
      display: SANS_FONT_STACK,
      body: SANS_FONT_STACK,
      mono: 'ui-monospace, SFMono-Regular, monospace',
    },
  },
  {
    id: 'minimalist-economics',
    name: 'Minimalist Economics',
    description: 'Cool neutral ground, deep blue accent, thin rules. Built for numeric graphics.',
    colors: {
      background: '#FAFAFA',
      surface: '#FFFFFF',
      ink: '#101418',
      inkMuted: '#5C6670',
      accent: '#1D4E89',
      border: '#E3E6E9',
      grid: '#E8EBEE',
      highlight: '#C8D9ED',
      series: ['#1D4E89', '#101418', '#5C6670', '#2E7D6E', '#9A3B3B'],
    },
    typography: {
      display: SANS_FONT_STACK,
      body: SANS_FONT_STACK,
      mono: 'ui-monospace, SFMono-Regular, monospace',
    },
  },
  {
    id: 'bold-editorial',
    name: 'Bold Editorial',
    description: 'Near-black field, oversized type, signal orange. For chapter openers.',
    colors: {
      background: '#111111',
      surface: '#1A1A1A',
      ink: '#F5F3EE',
      inkMuted: '#9C9890',
      accent: '#FF5A1F',
      border: '#2C2C2C',
      grid: '#262626',
      highlight: '#4A2A18',
      series: ['#F5F3EE', '#FF5A1F', '#9C9890', '#5BB3A7', '#E0B341'],
    },
    typography: {
      display: SANS_FONT_STACK,
      body: SANS_FONT_STACK,
      mono: 'ui-monospace, SFMono-Regular, monospace',
    },
  },
  {
    id: 'archival-document',
    name: 'Archival Document',
    description: 'Aged paper tone, sepia ink. For scans, clippings and document plates.',
    colors: {
      background: '#EFE7D6',
      surface: '#F6F0E2',
      ink: '#2B2118',
      inkMuted: '#7A6A55',
      accent: '#8A5A2B',
      border: '#D9CDB6',
      grid: '#E0D5BE',
      highlight: '#E4CFA8',
      series: ['#2B2118', '#8A5A2B', '#7A6A55', '#4C6B57', '#8C3B2E'],
    },
    typography: {
      display: SANS_FONT_STACK,
      body: SANS_FONT_STACK,
      mono: 'ui-monospace, SFMono-Regular, monospace',
    },
  },
];

export const DEFAULT_THEME = THEMES[0];

export function findTheme(id: string): ThemeSettings {
  return THEMES.find((theme) => theme.id === id) ?? DEFAULT_THEME;
}
