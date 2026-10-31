import { interpolateLab } from 'd3';
import { parseDelimitedText, parseNumberCell } from '../chart/parse';
import type { MapChoropleth } from '../types';
import { countryById, findCountry } from './data';

export interface ChoroplethRow {
  /** 1-based line in the pasted table. */
  line: number;
  label: string;
  value: number;
  countryId: string;
}

export interface ChoroplethParse {
  rows: ChoroplethRow[];
  /** Names that did not match a country. */
  unmatched: { line: number; label: string }[];
  /** Rows whose value is not a number. */
  invalid: { line: number; label: string; value: string }[];
  /** Countries listed more than once (the last value wins). */
  duplicates: string[];
  hasHeader: boolean;
  parseErrors: string[];
}

/** Strips units and thousands separators people paste with numbers: "4.9%", "$1,200". */
function cleanNumber(cell: string): string {
  return cell.replace(/[%$€£¥₦\s]/g, '').replace(/,(?=\d{3}(\D|$))/g, '');
}

export function parseChoropleth(rawInput: string): ChoroplethParse {
  const grid = parseDelimitedText(rawInput);
  const result: ChoroplethParse = {
    rows: [],
    unmatched: [],
    invalid: [],
    duplicates: [],
    hasHeader: false,
    parseErrors: grid.parseErrors,
  };
  const cells = grid.cells.filter((row) => row.some((cell) => cell.length > 0));
  if (cells.length === 0) return result;

  const first = cells[0];
  const firstValue = parseNumberCell(cleanNumber(first[1] ?? ''));
  result.hasHeader = firstValue.kind !== 'value' && findCountry(first[0] ?? '') === null;

  const byCountry = new Map<string, ChoroplethRow>();
  cells.forEach((row, index) => {
    if (index === 0 && result.hasHeader) return;
    const line = index + 1;
    const label = (row[0] ?? '').trim();
    if (label.length === 0) return;
    const rawValue = (row[1] ?? '').trim();
    const parsed = parseNumberCell(cleanNumber(rawValue));
    const country = findCountry(label);
    if (!country) {
      result.unmatched.push({ line, label });
      return;
    }
    if (parsed.kind !== 'value') {
      if (parsed.kind === 'invalid') result.invalid.push({ line, label, value: rawValue });
      return;
    }
    if (byCountry.has(country.id)) result.duplicates.push(country.name);
    byCountry.set(country.id, { line, label, value: parsed.value, countryId: country.id });
  });
  result.rows = Array.from(byCountry.values()).sort((a, b) => a.line - b.line);
  return result;
}

export interface ChoroplethDomain {
  min: number;
  max: number;
}

export function choroplethDomain(rows: ChoroplethRow[], config: MapChoropleth): ChoroplethDomain | null {
  if (rows.length === 0) return null;
  const values = rows.map((row) => row.value);
  const min = config.domainMin ?? Math.min(...values);
  const max = config.domainMax ?? Math.max(...values);
  if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
  return { min, max };
}

/**
 * Where a value sits on the colour ramp, 0 to 1. Linear and log scale by value
 * (log needs positive numbers and falls back to linear otherwise); quantile
 * scales by rank so every class holds a similar number of countries.
 */
export function choroplethPosition(
  value: number,
  rows: ChoroplethRow[],
  domain: ChoroplethDomain,
  config: MapChoropleth,
): number {
  let t: number;
  if (config.scale === 'quantile') {
    const sorted = rows.map((row) => row.value).sort((a, b) => a - b);
    if (sorted.length <= 1) t = 1;
    else {
      let below = 0;
      let equal = 0;
      for (const item of sorted) {
        if (item < value) below += 1;
        else if (item === value) equal += 1;
      }
      t = (below + Math.max(0, equal - 1) / 2) / (sorted.length - 1);
    }
  } else if (config.scale === 'log' && domain.min > 0 && value > 0) {
    const lo = Math.log(domain.min);
    const hi = Math.log(domain.max);
    t = hi === lo ? 1 : (Math.log(value) - lo) / (hi - lo);
  } else {
    t = domain.max === domain.min ? 1 : (value - domain.min) / (domain.max - domain.min);
  }
  t = Math.min(1, Math.max(0, t));
  const steps = Math.round(config.steps);
  if (steps >= 2) {
    const bucket = Math.min(steps - 1, Math.floor(t * steps));
    t = bucket / (steps - 1);
  }
  return t;
}

