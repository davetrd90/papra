import type { ApiClient } from '../api/api.client';
import { coerceDates } from '../api/api.models';
import { toReadableFileUri } from '../lib/file/file-uri.models';
import * as FileSystem from 'expo-file-system/legacy';

export type NoteKind = 'blinko' | 'note';
export type NoteFilter = 'all' | 'notes' | 'archive' | 'archived' | 'trash' | 'blinko' | 'note' | 'todo';

export type NoteAttachment = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: Date;
};

export type Note = {
  id: string;
  organizationId: string;
  kind: NoteKind;
  title: string;
  background: string;
  content: string;
  isPinned: boolean;
  isArchived: boolean;
  deletedAt: Date | null;
  hasOpenTodo: boolean;
  createdAt: Date;
  updatedAt: Date;
  tags: string[];
  attachments: NoteAttachment[];
  documents: NoteDocumentLink[];
  links: NoteLinkPreview[];
};

export type NoteLinkPreview = {
  id: string;
  url: string;
  title: string;
  description: string;
  imageUrl: string | null;
  siteName: string | null;
  faviconUrl: string | null;
};

export type NoteDocumentLink = {
  id: string;
  name: string;
  mimeType: string;
  createdAt: Date;
};

export type BlinkoImportSummary = {
  imported: number;
  updated: number;
  skippedRecycle: number;
  attachmentsStored: number;
  attachmentsMissing: number;
};

function coerceNote(note: Note): Note {
  const dated = coerceDates(note);
  return {
    ...dated,
    title: note.title ?? '',
    deletedAt: note.deletedAt ? new Date(note.deletedAt) : null,
    attachments: (note.attachments ?? []).map((attachment) => coerceDates(attachment)),
    documents: (note.documents ?? []).map((document) => coerceDates(document)),
    links: note.links ?? [],
  };
}

export async function fetchNotes({
  organizationId,
  apiClient,
  search,
  filter,
  tag,
}: {
  organizationId: string;
  apiClient: ApiClient;
  search?: string;
  filter?: NoteFilter;
  tag?: string;
}) {
  const { notes } = await apiClient<{ notes: Note[] }>({
    method: 'GET',
    path: `/api/organizations/${organizationId}/notes`,
    query: {
      ...(search ? { search } : {}),
      ...(filter ? { filter } : {}),
      ...(tag ? { tag } : {}),
    },
  });

  return { notes: notes.map((note) => coerceNote(note)) };
}

export async function createNote({
  organizationId,
  apiClient,
  title,
  content,
  tags,
  kind,
  background,
}: {
  organizationId: string;
  apiClient: ApiClient;
  title?: string;
  content: string;
  tags?: string[];
  kind: NoteKind;
  background?: string;
}) {
  const { note } = await apiClient<{ note: Note }>({
    method: 'POST',
    path: `/api/organizations/${organizationId}/notes`,
    body: { title, content, tags, kind, background },
  });

  return { note: coerceNote(note) };
}

