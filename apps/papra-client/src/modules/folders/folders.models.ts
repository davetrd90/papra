import type { Folder, FolderLocation } from './folders.types';

const FOLDER_ID_PATTERN = /^fld_[a-z0-9]{24}$/i;

export function normalizeFolderParam(value: string | undefined): FolderLocation {
  if (value === 'root') {
    return 'root';
  }

  if (value != null && FOLDER_ID_PATTERN.test(value)) {
    return value;
  }

  return 'all';
}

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

export function childFolders({
  folders,
  parentId,
}: {
  folders: Folder[];
  parentId: string | null;
}) {
  return folders
    .filter((folder) => folder.parentId === parentId)
    .toSorted((left, right) =>
      left.name.localeCompare(right.name, undefined, { sensitivity: 'base' }),
    );
}

export function breadcrumbFolders({ folders, folderId }: { folders: Folder[]; folderId: string }) {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const chain: Folder[] = [];
  let current = byId.get(folderId);
  const seen = new Set<string>();

  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    chain.unshift(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }

  return chain;
}

export function descendantFolderIds({
  folders,
  folderId,
}: {
  folders: Folder[];
  folderId: string;
}) {
  const childrenByParent = new Map<string, Folder[]>();

  for (const folder of folders) {
    if (folder.parentId == null) {
      continue;
    }

    const siblings = childrenByParent.get(folder.parentId) ?? [];
    siblings.push(folder);
    childrenByParent.set(folder.parentId, siblings);
  }

  const ids = new Set<string>();
  const stack = [...(childrenByParent.get(folderId) ?? [])];

  while (stack.length > 0) {
    const folder = stack.pop();
    if (!folder || ids.has(folder.id)) {
      continue;
    }

    ids.add(folder.id);
    stack.push(...(childrenByParent.get(folder.id) ?? []));
  }

  return ids;
}
