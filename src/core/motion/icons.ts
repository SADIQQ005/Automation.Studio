/**
 * Built-in sketch icons, drawn in code so a scene needs no uploads: buildings,
 * transport, energy, money, industry and charts, in the hand-inked documentary
 * style. Each is an SVG in a 200×200 box, coloured from the scene's palette so
 * it always matches, and small enough to cost nothing to render.
 */

export interface IconColors {
  ink: string;
  /** Light fill (walls, bodies). */
  light: string;
  /** Mid fill (roofs, shadows). */
  mid: string;
  accent: string;
}

/** Navy ink with cool blue-grey fills and a yellow highlight, to sit on the Marginal Notes page. */
export const DEFAULT_ICON_COLORS: IconColors = { ink: '#1E2840', light: '#EEF2F7', mid: '#BCC8D8', accent: '#F2C230' };

type Draw = (c: IconColors) => string;

interface IconDef {
  label: string;
  /** Other words a beat might use for it. */
  aliases: string[];
  draw: Draw;
}

/* --------------------------- drawing helpers -------------------------- */

const r = (x: number, y: number, w: number, h: number, fill: string, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
const p = (d: string, fill = 'none', extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const c = (x: number, y: number, radius: number, fill: string, extra = '') => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}" ${extra}/>`;
const l = (x1: number, y1: number, x2: number, y2: number, extra = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${extra}/>`;
const e = (x: number, y: number, rx: number, ry: number, fill: string, extra = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;

/** Diagonal pen hatching clipped to a rectangle, for shade. */
const hatch = (x: number, y: number, w: number, h: number, step = 7) => {
  const lines: string[] = [];
  for (let i = -h; i < w; i += step) {
    const x1 = Math.max(x, x + i);
    const y1 = y + (x1 - (x + i));
    const x2 = Math.min(x + w, x + i + h);
    const y2 = y + (x2 - (x + i));
    if (x2 > x1) lines.push(l(x1, y1, x2, y2));
  }
  return `<g stroke-width="1.2" opacity="0.55">${lines.join('')}</g>`;
};

const windows = (x: number, y: number, cols: number, rows: number, w: number, h: number, gx: number, gy: number, fill: string) => {
  const out: string[] = [];
  for (let row = 0; row < rows; row += 1) for (let col = 0; col < cols; col += 1) out.push(r(x + col * gx, y + row * gy, w, h, fill, 'stroke-width="2"'));
  return out.join('');
};

const ground = (y = 184) => l(14, y, 186, y);
const smoke = (x: number, y: number, k: IconColors) =>
  `<g stroke-width="2.2">${c(x + 4, y - 8, 9, k.light)}${c(x + 16, y - 22, 12, k.light)}${c(x + 32, y - 34, 9, k.light)}</g>`;

/* ------------------------------- icons ------------------------------- */

const ICONS: Record<string, IconDef> = {
  factory: {
    label: 'Factory',
    aliases: ['industry', 'plant', 'manufacturing', 'mill', 'works'],
    draw: (k) =>
      r(22, 104, 156, 80, k.light) +
      p('M22 104 L61 78 L61 104 Z M61 104 L100 78 L100 104 Z M100 104 L139 78 L139 104 Z M139 104 L178 78 L178 104 Z', k.mid) +
      r(40, 40, 14, 64, k.mid) + r(72, 52, 12, 52, k.mid) + smoke(40, 40, k) +
      hatch(22, 104, 156, 80, 9) + windows(34, 120, 6, 1, 14, 18, 23, 0, k.mid) + r(88, 150, 24, 34, k.mid) + ground(),
  },
  office: {
    label: 'Office building',
    aliases: ['building', 'company', 'headquarters', 'hq', 'corporation', 'business'],
    draw: (k) =>
      r(50, 30, 100, 154, k.light) + r(150, 70, 30, 114, k.mid) + hatch(150, 70, 30, 114, 7) +
      windows(60, 42, 4, 8, 14, 10, 22, 16, k.mid) + r(86, 160, 28, 24, k.mid) + ground(),
  },
  skyscrapers: {
    label: 'City skyline',
    aliases: ['city', 'skyline', 'downtown', 'urban', 'financial district', 'towers'],
    draw: (k) =>
      r(20, 90, 36, 94, k.mid) + r(56, 40, 40, 144, k.light) + p('M76 40 L76 18', 'none') + r(96, 70, 34, 114, k.mid) + r(130, 26, 36, 158, k.light) + r(166, 104, 18, 80, k.mid) +
      hatch(96, 70, 34, 114, 7) + windows(62, 52, 3, 8, 7, 8, 11, 15, k.mid) + windows(136, 38, 3, 9, 7, 8, 10, 15, k.mid) + ground(),
  },
  bank: {
    label: 'Bank',
    aliases: ['central bank', 'finance', 'treasury', 'banking', 'federal reserve'],
    draw: (k) =>
      p('M18 74 L100 26 L182 74 Z', k.mid) + r(26, 74, 148, 14, k.light) + [40, 72, 104, 136].map((x) => r(x, 92, 20, 70, k.light)).join('') +
      r(20, 162, 160, 10, k.mid) + r(14, 172, 172, 12, k.light) + c(100, 56, 9, k.accent, 'stroke-width="2"'),
  },
  government: {
    label: 'Government',
    aliases: ['parliament', 'capitol', 'congress', 'state', 'ministry', 'politics', 'reichstag', 'senate'],
    draw: (k) =>
      p('M64 92 Q100 30 136 92 Z', k.mid) + l(100, 46, 100, 20) + p('M100 20 L118 26 L100 32', k.accent) + r(56, 92, 88, 10, k.light) +
      r(20, 102, 160, 70, k.light) + hatch(20, 102, 160, 70, 10) + [34, 58, 82, 106, 130, 154].map((x) => r(x, 110, 12, 54, k.light)).join('') + r(14, 172, 172, 12, k.mid),
  },
  house: {
    label: 'House',
    aliases: ['home', 'housing', 'property', 'real estate', 'mortgage'],
    draw: (k) =>
      p('M30 96 L100 40 L170 96 Z', k.mid) + r(130, 50, 16, 30, k.mid) + r(44, 96, 112, 88, k.light) + hatch(44, 96, 112, 88, 9) +
      r(60, 116, 26, 24, k.light) + r(114, 116, 26, 24, k.light) + r(88, 142, 24, 42, k.mid) + ground(),
  },
  warehouse: {
    label: 'Warehouse',
    aliases: ['logistics', 'storage', 'distribution', 'depot'],
    draw: (k) =>
      p('M16 96 Q100 56 184 96 Z', k.mid) + r(16, 96, 168, 88, k.light) + hatch(16, 96, 168, 88, 9) +
      [30, 76, 122].map((x) => r(x, 122, 40, 62, k.mid) + [0, 1, 2, 3].map((i) => l(x, 130 + i * 13, x + 40, 130 + i * 13, 'stroke-width="1.5"')).join('')).join('') + ground(),
  },
  shop: {
    label: 'Shop',
    aliases: ['store', 'retail', 'market', 'consumer', 'shopping'],
    draw: (k) =>
      r(30, 90, 140, 94, k.light) + [0, 1, 2, 3, 4, 5, 6].map((i) => p(`M${30 + i * 20} 70 h20 v20 a10 10 0 0 1 -20 0 Z`, i % 2 ? k.light : k.accent)).join('') +
      r(42, 110, 64, 44, k.light) + r(118, 110, 38, 74, k.mid) + ground(),
  },
  hospital: {
    label: 'Hospital',
    aliases: ['healthcare', 'health', 'clinic'],
    draw: (k) => r(40, 50, 120, 134, k.light) + r(90, 64, 20, 50, k.accent) + r(75, 79, 50, 20, k.accent) + windows(52, 128, 4, 1, 16, 16, 28, 0, k.mid) + r(86, 154, 28, 30, k.mid) + ground(),
  },
  school: {
    label: 'School',
    aliases: ['university', 'education', 'college', 'academy'],
    draw: (k) =>
      p('M20 90 L100 50 L180 90 Z', k.mid) + r(28, 90, 144, 94, k.light) + hatch(28, 90, 144, 94, 10) + r(92, 24, 16, 26, k.light) + p('M108 26 L128 32 L108 38', k.accent) +
      windows(40, 104, 5, 2, 16, 18, 26, 30, k.mid) + r(88, 152, 24, 32, k.mid) + ground(),
  },
  port: {
    label: 'Port crane',
    aliases: ['harbour', 'harbor', 'container port', 'crane', 'shipping', 'trade', 'exports', 'imports'],
    draw: (k) =>
      p('M40 184 L56 70 L72 184 M48 130 L64 130', 'none') + r(40, 58, 140, 14, k.mid) + l(150, 72, 150, 112) + r(138, 112, 26, 18, k.accent) +
      [0, 1, 2].map((i) => r(96 + i * 0, 150 - i * 0, 0, 0, k.mid)).join('') +
      r(92, 152, 30, 32, k.light) + r(122, 152, 30, 32, k.mid) + r(152, 152, 30, 32, k.light) + r(107, 128, 30, 24, k.mid) + ground(),
  },
  ship: {
    label: 'Cargo ship',
    aliases: ['container ship', 'vessel', 'freight', 'boat'],
    draw: (k) =>
      p('M14 128 L186 128 L166 168 L34 168 Z', k.mid) + hatch(34, 128, 132, 40, 8) +
      [0, 1, 2, 3, 4].map((i) => r(40 + i * 22, 102, 20, 26, i % 2 ? k.accent : k.light)).join('') + [0, 1, 2].map((i) => r(51 + i * 22, 80, 20, 22, k.light)).join('') +
      r(150, 84, 22, 44, k.light) + p('M10 178 q15 -8 30 0 t30 0 t30 0 t30 0 t30 0 t30 0', 'none', 'stroke-width="2"'),
  },
  truck: {
    label: 'Truck',
    aliases: ['lorry', 'haulage', 'transport', 'delivery'],
    draw: (k) => r(16, 76, 112, 74, k.light) + hatch(16, 76, 112, 74, 9) + p('M128 98 L166 98 L184 124 L184 150 L128 150 Z', k.mid) + r(140, 106, 22, 18, k.light) + c(48, 156, 14, k.mid) + c(150, 156, 14, k.mid) + c(48, 156, 5, k.light) + c(150, 156, 5, k.light) + ground(172),
  },
  car: {
    label: 'Car',
    aliases: ['automobile', 'vehicle', 'auto', 'cars', 'automotive'],
    draw: (k) =>
      p('M18 136 L30 106 L64 100 L88 74 L136 74 L160 100 L182 108 L184 136 Z', k.light) + p('M70 100 L92 80 L112 80 L112 100 Z M118 100 L118 80 L134 80 L152 100 Z', k.mid) +
      c(56, 140, 17, k.mid) + c(150, 140, 17, k.mid) + c(56, 140, 6, k.light) + c(150, 140, 6, k.light) + ground(160),
  },
  'electric-car': {
    label: 'Electric car',
    aliases: ['ev', 'electric vehicle', 'tesla', 'byd'],
    draw: (k) =>
      p('M18 136 L30 106 L64 100 L88 74 L136 74 L160 100 L182 108 L184 136 Z', k.light) + p('M70 100 L92 80 L112 80 L112 100 Z M118 100 L118 80 L134 80 L152 100 Z', k.mid) +
      c(56, 140, 17, k.mid) + c(150, 140, 17, k.mid) + p('M98 106 L90 122 L102 122 L94 138 L112 116 L100 116 L106 106 Z', k.accent, 'stroke-width="2"') + ground(160),
  },
  train: {
    label: 'Train',
    aliases: ['railway', 'rail', 'high speed rail', 'locomotive'],
    draw: (k) =>
      p('M20 70 L150 70 Q186 74 186 120 L186 150 L20 150 Z', k.light) + hatch(20, 120, 166, 30, 8) + windows(32, 84, 5, 1, 18, 22, 26, 0, k.mid) +
      r(20, 128, 166, 8, k.accent) + c(50, 160, 10, k.mid) + c(150, 160, 10, k.mid) + l(10, 174, 190, 174, 'stroke-width="4"'),
  },
  plane: {
    label: 'Plane',
    aliases: ['aircraft', 'airline', 'aviation', 'flight', 'airport'],
    draw: (k) =>
      p('M20 108 Q20 92 46 92 L160 92 Q186 96 186 104 Q186 112 160 116 L46 116 Q20 116 20 108 Z', k.light) + p('M80 98 L118 98 L84 52 L70 52 Z M84 112 L118 112 L84 156 L70 156 Z', k.mid) +
      p('M30 96 L18 70 L32 70 L46 92 Z', k.mid) + windows(130, 100, 3, 1, 6, 6, 10, 0, k.mid),
  },
  'oil-barrel': {
    label: 'Oil barrel',
    aliases: ['oil', 'crude', 'petroleum', 'barrel', 'fuel'],
    draw: (k) =>
      p('M54 40 L146 40 L146 166 L54 166 Z', k.mid) + e(100, 40, 46, 12, k.light) + p('M54 166 a46 12 0 0 0 92 0', k.mid) + hatch(54, 40, 92, 126, 8) +
      p('M54 80 a46 10 0 0 0 92 0 M54 124 a46 10 0 0 0 92 0', 'none') + p('M100 96 q-12 14 0 22 q12 -8 0 -22 Z', k.accent, 'stroke-width="2"'),
  },
  'oil-pump': {
    label: 'Oil pump',
    aliases: ['pumpjack', 'oil well', 'drilling', 'oil field', 'opec'],
    draw: (k) =>
      p('M60 184 L84 96 L108 184', 'none') + p('M22 82 L160 62 L164 76 L26 96 Z', k.mid) + p('M14 74 Q4 92 22 104 L30 90 Z', k.light) + l(160, 72, 160, 150) + r(150, 150, 22, 34, k.light) +
      c(84, 86, 7, k.light) + r(110, 150, 30, 34, k.mid) + c(125, 140, 14, k.light) + ground(),
  },
  'power-plant': {
    label: 'Power plant',
    aliases: ['cooling tower', 'nuclear', 'energy', 'electricity', 'power station', 'coal plant'],
    draw: (k) =>
      p('M40 184 Q58 120 46 64 L102 64 Q90 120 108 184 Z', k.light) + hatch(46, 64, 62, 120, 9) + `<g stroke-width="2.2">${c(66, 50, 12, k.light)}${c(86, 38, 15, k.light)}${c(106, 26, 11, k.light)}</g>` +
      p('M140 184 L152 70 L164 184 M144 120 L160 120 M146 96 L158 96', 'none') + l(130, 90, 176, 90) + p('M176 90 Q190 120 196 150', 'none', 'stroke-width="1.5"') + ground(),
  },
  'wind-turbine': {
    label: 'Wind turbine',
    aliases: ['wind', 'wind farm', 'renewables', 'green energy'],
    draw: (k) =>
      p('M94 184 L98 70 L102 70 L106 184 Z', k.light) + c(100, 66, 7, k.mid) + p('M100 66 L96 14 L104 14 Z', k.light) + p('M100 66 L146 92 L141 99 Z', k.light) + p('M100 66 L56 94 L52 87 Z', k.light) +
      p('M150 184 L152 128 L154 184', 'none') + c(152, 126, 3, k.mid) + p('M152 126 l-3 -22 M152 126 l18 10 M152 126 l-16 12', 'none', 'stroke-width="2"') + ground(),
  },
  'solar-panel': {
    label: 'Solar panel',
    aliases: ['solar', 'solar power', 'photovoltaic'],
    draw: (k) =>
      p('M30 120 L70 64 L180 64 L150 120 Z', k.mid) + [1, 2, 3].map((i) => l(30 + i * 30, 120, 70 + i * 27.5, 64, 'stroke-width="1.5"')).join('') + l(50, 92, 165, 92, 'stroke-width="1.5"') +
      l(96, 120, 96, 170) + l(70, 184, 122, 184) + c(46, 36, 14, k.accent, 'stroke-width="2"') + [0, 1, 2, 3, 4, 5].map((i) => { const a = (i * Math.PI) / 3; return l(46 + Math.cos(a) * 20, 36 + Math.sin(a) * 20, 46 + Math.cos(a) * 28, 36 + Math.sin(a) * 28, 'stroke-width="2"'); }).join(''),
  },
  battery: {
    label: 'Battery',
    aliases: ['battery pack', 'cell', 'storage', 'lithium'],
    draw: (k) => r(30, 64, 130, 80, k.light) + r(160, 88, 14, 32, k.mid) + r(40, 74, 72, 60, k.accent, 'opacity="0.85"') + hatch(112, 74, 38, 60, 7) + p('M92 84 L76 106 L92 106 L80 126 L108 98 L92 98 L102 84 Z', k.light, 'stroke-width="2"'),
  },
  chip: {
    label: 'Chip',
    aliases: ['semiconductor', 'microchip', 'processor', 'tech', 'technology', 'ai'],
    draw: (k) =>
      r(52, 52, 96, 96, k.mid) + r(72, 72, 56, 56, k.light) + hatch(72, 72, 56, 56, 7) +
      [0, 1, 2, 3, 4].map((i) => l(62 + i * 19, 52, 62 + i * 19, 32) + l(62 + i * 19, 148, 62 + i * 19, 168) + l(52, 62 + i * 19, 32, 62 + i * 19) + l(148, 62 + i * 19, 168, 62 + i * 19)).join('') + c(88, 88, 4, k.accent),
  },
  gear: {
    label: 'Gear',
    aliases: ['machinery', 'engineering', 'industry 4.0', 'mechanism', 'cog'],
    draw: (k) => {
      const teeth = Array.from({ length: 10 }, (_, i) => {
        const a = (i * Math.PI) / 5;
        const x = 100 + Math.cos(a) * 66;
        const y = 100 + Math.sin(a) * 66;
        return `<rect x="${x - 10}" y="${y - 10}" width="20" height="20" fill="${k.mid}" transform="rotate(${(a * 180) / Math.PI} ${x} ${y})"/>`;
      }).join('');
      return teeth + c(100, 100, 58, k.light) + hatch(60, 60, 80, 80, 9) + c(100, 100, 22, k.mid);
    },
  },
  engine: {
    label: 'Engine',
    aliases: ['combustion engine', 'motor', 'petrol engine', 'diesel'],
    draw: (k) =>
      r(40, 80, 110, 80, k.light) + hatch(40, 80, 110, 80, 8) + [0, 1, 2].map((i) => r(52 + i * 32, 48, 26, 32, k.mid)).join('') + r(150, 96, 30, 44, k.mid) + c(36, 128, 18, k.mid) + c(36, 128, 6, k.light) +
      l(40, 160, 40, 176) + l(150, 160, 150, 176) + l(30, 176, 160, 176),
  },
  coins: {
    label: 'Coins',
    aliases: ['money', 'cash', 'cost', 'costs', 'wages', 'labour costs', 'labor costs', 'price', 'prices'],
    draw: (k) =>
      [[60, 4], [104, 6], [148, 2]].map(([x, n]) => Array.from({ length: n }, (_, i) => e(x, 168 - i * 16, 34, 11, i === n - 1 ? k.light : k.mid)).join('')).join('') + ground(184),
  },
  'money-bag': {
    label: 'Money bag',
    aliases: ['wealth', 'savings', 'capital', 'investment', 'fund', 'profit'],
    draw: (k) => p('M76 56 Q100 76 124 56 L116 40 L84 40 Z', k.mid) + p('M80 66 Q30 110 44 158 Q56 184 100 184 Q144 184 156 158 Q170 110 120 66 Z', k.light) + hatch(60, 110, 80, 60, 8) + `<text x="100" y="150" font-family="Georgia, serif" font-size="56" font-weight="700" text-anchor="middle" fill="${k.accent}" stroke="none">$</text>`,
  },
  banknotes: {
    label: 'Banknotes',
    aliases: ['notes', 'bills', 'currency', 'dollars', 'euros', 'printing money'],
    draw: (k) => r(30, 80, 140, 70, k.mid, 'transform="rotate(-8 100 115)"') + r(30, 80, 140, 70, k.light) + c(100, 115, 20, k.light) + r(40, 90, 120, 50, 'none', 'stroke-width="1.5"') + `<text x="100" y="126" font-family="Georgia, serif" font-size="30" font-weight="700" text-anchor="middle" fill="${k.accent}" stroke="none">$</text>`,
  },
  'chart-up': {
    label: 'Rising chart',
    aliases: ['growth', 'increase', 'rise', 'boom', 'gdp growth'],
    draw: (k) => l(30, 30, 30, 170) + l(30, 170, 180, 170) + [0, 1, 2, 3].map((i) => r(46 + i * 32, 140 - i * 26, 22, 30 + i * 26, i === 3 ? k.accent : k.mid)).join('') + p('M40 132 L82 104 L112 112 L172 44', 'none', 'stroke-width="5"') + p('M172 44 L150 46 M172 44 L168 66', 'none', 'stroke-width="5"'),
  },
  'chart-down': {
    label: 'Falling chart',
    aliases: ['decline', 'recession', 'crash', 'fall', 'drop', 'slump'],
    draw: (k) => l(30, 30, 30, 170) + l(30, 170, 180, 170) + [0, 1, 2, 3].map((i) => r(46 + i * 32, 62 + i * 26, 22, 108 - i * 26, i === 3 ? k.accent : k.mid)).join('') + p('M40 46 L80 70 L112 62 L172 136', 'none', 'stroke-width="5"') + p('M172 136 L150 134 M172 136 L170 114', 'none', 'stroke-width="5"'),
  },
  globe: {
    label: 'Globe',
    aliases: ['world', 'global', 'earth', 'globalisation', 'globalization', 'international'],
    draw: (k) => c(100, 96, 66, k.light) + p('M70 52 Q86 70 76 88 Q62 100 74 118 Q90 128 84 150 M120 40 Q112 60 130 70 Q150 78 148 98 Q140 118 156 128', 'none') + hatch(110, 80, 50, 50, 8) + e(100, 96, 30, 66, 'none', 'stroke-width="1.5"') + l(34, 96, 166, 96, 'stroke-width="1.5"') + p('M100 162 L100 180 M70 184 L130 184', 'none'),
  },
  document: {
    label: 'Document',
    aliases: ['report', 'paper', 'law', 'regulation', 'contract', 'policy', 'bureaucracy', 'paperwork'],
    draw: (k) => p('M54 26 L126 26 L152 52 L152 180 L54 180 Z', k.light) + p('M126 26 L126 52 L152 52', k.mid) + [0, 1, 2, 3, 4, 5, 6].map((i) => l(68, 70 + i * 14, i === 6 ? 110 : 138, 70 + i * 14, 'stroke-width="2"')).join('') + c(130, 160, 12, k.accent, 'stroke-width="2"'),
  },
  paperwork: {
    label: 'Stack of papers',
    aliases: ['red tape', 'forms', 'files', 'permits', 'approvals', 'regulatory burden'],
    draw: (k) => Array.from({ length: 9 }, (_, i) => r(46 + (i % 2) * 6, 166 - i * 15, 108, 13, i % 3 === 0 ? k.mid : k.light, 'stroke-width="2.5"')).join('') + ground(),
  },
  worker: {
    label: 'Worker',
    aliases: ['labour', 'labor', 'employee', 'workforce', 'jobs', 'engineer', 'person', 'people'],
    draw: (k) => p('M64 62 Q64 30 100 30 Q136 30 136 62 Z', k.accent) + l(56, 62, 144, 62) + c(100, 82, 22, k.light) + p('M50 184 Q50 116 100 112 Q150 116 150 184 Z', k.mid) + hatch(56, 130, 88, 54, 8) + l(100, 112, 100, 184, 'stroke-width="2"'),
  },
  crowd: {
    label: 'People',
    aliases: ['population', 'citizens', 'consumers', 'households', 'society', 'workers'],
    draw: (k) => [[52, 1], [148, 1], [100, 0]].map(([x, back]) => c(x, back ? 82 : 92, 20, k.light) + p(`M${x - 34} 184 Q${x - 34} ${back ? 112 : 122} ${x} ${back ? 108 : 118} Q${x + 34} ${back ? 112 : 122} ${x + 34} 184 Z`, back ? k.mid : k.light)).join('') + hatch(66, 140, 68, 44, 8),
  },
  wheat: {
    label: 'Wheat',
    aliases: ['farming', 'agriculture', 'food', 'grain', 'crops', 'harvest'],
    draw: (k) => [70, 100, 130].map((x, j) => l(x, 184, x + (j - 1) * 10, 60) + Array.from({ length: 5 }, (_, i) => e(x + (j - 1) * 10 * (1 - (i + 1) / 6) - 9, 80 + i * 16, 9, 5, k.mid, `transform="rotate(-35 ${x - 9} ${80 + i * 16})"`) + e(x + (j - 1) * 10 * (1 - (i + 1) / 6) + 9, 80 + i * 16, 9, 5, k.light, `transform="rotate(35 ${x + 9} ${80 + i * 16})"`)).join('')).join(''),
  },
  'shopping-cart': {
    label: 'Shopping cart',
    aliases: ['cart', 'consumption', 'spending', 'inflation', 'groceries', 'cost of living'],
    draw: (k) => p('M20 50 L46 50 L66 136 L160 136', 'none', 'stroke-width="5"') + p('M50 66 L176 66 L162 116 L62 116 Z', k.light) + hatch(50, 66, 126, 50, 8) + c(76, 158, 12, k.mid) + c(148, 158, 12, k.mid),
  },
  scales: {
    label: 'Scales',
    aliases: ['justice', 'balance', 'trade balance', 'fairness', 'court'],
    draw: (k) => l(100, 30, 100, 170) + r(70, 170, 60, 12, k.mid) + l(40, 60, 160, 60) + p('M40 60 L20 110 M40 60 L60 110 M160 60 L140 110 M160 60 L180 110', 'none', 'stroke-width="2"') + p('M18 110 Q40 132 62 110 Z', k.light) + p('M138 110 Q160 132 182 110 Z', k.accent) + c(100, 30, 6, k.mid),
  },
  shield: {
    label: 'Shield',
    aliases: ['protection', 'protectionism', 'tariff', 'tariffs', 'defence', 'defense', 'security'],
    draw: (k) => p('M100 22 L164 46 Q166 132 100 180 Q34 132 36 46 Z', k.light) + p('M100 22 L100 180 Q34 132 36 46 Z', k.mid) + hatch(40, 50, 58, 100, 8) + p('M76 100 L94 118 L128 80', 'none', `stroke="${k.accent}" stroke-width="7"`),
  },
  lock: {
    label: 'Lock',
    aliases: ['padlock', 'locked', 'lock-in', 'locked in', 'hard to copy', 'secure'],
    draw: (k) =>
      p('M64 92 L64 64 Q64 28 100 28 Q136 28 136 64 L136 92', 'none', 'stroke-width="14"') +
      p('M64 92 L64 64 Q64 28 100 28 Q136 28 136 64 L136 92', 'none', `stroke="${k.mid}" stroke-width="6"`) +
      r(42, 90, 116, 90, k.light, 'rx="10" stroke-width="5"') +
      r(42, 90, 116, 30, k.mid, 'rx="10" stroke-width="5"') +
      hatch(46, 120, 108, 56, 9) +
      c(100, 138, 11, k.ink) +
      r(95, 140, 10, 24, k.ink) +
      c(100, 138, 4, k.accent),
  },
  lightbulb: {
    label: 'Light bulb',
    aliases: ['idea', 'innovation', 'invention', 'research'],
    draw: (k) => p('M100 26 Q148 26 150 74 Q150 102 126 124 L126 144 L74 144 L74 124 Q50 102 50 74 Q52 26 100 26 Z', k.light) + p('M86 120 L86 96 L100 108 L114 96 L114 120', 'none', `stroke="${k.accent}" stroke-width="3"`) + r(76, 144, 48, 10, k.mid) + r(80, 154, 40, 10, k.mid) + r(88, 164, 24, 10, k.mid),
  },
  flag: {
    label: 'Flag',
    aliases: ['country', 'nation', 'national'],
    draw: (k) => l(50, 24, 50, 184, 'stroke-width="5"') + p('M52 30 Q90 18 120 32 Q150 46 176 34 L176 104 Q150 116 120 102 Q90 88 52 100 Z', k.accent) + hatch(52, 30, 124, 74, 9) + l(30, 184, 90, 184),
  },
};

export const ICON_PREFIX = 'icon:';

export interface BuiltInIcon {
  id: string;
  name: string;
  label: string;
  aliases: string[];
}

export const BUILT_IN_ICONS: BuiltInIcon[] = Object.entries(ICONS).map(([name, def]) => ({
  id: `${ICON_PREFIX}${name}`,
  name,
  label: def.label,
  aliases: def.aliases,
}));

const normal = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** Finds a built-in icon by its name, label or a related word ("bank", "Central bank", "tariffs"). */
export function findBuiltInIcon(query: string): BuiltInIcon | null {
  const key = normal(query);
  if (!key) return null;
  return (
    BUILT_IN_ICONS.find((icon) => normal(icon.name) === key || normal(icon.label) === key) ??
    BUILT_IN_ICONS.find((icon) => icon.aliases.some((alias) => normal(alias) === key)) ??
    BUILT_IN_ICONS.find((icon) => normal(icon.name).startsWith(key) || key.startsWith(normal(icon.name))) ??
    null
  );
}

const cache = new Map<string, string>();

/** The icon as an SVG data URL in the given colours. */
export function iconDataUrl(id: string, colors: IconColors = DEFAULT_ICON_COLORS): string | null {
  const name = id.startsWith(ICON_PREFIX) ? id.slice(ICON_PREFIX.length) : id;
  const def = ICONS[name];
  if (!def) return null;
  const key = `${name}|${colors.ink}|${colors.light}|${colors.mid}|${colors.accent}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="400" height="400"><g stroke="${colors.ink}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">${def.draw(colors)}</g></svg>`;
  const url = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  cache.set(key, url);
  return url;
}

/**
 * The icon's drawing as SVG markup for a 200 × 200 viewBox, to place inline.
 * Inline drawings appear on the very first frame; a picture loaded from a data
 * URL can arrive a frame late in a render and flash as an empty box.
 */
export function iconMarkup(id: string, colors: IconColors = DEFAULT_ICON_COLORS): string | null {
  const name = id.startsWith(ICON_PREFIX) ? id.slice(ICON_PREFIX.length) : id;
  const def = ICONS[name];
  if (!def) return null;
  return `<g stroke="${colors.ink}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">${def.draw(colors)}</g>`;
}

export const isBuiltInIcon = (id: string | null | undefined): id is string => Boolean(id && id.startsWith(ICON_PREFIX));
