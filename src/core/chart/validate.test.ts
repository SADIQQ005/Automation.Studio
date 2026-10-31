import { describe, expect, it } from 'vitest';
import { analyzeGrid, analyzeText, chartTypeIssues, flattenValues } from './validate';
import type { AnalyzeOptions, DatasetIssue } from './validate';
import { parseDelimitedText } from './parse';
import type { ChartDataset, ChartType } from '../types';

const options = (chartType: ChartType = 'line'): AnalyzeOptions => ({
  chartType,
  unit: '',
  source: { kind: 'pasted', label: 'Pasted table' },
});

const codes = (issues: DatasetIssue[]): string[] => issues.map((issue) => issue.code);
const has = (issues: DatasetIssue[], code: string): boolean => codes(issues).includes(code);

const analyze = (text: string, chartType: ChartType = 'line') =>
  analyzeText(text, options(chartType));

describe('analyzeText happy path', () => {
  it('parses a well-formed two-series table without errors', () => {
    const result = analyze('Category,Revenue,Costs\nA,10,4\nB,20,6\nC,30,9');
    expect(result.issues).toEqual([]);
    expect(result.hasErrors).toBe(false);
    expect(result.dataset.categories).toEqual(['A', 'B', 'C']);
    expect(result.dataset.series).toEqual([
      { name: 'Revenue', values: [10, 20, 30] },
      { name: 'Costs', values: [4, 6, 9] },
    ]);
    expect(flattenValues(result.dataset)).toEqual([10, 20, 30, 4, 6, 9]);
  });
});

describe('structural errors', () => {
  it('flags empty input', () => {
    const result = analyze('   ');
    expect(codes(result.issues)).toEqual(['empty']);
    expect(result.hasErrors).toBe(true);
  });

  it('flags a header with no data rows', () => {
    expect(has(analyze('Category,Revenue').issues, 'no-rows')).toBe(true);
  });

  it('flags a single-column table', () => {
    expect(has(analyze('Category\nA\nB').issues, 'no-value-columns')).toBe(true);
  });

  it('flags a first row that looks like data', () => {
    expect(has(analyze('A,10\nB,20').issues, 'missing-header')).toBe(true);
  });

  it('flags an unnamed value column', () => {
    expect(has(analyze('Category,\nA,10').issues, 'series-name-missing')).toBe(true);
  });

  it('flags duplicate series names', () => {
    expect(has(analyze('Category,Revenue,Revenue\nA,10,20').issues, 'series-name-duplicate')).toBe(
      true,
    );
  });

  it('flags a row with no category', () => {
    expect(has(analyze('Category,Revenue\n,10').issues, 'category-missing')).toBe(true);
  });

  it('flags a repeated category', () => {
    expect(has(analyze('Category,Revenue\nA,10\nA,20').issues, 'category-duplicate')).toBe(true);
  });

  it('flags non-numeric values and names the cell', () => {
    const result = analyze('Category,Revenue\nA,oops');
    expect(has(result.issues, 'value-invalid')).toBe(true);
    const issue = result.issues.find((entry) => entry.code === 'value-invalid');
    expect(issue?.message).toContain('oops');
    expect(issue?.message).toContain('A');
  });

  it('flags a series with no numeric values', () => {
    expect(has(analyze('Category,Revenue,Costs\nA,10,\nB,20,').issues, 'series-empty')).toBe(true);
  });

  it('reports when no numeric values can be read at all', () => {
    const result = analyze('Category,Revenue\nA,oops\nB,bad');
    expect(has(result.issues, 'no-values')).toBe(true);
    expect(result.hasErrors).toBe(true);
  });
});

describe('missing values', () => {
  it('treats blank cells as missing and warns once', () => {
    const result = analyze('Category,Revenue\nA,10\nB,');
    expect(has(result.issues, 'value-missing')).toBe(true);
    expect(result.issues.filter((issue) => issue.code === 'value-missing')).toHaveLength(1);
    expect(result.hasErrors).toBe(false);
    expect(result.dataset.series[0].values).toEqual([10, null]);
  });

  it('does not warn when every cell has a value', () => {
    expect(has(analyze('Category,Revenue\nA,10\nB,20').issues, 'value-missing')).toBe(false);
  });
});

