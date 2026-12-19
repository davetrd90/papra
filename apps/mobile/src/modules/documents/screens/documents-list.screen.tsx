import type { FolderLocation } from '@/modules/folders/folders.models';
import type { ThemeColors } from '@/modules/ui/theme.constants';
import { reflectHeading } from '@/modules/ui/theme.constants';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppTranslations } from '@/modules/i18n/hooks/use-app-translations';
import { useApiClient } from '@/modules/api/providers/api.provider';
import { DocumentsList } from '@/modules/documents/components/documents-list';
import { useDocumentsView } from '@/modules/documents/hooks/use-documents-view';
import { OrganizationPickerButton } from '@/modules/organizations/components/organization-picker-button';
import { OrganizationPickerDrawer } from '@/modules/organizations/components/organization-picker-drawer';
import { useOrganizations } from '@/modules/organizations/organizations.provider';
import { Icon } from '@/modules/ui/components/icon';
import { usePapraTheme } from '@/modules/ui/providers/papra-theme.provider';
import { useThemeColor } from '@/modules/ui/providers/use-theme-color';
import { FolderHeader } from '@/modules/folders/components/folder-header';
import { FolderNameDialog } from '@/modules/folders/components/folder-name-dialog';
import { descendantFolderIds, flattenFolders } from '@/modules/folders/folders.models';
import {
  createFolder,
  deleteFolder,
  fetchOrganizationFolders,
  updateFolder,
} from '@/modules/folders/folders.services';
import { BottomDrawer } from '@/modules/ui/components/bottom-drawer';
import { useAlert } from '@/modules/ui/providers/alert-provider';
import { useDocuments } from '../hooks/use-documents.hook';
import { syncUnsyncedDocuments } from '../documents.sync.services';

