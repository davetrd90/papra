import type { Readable } from 'node:stream';
import type { StorageService } from '../storage/drivers/drivers.models';
import type { NotesRepository } from './notes.repository';
import type { BlinkoNoteDraft } from './notes-content.models';
import type { NoteBackground, NoteFilter, NoteKind } from './notes.constants';
import { PassThrough, Readable as NodeReadable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { generateId } from '../shared/random/ids';
import { createByteCounter } from '../shared/streams/byte-counter';
import { createSha256HashTransformer } from '../shared/streams/stream-hash';
import { createError } from '../shared/errors/errors';
import {
  BLINKO_IMPORT_SOURCE,
  NOTE_ATTACHMENT_MAX_BYTES,
  noteAttachmentIdPrefix,
} from './notes.constants';
import { extractNoteTags, hasOpenTodo, parseBlinkoExportBytes } from './notes-content.models';
import {
  createInvalidBlinkoExportError,
  createNoteAttachmentNotFoundError,
  createNoteNotFoundError,
} from './notes.errors';

export async function createOrganizationNote({
  organizationId,
  userId,
  title = '',
  content,
  tags,
  kind,
  background = 'default',
  notesRepository,
}: {
  organizationId: string;
  userId?: string;
  title?: string;
  content: string;
  tags?: string[];
  kind: NoteKind;
  background?: NoteBackground;
  notesRepository: NotesRepository;
}) {
  const names = tags ?? extractNoteTags(content);
  const { note } = await notesRepository.insertNote({
    organizationId,
    createdBy: userId,
    kind,
    content,
    background,
    hasOpenTodo: hasOpenTodo(content),
  });

  await notesRepository.updateNote({
    noteId: note.id,
    organizationId,
    values: { title },
  });

  for (const name of names) {
    await notesRepository.ensureLabel({ organizationId, name });
  }

  await notesRepository.replaceNoteTags({
    noteId: note.id,
    organizationId,
    names,
  });

  return notesRepository.getNote({ noteId: note.id, organizationId });
}

export async function updateOrganizationNote({
  noteId,
  organizationId,
  title,
  content,
  tags,
  kind,
  isPinned,
  isArchived,
  trashed,
  background,
  notesRepository,
}: {
  noteId: string;
  organizationId: string;
  title?: string;
  content?: string;
  tags?: string[];
  kind?: NoteKind;
  isPinned?: boolean;
  isArchived?: boolean;
  trashed?: boolean;
  background?: NoteBackground;
  notesRepository: NotesRepository;
}) {
  const { note: existing } = await notesRepository.getNote({ noteId, organizationId });

  if (existing === undefined) {
    throw createNoteNotFoundError();
  }

  const { note } = await notesRepository.updateNote({
    noteId,
    organizationId,
    values: {
      ...(title === undefined ? {} : { title }),
      ...(content === undefined ? {} : { content, hasOpenTodo: hasOpenTodo(content) }),
      ...(kind === undefined ? {} : { kind }),
      ...(isPinned === undefined ? {} : { isPinned }),
      ...(isArchived === undefined ? {} : { isArchived }),
      ...(trashed === undefined ? {} : { deletedAt: trashed ? new Date() : null }),
      ...(background === undefined ? {} : { background }),
      updatedAt: new Date(),
    },
  });

  if (note === undefined) {
    throw createNoteNotFoundError();
  }

  const nextTags = tags ?? (content === undefined ? undefined : extractNoteTags(content));

  if (nextTags !== undefined) {
    for (const name of nextTags) {
      await notesRepository.ensureLabel({ organizationId, name });
    }

    await notesRepository.replaceNoteTags({
      noteId,
      organizationId,
      names: nextTags,
    });
  }

  return notesRepository.getNote({ noteId, organizationId });
}

export async function deleteOrganizationNote({
  noteId,
  organizationId,
  notesRepository,
  documentsStorageService,
}: {
  noteId: string;
  organizationId: string;
  notesRepository: NotesRepository;
  documentsStorageService: StorageService;
}) {
  const { note } = await notesRepository.getNote({ noteId, organizationId });

  if (note === undefined) {
    throw createNoteNotFoundError();
  }

  const { attachments } = await notesRepository.listNoteAttachments({ noteId, organizationId });

  for (const attachment of attachments) {
    await documentsStorageService.deleteFile({ storageKey: attachment.originalStorageKey });
  }

  await notesRepository.deleteNote({ noteId, organizationId });
}

export async function addOrganizationNoteAttachment({
  noteId,
  organizationId,
  fileStream,
  fileName,
  mimeType,
  notesRepository,
  documentsStorageService,
}: {
  noteId: string;
  organizationId: string;
  fileStream: Readable;
  fileName: string;
  mimeType: string;
  notesRepository: NotesRepository;
  documentsStorageService: StorageService;
}) {
  const { note } = await notesRepository.getNote({ noteId, organizationId });

  if (note === undefined) {
    throw createNoteNotFoundError();
  }

  return storeAttachmentStream({
    noteId,
    organizationId,
    fileStream,
    fileName,
    mimeType,
    notesRepository,
    documentsStorageService,
  });
}

export async function deleteOrganizationNoteAttachment({
  attachmentId,
  noteId,
  organizationId,
  notesRepository,
  documentsStorageService,
}: {
  attachmentId: string;
  noteId: string;
  organizationId: string;
  notesRepository: NotesRepository;
  documentsStorageService: StorageService;
}) {
  const { attachment } = await notesRepository.getAttachment({
    attachmentId,
    noteId,
    organizationId,
  });

  if (attachment === undefined) {
    throw createNoteAttachmentNotFoundError();
  }

  await documentsStorageService.deleteFile({ storageKey: attachment.originalStorageKey });
  await notesRepository.deleteAttachment({ attachmentId, noteId, organizationId });
}

export async function getOrganizationNoteAttachmentFile({
  attachmentId,
  noteId,
  organizationId,
  notesRepository,
  documentsStorageService,
}: {
  attachmentId: string;
  noteId: string;
  organizationId: string;
  notesRepository: NotesRepository;
  documentsStorageService: StorageService;
}) {
  const { attachment } = await notesRepository.getAttachment({
    attachmentId,
    noteId,
    organizationId,
  });

  if (attachment === undefined) {
    throw createNoteAttachmentNotFoundError();
  }

  const { fileStream } = await documentsStorageService.getFileStream({
    storageKey: attachment.originalStorageKey,
    fileEncryptionAlgorithm: attachment.fileEncryptionAlgorithm,
    fileEncryptionKekVersion: attachment.fileEncryptionKekVersion,
    fileEncryptionKeyWrapped: attachment.fileEncryptionKeyWrapped,
  });

  return { attachment, fileStream };
}

export async function importBlinkoNotes({
  organizationId,
  userId,
  bytes,
  notesRepository,
  documentsStorageService,
}: {
  organizationId: string;
  userId?: string;
  bytes: Uint8Array;
  notesRepository: NotesRepository;
  documentsStorageService: StorageService;
}) {
  let plan;

  try {
    plan = parseBlinkoExportBytes(bytes).plan;
  } catch (error) {
    throw createInvalidBlinkoExportError({ cause: error });
  }

  return applyBlinkoImportPlan({
    organizationId,
    userId,
    notes: plan.notes,
    skippedRecycle: plan.skippedRecycle,
    notesRepository,
    documentsStorageService,
  });
}

export async function applyBlinkoImportPlan({
  organizationId,
  userId,
  notes,
  skippedRecycle,
  notesRepository,
  documentsStorageService,
}: {
  organizationId: string;
  userId?: string;
  notes: BlinkoNoteDraft[];
  skippedRecycle: number;
  notesRepository: NotesRepository;
  documentsStorageService: StorageService;
}) {
  let imported = 0;
  let updated = 0;
  let attachmentsStored = 0;
  let attachmentsMissing = 0;

  for (const draft of notes) {
    const { note: existing } = await notesRepository.findImportedNote({
      organizationId,
      source: BLINKO_IMPORT_SOURCE,
      sourceId: draft.sourceId,
    });

    const saved =
      existing === undefined
        ? await notesRepository.insertNote({
            organizationId,
            createdBy: userId,
            kind: draft.kind,
            content: draft.content,
            isPinned: draft.isPinned,
            isArchived: draft.isArchived,
            hasOpenTodo: hasOpenTodo(draft.content),
            source: BLINKO_IMPORT_SOURCE,
            sourceId: draft.sourceId,
            createdAt: draft.createdAt,
            updatedAt: draft.updatedAt,
          })
        : await notesRepository.updateNote({
            noteId: existing.id,
            organizationId,
            values: {
              kind: draft.kind,
              content: draft.content,
              isPinned: draft.isPinned,
              isArchived: draft.isArchived,
              hasOpenTodo: hasOpenTodo(draft.content),
              createdAt: draft.createdAt,
              updatedAt: draft.updatedAt,
            },
          });

    const note = saved.note;

    if (note === undefined) {
      continue;
    }

    if (existing === undefined) {
      imported += 1;
    } else {
      updated += 1;
    }

    await notesRepository.replaceNoteTags({
      noteId: note.id,
      organizationId,
      names: draft.tags,
    });

    const { attachments: existingAttachments } = await notesRepository.listNoteAttachments({
      noteId: note.id,
      organizationId,
    });
    const storedNames = new Set(existingAttachments.map((attachment) => attachment.originalName));

    for (const attachment of draft.attachments) {
      if (attachment.bytes === undefined) {
        attachmentsMissing += 1;
        continue;
      }

      if (storedNames.has(attachment.name)) {
        continue;
      }

      await storeAttachmentBytes({
        noteId: note.id,
        organizationId,
        fileName: attachment.name,
        mimeType: attachment.mimeType,
        bytes: attachment.bytes,
        notesRepository,
        documentsStorageService,
      });
      storedNames.add(attachment.name);
      attachmentsStored += 1;
    }
  }

  return {
    summary: {
      imported,
      updated,
      skippedRecycle,
      attachmentsStored,
      attachmentsMissing,
    },
  };
}

async function storeAttachmentBytes({
  bytes,
  ...rest
}: {
  noteId: string;
  organizationId: string;
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
  notesRepository: NotesRepository;
  documentsStorageService: StorageService;
}) {
  if (bytes.byteLength > NOTE_ATTACHMENT_MAX_BYTES) {
    throw createAttachmentTooLargeError();
  }

  return storeAttachmentStream({
    ...rest,
    fileStream: NodeReadable.from([Buffer.from(bytes)]),
  });
}

async function storeAttachmentStream({
  noteId,
  organizationId,
  fileStream,
  fileName,
  mimeType,
  notesRepository,
  documentsStorageService,
}: {
  noteId: string;
  organizationId: string;
  fileStream: Readable;
  fileName: string;
  mimeType: string;
  notesRepository: NotesRepository;
  documentsStorageService: StorageService;
}) {
  const attachmentId = generateId({ prefix: noteAttachmentIdPrefix });
  const storageKey = [organizationId, 'note-attachments', attachmentId].join('/');
  const { tap: hashStream, getHash } = createSha256HashTransformer();
  const { tap: byteCountStream, getByteCount } = createByteCounter({
    onByteCountChange: ({ byteCount, destroy }) => {
      if (byteCount > NOTE_ATTACHMENT_MAX_BYTES) {
        destroy({ error: createAttachmentTooLargeError() });
      }
    },
  });
  const outputStream = new PassThrough();
  const streamProcessingPromise = pipeline(fileStream, hashStream, byteCountStream, outputStream);
  const [encryptionMetadata] = await Promise.all([
    documentsStorageService.saveFile({
      fileStream: outputStream,
      storageKey,
      mimeType,
      fileName,
    }),
    streamProcessingPromise,
  ]);

  let attachment: Awaited<ReturnType<NotesRepository['insertAttachment']>>['attachment'];

  try {
    ({ attachment } = await notesRepository.insertAttachment({
      id: attachmentId,
      noteId,
      organizationId,
      originalName: fileName,
      originalSize: getByteCount(),
      originalStorageKey: storageKey,
      originalSha256Hash: getHash(),
      mimeType,
      ...encryptionMetadata,
    }));
  } catch (error) {
    await documentsStorageService.deleteFile({ storageKey }).catch(() => undefined);
    throw error;
  }

  return {
    attachment: {
      id: attachment.id,
      name: attachment.originalName,
      mimeType: attachment.mimeType,
      size: attachment.originalSize,
      createdAt: attachment.createdAt,
    },
  };
}

function createAttachmentTooLargeError() {
  return createError({
    message: 'Note attachment is too large.',
    code: 'notes.attachment_too_large',
    statusCode: 413,
  });
}

export async function listOrganizationNotes({
  organizationId,
  search,
  filter,
  tag,
  notesRepository,
}: {
  organizationId: string;
  search?: string;
  filter?: NoteFilter;
  tag?: string;
  notesRepository: NotesRepository;
}) {
  return notesRepository.listNotes({ organizationId, search, filter, tag });
}
