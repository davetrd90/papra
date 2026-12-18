import type { NoteFilter, NoteKind } from '../notes.services';
import type { ThemeColors } from '@/modules/ui/theme.constants';
import { useMutation, useQuery } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApiClient } from '@/modules/api/providers/api.provider';
import { queryClient } from '@/modules/api/providers/query.provider';
import { useAppTranslations } from '@/modules/i18n/hooks/use-app-translations';
import { useOrganizations } from '@/modules/organizations/organizations.provider';
import { Icon } from '@/modules/ui/components/icon';
import { useAlert } from '@/modules/ui/providers/alert-provider';
import { useThemeColor } from '@/modules/ui/providers/use-theme-color';
import {
  createNote,
  deleteNote,
  fetchNotes,
  importBlinkoNotes,
  updateNote,
} from '../notes.services';

const FILTERS: NoteFilter[] = ['all', 'blinko', 'note', 'todo', 'archived'];

export function NotesScreen() {
  const t = useAppTranslations();
  const themeColors = useThemeColor();
  const insets = useSafeAreaInsets();
  const apiClient = useApiClient();
  const { showAlert } = useAlert();
  const { currentOrganizationId } = useOrganizations();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<NoteFilter>('all');
  const [draft, setDraft] = useState('');
  const [kind, setKind] = useState<NoteKind>('blinko');
  const [preview, setPreview] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const styles = createStyles({ themeColors });

  const notesQuery = useQuery({
    queryKey: ['organizations', currentOrganizationId, 'notes', filter, search],
    enabled: currentOrganizationId != null,
    queryFn: async () =>
      fetchNotes({
        organizationId: currentOrganizationId ?? '',
        apiClient,
        search,
        filter,
      }),
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({
      queryKey: ['organizations', currentOrganizationId, 'notes'],
    });
  };

  const saveDraft = useMutation({
    mutationFn: async () => {
      if (currentOrganizationId == null) {
        throw new Error(t.documents.import.noOrganization);
      }
      return createNote({
        organizationId: currentOrganizationId,
        apiClient,
        content: draft,
        kind,
      });
    },
    onSuccess: async () => {
      setDraft('');
      setPreview(false);
      await invalidate();
    },
    onError: (error) => {
      showAlert({
        title: t.common.error,
        message: error instanceof Error ? error.message : t.notes.saveFailed,
      });
    },
  });

  const changeNote = useMutation({
    mutationFn: async (input: {
      noteId: string;
      content?: string;
      isPinned?: boolean;
      isArchived?: boolean;
    }) => {
      if (currentOrganizationId == null) {
        throw new Error(t.documents.import.noOrganization);
      }
      return updateNote({
        organizationId: currentOrganizationId,
        apiClient,
        ...input,
      });
    },
    onSuccess: async () => {
      setEditingId(null);
      await invalidate();
    },
    onError: () => {
      showAlert({ title: t.common.error, message: t.notes.saveFailed });
    },
  });

  const removeNote = async (noteId: string) => {
    if (currentOrganizationId == null) {
      return;
    }
    try {
      await deleteNote({ organizationId: currentOrganizationId, apiClient, noteId });
      await invalidate();
    } catch {
      showAlert({ title: t.notes.deleteTitle, message: t.notes.deleteFailed });
    }
  };

  const importExport = async () => {
    if (currentOrganizationId == null) {
      showAlert({
        title: t.documents.import.noOrganization,
        message: t.documents.import.selectBeforeImport,
      });
      return;
    }

    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/json', 'application/zip', '*/*'],
      copyToCacheDirectory: true,
      multiple: false,
    });

    if (result.canceled || result.assets[0] == null) {
      return;
    }

    const asset = result.assets[0];

    try {
      const { summary } = await importBlinkoNotes({
        organizationId: currentOrganizationId,
        apiClient,
        file: { uri: asset.uri, name: asset.name, type: asset.mimeType },
      });
      await invalidate();
      showAlert({
        title: t.notes.import,
        message: t.notes.importSuccess({ count: summary.imported + summary.updated }),
      });
    } catch {
      showAlert({ title: t.notes.import, message: t.notes.importFailed });
    }
  };

  const filterLabel = (value: NoteFilter) => {
    if (value === 'all') return t.notes.filters.all;
    if (value === 'blinko') return t.notes.filters.quick;
    if (value === 'note') return t.notes.filters.notes;
    if (value === 'todo') return t.notes.filters.todo;
    return t.notes.filters.archived;
  };

  const notes = notesQuery.data?.notes ?? [];

  return (
    <ScrollView
      style={[styles.screen, { paddingTop: insets.top + 12 }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <Text style={styles.title}>{t.notes.title}</Text>
        <Pressable onPress={() => void importExport()} hitSlop={8}>
          <Icon name="download" size={22} color={themeColors.primary} />
        </Pressable>
      </View>

      <TextInput
        style={styles.search}
        value={search}
        onChangeText={setSearch}
        placeholder={t.notes.searchPlaceholder}
        placeholderTextColor={themeColors.mutedForeground}
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filters}
      >
        {FILTERS.map((value) => {
          const selected = filter === value;
          return (
            <Pressable
              key={value}
              onPress={() => setFilter(value)}
              style={[styles.chip, selected && styles.chipSelected]}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                {filterLabel(value)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {filter !== 'archived' ? (
        <View style={styles.composer}>
          <View style={styles.toolbar}>
            <Pressable onPress={() => setDraft((value) => `${value}**`)}>
              <Text style={styles.tool}>B</Text>
            </Pressable>
            <Pressable onPress={() => setDraft((value) => `${value}*`)}>
              <Text style={styles.tool}>I</Text>
            </Pressable>
            <Pressable onPress={() => setDraft((value) => `${value}\n- `)}>
              <Icon name="list" size={18} color={themeColors.foreground} />
            </Pressable>
            <Pressable onPress={() => setDraft((value) => `${value}\n- [ ] `)}>
              <Icon name="check-square" size={18} color={themeColors.foreground} />
            </Pressable>
            <Pressable onPress={() => setPreview((value) => !value)}>
              <Text style={styles.tool}>{preview ? t.notes.write : t.notes.preview}</Text>
            </Pressable>
            <View style={styles.kindSwitch}>
              <Pressable onPress={() => setKind('blinko')}>
                <Text style={[styles.tool, kind === 'blinko' && styles.toolSelected]}>
                  {t.notes.kindQuick}
                </Text>
              </Pressable>
              <Pressable onPress={() => setKind('note')}>
                <Text style={[styles.tool, kind === 'note' && styles.toolSelected]}>
                  {t.notes.kindNote}
                </Text>
              </Pressable>
            </View>
          </View>
          {preview ? (
            <Text style={styles.preview}>
              {draft.length === 0 ? t.notes.composerPlaceholder : draft}
            </Text>
          ) : (
            <TextInput
              style={styles.input}
              multiline
              value={draft}
              onChangeText={setDraft}
              placeholder={t.notes.composerPlaceholder}
              placeholderTextColor={themeColors.mutedForeground}
            />
          )}
          <Pressable
            style={[styles.save, draft.trim().length === 0 && styles.saveDisabled]}
            disabled={draft.trim().length === 0 || saveDraft.isPending}
            onPress={() => saveDraft.mutate()}
          >
            {saveDraft.isPending ? (
              <ActivityIndicator color={themeColors.primaryForeground} />
            ) : (
              <Text style={styles.saveText}>{t.notes.save}</Text>
            )}
          </Pressable>
        </View>
      ) : null}

      {notesQuery.isError ? <Text style={styles.error}>{t.notes.loadFailed}</Text> : null}
      {notesQuery.isLoading ? <ActivityIndicator color={themeColors.primary} /> : null}
      {!notesQuery.isLoading && notes.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>{t.notes.emptyTitle}</Text>
          <Text style={styles.emptyDescription}>{t.notes.emptyDescription}</Text>
        </View>
      ) : null}

      {notes.map((note) => (
        <View key={note.id} style={[styles.card, note.isPinned && styles.cardPinned]}>
          <View style={styles.cardMeta}>
            <Text style={styles.kind}>
              {note.kind === 'blinko' ? t.notes.kindQuick : t.notes.kindNote}
            </Text>
            {note.isPinned ? <Icon name="bookmark" size={14} color={themeColors.primary} /> : null}
          </View>
          {editingId === note.id ? (
            <TextInput
              style={styles.input}
              multiline
              value={editingContent}
              onChangeText={setEditingContent}
            />
          ) : (
            <Text style={styles.cardContent}>{note.content}</Text>
          )}
          <View style={styles.tags}>
            {note.tags.map((tag) => (
              <Text key={tag} style={styles.tag}>
                #{tag}
              </Text>
            ))}
          </View>
          {note.attachments.length > 0 ? (
            <Text style={styles.attachmentCount}>
              {t.notes.addAttachment}:{' '}
              {note.attachments.map((attachment) => attachment.name).join(', ')}
            </Text>
          ) : null}
          <View style={styles.actions}>
            {editingId === note.id ? (
              <>
                <Pressable onPress={() => setEditingId(null)}>
                  <Text style={styles.action}>{t.notes.actions.cancel}</Text>
                </Pressable>
                <Pressable
                  onPress={() => changeNote.mutate({ noteId: note.id, content: editingContent })}
                >
                  <Text style={styles.action}>{t.notes.actions.save}</Text>
                </Pressable>
              </>
            ) : (
              <>
                <Pressable
                  onPress={() => changeNote.mutate({ noteId: note.id, isPinned: !note.isPinned })}
                >
                  <Text style={styles.action}>
                    {note.isPinned ? t.notes.actions.unpin : t.notes.actions.pin}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    changeNote.mutate({ noteId: note.id, isArchived: !note.isArchived })
                  }
                >
                  <Text style={styles.action}>
                    {note.isArchived ? t.notes.actions.unarchive : t.notes.actions.archive}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setEditingId(note.id);
                    setEditingContent(note.content);
                  }}
                >
                  <Text style={styles.action}>{t.notes.actions.edit}</Text>
                </Pressable>
                <Pressable onPress={() => void removeNote(note.id)}>
                  <Text style={styles.action}>{t.notes.actions.delete}</Text>
                </Pressable>
              </>
            )}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

function createStyles({ themeColors }: { themeColors: ThemeColors }) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: themeColors.background },
    content: { paddingHorizontal: 16, paddingBottom: 32, gap: 12 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    title: { fontSize: 32, fontWeight: '700', color: themeColors.foreground },
    search: {
      borderRadius: 16,
      borderWidth: 1,
      borderColor: themeColors.border,
      backgroundColor: themeColors.secondaryBackground,
      color: themeColors.foreground,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 16,
    },
    filters: { gap: 8, paddingVertical: 4 },
    chip: {
      borderRadius: 999,
      borderWidth: 1,
      borderColor: themeColors.border,
      paddingHorizontal: 12,
      paddingVertical: 6,
    },
    chipSelected: { backgroundColor: themeColors.primary, borderColor: themeColors.primary },
    chipText: { color: themeColors.foreground, fontSize: 13 },
    chipTextSelected: { color: themeColors.primaryForeground, fontWeight: '700' },
    composer: {
      borderRadius: 24,
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.16)',
      backgroundColor: themeColors.secondaryBackground,
      padding: 12,
      gap: 8,
    },
    toolbar: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
    tool: { color: themeColors.foreground, fontWeight: '700' },
    toolSelected: { color: themeColors.primary },
    kindSwitch: { marginLeft: 'auto', flexDirection: 'row', gap: 10 },
    input: {
      minHeight: 88,
      color: themeColors.foreground,
      fontSize: 16,
      textAlignVertical: 'top',
    },
    preview: { minHeight: 88, color: themeColors.foreground, fontSize: 16 },
    save: {
      alignSelf: 'flex-end',
      backgroundColor: themeColors.primary,
      borderRadius: 999,
      paddingHorizontal: 16,
      paddingVertical: 8,
    },
    saveDisabled: { opacity: 0.45 },
    saveText: { color: themeColors.primaryForeground, fontWeight: '700' },
    error: { color: themeColors.destructive },
    empty: { paddingVertical: 32, alignItems: 'center', gap: 6 },
    emptyTitle: { color: themeColors.foreground, fontSize: 18, fontWeight: '600' },
    emptyDescription: { color: themeColors.mutedForeground, textAlign: 'center' },
    card: {
      borderRadius: 22,
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.12)',
      backgroundColor: themeColors.secondaryBackground,
      padding: 14,
      gap: 8,
    },
    cardPinned: {
      borderColor: themeColors.primary,
      shadowColor: themeColors.primary,
      shadowOpacity: 0.45,
      shadowRadius: 12,
      elevation: 4,
    },
    cardMeta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    kind: { color: themeColors.primary, fontSize: 12, fontWeight: '700' },
    cardContent: { color: themeColors.foreground, fontSize: 16, lineHeight: 22 },
    tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    tag: { color: themeColors.primary, fontSize: 13 },
    attachmentCount: { color: themeColors.mutedForeground, fontSize: 13 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    action: { color: themeColors.mutedForeground, fontSize: 13, fontWeight: '600' },
  });
}
