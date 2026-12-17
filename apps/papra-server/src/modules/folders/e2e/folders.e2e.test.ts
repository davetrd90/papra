import { describe, expect, test } from 'vitest';
import { createInMemoryDatabase } from '../../app/database/database.test-utils';
import { createServer } from '../../app/server';
import { createTestServerDependencies } from '../../app/server.test-utils';
import { overrideConfig } from '../../config/config.test-utils';
import { ORGANIZATION_ROLES } from '../../organizations/organizations.constants';

const USER_ID = 'usr_111111111111111111111111';
const OUTSIDER_USER_ID = 'usr_444444444444444444444444';
const ORGANIZATION_ID = 'org_222222222222222222222222';
const OTHER_ORGANIZATION_ID = 'org_555555555555555555555555';
const DOCUMENT_IN_FOLDER = 'doc_aaaaaaaaaaaaaaaaaaaaaaaa';
const DOCUMENT_IN_CHILD = 'doc_bbbbbbbbbbbbbbbbbbbbbbbb';
const DOCUMENT_UNFILED = 'doc_cccccccccccccccccccccccc';

function documentSeed(id: string, name: string) {
  return {
    id,
    organizationId: ORGANIZATION_ID,
    name,
    originalName: name,
    originalStorageKey: `org/${id}`,
    originalSha256Hash: `hash-${id}`,
    mimeType: 'application/pdf',
    content: name,
  };
}

async function createTestApp() {
  const { db } = await createInMemoryDatabase({
    users: [
      { id: USER_ID, email: 'user@example.com' },
      { id: OUTSIDER_USER_ID, email: 'outsider@example.com' },
    ],
    organizations: [
      { id: ORGANIZATION_ID, name: 'Org 1' },
      { id: OTHER_ORGANIZATION_ID, name: 'Org 2' },
    ],
    organizationMembers: [
      { organizationId: ORGANIZATION_ID, userId: USER_ID, role: ORGANIZATION_ROLES.OWNER },
      { organizationId: OTHER_ORGANIZATION_ID, userId: USER_ID, role: ORGANIZATION_ROLES.OWNER },
    ],
    documents: [
      documentSeed(DOCUMENT_IN_FOLDER, 'Invoice.pdf'),
      documentSeed(DOCUMENT_IN_CHILD, 'Receipt.pdf'),
      documentSeed(DOCUMENT_UNFILED, 'Notes.pdf'),
    ],
  });

  const { app } = createServer(
    createTestServerDependencies({ db, config: overrideConfig({ env: 'test' }) }),
  );

  const request = async (
    path: string,
    {
      method = 'GET',
      body,
      userId = USER_ID,
    }: { method?: string; body?: unknown; userId?: string | null } = {},
  ) =>
    app.request(
      path,
      {
        method,
        headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      },
      userId == null ? undefined : { loggedInUserId: userId },
    );

  const foldersUrl = (organizationId = ORGANIZATION_ID) =>
    `/api/organizations/${organizationId}/folders`;

  return {
    request,
    listFolders: async (organizationId?: string, userId?: string) =>
      request(foldersUrl(organizationId), { userId }),
    createFolder: async (body: unknown, organizationId?: string) =>
      request(foldersUrl(organizationId), { method: 'POST', body }),
    updateFolder: async (folderId: string, body: unknown) =>
      request(`${foldersUrl()}/${folderId}`, { method: 'PATCH', body }),
    deleteFolder: async (folderId: string) =>
      request(`${foldersUrl()}/${folderId}`, { method: 'DELETE' }),
    listDocuments: async (folder?: string) => {
      const query = folder === undefined ? '' : `?folder=${encodeURIComponent(folder)}`;
      return request(`/api/organizations/${ORGANIZATION_ID}/documents${query}`);
    },
    moveDocument: async (documentId: string, folderId: string | null) =>
      request(`/api/organizations/${ORGANIZATION_ID}/documents/${documentId}/folder`, {
        method: 'PUT',
        body: { folderId },
      }),
    moveDocuments: async (documentIds: string[], folderId: string | null) =>
      request(`/api/organizations/${ORGANIZATION_ID}/documents/batch/folder`, {
        method: 'POST',
        body: { documentIds, folderId },
      }),
  };
}