export function DocumentsListScreen() {
  const t = useAppTranslations();
  const themeColors = useThemeColor();
  const { themeId } = usePapraTheme();
  const apiClient = useApiClient();
  const { currentOrganizationId, isLoading: isLoadingOrganizations } = useOrganizations();
  const [isDrawerVisible, setIsDrawerVisible] = useState(false);
  const [location, setLocation] = useState<FolderLocation>('all');
  const [nameDialog, setNameDialog] = useState<'create' | 'rename' | undefined>();
  const [isMovingFolder, setIsMovingFolder] = useState(false);
  const queryClient = useQueryClient();
  const { showAlert } = useAlert();
  const foldersQuery = useQuery({
    queryKey: ['organizations', currentOrganizationId, 'folders'],
    queryFn: async () =>
      fetchOrganizationFolders({ organizationId: currentOrganizationId ?? '', apiClient }),
    enabled: currentOrganizationId != null,
  });
  const documentsQuery = useDocuments({ folder: location });
  const { view, setView } = useDocumentsView();
  const folders = foldersQuery.data?.folders ?? [];
  const currentFolder =
    location === 'all' || location === 'root'
      ? undefined
      : folders.find((folder) => folder.id === location);

  useEffect(() => {
    setLocation('all');
  }, [currentOrganizationId]);

  useEffect(() => {
    if (location === 'all' || location === 'root' || foldersQuery.data == null) {
      return;
    }

    if (!foldersQuery.data.folders.some((folder) => folder.id === location)) {
      setLocation('all');
    }
  }, [foldersQuery.data, location]);

  const styles = createStyles({ themeColors });

  const refreshFolders = async () => {
    if (currentOrganizationId == null) {
      return;
    }

    await queryClient.invalidateQueries({
      queryKey: ['organizations', currentOrganizationId],
    });
  };

  const onRefresh = async () => {
    await Promise.all([documentsQuery.refetch(), foldersQuery.refetch()]);
    if (currentOrganizationId != null) {
      void syncUnsyncedDocuments({ organizationId: currentOrganizationId, apiClient });
    }
  };

  const saveFolderName = async (name: string) => {
    if (currentOrganizationId == null) {
      return;
    }

    try {
      if (nameDialog === 'rename' && currentFolder) {
        await updateFolder({
          organizationId: currentOrganizationId,
          folderId: currentFolder.id,
          name,
          apiClient,
        });
      } else {
        await createFolder({
          organizationId: currentOrganizationId,
          name,
          parentId: currentFolder?.id ?? null,
          apiClient,
        });
      }
      setNameDialog(undefined);
      await refreshFolders();
    } catch {
      showAlert({
        title: t.common.error,
        message: nameDialog === 'rename' ? t.folders.updateFailed : t.folders.createFailed,
      });
    }
  };

  const removeCurrentFolder = () => {
    if (!currentFolder || currentOrganizationId == null) {
      return;
    }

    const destination =
      folders.find((folder) => folder.id === currentFolder.parentId)?.name ?? t.folders.root;
    showAlert({
      title: t.folders.deleteTitle,
      message: t.folders.deleteMessage({ name: currentFolder.name, destination }),
      buttons: [
        { text: t.common.cancel, style: 'cancel' },
        {
          text: t.folders.delete,
          style: 'destructive',
          onPress: () => {
            void (async () => {
              try {
                await deleteFolder({
                  organizationId: currentOrganizationId,
                  folderId: currentFolder.id,
                  apiClient,
                });
                setLocation(currentFolder.parentId ?? 'root');
                await refreshFolders();
              } catch {
                showAlert({ title: t.common.error, message: t.folders.deleteFailed });
              }
            })();
          },
        },
      ],
    });
  };

  const blockedMoveIds = currentFolder
    ? new Set([currentFolder.id, ...descendantFolderIds({ folders, folderId: currentFolder.id })])
    : new Set<string>();
  const moveTargets = [
    { id: null as string | null, name: t.folders.root, depth: 0 },
    ...flattenFolders({ folders }).map(({ folder, depth }) => ({
      id: folder.id,
      name: folder.name,
      depth,
    })),
  ];

  if (isLoadingOrganizations) {
    return (
      <View style={[styles.container, styles.centerContent]}>
        <ActivityIndicator size="large" color={themeColors.primary} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.topRow}>
          <OrganizationPickerButton variant="plain" onPress={() => setIsDrawerVisible(true)} />
          <TouchableOpacity
            style={styles.userButton}
            onPress={() => router.navigate('/(app)/(with-organizations)/(tabs)/settings')}
            accessibilityRole="button"
            accessibilityLabel={t.documents.userSettings}
          >
            <Icon name="user" size={20} color={themeColors.foreground} />
          </TouchableOpacity>
        </View>

        <View style={styles.titleRow}>
          <Text style={[styles.title, themeId === 'reflect' && reflectHeading]}>{t.documents.title}</Text>
          <View style={styles.viewToggle}>
            <TouchableOpacity
              style={[styles.viewToggleButton, view === 'grid' && styles.viewToggleButtonActive]}
              onPress={() => setView('grid')}
              accessibilityRole="button"
              accessibilityLabel={t.documents.layout.grid}
              accessibilityState={{ selected: view === 'grid' }}
            >
              <Icon name="grid" size={16} color={themeColors.foreground} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.viewToggleButton, view === 'list' && styles.viewToggleButtonActive]}
              onPress={() => setView('list')}
              accessibilityRole="button"
              accessibilityLabel={t.documents.layout.list}
              accessibilityState={{ selected: view === 'list' }}
            >
              <Icon name="list" size={16} color={themeColors.foreground} />
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity
          style={styles.searchButton}
          onPress={() => router.navigate('/(app)/(with-organizations)/(tabs)/search')}
          accessibilityRole="button"
          accessibilityLabel={t.documents.search.placeholder}
        >
          <Icon name="search" size={18} color={themeColors.mutedForeground} />
          <Text style={styles.searchButtonText}>{t.documents.search.placeholder}</Text>
        </TouchableOpacity>
      </View>

      {documentsQuery.isLoading ? (
        <View style={styles.centerContent}>
          <ActivityIndicator size="large" color={themeColors.primary} />
        </View>
      ) : (
        <DocumentsList
          key={`${currentOrganizationId ?? ''}:${location}`}
          documents={documentsQuery.documents}
          onLoadMore={documentsQuery.loadMore}
          isFetchingNextPage={documentsQuery.isFetchingNextPage}
          isFetchNextPageError={documentsQuery.isFetchNextPageError}
          view={view}
          header={
            <FolderHeader
              folders={folders}
              location={location}
              onSelect={setLocation}
              onCreate={() => setNameDialog('create')}
              onRename={() => setNameDialog('rename')}
              onMove={() => setIsMovingFolder(true)}
              onDelete={removeCurrentFolder}
            />
          }
          emptyState={{
            title: location === 'all' ? t.documents.emptyTitle : t.folders.empty,
            subtitle: location === 'all' ? t.documents.emptySubtitle : undefined,
          }}
          refreshControl={
            <RefreshControl refreshing={documentsQuery.isRefetching} onRefresh={onRefresh} />
          }
        />
      )}

      <OrganizationPickerDrawer
        visible={isDrawerVisible}
        onClose={() => setIsDrawerVisible(false)}
      />
      <FolderNameDialog
        visible={nameDialog != null}
        title={nameDialog === 'rename' ? t.folders.rename : t.folders.newFolder}
        defaultName={nameDialog === 'rename' ? (currentFolder?.name ?? '') : ''}
        onCancel={() => setNameDialog(undefined)}
        onConfirm={(name) => void saveFolderName(name)}
      />
      <BottomDrawer visible={isMovingFolder} onClose={() => setIsMovingFolder(false)}>
        <Text style={styles.moveTitle}>{t.folders.move}</Text>
        {moveTargets.map((target) => (
          <TouchableOpacity
            key={target.id ?? 'root'}
            style={[styles.moveRow, { paddingLeft: 16 + target.depth * 16 }]}
            disabled={target.id != null && blockedMoveIds.has(target.id)}
            onPress={() => {
              if (!currentFolder || currentOrganizationId == null) {
                return;
              }
              void (async () => {
                try {
                  await updateFolder({
                    organizationId: currentOrganizationId,
                    folderId: currentFolder.id,
                    parentId: target.id,
                    apiClient,
                  });
                  setIsMovingFolder(false);
                  await refreshFolders();
                } catch {
                  showAlert({ title: t.common.error, message: t.folders.updateFailed });
                }
              })();
            }}
          >
            <Text
              style={[
                styles.moveText,
                target.id != null && blockedMoveIds.has(target.id) ? styles.moveDisabled : null,
              ]}
            >
              {target.name}
            </Text>
          </TouchableOpacity>
        ))}
      </BottomDrawer>
    </SafeAreaView>
  );
}

