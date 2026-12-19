import * as v from 'valibot';
import { createRegexSchema } from '../shared/schemas/string.schemas';
import {
  NOTE_BACKGROUNDS,
  NOTE_CONTENT_MAX_LENGTH,
  NOTE_FILTERS,
  NOTE_KINDS,
  noteAttachmentIdRegex,
  noteIdRegex,
} from './notes.constants';

export const noteIdSchema = createRegexSchema(noteIdRegex);
export const noteAttachmentIdSchema = createRegexSchema(noteAttachmentIdRegex);

const noteContentSchema = v.pipe(v.string(), v.maxLength(NOTE_CONTENT_MAX_LENGTH));

export const noteBackgroundSchema = v.picklist(NOTE_BACKGROUNDS);

const noteTitleSchema = v.pipe(v.string(), v.maxLength(300));
const noteTagsSchema = v.pipe(v.array(v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(80))), v.maxLength(30));

export const createNoteBodySchema = v.strictObject({
  title: v.optional(noteTitleSchema, ''),
  content: v.optional(noteContentSchema, ''),
  tags: v.optional(noteTagsSchema),
  kind: v.optional(v.picklist(NOTE_KINDS), 'note'),
  background: v.optional(noteBackgroundSchema, 'default'),
});

export const updateNoteBodySchema = v.pipe(
  v.strictObject({
    title: v.optional(noteTitleSchema),
    content: v.optional(noteContentSchema),
    tags: v.optional(noteTagsSchema),
    kind: v.optional(v.picklist(NOTE_KINDS)),
    isPinned: v.optional(v.boolean()),
    isArchived: v.optional(v.boolean()),
    trashed: v.optional(v.boolean()),
    background: v.optional(noteBackgroundSchema),
  }),
  v.check(
    (data) =>
      data.title !== undefined ||
      data.content !== undefined ||
      data.tags !== undefined ||
      data.kind !== undefined ||
      data.isPinned !== undefined ||
      data.isArchived !== undefined ||
      data.trashed !== undefined ||
      data.background !== undefined,
    'At least one field must be provided',
  ),
);

export const listNotesQuerySchema = v.strictObject({
  search: v.optional(v.string(), ''),
  filter: v.optional(v.picklist(NOTE_FILTERS), 'all'),
  tag: v.optional(v.string(), ''),
});
