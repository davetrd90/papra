import { describe, expect, test } from 'vitest';
import { breadcrumbFolders, childFolders, descendantFolderIds } from './folders.models';
import type { Folder } from './folders.models';

function folder(partial: Pick<Folder, 'id' | 'name' | 'parentId'>): Folder {
  return {
    organizationId: 'org_1',
    documentCount: 0,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    ...partial,
  };
}

describe('mobile folder models', () => {
  const folders = [
    folder({ id: 'taxes', name: 'Taxes', parentId: null }),
    folder({ id: 'year', name: '2024', parentId: 'taxes' }),
    folder({ id: 'receipts', name: 'Receipts', parentId: null }),
  ];

  test('breadcrumbs walk from the current folder back to the root', () => {
    expect(breadcrumbFolders({ folders, folderId: 'year' }).map((item) => item.name)).toEqual([
      'Taxes',
      '2024',
    ]);
    expect(childFolders({ folders, parentId: null }).map((item) => item.name)).toEqual([
      'Receipts',
      'Taxes',
    ]);
    expect([...descendantFolderIds({ folders, folderId: 'taxes' })]).toEqual(['year']);
  });
});
