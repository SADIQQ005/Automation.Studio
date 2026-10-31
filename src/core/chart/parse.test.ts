import { describe, expect, it } from 'vitest';
import {
  datasetToGrid,
  datasetToText,
  gridToDelimitedText,
  parseDelimitedText,
  parseNumberCell,
} from './parse';
import type { ChartDataset } from '../types';

describe('parseNumberCell', () => {
  it('reads plain and signed numbers', () => {
    expect(parseNumberCell('12')).toEqual({ kind: 'value', value: 12 });
    expect(parseNumberCell(' 3.5 ')).toEqual({ kind: 'value', value: 3.5 });
    expect(parseNumberCell('-40')).toEqual({ kind: 'value', value: -40 });
    expect(parseNumberCell('+7')).toEqual({ kind: 'value', value: 7 });
    expect(parseNumberCell('.5')).toEqual({ kind: 'value', value: 0.5 });
  });

  it('reads scientific notation', () => {
    expect(parseNumberCell('1e3')).toEqual({ kind: 'value', value: 1000 });
    expect(parseNumberCell('2.5E-2')).toEqual({ kind: 'value', value: 0.025 });
  });

  it('treats blank markers as missing, case-insensitively', () => {
    for (const cell of ['', '   ', '-', '—', 'n/a', 'N/A', 'null', 'NaN', 'none']) {
      expect(parseNumberCell(cell)).toEqual({ kind: 'missing' });
    }
  });

  it('flags text and formatted numbers as invalid', () => {
    expect(parseNumberCell('abc')).toEqual({ kind: 'invalid' });
    expect(parseNumberCell('1,234')).toEqual({ kind: 'invalid' });
    expect(parseNumberCell('12%')).toEqual({ kind: 'invalid' });
    expect(parseNumberCell('$4')).toEqual({ kind: 'invalid' });
    expect(parseNumberCell('1 2')).toEqual({ kind: 'invalid' });
  });
});

describe('parseDelimitedText', () => {
  it('returns nothing for blank input', () => {
    expect(parseDelimitedText('')).toEqual({ cells: [], delimiter: null, parseErrors: [] });
    expect(parseDelimitedText('   \n  ')).toEqual({ cells: [], delimiter: null, parseErrors: [] });
  });

  it('detects comma, tab and semicolon delimiters', () => {
    expect(parseDelimitedText('a,b\n1,2').delimiter).toBe(',');
    expect(parseDelimitedText('a\tb\n1\t2').delimiter).toBe('\t');
    expect(parseDelimitedText('a;b\n1;2').delimiter).toBe(';');
  });

  it('trims every cell', () => {
    const grid = parseDelimitedText(' Category , Revenue \n  A , 10 ');
    expect(grid.cells).toEqual([
      ['Category', 'Revenue'],
      ['A', '10'],
    ]);
  });

  it('drops empty lines instead of producing phantom rows', () => {
    const grid = parseDelimitedText('a,b\n\n1,2\n\n');
    expect(grid.cells).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });
});

describe('dataset serialisation', () => {
  const dataset: ChartDataset = {
    categories: ['A', 'B'],
    series: [
      { name: 'Revenue', values: [10, null] },
      { name: 'Costs', values: [4, 6] },
    ],
    unit: 'GBP',
    source: { kind: 'sample', label: 'Sample dataset' },
  };

  it('writes a header plus one row per category, blank for missing', () => {
    expect(datasetToGrid(dataset)).toEqual([
      ['Category', 'Revenue', 'Costs'],
      ['A', '10', '4'],
      ['B', '', '6'],
    ]);
  });

  it('joins on the requested delimiter', () => {
    expect(gridToDelimitedText([['a', 'b']], ',')).toBe('a,b');
    expect(gridToDelimitedText([['a', 'b'], ['c', 'd']], '|')).toBe('a|b\nc|d');
  });

  it('round-trips through text for complete data', () => {
    const complete: ChartDataset = {
      ...dataset,
      series: [
        { name: 'Revenue', values: [10, 20] },
        { name: 'Costs', values: [4, 6] },
      ],
    };
    const text = datasetToText(complete);
    const grid = parseDelimitedText(text).cells;
    expect(grid).toEqual([
      ['Category', 'Revenue', 'Costs'],
      ['A', '10', '4'],
      ['B', '20', '6'],
    ]);
  });
});
