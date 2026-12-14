/** Built-in flat infographic icons, drawn in code and coloured from the scene palette. */

export interface IconColors {
  ink: string;
  /** Light fill (walls, bodies). */
  light: string;
  /** Mid fill (roofs, shadows). */
  mid: string;
  accent: string;
  alternate?: string;
  /** An opening seen through the drawing (a pipe's mouth): drawn in ink unless a silhouette asks otherwise. */
  hole?: string;
  /** Width of the drawing's lines; the clean look uses fine lines in place of the bold outline. */
  line?: number;
}

/** Warm-neutral fields with restrained red and teal accents, matching the infographic pack. */
export const DEFAULT_ICON_COLORS: IconColors = { ink: '#292927', light: '#F1F1EB', mid: '#C9C6D1', accent: '#963A5B', alternate: '#5D9296' };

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

/** Texture-free compatibility helper: infographic icons use solid fills. */
const hatch = (x: number, y: number, w: number, h: number, step = 7) => {
  void x; void y; void w; void h; void step;
  return '';
};

const windows = (x: number, y: number, cols: number, rows: number, w: number, h: number, gx: number, gy: number, fill: string) => {
  const out: string[] = [];
  for (let row = 0; row < rows; row += 1) for (let col = 0; col < cols; col += 1) out.push(r(x + col * gx, y + row * gy, w, h, fill));
  return out.join('');
};

const ground = (_y = 184) => '';
const smoke = (x: number, y: number, k: IconColors) =>
  `${c(x + 4, y - 8, 9, k.light)}${c(x + 16, y - 22, 12, k.light)}${c(x + 32, y - 34, 9, k.light)}`;

/** Solid infographic people glyphs; fill progression is handled by animation, not baked in here. */
const pictogramMan = (fill: string) =>
  c(100, 34, 21, fill) +
  r(66, 62, 68, 84, fill, 'rx="18"') +
  r(46, 70, 20, 76, fill, 'rx="10"') +
  r(134, 70, 20, 76, fill, 'rx="10"') +
  r(73, 134, 22, 64, fill, 'rx="11"') +
  r(105, 134, 22, 64, fill, 'rx="11"');

const pictogramWoman = (fill: string) =>
  c(100, 34, 21, fill) +
  p('M72 64 Q100 54 128 64 L151 136 H126 L122 190 Q121 198 112 198 Q103 198 102 190 V140 H98 V190 Q97 198 88 198 Q79 198 78 190 L74 136 H49 Z', fill, 'stroke-linejoin="round"') +
  r(48, 76, 19, 70, fill, 'rx="9.5"') +
  r(133, 76, 19, 70, fill, 'rx="9.5"');

const pictogram = (x: number, y: number, scale: number, drawing: string) =>
  `<g transform="translate(${x} ${y}) scale(${scale})">${drawing}</g>`;

