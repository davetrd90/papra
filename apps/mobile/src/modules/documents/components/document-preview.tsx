import type { CoerceDates } from '@/modules/api/api.models';
import type { ThemeColors } from '@/modules/ui/theme.constants';
import type { Document } from '../documents.types';
import type { DocumentPreviewVariant } from '../document-previews.models';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as FileSystem from 'expo-file-system/legacy';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useAuthClient } from '@/modules/api/providers/api.provider';
import { configQueryOptions } from '@/modules/config/config.queries';
import { useThemeColor } from '@/modules/ui/providers/use-theme-color';
import {
  getDocumentExtension,
  getDocumentPreviewUrl,
  getDocumentTypeIcon,
  getInitialPreviewPhase,
  getPreviewRetryDelayMs,
  isPdfMimeType,
  isRasterImageMimeType,
  previewCacheFileName,
} from '../document-previews.models';

const PREVIEW_ATTEMPTS = 8;

let activeDownloads = 0;
const downloadQueue: Array<() => void> = [];

async function acquireDownloadSlot() {
  if (activeDownloads < 4) {
    activeDownloads += 1;
    return;
  }

  await new Promise<void>((resolve) => {
    downloadQueue.push(() => {
      activeDownloads += 1;
      resolve();
    });
  });
}

function releaseDownloadSlot() {
  activeDownloads = Math.max(0, activeDownloads - 1);
  const next = downloadQueue.shift();
  next?.();
}

async function sleep(ms: number, signal: AbortSignal) {
  await new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timeout);
      reject(signal.reason);
    };
    const timeout = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

type PreviewVisual =
  | { phase: 'loading' }
  | { phase: 'ready'; uri: string }
  | { phase: 'unavailable' };

