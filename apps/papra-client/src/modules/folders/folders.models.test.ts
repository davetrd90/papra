import { describe, expect, test } from 'vitest';
import {
  breadcrumbFolders,
  childFolders,
  descendantFolderIds,
  folderMoveCreatesCycle,
  normalizeFolderParam,
} from './folders.models';
import type { Folder } from './folders.types';

function folder(partial: Pick<Folder, 'id' | 'name' | 'parentId'>): Folder {
  return {
    organizationId: 'org_1',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    documentCount: 0,
    ...partial,
  };
}

const folders = [
  folder({ id: 'fld_root', name: 'Taxes', parentId: null }),
  folder({ id: 'fld_child', name: '2024', parentId: 'fld_root' }),
  folder({ id: 'fld_grandchild', name: 'Q1', parentId: 'fld_child' }),
  folder({ id: 'fld_sibling', name: 'Receipts', parentId: null }),
];

describe('folder navigation models', () => {
  test('normalizes the folder query to all, root, or a folder id', () => {
    expect(normalizeFolderParam(undefined)).to.eql('all');
    expect(normalizeFolderParam('root')).to.eql('root');
    expect(normalizeFolderParam('fld_aaaaaaaaaaaaaaaaaaaaaaaa')).to.eql(
      'fld_aaaaaaaaaaaaaaaaaaaaaaaa',
    );
    expect(normalizeFolderParam('fld_aaaaaaaaaaaaaaaaaaaaaaAA')).to.eql(
      'fld_aaaaaaaaaaaaaaaaaaaaaaAA',
    );
    expect(normalizeFolderParam('not-a-folder')).to.eql('all');
  });

  test('builds breadcrumbs and direct children', () => {
    expect(
      breadcrumbFolders({ folders, folderId: 'fld_grandchild' }).map((item) => item.name),
    ).to.eql(['Taxes', '2024', 'Q1']);
    expect(childFolders({ folders, parentId: null }).map((item) => item.name)).to.eql([
      'Receipts',
      'Taxes',
    ]);
  });

  test('descendant ids block moving a folder into itself', () => {
    expect([...descendantFolderIds({ folders, folderId: 'fld_root' })]).to.have.members([
      'fld_child',
      'fld_grandchild',
    ]);

    const parents = new Map(folders.map((item) => [item.id, item.parentId]));
    expect(
      folderMoveCreatesCycle({
        folderId: 'fld_root',
        nextParentId: 'fld_grandchild',
        parentIdByFolderId: parents,
      }),
    ).to.eql(true);
    expect(
      folderMoveCreatesCycle({
        folderId: 'fld_grandchild',
        nextParentId: null,
        parentIdByFolderId: parents,
      }),
    ).to.eql(false);
  });
});
