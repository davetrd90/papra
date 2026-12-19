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

export type NoteLinkDto = {
  id: string;
  url: string;
  title: string;
  description: string;
  imageUrl: string | null;
  siteName: string | null;
  faviconUrl: string | null;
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
  links: NoteLinkDto[];
  background: NoteBackground;
};
