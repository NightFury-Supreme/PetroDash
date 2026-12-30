'use client';

import React from 'react';
import { Check, Link2 } from 'lucide-react';
import { createSlugger, renderInlineMarkdown, stripInlineSyntax } from './legalMarkdownUtils';
import { LegalMarkdownTable } from './LegalMarkdownTable';

function splitTableCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const cells = splitTableCells(line);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function getColumnAlign(cell: string): 'left' | 'center' | 'right' {
  if (cell.startsWith(':') && cell.endsWith(':')) return 'center';
  if (cell.endsWith(':')) return 'right';
  return 'left';
}

const BLOCK_START_RE = /^(#{1,6}\s+|(`{3,}|~{3,})|[-*+]\s+|\d+\.\s+|>\s?|(---+|___+|\*\*\*+)$)/;

export function LegalMarkdown({
  content,
  hideLeadingH1 = false,
}: {
  content: string;
  hideLeadingH1?: boolean;
}) {
  const lines = String(content || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  const slugify = createSlugger();
  let i = 0;
  let skippedLeadingH1 = false;

  while (i < lines.length) {
    const trimmed = lines[i].trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    const fenceMatch = trimmed.match(/^(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      const minLen = fenceMatch[1].length;
      const lang = fenceMatch[2].trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length) {
        const closeRe = new RegExp(`^\\s*${marker}{${minLen},}\\s*$`);
        if (closeRe.test(lines[i])) {
          i += 1;
          break;
        }
        codeLines.push(lines[i]);
        i += 1;
      }
      blocks.push(
        <div
          key={`code-${i}`}
          className="my-5 overflow-hidden rounded-lg border border-foreground/[0.07] bg-foreground/[0.025]"
        >
          {lang && (
            <div className="border-b border-foreground/[0.06] px-4 py-1.5 font-mono text-[10px] uppercase tracking-wider text-fg-faint">
              {lang}
            </div>
          )}
          <pre className="overflow-x-auto p-4 font-mono text-[12.5px] leading-relaxed text-fg-body">
            <code>{codeLines.join('\n')}</code>
          </pre>
        </div>
      );
      continue;
    }

    if (/^(---+|___+|\*\*\*+)$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} className="my-8 border-foreground/[0.07]" />);
      i += 1;
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const rawHeading = headingMatch[2].trim();
      const id = slugify(stripInlineSyntax(rawHeading));
      const inner = renderInlineMarkdown(rawHeading, `h-${i}`);

      const scrollToAnchor = (e: React.MouseEvent<HTMLAnchorElement>) => {
        e.preventDefault();
        const el = document.getElementById(id);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (typeof window !== 'undefined') {
          window.history.replaceState(null, '', `#${encodeURIComponent(id)}`);
        }
      };

      if (level === 1) {
        if (hideLeadingH1 && !skippedLeadingH1 && blocks.length === 0) {
          skippedLeadingH1 = true;
          i += 1;
          continue;
        }
        blocks.push(
          <h2 key={`h-${i}`} id={id} className="scroll-mt-24 pt-2 first:pt-0 text-xl sm:text-2xl font-semibold tracking-tight text-foreground">
            {inner}
          </h2>
        );
      } else if (level === 2) {
        blocks.push(
          <h2 key={`h-${i}`} id={id} className="group scroll-mt-24 mt-10 first:mt-0 border-b border-foreground/[0.06] pb-2.5 text-lg font-semibold tracking-tight text-foreground">
            <a href={`#${id}`} onClick={scrollToAnchor} className="inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722] rounded">
              <span>{inner}</span>
              <Link2 size={13} aria-hidden="true" className="shrink-0 text-fg-dim opacity-0 transition-opacity group-hover:opacity-100" />
            </a>
          </h2>
        );
      } else if (level === 3) {
        blocks.push(
          <h3 key={`h-${i}`} id={id} className="group scroll-mt-24 mt-7 first:mt-0 text-[15px] font-semibold text-foreground">
            <a href={`#${id}`} onClick={scrollToAnchor} className="inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722] rounded">
              <span>{inner}</span>
              <Link2 size={12} aria-hidden="true" className="shrink-0 text-fg-dim opacity-0 transition-opacity group-hover:opacity-100" />
            </a>
          </h3>
        );
      } else {
        blocks.push(
          <h4 key={`h-${i}`} id={id} className="scroll-mt-24 mt-5 first:mt-0 text-sm font-semibold text-fg-body">
            {inner}
          </h4>
        );
      }
      i += 1;
      continue;
    }

    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = splitTableCells(trimmed);
      const alignments = splitTableCells(lines[i + 1]).map(getColumnAlign);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        rows.push(splitTableCells(lines[i]));
        i += 1;
      }
      blocks.push(
        <LegalMarkdownTable
          key={`tbl-${i}`}
          headers={headers}
          rows={rows}
          alignments={alignments}
          keyPrefix={String(i)}
        />
      );
      continue;
    }

    if (/^>\s?/.test(trimmed)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`q-${i}`}
          className="my-5 border-s-2 border-[#FF5722]/70 bg-foreground/[0.02] py-3 ps-4 pe-4 text-[13.5px] leading-relaxed text-fg-dim rounded-e-md"
        >
          {renderInlineMarkdown(quoteLines.join(' '), `q-${i}`)}
        </blockquote>
      );
      continue;
    }

    if (/^[-*+]\s+/.test(trimmed)) {
      const items: Array<{ checked: boolean | null; text: string }> = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        const rawItem = lines[i].trim().replace(/^[-*+]\s+/, '');
        const taskMatch = rawItem.match(/^\[( |x|X)\]\s+(.*)$/);
        if (taskMatch) {
          items.push({ checked: taskMatch[1].toLowerCase() === 'x', text: taskMatch[2] });
        } else {
          items.push({ checked: null, text: rawItem });
        }
        i += 1;
      }
      const isTaskList = items.every((item) => item.checked !== null);
      blocks.push(
        <ul
          key={`ul-${i}`}
          className={isTaskList ? 'my-4 space-y-2 text-[14.5px] leading-7 text-fg-secondary' : 'my-4 list-disc space-y-2 ps-5 text-[14.5px] leading-7 text-fg-secondary marker:text-[#FF5722]/70'}
        >
          {items.map((item, idx) => (
            <li key={`li-${i}-${idx}`} className={isTaskList ? 'flex items-start gap-2.5' : ''}>
              {isTaskList && (
                <span
                  className={`mt-1.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                    item.checked ? 'border-[#FF5722] bg-[#FF5722] text-white' : 'border-line-strong bg-transparent'
                  }`}
                >
                  {item.checked && <Check size={10} strokeWidth={3} />}
                </span>
              )}
              <span className="min-w-0 flex-1">{renderInlineMarkdown(item.text, `li-${i}-${idx}`)}</span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="my-4 list-decimal space-y-2 ps-5 text-[14.5px] leading-7 text-fg-secondary marker:font-medium marker:text-fg-dim">
          {items.map((item, idx) => (
            <li key={`oli-${i}-${idx}`}>{renderInlineMarkdown(item, `oli-${i}-${idx}`)}</li>
          ))}
        </ol>
      );
      continue;
    }

    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (!cur || BLOCK_START_RE.test(cur)) break;
      if (cur.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) break;
      paraLines.push(cur);
      i += 1;
    }
    blocks.push(
      <p key={`p-${i}`} className="my-4 text-[14.5px] leading-7 text-fg-secondary">
        {renderInlineMarkdown(paraLines.join(' '), `p-${i}`)}
      </p>
    );
  }

  return <article className="break-words">{blocks}</article>;
}
