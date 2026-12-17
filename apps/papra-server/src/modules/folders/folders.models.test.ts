import { describe, expect, test } from 'vitest';
import { folderMoveCreatesCycle } from './folders.models';

const parents = new Map<string, string | null>([
  ['fld_root', null],
  ['fld_child', 'fld_root'],
  ['fld_grandchild', 'fld_child'],
  ['fld_sibling', 'fld_root'],
]);

describe('folderMoveCreatesCycle', () => {
  test('moving a folder to the root or to a sibling is allowed', () => {
    expect(
      folderMoveCreatesCycle({
        folderId: 'fld_child',
        nextParentId: null,
        parentIdByFolderId: parents,
      }),
    ).to.eql(false);

    expect(
      folderMoveCreatesCycle({
        folderId: 'fld_grandchild',
        nextParentId: 'fld_sibling',
        parentIdByFolderId: parents,
      }),
    ).to.eql(false);
  });

  test('moving a folder into itself or a descendant is rejected', () => {
    expect(
      folderMoveCreatesCycle({
        folderId: 'fld_root',
        nextParentId: 'fld_root',
        parentIdByFolderId: parents,
      }),
    ).to.eql(true);

    expect(
      folderMoveCreatesCycle({
        folderId: 'fld_root',
        nextParentId: 'fld_child',
        parentIdByFolderId: parents,
      }),
    ).to.eql(true);

    expect(
      folderMoveCreatesCycle({
        folderId: 'fld_root',
        nextParentId: 'fld_grandchild',
        parentIdByFolderId: parents,
      }),
    ).to.eql(true);
  });
});
