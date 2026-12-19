import type { ApiClient } from '../api/api.client';
import { coerceDates } from '../api/api.models';
import { toReadableFileUri } from '../lib/file/file-uri.models';
import * as FileSystem from 'expo-file-system/legacy';

export type NoteKind = 'blinko' | 'note';
export type NoteFilter = 'all' | 'blinko' | 'note' | 'todo' | 'archived';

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
  background: string;
  content: string;
  isPinned: boolean;
  isArchived: boolean;
  hasOpenTodo: boolean;
  createdAt: Date;
  updatedAt: Date;
  tags: string[];
  attachments: NoteAttachment[];
  documents: NoteDocumentLink[];
};

export type NoteDocumentLink = {
  id: string;
  name: string;
  mimeType: string;
  createdAt: Date;
};

export type NoteAiAction = 'cleanup' | 'summarize' | 'checklist' | 'tags' | 'prompt';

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
    attachments: note.attachments.map((attachment) => coerceDates(attachment)),
    documents: (note.documents ?? []).map((document) => coerceDates(document)),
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
  content,
  kind,
  background,
}: {
  organizationId: string;
  apiClient: ApiClient;
  content: string;
  kind: NoteKind;
  background?: string;
}) {
  const { note } = await apiClient<{ note: Note }>({
    method: 'POST',
    path: `/api/organizations/${organizationId}/notes`,
    body: { content, kind, background },
  });

  return { note: coerceNote(note) };
}

export async function updateNote({
  organizationId,
  apiClient,
  noteId,
  content,
  kind,
  isPinned,
  isArchived,
  background,
}: {
  organizationId: string;
  apiClient: ApiClient;
  noteId: string;
  content?: string;
  kind?: NoteKind;
  isPinned?: boolean;
  isArchived?: boolean;
  background?: string;
}) {
  const { note } = await apiClient<{ note: Note }>({
    method: 'PATCH',
    path: `/api/organizations/${organizationId}/notes/${noteId}`,
    body: {
      ...(content === undefined ? {} : { content }),
      ...(kind === undefined ? {} : { kind }),
      ...(isPinned === undefined ? {} : { isPinned }),
      ...(isArchived === undefined ? {} : { isArchived }),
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

export async function fetchNoteAiStatus({
  organizationId,
  apiClient,
}: {
  organizationId: string;
  apiClient: ApiClient;
}) {
  return apiClient<{
    configured: boolean;
    online: boolean;
    chat: boolean;
    transcription: boolean;
  }>({
    method: 'GET',
    path: `/api/organizations/${organizationId}/notes/ai/status`,
  });
}

export async function assistNote({
  organizationId,
  apiClient,
  action,
  text,
  prompt,
}: {
  organizationId: string;
  apiClient: ApiClient;
  action: NoteAiAction;
  text: string;
  prompt?: string;
}) {
  return apiClient<{ available: boolean; suggestion: string | null }>({
    method: 'POST',
    path: `/api/organizations/${organizationId}/notes/ai`,
    body: { action, text, prompt },
  });
}

export async function transcribeNoteAudio({
  organizationId,
  apiClient,
  file,
}: {
  organizationId: string;
  apiClient: ApiClient;
  file: { uri: string; name: string; type?: string | null };
}) {
  const body = new FormData();
  body.append('file', {
    uri: toReadableFileUri(file.uri),
    name: file.name,
    type: file.type ?? 'audio/m4a',
  });

  return apiClient<{ available: boolean; text: string | null; language: string | null }>({
    method: 'POST',
    path: `/api/organizations/${organizationId}/notes/transcribe`,
    body,
  });
}

export async function findNoteDocuments({
  organizationId,
  apiClient,
  query,
}: {
  organizationId: string;
  apiClient: ApiClient;
  query: string;
}) {
  return apiClient<{
    available: boolean;
    usedAi: boolean;
    documents: NoteDocumentLink[];
  }>({
    method: 'POST',
    path: `/api/organizations/${organizationId}/notes/ai/documents`,
    body: { query },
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
