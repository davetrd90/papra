export type CheckItem = { checked: boolean; text: string };

const TASK_LINE = /^\s*[-*]\s+\[( |x|X)\]\s*(.*)$/;

export function readChecklist(content: string) {
  const items: CheckItem[] = [];
  const prose: string[] = [];

  for (const line of content.split('\n')) {
    const match = line.match(TASK_LINE);

    if (match) {
      items.push({ checked: match[1]?.toLowerCase() === 'x', text: match[2] ?? '' });
    } else if (line.trim().length > 0) {
      prose.push(line);
    }
  }

  return { isChecklist: items.length > 0, items, prose: prose.join('\n') };
}

export function writeChecklist(prose: string, items: CheckItem[]) {
  const tasks = items.map((item) => `- [${item.checked ? 'x' : ' '}] ${item.text}`);
  return [prose.trim(), tasks.join('\n')].filter((part) => part.length > 0).join('\n');
}
