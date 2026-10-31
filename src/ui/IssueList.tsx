import React from 'react';
import type { DatasetIssue } from '../core/chart/validate';
import type { TextIssue } from '../core/text/validate';
import { Notice } from './primitives';

type ShownIssue = DatasetIssue | TextIssue;

export const IssueList: React.FC<{ issues: ShownIssue[]; limit?: number }> = ({
  issues,
  limit = 6,
}) => {
  if (issues.length === 0) return null;

  const ordered = [
    ...issues.filter((issue) => issue.severity === 'error'),
    ...issues.filter((issue) => issue.severity === 'warning'),
  ];
  const shown = ordered.slice(0, limit);
  const hidden = ordered.length - shown.length;

  return (
    <div className="space-y-2">
      {shown.map((issue) => (
        <Notice key={`${issue.code}-${issue.message}`} tone={issue.severity === 'error' ? 'error' : 'pending'}>
          <span className="font-semibold">
            {issue.severity === 'error' ? 'Cannot render: ' : 'Check: '}
          </span>
          {issue.message}
          {issue.hint ? (
            <span className="mt-1 block opacity-80">{issue.hint}</span>
          ) : null}
        </Notice>
      ))}
      {hidden > 0 ? (
        <Notice>
          {`${hidden} more ${hidden === 1 ? 'message' : 'messages'} not shown.`}
        </Notice>
      ) : null}
    </div>
  );
};

export const countIssues = (issues: ShownIssue[], severity: 'error' | 'warning'): number =>
  issues.filter((issue) => issue.severity === severity).length;
