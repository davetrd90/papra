import { createPrefixedIdRegex } from '../shared/random/ids.constants.models';

export const folderIdPrefix = 'fld';
export const folderIdRegex = createPrefixedIdRegex({ prefix: folderIdPrefix });

export const FOLDER_NAME_MAX_LENGTH = 120;
