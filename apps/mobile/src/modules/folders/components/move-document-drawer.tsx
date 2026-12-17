import type { CoerceDates } from '@/modules/api/api.models';
import type { Document } from '@/modules/documents/documents.types';
import type { ThemeColors } from '@/modules/ui/theme.constants';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { useApiClient } from '@/modules/api/providers/api.provider';
import { useAppTranslations } from '@/modules/i18n/hooks/use-app-translations';
import { childFolders } from '@/modules/folders/folders.models';
import {
  fetchOrganizationFolders,
  moveDocumentsToFolder,
} from '@/modules/folders/folders.services';
import { BottomDrawer } from '@/modules/ui/components/bottom-drawer';
import { Icon } from '@/modules/ui/components/icon';
import { useAlert } from '@/modules/ui/providers/alert-provider';
import { useThemeColor } from '@/modules/ui/providers/use-theme-color';

export function MoveDocumentDrawer({
  visible,
  document,
  onClose,
}: {
  visible: boolean;
  document: CoerceDates<Document> | undefined;
  onClose: () => void;
}) {
  const t = useAppTranslations();
  const themeColors = useThemeColor();
  const styles = createStyles({ themeColors });
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const { showAlert } = useAlert();
  const [isSaving, setIsSaving] = useState(false);
  const foldersQuery = useQuery({
    queryKey: ['organizations', document?.organizationId, 'folders'],
    queryFn: async () =>
      fetchOrganizationFolders({
        organizationId: document?.organizationId ?? '',
        apiClient,
      }),
    enabled: visible && document != null,
  });

  const rows: { id: string | null; name: string; depth: number }[] = [
    { id: null, name: t.folders.root, depth: 0 },
  ];
  const folders = foldersQuery.data?.folders ?? [];
  const walk = (parentId: string | null, depth: number) => {
    for (const folder of childFolders({ folders, parentId })) {
      rows.push({ id: folder.id, name: folder.name, depth });
      walk(folder.id, depth + 1);
    }
  };
  walk(null, 0);

  const moveTo = async (folderId: string | null) => {
    if (!document || isSaving) {
      return;
    }

    setIsSaving(true);
    try {
      await moveDocumentsToFolder({
        organizationId: document.organizationId,
        documentIds: [document.id],
        folderId,
        apiClient,
      });
      await queryClient.invalidateQueries({
        queryKey: ['organizations', document.organizationId],
      });
      onClose();
    } catch {
      showAlert({ title: t.common.error, message: t.folders.moveFailed });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <BottomDrawer visible={visible} onClose={onClose}>
      <Text style={styles.title}>{t.folders.moveDocuments}</Text>
      {foldersQuery.isLoading ? (
        <ActivityIndicator color={themeColors.primary} />
      ) : (
        <ScrollView style={styles.list}>
          {rows.map((row) => (
            <TouchableOpacity
              key={row.id ?? 'root'}
              style={[styles.row, { paddingLeft: 16 + row.depth * 16 }]}
              onPress={() => void moveTo(row.id)}
              disabled={isSaving}
            >
              <Icon
                name={row.id == null ? 'file' : 'folder'}
                size={18}
                color={themeColors.foreground}
              />
              <Text style={styles.rowText}>{row.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
    </BottomDrawer>
  );
}

function createStyles({ themeColors }: { themeColors: ThemeColors }) {
  return StyleSheet.create({
    title: {
      fontSize: 18,
      fontWeight: '600',
      color: themeColors.foreground,
      paddingHorizontal: 20,
      paddingBottom: 8,
    },
    list: {
      maxHeight: 360,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 12,
      paddingRight: 16,
    },
    rowText: {
      flex: 1,
      fontSize: 16,
      color: themeColors.foreground,
    },
  });
}
