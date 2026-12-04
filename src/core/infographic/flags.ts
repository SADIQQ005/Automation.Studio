/**
 * A small, local flag set for the countries that come up most often in
 * documentary stories. Each flag is drawn in code as SVG in a 3:2 box, so it
 * renders on the first frame with no upload, network or emoji support.
 *
 * The drawings are deliberately simplified: recognisable at card and marker
 * size, in the same clean editorial spirit as the built-in icons.
 */

export interface FlagDefinition {
  /** ISO 3166-1 alpha-2 code. */
  iso2: string;
  name: string;
  aliases: string[];
  draw: () => string;
}

const rect = (x: number, y: number, w: number, h: number, fill: string, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
const circle = (x: number, y: number, radius: number, fill: string, extra = '') =>
  `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}" ${extra}/>`;
const path = (d: string, fill: string, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const line = (x1: number, y1: number, x2: number, y2: number, stroke: string, width: number) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round"/>`;
const polygon = (points: string, fill: string, extra = '') => `<polygon points="${points}" fill="${fill}" ${extra}/>`;

/** A five-pointed star, point upwards by default. */
const star = (cx: number, cy: number, radius: number, fill: string, rotation = -Math.PI / 2) => {
  const points = Array.from({ length: 10 }, (_, index) => {
    const r = index % 2 === 0 ? radius : radius * 0.42;
    const angle = rotation + (index * Math.PI) / 5;
    return `${(cx + Math.cos(angle) * r).toFixed(2)},${(cy + Math.sin(angle) * r).toFixed(2)}`;
  }).join(' ');
  return polygon(points, fill);
};

const unionJack = (x: number, y: number, w: number, h: number) => {
  const scale = `translate(${x} ${y}) scale(${w / 60} ${h / 40})`;
  return `<g transform="${scale}">
    ${rect(0, 0, 60, 40, '#012169')}
    ${line(0, 0, 60, 40, '#FFFFFF', 9)}
    ${line(60, 0, 0, 40, '#FFFFFF', 9)}
    ${line(0, 0, 60, 40, '#C8102E', 4)}
    ${line(60, 0, 0, 40, '#C8102E', 4)}
    ${line(27, 0, 27, 40, '#FFFFFF', 13)}
    ${line(0, 20, 60, 20, '#FFFFFF', 13)}
    ${line(27, 0, 27, 40, '#C8102E', 7)}
    ${line(0, 20, 60, 20, '#C8102E', 7)}
  </g>`;
};

const mapleLeaf = (cx: number, cy: number, size: number) => {
  const shape: [number, number][] = [
    [0, -1.1],
    [0.18, -0.5],
    [0.58, -0.82],
    [0.4, -0.28],
    [0.98, -0.42],
    [0.54, 0.1],
    [0.88, 0.36],
    [0.28, 0.44],
    [0.34, 0.94],
    [0, 0.64],
    [-0.34, 0.94],
    [-0.28, 0.44],
    [-0.88, 0.36],
    [-0.54, 0.1],
    [-0.98, -0.42],
    [-0.4, -0.28],
    [-0.58, -0.82],
    [-0.18, -0.5],
  ];
  return polygon(shape.map(([x, y]) => `${(cx + x * size).toFixed(2)},${(cy + y * size).toFixed(2)}`).join(' '), '#D80621');
};

const sun = (cx: number, cy: number, radius: number, color: string) => {
  const rays = Array.from({ length: 16 }, (_, index) => {
    const angle = (index / 16) * Math.PI * 2;
    const inner = radius * 1.25;
    const outer = radius * 1.85;
    return line(
      cx + Math.cos(angle) * inner,
      cy + Math.sin(angle) * inner,
      cx + Math.cos(angle) * outer,
      cy + Math.sin(angle) * outer,
      color,
      0.7,
    );
  }).join('');
  return `${circle(cx, cy, radius, color)}${rays}`;
};

const crescent = (cx: number, cy: number, radius: number, color: string, field: string) =>
  `${circle(cx, cy, radius, color)}${circle(cx + radius * 0.28, cy, radius * 0.82, field)}`;

const stripesH = (colors: string[], height = 40) => {
  const h = height / colors.length;
  return colors.map((color, index) => rect(0, index * h, 60, h + 0.1, color)).join('');
};
const stripesV = (colors: string[], width = 60) => {
  const w = width / colors.length;
  return colors.map((color, index) => rect(index * w, 0, w + 0.1, 40, color)).join('');
};

const US_STARS = (() => {
  let out = '';
  for (let row = 0; row < 9; row += 1) {
    const count = row % 2 === 0 ? 6 : 5;
    for (let col = 0; col < count; col += 1) {
      const x = 2.1 + (col * 19.8) / Math.max(1, count - 1) + (row % 2 === 0 ? 0 : 1.65);
      const y = 2.2 + row * 2.1;
      out += star(x, y, 0.72, '#FFFFFF');
    }
  }
  return out;
})();

const DEFS: Record<string, Omit<FlagDefinition, 'iso2'>> = {
  US: {
    name: 'United States',
    aliases: ['usa', 'america', 'united states of america', 'us'],
    draw: () => {
      const stripe = 40 / 13;
      let out = rect(0, 0, 60, 40, '#FFFFFF');
      for (let index = 0; index < 13; index += 2) out += rect(0, index * stripe, 60, stripe, '#B22234');
      out += rect(0, 0, 24, stripe * 7, '#3C3B6E');
      return out + US_STARS;
    },
  },
  GB: {
    name: 'United Kingdom',
    aliases: ['uk', 'britain', 'great britain', 'england', 'scotland', 'wales', 'northern ireland'],
    draw: () => unionJack(0, 0, 60, 40),
  },
  CN: {
    name: 'China',
    aliases: ['prc', "people's republic of china", 'chinese'],
    draw: () =>
      rect(0, 0, 60, 40, '#DE2910') +
      star(12, 11, 6, '#FFDE00') +
      star(23, 5, 2, '#FFDE00') +
      star(28, 10, 2, '#FFDE00') +
      star(28, 17, 2, '#FFDE00') +
      star(23, 22, 2, '#FFDE00'),
  },
  RU: {
    name: 'Russia',
    aliases: ['russian federation', 'russian'],
    draw: () => stripesH(['#FFFFFF', '#0039A6', '#D52B1E']),
  },
  IN: {
    name: 'India',
    aliases: ['indian', 'bharat'],
    draw: () => {
      const spokes = Array.from({ length: 24 }, (_, index) => {
        const angle = (index / 24) * Math.PI * 2;
        return line(30, 20, 30 + Math.cos(angle) * 5.2, 20 + Math.sin(angle) * 5.2, '#000080', 0.5);
      }).join('');
      return stripesH(['#FF9933', '#FFFFFF', '#138808']) + circle(30, 20, 5.2, 'none', 'stroke="#000080" stroke-width="1"') + spokes;
    },
  },
  JP: {
    name: 'Japan',
    aliases: ['japanese', 'nippon'],
    draw: () => rect(0, 0, 60, 40, '#FFFFFF') + circle(30, 20, 8, '#BC002D'),
  },
  DE: {
    name: 'Germany',
    aliases: ['german', 'deutschland'],
    draw: () => stripesH(['#000000', '#DD0000', '#FFCE00']),
  },
  FR: {
    name: 'France',
    aliases: ['french', 'francaise'],
    draw: () => stripesV(['#0055A4', '#FFFFFF', '#EF4135']),
  },
  IT: {
    name: 'Italy',
    aliases: ['italian', 'italia'],
    draw: () => stripesV(['#009246', '#FFFFFF', '#CE2B37']),
  },
  ES: {
    name: 'Spain',
    aliases: ['spanish', 'espana'],
    draw: () =>
      rect(0, 0, 60, 40, '#AA151B') +
      rect(0, 10, 60, 20, '#F1BF00') +
      rect(13, 16, 7, 9, '#AA151B', 'rx="1"') +
      rect(15, 18, 3, 5, '#F1BF00', 'rx="0.5"'),
  },
  CA: {
    name: 'Canada',
    aliases: ['canadian'],
    draw: () => rect(0, 0, 60, 40, '#FFFFFF') + rect(0, 0, 15, 40, '#D80621') + rect(45, 0, 15, 40, '#D80621') + mapleLeaf(30, 20, 10),
  },
  BR: {
    name: 'Brazil',
    aliases: ['brazilian', 'brasil'],
    draw: () =>
      rect(0, 0, 60, 40, '#009C3B') +
      polygon('30,6 54,20 30,34 6,20', '#FFDF00') +
      circle(30, 20, 8, '#002776') +
      path('M22.5 21.5 Q30 17 37.5 18.5', 'none', 'stroke="#FFFFFF" stroke-width="1.6"') +
      circle(26, 16, 0.7, '#FFFFFF') +
      circle(34, 23, 0.6, '#FFFFFF') +
      circle(30, 14, 0.55, '#FFFFFF'),
  },
  MX: {
    name: 'Mexico',
    aliases: ['mexican', 'mexico'],
    draw: () =>
      stripesV(['#006847', '#FFFFFF', '#CE1126']) +
      rect(28, 16, 4, 6, '#8B5A2B', 'rx="0.8"') +
      path('M24 22 Q30 27 36 22 L34 24 Q30 28 26 24 Z', '#4F6D3A'),
  },
  AR: {
    name: 'Argentina',
    aliases: ['argentine', 'argentinian'],
    draw: () => stripesH(['#74ACDF', '#FFFFFF', '#74ACDF']) + sun(30, 20, 2.6, '#F6B40E'),
  },
  AU: {
    name: 'Australia',
    aliases: ['australian', 'aussie'],
    draw: () =>
      rect(0, 0, 60, 40, '#012169') +
      unionJack(0, 0, 30, 20) +
      star(15, 31, 4, '#FFFFFF') +
      star(45, 9, 2.6, '#FFFFFF') +
      star(51, 19, 2.2, '#FFFFFF') +
      star(40, 26, 2.6, '#FFFFFF') +
      star(47, 33, 2.1, '#FFFFFF') +
      star(45, 20, 1.1, '#FFFFFF'),
  },
  ZA: {
    name: 'South Africa',
    aliases: ['south african', 'rsa'],
    draw: () =>
      rect(0, 0, 60, 40, '#DE3831') +
      rect(0, 20, 60, 20, '#002395') +
      path('M0 0 L30 20 L0 40 L12 40 L42 20 L12 0 Z', '#FFFFFF') +
      path('M0 3 L27 20 L0 37 L9 37 L36 20 L9 3 Z', '#007A4D') +
      path('M0 7 L21 20 L0 33 L0 7 Z', '#000000', 'stroke="#FFB612" stroke-width="1.6"'),
  },
  NG: {
    name: 'Nigeria',
    aliases: ['nigerian'],
    draw: () => stripesV(['#008753', '#FFFFFF', '#008753']),
  },
  EG: {
    name: 'Egypt',
    aliases: ['egyptian'],
    draw: () =>
      stripesH(['#CE1126', '#FFFFFF', '#000000']) +
      polygon('27,17 33,17 32,20 35,22 32,22 30,26 28,22 25,22 28,20', '#C09300') +
      rect(29, 14, 2, 4, '#C09300', 'rx="1"'),
  },
  SY: {
    name: 'Syria',
    aliases: ['syrian', 'syrian arab republic'],
    // The independence flag: flown after Syria left the union with Egypt in 1961, and again since 2024.
    draw: () =>
      stripesH(['#007A3D', '#FFFFFF', '#000000']) +
      star(18, 20, 3.4, '#CE1126') +
      star(30, 20, 3.4, '#CE1126') +
      star(42, 20, 3.4, '#CE1126'),
  },
  LY: {
    name: 'Libya',
    aliases: ['libyan', 'kingdom of libya'],
    // Red, black (twice as tall) and green, with a white crescent and star: the 1951 flag, flown again since 2011.
    draw: () =>
      rect(0, 0, 60, 10, '#E70013') +
      rect(0, 10, 60, 20, '#000000') +
      rect(0, 30, 60, 10, '#239E46') +
      crescent(28, 20, 6, '#FFFFFF', '#000000') +
      star(33.5, 20, 2.6, '#FFFFFF'),
  },
  XL: {
    name: 'Libyan Arab Republic',
    aliases: ['libya 1969', 'libya-1969', 'libyan arab republic', 'libya revolution', 'libya 1970'],
    // Red, white and black bands: the flag Gaddafi's republic flew from 1969 to 1972 (no emblem).
    draw: () => rect(0, 0, 60, 13.34, '#CE1126') + rect(0, 13.33, 60, 13.34, '#FFFFFF') + rect(0, 26.66, 60, 13.34, '#000000'),
  },
  XG: {
    name: 'Libyan Arab Jamahiriya',
    aliases: ['libya 1977', 'libya-1977', 'jamahiriya', 'libyan arab jamahiriya', 'green flag'],
    // Plain green: the Jamahiriya's flag from 1977 to 2011.
    draw: () => rect(0, 0, 60, 40, '#009A00'),
  },
  SA: {
    name: 'Saudi Arabia',
    aliases: ['saudi', 'ksa', 'saudi arabian'],
    draw: () =>
      rect(0, 0, 60, 40, '#006C35') +
      path('M12 14 Q18 11 24 14 T36 14 T48 14', 'none', 'stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"') +
      path('M14 18 Q22 15 30 18 T46 18', 'none', 'stroke="#FFFFFF" stroke-width="1.4" stroke-linecap="round"') +
      path('M11 27 L49 27', 'none', 'stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"') +
      path('M46 24 L49 27 L46 30', 'none', 'stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"'),
  },
  AE: {
    name: 'United Arab Emirates',
    aliases: ['uae', 'emirates'],
    draw: () => rect(0, 0, 60, 40, '#FFFFFF') + rect(0, 0, 15, 40, '#FF0000') + rect(15, 0, 45, 13.33, '#00732F') + rect(15, 26.66, 45, 13.34, '#000000'),
  },
  TR: {
    name: 'Turkey',
    aliases: ['turkish', 'turkiye'],
    draw: () => rect(0, 0, 60, 40, '#E30A17') + crescent(26, 20, 9, '#FFFFFF', '#E30A17') + star(39, 20, 3.4, '#FFFFFF', Math.PI / 2),
  },
  IR: {
    name: 'Iran',
    aliases: ['iranian', 'persia'],
    draw: () =>
      stripesH(['#239F40', '#FFFFFF', '#DA0000']) +
      path('M30 13 L32 17 L29 16 L30 20 L31 16 L28 17 Z', '#DA0000') +
      rect(29, 20, 2, 6, '#DA0000', 'rx="1"') +
      circle(30, 23, 3, 'none', 'stroke="#DA0000" stroke-width="0.8"'),
  },
  IL: {
    name: 'Israel',
    aliases: ['israeli'],
    draw: () =>
      rect(0, 0, 60, 40, '#FFFFFF') +
      rect(0, 5, 60, 4, '#0038B8') +
      rect(0, 31, 60, 4, '#0038B8') +
      polygon('30,11 37,24 23,24', 'none', 'stroke="#0038B8" stroke-width="1.6"') +
      polygon('30,29 37,16 23,16', 'none', 'stroke="#0038B8" stroke-width="1.6"'),
  },
  UA: {
    name: 'Ukraine',
    aliases: ['ukrainian'],
    draw: () => rect(0, 0, 60, 20, '#0057B7') + rect(0, 20, 60, 20, '#FFD700'),
  },
  PL: {
    name: 'Poland',
    aliases: ['polish', 'polska'],
    draw: () => rect(0, 0, 60, 20, '#FFFFFF') + rect(0, 20, 60, 20, '#DC143C'),
  },
  NL: {
    name: 'Netherlands',
    aliases: ['dutch', 'holland'],
    draw: () => stripesH(['#AE1C28', '#FFFFFF', '#21468B']),
  },
  BE: {
    name: 'Belgium',
    aliases: ['belgian'],
    draw: () => stripesV(['#000000', '#FAE042', '#ED2939']),
  },
  SE: {
    name: 'Sweden',
    aliases: ['swedish'],
    draw: () =>
      rect(0, 0, 60, 40, '#006AA7') +
      rect(18, 0, 7, 40, '#FECC02') +
      rect(0, 16.5, 60, 7, '#FECC02'),
  },
  NO: {
    name: 'Norway',
    aliases: ['norwegian'],
    draw: () =>
      rect(0, 0, 60, 40, '#BA0C2F') +
      rect(14, 0, 14, 40, '#FFFFFF') +
      rect(0, 13, 60, 14, '#FFFFFF') +
      rect(17, 0, 8, 40, '#00205B') +
      rect(0, 16, 60, 8, '#00205B'),
  },
  DK: {
    name: 'Denmark',
    aliases: ['danish', 'danmark'],
    draw: () => rect(0, 0, 60, 40, '#C60C30') + rect(20, 0, 6, 40, '#FFFFFF') + rect(0, 17, 60, 6, '#FFFFFF'),
  },
  FI: {
    name: 'Finland',
    aliases: ['finnish', 'suomi'],
    draw: () => rect(0, 0, 60, 40, '#FFFFFF') + rect(17, 0, 9, 40, '#003580') + rect(0, 15.5, 60, 9, '#003580'),
  },
  CH: {
    name: 'Switzerland',
    aliases: ['swiss', 'schweiz'],
    draw: () => rect(0, 0, 60, 40, '#D52B1E') + rect(26, 10, 8, 20, '#FFFFFF') + rect(20, 16, 20, 8, '#FFFFFF'),
  },
  GR: {
    name: 'Greece',
    aliases: ['greek', 'hellas'],
    draw: () => {
      const stripe = 40 / 9;
      let out = rect(0, 0, 60, 40, '#FFFFFF');
      for (let index = 0; index < 9; index += 2) out += rect(0, index * stripe, 60, stripe, '#0D5EAF');
      out += rect(0, 0, 22, stripe * 5, '#0D5EAF');
      out += rect(9, 0, 4, stripe * 5, '#FFFFFF');
      return out + rect(0, stripe * 2.5 - 2, 22, 4, '#FFFFFF');
    },
  },
  PT: {
    name: 'Portugal',
    aliases: ['portuguese'],
    draw: () =>
      rect(0, 0, 60, 40, '#FF0000') +
      rect(0, 0, 24, 40, '#006600') +
      circle(24, 20, 7, '#FFD700') +
      circle(24, 20, 3.6, '#FFFFFF') +
      rect(21.5, 17, 5, 6, '#FF0000', 'rx="1"') +
      rect(23, 19, 2, 3, '#FFFFFF', 'rx="0.5"'),
  },
  IE: {
    name: 'Ireland',
    aliases: ['irish', 'eire'],
    draw: () => stripesV(['#169B62', '#FFFFFF', '#FF883E']),
  },
  ID: {
    name: 'Indonesia',
    aliases: ['indonesian'],
    draw: () => rect(0, 0, 60, 20, '#CE1126') + rect(0, 20, 60, 20, '#FFFFFF'),
  },
  KP: {
    name: 'North Korea',
    aliases: ['dprk', 'democratic peoples republic of korea', 'pyongyang'],
    draw: () =>
      rect(0, 0, 60, 40, '#024FA2') +
      rect(0, 6.2, 60, 1.6, '#FFFFFF') +
      rect(0, 32.2, 60, 1.6, '#FFFFFF') +
      rect(0, 7.8, 60, 24.4, '#ED1C27') +
      circle(20, 20, 8.2, '#FFFFFF') +
      polygon(
        Array.from({ length: 10 }, (_, index) => {
          const radius = index % 2 === 0 ? 7.6 : 3.05;
          const angle = -Math.PI / 2 + (index * Math.PI) / 5;
          return `${(20 + Math.cos(angle) * radius).toFixed(2)},${(20 + Math.sin(angle) * radius).toFixed(2)}`;
        }).join(' '),
        '#ED1C27',
      ),
  },
  KR: {
    name: 'South Korea',
    aliases: ['korea', 'korean', 'republic of korea'],
    draw: () => {
      const bars = (x: number, y: number, angle: number) =>
        `<g transform="rotate(${angle} ${x} ${y})">${rect(x - 5, y - 1.5, 10, 1.3, '#000000')}${rect(x - 5, y + 0.4, 10, 1.3, '#000000')}${rect(x - 5, y + 2.3, 10, 1.3, '#000000')}</g>`;
      return (
        rect(0, 0, 60, 40, '#FFFFFF') +
        circle(30, 20, 9, '#CD2E3A') +
        path('M21 20 A9 9 0 0 0 39 20 Z', '#0047A0') +
        circle(26.5, 17.5, 4.5, '#CD2E3A') +
        circle(33.5, 22.5, 4.5, '#0047A0') +
        bars(13, 9, -56) +
        bars(47, 9, 56) +
        bars(13, 31, 56) +
        bars(47, 31, -56)
      );
    },
  },
  PK: {
    name: 'Pakistan',
    aliases: ['pakistani'],
    draw: () =>
      rect(0, 0, 60, 40, '#01411C') +
      rect(0, 0, 15, 40, '#FFFFFF') +
      crescent(33, 20, 9, '#FFFFFF', '#01411C') +
      star(43, 14, 2.5, '#FFFFFF', Math.PI / 2),
  },
  AF: {
    name: 'Afghanistan',
    aliases: ['afghan'],
    draw: () =>
      stripesV(['#000000', '#D32011', '#007A36']) +
      circle(30, 20, 6.5, '#FFFFFF', 'opacity="0.92"') +
      path('M26 22 L34 22 L32 17 L30 20 L28 17 Z', '#C8A951') +
      circle(30, 20, 6.5, 'none', 'stroke="#C8A951" stroke-width="0.7"'),
  },
  VN: {
    name: 'Vietnam',
    aliases: ['vietnamese', 'viet nam'],
    draw: () => rect(0, 0, 60, 40, '#DA251D') + star(30, 20, 8, '#FFFF00'),
  },
};

export const FLAG_DEFINITIONS: FlagDefinition[] = Object.entries(DEFS).map(([iso2, def]) => ({ iso2, ...def }));

const normal = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** Finds a flag by ISO2 code, English name or a common alias ("UK", "America", "Brasil"). */
export function findFlag(query: string): FlagDefinition | null {
  const key = normal(query);
  if (!key) return null;
  return (
    FLAG_DEFINITIONS.find((flag) => normal(flag.iso2) === key) ??
    FLAG_DEFINITIONS.find((flag) => normal(flag.name) === key) ??
    FLAG_DEFINITIONS.find((flag) => flag.aliases.some((alias) => normal(alias) === key)) ??
    FLAG_DEFINITIONS.find((flag) => normal(flag.name).startsWith(key) || key.startsWith(normal(flag.name))) ??
    null
  );
}

const cache = new Map<string, string>();

/**
 * The flag's drawing as SVG markup for a 60 × 40 viewBox, to place inline.
 * Inline markup is there on the first frame, unlike a data URL image which can
 * arrive a frame late in a render.
 */
export function flagMarkup(code: string): string | null {
  const flag = findFlag(code);
  if (!flag) return null;
  const hit = cache.get(flag.iso2);
  if (hit) return hit;
  const markup = `<g>${flag.draw()}<rect x="0.5" y="0.5" width="59" height="39" fill="none" stroke="rgba(0,0,0,0.28)" stroke-width="1"/></g>`;
  cache.set(flag.iso2, markup);
  return markup;
}

const urlCache = new Map<string, string>();

/** The flag as an SVG data URL, for places that need an image source. */
export function flagDataUrl(code: string): string | null {
  const flag = findFlag(code);
  if (!flag) return null;
  const hit = urlCache.get(flag.iso2);
  if (hit) return hit;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 40" width="300" height="200">${flagMarkup(flag.iso2)}</svg>`;
  const url = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  urlCache.set(flag.iso2, url);
  return url;
}

/** The countries in the set, in the order they were defined. */
export const FLAG_COUNTRIES = FLAG_DEFINITIONS;
