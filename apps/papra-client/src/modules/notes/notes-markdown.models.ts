export type MarkdownInline =
  | { type: 'text'; text: string }
  | { type: 'strong'; text: string }
  | { type: 'em'; text: string }
  | { type: 'code'; text: string }
  | { type: 'link'; text: string; href: string };

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3; inlines: MarkdownInline[] }
  | { type: 'paragraph'; inlines: MarkdownInline[] }
  | { type: 'code'; text: string }
  | { type: 'quote'; inlines: MarkdownInline[] }
  | { type: 'list'; items: { checked: boolean | null; inlines: MarkdownInline[] }[] };

const INLINE_PATTERN = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*]+\*)|(\[[^\]]+\]\([^)\s]+\))/g;

export function parseMarkdown(source: string): MarkdownBlock[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? '';

    if (line.startsWith('```')) {
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !(lines[index] ?? '').startsWith('```')) {
        code.push(lines[index] ?? '');
        index += 1;
      }
      index += 1;
      blocks.push({ type: 'code', text: code.join('\n') });
      continue;
    }

    if (line.trim().length === 0) {
      index += 1;
      continue;
    }

    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      blocks.push({
        type: 'heading',
        level: heading[1]!.length as 1 | 2 | 3,
        inlines: parseInlines(heading[2] ?? ''),
      });
      index += 1;
      continue;
    }

    if (line.startsWith('> ')) {
      blocks.push({ type: 'quote', inlines: parseInlines(line.slice(2)) });
      index += 1;
      continue;
    }

    if (/^\s*[-*+]\s+/.test(line)) {
      const items: { checked: boolean | null; inlines: MarkdownInline[] }[] = [];
      while (index < lines.length && /^\s*[-*+]\s+/.test(lines[index] ?? '')) {
        const item = lines[index] ?? '';
        const task = /^\s*[-*+]\s+\[( |x|X)\]\s*(.*)$/.exec(item);
        if (task) {
          items.push({
            checked: task[1]?.toLowerCase() === 'x',
            inlines: parseInlines(task[2] ?? ''),
          });
        } else {
          items.push({
            checked: null,
            inlines: parseInlines(item.replace(/^\s*[-*+]\s+/, '')),
          });
        }
        index += 1;
      }
      blocks.push({ type: 'list', items });
      continue;
    }

    const paragraph: string[] = [line];
    index += 1;
    while (
      index < lines.length &&
      (lines[index] ?? '').trim().length > 0 &&
      !/^(#{1,3}\s|> |```)/.test(lines[index] ?? '') &&
      !/^\s*[-*+]\s+/.test(lines[index] ?? '')
    ) {
      paragraph.push(lines[index] ?? '');
      index += 1;
    }
    blocks.push({ type: 'paragraph', inlines: parseInlines(paragraph.join(' ')) });
  }

  return blocks;
}

export function parseInlines(text: string): MarkdownInline[] {
  const inlines: MarkdownInline[] = [];
  let cursor = 0;

  for (const match of text.matchAll(INLINE_PATTERN)) {
    const start = match.index ?? 0;
    if (start > cursor) {
      inlines.push({ type: 'text', text: text.slice(cursor, start) });
    }

    const token = match[0];
    if (token.startsWith('`')) {
      inlines.push({ type: 'code', text: token.slice(1, -1) });
    } else if (token.startsWith('**')) {
      inlines.push({ type: 'strong', text: token.slice(2, -2) });
    } else if (token.startsWith('*')) {
      inlines.push({ type: 'em', text: token.slice(1, -1) });
    } else {
      const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token);
      inlines.push({
        type: 'link',
        text: link?.[1] ?? token,
        href: link?.[2] ?? '',
      });
    }

    cursor = start + token.length;
  }

  if (cursor < text.length) {
    inlines.push({ type: 'text', text: text.slice(cursor) });
  }

  return inlines;
}

export function toggleMarkdownTask({ content, index }: { content: string; index: number }) {
  let seen = 0;

  return content.replace(/\[( |x|X)\]/g, (token) => {
    if (seen !== index) {
      seen += 1;
      return token;
    }

    seen += 1;
    return token.toLowerCase() === '[x]' ? '[ ]' : '[x]';
  });
}
