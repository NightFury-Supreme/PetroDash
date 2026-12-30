export type MarkdownToolId =
  | 'h2'
  | 'h3'
  | 'bold'
  | 'italic'
  | 'strike'
  | 'code'
  | 'codeBlock'
  | 'link'
  | 'bullet'
  | 'ordered'
  | 'task'
  | 'quote'
  | 'table'
  | 'hr';

export function applyMarkdownTool(
  textarea: HTMLTextAreaElement | null,
  current: string,
  tool: MarkdownToolId
): { value: string; selectionStart: number; selectionEnd: number } {
  const start = textarea ? textarea.selectionStart : current.length;
  const end = textarea ? textarea.selectionEnd : current.length;
  const selected = current.slice(start, end);
  const before = current.slice(0, start);
  const after = current.slice(end);
  const needsLeadingBreak = before.length > 0 && !before.endsWith('\n');
  const lead = needsLeadingBreak ? '\n' : '';

  const wrap = (prefix: string, suffix: string, fallback: string) => {
    const inner = selected || fallback;
    const insert = `${prefix}${inner}${suffix}`;
    return {
      value: `${before}${insert}${after}`,
      selectionStart: start + prefix.length,
      selectionEnd: start + prefix.length + inner.length,
    };
  };

  const block = (content: string, cursorOffset?: number) => {
    const insert = `${lead}${content}`;
    const pos = start + (cursorOffset !== undefined ? lead.length + cursorOffset : insert.length);
    return { value: `${before}${insert}${after}`, selectionStart: pos, selectionEnd: pos };
  };

  switch (tool) {
    case 'h2':
      return block(`## ${selected || 'Section Heading'}`);
    case 'h3':
      return block(`### ${selected || 'Subsection'}`);
    case 'bold':
      return wrap('**', '**', 'bold text');
    case 'italic':
      return wrap('*', '*', 'italic text');
    case 'strike':
      return wrap('~~', '~~', 'strikethrough');
    case 'code':
      return wrap('`', '`', 'code');
    case 'link': {
      const label = selected || 'link text';
      const insert = `[${label}](https://)`;
      return {
        value: `${before}${insert}${after}`,
        selectionStart: start + label.length + 3,
        selectionEnd: start + label.length + 11,
      };
    }
    case 'bullet':
      return block(`- ${selected || 'List item'}`);
    case 'ordered':
      return block(`1. ${selected || 'First item'}`);
    case 'task':
      return block(`- [ ] ${selected || 'Task item'}`);
    case 'quote':
      return block(`> ${selected || 'Important notice'}`);
    case 'codeBlock':
      return block(`\`\`\`\n${selected || 'code here'}\n\`\`\``);
    case 'table':
      return block(
        '| Column 1 | Column 2 |\n| --- | --- |\n| Value 1 | Value 2 |'
      );
    case 'hr':
      return block('\n---\n');
  }
}
