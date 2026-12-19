import type { Database } from '../app/database/database.types';
import type { NoteBackground, NoteFilter, NoteKind } from './notes.constants';
import type { NoteAttachment, NoteDto } from './notes.types';
import { NOTE_BACKGROUNDS, NOTE_LIST_LIMIT } from './notes.constants';
import { injectArguments } from '@corentinth/chisels';
import { and, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { documentsTable } from '../documents/documents.table';
import {
  noteAttachmentsTable,
  noteDocumentsTable,
  noteLabelsTable,
  noteLinksTable,
  notesTable,
  noteTagsTable,
} from './notes.table';

export type NotesRepository = ReturnType<typeof createNotesRepository>;

export function createNotesRepository({ db }: { db: Database }) {
  return injectArguments(
    {
      listNotes,
      getNote,
      findImportedNote,
      insertNote,
      updateNote,
      deleteNote,
      replaceNoteTags,
      insertAttachment,
      getAttachment,
      deleteAttachment,
      listNoteAttachments,
      linkNoteDocument,
      unlinkNoteDocument,
      listLabels,
      ensureLabel,
      renameLabel,
      deleteLabel,
      listTrashedNoteIds,
    },
    { db },
  );
}

async function listNotes({
  organizationId,
  search = '',
  filter = 'all',
  tag = '',
  db,
}: {
  organizationId: string;
  search?: string;
  filter?: NoteFilter;
  tag?: string;
  db: Database;
}) {
  const conditions = [eq(notesTable.organizationId, organizationId)];

  if (filter === 'trash') {
    conditions.push(isNotNull(notesTable.deletedAt));
  } else {
    conditions.push(isNull(notesTable.deletedAt));

    if (filter === 'archived' || filter === 'archive') {
      conditions.push(eq(notesTable.isArchived, true));
    } else {
      conditions.push(eq(notesTable.isArchived, false));

      if (filter === 'blinko' || filter === 'note') {
        conditions.push(eq(notesTable.kind, filter));
      }

      if (filter === 'todo') {
        conditions.push(eq(notesTable.hasOpenTodo, true));
      }
    }
  }

  const trimmedTag = tag.trim();

  if (trimmedTag.length > 0) {
    conditions.push(sql`exists (
      select 1 from note_tags
      where note_tags.note_id = ${notesTable.id}
        and note_tags.name = ${trimmedTag} collate nocase
    )`);
  }

  const trimmedSearch = search.trim();

  if (trimmedSearch.length > 0) {
    const pattern = `%${escapeLike(trimmedSearch)}%`;
    conditions.push(sql`(
      lower(${notesTable.title}) like ${pattern} escape '\\'
      or lower(${notesTable.content}) like ${pattern} escape '\\'
      or exists (
        select 1 from note_tags
        where note_tags.note_id = ${notesTable.id}
          and lower(note_tags.name) like ${pattern} escape '\\'
      )
    )`);
  }

  const rows = await db
    .select()
    .from(notesTable)
    .where(and(...conditions))
    .orderBy(desc(notesTable.isPinned), desc(notesTable.updatedAt), desc(notesTable.id))
    .limit(NOTE_LIST_LIMIT);

  return {
    notes: await attachRelations({ notes: rows, db }),
  };
}

async function getNote({
  noteId,
  organizationId,
  db,
}: {
  noteId: string;
  organizationId: string;
  db: Database;
}) {
  const [note] = await db
    .select()
    .from(notesTable)
    .where(and(eq(notesTable.id, noteId), eq(notesTable.organizationId, organizationId)));

  if (note === undefined) {
    return { note: undefined };
  }

  const [withRelations] = await attachRelations({ notes: [note], db });

  return { note: withRelations };
}

async function findImportedNote({
  organizationId,
  source,
  sourceId,
  db,
}: {
  organizationId: string;
  source: string;
  sourceId: string;
  db: Database;
}) {
  const [note] = await db
    .select()
    .from(notesTable)
    .where(
      and(
        eq(notesTable.organizationId, organizationId),
        eq(notesTable.source, source),
        eq(notesTable.sourceId, sourceId),
      ),
    );

  return { note };
}

async function insertNote({
  organizationId,
  createdBy,
  kind,
  content,
  isPinned = false,
  isArchived = false,
  hasOpenTodo,
  background = 'default',
  source,
  sourceId,
  createdAt,
  updatedAt,
  db,
}: {
  organizationId: string;
  createdBy?: string | null;
  kind: NoteKind;
  content: string;
  isPinned?: boolean;
  isArchived?: boolean;
  hasOpenTodo: boolean;
  background?: NoteBackground;
  source?: string | null;
  sourceId?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
  db: Database;
}) {
  const [note] = await db
    .insert(notesTable)
    .values({
      organizationId,
      createdBy: createdBy ?? null,
      kind,
      content,
      isPinned,
      isArchived,
      hasOpenTodo,
      background,
      source: source ?? null,
      sourceId: sourceId ?? null,
      ...(createdAt === undefined ? {} : { createdAt }),
      ...(updatedAt === undefined ? {} : { updatedAt }),
    })
    .returning();

  if (note === undefined) {
    throw new Error('Failed to create note');
  }

  return { note };
}

async function updateNote({
  noteId,
  organizationId,
  values,
  db,
}: {
  noteId: string;
  organizationId: string;
  values: {
    title?: string;
    content?: string;
    kind?: NoteKind;
    isPinned?: boolean;
    isArchived?: boolean;
    hasOpenTodo?: boolean;
    background?: NoteBackground;
    deletedAt?: Date | null;
    createdAt?: Date;
    updatedAt?: Date;
  };
  db: Database;
}) {
  const [note] = await db
    .update(notesTable)
    .set(values)
    .where(and(eq(notesTable.id, noteId), eq(notesTable.organizationId, organizationId)))
    .returning();

  return { note };
}

async function deleteNote({
  noteId,
  organizationId,
  db,
}: {
  noteId: string;
  organizationId: string;
  db: Database;
}) {
  await db
    .delete(notesTable)
    .where(and(eq(notesTable.id, noteId), eq(notesTable.organizationId, organizationId)));
}

async function replaceNoteTags({
  noteId,
  organizationId,
  names,
  db,
}: {
  noteId: string;
  organizationId: string;
  names: string[];
  db: Database;
}) {
  await db.delete(noteTagsTable).where(eq(noteTagsTable.noteId, noteId));

  if (names.length === 0) {
    return;
  }

  await db.insert(noteTagsTable).values(
    names.map((name) => ({
      noteId,
      organizationId,
      name,
    })),
  );
}

async function insertAttachment({
  id,
  noteId,
  organizationId,
  originalName,
  originalSize,
  originalStorageKey,
  originalSha256Hash,
  mimeType,
  fileEncryptionKeyWrapped,
  fileEncryptionKekVersion,
  fileEncryptionAlgorithm,
  db,
}: {
  id: string;
  noteId: string;
  organizationId: string;
  originalName: string;
  originalSize: number;
  originalStorageKey: string;
  originalSha256Hash: string;
  mimeType: string;
  fileEncryptionKeyWrapped?: string | null;
  fileEncryptionKekVersion?: string | null;
  fileEncryptionAlgorithm?: string | null;
  db: Database;
}) {
  const [attachment] = await db
    .insert(noteAttachmentsTable)
    .values({
      id,
      noteId,
      organizationId,
      originalName,
      originalSize,
      originalStorageKey,
      originalSha256Hash,
      mimeType,
      fileEncryptionKeyWrapped: fileEncryptionKeyWrapped ?? null,
      fileEncryptionKekVersion: fileEncryptionKekVersion ?? null,
      fileEncryptionAlgorithm: fileEncryptionAlgorithm ?? null,
    })
    .returning();

  if (attachment === undefined) {
    throw new Error('Failed to create note attachment');
  }

  return { attachment };
}

async function getAttachment({
  attachmentId,
  noteId,
  organizationId,
  db,
}: {
  attachmentId: string;
  noteId: string;
  organizationId: string;
  db: Database;
}) {
  const [attachment] = await db
    .select()
    .from(noteAttachmentsTable)
    .where(
      and(
        eq(noteAttachmentsTable.id, attachmentId),
        eq(noteAttachmentsTable.noteId, noteId),
        eq(noteAttachmentsTable.organizationId, organizationId),
      ),
    );

  return { attachment };
}

async function deleteAttachment({
  attachmentId,
  noteId,
  organizationId,
  db,
}: {
  attachmentId: string;
  noteId: string;
  organizationId: string;
  db: Database;
}) {
  await db
    .delete(noteAttachmentsTable)
    .where(
      and(
        eq(noteAttachmentsTable.id, attachmentId),
        eq(noteAttachmentsTable.noteId, noteId),
        eq(noteAttachmentsTable.organizationId, organizationId),
      ),
    );
}

async function listNoteAttachments({
  noteId,
  organizationId,
  db,
}: {
  noteId: string;
  organizationId: string;
  db: Database;
}) {
  const attachments = await db
    .select()
    .from(noteAttachmentsTable)
    .where(
      and(
        eq(noteAttachmentsTable.noteId, noteId),
        eq(noteAttachmentsTable.organizationId, organizationId),
      ),
    );

  return { attachments };
}

async function attachRelations({
  notes,
  db,
}: {
  notes: (typeof notesTable.$inferSelect)[];
  db: Database;
}): Promise<NoteDto[]> {
  if (notes.length === 0) {
    return [];
  }

  const noteIds = notes.map((note) => note.id);
  const [tags, attachments, documents, links] = await Promise.all([
    db.select().from(noteTagsTable).where(inArray(noteTagsTable.noteId, noteIds)),
    db.select().from(noteAttachmentsTable).where(inArray(noteAttachmentsTable.noteId, noteIds)),
    db
      .select({
        noteId: noteDocumentsTable.noteId,
        id: documentsTable.id,
        name: documentsTable.name,
        mimeType: documentsTable.mimeType,
        createdAt: documentsTable.createdAt,
      })
      .from(noteDocumentsTable)
      .innerJoin(documentsTable, eq(documentsTable.id, noteDocumentsTable.documentId))
      .where(
        and(inArray(noteDocumentsTable.noteId, noteIds), eq(documentsTable.isDeleted, false)),
      ),
    db.select().from(noteLinksTable).where(inArray(noteLinksTable.noteId, noteIds)),
  ]);

  return notes.map((note) => ({
    id: note.id,
    organizationId: note.organizationId,
    kind: note.kind === 'blinko' ? 'blinko' : 'note',
    title: note.title ?? '',
    content: note.content,
    isPinned: note.isPinned,
    isArchived: note.isArchived,
    deletedAt: note.deletedAt ?? null,
    hasOpenTodo: note.hasOpenTodo,
    createdBy: note.createdBy,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
    background: isNoteBackground(note.background) ? note.background : 'default',
    tags: tags.filter((tag) => tag.noteId === note.id).map((tag) => tag.name),
    attachments: attachments
      .filter((attachment) => attachment.noteId === note.id)
      .map(toAttachmentDto),
    documents: documents
      .filter((document) => document.noteId === note.id)
      .map((document) => ({
        id: document.id,
        name: document.name,
        mimeType: document.mimeType,
        createdAt: document.createdAt,
      })),
    links: links
      .filter((link) => link.noteId === note.id)
      .map((link) => ({
        id: link.id,
        url: link.url,
        title: link.title,
        description: link.description,
        imageUrl: link.imageUrl,
        siteName: link.siteName,
        faviconUrl: link.faviconUrl,
      })),
  }));
}

async function linkNoteDocument({
  noteId,
  organizationId,
  documentId,
  db,
}: {
  noteId: string;
  organizationId: string;
  documentId: string;
  db: Database;
}) {
  const [document] = await db
    .select({ id: documentsTable.id })
    .from(documentsTable)
    .where(
      and(
        eq(documentsTable.id, documentId),
        eq(documentsTable.organizationId, organizationId),
        eq(documentsTable.isDeleted, false),
      ),
    )
    .limit(1);
  const [note] = await db
    .select({ id: notesTable.id })
    .from(notesTable)
    .where(and(eq(notesTable.id, noteId), eq(notesTable.organizationId, organizationId)))
    .limit(1);

  if (!document || !note) {
    return { linked: false as const };
  }

  await db
    .insert(noteDocumentsTable)
    .values({ noteId, organizationId, documentId })
    .onConflictDoNothing();

  return { linked: true as const };
}

async function unlinkNoteDocument({
  noteId,
  organizationId,
  documentId,
  db,
}: {
  noteId: string;
  organizationId: string;
  documentId: string;
  db: Database;
}) {
  await db
    .delete(noteDocumentsTable)
    .where(
      and(
        eq(noteDocumentsTable.noteId, noteId),
        eq(noteDocumentsTable.organizationId, organizationId),
        eq(noteDocumentsTable.documentId, documentId),
      ),
    );
}

async function listLabels({
  organizationId,
  db,
}: {
  organizationId: string;
  db: Database;
}) {
  const [catalog, used] = await Promise.all([
    db
      .select({ name: noteLabelsTable.name })
      .from(noteLabelsTable)
      .where(eq(noteLabelsTable.organizationId, organizationId)),
    db
      .selectDistinct({ name: noteTagsTable.name })
      .from(noteTagsTable)
      .where(eq(noteTagsTable.organizationId, organizationId)),
  ]);

  return {
    labels: [...new Set([...catalog, ...used].map((label) => label.name))].sort((left, right) =>
      left.localeCompare(right),
    ),
  };
}

async function ensureLabel({
  organizationId,
  name,
  db,
}: {
  organizationId: string;
  name: string;
  db: Database;
}) {
  const trimmed = name.trim();

  if (trimmed.length === 0) {
    return;
  }

  await db
    .insert(noteLabelsTable)
    .values({ organizationId, name: trimmed })
    .onConflictDoNothing();
}

async function renameLabel({
  organizationId,
  from,
  to,
  db,
}: {
  organizationId: string;
  from: string;
  to: string;
  db: Database;
}) {
  await db.run(sql`BEGIN IMMEDIATE`);

  try {
    const fromRows = await db
      .select({ id: noteTagsTable.id, noteId: noteTagsTable.noteId })
      .from(noteTagsTable)
      .where(and(eq(noteTagsTable.organizationId, organizationId), eq(noteTagsTable.name, from)));
    const toRows = await db
      .select({ noteId: noteTagsTable.noteId })
      .from(noteTagsTable)
      .where(and(eq(noteTagsTable.organizationId, organizationId), eq(noteTagsTable.name, to)));
    const already = new Set(toRows.map((row) => row.noteId));
    const drop = fromRows.filter((row) => already.has(row.noteId)).map((row) => row.id);

    if (drop.length > 0) {
      await db.delete(noteTagsTable).where(inArray(noteTagsTable.id, drop));
    }

    await db
      .update(noteTagsTable)
      .set({ name: to })
      .where(and(eq(noteTagsTable.organizationId, organizationId), eq(noteTagsTable.name, from)));
    await db
      .delete(noteLabelsTable)
      .where(and(eq(noteLabelsTable.organizationId, organizationId), eq(noteLabelsTable.name, from)));
    await db
      .insert(noteLabelsTable)
      .values({ organizationId, name: to })
      .onConflictDoNothing();
    await db.run(sql`COMMIT`);
  } catch (error) {
    await db.run(sql`ROLLBACK`);
    throw error;
  }
}

async function deleteLabel({
  organizationId,
  name,
  db,
}: {
  organizationId: string;
  name: string;
  db: Database;
}) {
  await db
    .delete(noteTagsTable)
    .where(and(eq(noteTagsTable.organizationId, organizationId), eq(noteTagsTable.name, name)));
  await db
    .delete(noteLabelsTable)
    .where(and(eq(noteLabelsTable.organizationId, organizationId), eq(noteLabelsTable.name, name)));
}

async function listTrashedNoteIds({
  organizationId,
  db,
}: {
  organizationId: string;
  db: Database;
}) {
  const rows = await db
    .select({ id: notesTable.id })
    .from(notesTable)
    .where(and(eq(notesTable.organizationId, organizationId), isNotNull(notesTable.deletedAt)));

  return { noteIds: rows.map((row) => row.id) };
}

function toAttachmentDto(attachment: NoteAttachment) {
  return {
    id: attachment.id,
    name: attachment.originalName,
    mimeType: attachment.mimeType,
    size: attachment.originalSize,
    createdAt: attachment.createdAt,
  };
}

function isNoteBackground(value: string): value is NoteBackground {
  return (NOTE_BACKGROUNDS as readonly string[]).includes(value);
}

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}
