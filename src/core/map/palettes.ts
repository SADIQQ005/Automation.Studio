import type { MapColors, MapContent } from '../types';

/**
 * The colours drawn on top of the base map. Built the way newsroom and
 * documentary maps are: a quiet, neutral base so one strong accent carries the
 * story, a second contrasting colour for routes, and a short set of distinct,
 * colour-blind-friendly colours for when several areas are on screen at once.
 */
export interface MapAccents {
  /** The main highlight fill. */
  highlight: string;
  /** A darker edge of the same hue, so a filled shape keeps a crisp boundary. */
  highlightOutline: string;
  /** The advancing edge of a spreading fill. */
  front: string;
  /** Further highlight colours, used in turn when several areas appear in a sequence. */
  cycle: string[];
  marker: string;
  route: string;
  /** The dot that travels along a route as it draws. */
  traveler: string;
  /** Title and subtitle text. */
  title: string;
  /** Data map ramp: low, middle and high values, and countries with no value. */
  dataLow: string;
  dataMid: string;
  dataHigh: string;
  noData: string;
}

export interface MapPalette {
  id: string;
  name: string;
  description: string;
  colors: MapColors;
  accents: MapAccents;
}

/**
 * Starting points for the clean vector map. Every colour stays editable after
 * a palette is applied; editing one marks the style as custom.
 */
export const MAP_PALETTES: MapPalette[] = [
  {
    id: 'editorial',
    name: 'Editorial light',
    description:
      'The clean newsroom look: neutral grey land, pale blue-grey sea, white borders and one strong red-orange accent. Highlights, routes and labels stand out without fighting the base map.',
    colors: {
      background: '#F2F3F1',
      ocean: '#D9E3E9',
      land: '#E7E5E0',
      border: '#FFFFFF',
      coastline: '#B4C1C9',
      graticule: '#C9D5DC',
      river: '#B9CCD8',
      label: '#1B1D1F',
      labelHalo: '#FFFFFF',
      landPalette: ['#E3DFD7', '#DAD6CD', '#E9E6E0', '#D4D0C7', '#DFDCD4', '#E6E2DA', '#D1CDC4'],
    },
    accents: {
      highlight: '#F07B74',
      highlightOutline: '#C2413A',
      front: '#8E1F18',
      cycle: ['#F07B74', '#2F6EBA', '#E9A23B', '#2A9D8F', '#7B5EA7', '#C2477A'],
      marker: '#E5554E',
      route: '#2F6EBA',
      traveler: '#1B1D1F',
      title: '#111315',
      dataLow: '#E3EEF6',
      dataMid: '#6BA3D0',
      dataHigh: '#0B4F8A',
      noData: '#E7E5E0',
    },
  },
  {
    id: 'editorial-dark',
    name: 'Editorial dark',
    description:
      'Cinematic documentary look: charcoal land on a near-black sea, quiet borders and a warm amber accent that glows against the dark.',
    colors: {
      background: '#0D1015',
      ocean: '#11161D',
      land: '#2A3039',
      border: '#3D4551',
      coastline: '#55606E',
      graticule: '#1B222C',
      river: '#2B4560',
      label: '#F2F4F7',
      labelHalo: '#0D1015',
      landPalette: ['#2E353F', '#333A45', '#2A3039', '#373F4A', '#30373F', '#353D47', '#2C333C'],
    },
    accents: {
      highlight: '#FF8A80',
      highlightOutline: '#FFC4BE',
      front: '#FFE8E5',
      cycle: ['#FF8A80', '#4FA3E0', '#F2A93B', '#5CC49A', '#B38BE0', '#F27FB2'],
      marker: '#FF8A80',
      route: '#4FA3E0',
      traveler: '#FFFFFF',
      title: '#FFFFFF',
      dataLow: '#203247',
      dataMid: '#3F7FB5',
      dataHigh: '#F2A93B',
      noData: '#2A3039',
    },
  },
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
    accents: { highlight: '#D97736', highlightOutline: '#8A3F12', front: '#5A1E06', cycle: ['#D97736', '#4E7C7B', '#A63D2F', '#C9A227', '#6B5B95', '#3F6E9A'], marker: '#D97736', route: '#4E7C7B', traveler: '#202020', title: '#202020', dataLow: '#F4E3D3', dataMid: '#E9A46F', dataHigh: '#A8461A', noData: '#E4E1DA' },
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
    accents: { highlight: '#D6453D', highlightOutline: '#8E2620', front: '#5E1712', cycle: ['#D6453D', '#2D6CA8', '#E39B2D', '#3E9A6A', '#7E5BA6', '#C2477A'], marker: '#D6453D', route: '#2D6CA8', traveler: '#1F2A30', title: '#1F2A30', dataLow: '#F2EBD9', dataMid: '#E4A35B', dataHigh: '#9C3A1E', noData: '#E6E0D0' },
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
    accents: { highlight: '#F2A93B', highlightOutline: '#FFD38A', front: '#FFF1D6', cycle: ['#F2A93B', '#4FA3E0', '#E5604D', '#5CC49A', '#B38BE0', '#F27FB2'], marker: '#F2A93B', route: '#4FA3E0', traveler: '#FFFFFF', title: '#F2F4F7', dataLow: '#1D2C40', dataMid: '#3F7FB5', dataHigh: '#F2A93B', noData: '#26303F' },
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
    accents: { highlight: '#FFC857', highlightOutline: '#FFE7AE', front: '#FFFFFF', cycle: ['#FFC857', '#FF7A5C', '#9BE7C4', '#FFFFFF', '#C9A7FF', '#FF9FCB'], marker: '#FFC857', route: '#FF7A5C', traveler: '#FFFFFF', title: '#F2F8FF', dataLow: '#1E5A90', dataMid: '#6FA8DC', dataHigh: '#FFC857', noData: '#1A4E7E' },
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
    accents: { highlight: '#A63D2F', highlightOutline: '#6E2318', front: '#3D130C', cycle: ['#A63D2F', '#3F5E7A', '#B7862C', '#4F6B3A', '#6E4A6B', '#8C5A3C'], marker: '#A63D2F', route: '#3F5E7A', traveler: '#3A2E1F', title: '#3A2E1F', dataLow: '#EADBBF', dataMid: '#C48A55', dataHigh: '#7A3418', noData: '#E1D5BC' },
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
    accents: { highlight: '#D7263D', highlightOutline: '#8E1424', front: '#5C0B16', cycle: ['#D7263D', '#1F5FA8', '#F0A202', '#1B998B', '#6A4C93', '#C2477A'], marker: '#D7263D', route: '#1F5FA8', traveler: '#1A1A1A', title: '#1A1A1A', dataLow: '#F0F0EE', dataMid: '#9A9A96', dataHigh: '#2B2B2B', noData: '#E6E6E3' },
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
    accents: { highlight: '#D7263D', highlightOutline: '#8E1424', front: '#5C0B16', cycle: ['#D7263D', '#1F5FA8', '#F0A202', '#1B998B', '#6A4C93', '#C2477A'], marker: '#D7263D', route: '#1F5FA8', traveler: '#1E1E1E', title: '#1E1E1E', dataLow: '#FFF3C4', dataMid: '#F2A65A', dataHigh: '#B23A2E', noData: '#E6E0CC' },
  },
];

