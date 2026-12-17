import type { AsDto } from '../shared/http/http-client.types';
import type { Folder } from './folders.types';
import { apiClient } from '../shared/http/api-client';
import { coerceDates } from '../shared/http/http-client.models';

export async function fetchOrganizationFolders({ organizationId }: { organizationId: string }) {
  const { folders } = await apiClient<{ folders: AsDto<Folder>[] }>({
    method: 'GET',
    path: `/api/organizations/${organizationId}/folders`,
  });

  return { folders: folders.map(coerceDates) };
}

export async function createFolder({
  organizationId,
  name,
  parentId,
}: {
  organizationId: string;
  name: string;
  parentId: string | null;
}) {
  const { folder } = await apiClient<{ folder: AsDto<Folder> }>({
    method: 'POST',
    path: `/api/organizations/${organizationId}/folders`,
    body: { name, parentId },
  });

  return { folder: coerceDates(folder) };
}

export async function updateFolder({
  organizationId,
  folderId,
  name,
  parentId,
}: {
  organizationId: string;
  folderId: string;
  name?: string;
  parentId?: string | null;
}) {
  const { folder } = await apiClient<{ folder: AsDto<Folder> }>({
    method: 'PATCH',
    path: `/api/organizations/${organizationId}/folders/${folderId}`,
    body: { name, parentId },
  });

  return { folder: coerceDates(folder) };
}

export async function deleteFolder({
  organizationId,
  folderId,
}: {
  organizationId: string;
  folderId: string;
}) {
  await apiClient({
    method: 'DELETE',
    path: `/api/organizations/${organizationId}/folders/${folderId}`,
  });
}

export async function moveDocumentToFolder({
  organizationId,
  documentId,
  folderId,
}: {
  organizationId: string;
  documentId: string;
  folderId: string | null;
}) {
  await apiClient({
    method: 'PUT',
    path: `/api/organizations/${organizationId}/documents/${documentId}/folder`,
    body: { folderId },
  });
}

export async function moveDocumentsToFolder({
  organizationId,
  documentIds,
  folderId,
}: {
  organizationId: string;
  documentIds: string[];
  folderId: string | null;
}) {
  if (documentIds.length === 1) {
    const [documentId] = documentIds;
    if (documentId) {
      await moveDocumentToFolder({ organizationId, documentId, folderId });
    }
    return;
  }

  await apiClient({
    method: 'POST',
    path: `/api/organizations/${organizationId}/documents/batch/folder`,
    body: { documentIds, folderId },
  });
}
