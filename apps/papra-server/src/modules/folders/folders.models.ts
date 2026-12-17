export function folderMoveCreatesCycle({
  folderId,
  nextParentId,
  parentIdByFolderId,
}: {
  folderId: string;
  nextParentId: string | null;
  parentIdByFolderId: ReadonlyMap<string, string | null>;
}) {
  if (nextParentId == null) {
    return false;
  }

  let current: string | null = nextParentId;
  const seen = new Set<string>();

  while (current != null) {
    if (current === folderId || seen.has(current)) {
      return true;
    }

    seen.add(current);
    const parentId = parentIdByFolderId.get(current);
    current = parentId === undefined ? null : parentId;
  }

  return false;
}
