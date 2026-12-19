import type { AsDto } from '../shared/http/http-client.types';
import type {
  BlinkoImportSummary,
  Note,
  NoteAttachment,
  NoteDocumentLink,
  NoteFilter,
  NoteKind,
} from './notes.types';
import { apiClient } from '../shared/http/api-client';
import { coerceDates } from '../shared/http/http-client.models';

function coerceNote(note: AsDto<Note>): Note {
  return {
    ...coerceDates(note),
    attachments: note.attachments.map((attachment) => coerceDates(attachment)),
    title: note.title ?? '',
    deletedAt: note.deletedAt ? new Date(note.deletedAt) : null,
    documents: (note.documents ?? []).map((document) => coerceDates(document)),
    links: note.links ?? [],
  };
}

export async function fetchNotes({
  organizationId,
  search,
  filter,
  tag,
}: {
  organizationId: string;
  search?: string;
  filter?: NoteFilter;
  tag?: string;
}) {
  const { notes } = await apiClient<{ notes: AsDto<Note>[] }>({
    method: 'GET',
    path: `/api/organizations/${organizationId}/notes`,
    query: {
      ...(search ? { search } : {}),
      ...(filter ? { filter } : {}),
      ...(tag ? { tag } : {}),
    },
  });

  return { notes: notes.map(coerceNote) };
}

export async function createNote({
  organizationId,
  title,
  content,
  tags,
  kind,
  background,
}: {
  organizationId: string;
  title?: string;
  content: string;
  tags?: string[];
  kind: NoteKind;
  background?: string;
}) {
  const { note } = await apiClient<{ note: AsDto<Note> }>({
    method: 'POST',
    path: `/api/organizations/${organizationId}/notes`,
    body: { title, content, tags, kind, background },
  });

  return { note: coerceNote(note) };
}

export async function updateNote({
  organizationId,
  noteId,
  title,
  content,
  tags,
  kind,
  isPinned,
  isArchived,
  trashed,
  background,
}: {
  organizationId: string;
  noteId: string;
  title?: string;
  content?: string;
  tags?: string[];
  kind?: NoteKind;
  isPinned?: boolean;
  isArchived?: boolean;
  trashed?: boolean;
  background?: string;
}) {
  const { note } = await apiClient<{ note: AsDto<Note> }>({
    method: 'PATCH',
    path: `/api/organizations/${organizationId}/notes/${noteId}`,
    body: { title, content, tags, kind, isPinned, isArchived, trashed, background },
  });

  return { note: coerceNote(note) };
}

export async function deleteNote({
  organizationId,
  noteId,
}: {
  organizationId: string;
  noteId: string;
}) {
  await apiClient({
    method: 'DELETE',
    path: `/api/organizations/${organizationId}/notes/${noteId}`,
  });
}

export async function uploadNoteAttachment({
  organizationId,
  noteId,
  file,
}: {
  organizationId: string;
  noteId: string;
  file: File;
}) {
  const body = new FormData();
  body.append('fileName', file.name);
  body.append('file', file);

  const { attachment } = await apiClient<{ attachment: AsDto<NoteAttachment> }>({
    method: 'POST',
    path: `/api/organizations/${organizationId}/notes/${noteId}/attachments`,
    body,
  });

  return { attachment: coerceDates(attachment) };
}

export async function deleteNoteAttachment({
  organizationId,
  noteId,
  attachmentId,
}: {
  organizationId: string;
  noteId: string;
  attachmentId: string;
}) {
  await apiClient({
    method: 'DELETE',
    path: `/api/organizations/${organizationId}/notes/${noteId}/attachments/${attachmentId}`,
  });
}

export function noteAttachmentUrl({
  organizationId,
  noteId,
  attachmentId,
}: {
  organizationId: string;
  noteId: string;
  attachmentId: string;
}) {
  return `/api/organizations/${organizationId}/notes/${noteId}/attachments/${attachmentId}`;
}

export async function importBlinkoNotes({
  organizationId,
  file,
}: {
  organizationId: string;
  file: File;
}) {
  const isJson = file.type.includes('json') || file.name.toLowerCase().endsWith('.json');

  if (isJson) {
    const { summary } = await apiClient<{ summary: BlinkoImportSummary }>({
      method: 'POST',
      path: `/api/organizations/${organizationId}/notes/import`,
      body: await file.text(),
      headers: { 'content-type': 'application/json' },
    });
    return { summary };
  }

  const body = new FormData();
  body.append('file', file);
  const { summary } = await apiClient<{ summary: BlinkoImportSummary }>({
    method: 'POST',
    path: `/api/organizations/${organizationId}/notes/import`,
    body,
  });

  return { summary };
}

export async function fetchNoteLabels({ organizationId }: { organizationId: string }) {
  const { labels } = await apiClient<{ labels: string[] }>({
    method: 'GET',
    path: `/api/organizations/${organizationId}/notes/labels`,
  });
  return { labels };
}

export async function createNoteLabel({ organizationId, name }: { organizationId: string; name: string }) {
  const { labels } = await apiClient<{ labels: string[] }>({
    method: 'POST',
    path: `/api/organizations/${organizationId}/notes/labels`,
    body: { name },
  });
  return { labels };
}

export async function renameNoteLabel({
  organizationId,
  from,
  to,
}: {
  organizationId: string;
  from: string;
  to: string;
}) {
  const { labels } = await apiClient<{ labels: string[] }>({
    method: 'PATCH',
    path: `/api/organizations/${organizationId}/notes/labels`,
    body: { from, to },
  });
  return { labels };
}

export async function deleteNoteLabel({ organizationId, name }: { organizationId: string; name: string }) {
  await apiClient({
    method: 'DELETE',
    path: `/api/organizations/${organizationId}/notes/labels`,
    body: { name },
  });
}

export async function duplicateNote({ organizationId, noteId }: { organizationId: string; noteId: string }) {
  const { note } = await apiClient<{ note: AsDto<Note> }>({
    method: 'POST',
    path: `/api/organizations/${organizationId}/notes/${noteId}/duplicate`,
  });
  return { note: coerceNote(note) };
}

export async function emptyNoteTrash({ organizationId }: { organizationId: string }) {
  return apiClient<{ deleted: number }>({
    method: 'POST',
    path: `/api/organizations/${organizationId}/notes/trash/empty`,
  });
}

export async function linkNoteDocument({
  organizationId,
  noteId,
  documentId,
}: {
  organizationId: string;
  noteId: string;
  documentId: string;
}) {
  const { note } = await apiClient<{ note: AsDto<Note> }>({
    method: 'POST',
    path: `/api/organizations/${organizationId}/notes/${noteId}/documents`,
    body: { documentId },
  });

  return { note: coerceNote(note) };
}
