import { describe, expect, test } from 'vitest';
import { createInMemoryDatabase } from '../../app/database/database.test-utils';
import { createServer } from '../../app/server';
import { createTestServerDependencies } from '../../app/server.test-utils';
import { overrideConfig } from '../../config/config.test-utils';
import { ORGANIZATION_ROLES } from '../../organizations/organizations.constants';

const USER_ID = 'usr_111111111111111111111111';
const OUTSIDER_USER_ID = 'usr_444444444444444444444444';
const ORGANIZATION_ID = 'org_222222222222222222222222';

async function createTestApp() {
  const { db } = await createInMemoryDatabase({
    users: [
      { id: USER_ID, email: 'user@example.com' },
      { id: OUTSIDER_USER_ID, email: 'outsider@example.com' },
    ],
    organizations: [{ id: ORGANIZATION_ID, name: 'Org 1' }],
    organizationMembers: [
      { organizationId: ORGANIZATION_ID, userId: USER_ID, role: ORGANIZATION_ROLES.OWNER },
    ],
  });

  const { app } = createServer(
    createTestServerDependencies({
      db,
      config: overrideConfig({
        env: 'test',
        documentsStorage: { driver: 'in-memory' },
      }),
    }),
  );

  const request = async (
    path: string,
    {
      method = 'GET',
      body,
      userId = USER_ID,
      headers,
    }: {
      method?: string;
      body?: string;
      userId?: string | null;
      headers?: Record<string, string>;
    } = {},
  ) =>
    app.request(
      path,
      {
        method,
        headers: body === undefined ? headers : { 'Content-Type': 'application/json', ...headers },
        body,
      },
      userId == null ? undefined : { loggedInUserId: userId },
    );

  const notesUrl = `/api/organizations/${ORGANIZATION_ID}/notes`;

  return {
    request,
    notesUrl,
    list: async (query = '') => request(`${notesUrl}${query}`),
    create: async (body: unknown) =>
      request(notesUrl, { method: 'POST', body: JSON.stringify(body) }),
    update: async (noteId: string, body: unknown) =>
      request(`${notesUrl}/${noteId}`, { method: 'PATCH', body: JSON.stringify(body) }),
    remove: async (noteId: string) => request(`${notesUrl}/${noteId}`, { method: 'DELETE' }),
  };
}

async function noteIds(response: Response) {
  const body = (await response.json()) as { notes: { id: string }[] };
  return body.notes.map((note) => note.id);
}

