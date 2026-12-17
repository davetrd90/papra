import type { ApiClient } from '../api/api.client';
import type { Folder } from './folders.models';
import { coerceDates } from '../api/api.models';

export async function fetchOrganizationFolders({
  organizationId,
  apiClient,
}: {
  organizationId: string;
  apiClient: ApiClient;
}) {
  const { folders } = await apiClient<{ folders: Folder[] }>({
    path: `/api/organizations/${organizationId}/folders`,
  });

  return { folders: folders.map(coerceDates) };
}

export async function createFolder({
  organizationId,
  name,
  parentId,
  apiClient,
}: {
  organizationId: string;
  name: string;
  parentId: string | null;
  apiClient: ApiClient;
}) {
  const { folder } = await apiClient<{ folder: Folder }>({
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
  apiClient,
}: {
  organizationId: string;
  folderId: string;
  name?: string;
  parentId?: string | null;
  apiClient: ApiClient;
}) {
  const { folder } = await apiClient<{ folder: Folder }>({
    method: 'PATCH',
    path: `/api/organizations/${organizationId}/folders/${folderId}`,
    body: { name, parentId },
  });

  return { folder: coerceDates(folder) };
}

export async function deleteFolder({
  organizationId,
  folderId,
  apiClient,
}: {
  organizationId: string;
  folderId: string;
  apiClient: ApiClient;
}) {
  await apiClient({
    method: 'DELETE',
    path: `/api/organizations/${organizationId}/folders/${folderId}`,
  });
}

export async function moveDocumentsToFolder({
  organizationId,
  documentIds,
  folderId,
  apiClient,
}: {
  organizationId: string;
  documentIds: string[];
  folderId: string | null;
  apiClient: ApiClient;
}) {
  if (documentIds.length === 1 && documentIds[0]) {
    await apiClient({
      method: 'PUT',
      path: `/api/organizations/${organizationId}/documents/${documentIds[0]}/folder`,
      body: { folderId },
    });
    return;
  }

  await apiClient({
    method: 'POST',
    path: `/api/organizations/${organizationId}/documents/batch/folder`,
    body: { documentIds, folderId },
  });
}
