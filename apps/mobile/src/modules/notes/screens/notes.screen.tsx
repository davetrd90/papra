import type { NoteBackgroundId } from '../note-backgrounds';
import type { NoteFilter, NoteKind } from '../notes.services';
import { NOTE_BACKGROUNDS, noteSurface } from '../note-backgrounds';
import type { ThemeColors } from '@/modules/ui/theme.constants';
import { reflectHeading } from '@/modules/ui/theme.constants';
import { useMutation, useQuery } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import { useAudioPlayer } from 'expo-audio';
import { router } from 'expo-router';
import * as FileSystem from 'expo-file-system/legacy';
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
import { usePapraTheme } from '@/modules/ui/providers/papra-theme.provider';
import { useThemeColor } from '@/modules/ui/providers/use-theme-color';
import { NoteHelper } from '../components/note-helper';
import {
  createNote,
  deleteNote,
  fetchNotes,
  importBlinkoNotes,
  linkNoteDocument,
  transcribeNoteAudio,
  updateNote,
  uploadNoteAttachment,
} from '../notes.services';

const FILTERS: NoteFilter[] = ['all', 'blinko', 'note', 'todo', 'archived'];

export function NotesScreen() {
  const t = useAppTranslations();
  const themeColors = useThemeColor();
  const { themeId } = usePapraTheme();
  const insets = useSafeAreaInsets();
  const apiClient = useApiClient();
  const player = useAudioPlayer();
  const { showAlert } = useAlert();
  const { currentOrganizationId } = useOrganizations();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<NoteFilter>('all');
  const [draft, setDraft] = useState('');
  const [kind, setKind] = useState<NoteKind>('blinko');
  const [draftBackground, setDraftBackground] = useState<NoteBackgroundId>('default');
  const [preview, setPreview] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const [voiceNotice, setVoiceNotice] = useState('');
  const [helperNoteId, setHelperNoteId] = useState<string | null>(null);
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

  const appendTranscript = (content: string, transcript: string) => {
    const next = transcript.trim();

    if (!next || !currentOrganizationId) {
      return content;
    }

    if (!content.trim() || content.trim() === 'Voice note') {
      return next;
    }

    return `${content.trim()}\n\n${next}`;
  };

  const saveVoiceRecording = async (uri: string) => {
    if (!currentOrganizationId) {
      return;
    }

    setVoiceNotice('');
    const content = draft.trim() || 'Voice note';
    const { note } = await createNote({
      organizationId: currentOrganizationId,
      apiClient,
      content,
      kind,
      background: draftBackground,
    });
    setDraft('');
    await uploadNoteAttachment({
      organizationId: currentOrganizationId,
      apiClient,
      noteId: note.id,
      file: { uri, name: `voice-note-${Date.now()}.m4a`, type: 'audio/m4a' },
    });

    try {
      const transcript = await transcribeNoteAudio({
        organizationId: currentOrganizationId,
        apiClient,
        file: { uri, name: `voice-note-${Date.now()}.m4a`, type: 'audio/m4a' },
      });

      if (transcript.available && transcript.text) {
        await updateNote({
          organizationId: currentOrganizationId,
          apiClient,
          noteId: note.id,
          content: appendTranscript(content, transcript.text),
        });
      } else {
        setVoiceNotice('The recording is saved. The Mac mini is offline, so you can transcribe it later.');
      }
    } catch {
      setVoiceNotice('The recording is saved. The Mac mini is offline, so you can transcribe it later.');
    }

    await invalidate();
  };

  const retryTranscription = async (noteId: string, content: string, uri: string, name: string, type: string) => {
    if (!currentOrganizationId) {
      return;
    }

    try {
      const transcript = await transcribeNoteAudio({
        organizationId: currentOrganizationId,
        apiClient,
        file: { uri, name, type },
      });

      if (!transcript.available || !transcript.text) {
        setVoiceNotice('The Mac mini is still offline. The recording is safe.');
        return;
      }

      await updateNote({
        organizationId: currentOrganizationId,
        apiClient,
        noteId,
        content: appendTranscript(content, transcript.text),
      });
      await invalidate();
    } catch {
      setVoiceNotice('The Mac mini is still offline. The recording is safe.');
    }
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
        background: draftBackground,
      });
    },
    onSuccess: async () => {
      setDraft('');
      setDraftBackground('default');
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
      background?: string;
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
        <Text style={[styles.title, themeId === 'reflect' && reflectHeading]}>{t.notes.title}</Text>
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
        <View style={[styles.composer, surfaceStyle(draftBackground)]}>
          <View style={styles.toolbar}>
            <Pressable onPress={() => setDraft((value) => `${value}**`)}>
              <Text style={[styles.tool, { color: textColor(draftBackground, themeColors.foreground) }]}>B</Text>
            </Pressable>
            <Pressable onPress={() => setDraft((value) => `${value}*`)}>
              <Text style={[styles.tool, { color: textColor(draftBackground, themeColors.foreground) }]}>I</Text>
            </Pressable>
            <Pressable onPress={() => setDraft((value) => `${value}\n- `)}>
              <Icon name="list" size={18} color={textColor(draftBackground, themeColors.foreground)} />
            </Pressable>
            <Pressable onPress={() => setDraft((value) => `${value}\n- [ ] `)}>
              <Icon
                name="check-square"
                size={18}
                color={textColor(draftBackground, themeColors.foreground)}
              />
            </Pressable>
            <Pressable onPress={() => setPreview((value) => !value)}>
              <Text style={[styles.tool, { color: textColor(draftBackground, themeColors.foreground) }]}>
                {preview ? t.notes.write : t.notes.preview}
              </Text>
            </Pressable>
            <View style={styles.kindSwitch}>
              <Pressable onPress={() => setKind('blinko')}>
                <Text style={{ color: textColor(draftBackground, themeColors.foreground), fontWeight: '700' }}>
                  {t.notes.kindQuick}
                </Text>
              </Pressable>
              <Pressable onPress={() => setKind('note')}>
                <Text style={{ color: textColor(draftBackground, themeColors.foreground), fontWeight: '700' }}>
                  {t.notes.kindNote}
                </Text>
              </Pressable>
            </View>
          </View>
          {preview ? (
            <Text
              style={[
                styles.preview,
                { color: textColor(draftBackground, themeColors.foreground) },
              ]}
            >
              {draft.length === 0 ? t.notes.composerPlaceholder : draft}
            </Text>
          ) : (
            <TextInput
              style={[styles.input, { color: textColor(draftBackground, themeColors.foreground) }]}
              multiline
              value={draft}
              onChangeText={setDraft}
              placeholder={t.notes.composerPlaceholder}
              placeholderTextColor={themeColors.mutedForeground}
            />
          )}
          {currentOrganizationId ? (
            <NoteHelper
              organizationId={currentOrganizationId}
              apiClient={apiClient}
              text={draft}
              ink={textColor(draftBackground, themeColors.foreground)}
              muted={themeColors.mutedForeground}
              onApply={setDraft}
              onRecorded={saveVoiceRecording}
              onAttach={async (documentId) => {
                const content = draft.trim() || 'Note';
                const { note } = await createNote({
                  organizationId: currentOrganizationId,
                  apiClient,
                  content,
                  kind,
                  background: draftBackground,
                });
                setDraft('');
                await linkNoteDocument({
                  organizationId: currentOrganizationId,
                  apiClient,
                  noteId: note.id,
                  documentId,
                });
                await invalidate();
              }}
            />
          ) : null}
          {voiceNotice ? (
            <Text style={{ color: textColor(draftBackground, themeColors.foreground) }}>{voiceNotice}</Text>
          ) : null}
          <BackgroundPicker
            value={draftBackground}
            label={t.notes.background.label}
            names={t.notes.background}
            onChange={setDraftBackground}
          />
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
        <View
          key={note.id}
          style={[styles.card, surfaceStyle(note.background), note.isPinned && styles.cardPinned]}
        >
          <PatternOverlay pattern={noteSurface(note.background).pattern} />
          <View style={styles.cardMeta}>
            <Text style={[styles.kind, { color: textColor(note.background, themeColors.primary) }]}>
              {note.kind === 'blinko' ? t.notes.kindQuick : t.notes.kindNote}
            </Text>
            {note.isPinned ? (
              <Icon name="bookmark" size={14} color={textColor(note.background, themeColors.primary)} />
            ) : null}
          </View>
          {editingId === note.id ? (
            <TextInput
              style={styles.input}
              multiline
              value={editingContent}
              onChangeText={setEditingContent}
            />
          ) : (
            <Text
              style={[
                styles.cardContent,
                { color: textColor(note.background, themeColors.foreground) },
              ]}
            >
              {note.content}
            </Text>
          )}
          <View style={styles.tags}>
            {note.tags.map((tag) => (
              <Text key={tag} style={[styles.tag, { color: textColor(note.background, themeColors.foreground) }]}>
                #{tag}
              </Text>
            ))}
          </View>
          {note.attachments.map((attachment) => (
            <View key={attachment.id} style={styles.tags}>
              <Text style={[styles.attachmentCount, { color: textColor(note.background, themeColors.foreground) }]}>
                {attachment.name}
              </Text>
              {attachment.mimeType.startsWith('audio/') ? (
                <>
                  <Pressable
                    onPress={() => {
                      void (async () => {
                        const bytes = await apiClient<ArrayBuffer, 'arrayBuffer'>({
                          path: `/api/organizations/${currentOrganizationId}/notes/${note.id}/attachments/${attachment.id}`,
                          responseType: 'arrayBuffer',
                        });
                        const uri = `${FileSystem.cacheDirectory ?? ''}${attachment.id}.m4a`;
                        await FileSystem.writeAsStringAsync(uri, arrayBufferToBase64(bytes), {
                          encoding: FileSystem.EncodingType.Base64,
                        });
                        player.replace(uri);
                        player.play();
                      })();
                    }}
                  >
                    <Text style={[styles.action, { color: textColor(note.background, themeColors.foreground) }]}>
                      Play
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      void (async () => {
                        const bytes = await apiClient<ArrayBuffer, 'arrayBuffer'>({
                          path: `/api/organizations/${currentOrganizationId}/notes/${note.id}/attachments/${attachment.id}`,
                          responseType: 'arrayBuffer',
                        });
                        const uri = `${FileSystem.cacheDirectory ?? ''}${attachment.id}.m4a`;
                        await FileSystem.writeAsStringAsync(uri, arrayBufferToBase64(bytes), {
                          encoding: FileSystem.EncodingType.Base64,
                        });
                        await retryTranscription(note.id, note.content, uri, attachment.name, attachment.mimeType);
                      })();
                    }}
                  >
                    <Text style={[styles.action, { color: textColor(note.background, themeColors.foreground) }]}>
                      Transcribe
                    </Text>
                  </Pressable>
                </>
              ) : null}
            </View>
          ))}
          {note.documents.map((document) => (
            <Pressable
              key={document.id}
              onPress={() =>
                router.push({
                  pathname: '/(app)/document/view',
                  params: {
                    documentId: document.id,
                    organizationId: currentOrganizationId ?? note.organizationId,
                  },
                })
              }
            >
              <Text style={{ color: textColor(note.background, themeColors.foreground) }}>
                {document.name}
              </Text>
            </Pressable>
          ))}
          {currentOrganizationId ? (
            <Pressable onPress={() => setHelperNoteId((current) => (current === note.id ? null : note.id))}>
              <Text style={[styles.action, { color: textColor(note.background, themeColors.foreground) }]}>Helper</Text>
            </Pressable>
          ) : null}
          {helperNoteId === note.id && currentOrganizationId ? (
            <NoteHelper
              organizationId={currentOrganizationId}
              apiClient={apiClient}
              text={note.content}
              ink={textColor(note.background, themeColors.foreground)}
              muted={themeColors.mutedForeground}
              onApply={(suggestion) => changeNote.mutate({ noteId: note.id, content: suggestion })}
              onRecorded={saveVoiceRecording}
              onAttach={async (documentId) => {
                await linkNoteDocument({
                  organizationId: currentOrganizationId,
                  apiClient,
                  noteId: note.id,
                  documentId,
                });
                await invalidate();
              }}
            />
          ) : null}
          <BackgroundPicker
            value={isNoteBackground(note.background) ? note.background : 'default'}
            label={t.notes.background.label}
            names={t.notes.background}
            onChange={(background) => changeNote.mutate({ noteId: note.id, background })}
          />
          <View style={styles.actions}>
            {editingId === note.id ? (
              <>
                <Pressable onPress={() => setEditingId(null)}>
                  <Text style={[styles.action, { color: textColor(note.background, themeColors.mutedForeground) }]}>
                    {t.notes.actions.cancel}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => changeNote.mutate({ noteId: note.id, content: editingContent })}
                >
                  <Text style={[styles.action, { color: textColor(note.background, themeColors.foreground) }]}>
                    {t.notes.actions.save}
                  </Text>
                </Pressable>
              </>
            ) : (
              <>
                <Pressable
                  onPress={() => changeNote.mutate({ noteId: note.id, isPinned: !note.isPinned })}
                >
                  <Text style={[styles.action, { color: textColor(note.background, themeColors.foreground) }]}>
                    {note.isPinned ? t.notes.actions.unpin : t.notes.actions.pin}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    changeNote.mutate({ noteId: note.id, isArchived: !note.isArchived })
                  }
                >
                  <Text style={[styles.action, { color: textColor(note.background, themeColors.foreground) }]}>
                    {note.isArchived ? t.notes.actions.unarchive : t.notes.actions.archive}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setEditingId(note.id);
                    setEditingContent(note.content);
                  }}
                >
                  <Text style={[styles.action, { color: textColor(note.background, themeColors.foreground) }]}>
                    {t.notes.actions.edit}
                  </Text>
                </Pressable>
                <Pressable onPress={() => void removeNote(note.id)}>
                  <Text style={[styles.action, { color: textColor(note.background, themeColors.foreground) }]}>
                    {t.notes.actions.delete}
                  </Text>
                </Pressable>
              </>
            )}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