export function DocumentPreview({
  document,
  variant,
}: {
  document: CoerceDates<Document>;
  variant: DocumentPreviewVariant;
}) {
  const themeColors = useThemeColor();
  const styles = createStyles({ themeColors });
  const visual = useDocumentPreview({ document, variant });
  const extension = getDocumentExtension({ name: document.name });
  const showPhoto = visual.phase === 'ready' && isRasterImageMimeType(document.mimeType);
  const showPage = visual.phase === 'ready' && !showPhoto;

  return (
    <View style={styles.frame}>
      {visual.phase === 'loading' && (
        <ActivityIndicator color={themeColors.primary} accessibilityLabel="Loading preview" />
      )}

      {showPhoto && (
        <Image
          source={{ uri: visual.uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="memory-disk"
          recyclingKey={`${document.id}-${variant}`}
          accessibilityLabel={document.name}
        />
      )}

      {showPage && (
        <View style={variant === 'thumb' ? styles.paperThumb : styles.paper}>
          <Image
            source={{ uri: visual.uri }}
            style={styles.paperImage}
            contentFit="cover"
            contentPosition="top"
            cachePolicy="memory-disk"
            recyclingKey={`${document.id}-${variant}`}
            accessibilityLabel={document.name}
          />
        </View>
      )}

      {visual.phase === 'unavailable' && (
        <View style={styles.fallback}>
          <MaterialCommunityIcons
            name={getDocumentTypeIcon(document.mimeType)}
            size={variant === 'thumb' ? 22 : 36}
            color={themeColors.primary}
          />
          {variant !== 'thumb' && extension != null && (
            <Text style={styles.extension}>{extension.toUpperCase()}</Text>
          )}
        </View>
      )}

      {variant !== 'thumb' && isPdfMimeType(document.mimeType) && visual.phase === 'ready' && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>PDF</Text>
        </View>
      )}
    </View>
  );
}

function useDocumentPreview({
  document,
  variant,
}: {
  document: CoerceDates<Document>;
  variant: DocumentPreviewVariant;
}): PreviewVisual {
  const authClient = useAuthClient();
  const { data: apiServerConfig } = useQuery(configQueryOptions);
  const [visual, setVisual] = useState<PreviewVisual>(() =>
    getInitialPreviewPhase(document) === 'ready' && document.localUri != null
      ? { phase: 'ready', uri: document.localUri }
      : { phase: getInitialPreviewPhase(document) === 'unavailable' ? 'unavailable' : 'loading' },
  );

  useEffect(() => {
    const phase = getInitialPreviewPhase(document);

    if (phase === 'ready' && document.localUri != null) {
      setVisual({ phase: 'ready', uri: document.localUri });
      return;
    }

    if (phase === 'unavailable') {
      setVisual({ phase: 'unavailable' });
      return;
    }

    if (apiServerConfig == null) {
      return;
    }

    const controller = new AbortController();
    const url = getDocumentPreviewUrl({
      baseUrl: apiServerConfig.baseUrl,
      organizationId: document.organizationId,
      documentId: document.id,
      variant,
    });
    const headers = {
      ...apiServerConfig.customHeaders,
      Cookie: authClient.getCookie(),
    };
    const destination = `${FileSystem.cacheDirectory}previews/${previewCacheFileName({
      documentId: document.id,
      variant,
      cacheKey:
        document.updatedAt instanceof Date
          ? document.updatedAt.toISOString()
          : String(document.updatedAt),
    })}`;

    async function load() {
      await acquireDownloadSlot();

      try {
        const info = await FileSystem.getInfoAsync(destination);

        if (info.exists && !controller.signal.aborted) {
          setVisual({ phase: 'ready', uri: destination });
          return;
        }

        await FileSystem.makeDirectoryAsync(`${FileSystem.cacheDirectory}previews`, {
          intermediates: true,
        });

        for (let attempt = 0; attempt < PREVIEW_ATTEMPTS; attempt += 1) {
          if (controller.signal.aborted) {
            return;
          }

          const result = await FileSystem.downloadAsync(url, destination, { headers });

          if (result.status === 200) {
            if (!controller.signal.aborted) {
              setVisual({ phase: 'ready', uri: result.uri });
            }
            return;
          }

          await FileSystem.deleteAsync(destination, { idempotent: true }).catch(() => undefined);

          if (result.status < 500) {
            if (!controller.signal.aborted) {
              setVisual({ phase: 'unavailable' });
            }
            return;
          }

          const retryAfter = Number.parseInt(
            result.headers['Retry-After'] ?? result.headers['retry-after'] ?? '',
            10,
          );

          await sleep(
            getPreviewRetryDelayMs({
              attempt,
              retryAfterSeconds: Number.isNaN(retryAfter) ? undefined : retryAfter,
            }),
            controller.signal,
          );
        }

        if (!controller.signal.aborted) {
          setVisual({ phase: 'unavailable' });
        }
      } catch {
        if (!controller.signal.aborted) {
          setVisual({ phase: 'unavailable' });
        }
      } finally {
        releaseDownloadSlot();
      }
    }

    void load();

    return () => {
      controller.abort();
    };
  }, [
    apiServerConfig,
    authClient,
    document.id,
    document.localUri,
    document.mimeType,
    document.organizationId,
    document.previewStatus,
    document.updatedAt,
    variant,
  ]);

  return visual;
}

function createStyles({ themeColors }: { themeColors: ThemeColors }) {
  return StyleSheet.create({
    frame: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      backgroundColor: themeColors.muted,
    },
    paperThumb: {
      position: 'absolute',
      top: 3,
      right: 4,
      bottom: 0,
      left: 4,
      overflow: 'hidden',
      borderTopLeftRadius: 2,
      borderTopRightRadius: 2,
      backgroundColor: '#ffffff',
    },
    paper: {
      position: 'absolute',
      top: 10,
      right: 12,
      bottom: 0,
      left: 12,
      overflow: 'hidden',
      borderTopLeftRadius: 3,
      borderTopRightRadius: 3,
      backgroundColor: '#ffffff',
    },
    paperImage: {
      width: '100%',
      height: '100%',
    },
    fallback: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    extension: {
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 0.6,
      color: themeColors.mutedForeground,
    },
    badge: {
      position: 'absolute',
      left: 8,
      bottom: 8,
      borderRadius: 4,
      paddingHorizontal: 6,
      paddingVertical: 2,
      backgroundColor: 'rgba(28, 26, 22, 0.72)',
    },
    badgeText: {
      color: '#ffffff',
      fontSize: 10,
      fontWeight: '700',
      letterSpacing: 0.4,
    },
  });
}
