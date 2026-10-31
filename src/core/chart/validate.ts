import type { ChartDataset, ChartDataSource, ChartType } from '../types';
import { datasetToGrid, parseDelimitedText, parseNumberCell } from './parse';

export type IssueSeverity = 'error' | 'warning';

export interface DatasetIssue {
  severity: IssueSeverity;
  code: string;
  message: string;
  hint?: string;
}

export interface DatasetAnalysis {
  dataset: ChartDataset;
  issues: DatasetIssue[];
  hasErrors: boolean;
}

export interface AnalyzeOptions {
  chartType: ChartType;
  unit: string;
  source: ChartDataSource;
}

const asError = (code: string, message: string, hint?: string): DatasetIssue => ({
  severity: 'error',
  code,
  message,
  hint,
});

const asWarning = (code: string, message: string, hint?: string): DatasetIssue => ({
  severity: 'warning',
  code,
  message,
  hint,
});

export const emptyDataset = (options: AnalyzeOptions): ChartDataset => ({
  categories: [],
  series: [],
  unit: options.unit,
  source: options.source,
});

export function flattenValues(dataset: ChartDataset): number[] {
  return dataset.series
    .flatMap((series) => series.values)
    .filter((value): value is number => value !== null);
}

const chartTypeLabel: Record<ChartType, string> = {
  line: 'Line charts',
  bar: 'Bar charts',
  pie: 'Pie charts',
};

export function chartTypeIssues(dataset: ChartDataset, chartType: ChartType): DatasetIssue[] {
  const issues: DatasetIssue[] = [];
  const categories = dataset.categories.length;
  const values = flattenValues(dataset);

  if (values.length === 0) {
    return issues;
  }

  if (chartType === 'pie') {
    if (dataset.series.length > 1) {
      issues.push(
        asError(
          'pie-single-series',
          `A pie chart shows a single series, but this dataset has ${dataset.series.length} (${dataset.series
            .map((series) => series.name)
            .join(', ')}).`,
          'Keep one column of values for a pie chart, or switch to a line or bar chart for multiple series.',
        ),
      );
    }
    const negatives = values.filter((value) => value < 0);
    if (negatives.length > 0) {
      issues.push(
        asError(
          'pie-negative',
          `A pie chart cannot show negative values, and this dataset contains ${negatives.length} of them (lowest ${Math.min(...negatives)}).`,
          'Remove or correct the negative values, or switch to a bar or line chart.',
        ),
      );
    }
  }

  if (categories === 1) {
    issues.push(
      asWarning(
        'single-category',
        `There is only one category, so a ${chartType} chart will have nothing to compare against.`,
        'Add at least one more category.',
      ),
    );
  }

  if ((chartType === 'bar' || chartType === 'pie') && categories > 12) {
    issues.push(
      asWarning(
        'many-categories',
        `${categories} categories is a lot to read in a ${chartType} chart.`,
        'Consider a line chart, fewer categories, or grouping small categories together.',
      ),
    );
  }

  const max = Math.max(...values);
  const min = Math.min(...values);
  const maxAbs = Math.max(...values.map((value) => Math.abs(value)));

  if (min > 0 && max / min >= 1000) {
    issues.push(
      asWarning(
        'extreme-ratio',
        `The largest value (${max}) is ${Math.round(max / min)} times the smallest (${min}), which will flatten the small values.`,
        'Check the unit, or split the data into separate charts.',
      ),
    );
  }

  if (max !== min && max - min <= maxAbs * 0.01) {
    issues.push(
      asWarning(
        'flat-range',
        `All values sit between ${min} and ${max}, a spread of under 1% of the largest value, so the chart will look flat.`,
        'Show the difference as a change or index instead of an absolute value.',
      ),
    );
  }

  if (maxAbs >= 1_000_000_000) {
    issues.push(
      asWarning(
        'very-large-values',
        `Values reach ${maxAbs}, which may be hard to label at video resolution.`,
        'Shorten the unit, for example millions or billions.',
      ),
    );
  }

  if (chartType === 'pie' && dataset.series.length === 1) {
    const positives = values.filter((value) => value > 0);
    const total = positives.reduce((sum, value) => sum + value, 0);
    const dominant = positives.find((value) => total > 0 && value / total >= 0.99);
    if (dominant !== undefined && positives.length > 1) {
      issues.push(
        asWarning(
          'dominant-segment',
          `One segment is ${Math.round((dominant / total) * 100)}% of the total, so the remaining slices will be hard to see.`,
          'A bar chart reads better when one value dominates.',
        ),
      );
    }
  }

  return issues;
}