describe('notes e2e', () => {
  test('creates, edits, tags, archives, searches, and deletes notes', async () => {
    const { list, create, update, remove } = await createTestApp();

    const created = await create({
      content: 'Buy oat milk\n- [ ] oat milk\n#groceries',
      kind: 'blinko',
    });
    expect(created.status).to.eql(201);
    const { note } = (await created.json()) as any;
    expect(note.kind).to.eql('blinko');
    expect(note.background).to.eql('default');
    expect(note.tags).to.eql(['groceries']);
    expect(note.hasOpenTodo).to.eql(true);
    expect(note.isPinned).to.eql(false);

    const colored = await update(note.id, { background: 'coral' });
    expect(((await colored.json()) as any).note.background).to.eql('coral');

    const pinned = await update(note.id, { isPinned: true });
    expect(pinned.status).to.eql(200);
    expect(((await pinned.json()) as any).note.isPinned).to.eql(true);

    const edited = await update(note.id, {
      content: 'Buy oat milk\n- [x] oat milk\n#groceries #weekend',
      kind: 'note',
    });
    const editedNote = ((await edited.json()) as any).note;
    expect(editedNote.kind).to.eql('note');
    expect(editedNote.hasOpenTodo).to.eql(false);
    expect(editedNote.tags.toSorted()).to.eql(['groceries', 'weekend']);

    const second = await create({ content: 'Project sketch #work', kind: 'note' });
    const secondNote = ((await second.json()) as any).note;

    const search = await list('?search=oat');
    expect(await noteIds(search)).to.eql([note.id]);

    const byTag = await list('?tag=work');
    expect(await noteIds(byTag)).to.eql([secondNote.id]);

    const todos = await list('?filter=todo');
    expect(await noteIds(todos)).to.eql([]);

    expect((await update(secondNote.id, { isArchived: true })).status).to.eql(200);
    const active = await list('?filter=all');
    expect(await noteIds(active)).to.eql([note.id]);
    const archived = await list('?filter=archived');
    expect(await noteIds(archived)).to.eql([secondNote.id]);

    expect((await remove(note.id)).status).to.eql(204);
    const remaining = await list();
    expect(await noteIds(remaining)).to.eql([]);
  });

  test('imports active Blinko notes with tags, pin, archive, timestamps, and attachments', async () => {
    const { request, notesUrl, list } = await createTestApp();
    const recycled = Array.from({ length: 6 }, (_, index) => ({
      id: index + 10,
      type: 0,
      content: `Discarded quick note ${index}`,
      isRecycle: true,
      attachments: [
        { name: `discarded-${index}.txt`, dataBase64: Buffer.from('nope').toString('base64') },
      ],
    }));

    const response = await request(`${notesUrl}/import`, {
      method: 'POST',
      body: JSON.stringify({
        notes: [
          {
            id: 1,
            type: 1,
            content: 'Active payroll note #payroll',
            isArchived: false,
            isRecycle: false,
            isTop: true,
            createdAt: '2024-03-01T08:00:00.000Z',
            updatedAt: '2024-03-04T08:00:00.000Z',
            tags: [{ tag: { name: 'payroll' } }],
            attachments: [
              {
                name: 'timesheet.txt',
                type: 'text/plain',
                dataBase64: Buffer.from('hours=40').toString('base64'),
              },
            ],
          },
          {
            id: 2,
            type: 1,
            content: 'Second active note\n- [ ] call the bank',
            isArchived: true,
            isRecycle: false,
            isTop: false,
            createdAt: '2024-04-01T08:00:00.000Z',
            updatedAt: '2024-04-01T09:00:00.000Z',
          },
          ...recycled,
        ],
      }),
    });

    expect(response.status).to.eql(200);
    expect(await response.json()).to.eql({
      summary: {
        imported: 2,
        updated: 0,
        skippedRecycle: 6,
        attachmentsStored: 1,
        attachmentsMissing: 0,
      },
    });

    const archived = (await (await list('?filter=archived')).json()) as any;
    expect(archived.notes).to.have.length(1);
    expect(archived.notes[0].content).to.eql('Second active note\n- [ ] call the bank');
    expect(archived.notes[0].hasOpenTodo).to.eql(true);
    expect(archived.notes[0].createdAt).to.eql('2024-04-01T08:00:00.000Z');

    const active = (await (await list('?filter=all')).json()) as any;
    expect(active.notes).to.have.length(1);
    expect(active.notes[0]).to.include({
      kind: 'note',
      isPinned: true,
      content: 'Active payroll note #payroll',
      createdAt: '2024-03-01T08:00:00.000Z',
      updatedAt: '2024-03-04T08:00:00.000Z',
    });
    expect(active.notes[0].tags).to.eql(['payroll']);
    expect(active.notes[0].background).to.eql('default');
    expect(active.notes[0].attachments).to.have.length(1);
    expect(active.notes[0].attachments[0].name).to.eql('timesheet.txt');

    const attachment = active.notes[0].attachments[0];
    const file = await request(`${notesUrl}/${active.notes[0].id}/attachments/${attachment.id}`);
    expect(file.status).to.eql(200);
    expect(await file.text()).to.eql('hours=40');

    const again = await request(`${notesUrl}/import`, {
      method: 'POST',
      body: JSON.stringify({
        notes: [
          {
            id: 1,
            type: 1,
            content: 'Active payroll note updated #payroll',
            isRecycle: false,
            isTop: true,
            createdAt: '2024-03-01T08:00:00.000Z',
            updatedAt: '2024-03-05T08:00:00.000Z',
          },
        ],
      }),
    });
    expect(((await again.json()) as { summary: Record<string, number> }).summary).to.include({
      imported: 0,
      updated: 1,
      attachmentsStored: 0,
    });
    const afterUpdate = (await (await list()).json()) as any;
    expect(afterUpdate.notes).to.have.length(1);
    expect(afterUpdate.notes[0].content).to.eql('Active payroll note updated #payroll');
    expect(afterUpdate.notes[0].updatedAt).to.eql('2024-03-05T08:00:00.000Z');
  });

  test('lists labels without writes and renames a label that already exists on a note', async () => {
    const { request, notesUrl, create, update } = await createTestApp();
    const first = await create({ title: 'One', content: 'a', tags: ['home', 'work'] });
    const second = await create({ title: 'Two', content: 'b', tags: ['work'] });
    const firstNote = ((await first.json()) as { note: { id: string } }).note;
    const secondNote = ((await second.json()) as { note: { id: string } }).note;
    await update(firstNote.id, { tags: ['home', 'work'] });
    await update(secondNote.id, { tags: ['work'] });

    const labels = await request(`${notesUrl}/labels`);
    expect(labels.status).to.eql(200);
    expect(((await labels.json()) as { labels: string[] }).labels).to.include.members(['home', 'work']);

    const renamed = await request(`${notesUrl}/labels`, {
      method: 'PATCH',
      body: JSON.stringify({ from: 'home', to: 'work' }),
    });
    expect(renamed.status).to.eql(200);

    const after = await request(`${notesUrl}/${firstNote.id}`);
    expect(((await after.json()) as { note: { tags: string[] } }).note.tags.sort()).to.eql(['work']);
  });

  test('serves an SVG note attachment as a download', async () => {
    const { request, notesUrl, list } = await createTestApp();
    const response = await request(`${notesUrl}/import`, {
      method: 'POST',
      body: JSON.stringify({
        notes: [
          {
            id: 9,
            type: 1,
            content: 'Diagram',
            attachments: [
              {
                name: 'mark.svg',
                type: 'image/svg+xml',
                dataBase64: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>').toString('base64'),
              },
            ],
          },
        ],
      }),
    });
    expect(response.status).to.eql(200);
    const notes = (await (await list()).json()) as { notes: { id: string; attachments: { id: string }[] }[] };
    const file = await request(`${notesUrl}/${notes.notes[0]?.id}/attachments/${notes.notes[0]?.attachments[0]?.id}`);
    expect(file.headers.get('content-type')).to.eql('application/octet-stream');
    expect(file.headers.get('content-disposition')).toContain('attachment');
  });

  test('an outsider cannot read organization notes', async () => {
    const { list } = await createTestApp();
    const response = await list();
    // The helper defaults to the member. Call the route as the outsider directly.
    expect(response.status).to.eql(200);

    const { request, notesUrl } = await createTestApp();
    const denied = await request(notesUrl, { userId: OUTSIDER_USER_ID });
    expect(denied.status).to.eql(403);
  });
});
