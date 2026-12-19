import type { ComponentProps, ReactNode } from 'react';
import type { Document } from '../documents.types';
import type { DocumentsLayout } from '../document-previews.models';
import type { CoerceDates } from '@/modules/api/api.models';
import type { ThemeColors } from '@/modules/ui/theme.constants';
import { formatBytes } from '@corentinth/chisels';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { DocumentActionSheet } from '@/modules/documents/components/document-action-sheet';
import { DocumentPreview } from '@/modules/documents/components/document-preview';
import { getDocumentExtension } from '@/modules/documents/document-previews.models';
import { useAppTranslations } from '@/modules/i18n/hooks/use-app-translations';
import { useFormatters } from '@/modules/i18n/hooks/use-formatters';
import { Tag } from '@/modules/tags/components/tag';
import { Icon } from '@/modules/ui/components/icon';
import { useThemeColor } from '@/modules/ui/providers/use-theme-color';

const maxVisibleTags = 3;

type DocumentsListProps = {
  documents: CoerceDates<Document>[];
  onLoadMore?: () => void;
  isFetchingNextPage?: boolean;
  isFetchNextPageError?: boolean;
  emptyState: {
    title: string;
    subtitle?: string;
  };
  view?: DocumentsLayout;
  header?: ReactNode;
  refreshControl?: ComponentProps<typeof FlatList>['refreshControl'];
  keyboardShouldPersistTaps?: ComponentProps<typeof FlatList>['keyboardShouldPersistTaps'];
};

