import type { MapColors } from '../types';

export interface MapPalette {
  id: string;
  name: string;
  description: string;
  colors: MapColors;
}

/**
 * Starting points for the clean vector map. Every colour stays editable after
 * a palette is applied; editing one marks the style as custom.
 */
export const MAP_PALETTES: MapPalette[] = [
  {
    id: 'paper',
    name: 'Warm paper',
    description: 'Off-white land on a soft grey sea, matching the default studio theme.',
    colors: {
      background: '#F7F5F0',
      ocean: '#DDE4E6',
      land: '#FBFAF6',
      border: '#C9C3B8',
      coastline: '#A8A196',
      graticule: '#D9D5CC',
      river: '#C3CDD3',
      label: '#202020',
      labelHalo: '#F7F5F0',
      landPalette: ['#F3E3D3', '#E9EDE1', '#E3E8EE', '#F1E9D2', '#EADFE6', '#E0ECEA', '#F4E6E0'],
    },
  },
  {
    id: 'atlas',
    name: 'Classic atlas',
    description: 'Blue sea with soft political colours, like a school atlas.',
    colors: {
      background: '#DCE9F0',
      ocean: '#B9D3E2',
      land: '#F2EBD9',
      border: '#8E8A80',
      coastline: '#6F8FA3',
      graticule: '#A7C3D3',
      river: '#7FA6BF',
      label: '#1F2A30',
      labelHalo: '#F2EBD9',
      landPalette: ['#E8D7A8', '#C9DDB4', '#F0C8A8', '#D8C4DE', '#F3E2A0', '#B9D7CF', '#EBB9B4'],
    },
  },
  {
    id: 'night',
    name: 'Night',
    description: 'Dark navy sea and charcoal land for dramatic, high-contrast scenes.',
    colors: {
      background: '#0B1220',
      ocean: '#0F1A2C',
      land: '#26303F',
      border: '#465263',
      coastline: '#5C6B80',
      graticule: '#1C2840',
      river: '#2E4A6B',
      label: '#E8ECF2',
      labelHalo: '#0B1220',
      landPalette: ['#2E3A4C', '#33404F', '#2A3646', '#394555', '#303C4D', '#36424F', '#2C3849'],
    },
  },
  {
    id: 'blueprint',
    name: 'Blueprint',
    description: 'Deep blue with pale line work, for technical or trade explainers.',
    colors: {
      background: '#123A63',
      ocean: '#164674',
      land: '#1E5A90',
      border: '#7FB2E0',
      coastline: '#CFE6FA',
      graticule: '#2C5F92',
      river: '#5E9BD2',
      label: '#F2F8FF',
      labelHalo: '#123A63',
      landPalette: ['#1E5A90', '#23639C', '#1A5285', '#2869A3', '#205E95', '#2A6EA8', '#1C568B'],
    },
  },
  {
    id: 'archival',
    name: 'Archival',
    description: 'Sepia paper tones for history-led stories.',
    colors: {
      background: '#E9DFC9',
      ocean: '#D9CBAE',
      land: '#F1E7D2',
      border: '#9C8B6E',
      coastline: '#7D6C51',
      graticule: '#CDBE9F',
      river: '#A8987A',
      label: '#3A2E1F',
      labelHalo: '#F1E7D2',
      landPalette: ['#E8D4B0', '#DCCBA6', '#EADBBF', '#D6C29C', '#E4CFA8', '#DDD0B2', '#E9D9B6'],
    },
  },
  {
    id: 'mono',
    name: 'Monochrome',
    description: 'Neutral greys so highlights and data carry all the colour.',
    colors: {
      background: '#F4F4F2',
      ocean: '#FFFFFF',
      land: '#D9D9D6',
      border: '#FFFFFF',
      coastline: '#B5B5B0',
      graticule: '#EBEBE8',
      river: '#E0E0DC',
      label: '#1A1A1A',
      labelHalo: '#FFFFFF',
      landPalette: ['#D2D2CE', '#DCDCD8', '#C8C8C3', '#E2E2DE', '#CDCDC8', '#D7D7D2', '#C3C3BE'],
    },
  },
  {
    id: 'political',
    name: 'Political',
    description: 'Bright, distinct country colours with white borders.',
    colors: {
      background: '#EAF2F7',
      ocean: '#CFE3EE',
      land: '#F0E6C8',
      border: '#FFFFFF',
      coastline: '#9BB8C9',
      graticule: '#BCD5E3',
      river: '#9BC3DA',
      label: '#1E1E1E',
      labelHalo: '#FFFFFF',
      landPalette: ['#F2B880', '#A8D5A2', '#F6E27F', '#C5A3D9', '#8EC5E8', '#F29E9E', '#B5D99C'],
    },
  },
];

export const DEFAULT_MAP_PALETTE_ID = 'paper';

export function mapPaletteById(id: string): MapPalette | undefined {
  return MAP_PALETTES.find((palette) => palette.id === id);
}

export function clonePaletteColors(palette: MapPalette): MapColors {
  return { ...palette.colors, landPalette: [...palette.colors.landPalette] };
}
