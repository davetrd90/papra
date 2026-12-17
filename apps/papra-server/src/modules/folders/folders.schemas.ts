import * as v from 'valibot';
import { documentIdSchema } from '../documents/documents.schemas';
import { createRegexSchema } from '../shared/schemas/string.schemas';
import { FOLDER_NAME_MAX_LENGTH, folderIdRegex } from './folders.constants';

export const folderIdSchema = createRegexSchema(folderIdRegex);

export const folderNameSchema = v.pipe(
  v.string(),
  v.trim(),
  v.minLength(1),
  v.maxLength(FOLDER_NAME_MAX_LENGTH),
);

export const documentFolderFilterSchema = v.union([
  v.literal('all'),
  v.literal('root'),
  folderIdSchema,
]);

export const createFolderBodySchema = v.strictObject({
  name: folderNameSchema,
  parentId: v.optional(v.nullable(folderIdSchema), null),
});

export const updateFolderBodySchema = v.pipe(
  v.strictObject({
    name: v.optional(folderNameSchema),
    parentId: v.optional(v.nullable(folderIdSchema)),
  }),
  v.check(
    (data) => data.name !== undefined || data.parentId !== undefined,
    "At least one of 'name' or 'parentId' must be provided",
  ),
);

export const assignDocumentsFolderBodySchema = v.strictObject({
  documentIds: v.pipe(v.array(documentIdSchema), v.minLength(1), v.maxLength(1000)),
  folderId: v.nullable(folderIdSchema),
});

export const assignDocumentFolderBodySchema = v.strictObject({
  folderId: v.nullable(folderIdSchema),
});
