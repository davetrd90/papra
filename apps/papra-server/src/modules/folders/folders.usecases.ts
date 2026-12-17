import type { FoldersRepository } from './folders.repository';
import { createFolderCycleError, createFolderNotFoundError } from './folders.errors';
import { folderMoveCreatesCycle } from './folders.models';

export async function createOrganizationFolder({
  organizationId,
  name,
  parentId,
  userId,
  foldersRepository,
}: {
  organizationId: string;
  name: string;
  parentId: string | null;
  userId: string;
  foldersRepository: FoldersRepository;
}) {
  if (parentId != null) {
    const { folder: parent } = await foldersRepository.getFolderById({
      folderId: parentId,
      organizationId,
    });

    if (!parent) {
      throw createFolderNotFoundError();
    }
  }

  return foldersRepository.createFolder({
    organizationId,
    name,
    parentId,
    createdBy: userId,
  });
}

export async function updateOrganizationFolder({
  folderId,
  organizationId,
  name,
  parentId,
  foldersRepository,
}: {
  folderId: string;
  organizationId: string;
  name?: string;
  parentId?: string | null;
  foldersRepository: FoldersRepository;
}) {
  const { folder } = await foldersRepository.getFolderById({ folderId, organizationId });

  if (!folder) {
    throw createFolderNotFoundError();
  }

  const nextParentId = parentId === undefined ? folder.parentId : parentId;

  if (nextParentId != null) {
    const { folder: parent } = await foldersRepository.getFolderById({
      folderId: nextParentId,
      organizationId,
    });

    if (!parent) {
      throw createFolderNotFoundError();
    }
  }

  if (nextParentId !== folder.parentId) {
    const { folders } = await foldersRepository.listFolderParentIds({ organizationId });
    const parentIdByFolderId = new Map(folders.map((item) => [item.id, item.parentId]));

    if (
      folderMoveCreatesCycle({
        folderId,
        nextParentId,
        parentIdByFolderId,
      })
    ) {
      throw createFolderCycleError();
    }
  }

  return foldersRepository.updateFolder({
    folderId,
    organizationId,
    name: name ?? folder.name,
    parentId: nextParentId,
  });
}

export async function deleteOrganizationFolder({
  folderId,
  organizationId,
  foldersRepository,
}: {
  folderId: string;
  organizationId: string;
  foldersRepository: FoldersRepository;
}) {
  return foldersRepository.deleteFolder({ folderId, organizationId });
}

export async function assignOrganizationDocumentsToFolder({
  documentIds,
  organizationId,
  folderId,
  foldersRepository,
}: {
  documentIds: string[];
  organizationId: string;
  folderId: string | null;
  foldersRepository: FoldersRepository;
}) {
  if (folderId != null) {
    const { folder } = await foldersRepository.getFolderById({ folderId, organizationId });

    if (!folder) {
      throw createFolderNotFoundError();
    }
  }

  return foldersRepository.assignDocumentsToFolder({
    documentIds,
    organizationId,
    folderId,
  });
}
