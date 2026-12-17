import type { Database } from '../app/database/database.types';
import { injectArguments } from '@corentinth/chisels';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { createDocumentNotFoundError } from '../documents/documents.errors';
import { documentsTable } from '../documents/documents.table';
import { isNil, uniq } from '../shared/utils';
import { createFolderNotFoundError } from './folders.errors';
import { foldersTable } from './folders.table';

export type FoldersRepository = ReturnType<typeof createFoldersRepository>;

export function createFoldersRepository({ db }: { db: Database }) {
  return injectArguments(
    {
      listOrganizationFolders,
      getFolderById,
      createFolder,
      updateFolder,
      deleteFolder,
      listFolderParentIds,
      assignDocumentsToFolder,
    },
    { db },
  );
}

async function listOrganizationFolders({
  organizationId,
  db,
}: {
  organizationId: string;
  db: Database;
}) {
  const rows = await db
    .select({
      id: foldersTable.id,
      name: foldersTable.name,
      parentId: foldersTable.parentId,
      organizationId: foldersTable.organizationId,
      createdBy: foldersTable.createdBy,
      createdAt: foldersTable.createdAt,
      updatedAt: foldersTable.updatedAt,
      documentCount: sql<number>`cast(count(${documentsTable.id}) as integer)`.mapWith(Number),
    })
    .from(foldersTable)
    .leftJoin(
      documentsTable,
      and(
        eq(documentsTable.folderId, foldersTable.id),
        eq(documentsTable.organizationId, foldersTable.organizationId),
        eq(documentsTable.isDeleted, false),
      ),
    )
    .where(eq(foldersTable.organizationId, organizationId))
    .groupBy(foldersTable.id)
    .orderBy(sql`${foldersTable.name} COLLATE NOCASE`, asc(foldersTable.id));

  return {
    folders: rows.map((row) => ({
      ...row,
      documentCount: Number(row.documentCount),
    })),
  };
}

async function getFolderById({
  folderId,
  organizationId,
  db,
}: {
  folderId: string;
  organizationId: string;
  db: Database;
}) {
  const [folder] = await db
    .select()
    .from(foldersTable)
    .where(and(eq(foldersTable.id, folderId), eq(foldersTable.organizationId, organizationId)));

  return { folder };
}

async function createFolder({
  organizationId,
  name,
  parentId,
  createdBy,
  db,
}: {
  organizationId: string;
  name: string;
  parentId: string | null;
  createdBy: string;
  db: Database;
}) {
  const [folder] = await db
    .insert(foldersTable)
    .values({
      organizationId,
      name,
      parentId,
      createdBy,
    })
    .returning();

  if (isNil(folder)) {
    throw createFolderNotFoundError();
  }

  return { folder };
}

async function updateFolder({
  folderId,
  organizationId,
  name,
  parentId,
  db,
}: {
  folderId: string;
  organizationId: string;
  name: string;
  parentId: string | null;
  db: Database;
}) {
  const [folder] = await db
    .update(foldersTable)
    .set({
      name,
      parentId,
      updatedAt: new Date(),
    })
    .where(and(eq(foldersTable.id, folderId), eq(foldersTable.organizationId, organizationId)))
    .returning();

  if (isNil(folder)) {
    throw createFolderNotFoundError();
  }

  return { folder };
}

async function deleteFolder({
  folderId,
  organizationId,
  db,
}: {
  folderId: string;
  organizationId: string;
  db: Database;
}) {
  // Interactive libsql transactions open a new connection, which is a different
  // database for `:memory:` tests. BEGIN/COMMIT stays on the current connection.
  await db.run(sql`BEGIN IMMEDIATE`);

  try {
    const [folder] = await db
      .select()
      .from(foldersTable)
      .where(and(eq(foldersTable.id, folderId), eq(foldersTable.organizationId, organizationId)));

    if (isNil(folder)) {
      throw createFolderNotFoundError();
    }

    const now = new Date();

    await db
      .update(documentsTable)
      .set({ folderId: folder.parentId, updatedAt: now })
      .where(
        and(
          eq(documentsTable.folderId, folderId),
          eq(documentsTable.organizationId, organizationId),
        ),
      );

    await db
      .update(foldersTable)
      .set({ parentId: folder.parentId, updatedAt: now })
      .where(
        and(eq(foldersTable.parentId, folderId), eq(foldersTable.organizationId, organizationId)),
      );

    await db
      .delete(foldersTable)
      .where(and(eq(foldersTable.id, folderId), eq(foldersTable.organizationId, organizationId)));

    await db.run(sql`COMMIT`);

    return { folder };
  } catch (error) {
    await db.run(sql`ROLLBACK`);
    throw error;
  }
}

async function listFolderParentIds({
  organizationId,
  db,
}: {
  organizationId: string;
  db: Database;
}) {
  const rows = await db
    .select({
      id: foldersTable.id,
      parentId: foldersTable.parentId,
    })
    .from(foldersTable)
    .where(eq(foldersTable.organizationId, organizationId));

  return { folders: rows };
}

async function assignDocumentsToFolder({
  documentIds,
  organizationId,
  folderId,
  db,
}: {
  documentIds: string[];
  organizationId: string;
  folderId: string | null;
  db: Database;
}) {
  const uniqueDocumentIds = uniq(documentIds);

  const documents = await db
    .select({ id: documentsTable.id })
    .from(documentsTable)
    .where(
      and(
        inArray(documentsTable.id, uniqueDocumentIds),
        eq(documentsTable.organizationId, organizationId),
        eq(documentsTable.isDeleted, false),
      ),
    );

  if (documents.length !== uniqueDocumentIds.length) {
    throw createDocumentNotFoundError();
  }

  await db
    .update(documentsTable)
    .set({ folderId, updatedAt: new Date() })
    .where(
      and(
        inArray(documentsTable.id, uniqueDocumentIds),
        eq(documentsTable.organizationId, organizationId),
      ),
    );

  return { updatedCount: uniqueDocumentIds.length };
}
