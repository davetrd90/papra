import { createErrorFactory } from '../shared/errors/errors';

export const createNoteNotFoundError = createErrorFactory({
  message: 'Note not found.',
  code: 'notes.not_found',
  statusCode: 404,
});

export const createNoteAttachmentNotFoundError = createErrorFactory({
  message: 'Note attachment not found.',
  code: 'notes.attachment_not_found',
  statusCode: 404,
});

export const createInvalidBlinkoExportError = createErrorFactory({
  message: 'The Blinko export could not be read.',
  code: 'notes.invalid_blinko_export',
  statusCode: 400,
});
