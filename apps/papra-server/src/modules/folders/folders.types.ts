import type { Expand } from '@corentinth/chisels';
import type { foldersTable } from './folders.table';

export type Folder = Expand<typeof foldersTable.$inferSelect>;
