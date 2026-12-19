export type NoteKind = 'blinko' | 'note';
export type NoteFilter = 'all' | 'blinko' | 'note' | 'todo' | 'archived';

export type NoteAttachment = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: Date;
};

export type NoteDocumentLink = {
  id: string;
  name: string;
  mimeType: string;
  createdAt: Date;
};

export type NoteAiAction = 'cleanup' | 'summarize' | 'checklist' | 'tags' | 'prompt';

export type NoteAiStatus = {
  configured: boolean;
  online: boolean;
  chat: boolean;
  transcription: boolean;
  model: string;
  whisperModel: string;
  models: string[];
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
  createdBy: string | null;
  createdAt: Date;
  updatedAt: Date;
  tags: string[];
  attachments: NoteAttachment[];
  documents: NoteDocumentLink[];
};

export type BlinkoImportSummary = {
  imported: number;
  updated: number;
  skippedRecycle: number;
  attachmentsStored: number;
  attachmentsMissing: number;
};