describe('chart type rules', () => {
  it('blocks a pie chart with more than one series', () => {
    const result = analyze('Category,Revenue,Costs\nA,10,4\nB,20,6', 'pie');
    expect(has(result.issues, 'pie-single-series')).toBe(true);
    expect(result.hasErrors).toBe(true);
  });

  it('blocks a pie chart with negative values', () => {
    const result = analyze('Category,Revenue\nA,-5\nB,20', 'pie');
    expect(has(result.issues, 'pie-negative')).toBe(true);
    expect(result.hasErrors).toBe(true);
  });

  it('allows negative values for line and bar charts', () => {
    expect(analyze('Category,Revenue\nA,-5\nB,20', 'line').hasErrors).toBe(false);
    expect(analyze('Category,Revenue\nA,-5\nB,20', 'bar').hasErrors).toBe(false);
  });

  it('warns about a single category', () => {
    expect(has(analyze('Category,Revenue\nA,10').issues, 'single-category')).toBe(true);
  });

  it('warns when a bar chart has many categories', () => {
    const rows = Array.from({ length: 13 }, (_, index) => `C${index},${index + 1}`);
    const text = ['Category,Revenue', ...rows].join('\n');
    expect(has(analyze(text, 'bar').issues, 'many-categories')).toBe(true);
    expect(has(analyze(text, 'line').issues, 'many-categories')).toBe(false);
  });
});

describe('chartTypeIssues heuristics', () => {
  const dataset = (
    values: number[],
    seriesNames: string[] = ['Revenue'],
  ): ChartDataset => ({
    categories: values.map((_, index) => `C${index}`),
    series: seriesNames.map((name, seriesIndex) => ({
      name,
      values: seriesIndex === 0 ? values : values.map((value) => value / 2),
    })),
    unit: '',
    source: { kind: 'pasted', label: 'Pasted table' },
  });

  it('warns when values span an extreme ratio', () => {
    expect(has(chartTypeIssues(dataset([1, 2000]), 'bar'), 'extreme-ratio')).toBe(true);
  });

  it('warns when the range is under 1% of the largest value', () => {
    expect(has(chartTypeIssues(dataset([1000, 1005]), 'line'), 'flat-range')).toBe(true);
  });

  it('warns for very large values', () => {
    expect(has(chartTypeIssues(dataset([2_000_000_000, 1]), 'bar'), 'very-large-values')).toBe(true);
  });

  it('warns when one pie segment dominates', () => {
    expect(has(chartTypeIssues(dataset([99, 1]), 'pie'), 'dominant-segment')).toBe(true);
  });

  it('stays quiet for a balanced dataset', () => {
    expect(chartTypeIssues(dataset([10, 20, 30]), 'bar')).toEqual([]);
  });

  it('stays quiet when a chart type cannot be evaluated yet', () => {
    const empty: ChartDataset = {
      categories: [],
      series: [],
      unit: '',
      source: { kind: 'pasted', label: 'Pasted table' },
    };
    expect(chartTypeIssues(empty, 'pie')).toEqual([]);
  });
});

describe('analyzeGrid', () => {
  it('reports no issues for an empty grid as a single error', () => {
    const result = analyzeGrid([], options());
    expect(codes(result.issues)).toEqual(['empty']);
  });

  it('keeps well-formed rows and drops malformed ones from the dataset', () => {
    const grid = parseDelimitedText('Category,Revenue\nA,10\n,99\nB,20').cells;
    const result = analyzeGrid(grid, options());
    expect(result.dataset.categories).toEqual(['A', 'B']);
    expect(result.dataset.series[0].values).toEqual([10, 20]);
    expect(has(result.issues, 'category-missing')).toBe(true);
  });
});
