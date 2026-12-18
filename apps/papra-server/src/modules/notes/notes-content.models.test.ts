import { deflateRawSync, crc32 } from 'node:zlib';
import { describe, expect, test } from 'vitest';
import {
  ensureTagsInContent,
  extractNoteTags,
  hasOpenTodo,
  parseBlinkoExport,
  parseBlinkoExportBytes,
  toggleMarkdownTask,
} from './notes-content.models';

describe('notes-content', () => {
  test('extracts hashtags, including nested tags, and ignores headings and fenced code', () => {
    expect(
      extractNoteTags(`# Heading

Remember #Welcome/Multi-Level-Tags and #groceries.

\`\`\`
#not-a-tag
\`\`\`

#groceries again`),
    ).to.eql(['Welcome/Multi-Level-Tags', 'groceries']);
  });

  test('detects an open checklist item and toggles it by index', () => {
    const content = '- [x] done\n- [ ] milk\n- [ ] bread';

    expect(hasOpenTodo(content)).to.eql(true);
    expect(hasOpenTodo('- [x] done')).to.eql(false);
    expect(toggleMarkdownTask({ content, index: 1 })).to.eql('- [x] done\n- [x] milk\n- [ ] bread');
  });

  test('appends explicit tags that are not already written in the note', () => {
    expect(
      ensureTagsInContent({ content: 'Hello #groceries', tags: ['groceries', 'home'] }),
    ).to.eql('Hello #groceries\n#home');
  });

  test('imports active Blinko notes and skips notes that are in the recycle bin', () => {
    const recycled = Array.from({ length: 6 }, (_, index) => ({
      id: 100 + index,
      type: 0,
      content: `Recycled quick note ${index}`,
      isRecycle: true,
      isArchived: false,
      isTop: false,
      attachments: [{ id: index, name: `gone-${index}.txt`, noteId: 100 + index }],
    }));

    const plan = parseBlinkoExport({
      notes: [
        {
          id: 1,
          type: 1,
          content: 'Payroll checklist\n- [ ] send file #payroll',
          isArchived: false,
          isRecycle: false,
          isTop: true,
          createdAt: '2024-06-01T10:00:00.000Z',
          updatedAt: '2024-06-02T10:00:00.000Z',
          tags: [{ id: 1, noteId: 1, tagId: 9, tag: { id: 9, name: 'payroll' } }],
          attachments: [
            {
              name: 'scan.txt',
              path: 'files/scan.txt',
              type: 'text/plain',
              dataBase64: Buffer.from('scan-bytes').toString('base64'),
            },
          ],
        },
        {
          id: 2,
          type: 1,
          content: 'Archived idea',
          isArchived: true,
          isRecycle: 0,
          isTop: false,
          createdAt: 1_717_200_000,
          updatedAt: 1_717_286_400,
        },
        ...recycled,
      ],
      attachments: [
        {
          id: 50,
          name: 'orphan-on-active.txt',
          noteId: 2,
          type: 'text/plain',
          path: 'files/orphan-on-active.txt',
        },
      ],
    });

    expect(plan.skippedRecycle).to.eql(6);
    expect(plan.notes.map((note) => note.sourceId)).to.eql(['1', '2']);
    expect(plan.notes[0]).to.include({
      kind: 'note',
      isPinned: true,
      isArchived: false,
    });
    expect(plan.notes[0]?.tags).to.eql(['payroll']);
    expect(plan.notes[0]?.createdAt.toISOString()).to.eql('2024-06-01T10:00:00.000Z');
    expect(plan.notes[0]?.updatedAt.toISOString()).to.eql('2024-06-02T10:00:00.000Z');
    expect(Buffer.from(plan.notes[0]?.attachments[0]?.bytes ?? []).toString()).to.eql('scan-bytes');
    expect(plan.notes[1]).to.include({ kind: 'note', isArchived: true, isPinned: false });
    expect(plan.notes[1]?.attachments[0]?.name).to.eql('orphan-on-active.txt');
    expect(plan.notes[1]?.attachments[0]?.bytes).to.eql(undefined);
    expect(plan.notes.some((note) => note.content.includes('Recycled'))).to.eql(false);
  });

  test('reads a .bko zip and pairs attachment bytes by path', () => {
    const exportJson = JSON.stringify({
      notes: [
        {
          id: 7,
          type: 0,
          content: 'Quick capture #inbox',
          isRecycle: false,
          isTop: false,
          attachments: [{ name: 'photo.png', path: 'uploads/photo.png', type: 'image/png' }],
        },
      ],
    });
    const archive = buildZip([
      { name: 'notes.json', data: Buffer.from(exportJson) },
      { name: 'uploads/photo.png', data: Buffer.from('png-bytes') },
    ]);

    const { plan } = parseBlinkoExportBytes(archive);

    expect(plan.notes).to.have.length(1);
    expect(plan.notes[0]).to.include({ sourceId: '7', kind: 'blinko' });
    expect(Buffer.from(plan.notes[0]?.attachments[0]?.bytes ?? []).toString()).to.eql('png-bytes');
  });
});

function buildZip(files: { name: string; data: Buffer }[]) {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const name = Buffer.from(file.name);
    const compressed = deflateRawSync(file.data);
    const checksum = crc32(file.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(file.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const localRecord = Buffer.concat([local, name, compressed]);
    locals.push(localRecord);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(file.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(Buffer.concat([central, name]));
    offset += localRecord.length;
  }

  const centralDirectory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);

  return new Uint8Array(Buffer.concat([...locals, centralDirectory, end]));
}