export function DocumentsList({
  documents,
  onLoadMore,
  isFetchingNextPage = false,
  isFetchNextPageError = false,
  emptyState,
  view = 'grid',
  header,
  refreshControl,
  keyboardShouldPersistTaps,
}: DocumentsListProps) {
  const t = useAppTranslations();
  const { formatDate } = useFormatters();
  const themeColors = useThemeColor();
  const [onDocumentActionSheet, setOnDocumentActionSheet] = useState<
    CoerceDates<Document> | undefined
  >(undefined);

  const styles = createStyles({ themeColors });
  const { width: windowWidth } = useWindowDimensions();
  const cardWidth = (windowWidth - 12 * 2 - 12) / 2;

  const openDocument = (item: CoerceDates<Document>) => {
    router.push({
      pathname: '/(app)/document/view',
      params: {
        documentId: item.id,
        organizationId: item.organizationId,
      },
    });
  };

  return (
    <>
      {onDocumentActionSheet && (
        <DocumentActionSheet
          visible={true}
          document={onDocumentActionSheet}
          onClose={() => setOnDocumentActionSheet(undefined)}
        />
      )}
      <FlatList
        key={view}
        data={documents}
        ListHeaderComponent={header == null ? undefined : <View>{header}</View>}
        keyExtractor={(item) => item.id}
        numColumns={view === 'grid' ? 2 : 1}
        columnWrapperStyle={view === 'grid' ? styles.gridRow : undefined}
        renderItem={({ item }) =>
          view === 'grid' ? (
            <TouchableOpacity
              style={[styles.gridCard, { width: cardWidth }]}
              onPress={() => openDocument(item)}
              accessibilityRole="button"
              accessibilityLabel={item.name}
            >
              <View style={styles.gridPreview}>
                <DocumentPreview document={item} variant="card" />
              </View>
              <View style={styles.gridBody}>
                <Text style={styles.gridTitle} numberOfLines={2}>
                  {item.name}
                </Text>
                <Text style={styles.gridMeta} numberOfLines={1}>
                  {[
                    getDocumentExtension({ name: item.name })?.toUpperCase(),
                    formatBytes({ bytes: item.originalSize, base: 1000 }),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.gridMoreButton}
                onPress={() => setOnDocumentActionSheet(item)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel={t.documents.moreActions}
              >
                <Icon name="more-horizontal" size={18} color="#ffffff" />
              </TouchableOpacity>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity onPress={() => openDocument(item)} accessibilityRole="button">
              <View style={styles.documentCard}>
                <View style={styles.listThumb}>
                  <DocumentPreview document={item} variant="thumb" />
                </View>
                <View style={styles.documentContent}>
                  <Text style={styles.documentTitle} numberOfLines={1} ellipsizeMode="tail">
                    {item.name}
                  </Text>
                  <View style={styles.documentMeta}>
                    <Text style={styles.metaText}>{formatBytes({ bytes: item.originalSize, base: 1000 })}</Text>
                    <Text style={styles.metaSplitter}>-</Text>
                    <Text style={styles.metaText}>{formatDate(item.createdAt)}</Text>
                    {item.localUri !== undefined && (
                      <View
                        style={[
                          styles.unsyncedBadge,
                          { backgroundColor: `${themeColors.primary}20` },
                        ]}
                      >
                        <Icon name="upload" size={12} color={themeColors.primary} />
                      </View>
                    )}
                  </View>
                  {item.tags.length > 0 && (
                    <View style={styles.tagsContainer}>
                      {item.tags.slice(0, maxVisibleTags).map((tag) => (
                        <Tag key={tag.id} name={tag.name} color={tag.color} />
                      ))}
                      {item.tags.length > maxVisibleTags && (
                        <Tag name={`+${item.tags.length - maxVisibleTags}`} />
                      )}
                    </View>
                  )}
                </View>
                <TouchableOpacity
                  style={styles.moreButton}
                  onPress={(e) => {
                    e.stopPropagation();
                    setOnDocumentActionSheet(item);
                  }}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Icon name="more-vertical" size={20} color={themeColors.mutedForeground} />
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          )
        }
        onEndReached={isFetchNextPageError ? undefined : onLoadMore}
        onEndReachedThreshold={0.5}
        ListFooterComponent={
          isFetchingNextPage ? (
            <View style={styles.footer}>
              <ActivityIndicator
                color={themeColors.primary}
                accessibilityLabel={t.documents.loadingMore}
              />
            </View>
          ) : isFetchNextPageError ? (
            <View style={styles.footer}>
              <Text style={styles.emptySubtext}>{t.documents.loadMoreFailed}</Text>
              <TouchableOpacity
                onPress={onLoadMore}
                accessibilityRole="button"
                style={styles.retryButton}
              >
                <Text style={styles.retryText}>{t.common.retry}</Text>
              </TouchableOpacity>
            </View>
          ) : null
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>{emptyState.title}</Text>
            {emptyState.subtitle !== undefined && (
              <Text style={styles.emptySubtext}>{emptyState.subtitle}</Text>
            )}
          </View>
        }
        contentContainerStyle={
          documents.length === 0
            ? styles.emptyList
            : view === 'grid'
              ? styles.gridList
              : styles.listContent
        }
        refreshControl={refreshControl}
        keyboardShouldPersistTaps={keyboardShouldPersistTaps}
      />
    </>
  );
}

function createStyles({ themeColors }: { themeColors: ThemeColors }) {
  return StyleSheet.create({
    footer: {
      padding: 16,
      alignItems: 'center',
      gap: 8,
    },
    retryButton: {
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    retryText: {
      color: themeColors.primary,
      fontSize: 16,
      fontWeight: '600',
    },
    emptyList: {
      flex: 1,
    },
    emptyContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      paddingVertical: 60,
    },
    emptyText: {
      fontSize: 18,
      fontWeight: '600',
      color: themeColors.foreground,
      marginBottom: 8,
    },
    emptySubtext: {
      fontSize: 14,
      color: themeColors.mutedForeground,
    },
    gridList: {
      paddingHorizontal: 12,
      paddingTop: 4,
      paddingBottom: 140,
      gap: 12,
    },
    listContent: {
      paddingBottom: 140,
    },
    gridRow: {
      gap: 12,
    },
    gridCard: {
      borderRadius: 14,
      overflow: 'hidden',
      backgroundColor: themeColors.secondaryBackground,
      borderWidth: 1,
      borderColor: themeColors.border,
    },
    gridPreview: {
      height: 168,
      backgroundColor: themeColors.muted,
    },
    gridBody: {
      paddingHorizontal: 12,
      paddingTop: 10,
      paddingBottom: 12,
      gap: 4,
    },
    gridTitle: {
      fontSize: 14,
      fontWeight: '600',
      lineHeight: 18,
      color: themeColors.foreground,
      paddingRight: 18,
    },
    gridMeta: {
      fontSize: 12,
      color: themeColors.mutedForeground,
    },
    gridMoreButton: {
      position: 'absolute',
      top: 8,
      right: 8,
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(18, 18, 18, 0.78)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.9)',
    },
    listThumb: {
      width: 40,
      height: 52,
      borderRadius: 6,
      overflow: 'hidden',
      marginRight: 12,
      backgroundColor: themeColors.muted,
    },
    documentCard: {
      padding: 16,
      borderBottomWidth: 1,
      borderColor: themeColors.border,
      flexDirection: 'row',
      alignItems: 'center',
    },
    documentContent: {
      flex: 1,
      marginRight: 8,
    },
    documentTitle: {
      fontSize: 16,
      fontWeight: '600',
      color: themeColors.foreground,
    },
    moreButton: {
      padding: 8,
    },
    documentMeta: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 4,
    },
    metaText: {
      fontSize: 13,
      color: themeColors.mutedForeground,
    },
    metaSplitter: {
      fontSize: 13,
      color: themeColors.mutedForeground,
    },
    tagsContainer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 6,
    },
    unsyncedBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 12,
    },
  });
}
