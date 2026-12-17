import { eq } from 'drizzle-orm';
import { describe, expect, test } from 'vitest';
import { createInMemoryDatabase } from '../app/database/database.test-utils';
import { documentsTable } from '../documents/documents.table';
import { ORGANIZATION_ROLES } from '../organizations/organizations.constants';
import { createFoldersRepository } from './folders.repository';

const USER_ID = 'usr_111111111111111111111111';
const ORGANIZATION_ID = 'org_222222222222222222222222';
const DOCUMENT_ID = 'doc_aaaaaaaaaaaaaaaaaaaaaaaa';

describe('folders repository', () => {
  test('deleting a folder re-parents its documents and subfolders without dropping files', async () => {
    const { db } = await createInMemoryDatabase({
      users: [{ id: USER_ID, email: 'user@example.com' }],
      organizations: [{ id: ORGANIZATION_ID, name: 'Org' }],
      organizationMembers: [
        { organizationId: ORGANIZATION_ID, userId: USER_ID, role: ORGANIZATION_ROLES.OWNER },
      ],
      documents: [
        {
          id: DOCUMENT_ID,
          organizationId: ORGANIZATION_ID,
          name: 'Invoice.pdf',
          originalName: 'Invoice.pdf',
          originalStorageKey: 'key',
          originalSha256Hash: 'hash',
          mimeType: 'application/pdf',
          content: 'invoice',
        },
      ],
    });

    const foldersRepository = createFoldersRepository({ db });
    const { folder: parent } = await foldersRepository.createFolder({
      organizationId: ORGANIZATION_ID,
      name: 'Archive',
      parentId: null,
      createdBy: USER_ID,
    });
    const { folder: middle } = await foldersRepository.createFolder({
      organizationId: ORGANIZATION_ID,
      name: 'Middle',
      parentId: parent.id,
      createdBy: USER_ID,
    });
    const { folder: child } = await foldersRepository.createFolder({
      organizationId: ORGANIZATION_ID,
      name: 'Child',
      parentId: middle.id,
      createdBy: USER_ID,
    });
    await foldersRepository.assignDocumentsToFolder({
      documentIds: [DOCUMENT_ID],
      organizationId: ORGANIZATION_ID,
      folderId: middle.id,
    });

    await foldersRepository.deleteFolder({
      folderId: middle.id,
      organizationId: ORGANIZATION_ID,
    });

    const { folders } = await foldersRepository.listOrganizationFolders({
      organizationId: ORGANIZATION_ID,
    });
    expect(folders.map((folder) => folder.name).toSorted()).to.eql(['Archive', 'Child']);
    expect(folders.find((folder) => folder.id === child.id)?.parentId).to.eql(parent.id);
    expect(folders.find((folder) => folder.id === parent.id)?.documentCount).to.eql(1);

    const [document] = await db
      .select({ folderId: documentsTable.folderId, name: documentsTable.name })
      .from(documentsTable)
      .where(eq(documentsTable.id, DOCUMENT_ID));
    expect(document).to.eql({ folderId: parent.id, name: 'Invoice.pdf' });
  });
});
