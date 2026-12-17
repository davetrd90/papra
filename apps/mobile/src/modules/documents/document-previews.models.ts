import { joinServerUrl } from '../config/config.models';

export const DOCUMENT_PREVIEW_VARIANTS = ['thumb', 'card', 'preview'] as const;
export type DocumentPreviewVariant = (typeof DOCUMENT_PREVIEW_VARIANTS)[number];

export type DocumentPreviewStatus = 'pending' | 'ready' | 'unsupported' | 'failed';

export type DocumentsLayout = 'grid' | 'list';

export const DEFAULT_DOCUMENTS_LAYOUT: DocumentsLayout = 'grid';

const PREVIEW_BASE_DELAY_MS = 3000;
const PREVIEW_MAX_DELAY_MS = 15_000;

export function isRasterImageMimeType(mimeType: string) {
  return mimeType.startsWith('image/') && mimeType !== 'image/svg+xml';
}

export function isPdfMimeType(mimeType: string) {
  return mimeType === 'application/pdf';
}

export function getDocumentPreviewUrl({
  baseUrl,
  organizationId,
  documentId,
  variant,
}: {
  baseUrl: string;
  organizationId: string;
  documentId: string;
  variant: DocumentPreviewVariant;
}) {
  return joinServerUrl({
    baseUrl,
    path: `/api/organizations/${organizationId}/documents/${documentId}/previews/${variant}`,
  });
}

export function getInitialPreviewPhase({
  mimeType,
  previewStatus,
  localUri,
}: {
  mimeType: string;
  previewStatus?: DocumentPreviewStatus;
  localUri?: string;
}): 'ready' | 'loading' | 'unavailable' {
  if (localUri != null && localUri !== '' && isRasterImageMimeType(mimeType)) {
    return 'ready';
  }

  if (previewStatus === 'unsupported' || previewStatus === 'failed') {
    return 'unavailable';
  }

  return 'loading';
}

export function getPreviewRetryDelayMs({
  attempt,
  retryAfterSeconds,
}: {
  attempt: number;
  retryAfterSeconds?: number;
}) {
  const retryAfterMs = Number.isFinite(retryAfterSeconds)
    ? (retryAfterSeconds as number) * 1000
    : 0;
  const backoffMs = Math.min(PREVIEW_BASE_DELAY_MS * 1.5 ** attempt, PREVIEW_MAX_DELAY_MS);

  return Math.round(Math.max(retryAfterMs, backoffMs));
}

export function previewCacheFileName({
  documentId,
  variant,
  cacheKey,
}: {
  documentId: string;
  variant: string;
  cacheKey: string;
}) {
  const safeKey = cacheKey.replace(/[^a-zA-Z0-9_-]/g, '');

  return `${documentId}-${variant}-${safeKey}.webp`;
}

export function getDocumentTypeIcon(mimeType: string) {
  if (isPdfMimeType(mimeType)) {
    return 'file-pdf-box' as const;
  }

  if (isRasterImageMimeType(mimeType)) {
    return 'file-image' as const;
  }

  if (mimeType.includes('spreadsheet') || mimeType.includes('excel')) {
    return 'file-excel' as const;
  }

  if (mimeType.includes('wordprocessing') || mimeType.includes('msword')) {
    return 'file-word' as const;
  }

  if (mimeType.startsWith('audio/')) {
    return 'file-music' as const;
  }

  if (mimeType.startsWith('video/')) {
    return 'file-video' as const;
  }

  if (mimeType.includes('zip') || mimeType.includes('compressed')) {
    return 'folder-zip' as const;
  }

  return 'file-document-outline' as const;
}

export function getDocumentExtension({ name }: { name: string }) {
  const baseName = name.split(/[/\\]/).pop() ?? name;
  const dotIndex = baseName.lastIndexOf('.');

  if (dotIndex <= 0 || dotIndex === baseName.length - 1) {
    return undefined;
  }

  return baseName.slice(dotIndex + 1);
}
