import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { documentsTable } from '../documents/documents.table';
import { organizationsTable } from '../organizations/organizations.table';
import {
  createCreatedAtField,
  createPrimaryKeyField,
  createTimestampColumns,
} from '../shared/db/columns.helpers';
import { usersTable } from '../users/users.table';
import {
  noteAttachmentIdPrefix,
  noteDocumentIdPrefix,
  noteIdPrefix,
  noteLabelIdPrefix,
  noteLinkIdPrefix,
  noteTagIdPrefix,
} from './notes.constants';

export const notesTable = sqliteTable(
  'notes',
  {
    ...createPrimaryKeyField({ prefix: noteIdPrefix }),
    ...createTimestampColumns(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizationsTable.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    createdBy: text('created_by').references(() => usersTable.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    kind: text('kind').notNull().default('note'),
    title: text('title').notNull().default(''),
    content: text('content').notNull().default(''),
    isPinned: integer('is_pinned', { mode: 'boolean' }).notNull().default(false),
    deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
    isArchived: integer('is_archived', { mode: 'boolean' }).notNull().default(false),
    hasOpenTodo: integer('has_open_todo', { mode: 'boolean' }).notNull().default(false),
    background: text('background').notNull().default('default'),
    source: text('source'),
    sourceId: text('source_id'),
  },
  (table) => [
    index('notes_organization_id_index').on(table.organizationId),
    index('notes_organization_archived_index').on(table.organizationId, table.isArchived),
    uniqueIndex('notes_organization_source_id_index').on(
      table.organizationId,
      table.source,
      table.sourceId,
    ),
  ],
);

export const noteTagsTable = sqliteTable(
  'note_tags',
  {
    ...createPrimaryKeyField({ prefix: noteTagIdPrefix }),
    noteId: text('note_id')
      .notNull()
      .references(() => notesTable.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizationsTable.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    name: text('name').notNull(),
  },
  (table) => [
    uniqueIndex('note_tags_note_id_name_index').on(table.noteId, table.name),
    index('note_tags_organization_id_index').on(table.organizationId),
  ],
);

export const noteAttachmentsTable = sqliteTable(
  'note_attachments',
  {
    ...createPrimaryKeyField({ prefix: noteAttachmentIdPrefix }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .$default(() => new Date()),
    noteId: text('note_id')
      .notNull()
      .references(() => notesTable.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizationsTable.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    originalName: text('original_name').notNull(),
    originalSize: integer('original_size').notNull().default(0),
    originalStorageKey: text('original_storage_key').notNull(),
    originalSha256Hash: text('original_sha256_hash').notNull(),
    mimeType: text('mime_type').notNull(),
    fileEncryptionKeyWrapped: text('file_encryption_key_wrapped'),
    fileEncryptionKekVersion: text('file_encryption_kek_version'),
    fileEncryptionAlgorithm: text('file_encryption_algorithm'),
  },
  (table) => [
    index('note_attachments_note_id_index').on(table.noteId),
    index('note_attachments_organization_id_index').on(table.organizationId),
  ],
);

export const noteDocumentsTable = sqliteTable(
  'note_documents',
  {
    ...createPrimaryKeyField({ prefix: noteDocumentIdPrefix }),
    ...createCreatedAtField(),
    noteId: text('note_id')
      .notNull()
      .references(() => notesTable.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizationsTable.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    documentId: text('document_id')
      .notNull()
      .references(() => documentsTable.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
  },
  (table) => [
    uniqueIndex('note_documents_note_id_document_id_index').on(table.noteId, table.documentId),
    index('note_documents_organization_id_index').on(table.organizationId),
  ],
);

export const noteLabelsTable = sqliteTable(
  'note_labels',
  {
    ...createPrimaryKeyField({ prefix: noteLabelIdPrefix }),
    ...createCreatedAtField(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizationsTable.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    name: text('name').notNull(),
  },
  (table) => [
    uniqueIndex('note_labels_organization_id_name_index').on(table.organizationId, table.name),
  ],
);

export const noteLinksTable = sqliteTable(
  'note_links',
  {
    ...createPrimaryKeyField({ prefix: noteLinkIdPrefix }),
    ...createCreatedAtField(),
    noteId: text('note_id')
      .notNull()
      .references(() => notesTable.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizationsTable.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    url: text('url').notNull(),
    title: text('title').notNull().default(''),
    description: text('description').notNull().default(''),
    imageUrl: text('image_url'),
    siteName: text('site_name'),
    faviconUrl: text('favicon_url'),
  },
  (table) => [
    uniqueIndex('note_links_note_id_url_index').on(table.noteId, table.url),
    index('note_links_organization_id_index').on(table.organizationId),
  ],
);