/** A full-body character in the flat teal-and-black illustrated style of the reference sheet. */
const illustratedMan = (k: IconColors) => {
  const skin = '#F2C9A5';
  const teal = '#0E9D98';
  const shoe = '#FBFBF7';
  return (
    // Trousers and sneakers.
    p('M80 144 H98 L97 186 H85 Z', k.ink) +
    p('M102 144 H120 L116 186 H103 Z', k.ink) +
    p('M84 184 Q84 190 90 192 L98 192 Q99 188 98 184 Z', shoe) +
    p('M102 184 Q101 188 102 192 L110 192 Q116 190 116 184 Z', shoe) +
    l(85, 189, 97, 189, 'stroke-width="1.8"') +
    l(103, 189, 115, 189, 'stroke-width="1.8"') +
    l(86, 191, 96, 191, `stroke="${teal}" stroke-width="1.8"`) +
    l(104, 191, 114, 191, `stroke="${teal}" stroke-width="1.8"`) +
    // Sweater body and sleeves.
    r(94, 74, 12, 14, skin) +
    p('M82 92 Q76 96 73 106 L66 136 Q65 143 71 145 Q77 147 79 140 L87 110 Z', teal) +
    p('M118 92 Q124 96 127 106 L134 136 Q135 143 129 145 Q123 147 121 140 L113 110 Z', teal) +
    p('M83 88 Q100 82 117 88 L123 102 L125 140 Q125 146 119 146 H81 Q75 146 75 140 L77 102 Z', teal) +
    e(72, 146, 4.5, 5.5, skin) +
    e(128, 146, 4.5, 5.5, skin) +
    p('M76 140 Q100 145 124 140', 'none', 'stroke-width="2"') +
    // Head, short hair and face.
    c(82, 62, 4.5, skin) +
    c(118, 62, 4.5, skin) +
    e(100, 60, 18, 22, skin) +
    p('M81 50 Q79 25 100 25 Q121 25 121 49 Q116 42 109 43 Q103 35 94 37 Q86 39 84 47 Q83 50 81 50 Z', k.ink) +
    c(93, 61, 6, 'none', 'stroke-width="2.2"') +
    c(107, 61, 6, 'none', 'stroke-width="2.2"') +
    l(99, 61, 101, 61, 'stroke-width="2.2"') +
    l(87, 59, 83, 58, 'stroke-width="2.2"') +
    l(113, 59, 117, 58, 'stroke-width="2.2"') +
    c(93, 61, 1.6, k.ink) +
    c(107, 61, 1.6, k.ink) +
    p('M100 63 q-1.5 3.5 0.5 4.5', 'none', 'stroke-width="1.6"') +
    p('M94 71 q6 3.5 12 0', 'none', 'stroke-width="2"')
  );
};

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
  razor: {
    label: 'Razor blade',
    aliases: ['razor blade', 'blade', 'knife', 'pocket knife', 'penknife', 'cut'],
    draw: (k) => p('M40 152 L128 104 L144 132 L58 180 Z', k.mid) + p('M128 104 L174 36 L186 46 L144 132 Z', k.light) + l(64, 160, 122, 128),
  },
  bullet: {
    label: 'Bullet',
    aliases: ['slug', 'round', 'cartridge', 'ammunition', 'gunshot'],
    draw: (k) => p('M78 96 Q100 20 122 96 Z', k.accent) + r(76, 96, 48, 66, k.light) + r(70, 162, 60, 12, k.mid),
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
    aliases: ['cooling tower', 'nuclear power', 'nuclear plant', 'energy', 'electricity', 'power station', 'coal plant'],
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
  'money-stack': {
    label: 'Money stack',
    aliases: ['stack of money', 'cash stack', 'money pile', 'banknote stack', 'savings'],
    draw: (k) =>
      Array.from({ length: 6 }, (_, i) => r(35 + (i % 2) * 3, 92 + i * 16, 130, 18, i % 2 ? k.light : k.mid, 'rx="3"')).join('') +
      r(96, 92, 8, 98, k.accent, 'rx="2"') +
      c(100, 140, 15, k.light) +
      `<text x="100" y="148" font-family="Georgia, serif" font-size="24" font-weight="700" text-anchor="middle" fill="${k.accent}" stroke="none">$</text>`,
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
  videotape: {
    label: 'Videotape',
    aliases: ['videotapes', 'tape', 'tapes', 'cassette', 'cassettes', 'video tape', 'video cassette', 'vhs', 'recording', 'film reel'],
    // A video cassette: the case, its window with the two reels, and the label strip along the bottom.
    draw: (k) =>
      r(28, 58, 144, 88, k.light, 'stroke-width="3" rx="6"') +
      r(54, 76, 92, 38, k.mid, 'stroke-width="2.5" rx="4"') +
      c(78, 95, 13, k.light, 'stroke-width="2.5"') + c(122, 95, 13, k.light, 'stroke-width="2.5"') +
      c(78, 95, 4, k.ink) + c(122, 95, 4, k.ink) +
      r(66, 124, 68, 12, k.accent, 'stroke-width="2"'),
  },
  paperwork: {
    label: 'Stack of papers',
    aliases: ['red tape', 'forms', 'files', 'permits', 'approvals', 'regulatory burden'],
    draw: (k) => Array.from({ length: 9 }, (_, i) => r(46 + (i % 2) * 6, 166 - i * 15, 108, 13, i % 3 === 0 ? k.mid : k.light, 'stroke-width="2.5"')).join('') + ground(),
  },
  worker: {
    label: 'Worker',
    aliases: ['labour', 'labor', 'employee', 'workforce', 'jobs', 'engineer', 'person', 'people'],
    draw: (k) => pictogramMan(k.accent),
  },
  man: {
    label: 'Man',
    aliases: ['male', 'man icon', 'male worker'],
    draw: (k) => pictogramMan(k.accent),
  },
  'illustrated-man': {
    label: 'Illustrated man',
    aliases: ['illustration', 'character', 'borrower', 'flat man', 'editorial man', 'man illustration'],
    draw: (k) => illustratedMan(k),
  },
  woman: {
    label: 'Woman',
    aliases: ['female', 'woman icon', 'female worker'],
    draw: (k) => pictogramWoman(k.accent),
  },
  crowd: {
    label: 'People',
    aliases: ['population', 'citizens', 'consumers', 'households', 'society', 'workers'],
    draw: (k) =>
      pictogram(0, 110, 0.44, pictogramMan(k.accent)) +
      pictogram(57, 92, 0.54, pictogramWoman(k.ink)) +
      pictogram(126, 110, 0.44, pictogramMan(k.alternate ?? k.accent)),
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
  payment: {
    label: 'Payment card',
    aliases: ['credit card', 'debit card', 'pay', 'payment', 'card', 'checkout', 'transaction', 'transfer'],
    draw: (k) =>
      r(18, 62, 164, 100, k.light, 'rx="12" stroke-width="5"') +
      r(18, 84, 164, 22, k.mid) +
      r(34, 122, 38, 24, k.accent, 'rx="4" stroke-width="2"') +
      l(88, 132, 166, 132, 'stroke-width="4"') +
      l(34, 154, 96, 154, 'stroke-width="3"') +
      l(112, 154, 150, 154, 'stroke-width="3"'),
  },
  wallet: {
    label: 'Wallet',
    aliases: ['cash', 'savings', 'funds', 'purse', 'budget', 'money'],
    draw: (k) =>
      p('M24 66 Q24 50 42 50 L158 50 Q178 50 178 70 L178 82 L24 82 Z', k.mid) +
      r(24, 80, 154, 88, k.light, 'rx="12" stroke-width="5"') +
      r(128, 104, 50, 38, k.accent, 'rx="10" stroke-width="4"') +
      c(148, 123, 7, k.light) +
      r(44, 104, 60, 34, k.light, 'rx="4" stroke-width="2"') +
      l(54, 116, 94, 116, 'stroke-width="2.5"'),
  },
  handshake: {
    label: 'Handshake',
    aliases: ['deal', 'agreement', 'trade deal', 'cooperation', 'partnership', 'negotiation', 'diplomacy'],
    draw: (k) =>
      p('M10 96 L42 82 L72 100 L60 124 L30 138 Z', k.mid) +
      p('M190 96 L158 82 L128 100 L140 124 L170 138 Z', k.mid) +
      p('M42 82 L78 68 Q90 62 102 70 L120 84 L100 104 L72 100 Z', k.light) +
      p('M158 82 L122 68 Q110 62 98 70 L80 84 L100 104 L128 100 Z', k.light) +
      p('M78 92 L96 84 L116 96 L100 112 L82 106 Z', k.accent) +
      l(88, 118, 108, 106, 'stroke-width="2.5"') +
      l(78, 130, 96, 118, 'stroke-width="2.5"'),
  },
  percent: {
    label: 'Percent',
    aliases: ['interest', 'rate', 'percentage', 'yield', 'inflation', 'interest rate'],
    draw: (k) =>
      c(62, 66, 24, k.light, 'stroke-width="5"') +
      c(138, 134, 24, k.light, 'stroke-width="5"') +
      p('M156 38 L44 162', 'none', 'stroke-width="10" stroke-linecap="round"') +
      c(62, 66, 8, k.accent) +
      c(138, 134, 8, k.accent),
  },
  borrowing: {
    label: 'Borrowing',
    aliases: ['loan', 'credit', 'debt', 'lend', 'lending', 'mortgage', 'owe', 'owed'],
    draw: (k) =>
      r(24, 112, 82, 54, k.light, 'rx="8" stroke-width="4"') +
      c(118, 138, 22, k.accent, 'stroke-width="4"') +
      p('M110 138 L118 146 L128 128', 'none', 'stroke-width="4" stroke-linecap="round"') +
      p('M82 112 Q116 96 150 116 L150 138 Q116 122 82 136 Z', k.mid) +
      l(44, 128, 84, 128, 'stroke-width="3"') +
      l(44, 142, 72, 142, 'stroke-width="3"') +
      p('M156 58 L156 92 M140 78 L156 94 L172 78', 'none', 'stroke-width="5" stroke-linecap="round"'),
  },
  investment: {
    label: 'Investment',
    aliases: ['growth', 'returns', 'fund', 'capital', 'stock', 'shares', 'profit', 'gdp', 'economy'],
    draw: (k) =>
      l(20, 174, 180, 174, 'stroke-width="4"') +
      r(36, 128, 24, 44, k.mid) +
      r(76, 106, 24, 66, k.mid) +
      r(116, 82, 24, 90, k.mid) +
      r(156, 54, 24, 118, k.accent) +
      p('M32 116 L78 88 L118 64 L166 32', 'none', 'stroke-width="5" stroke-linecap="round" stroke-linejoin="round"') +
      p('M142 32 L168 30 L166 56', 'none', 'stroke-width="5" stroke-linecap="round" stroke-linejoin="round"'),
  },
  population: {
    label: 'Population',
    aliases: ['people', 'demographics', 'citizens', 'residents', 'workforce', 'migration', 'inhabitants'],
    draw: (k) =>
      c(100, 48, 20, k.accent, 'stroke-width="3"') +
      p('M62 124 Q62 82 100 82 Q138 82 138 124 Z', k.light, 'stroke-width="4"') +
      c(48, 72, 15, k.mid, 'stroke-width="3"') +
      p('M18 138 Q18 104 48 104 Q78 104 78 138 Z', k.mid, 'stroke-width="4"') +
      c(152, 72, 15, k.mid, 'stroke-width="3"') +
      p('M122 138 Q122 104 152 104 Q182 104 182 138 Z', k.mid, 'stroke-width="4"') +
      ground(174),
  },
  poverty: {
    label: 'Poverty',
    aliases: ['poor', 'hunger', 'hardship', 'inequality', 'deprivation', 'food insecurity'],
    draw: (k) =>
      p('M32 94 Q100 120 168 94 L154 162 Q100 178 46 162 Z', k.light, 'stroke-width="5"') +
      p('M50 104 Q100 124 150 104', 'none', 'stroke-width="3"') +
      c(76, 148, 6, k.accent) +
      c(102, 154, 5, k.accent) +
      c(128, 146, 4, k.accent) +
      l(24, 184, 176, 184, 'stroke-width="3"'),
  },
  conflict: {
    label: 'Conflict',
    aliases: ['war', 'fighting', 'battle', 'invasion', 'military', 'attack', 'violence', 'clash'],
    draw: (k) =>
      p('M48 30 L84 66 L72 78 L36 42 Z', k.light, 'stroke-width="4"') +
      p('M152 30 L116 66 L128 78 L164 42 Z', k.light, 'stroke-width="4"') +
      l(78, 72, 148, 148) +
      l(122, 72, 52, 148) +
      p('M48 30 L36 18 L24 30 L36 42 Z', k.accent, 'stroke-width="3"') +
      p('M152 30 L164 18 L176 30 L164 42 Z', k.accent, 'stroke-width="3"') +
      p('M44 156 L70 142 L76 168 L54 178 Z', k.mid) +
      p('M156 156 L130 142 L124 168 L146 178 Z', k.mid) +
      c(100, 94, 10, k.accent, 'stroke-width="3"'),
  },
  power: {
    label: 'Power',
    aliases: ['electricity', 'energy', 'lightning', 'grid', 'utility', 'blackout'],
    draw: (k) => p('M112 18 L50 108 L92 108 L74 182 L150 84 L106 84 Z', k.accent, 'stroke-width="5" stroke-linejoin="round"') + p('M112 18 L50 108 L92 108 L74 182 L150 84 L106 84 Z', 'none', 'stroke-width="2" opacity="0.35"'),
  },
  zone: {
    label: 'Zone',
    aliases: ['region', 'area', 'territory', 'district', 'border', 'boundary', 'corridor', 'enclave'],
    draw: (k) =>
      p('M38 62 L98 34 L162 52 L174 118 L130 170 L62 158 L30 112 Z', k.light, 'stroke-width="5" stroke-dasharray="10 8" stroke-linejoin="round"') +
      hatch(38, 62, 124, 96, 10) +
      c(100, 104, 12, k.accent, 'stroke-width="3"') +
      c(100, 104, 4, k.ink),
  },
  sanctions: {
    label: 'Sanctions',
    aliases: ['ban', 'embargo', 'blockade', 'restrictions', 'prohibited', 'tariff'],
    draw: (k) => c(100, 96, 66, k.light, 'stroke-width="8"') + p('M54 50 L146 142', 'none', 'stroke-width="14" stroke-linecap="round"') + p('M62 158 L138 34', k.accent, 'opacity="0.55"') + l(24, 184, 176, 184),
  },
  migration: {
    label: 'Migration',
    aliases: ['refugees', 'displacement', 'movement', 'border crossing', 'asylum', 'exodus'],
    draw: (k) =>
      p('M28 138 Q72 138 96 106 Q116 80 156 80', 'none', 'stroke-width="6" stroke-linecap="round"') +
      p('M138 64 L160 80 L138 96', 'none', 'stroke-width="6" stroke-linecap="round" stroke-linejoin="round"') +
      p('M28 92 Q64 92 80 66', 'none', 'stroke-width="4" stroke-dasharray="8 7" stroke-linecap="round"') +
      l(100, 26, 100, 90, 'stroke-width="3" stroke-dasharray="8 7"') +
      l(100, 110, 100, 174, 'stroke-width="3" stroke-dasharray="8 7"') +
      c(64, 158, 12, k.accent, 'stroke-width="3"') +
      c(140, 146, 9, k.mid, 'stroke-width="3"') +
      l(20, 184, 180, 184),
  },
  container: {
    label: 'Shipping container',
    aliases: ['cargo', 'freight', 'exports', 'imports', 'supply chain', 'goods', 'logistics'],
    draw: (k) =>
      r(18, 64, 164, 96, k.mid, 'rx="5" stroke-width="5"') +
      [38, 58, 78, 98, 118, 138, 158].map((x) => l(x, 72, x, 152, 'stroke-width="3"')).join('') +
      r(18, 64, 164, 16, k.accent, 'rx="5"') +
      r(30, 160, 24, 14, k.light) +
      r(146, 160, 24, 14, k.light) +
      ground(184),
  },
  water: {
    label: 'Water',
    aliases: ['drought', 'river', 'rain', 'flood', 'water supply', 'hydration'],
    draw: (k) =>
      p('M100 20 Q148 88 148 120 Q148 166 100 166 Q52 166 52 120 Q52 88 100 20 Z', k.light, 'stroke-width="5"') +
      p('M78 120 Q80 142 100 146', 'none', 'stroke-width="4" stroke-linecap="round"') +
      c(118, 110, 5, k.accent),
  },
  fire: {
    label: 'Fire',
    aliases: ['flame', 'heat', 'wildfire', 'burning', 'energy crisis'],
    draw: (k) =>
      p('M100 18 Q118 52 138 70 Q166 98 160 130 Q154 172 106 178 Q58 180 46 138 Q38 108 66 82 Q78 100 88 104 Q80 64 100 18 Z', k.accent, 'stroke-width="5"') +
      p('M102 92 Q118 112 116 132 Q114 154 96 156 Q78 154 80 132 Q82 114 102 92 Z', k.light, 'stroke-width="3"'),
  },
  receipt: {
    label: 'Receipt',
    aliases: ['tax', 'bill', 'invoice', 'cost', 'price', 'fees', 'spending'],
    draw: (k) =>
      p('M42 24 L158 24 L158 168 L140 156 L122 168 L104 156 L86 168 L68 156 L50 168 L42 160 Z', k.light, 'stroke-width="5" stroke-linejoin="round"') +
      l(60, 56, 140, 56, 'stroke-width="4"') +
      l(60, 80, 110, 80, 'stroke-width="3"') +
      l(60, 102, 132, 102, 'stroke-width="3"') +
      l(60, 124, 96, 124, 'stroke-width="3"') +
      l(60, 146, 112, 146, 'stroke-width="3" stroke-dasharray="6 5"'),
  },
  calculator: {
    label: 'Calculator',
    aliases: ['budget', 'accounting', 'fiscal', 'math', 'numbers', 'forecast'],
    draw: (k) =>
      r(34, 24, 132, 160, k.light, 'rx="10" stroke-width="5"') +
      r(50, 42, 100, 34, k.mid, 'rx="4" stroke-width="3"') +
      [0, 1, 2].map((row) =>
        [0, 1, 2].map((col) => r(50 + col * 34, 94 + row * 26, 22, 18, (row + col) % 3 === 0 ? k.accent : k.mid, 'rx="3" stroke-width="2"')).join(''),
      ).join(''),
  },
  target: {
    label: 'Target',
    aliases: ['goal', 'objective', 'aim', 'focus', 'benchmark', 'milestone'],
    draw: (k) =>
      c(100, 100, 66, k.light, 'stroke-width="5"') +
      c(100, 100, 42, 'none', 'stroke-width="4"') +
      c(100, 100, 18, k.accent, 'stroke-width="3"') +
      c(100, 100, 5, k.ink) +
      l(100, 100, 166, 34, 'stroke-width="5"') +
      p('M142 34 L168 34 L168 60', 'none', 'stroke-width="5" stroke-linejoin="round"'),
  },
  warning: {
    label: 'Warning',
    aliases: ['risk', 'alert', 'crisis', 'danger', 'caution', 'emergency'],
    draw: (k) =>
      p('M100 26 L182 176 L18 176 Z', k.light, 'stroke-width="6" stroke-linejoin="round"') +
      hatch(52, 126, 96, 50, 9) +
      l(100, 74, 100, 126, 'stroke-width="10" stroke-linecap="round"') +
      c(100, 150, 7, k.accent),
  },
  inflation: {
    label: 'Inflation',
    aliases: ['prices', 'cost of living', 'price rise', 'balloon', 'expensive'],
    draw: (k) =>
      c(100, 78, 42, k.light, 'stroke-width="5"') +
      p('M92 118 L108 118 L104 132 L96 132 Z', k.mid, 'stroke-width="3"') +
      p('M96 132 Q92 150 104 166', 'none', 'stroke-width="3"') +
      p('M116 54 L148 22 M126 22 L150 20 L148 46', 'none', 'stroke-width="5" stroke-linecap="round" stroke-linejoin="round"') +
      c(100, 70, 6, k.accent),
  },
  /* ---------------------------- military ---------------------------- */
  tank: {
    label: 'Tank',
    aliases: ['tanks', 'armour', 'armor', 'armoured', 'armored', 'panzer', 'armoured division', 'mbt'],
    draw: (k) =>
      r(22, 128, 156, 34, k.mid, 'rx="17"') +
      [44, 72, 100, 128, 156].map((x) => c(x, 145, 10, k.light)).join('') +
      p('M30 128 L48 100 L156 100 L172 128 Z', k.light) +
      p('M66 100 L76 74 L128 74 L138 100 Z', k.mid) +
      r(128, 80, 58, 9, k.ink, 'rx="3"') +
      c(102, 86, 5, k.accent),
  },
  warship: {
    label: 'Warship',
    aliases: ['warships', 'navy', 'naval', 'destroyer', 'frigate', 'cruiser', 'battleship', 'fleet', 'gunboat'],
    draw: (k) =>
      p('M10 126 L190 126 L170 160 L30 160 Z', k.mid) +
      r(72, 98, 60, 28, k.light) +
      r(88, 72, 28, 26, k.light) +
      l(102, 72, 102, 36, 'stroke-width="4"') + l(90, 48, 114, 48, 'stroke-width="3"') +
      r(36, 112, 22, 14, k.light) + r(50, 115, 24, 5, k.ink) +
      r(146, 112, 22, 14, k.light) + r(126, 115, 24, 5, k.ink) +
      c(102, 86, 4, k.accent) +
      p('M8 174 q15 -8 30 0 t30 0 t30 0 t30 0 t30 0 t30 0', 'none', 'stroke-width="2"'),
  },
  'aircraft-carrier': {
    label: 'Aircraft carrier',
    aliases: ['carrier', 'carriers', 'carrier group', 'carrier strike group', 'flattop'],
    draw: (k) =>
      p('M8 118 L192 118 L178 156 L26 156 Z', k.mid) +
      r(8, 108, 184, 10, k.light) +
      r(132, 74, 24, 34, k.light) + l(144, 74, 144, 50, 'stroke-width="4"') +
      p('M40 98 L62 98 L68 104 L62 108 L40 108 L46 104 Z', k.ink) +
      p('M84 98 L106 98 L112 104 L106 108 L84 108 L90 104 Z', k.ink) +
      l(20, 113, 120, 113, 'stroke-width="2" stroke-dasharray="8 6"') +
      c(144, 88, 4, k.accent) +
      p('M8 170 q15 -8 30 0 t30 0 t30 0 t30 0 t30 0 t30 0', 'none', 'stroke-width="2"'),
  },
  submarine: {
    label: 'Submarine',
    aliases: ['submarines', 'sub', 'u-boat', 'uboat'],
    draw: (k) =>
      p('M22 122 Q22 98 52 98 L160 98 Q186 102 186 118 Q186 134 160 138 L52 138 Q22 138 22 122 Z', k.mid) +
      p('M86 98 L92 70 L124 70 L128 98 Z', k.light) +
      l(110, 70, 110, 48, 'stroke-width="4"') +
      p('M22 112 L8 100 L8 144 L22 132 Z', k.light) +
      c(100, 118, 4, k.accent) + c(124, 118, 4, k.light) + c(148, 118, 4, k.light) +
      p('M10 160 q15 -8 30 0 t30 0 t30 0 t30 0 t30 0 t30 0', 'none', 'stroke-width="2"'),
  },
  'fighter-jet': {
    label: 'Fighter jet',
    aliases: ['jet', 'jets', 'fighter', 'fighters', 'air force', 'airstrike', 'air strike', 'warplane', 'bomber', 'fighter jets'],
    draw: (k) =>
      p('M100 18 L112 66 L178 118 L178 132 L112 116 L110 152 L136 172 L136 182 L100 172 L64 182 L64 172 L90 152 L88 116 L22 132 L22 118 L88 66 Z', k.light) +
      p('M100 34 L106 64 L94 64 Z', k.mid) +
      c(100, 98, 6, k.accent),
  },
  helicopter: {
    label: 'Helicopter',
    aliases: ['helicopters', 'chopper', 'gunship', 'rotorcraft'],
    draw: (k) =>
      l(30, 52, 170, 52, 'stroke-width="6" stroke-linecap="round"') + l(100, 52, 100, 72, 'stroke-width="5"') +
      p('M56 104 Q56 74 96 74 L122 74 Q148 78 148 108 Q148 132 120 134 L82 134 Q56 132 56 104 Z', k.light) +
      p('M70 104 Q70 86 92 86 L104 86 L104 108 L70 108 Z', k.mid) +
      p('M146 100 L186 92 L186 108 L146 114 Z', k.light) + l(186, 82, 186, 118, 'stroke-width="4"') +
      l(72, 134, 64, 154, 'stroke-width="4"') + l(126, 134, 134, 154, 'stroke-width="4"') + l(52, 154, 146, 154, 'stroke-width="5" stroke-linecap="round"') +
      c(126, 104, 4, k.accent),
  },
  drone: {
    label: 'Drone',
    aliases: ['drones', 'uav', 'unmanned aircraft', 'quadcopter'],
    draw: (k) =>
      l(58, 58, 142, 142, 'stroke-width="8" stroke-linecap="round"') + l(142, 58, 58, 142, 'stroke-width="8" stroke-linecap="round"') +
      [[52, 52], [148, 52], [52, 148], [148, 148]].map(([x, y]) => c(x, y, 24, k.light) + c(x, y, 5, k.mid)).join('') +
      r(80, 80, 40, 40, k.mid, 'rx="10"') + c(100, 100, 6, k.accent),
  },
  artillery: {
    label: 'Artillery',
    aliases: ['howitzer', 'cannon', 'guns', 'artillery battery', 'shelling', 'rocket launcher', 'mortar'],
    draw: (k) =>
      l(76, 120, 176, 54, 'stroke-width="12" stroke-linecap="round"') +
      p('M48 118 L108 104 L118 132 L60 146 Z', k.mid) +
      c(70, 150, 22, k.light) + c(70, 150, 6, k.mid) +
      l(54, 140, 18, 172, 'stroke-width="7" stroke-linecap="round"') +
      c(176, 54, 5, k.accent),
  },
  missile: {
    label: 'Missile',
    aliases: ['missiles', 'rocket', 'rockets', 'ballistic missile', 'icbm', 'cruise missile', 'missile test'],
    draw: (k) =>
      p('M100 14 Q118 34 118 62 L118 140 L82 140 L82 62 Q82 34 100 14 Z', k.light) +
      p('M82 108 L58 146 L82 140 Z M118 108 L142 146 L118 140 Z', k.mid) +
      r(82, 70, 36, 10, k.accent) +
      p('M88 142 Q100 192 112 142 Z', k.accent) + p('M94 142 Q100 170 106 142 Z', k.light),
  },
  pickup: {
    label: 'Pickup truck',
    aliases: ['pickups', 'pickup truck', 'pickup trucks', 'technical', 'technicals', 'convoy', 'convoy vehicles', 'armed pickup'],
    draw: (k) =>
      // Side view, facing right: open load bed behind, cab in front, two wheels.
      p('M22 92 L96 92 L96 120 L22 120 Z', k.mid) +
      p('M96 120 L96 70 Q98 62 108 62 L140 62 Q150 62 156 72 L170 94 Q178 96 180 104 L180 120 Z', k.light) +
      p('M110 70 L138 70 Q144 70 148 76 L160 94 L110 94 Z', k.ink) +
      r(18, 118, 166, 8, k.ink, 'rx="3"') +
      c(52, 130, 17, k.ink) + c(52, 130, 7, k.light) +
      c(150, 130, 17, k.ink) + c(150, 130, 7, k.light) +
      l(34, 92, 34, 78, 'stroke-width="6" stroke-linecap="round"') +
      l(34, 78, 78, 72, 'stroke-width="6" stroke-linecap="round"'),
  },
  'aerial-bomb': {
    label: 'Bomb (dropped from the air)',
    aliases: ['aerial bomb', 'air bomb', 'bomb drop', 'dropped bomb', 'airburst bomb', 'guided bomb'],
    draw: (k) =>
      // Nose first, the way it falls: a rounded body narrowing to a tail with four fins.
      p('M100 18 Q128 30 128 80 Q128 126 112 146 L88 146 Q72 126 72 80 Q72 30 100 18 Z', k.light) +
      r(74, 70, 52, 9, k.accent) +
      p('M88 140 L66 182 L100 168 L134 182 L112 140 Z', k.mid) +
      l(100, 146, 100, 176, 'stroke-width="6" stroke-linecap="round"'),
  },
  warhead: {
    label: 'Nuclear bomb',
    aliases: ['nuclear weapon', 'nuclear weapons', 'atomic bomb', 'nuke', 'nukes', 'bomb', 'bombs', 'nuclear device', 'warheads'],
    draw: (k) =>
      e(96, 104, 58, 40, k.mid) +
      p('M150 94 L182 72 L186 82 L164 104 L186 126 L182 136 L150 114 Z', k.light) +
      r(58, 94, 12, 20, k.light, 'rx="3"') +
      c(96, 104, 16, k.light) + c(96, 104, 5, k.accent),
  },
  mineral: {
    label: 'Minerals',
    aliases: ['minerals', 'ore', 'ores', 'crystal', 'crystals', 'gem', 'gems', 'mining', 'mineral-rich', 'deposits'],
    // A cluster of three crystals standing on a rock.
    draw: (k) =>
      p('M28 160 L52 128 L148 124 L176 160 Z', k.mid) +
      p('M70 138 L60 82 L84 44 L104 84 L96 138 Z', k.light) +
      p('M100 140 L102 70 L124 30 L146 68 L136 140 Z', k.light) +
      p('M132 142 L138 100 L156 80 L170 104 L160 144 Z', k.light) +
      p('M84 44 L84 138', 'none', `stroke="${k.mid}" stroke-width="5"`) +
      p('M124 30 L120 140', 'none', `stroke="${k.mid}" stroke-width="5"`),
  },
  gold: {
    label: 'Gold bars',
    aliases: ['gold bars', 'gold bar', 'bullion', 'gold reserves', 'gold-backed', 'gold backed', 'gold standard', 'ingot', 'ingots'],
    // Three bars stacked two and one, each a bevelled block seen from the front.
    draw: (k) =>
      [[44, 128], [104, 128], [74, 88]].map(([x, y]) => p(`M${x} ${y + 36} L${x + 8} ${y} L${x + 44} ${y} L${x + 52} ${y + 36} Z`, k.light) + p(`M${x + 14} ${y + 8} L${x + 38} ${y + 8}`, 'none', `stroke="${k.mid}" stroke-width="5"`)).join('') + ground(170),
  },
  radiation: {
    label: 'Radiation sign',
    aliases: ['nuclear', 'radioactive', 'nuclear programme', 'nuclear program', 'enrichment', 'uranium', 'nuclear site', 'reactor', 'nuclear test'],
    draw: (k) => {
      const blade = (angle: number) => {
        const a1 = ((angle - 30 - 90) * Math.PI) / 180;
        const a2 = ((angle + 30 - 90) * Math.PI) / 180;
        const inner = 22;
        const outer = 72;
        const pt = (radius: number, a: number) => `${(100 + radius * Math.cos(a)).toFixed(1)} ${(100 + radius * Math.sin(a)).toFixed(1)}`;
        return p(`M${pt(inner, a1)} L${pt(outer, a1)} A${outer} ${outer} 0 0 1 ${pt(outer, a2)} L${pt(inner, a2)} A${inner} ${inner} 0 0 0 ${pt(inner, a1)} Z`, k.accent);
      };
      return c(100, 100, 86, k.light) + blade(0) + blade(120) + blade(240) + c(100, 100, 14, k.accent);
    },
  },
  soldier: {
    label: 'Soldier',
    aliases: ['infantryman', 'trooper', 'serviceman', 'combatant'],
    draw: (k) =>
      p('M76 40 Q76 14 100 14 Q124 14 124 40 L130 44 L70 44 Z', k.mid) +
      c(100, 54, 18, k.light) +
      r(70, 76, 60, 74, k.mid, 'rx="16"') +
      r(78, 146, 18, 42, k.mid, 'rx="8"') + r(104, 146, 18, 42, k.mid, 'rx="8"') +
      l(136, 70, 136, 168, 'stroke-width="6" stroke-linecap="round"') +
      c(100, 104, 5, k.accent),
  },
  troops: {
    label: 'Troops',
    aliases: ['soldiers', 'army', 'armies', 'infantry', 'forces', 'troop', 'military', 'brigade', 'division', 'battalion', 'regiment'],
    draw: (k) => {
      const one = (x: number, y: number, s: number, fill: string) =>
        p(`M${x - 18 * s} ${y + 16 * s} Q${x - 18 * s} ${y - 4 * s} ${x} ${y - 4 * s} Q${x + 18 * s} ${y - 4 * s} ${x + 18 * s} ${y + 16 * s} L${x + 22 * s} ${y + 19 * s} L${x - 22 * s} ${y + 19 * s} Z`, k.mid) +
        c(x, y + 28 * s, 13 * s, k.light) +
        r(x - 22 * s, y + 44 * s, 44 * s, 56 * s, fill, `rx="${12 * s}"`);
      return one(50, 62, 0.85, k.mid) + one(150, 62, 0.85, k.mid) + one(100, 46, 1, k.mid) + c(100, 120, 5, k.accent);
    },
  },
  paratrooper: {
    label: 'Paratrooper',
    aliases: ['paratroopers', 'parachute', 'airborne', 'para', 'paras', 'airdrop'],
    draw: (k) =>
      p('M24 82 Q100 -6 176 82 Q150 70 126 82 Q100 70 74 82 Q50 70 24 82 Z', k.light) +
      l(28, 80, 92, 136, 'stroke-width="3"') + l(74, 82, 96, 136, 'stroke-width="3"') + l(126, 82, 104, 136, 'stroke-width="3"') + l(172, 80, 108, 136, 'stroke-width="3"') +
      c(100, 140, 10, k.light) + r(88, 152, 24, 30, k.mid, 'rx="8"') +
      c(100, 56, 5, k.accent),
  },
  bunker: {
    label: 'Bunker',
    aliases: ['bunkers', 'fortification', 'fortifications', 'fort', 'pillbox', 'defences', 'defenses', 'defensive line', 'wall', 'redoubt'],
    draw: (k) =>
      p('M22 156 L22 112 Q22 64 100 64 Q178 64 178 112 L178 156 Z', k.mid) +
      r(58, 104, 84, 12, k.ink, 'rx="4"') +
      r(14, 156, 172, 14, k.light) +
      p('M40 156 L40 136 L60 136 L60 156 M140 156 L140 136 L160 136 L160 156', 'none', 'stroke-width="3"') +
      c(100, 86, 5, k.accent),
  },
  'drainage-pipe': {
    label: 'Drainage pipe',
    aliases: ['pipe', 'pipes', 'drainage pipe', 'drainage pipes', 'drain', 'drains', 'culvert', 'culverts', 'sewer', 'sewer pipe', 'storm drain', 'tunnel'],
    // A concrete pipe running under a road: the road slab on top, the pipe's body going back, its dark round mouth.
    draw: (k) =>
      r(12, 70, 176, 16, k.light, 'rx="3"') +
      p('M20 86 L180 86 L172 100 L28 100 Z', k.mid) +
      p('M70 104 L156 104 Q178 104 178 138 Q178 172 156 172 L70 172 Z', k.mid) +
      e(70, 138, 38, 36, k.light) +
      e(70, 138, 26, 25, k.hole ?? k.ink) +
      p('M44 134 Q46 116 62 112', 'none', 'stroke-width="3" stroke-linecap="round" opacity="0.5"') +
      r(12, 172, 176, 10, k.light, 'rx="3"'),
  },
  tent: {
    label: 'Tent',
    aliases: ['tents', 'bedouin tent', 'nomad tent', 'camp', 'encampment', 'shelter'],
    // A low Bedouin goat-hair tent: a long ridged roof on poles, its front open and dark.
    draw: (k) =>
      p('M18 150 Q40 92 100 74 Q160 92 182 150 Z', k.mid) +
      p('M18 150 Q40 92 100 74 L100 150 Z', k.light, 'opacity="0.35"') +
      p('M72 150 Q86 112 100 104 Q114 112 128 150 Z', k.hole ?? k.ink) +
      l(100, 60, 100, 76, 'stroke-width="5" stroke-linecap="round"') +
      l(10, 158, 190, 158, 'stroke-width="5" stroke-linecap="round"') +
      l(30, 150, 18, 166, 'stroke-width="3"') + l(170, 150, 182, 166, 'stroke-width="3"'),
  },
  mosque: {
    label: 'Mosque',
    aliases: ['mosques', 'masjid', 'prayer hall', 'minaret', 'koranic school', 'quranic school'],
    // A small town mosque: a dome on a square hall with an arched door, a slim minaret at one side.
    draw: (k) =>
      r(46, 100, 108, 70, k.mid) +
      p('M58 100 Q58 52 100 46 Q142 52 142 100 Z', k.light) +
      l(100, 30, 100, 46, 'stroke-width="4" stroke-linecap="round"') +
      c(100, 27, 4, k.accent) +
      p('M86 170 L86 140 Q86 124 100 124 Q114 124 114 140 L114 170 Z', k.hole ?? k.ink) +
      r(158, 64, 18, 106, k.mid) +
      p('M154 64 L167 40 L180 64 Z', k.light) +
      r(154, 92, 26, 6, k.light) +
      l(36, 172, 186, 172, 'stroke-width="5" stroke-linecap="round"'),
  },
  radio: {
    label: 'Radio',
    aliases: ['radios', 'wireless', 'transistor', 'speaker', 'radio set'],
    // An old valve radio: a rounded cabinet, a cloth speaker grille, two dials and an aerial giving off waves.
    draw: (k) =>
      r(34, 80, 132, 90, k.mid, 'rx="14"') +
      c(80, 125, 30, k.hole ?? k.ink) +
      l(58, 114, 102, 114, 'stroke-width="3" opacity="0.45"') + l(52, 125, 108, 125, 'stroke-width="3" opacity="0.45"') + l(58, 136, 102, 136, 'stroke-width="3" opacity="0.45"') +
      c(136, 108, 10, k.light) +
      c(136, 142, 10, k.light) +
      l(140, 80, 160, 36, 'stroke-width="4" stroke-linecap="round"') +
      p('M168 26 Q180 38 172 52 M178 16 Q196 38 182 60', 'none', 'stroke-width="4" stroke-linecap="round"') +
      c(160, 36, 4, k.accent),
  },
  'radio-tower': {
    label: 'Radio tower',
    aliases: ['radio towers', 'transmitter', 'broadcast', 'broadcasts', 'radio broadcast', 'radio station', 'radio mast', 'broadcast tower', 'antenna', 'aerial'],
    // A lattice radio mast on a wide foot, a light at its tip and signal arcs going out from either side.
    draw: (k) =>
      p('M100 38 L70 176 L130 176 Z', 'none', 'stroke-width="6" stroke-linejoin="round"') +
      l(88, 92, 112, 92, 'stroke-width="4"') + l(80, 132, 120, 132, 'stroke-width="4"') +
      l(91, 82, 117, 132, 'stroke-width="3"') + l(109, 82, 83, 132, 'stroke-width="3"') +
      l(84, 112, 124, 172, 'stroke-width="3"') + l(116, 112, 76, 172, 'stroke-width="3"') +
      c(100, 34, 8, k.accent) +
      p('M76 22 Q64 34 76 46 M58 12 Q38 34 58 56', 'none', 'stroke-width="5" stroke-linecap="round"') +
      p('M124 22 Q136 34 124 46 M142 12 Q162 34 142 56', 'none', 'stroke-width="5" stroke-linecap="round"') +
      l(54, 176, 146, 176, 'stroke-width="5" stroke-linecap="round"'),
  },
  crown: {
    label: 'Crown',
    aliases: ['crowns', 'king', 'kingdom', 'monarchy', 'royal', 'royalty', 'throne', 'queen'],
    // A royal crown: five points tipped with pearls on a jewelled band.
    draw: (k) =>
      p('M34 146 L26 70 L66 104 L100 52 L134 104 L174 70 L166 146 Z', k.mid, 'stroke-linejoin="round"') +
      p('M34 146 L26 70 L66 104 L100 52 L100 146 Z', k.light, 'opacity="0.3"') +
      r(32, 140, 136, 24, k.light, 'rx="4"') +
      c(26, 66, 8, k.light) + c(66, 100, 6, k.light) + c(100, 46, 9, k.light) + c(134, 100, 6, k.light) + c(174, 66, 8, k.light) +
      c(70, 152, 6, k.accent) + c(100, 152, 7, k.accent) + c(130, 152, 6, k.accent),
  },
  protest: {
    label: 'Picket sign',
    aliases: ['protests', 'picket', 'picket signs', 'placard', 'placards', 'demonstration', 'demonstrators', 'rally', 'student protests'],
    // Two placards on poles held up over a crowd line, the front one with a bold bar of writing.
    draw: (k) =>
      l(70, 96, 70, 176, 'stroke-width="6" stroke-linecap="round"') +
      r(28, 40, 84, 58, k.mid, 'rx="4"') +
      r(40, 58, 60, 8, k.hole ?? k.ink) + r(40, 74, 42, 8, k.hole ?? k.ink) +
      l(134, 110, 134, 176, 'stroke-width="6" stroke-linecap="round"') +
      r(98, 60, 72, 52, k.light, 'rx="4"') +
      r(110, 78, 48, 7, k.accent) +
      l(20, 176, 182, 176, 'stroke-width="5" stroke-linecap="round"'),
  },
  camel: {
    label: 'Camel',
    aliases: ['camels', 'dromedary', 'dromedaries', 'caravan', 'herd'],
    // A dromedary walking: one hump, long neck up to a small head, four thin legs.
    draw: (k) =>
      p('M50 112 Q54 70 92 66 Q112 50 128 72 Q138 92 140 108 L140 122 Q100 132 54 124 Z', k.mid) +
      p('M136 96 Q152 84 154 58 Q156 42 170 40 L182 46 Q184 52 176 54 L166 56 Q166 84 148 112 Z', k.mid) +
      r(58, 118, 9, 52, k.mid, 'rx="4"') + r(76, 120, 9, 50, k.mid, 'rx="4"') +
      r(118, 118, 9, 52, k.mid, 'rx="4"') + r(134, 116, 9, 54, k.mid, 'rx="4"') +
      p('M50 100 Q36 110 38 130', 'none', 'stroke-width="5" stroke-linecap="round"') +
      c(174, 46, 3, k.accent),
  },
  goat: {
    label: 'Goat',
    aliases: ['goats', 'sheep', 'flock', 'livestock', 'herds', 'animals'],
    // A goat side on: stocky body, short legs, swept-back horns and a little beard.
    draw: (k) =>
      p('M52 92 Q54 74 80 72 L132 72 Q150 74 150 92 L150 116 Q100 126 54 116 Z', k.mid) +
      p('M140 82 Q146 56 162 56 Q176 58 176 74 Q170 86 156 90 Z', k.mid) +
      p('M156 58 Q150 34 128 30 M164 58 Q162 36 144 26', 'none', 'stroke-width="5" stroke-linecap="round"') +
      p('M164 86 L160 102 L168 90 Z', k.light) +
      r(62, 112, 9, 46, k.mid, 'rx="4"') + r(80, 114, 9, 44, k.mid, 'rx="4"') +
      r(120, 114, 9, 44, k.mid, 'rx="4"') + r(138, 112, 9, 46, k.mid, 'rx="4"') +
      p('M54 84 L40 72', 'none', 'stroke-width="5" stroke-linecap="round"') +
      c(166, 70, 3, k.accent),
  },
  radar: {
    label: 'Radar',
    aliases: ['radar station', 'early warning', 'surveillance', 'air defence', 'air defense', 'sam', 'anti-aircraft'],
    draw: (k) =>
      p('M40 60 Q100 40 140 110 Q90 128 40 60 Z', k.light) +
      l(90, 86, 118, 64, 'stroke-width="4"') + c(120, 62, 6, k.accent) +
      l(92, 98, 100, 150, 'stroke-width="7"') +
      p('M64 178 L100 146 L136 178 Z', k.mid) +
      p('M132 30 Q156 40 160 64 M144 20 Q176 34 178 66', 'none', 'stroke-width="4" stroke-linecap="round"'),
  },
  satellite: {
    label: 'Satellite',
    aliases: ['satellites', 'spy satellite', 'reconnaissance', 'satellite image', 'imagery', 'orbit'],
    draw: (k) =>
      r(14, 82, 56, 36, k.mid) + l(28, 82, 28, 118, 'stroke-width="2"') + l(42, 82, 42, 118, 'stroke-width="2"') + l(56, 82, 56, 118, 'stroke-width="2"') +
      r(130, 82, 56, 36, k.mid) + l(144, 82, 144, 118, 'stroke-width="2"') + l(158, 82, 158, 118, 'stroke-width="2"') + l(172, 82, 172, 118, 'stroke-width="2"') +
      l(70, 100, 82, 100, 'stroke-width="4"') + l(118, 100, 130, 100, 'stroke-width="4"') +
      r(82, 76, 36, 48, k.light, 'rx="6"') +
      p('M100 124 L100 144 M86 160 Q100 140 114 160', 'none', 'stroke-width="4"') +
      c(100, 100, 5, k.accent),
  },
  unemployment: {
    label: 'Unemployment',
    aliases: ['jobless', 'layoffs', 'recession', 'labour market', 'labor market'],
    draw: (k) =>
      c(80, 54, 18, k.light, 'stroke-width="4"') +
      p('M44 128 Q44 88 80 88 Q116 88 116 128 Z', k.light, 'stroke-width="4"') +
      l(136, 62, 136, 138, 'stroke-width="6" stroke-linecap="round"') +
      p('M112 118 L136 142 L160 118', 'none', 'stroke-width="6" stroke-linecap="round" stroke-linejoin="round"') +
      l(24, 174, 176, 174, 'stroke-width="3"'),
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
  const key = `${name}|${colors.ink}|${colors.light}|${colors.mid}|${colors.accent}|${colors.alternate ?? colors.mid}|${colors.line ?? 3.5}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="400" height="400"><g stroke="${colors.ink}" stroke-width="${colors.line ?? 3.5}" stroke-linejoin="round" stroke-linecap="round">${def.draw(colors)}</g></svg>`;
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
  return `<g stroke="${colors.ink}" stroke-width="${colors.line ?? 3.5}" stroke-linejoin="round" stroke-linecap="round">${def.draw(colors)}</g>`;
}

export const isBuiltInIcon = (id: string | null | undefined): id is string => Boolean(id && id.startsWith(ICON_PREFIX));
