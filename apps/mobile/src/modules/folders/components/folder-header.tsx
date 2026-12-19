import type { ThemeColors } from '@/modules/ui/theme.constants';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAppTranslations } from '@/modules/i18n/hooks/use-app-translations';
import { breadcrumbFolders, childFolders } from '@/modules/folders/folders.models';
import type { Folder, FolderLocation } from '@/modules/folders/folders.models';
import { Icon } from '@/modules/ui/components/icon';
import { useThemeColor } from '@/modules/ui/providers/use-theme-color';

export function FolderHeader({
  folders,
  location,
  onSelect,
  onCreate,
  onRename,
  onMove,
  onDelete,
}: {
  folders: Folder[];
  location: FolderLocation;
  onSelect: (location: FolderLocation) => void;
  onCreate: () => void;
  onRename: () => void;
  onMove: () => void;
  onDelete: () => void;
}) {
  const t = useAppTranslations();
  const themeColors = useThemeColor();
  const styles = createStyles({ themeColors });
  const current =
    location === 'all' || location === 'root'
      ? undefined
      : folders.find((folder) => folder.id === location);
  const crumbs = current ? breadcrumbFolders({ folders, folderId: current.id }) : [];
  const cards = childFolders({ folders, parentId: current?.id ?? null });

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.crumbs}
      >
        {current ? (
          <TouchableOpacity
            onPress={() => onSelect(current.parentId ?? 'root')}
            accessibilityLabel={t.folders.back}
          >
            <Icon name="arrow-left" size={18} color={themeColors.foreground} />
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity onPress={() => onSelect('all')}>
          <Text style={[styles.crumb, location === 'all' && styles.crumbActive]}>
            {t.folders.all}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => onSelect('root')}>
          <Text style={[styles.crumb, location === 'root' && styles.crumbActive]}>
            {t.folders.root}
          </Text>
        </TouchableOpacity>
        {crumbs.map((crumb) => (
          <TouchableOpacity key={crumb.id} onPress={() => onSelect(crumb.id)} style={{ minHeight: 40, justifyContent: 'center' }}>
            <Text style={[styles.crumb, location === crumb.id && styles.crumbActive]}>
              {' / '}{crumb.name}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={styles.actions}>
        <TouchableOpacity style={styles.action} onPress={onCreate}>
          <Icon name="plus" size={16} color={themeColors.foreground} />
          <Text style={styles.actionText}>
            {current ? t.folders.newSubfolder : t.folders.newFolder}
          </Text>
        </TouchableOpacity>
        {current ? (
          <>
            <TouchableOpacity style={styles.action} onPress={onRename}>
              <Text style={styles.actionText}>{t.folders.rename}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.action} onPress={onMove}>
              <Text style={styles.actionText}>{t.folders.move}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.action} onPress={onDelete}>
              <Text style={[styles.actionText, styles.danger]}>{t.folders.delete}</Text>
            </TouchableOpacity>
          </>
        ) : null}
      </View>

      {cards.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.cards}
        >
          {cards.map((folder) => (
            <TouchableOpacity
              key={folder.id}
              style={styles.card}
              onPress={() => onSelect(folder.id)}
            >
              <Icon name="folder" size={18} color={themeColors.primary} />
              <Text style={styles.cardName} numberOfLines={1}>
                {folder.name}
              </Text>
              <Text style={styles.cardCount}>
                {t.folders.documentCount({ count: folder.documentCount })}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

function createStyles({ themeColors }: { themeColors: ThemeColors }) {
  return StyleSheet.create({
    container: {
      gap: 10,
      paddingBottom: 8,
    },
    crumbs: {
      alignItems: 'center',
      gap: 8,
      paddingLeft: 16,
      paddingRight: 28,
    },
    crumb: {
      color: themeColors.mutedForeground,
      fontSize: 14,
    },
    crumbActive: {
      color: themeColors.foreground,
      fontWeight: '600',
    },
    actions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      paddingHorizontal: 16,
    },
    action: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderWidth: 1,
      borderColor: themeColors.border,
      borderRadius: 999,
      paddingHorizontal: 12,
      minHeight: 40,
      paddingVertical: 10,
    },
    actionText: {
      color: themeColors.foreground,
      fontSize: 13,
    },
    danger: {
      color: themeColors.destructive,
    },
    cards: {
      gap: 8,
      paddingHorizontal: 16,
    },
    card: {
      width: 148,
      borderWidth: 1,
      borderColor: themeColors.border,
      borderRadius: 12,
      padding: 12,
      gap: 4,
      backgroundColor: themeColors.secondaryBackground,
    },
    cardName: {
      color: themeColors.foreground,
      fontWeight: '600',
    },
    cardCount: {
      color: themeColors.mutedForeground,
      fontSize: 12,
    },
  });
}