export async function updateNote({
  organizationId,
  apiClient,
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
  apiClient: ApiClient;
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
  const { note } = await apiClient<{ note: Note }>({
    method: 'PATCH',
    path: `/api/organizations/${organizationId}/notes/${noteId}`,
    body: {
      ...(title === undefined ? {} : { title }),
      ...(content === undefined ? {} : { content }),
      ...(tags === undefined ? {} : { tags }),
      ...(kind === undefined ? {} : { kind }),
      ...(isPinned === undefined ? {} : { isPinned }),
      ...(isArchived === undefined ? {} : { isArchived }),
      ...(trashed === undefined ? {} : { trashed }),
      ...(background === undefined ? {} : { background }),
    },
  });

  return { note: coerceNote(note) };
}

export async function deleteNote({
  organizationId,
  apiClient,
  noteId,
}: {
  organizationId: string;
  apiClient: ApiClient;
  noteId: string;
}) {
  await apiClient({
    method: 'DELETE',
    path: `/api/organizations/${organizationId}/notes/${noteId}`,
  });
}

export async function deleteNoteAttachment({
  organizationId,
  apiClient,
  noteId,
  attachmentId,
}: {
  organizationId: string;
  apiClient: ApiClient;
  noteId: string;
  attachmentId: string;
}) {
  await apiClient({
    method: 'DELETE',
    path: `/api/organizations/${organizationId}/notes/${noteId}/attachments/${attachmentId}`,
  });
}

export async function uploadNoteAttachment({
  organizationId,
  apiClient,
  noteId,
  file,
}: {
  organizationId: string;
  apiClient: ApiClient;
  noteId: string;
  file: { uri: string; name: string; type?: string | null };
}) {
  const body = new FormData();
  body.append('fileName', file.name);
  body.append('file', {
    uri: toReadableFileUri(file.uri),
    name: file.name,
    type: file.type ?? 'application/octet-stream',
  });

  const { attachment } = await apiClient<{ attachment: NoteAttachment }>({
    method: 'POST',
    path: `/api/organizations/${organizationId}/notes/${noteId}/attachments`,
    body,
  });

  return { attachment: coerceDates(attachment) };
}

export async function importBlinkoNotes({
  organizationId,
  apiClient,
  file,
}: {
  organizationId: string;
  apiClient: ApiClient;
  file: { uri: string; name: string; type?: string | null };
}) {
  const isJson = file.name.toLowerCase().endsWith('.json') || file.type?.includes('json') === true;

  if (isJson) {
    const text = await FileSystem.readAsStringAsync(toReadableFileUri(file.uri));
    const { summary } = await apiClient<{ summary: BlinkoImportSummary }>({
      method: 'POST',
      path: `/api/organizations/${organizationId}/notes/import`,
      body: text,
      headers: { 'content-type': 'application/json' },
    });
    return { summary };
  }

  const body = new FormData();
  body.append('file', {
    uri: toReadableFileUri(file.uri),
    name: file.name,
    type: file.type ?? 'application/zip',
  });
  const { summary } = await apiClient<{ summary: BlinkoImportSummary }>({
    method: 'POST',
    path: `/api/organizations/${organizationId}/notes/import`,
    body,
  });

  return { summary };
}

export async function fetchNoteLabels({
  organizationId,
  apiClient,
}: {
  organizationId: string;
  apiClient: ApiClient;
}) {
  const { labels } = await apiClient<{ labels: string[] }>({
    method: 'GET',
    path: `/api/organizations/${organizationId}/notes/labels`,
  });
  return { labels };
}

export async function createNoteLabel({
  organizationId,
  apiClient,
  name,
}: {
  organizationId: string;
  apiClient: ApiClient;
  name: string;
}) {
  const { labels } = await apiClient<{ labels: string[] }>({
    method: 'POST',
    path: `/api/organizations/${organizationId}/notes/labels`,
    body: { name },
  });
  return { labels };
}

export async function duplicateNote({
  organizationId,
  apiClient,
  noteId,
}: {
  organizationId: string;
  apiClient: ApiClient;
  noteId: string;
}) {
  const { note } = await apiClient<{ note: Note }>({
    method: 'POST',
    path: `/api/organizations/${organizationId}/notes/${noteId}/duplicate`,
  });
  return { note: coerceNote(note) };
}

export async function emptyNoteTrash({
  organizationId,
  apiClient,
}: {
  organizationId: string;
  apiClient: ApiClient;
}) {
  return apiClient<{ deleted: number }>({
    method: 'POST',
    path: `/api/organizations/${organizationId}/notes/trash/empty`,
  });
}

export async function linkNoteDocument({
  organizationId,
  apiClient,
  noteId,
  documentId,
}: {
  organizationId: string;
  apiClient: ApiClient;
  noteId: string;
  documentId: string;
}) {
  const { note } = await apiClient<{ note: Note }>({
    method: 'POST',
    path: `/api/organizations/${organizationId}/notes/${noteId}/documents`,
    body: { documentId },
  });

  return { note: coerceNote(note) };
}
