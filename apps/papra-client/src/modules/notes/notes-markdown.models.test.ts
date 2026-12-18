import { describe, expect, test } from 'vitest';
import { parseMarkdown, toggleMarkdownTask } from './notes-markdown.models';

describe('notes markdown', () => {
  test('parses headings, checklists, emphasis, and fenced code', () => {
    const blocks = parseMarkdown(`# Welcome

Remember **milk** and *bread*.

- [ ] oat milk
- [x] bread

\`\`\`
console.log("Hello")
\`\`\`
`);

    expect(blocks[0]).to.eql({
      type: 'heading',
      level: 1,
      inlines: [{ type: 'text', text: 'Welcome' }],
    });
    expect(blocks[1]).to.eql({
      type: 'paragraph',
      inlines: [
        { type: 'text', text: 'Remember ' },
        { type: 'strong', text: 'milk' },
        { type: 'text', text: ' and ' },
        { type: 'em', text: 'bread' },
        { type: 'text', text: '.' },
      ],
    });
    expect(blocks[2]).to.eql({
      type: 'list',
      items: [
        { checked: false, inlines: [{ type: 'text', text: 'oat milk' }] },
        { checked: true, inlines: [{ type: 'text', text: 'bread' }] },
      ],
    });
    expect(blocks[3]).to.eql({ type: 'code', text: 'console.log("Hello")' });
  });

  test('toggles the checklist item at an index', () => {
    expect(toggleMarkdownTask({ content: '- [ ] milk\n- [x] bread', index: 0 })).to.eql(
      '- [x] milk\n- [x] bread',
    );
  });
});
