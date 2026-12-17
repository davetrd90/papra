import { index, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { organizationsTable } from '../organizations/organizations.table';
import { createPrimaryKeyField, createTimestampColumns } from '../shared/db/columns.helpers';
import { usersTable } from '../users/users.table';
import { folderIdPrefix } from './folders.constants';

export const foldersTable = sqliteTable(
  'folders',
  {
    ...createPrimaryKeyField({ prefix: folderIdPrefix }),
    ...createTimestampColumns(),

    organizationId: text('organization_id')
      .notNull()
      .references(() => organizationsTable.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    // Null is a root folder. Subfolders point at another folder in the same organization.
    parentId: text('parent_id'),
    name: text('name').notNull(),
    createdBy: text('created_by').references(() => usersTable.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
  },
  (table) => [
    index('folders_organization_id_index').on(table.organizationId),
    index('folders_parent_id_index').on(table.parentId),
  ],
);