describe('folders e2e', () => {
  test('creates nested folders, lists them with parent ids and document counts, and filters documents', async () => {
    const { createFolder, listFolders, moveDocument, moveDocuments, listDocuments } =
      await createTestApp();

    const rootResponse = await createFolder({ name: 'Taxes' });
    expect(rootResponse.status).to.eql(201);
    const { folder: taxes } = (await rootResponse.json()) as any;

    const childResponse = await createFolder({ name: '  2024  ', parentId: taxes.id });
    expect(childResponse.status).to.eql(201);
    const { folder: year } = (await childResponse.json()) as any;
    expect(year.name).to.eql('2024');
    expect(year.parentId).to.eql(taxes.id);

    const grandchildResponse = await createFolder({ name: 'Q1', parentId: year.id });
    const { folder: quarter } = (await grandchildResponse.json()) as any;

    expect((await moveDocument(DOCUMENT_IN_FOLDER, taxes.id)).status).to.eql(200);
    expect((await moveDocuments([DOCUMENT_IN_CHILD], quarter.id)).status).to.eql(200);

    const listed = await listFolders();
    expect(listed.status).to.eql(200);
    const { folders } = (await listed.json()) as any;
    const byName = Object.fromEntries(
      folders.map((folder: { name: string }) => [folder.name, folder]),
    );

    expect(byName.Taxes).to.include({ parentId: null, documentCount: 1 });
    expect(byName['2024']).to.include({ parentId: taxes.id, documentCount: 0 });
    expect(byName.Q1).to.include({ parentId: year.id, documentCount: 1 });

    const allDocuments = (await (await listDocuments()).json()) as any;
    expect(allDocuments.documents.map((document: { id: string }) => document.id).toSorted()).to.eql(
      [DOCUMENT_IN_CHILD, DOCUMENT_IN_FOLDER, DOCUMENT_UNFILED].toSorted(),
    );

    const taxesDocuments = (await (await listDocuments(taxes.id)).json()) as any;
    expect(taxesDocuments.documents.map((document: { id: string }) => document.id)).to.eql([
      DOCUMENT_IN_FOLDER,
    ]);
    expect(taxesDocuments.documents[0].folderId).to.eql(taxes.id);

    const rootDocuments = (await (await listDocuments('root')).json()) as any;
    expect(rootDocuments.documents.map((document: { id: string }) => document.id)).to.eql([
      DOCUMENT_UNFILED,
    ]);
    expect(rootDocuments.documents[0].folderId).to.eql(null);

    expect((await moveDocument(DOCUMENT_IN_FOLDER, null)).status).to.eql(200);
    const backAtRoot = (await (await listDocuments('root')).json()) as any;
    expect(backAtRoot.documents.map((document: { id: string }) => document.id).toSorted()).to.eql(
      [DOCUMENT_IN_FOLDER, DOCUMENT_UNFILED].toSorted(),
    );
  });

  test('rejects moving a folder into itself or a descendant and keeps a valid move', async () => {
    const { createFolder, updateFolder } = await createTestApp();

    const { folder: parent } = (await (await createFolder({ name: 'Parent' })).json()) as any;
    const { folder: child } = (await (
      await createFolder({ name: 'Child', parentId: parent.id })
    ).json()) as any;
    const { folder: grandchild } = (await (
      await createFolder({ name: 'Grandchild', parentId: child.id })
    ).json()) as any;

    expect((await updateFolder(parent.id, { parentId: parent.id })).status).to.eql(400);
    expect((await updateFolder(parent.id, { parentId: child.id })).status).to.eql(400);
    expect((await updateFolder(parent.id, { parentId: grandchild.id })).status).to.eql(400);

    const renamed = await updateFolder(child.id, { name: 'Renamed', parentId: null });
    expect(renamed.status).to.eql(200);
    expect((await renamed.json()) as any).to.nested.include({
      'folder.name': 'Renamed',
      'folder.parentId': null,
    });
  });

  test('deleting a folder keeps documents and re-parents subfolders to the deleted folder parent', async () => {
    const { createFolder, deleteFolder, listFolders, moveDocument, listDocuments } =
      await createTestApp();

    const { folder: parent } = (await (await createFolder({ name: 'Archive' })).json()) as any;
    const { folder: middle } = (await (
      await createFolder({ name: 'Middle', parentId: parent.id })
    ).json()) as any;
    const { folder: child } = (await (
      await createFolder({ name: 'Child', parentId: middle.id })
    ).json()) as any;

    expect((await moveDocument(DOCUMENT_IN_FOLDER, middle.id)).status).to.eql(200);
    expect((await moveDocument(DOCUMENT_IN_CHILD, child.id)).status).to.eql(200);

    expect((await deleteFolder(middle.id)).status).to.eql(204);

    const { folders } = (await (await listFolders()).json()) as any;
    const names = folders.map((folder: { name: string }) => folder.name).toSorted();
    expect(names).to.eql(['Archive', 'Child']);

    const childFolder = folders.find((folder: { name: string }) => folder.name === 'Child');
    expect(childFolder.parentId).to.eql(parent.id);
    expect(childFolder.documentCount).to.eql(1);

    const archive = folders.find((folder: { name: string }) => folder.name === 'Archive');
    expect(archive.documentCount).to.eql(1);

    const allDocuments = (await (await listDocuments()).json()) as any;
    expect(allDocuments.documents).to.have.length(3);

    const moved = allDocuments.documents.find(
      (document: { id: string }) => document.id === DOCUMENT_IN_FOLDER,
    );
    const nested = allDocuments.documents.find(
      (document: { id: string }) => document.id === DOCUMENT_IN_CHILD,
    );
    expect(moved.folderId).to.eql(parent.id);
    expect(nested.folderId).to.eql(child.id);

    expect((await deleteFolder(parent.id)).status).to.eql(204);
    const afterRootDelete = (await (await listDocuments('root')).json()) as any;
    expect(afterRootDelete.documents.map((document: { id: string }) => document.id)).to.include(
      DOCUMENT_IN_FOLDER,
    );
    const remaining = (await (await listFolders()).json()) as any;
    expect(remaining.folders.map((folder: { name: string }) => folder.name)).to.eql(['Child']);
    expect(remaining.folders[0].parentId).to.eql(null);
  });

  test('an outsider cannot list folders and a missing folder cannot receive documents', async () => {
    const { listFolders, createFolder, moveDocument, listDocuments, request } =
      await createTestApp();

    expect((await listFolders(ORGANIZATION_ID, OUTSIDER_USER_ID)).status).to.eql(403);
    expect(
      (await request(`/api/organizations/${ORGANIZATION_ID}/folders`, { userId: null })).status,
    ).to.eql(401);

    const { folder: otherOrgFolder } = (await (
      await createFolder({ name: 'Elsewhere' }, OTHER_ORGANIZATION_ID)
    ).json()) as any;

    expect((await moveDocument(DOCUMENT_UNFILED, otherOrgFolder.id)).status).to.eql(404);
    expect((await listDocuments(otherOrgFolder.id)).status).to.eql(404);

    const { folder: ownFolder } = (await (await createFolder({ name: 'Mine' })).json()) as any;
    expect((await moveDocument('doc_doesnotexist000000000000', ownFolder.id)).status).to.eql(404);
  });
});
