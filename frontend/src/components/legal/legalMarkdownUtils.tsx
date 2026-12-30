import React from 'react';
import { Link } from '@/i18n/routing';

export interface HeadingItem {
  id: string;
  level: number;
  text: string;
}

export function sanitizeHref(raw: string): string | null {
  const val = raw.trim();
  if (!val) return null;
  if (val.startsWith('/') && !val.startsWith('//')) return val;
  if (val.startsWith('#')) return val;
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function stripInlineSyntax(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/(\*\*|__|~~|`)(.*?)\1/g, '$2')
    .replace(/([*_])(.*?)\1/g, '$2')
    .trim();
}

export function createSlugger() {
  const seen = new Map<string, number>();
  return (rawText: string): string => {
    const cleaned = stripInlineSyntax(rawText)
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, '')
      .trim()
      .replace(/\s+/g, '-');
    const base = cleaned || 'section';
    const count = seen.get(base) || 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}-${count}`;
  };
}

export function extractLegalHeadings(content: string): HeadingItem[] {
  const lines = String(content || '').replace(/\r\n/g, '\n').split('\n');
  const headings: HeadingItem[] = [];
  const slugify = createSlugger();
  let inCodeFence = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^(`{3,}|~{3,})/.test(trimmed)) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;
    const match = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (!match) continue;
    const level = match[1].length;
    const text = stripInlineSyntax(match[2]);
    const id = slugify(text);
    if (level === 2 || level === 3) {
      headings.push({ id, level, text });
    }
  }
  return headings;
}

export function estimateReadingMinutes(content: string): number {
  const plain = String(content || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`|[\]()-]/g, ' ')
    .trim();
  if (!plain) return 1;
  const cjkChars = (plain.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) || []).length;
  const words = plain
    .replace(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g, ' ')
    .split(/\s+/)
    .filter(Boolean).length;
  const mins = words / 200 + cjkChars / 400;
  return Math.max(1, Math.ceil(mins));
}

const INLINE_RE =
  /(`[^`]+`|\*\*[^*]+?\*\*|__[^_]+?__|~~[^~]+?~~|\[[^\]]+\]\([^)\s]+(?:\s+"[^"]*")?\)|(?<!\*)\*(?!\s)[^*]+?(?<!\s)\*(?!\*)|(?<![\w_])_(?!\s)[^_]+?(?<!\s)_(?![\w_]))/;

export function renderInlineMarkdown(
  text: string,
  keyPrefix: string,
  depth = 0
): React.ReactNode[] {
  if (!text || depth > 4) return [text];
  const nodes: React.ReactNode[] = [];
  let remaining = text;
  let idx = 0;

  while (remaining.length > 0) {
    const match = remaining.match(INLINE_RE);
    if (!match || match.index === undefined) {
      nodes.push(<React.Fragment key={`${keyPrefix}-t-${idx}`}>{remaining}</React.Fragment>);
      break;
    }

    if (match.index > 0) {
      nodes.push(
        <React.Fragment key={`${keyPrefix}-p-${idx}`}>
          {remaining.slice(0, match.index)}
        </React.Fragment>
      );
    }

    const token = match[0];
    const key = `${keyPrefix}-m-${idx}`;

    if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      nodes.push(
        <code
          key={key}
          className="rounded border border-foreground/[0.08] bg-foreground/[0.04] px-1.5 py-0.5 font-mono text-[0.85em] text-fg-body"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (
      (token.startsWith('**') && token.endsWith('**')) ||
      (token.startsWith('__') && token.endsWith('__'))
    ) {
      nodes.push(
        <strong key={key} className="font-semibold text-foreground">
          {renderInlineMarkdown(token.slice(2, -2), key, depth + 1)}
        </strong>
      );
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push(
        <del key={key} className="text-fg-dim line-through">
          {renderInlineMarkdown(token.slice(2, -2), key, depth + 1)}
        </del>
      );
    } else if (token.startsWith('[') && token.endsWith(')')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/);
      if (linkMatch) {
        const safeUrl = sanitizeHref(linkMatch[2]);
        if (safeUrl) {
          if (safeUrl.startsWith('/') && !safeUrl.startsWith('//')) {
            nodes.push(
              <Link
                key={key}
                href={safeUrl}
                title={linkMatch[3] || undefined}
                className="text-[#FF5722] underline decoration-[#FF5722]/40 underline-offset-4 transition-colors hover:decoration-[#FF5722]"
              >
                {renderInlineMarkdown(linkMatch[1], key, depth + 1)}
              </Link>
            );
          } else {
            const isExternal = /^https?:/i.test(safeUrl);
            nodes.push(
              <a
                key={key}
                href={safeUrl}
                title={linkMatch[3] || undefined}
                target={isExternal ? '_blank' : undefined}
                rel={isExternal ? 'noopener noreferrer' : undefined}
                className="text-[#FF5722] underline decoration-[#FF5722]/40 underline-offset-4 transition-colors hover:decoration-[#FF5722]"
              >
                {renderInlineMarkdown(linkMatch[1], key, depth + 1)}
              </a>
            );
          }
        } else {
          nodes.push(<React.Fragment key={key}>{linkMatch[1]}</React.Fragment>);
        }
      } else {
        nodes.push(<React.Fragment key={key}>{token}</React.Fragment>);
      }
    } else if (
      (token.startsWith('*') && token.endsWith('*')) ||
      (token.startsWith('_') && token.endsWith('_'))
    ) {
      nodes.push(
        <em key={key} className="italic text-fg-body">
          {renderInlineMarkdown(token.slice(1, -1), key, depth + 1)}
        </em>
      );
    } else {
      nodes.push(<React.Fragment key={key}>{token}</React.Fragment>);
    }

    remaining = remaining.slice(match.index + token.length);
    idx += 1;
  }

  return nodes;
}
