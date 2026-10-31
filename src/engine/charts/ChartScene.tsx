import React from 'react';
import type { ChartProject } from '../../core/types';
import { parseChartContent } from '../../core/schema';
import { chartTypeIssues } from '../../core/chart/validate';
import { withAdaptiveTheme } from '../../core/colors';
import { BarChart } from './BarChart';
import { LineChart } from './LineChart';
import { PieChart } from './PieChart';

export const ChartScene: React.FC<{ project: ChartProject }> = ({ project }) => {
  const parsed = parseChartContent(project.content);
  if (!parsed.ok) {
    throw new Error(
      `This chart project does not match the project schema, so it cannot be rendered: ${parsed.problems.join('; ')}`,
    );
  }

  const content = parsed.content;
  const blocking = chartTypeIssues(content.dataset, content.chartType).filter(
    (issue) => issue.severity === 'error',
  );
  if (blocking.length > 0) {
    throw new Error(
      `This ${content.chartType} chart cannot be rendered: ${blocking
        .map((issue) => issue.message)
        .join(' ')}`,
    );
  }

  const resolved: ChartProject = {
    ...project,
    content,
    theme: withAdaptiveTheme(project.theme, project.background.color),
  };

  if (content.chartType === 'bar') {
    return <BarChart project={resolved} />;
  }
  if (content.chartType === 'pie') {
    return <PieChart project={resolved} />;
  }
  return <LineChart project={resolved} />;
};
