import { describe, expect, test } from 'vitest';
import { moveItem, readChecklist, writeChecklist } from './keep-notes.models';

describe('keep notes checklist', () => {
  test('splits prose from checklist items and hides checked items from the open list', () => {
    const parsed = readChecklist('Remember\n- [ ] milk\n- [x] bread');

    expect(parsed.prose).toBe('Remember');
    expect(parsed.items.filter((item) => !item.checked)).toEqual([{ checked: false, text: 'milk' }]);
    expect(parsed.items.filter((item) => item.checked)).toHaveLength(1);
  });

  test('turns a checklist back into the same markdown and plain text', () => {
    const markdown = writeChecklist('Remember the market', [
      { checked: false, text: 'milk' },
      { checked: true, text: 'bread' },
    ]);
    const parsed = readChecklist(markdown);

    expect(writeChecklist(parsed.prose, parsed.items)).toBe('Remember the market\n- [ ] milk\n- [x] bread');
    expect(writeChecklist(markdown, [])).toBe(markdown);
  });

  test('writes checklist markdown and reorders items', () => {
    expect(writeChecklist('Remember', [{ checked: false, text: 'milk' }])).toBe('Remember\n- [ ] milk');
    expect(moveItem(
      [
        { checked: false, text: 'a' },
        { checked: false, text: 'b' },
      ],
      0,
      1,
    ).map((item) => item.text)).toEqual(['b', 'a']);
  });
});