function isNoteBackground(value: string | undefined): value is NoteBackgroundId {
  return NOTE_BACKGROUNDS.some((background) => background === value);
}

function surfaceStyle(background: string | undefined) {
  const surface = noteSurface(background);

  if (surface.backgroundColor === undefined) {
    return {};
  }

  return { backgroundColor: surface.backgroundColor };
}

function textColor(background: string | undefined, fallback: string) {
  return noteSurface(background).color ?? fallback;
}

function BackgroundPicker({
  value,
  label,
  names,
  onChange,
}: {
  value: NoteBackgroundId;
  label: string;
  names: Record<NoteBackgroundId, string>;
  onChange: (background: NoteBackgroundId) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={label}>
      <View style={{ flexDirection: 'row', gap: 8, paddingVertical: 4 }}>
        {NOTE_BACKGROUNDS.map((background) => {
          const surface = noteSurface(background);
          const selected = value === background;

          return (
            <Pressable
              key={background}
              accessibilityRole="button"
              accessibilityLabel={names[background]}
              onPress={() => onChange(background)}
              style={{
                width: 28,
                height: 28,
                borderRadius: 14,
                borderWidth: selected ? 3 : 1,
                borderColor: selected ? '#111' : 'rgba(0,0,0,0.2)',
                backgroundColor: surface.backgroundColor ?? '#88888822',
                overflow: 'hidden',
              }}
            >
              <PatternOverlay pattern={surface.pattern} />
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

function PatternOverlay({ pattern }: { pattern?: 'ruled' | 'grid' | 'dots' | 'waves' }) {
  if (pattern === undefined) {
    return null;
  }

  if (pattern === 'ruled' || pattern === 'grid') {
    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {Array.from({ length: 8 }, (_, index) => (
          <View
            key={`h-${index}`}
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: 8 + index * 10,
              height: 1,
              backgroundColor: 'rgba(60,40,20,0.25)',
            }}
          />
        ))}
        {pattern === 'grid'
          ? Array.from({ length: 4 }, (_, index) => (
              <View
                key={`v-${index}`}
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  left: 6 + index * 8,
                  width: 1,
                  backgroundColor: 'rgba(40,70,100,0.25)',
                }}
              />
            ))
          : null}
      </View>
    );
  }

  if (pattern === 'dots') {
    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {Array.from({ length: 12 }, (_, index) => (
          <View
            key={index}
            style={{
              position: 'absolute',
              width: 3,
              height: 3,
              borderRadius: 2,
              backgroundColor: 'rgba(70,58,36,0.45)',
              left: (index % 4) * 7 + 3,
              top: Math.floor(index / 4) * 8 + 4,
            }}
          />
        ))}
      </View>
    );
  }

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View
        style={{
          position: 'absolute',
          left: -8,
          right: -8,
          bottom: -10,
          height: 16,
          borderTopLeftRadius: 20,
          borderTopRightRadius: 20,
          backgroundColor: 'rgba(20,90,80,0.18)',
        }}
      />
    </View>
  );
}

function arrayBufferToBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';

  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }

  return btoa(binary);
}

function createStyles({ themeColors }: { themeColors: ThemeColors }) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: themeColors.background },
    content: { paddingHorizontal: 16, paddingBottom: 128, gap: 12 },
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
      borderColor: themeColors.border,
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
      borderColor: themeColors.border,
      backgroundColor: themeColors.secondaryBackground,
      padding: 14,
      gap: 8,
      overflow: 'hidden',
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