export function choroplethRampColor(t: number, config: MapChoropleth): string {
  const clamped = Math.min(1, Math.max(0, t));
  if (config.useMid) {
    return clamped < 0.5
      ? interpolateLab(config.colorLow, config.colorMid)(clamped * 2)
      : interpolateLab(config.colorMid, config.colorHigh)((clamped - 0.5) * 2);
  }
  return interpolateLab(config.colorLow, config.colorHigh)(clamped);
}

export interface ChoroplethFill {
  countryId: string;
  value: number;
  color: string;
  /** Frames added to the reveal start for this country. */
  delay: number;
}

export function choroplethFills(parse: ChoroplethParse, config: MapChoropleth): ChoroplethFill[] {
  const domain = choroplethDomain(parse.rows, config);
  if (!domain) return [];
  const ordered = [...parse.rows];
  if (config.order === 'ascending') ordered.sort((a, b) => a.value - b.value);
  else if (config.order === 'descending') ordered.sort((a, b) => b.value - a.value);
  else if (config.order === 'west-to-east') {
    ordered.sort(
      (a, b) =>
        (countryById(a.countryId)?.labelPoint[0] ?? 0) - (countryById(b.countryId)?.labelPoint[0] ?? 0),
    );
  }
  const stagger = config.order === 'together' ? 0 : Math.max(0, config.staggerFrames);
  return ordered.map((row, index) => ({
    countryId: row.countryId,
    value: row.value,
    color: choroplethRampColor(choroplethPosition(row.value, parse.rows, domain, config), config),
    delay: index * stagger,
  }));
}

export function formatChoroplethValue(value: number, config: MapChoropleth): string {
  const decimals = Math.min(6, Math.max(0, Math.round(config.decimals)));
  const formatted = value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  const unit = config.unit.trim();
  const spacer = unit.length > 1 && !unit.startsWith('%') ? ' ' : '';
  return `${config.prefix}${formatted}${unit ? `${spacer}${unit}` : ''}`;
}

export interface LegendStop {
  color: string;
  label: string;
}

/** The legend's colour blocks (stepped) or end labels (continuous). */
export function choroplethLegend(
  parse: ChoroplethParse,
  config: MapChoropleth,
): { continuous: boolean; stops: LegendStop[]; min: string; max: string } | null {
  const domain = choroplethDomain(parse.rows, config);
  if (!domain) return null;
  const steps = Math.round(config.steps);
  const min = formatChoroplethValue(domain.min, config);
  const max = formatChoroplethValue(domain.max, config);
  if (steps < 2) {
    const stops = Array.from({ length: 11 }, (_, index) => ({
      color: choroplethRampColor(index / 10, config),
      label: '',
    }));
    return { continuous: true, stops, min, max };
  }
  const stops: LegendStop[] = [];
  for (let index = 0; index < steps; index += 1) {
    const color = choroplethRampColor(index / (steps - 1), config);
    let label: string;
    if (config.scale === 'quantile') {
      const sorted = parse.rows.map((row) => row.value).sort((a, b) => a - b);
      const at = (fraction: number) =>
        sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(fraction * (sorted.length - 1))))];
      label = formatChoroplethValue(at(index / steps), config);
    } else if (config.scale === 'log' && domain.min > 0) {
      const lo = Math.log(domain.min);
      const hi = Math.log(domain.max);
      label = formatChoroplethValue(Math.exp(lo + ((hi - lo) * index) / steps), config);
    } else {
      label = formatChoroplethValue(domain.min + ((domain.max - domain.min) * index) / steps, config);
    }
    stops.push({ color, label });
  }
  return { continuous: false, stops, min, max };
}
