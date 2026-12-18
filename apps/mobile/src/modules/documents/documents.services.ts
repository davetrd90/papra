import type { ApiClient } from '../api/api.client';
import type { CoerceDates, LocalDocument } from '../api/api.models';
import type { AuthClient } from '../auth/auth.client';
import type { Document } from './documents.types';
import * as FileSystem from 'expo-file-system/legacy';
import { coerceDates } from '../api/api.models';
import { joinServerUrl } from '../config/config.models';
import { configLocalStorage } from '../config/config.local-storage';
import { buildUploadFileDescriptor, fileUriHasUnsafeCharacters } from '../lib/file/file-uri.models';
import { getExtension } from '../lib/path/path.models';

export function getFormData(pojo: Record<string, string | FormDataValue | Blob>): FormData {
  const formData = new FormData();
  Object.entries(pojo).forEach(([key, value]) => formData.append(key, value));

  return formData;
}

async function stageUploadUri({ uri, name }: { uri: string; name: string }) {
  if (!fileUriHasUnsafeCharacters(uri)) {
    return uri;
  }

  const extension = getExtension(name)?.replace(/[^a-z0-9]/gi, '');
  const uploadsDirectory = `${FileSystem.cacheDirectory}uploads/`;
  const destination = `${uploadsDirectory}${createUploadId()}${extension ? `.${extension}` : ''}`;
  const from = buildUploadFileDescriptor({ uri, name }).uri;

  await FileSystem.makeDirectoryAsync(uploadsDirectory, { intermediates: true });

  try {
    await FileSystem.copyAsync({ from, to: destination });
    return destination;
  } catch {
    return from;
  }
}

function createUploadId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function uploadDocument({
  file,
  organizationId,
  apiClient,
}: {
  file: LocalDocument;
  organizationId: string;
  apiClient: ApiClient;
}) {
  const uploadUri = await stageUploadUri({ uri: file.uri, name: file.name });
  // fileName is sent before the file part so the server stores the original name,
  // including spaces and #, even if the multipart filename is rewritten.
  const { document } = await apiClient<{ document: Document }>({
    method: 'POST',
    path: `/api/organizations/${organizationId}/documents`,
    body: getFormData({
      fileName: file.name,
      file: {
        ...buildUploadFileDescriptor({
          uri: uploadUri,
          name: file.name,
          type: file.type,
        }),
      },
    }),
  });

  return {
    document: coerceDates(document),
  };
}

export async function fetchOrganizationDocuments({
  organizationId,
  pageIndex,
  pageSize,
  searchQuery,
  sortField,
  sortOrder,
  folder,

  apiClient,
}: {
  organizationId: string;
  pageIndex: number;
  pageSize: number;
  searchQuery?: string;
  sortField?: 'createdAt' | 'updatedAt' | 'name' | 'documentDate';
  sortOrder?: 'asc' | 'desc';
  folder?: string;

  apiClient: ApiClient;
}) {
  const { documents, documentsCount } = await apiClient<{
    documents: Document[];
    documentsCount: number;
  }>({
    method: 'GET',
    path: `/api/organizations/${organizationId}/documents`,
    query: {
      searchQuery,
      pageIndex,
      pageSize,
      sortField,
      sortOrder,
      ...(folder && folder !== 'all' ? { folder } : {}),
    },
  });

  return {
    documentsCount,
    documents: documents.map(coerceDates),
  };
}

export async function fetchDocument({
  organizationId,
  documentId,
  apiClient,
}: {
  organizationId: string;
  documentId: string;
  apiClient: ApiClient;
}) {
  const { document } = await apiClient<{ document: Document }>({
    method: 'GET',
    path: `/api/organizations/${organizationId}/documents/${documentId}`,
  });
  return {
    document: coerceDates(document),
  };
}

export async function deleteDocument({
  organizationId,
  documentId,
  apiClient,
}: {
  organizationId: string;
  documentId: string;
  apiClient: ApiClient;
}) {
  await apiClient({
    method: 'DELETE',
    path: `/api/organizations/${organizationId}/documents/${documentId}`,
  });
}

export async function renameDocument({
  organizationId,
  documentId,
  name,
  apiClient,
}: {
  organizationId: string;
  documentId: string;
  name: string;
  apiClient: ApiClient;
}) {
  await apiClient({
    method: 'PATCH',
    path: `/api/organizations/${organizationId}/documents/${documentId}`,
    body: { name },
  });
}

export async function fetchDocumentFile({
  document,
  organizationId,
  authClient,
}: {
  document: CoerceDates<Document>;
  organizationId: string;
  authClient: AuthClient;
}) {
  const apiServerConfig = await configLocalStorage.getApiServerConfig();

  if (apiServerConfig == null) {
    throw new Error('Server configuration not found');
  }

  const { baseUrl, customHeaders } = apiServerConfig;
  const cookies = authClient.getCookie();
  const uri = joinServerUrl({
    baseUrl,
    path: `/api/organizations/${organizationId}/documents/${document.id}/file`,
  });
  const headers = {
    ...customHeaders,
    'Cookie': cookies,
    'Content-Type': document.mimeType,
  };
  // Keep the cache path free of #, ?, and spaces. Those characters are URI
  // fragments or queries, so React Native cannot open the original file name.
  const extension = getExtension(document.name)?.replace(/[^a-z0-9]/gi, '');
  const documentsDirectory = `${FileSystem.cacheDirectory}documents/`;
  await FileSystem.makeDirectoryAsync(documentsDirectory, { intermediates: true });
  const fileUri = `${documentsDirectory}${document.id}${extension ? `.${extension}` : ''}`;

  // Download the file with authentication headers
  const downloadResult = await FileSystem.downloadAsync(uri, fileUri, {
    headers,
  });

  if (downloadResult.status === 200) {
    return downloadResult.uri;
  } else {
    throw new Error(`Download failed with status: ${downloadResult.status}`);
  }
}
