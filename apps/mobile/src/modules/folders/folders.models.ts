export type Folder = {
  id: string;
  name: string;
  parentId: string | null;
  organizationId: string;
  documentCount: number;
  createdAt: Date;
  updatedAt: Date;
};

export type FolderLocation = string;

export function childFolders({
  folders,
  parentId,
}: {
  folders: Folder[];
  parentId: string | null;
}) {
  return folders
    .filter((folder) => folder.parentId === parentId)
    .sort((left, right) => left.name.localeCompare(right.name));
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

export function flattenFolders({ folders }: { folders: Folder[] }) {
  const rows: { folder: Folder; depth: number }[] = [];

  const walk = (parentId: string | null, depth: number) => {
    for (const folder of childFolders({ folders, parentId })) {
      rows.push({ folder, depth });
      walk(folder.id, depth + 1);
    }
  };

  walk(null, 0);
  return rows;
}

export function descendantFolderIds({
  folders,
  folderId,
}: {
  folders: Folder[];
  folderId: string;
}) {
  const ids = new Set<string>();
  const stack = folders.filter((folder) => folder.parentId === folderId);

  while (stack.length > 0) {
    const folder = stack.pop();
    if (!folder || ids.has(folder.id)) {
      continue;
    }

    ids.add(folder.id);
    stack.push(...folders.filter((item) => item.parentId === folder.id));
  }

  return ids;
}
