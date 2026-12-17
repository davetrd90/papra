import { describe, expect, test } from 'vitest';
import {
  getDocumentExtension,
  getDocumentPreviewUrl,
  getDocumentTypeIcon,
  getInitialPreviewPhase,
  getPreviewRetryDelayMs,
  previewCacheFileName,
} from './document-previews.models';

describe('document previews', () => {
  test('builds an authenticated preview url for a small variant', () => {
    expect(
      getDocumentPreviewUrl({
        baseUrl: 'https://papra.davetrd.party/',
        organizationId: 'org_1',
        documentId: 'doc_1',
        variant: 'card',
      }),
    ).toBe('https://papra.davetrd.party/api/organizations/org_1/documents/doc_1/previews/card');
  });

  test('a local photo is ready immediately and unsupported types never retry', () => {
    expect(
      getInitialPreviewPhase({
        mimeType: 'image/jpeg',
        localUri: 'file:///screenshot.jpg',
      }),
    ).toBe('ready');
    expect(
      getInitialPreviewPhase({
        mimeType: 'image/svg+xml',
        previewStatus: 'unsupported',
      }),
    ).toBe('unavailable');
    expect(getInitialPreviewPhase({ mimeType: 'application/pdf', previewStatus: 'pending' })).toBe(
      'loading',
    );
  });

  test('retry delay honors Retry-After and then backs off', () => {
    expect(getPreviewRetryDelayMs({ attempt: 0, retryAfterSeconds: 3 })).toBe(3000);
    expect(getPreviewRetryDelayMs({ attempt: 4 })).toBe(15_000);
  });

  test('cache file names stay filesystem-safe', () => {
    expect(
      previewCacheFileName({
        documentId: 'doc_1',
        variant: 'thumb',
        cacheKey: '2026-01-01T00:00:00.000Z',
      }),
    ).toBe('doc_1-thumb-2026-01-01T000000000Z.webp');
  });

  test('file type icons and extensions distinguish photos, pdfs, and other files', () => {
    expect(getDocumentTypeIcon('application/pdf')).toBe('file-pdf-box');
    expect(getDocumentTypeIcon('image/jpeg')).toBe('file-image');
    expect(getDocumentTypeIcon('text/plain')).toBe('file-document-outline');
    expect(getDocumentExtension({ name: 'Receipt.PDF' })).toBe('PDF');
    expect(getDocumentExtension({ name: 'notes' })).toBeUndefined();
  });
});
