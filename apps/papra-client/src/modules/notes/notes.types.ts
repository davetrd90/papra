export type NoteKind = 'blinko' | 'note';
export type NoteFilter = 'all' | 'notes' | 'archive' | 'archived' | 'trash' | 'blinko' | 'note' | 'todo';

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
