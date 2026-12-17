import type { DocumentsLayout } from '../document-previews.models';
import { useEffect, useState } from 'react';
import { buildStorageKey } from '@/modules/lib/local-storage/local-storage.models';
import { storage } from '@/modules/lib/local-storage/local-storage.services';
import { DEFAULT_DOCUMENTS_LAYOUT } from '../document-previews.models';

const DOCUMENTS_LAYOUT_KEY = buildStorageKey(['documents', 'layout']);

export function useDocumentsView() {
  const [view, setViewState] = useState<DocumentsLayout>(DEFAULT_DOCUMENTS_LAYOUT);

  useEffect(() => {
    let cancelled = false;

    void storage.getItem(DOCUMENTS_LAYOUT_KEY).then((stored) => {
      if (cancelled) {
        return;
      }

      if (stored === 'grid' || stored === 'list') {
        setViewState(stored);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const setView = (next: DocumentsLayout) => {
    setViewState(next);
    void storage.setItem(DOCUMENTS_LAYOUT_KEY, next);
  };

  return { view, setView };
}
