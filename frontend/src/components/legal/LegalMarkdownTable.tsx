'use client';

import React from 'react';
import { renderInlineMarkdown } from './legalMarkdownUtils';

const ALIGN_CLASS: Record<'left' | 'center' | 'right', string> = {
  left: 'text-start',
  center: 'text-center',
  right: 'text-end',
};

interface LegalMarkdownTableProps {
  headers: string[];
  rows: string[][];
  alignments: Array<'left' | 'center' | 'right'>;
  keyPrefix: string;
}

export function LegalMarkdownTable({
  headers,
  rows,
  alignments,
  keyPrefix,
}: LegalMarkdownTableProps) {
  return (
    <div className="my-5">
      <div className="hidden overflow-x-auto rounded-lg border border-foreground/[0.07] sm:block">
        <table className="w-full border-collapse text-start text-[13px]">
          <thead>
            <tr className="border-b border-foreground/[0.07] bg-foreground/[0.025]">
              {headers.map((head, idx) => (
                <th
                  key={`th-${idx}`}
                  className={`px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-fg-dim ${ALIGN_CLASS[alignments[idx] || 'left']}`}
                >
                  {renderInlineMarkdown(head, `th-${keyPrefix}-${idx}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-foreground/[0.05]">
            {rows.map((row, rIdx) => (
              <tr key={`tr-${rIdx}`} className="transition-colors hover:bg-foreground/[0.015]">
                {headers.map((_, cIdx) => (
                  <td
                    key={`td-${rIdx}-${cIdx}`}
                    className={`px-4 py-3 align-top leading-6 text-fg-secondary ${cIdx === 0 ? 'sm:whitespace-nowrap' : ''} ${ALIGN_CLASS[alignments[cIdx] || 'left']}`}
                  >
                    {renderInlineMarkdown(row[cIdx] || '', `td-${keyPrefix}-${rIdx}-${cIdx}`)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="divide-y divide-foreground/[0.06] rounded-lg border border-foreground/[0.07] sm:hidden">
        {rows.map((row, rIdx) => (
          <dl key={`mr-${rIdx}`} className="space-y-2 px-3.5 py-3 text-[13px]">
            {headers.map((head, cIdx) => (
              <div key={`mc-${rIdx}-${cIdx}`} className="space-y-0.5">
                <dt className="text-[10px] font-semibold uppercase tracking-[0.07em] text-fg-faint">
                  {renderInlineMarkdown(head, `mth-${keyPrefix}-${rIdx}-${cIdx}`)}
                </dt>
                <dd className="leading-relaxed text-fg-secondary break-words">
                  {renderInlineMarkdown(row[cIdx] || '', `mtd-${keyPrefix}-${rIdx}-${cIdx}`)}
                </dd>
              </div>
            ))}
          </dl>
        ))}
      </div>
    </div>
  );
}
