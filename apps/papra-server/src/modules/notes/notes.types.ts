import type { Expand } from '@corentinth/chisels';
import type { noteAttachmentsTable, notesTable } from './notes.table';
import type { NoteBackground, NoteKind } from './notes.constants';

export type Note = Expand<typeof notesTable.$inferSelect> & {
  kind: NoteKind;
};

export type NoteAttachment = Expand<typeof noteAttachmentsTable.$inferSelect>;

export type NoteAttachmentDto = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: Date;
};

export type NoteDocumentDto = {
  id: string;
  name: string;
  mimeType: string;
  createdAt: Date;
};

export type NoteDto = {
  id: string;
  organizationId: string;
  kind: NoteKind;
  title: string;
  content: string;
  isPinned: boolean;
  isArchived: boolean;
  deletedAt: Date | null;
  hasOpenTodo: boolean;
  createdBy: string | null;
  createdAt: Date;
  updatedAt: Date;
  tags: string[];
  attachments: NoteAttachmentDto[];
  documents: NoteDocumentDto[];
  background: NoteBackground;
};
