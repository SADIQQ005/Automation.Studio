import Papa from 'papaparse';
import type { ChartDataset } from '../types';

export interface ParsedGrid {
  cells: string[][];
  delimiter: string | null;
  parseErrors: string[];
}

const MISSING_CELLS = new Set(['', '-', '–', '—', 'n/a', 'na', 'null', 'nan', 'none']);

export type CellValue =
  | { kind: 'value'; value: number }
  | { kind: 'missing' }
  | { kind: 'invalid' };

const NUMERIC_CELL = /^[+-]?(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?$/;

export function parseNumberCell(cell: string): CellValue {
  const trimmed = cell.trim();
  if (MISSING_CELLS.has(trimmed.toLowerCase())) {
    return { kind: 'missing' };
  }
  if (!NUMERIC_CELL.test(trimmed)) {
    return { kind: 'invalid' };
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value)) {
    return { kind: 'invalid' };
  }
  return { kind: 'value', value };
}

export function parseDelimitedText(text: string): ParsedGrid {
  if (text.trim().length === 0) {
    return { cells: [], delimiter: null, parseErrors: [] };
  }

  const result = Papa.parse<string[]>(text, {
    skipEmptyLines: 'greedy',
  });

  const parseErrors = result.errors
    .filter((error) => error.code !== 'UndetectableDelimiter')
    .map((error) =>
      error.row === undefined ? error.message : `Row ${error.row + 1}: ${error.message}`,
    );

  return {
    cells: result.data.map((row) => row.map((cell) => cell.trim())),
    delimiter: result.meta.delimiter ?? null,
    parseErrors,
  };
}

export function datasetToGrid(dataset: ChartDataset): string[][] {
  const header = ['Category', ...dataset.series.map((series) => series.name)];
  const rows = dataset.categories.map((category, index) => [
    category,
    ...dataset.series.map((series) => {
      const value = series.values[index];
      return value === undefined || value === null ? '' : String(value);
    }),
  ]);
  return [header, ...rows];
}

export function gridToDelimitedText(grid: string[][], delimiter = '\t'): string {
  return grid.map((row) => row.join(delimiter)).join('\n');
}

export function datasetToText(dataset: ChartDataset): string {
  return gridToDelimitedText(datasetToGrid(dataset));
}
