import { createPrefixedIdRegex } from '../shared/random/ids.constants.models';

export const noteIdPrefix = 'nte';
export const noteIdRegex = createPrefixedIdRegex({ prefix: noteIdPrefix });

export const noteAttachmentIdPrefix = 'nat';
export const noteAttachmentIdRegex = createPrefixedIdRegex({ prefix: noteAttachmentIdPrefix });

export const noteTagIdPrefix = 'ntg';
export const noteLabelIdPrefix = 'nbl';
export const noteDocumentIdPrefix = 'ndl';

export const NOTE_KINDS = ['blinko', 'note'] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

export const NOTE_FILTERS = ['all', 'notes', 'blinko', 'note', 'todo', 'archive', 'archived', 'trash'] as const;
export type NoteFilter = (typeof NOTE_FILTERS)[number];

export const NOTE_CONTENT_MAX_LENGTH = 100_000;
export const NOTE_ATTACHMENT_MAX_BYTES = 26_214_400;
export const NOTE_LIST_LIMIT = 200;

export const BLINKO_IMPORT_SOURCE = 'blinko';

export const NOTE_BACKGROUNDS = [
  'default',
  'coral',
  'amber',
  'sage',
  'sky',
  'lilac',
  'rose',
  'stone',
  'ink',
  'ruled',
  'grid',
  'dots',
  'waves',
] as const;
export type NoteBackground = (typeof NOTE_BACKGROUNDS)[number];
export const DEFAULT_NOTE_BACKGROUND: NoteBackground = 'default';
