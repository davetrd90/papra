import type { Database } from '../app/database/database.types';
import type { NoteBackground, NoteFilter, NoteKind } from './notes.constants';
import type { NoteAttachment, NoteDto } from './notes.types';
import { NOTE_BACKGROUNDS, NOTE_LIST_LIMIT } from './notes.constants';
import { injectArguments } from '@corentinth/chisels';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { documentsTable } from '../documents/documents.table';
import { noteAttachmentsTable, noteDocumentsTable, notesTable, noteTagsTable } from './notes.table';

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

  if (filter === 'archived') {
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
      lower(${notesTable.content}) like ${pattern} escape '\\'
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
    content?: string;
    kind?: NoteKind;
    isPinned?: boolean;
    isArchived?: boolean;
    hasOpenTodo?: boolean;
    background?: NoteBackground;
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
  const [tags, attachments, documents] = await Promise.all([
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
  ]);

  return notes.map((note) => ({
    id: note.id,
    organizationId: note.organizationId,
    kind: note.kind === 'blinko' ? 'blinko' : 'note',
    content: note.content,
    isPinned: note.isPinned,
    isArchived: note.isArchived,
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