function createStyles({ themeColors }: { themeColors: ThemeColors }) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: themeColors.background,
    },
    centerContent: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    header: {
      padding: 16,
      paddingTop: 12,
      gap: 12,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    userButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: themeColors.secondaryBackground,
      borderWidth: 1,
      borderColor: themeColors.border,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    title: {
      fontSize: 28,
      fontWeight: 'bold',
      color: themeColors.foreground,
    },
    viewToggle: {
      flexDirection: 'row',
      borderRadius: 10,
      borderWidth: 1,
      borderColor: themeColors.border,
      backgroundColor: themeColors.secondaryBackground,
      padding: 2,
    },
    viewToggleButton: {
      width: 34,
      height: 30,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    viewToggleButtonActive: {
      backgroundColor: themeColors.muted,
    },
    searchButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      height: 44,
      paddingHorizontal: 12,
      borderWidth: 1,
      borderColor: themeColors.border,
      borderRadius: 8,
      backgroundColor: themeColors.secondaryBackground,
    },
    searchButtonText: {
      fontSize: 16,
      color: themeColors.mutedForeground,
    },
    moveTitle: {
      fontSize: 18,
      fontWeight: '600',
      color: themeColors.foreground,
      paddingHorizontal: 16,
      paddingBottom: 8,
    },
    moveRow: {
      paddingVertical: 12,
      paddingRight: 16,
    },
    moveText: {
      fontSize: 16,
      color: themeColors.foreground,
    },
    moveDisabled: {
      color: themeColors.mutedForeground,
    },
  });
}