export const DEFAULT_MAP_PALETTE_ID = 'editorial';

export function mapPaletteById(id: string): MapPalette | undefined {
  return MAP_PALETTES.find((palette) => palette.id === id);
}

export function clonePaletteColors(palette: MapPalette): MapColors {
  return { ...palette.colors, landPalette: [...palette.colors.landPalette] };
}

/** The accent colours that go with a style: its palette's, or the default palette's once edited. */
export function mapAccentsFor(paletteId: string, colors?: Pick<MapColors, 'ocean' | 'land'>): MapAccents {
  const { accents } = accentPalette(paletteId, colors);
  return { ...accents, cycle: [...accents.cycle] };
}

/** The palette whose accents suit a style; an edited (custom) style borrows the light or dark editorial set. */
export function accentPalette(paletteId: string, colors?: Pick<MapColors, 'ocean' | 'land'>): MapPalette {
  const named = mapPaletteById(paletteId);
  if (named) return named;
  const dark = colors ? luminance(colors.land) < 0.35 && luminance(colors.ocean) < 0.35 : false;
  return mapPaletteById(dark ? 'editorial-dark' : DEFAULT_MAP_PALETTE_ID) ?? MAP_PALETTES[0];
}

function luminance(hex: string): number {
  const value = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!value) return 1;
  const n = parseInt(value[1], 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}


/**
 * Recolours everything drawn on the map to match a palette: highlights (each
 * group taking the next colour in turn), their outlines and spreading fronts,
 * markers, routes, the data map ramp and the title. Sizes, timings and text
 * are left alone.
 */
export function recolorMapContent(content: MapContent, palette: MapPalette): MapContent {
  const accents = palette.accents;
  const cycle = accents.cycle.length > 0 ? accents.cycle : [accents.highlight];
  return {
    ...content,
    highlights: content.highlights.map((highlight, index) => {
      const color = index === 0 ? accents.highlight : cycle[index % cycle.length];
      const primary = color === accents.highlight;
      return {
        ...highlight,
        color,
        outlineColor: primary ? accents.highlightOutline : highlight.fill ? shade(color, -0.35) : color,
        frontColor: primary ? accents.front : shade(color, -0.55),
      };
    }),
    markers: content.markers.map((marker) => ({ ...marker, color: accents.marker })),
    routes: content.routes.map((route) => ({ ...route, color: accents.route, travelerColor: accents.traveler })),
    choropleth: {
      ...content.choropleth,
      colorLow: accents.dataLow,
      colorMid: accents.dataMid,
      colorHigh: accents.dataHigh,
      noDataColor: accents.noData,
    },
    text: { ...content.text, color: accents.title, panelColor: palette.colors.background },
  };
}

/** Lightens (amount > 0) or darkens (amount < 0) a #rrggbb colour. */
export function shade(hex: string, amount: number): string {
  const value = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!value) return hex;
  const n = parseInt(value[1], 16);
  const channel = (shift: number) => {
    const c = (n >> shift) & 255;
    const next = amount >= 0 ? c + (255 - c) * amount : c * (1 + amount);
    return Math.round(Math.max(0, Math.min(255, next)));
  };
  return `#${[16, 8, 0].map((shift) => channel(shift).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}
