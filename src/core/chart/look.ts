import type { ChartContent, ChartLook, ChartType } from '../types';

export interface ChartPalette {
  id: string;
  name: string;
  description: string;
  /** Distinct colours, in the order series or categories take them. */
  colors: string[];
  accent: string;
  /** The background the palette was designed on, offered as a one-click match. */
  background: string;
}

/**
 * Palettes in the style of the charts used by economics newsrooms and
 * explainer channels: a calm background, a few strong, clearly different
 * colours (ordered so the first two never look alike), and one red accent
 * kept for pointing things out.
 */
export const CHART_PALETTES: ChartPalette[] = [
  {
    id: 'marginal',
    name: 'Marginal Notes',
    description: 'Navy ink, slate blue, ochre and teal on paper white, with the red pen kept for call-outs. The channel look.',
    colors: ['#1E2840', '#5B7DB1', '#E0A526', '#3F8C84', '#8A5A7A', '#9AA046', '#B98B5E', '#8A8F99'],
    accent: '#C8402B',
    background: '#FCFBF8',
  },
  {
    id: 'newsroom',
    name: 'Newsroom',
    description: 'Deep blue, sky, teal and gold on warm white, with a red accent for call-outs. The classic economics-chart look.',
    colors: ['#006BA2', '#3EBCD2', '#379A8B', '#EBB434', '#B4BA39', '#9A607F', '#D1B07C', '#758D99'],
    accent: '#E3120B',
    background: '#F6F4EF',
  },
  {
    id: 'salmon',
    name: 'Salmon paper',
    description: 'Navy, rose, sky and claret on a pale salmon page, like a business newspaper.',
    colors: ['#0F5499', '#EB5E8D', '#70DCE6', '#990F3D', '#96CC28', '#FF7FAA', '#593380', '#00A0DD'],
    accent: '#CC0000',
    background: '#FFF1E5',
  },
  {
    id: 'explainer',
    name: 'Explainer bold',
    description: 'Saturated, friendly colours for YouTube explainers; each one stands out on its own.',
    colors: ['#E4572E', '#29335C', '#F3A712', '#4CB5AE', '#8E5572', '#669BBC', '#A8C686', '#C1666B'],
    accent: '#E4572E',
    background: '#FAF7F2',
  },
  {
    id: 'colorblind',
    name: 'Colour-blind safe',
    description: 'The Okabe–Ito set: every colour stays distinct for viewers with any common colour blindness.',
    colors: ['#0072B2', '#E69F00', '#009E73', '#D55E00', '#CC79A7', '#56B4E9', '#F0E442', '#000000'],
    accent: '#D55E00',
    background: '#FFFFFF',
  },
  {
    id: 'categorical',
    name: 'Classic categorical',
    description: 'Ten balanced, medium-strength colours that suit charts with many bars or slices.',
    colors: ['#4E79A7', '#F28E2B', '#E15759', '#76B7B2', '#59A14F', '#EDC948', '#B07AA1', '#FF9DA7', '#9C755F', '#BAB0AC'],
    accent: '#E15759',
    background: '#FFFFFF',
  },
  {
    id: 'documentary-dark',
    name: 'Documentary dark',
    description: 'Bright lines and bars on near-black for cinematic, dramatic scenes.',
    colors: ['#4FA3E0', '#F2A93B', '#5CC49A', '#FF8A80', '#B38BE0', '#F27FB2', '#E6E1D3', '#7FD1E0'],
    accent: '#FF5A4E',
    background: '#111418',
  },
  {
    id: 'muted',
    name: 'Muted grey + one',
    description: 'Everything in quiet greys except the first series, for a single-message chart.',
    colors: ['#C8102E', '#8C8C8C', '#B3B3B3', '#5E5E5E', '#D0D0D0', '#727272', '#A0A0A0', '#444444'],
    accent: '#C8102E',
    background: '#F7F7F5',
  },
];

export const DEFAULT_CHART_PALETTE_ID = 'marginal';

export function chartPaletteById(id: string): ChartPalette | undefined {
  return CHART_PALETTES.find((palette) => palette.id === id);
}

export function defaultChartLook(): ChartLook {
  const palette = chartPaletteById(DEFAULT_CHART_PALETTE_ID) ?? CHART_PALETTES[0];
  return {
    paletteId: palette.id,
    colors: [...palette.colors],
    colorBy: 'auto',
    accentColor: palette.accent,
    accentTag: true,
    lineWidth: 6,
    endLabelNames: true,
    verticalGridlines: false,
    barRadius: 3,
    sliceGap: 3,
  };
}

/** The look with a palette applied; the finish settings are kept. */
export function lookWithPalette(look: ChartLook, palette: ChartPalette): ChartLook {
  return { ...look, paletteId: palette.id, colors: [...palette.colors], accentColor: palette.accent };
}

/**
 * Whether colours follow the category rather than the series. "Auto" gives a
 * single-series bar chart a different colour for every bar, and a pie a
 * colour per slice; lines always follow their series.
 */
export function colorsByCategory(look: Pick<ChartLook, 'colorBy'>, chartType: ChartType, seriesCount: number): boolean {
  if (chartType === 'line') return false;
  if (chartType === 'pie') return true;
  if (look.colorBy === 'category') return true;
  if (look.colorBy === 'series') return false;
  return seriesCount <= 1;
}

export function resolvedLook(content: Pick<ChartContent, 'look'>): ChartLook {
  return content.look ?? defaultChartLook();
}

/** The colour of one series or category from the look's list, repeating if there are more than colours. */
export function lookColor(look: ChartLook, index: number): string {
  const colors = look.colors.length > 0 ? look.colors : defaultChartLook().colors;
  return colors[((index % colors.length) + colors.length) % colors.length];
}