export function analyzeGrid(cells: string[][], options: AnalyzeOptions): DatasetAnalysis {
  const issues: DatasetIssue[] = [];

  if (cells.length === 0) {
    issues.push(
      asError(
        'empty',
        'There is no data to chart yet.',
        'Paste a table whose first row names the categories and each series, then one row per category.',
      ),
    );
    return { dataset: emptyDataset(options), issues, hasErrors: true };
  }

  const header = cells[0];
  const body = cells.slice(1);

  if (header.length < 2) {
    issues.push(
      asError(
        'no-value-columns',
        'Only one column was found, so there are no values to chart.',
        'Add a column of numbers next to the category names, separated by a comma or a tab.',
      ),
    );
  }

  if (body.length === 0) {
    issues.push(
      asError(
        'no-rows',
        'The table has a header row but no data rows.',
        'Add at least one row per category, below the header.',
      ),
    );
  }

  const seriesNames = header.slice(1);
  const numericHeader = seriesNames.filter(
    (name) => parseNumberCell(name).kind === 'value',
  ).length;

  if (numericHeader > 0) {
    issues.push(
      asError(
        'missing-header',
        'The first row looks like data rather than column headers.',
        'Add a header row naming each series, for example "Category, Revenue, Costs".',
      ),
    );
  }

  seriesNames.forEach((name, index) => {
    if (name.length === 0) {
      issues.push(
        asError(
          'series-name-missing',
          `Column ${index + 2} has no series name.`,
          'Give every value column a name so the legend and labels can identify it.',
        ),
      );
    }
  });

  const seenNames = new Set<string>();
  seriesNames.forEach((name) => {
    if (name.length === 0) return;
    if (seenNames.has(name)) {
      issues.push(
        asError(
          'series-name-duplicate',
          `More than one column is named "${name}".`,
          'Rename or remove the duplicate column so each series can be identified.',
        ),
      );
      return;
    }
    seenNames.add(name);
  });

  const categories: string[] = [];
  const keptRows: string[][] = [];
  const seenCategories = new Set<string>();

  body.forEach((row, rowIndex) => {
    const line = rowIndex + 2;
    const category = (row[0] ?? '').trim();

    if (category.length === 0) {
      issues.push(
        asError(
          'category-missing',
          `Row ${line} has no category label.`,
          'Every data row needs a category in the first column, or delete the row.',
        ),
      );
      return;
    }

    if (seenCategories.has(category)) {
      issues.push(
        asError(
          'category-duplicate',
          `Row ${line} repeats the category "${category}".`,
          'Rename or merge the duplicate so each category appears once.',
        ),
      );
      return;
    }

    seenCategories.add(category);
    categories.push(category);
    keptRows.push(row);
  });

  let missingCells = 0;
  const series = seriesNames.map((name, seriesIndex) => {
    const values = keptRows.map((row, rowIndex) => {
      const cell = row[seriesIndex + 1] ?? '';
      const parsed = parseNumberCell(cell);
      if (parsed.kind === 'value') return parsed.value;
      if (parsed.kind === 'missing') {
        missingCells += 1;
        return null;
      }
      issues.push(
        asError(
          'value-invalid',
          `"${cell}" in column "${name}" for category "${categories[rowIndex]}" is not a number.`,
          'Correct the value, or leave the cell blank to mark it as missing.',
        ),
      );
      return null;
    });

    const label = name.length > 0 ? name : `Column ${seriesIndex + 2}`;
    if (values.every((value) => value === null)) {
      issues.push(
        asError(
          'series-empty',
          `Series "${label}" has no numeric values.`,
          'Fill in at least one value, or remove the column.',
        ),
      );
    }

    return { name: label, values };
  });

  if (missingCells > 0) {
    issues.push(
      asWarning(
        'value-missing',
        `${missingCells} cell${missingCells === 1 ? ' is' : 's are'} blank.`,
        'Blank cells are treated as missing: line charts bridge them, bar and pie charts omit them.',
      ),
    );
  }

  const dataset: ChartDataset = {
    categories,
    series,
    unit: options.unit,
    source: options.source,
  };

  if (flattenValues(dataset).length === 0 && series.length > 0 && categories.length > 0) {
    issues.push(
      asError(
        'no-values',
        'No numeric values could be read from this table.',
        'Check that the value columns contain numbers, not text or symbols.',
      ),
    );
  }

  const allIssues = [...issues, ...chartTypeIssues(dataset, options.chartType)];

  return {
    dataset,
    issues: allIssues,
    hasErrors: allIssues.some((issue) => issue.severity === 'error'),
  };
}

export function analyzeText(text: string, options: AnalyzeOptions): DatasetAnalysis {
  const parsed = parseDelimitedText(text);
  const analysis = analyzeGrid(parsed.cells, options);
  if (parsed.parseErrors.length === 0) {
    return analysis;
  }
  const issues: DatasetIssue[] = [
    ...analysis.issues,
    ...parsed.parseErrors.map((message) => asError('csv-parse-error', message)),
  ];
  return { ...analysis, issues, hasErrors: true };
}

export function datasetToDelimitedText(dataset: ChartDataset, delimiter = '\t'): string {
  return datasetToGrid(dataset)
    .map((row) => row.join(delimiter))
    .join('\n');
}
