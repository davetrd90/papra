import { createErrorFactory } from '../shared/errors/errors';

export const createFolderNotFoundError = createErrorFactory({
  message: 'Folder not found.',
  code: 'folders.not_found',
  statusCode: 404,
});

export const createFolderCycleError = createErrorFactory({
  message: 'A folder cannot be moved into itself or one of its subfolders.',
  code: 'folders.cycle',
  statusCode: 400,
});
