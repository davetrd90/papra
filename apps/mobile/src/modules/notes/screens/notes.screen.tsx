import type { Note, NoteFilter } from '../notes.services';
import { NOTE_BACKGROUNDS, noteSurface, type NoteBackgroundId } from '../note-backgrounds';
import { useQuery } from '@tanstack/react-query';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  useAudioPlayer,
  useAudioRecorder,
} from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { router } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { KEEP_IMAGE_SOURCES } from '@/assets/note-backgrounds';
import { ZoomableImage } from '@/modules/documents/components/zoomable-image';
import { fetchOrganizationDocuments } from '@/modules/documents/documents.services';
import { useApiClient, useAuthClient } from '@/modules/api/providers/api.provider';
import { configQueryOptions } from '@/modules/config/config.queries';
import { queryClient } from '@/modules/api/providers/query.provider';
import { useOrganizations } from '@/modules/organizations/organizations.provider';
import { useThemeColor } from '@/modules/ui/providers/use-theme-color';
import { readChecklist, writeChecklist, type CheckItem } from '../keep-notes.models';
import {
  createNote,
  createNoteLabel,
  deleteNoteAttachment,
  duplicateNote,
  emptyNoteTrash,
  fetchNoteLabels,
  fetchNotes,
  linkNoteDocument,
  updateNote,
  uploadNoteAttachment,
} from '../notes.services';

const VIEWS: { id: NoteFilter; label: string }[] = [
  { id: 'notes', label: 'Notes' },
  { id: 'archive', label: 'Archive' },
  { id: 'trash', label: 'Trash' },
];

export function NotesScreen() {
  const themeColors = useThemeColor();
  const insets = useSafeAreaInsets();
  const apiClient = useApiClient();
  const { currentOrganizationId } = useOrganizations();
  const [search, setSearch] = useState('');
  const [view, setView] = useState<NoteFilter>('notes');
  const [label, setLabel] = useState('');
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<Note | null>(null);
  const [showLabels, setShowLabels] = useState(false);

  const notesQuery = useQuery({
    queryKey: ['organizations', currentOrganizationId, 'notes', view, search, label],
    enabled: currentOrganizationId != null,
    queryFn: () =>
      fetchNotes({
        organizationId: currentOrganizationId ?? '',
        apiClient,
        search,
        filter: view === 'notes' ? 'all' : view,
        tag: label,
      }),
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['organizations', currentOrganizationId, 'notes'] });
    await queryClient.invalidateQueries({ queryKey: ['organizations', currentOrganizationId, 'note-labels'] });
  };

  const notes = notesQuery.data?.notes ?? [];
  const pinned = view === 'notes' && label.length === 0 ? notes.filter((note) => note.isPinned) : [];
  const others = view === 'notes' && label.length === 0 ? notes.filter((note) => !note.isPinned) : notes;

  const openBlank = async (checklist: boolean) => {
    if (!currentOrganizationId) return;
    const { note } = await createNote({
      organizationId: currentOrganizationId,
      apiClient,
      title: '',
      content: checklist ? '- [ ] ' : ' ',
      kind: 'note',
    });
    setEditing(note);
  };

  const applySelected = async (patch: { isPinned?: boolean; isArchived?: boolean; trashed?: boolean }) => {
    if (!currentOrganizationId) return;
    for (const noteId of selected) {
      await updateNote({ organizationId: currentOrganizationId, apiClient, noteId, ...patch });
    }
    setSelected([]);
    await invalidate();
  };

  return (
    <View style={[styles.screen, { backgroundColor: themeColors.background, paddingTop: insets.top + 8 }]}>
      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder="Search your notes"
        placeholderTextColor={themeColors.mutedForeground}
        style={[styles.search, { color: themeColors.foreground, borderColor: themeColors.border, backgroundColor: themeColors.secondaryBackground }]}
      />
      <View style={styles.row}>
        {VIEWS.map((item) => (
          <Pressable key={item.id} onPress={() => { setView(item.id); setLabel(''); setShowLabels(false); }}>
            <Text style={{ color: view === item.id && !label ? themeColors.primary : themeColors.foreground, fontWeight: '700' }}>{item.label}</Text>
          </Pressable>
        ))}
        <Pressable onPress={() => setShowLabels((value) => !value)}>
          <Text style={{ color: showLabels || label ? themeColors.primary : themeColors.foreground, fontWeight: '700' }}>Labels</Text>
        </Pressable>
        <Pressable onPress={() => setLayout((value) => (value === 'grid' ? 'list' : 'grid'))}>
          <Text style={{ color: themeColors.foreground }}>{layout === 'grid' ? 'List' : 'Grid'}</Text>
        </Pressable>
      </View>
      {showLabels && currentOrganizationId ? (
        <LabelRow
          organizationId={currentOrganizationId}
          onOpen={(name) => { setLabel(name); setView('notes'); setShowLabels(false); }}
        />
      ) : null}
      {view === 'notes' && !label ? (
        <View style={[styles.capture, { borderColor: themeColors.border, backgroundColor: themeColors.secondaryBackground }]}>
          <Pressable style={{ flex: 1 }} onPress={() => void openBlank(false)}>
            <Text style={{ color: themeColors.mutedForeground }}>Take a note...</Text>
          </Pressable>
          <Pressable onPress={() => void openBlank(true)}><Text style={{ color: themeColors.foreground, fontWeight: '700' }}>Checklist</Text></Pressable>
          <Pressable onPress={() => void DocumentPicker.getDocumentAsync({ type: 'image/*' }).then(async (result) => {
            const file = result.assets?.[0];
            if (!file || !currentOrganizationId) return;
            const { note } = await createNote({ organizationId: currentOrganizationId, apiClient, title: '', content: ' ', kind: 'note' });
            await uploadNoteAttachment({ organizationId: currentOrganizationId, apiClient, noteId: note.id, file: { uri: file.uri, name: file.name, type: file.mimeType } });
            setEditing(note);
          })}><Text style={{ color: themeColors.foreground, fontWeight: '700' }}>Image</Text></Pressable>
        </View>
      ) : null}
      {selected.length > 0 ? (
        <View style={styles.row}>
          <Pressable onPress={() => void applySelected({ isPinned: true })}><Text style={[styles.action, { color: themeColors.foreground }]}>Pin</Text></Pressable>
          <Pressable onPress={() => void applySelected({ isArchived: true })}><Text style={[styles.action, { color: themeColors.foreground }]}>Archive</Text></Pressable>
          <Pressable onPress={() => void applySelected({ trashed: true })}><Text style={[styles.action, { color: themeColors.foreground }]}>Trash</Text></Pressable>
        </View>
      ) : null}
      {view === 'trash' && currentOrganizationId ? (
        <Pressable onPress={() => void emptyNoteTrash({ organizationId: currentOrganizationId, apiClient }).then(invalidate)}>
          <Text style={[styles.action, { color: themeColors.foreground }]}>Empty trash</Text>
        </Pressable>
      ) : null}
      <ScrollView contentContainerStyle={{ paddingBottom: 140, gap: 12 }}>
        {pinned.length > 0 ? <Text style={[styles.section, { color: themeColors.mutedForeground }]}>Pinned</Text> : null}
        <NoteCards notes={pinned} layout={layout} selected={selected} onOpen={setEditing} onLongPress={(id) => setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])} />
        {pinned.length > 0 ? <Text style={[styles.section, { color: themeColors.mutedForeground }]}>Others</Text> : null}
        <NoteCards notes={others} layout={layout} selected={selected} onOpen={setEditing} onLongPress={(id) => setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])} />
      </ScrollView>
      {editing && currentOrganizationId ? (
        <NoteEditor
          note={editing}
          organizationId={currentOrganizationId}
          onClose={() => { setEditing(null); void invalidate(); }}
        />
      ) : null}
    </View>
  );
}

function NoteCards({
  notes,
  layout,
  selected,
  onOpen,
  onLongPress,
}: {
  notes: Note[];
  layout: 'grid' | 'list';
  selected: string[];
  onOpen: (note: Note) => void;
  onLongPress: (id: string) => void;
}) {
  const themeColors = useThemeColor();
  return (
    <View style={layout === 'grid' ? styles.grid : styles.list}>
      {notes.map((note) => {
        const parsed = readChecklist(note.content);
        const openItems = parsed.items.filter((item) => !item.checked);
        const checked = parsed.items.filter((item) => item.checked).length;
        const surface = noteSurface(note.background);
        return (
          <Pressable
            key={note.id}
            onPress={() => onOpen(note)}
            onLongPress={() => onLongPress(note.id)}
            style={[
              styles.card,
              layout === 'grid' ? styles.cardGrid : undefined,
              {
                backgroundColor: surface.backgroundColor ?? themeColors.secondaryBackground,
                borderColor: selected.includes(note.id) ? themeColors.primary : themeColors.border,
              },
            ]}
          >
            {note.background.startsWith('kit-') ? (
              <>
                <Image source={KEEP_IMAGE_SOURCES[note.background]} style={StyleSheet.absoluteFill} contentFit="cover" />
                <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.58)' }]} />
              </>
            ) : null}
            {note.isPinned ? <Text style={styles.pin}>📌</Text> : null}
            {note.title ? <Text style={[styles.cardTitle, { color: surface.color ?? themeColors.foreground }]}>{note.title}</Text> : null}
            {parsed.isChecklist ? (
              <View>
                {openItems.slice(0, 5).map((item) => (
                  <Text key={item.text} style={{ color: surface.color ?? themeColors.foreground }}>☐ {item.text}</Text>
                ))}
                {checked > 0 ? <Text style={{ color: surface.color ?? themeColors.mutedForeground }}>{checked} checked items</Text> : null}
              </View>
            ) : (
              <Text numberOfLines={6} style={{ color: surface.color ?? themeColors.foreground }}>{parsed.prose || note.content}</Text>
            )}
            <View style={styles.row}>
              {note.tags.map((tag) => (
                <Text key={tag} style={[styles.chip, { color: surface.color ?? themeColors.foreground }]}>{tag}</Text>
              ))}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

function NoteEditor({
  note,
  organizationId,
  onClose,
}: {
  note: Note;
  organizationId: string;
  onClose: () => void;
}) {
  const themeColors = useThemeColor();
  const apiClient = useApiClient();
  const insets = useSafeAreaInsets();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY ?? RecordingPresets.LOW_QUALITY!);
  const player = useAudioPlayer();
  const authClient = useAuthClient();
  const configQuery = useQuery(configQueryOptions);
  const initial = readChecklist(note.content);
  const [title, setTitle] = useState(note.title);
  const [prose, setProse] = useState(initial.prose);
  const [items, setItems] = useState<(CheckItem & { id: string })[]>(
    initial.isChecklist ? initial.items.map((item) => ({ ...item, id: `${Math.random()}` })) : [],
  );
  const [checklist, setChecklist] = useState(initial.isChecklist);
  const [background, setBackground] = useState(note.background);
  const [pinned, setPinned] = useState(note.isPinned);
  const [tags, setTags] = useState(note.tags);
  const [sheet, setSheet] = useState<'none' | 'add' | 'color' | 'labels' | 'menu' | 'docs'>('none');
  const [photo, setPhoto] = useState<{ uri: string; label: string } | null>(null);
  const [recording, setRecording] = useState(false);
  const [docQuery, setDocQuery] = useState('');
  const [docs, setDocs] = useState<{ id: string; name: string }[]>([]);
  const [labels, setLabels] = useState<string[]>([]);
  const [links, setLinks] = useState(note.links ?? []);
  const [attachments, setAttachments] = useState(note.attachments);
  const [linkInput, setLinkInput] = useState('');
  const [labelName, setLabelName] = useState('');
  const [showChecked, setShowChecked] = useState(false);
  const saveSeq = useRef(0);
  const skipSave = useRef(true);
  const content = checklist ? writeChecklist(prose, items) : prose;
  const surface = noteSurface(background);
  const image = background.startsWith('kit-') ? KEEP_IMAGE_SOURCES[background] : undefined;
  const ink = image ? '#f7f4ec' : (surface.color ?? themeColors.foreground);
  const bar = { color: '#f7f4ec' as const };

  const save = async (extra?: { tags?: string[]; background?: string; isPinned?: boolean; isArchived?: boolean; trashed?: boolean }) => {
    if (!title.trim() && !content.trim() && extra === undefined) {
      return;
    }

    const seq = ++saveSeq.current;
    const saved = await updateNote({
      organizationId,
      apiClient,
      noteId: note.id,
      title,
      content: content.trim() || ' ',
      tags,
      ...extra,
    });

    if (seq === saveSeq.current) {
      setLinks(saved.note.links ?? []);
    }
  };

  useEffect(() => {
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }

    const timer = setTimeout(() => void save(), 700);
    return () => clearTimeout(timer);
  }, [title, prose, items, checklist]);

  const handleClose = async () => {
    await save();
    onClose();
  };

  const upload = async (uri: string, name: string, type: string) => {
    const { attachment } = await uploadNoteAttachment({
      organizationId,
      apiClient,
      noteId: note.id,
      file: { uri, name, type },
    });
    setAttachments((current) => [...current, attachment]);
  };

  const inkText = { color: ink };

  return (
    <Modal visible animationType="slide" onRequestClose={() => void handleClose()}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={{ flex: 1, backgroundColor: surface.backgroundColor ?? themeColors.background, paddingTop: insets.top }}>
      {image ? <Image source={image} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      {image ? <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.58)' }]} pointerEvents="none" /> : null}
      <View style={[styles.row, { backgroundColor: 'rgba(0,0,0,0.55)', marginHorizontal: 12, borderRadius: 20, paddingHorizontal: 12 }]}>
        <Pressable onPress={() => void handleClose()}><Text style={[styles.action, bar]}>Back</Text></Pressable>
        <Pressable onPress={() => { const next = !pinned; setPinned(next); void save({ isPinned: next }); }}><Text style={[styles.action, bar]}>{pinned ? 'Unpin' : 'Pin'}</Text></Pressable>
        <Pressable onPress={() => { void save({ isArchived: !note.isArchived }).then(onClose); }}><Text style={[styles.action, bar]}>{note.isArchived ? 'Unarchive' : 'Archive'}</Text></Pressable>
        <Pressable onPress={() => setSheet('menu')}><Text style={[styles.action, bar]}>⋮</Text></Pressable>
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
        <TextInput value={title} onChangeText={setTitle} placeholder="Title" placeholderTextColor={`${ink}b3`} style={[styles.titleInput, { color: ink }]} />
        <TextInput
          value={prose}
          onChangeText={setProse}
          placeholder="Note"
          placeholderTextColor={`${ink}b3`}
          multiline
          style={{ minHeight: checklist ? 72 : 160, color: ink, fontSize: 16 }}
        />
        {checklist ? (
          <View style={{ gap: 8 }}>
            {items.filter((item) => !item.checked).map((item) => (
              <View key={item.id} style={styles.row}>
                <Pressable onPress={() => setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, checked: true } : entry))}><Text style={inkText}>☐</Text></Pressable>
                <TextInput
                  value={item.text}
                  onChangeText={(text) => setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, text } : entry))}
                  style={{ flex: 1, color: ink }}
                />
              </View>
            ))}
            <Pressable onPress={() => setItems((current) => [...current, { id: `${Date.now()}`, checked: false, text: '' }])}><Text style={[styles.action, inkText]}>+ List item</Text></Pressable>
            <Pressable onPress={() => setShowChecked((value) => !value)}><Text style={[styles.action, inkText]}>{items.filter((item) => item.checked).length} checked items</Text></Pressable>
            {showChecked ? items.filter((item) => item.checked).map((item) => (
              <View key={item.id} style={styles.row}>
                <Pressable onPress={() => setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, checked: false } : entry))}><Text style={inkText}>☑</Text></Pressable>
                <Text style={[inkText, { textDecorationLine: 'line-through' }]}>{item.text}</Text>
              </View>
            )) : null}
            <Pressable onPress={() => { setProse(writeChecklist(prose, items)); setItems([]); setChecklist(false); }}><Text style={[styles.action, inkText]}>Plain text</Text></Pressable>
          </View>
        ) : null}
        {attachments.filter((item) => item.mimeType.startsWith('image/')).map((item) => (
          <View key={item.id} style={styles.row}>
            <Pressable onPress={() => void openNotePhoto({ organizationId, noteId: note.id, attachment: item, baseUrl: configQuery.data?.baseUrl ?? '', cookie: authClient.getCookie(), onOpen: setPhoto })}>
              <Image
                source={{ uri: `${configQuery.data?.baseUrl ?? ''}/api/organizations/${organizationId}/notes/${note.id}/attachments/${item.id}`, headers: { Cookie: authClient.getCookie() } }}
                cachePolicy="disk"
                style={{ width: 72, height: 72, borderRadius: 8 }}
                accessibilityLabel={item.name}
              />
            </Pressable>
            <Pressable onPress={() => void deleteNoteAttachment({ organizationId, apiClient, noteId: note.id, attachmentId: item.id }).then(() => setAttachments((current) => current.filter((entry) => entry.id !== item.id)))}>
              <Text style={[styles.action, inkText]}>Remove</Text>
            </Pressable>
          </View>
        ))}
        {attachments.filter((item) => item.mimeType.startsWith('audio/')).map((item) => (
          <Pressable key={item.id} onPress={() => void openNotePhoto({ organizationId, noteId: note.id, attachment: item, baseUrl: configQuery.data?.baseUrl ?? '', cookie: authClient.getCookie(), onOpen: ({ uri }) => { player.replace({ uri }); player.play(); } })}>
            <Text style={[styles.action, inkText]}>Play {item.name}</Text>
          </Pressable>
        ))}
        {attachments.filter((item) => !item.mimeType.startsWith('image/') && !item.mimeType.startsWith('audio/')).map((item) => (
          <View key={item.id} style={styles.row}>
            <Pressable onPress={() => void openNotePhoto({ organizationId, noteId: note.id, attachment: item, baseUrl: configQuery.data?.baseUrl ?? '', cookie: authClient.getCookie(), onOpen: ({ uri }) => void Linking.openURL(uri) })}>
              <Text style={[styles.action, inkText]}>{item.name}</Text>
            </Pressable>
            <Pressable onPress={() => void deleteNoteAttachment({ organizationId, apiClient, noteId: note.id, attachmentId: item.id }).then(() => setAttachments((current) => current.filter((entry) => entry.id !== item.id)))}>
              <Text style={[styles.action, inkText]}>Remove</Text>
            </Pressable>
          </View>
        ))}
        {links.map((link) => (
          <Pressable key={link.id} onPress={() => void Linking.openURL(link.url)} style={{ borderWidth: 1, borderColor: `${ink}55`, borderRadius: 12, padding: 8 }}>
            <Text style={{ color: ink, fontWeight: '700' }}>{link.title}</Text>
            {link.description ? <Text style={{ color: ink }}>{link.description}</Text> : null}
            <Text style={{ color: `${ink}b3` }}>{link.siteName}</Text>
          </Pressable>
        ))}
        {note.documents.map((document) => (
          <Pressable
            key={document.id}
            onPress={() => router.push({ pathname: '/(app)/document/view', params: { documentId: document.id, organizationId } })}
          >
            <Text style={[styles.action, inkText]}>{document.name}</Text>
          </Pressable>
        ))}
        <Text style={{ color: `${ink}b3`, marginTop: 12 }}>Edited {new Date(note.updatedAt).toLocaleString()}</Text>
      </ScrollView>
      <View style={[styles.row, { paddingBottom: insets.bottom + 12, paddingHorizontal: 16, backgroundColor: 'rgba(0,0,0,0.55)', marginHorizontal: 12, marginBottom: 8, borderRadius: 20 }]}>
        <Pressable onPress={() => setSheet('add')}><Text style={[styles.action, bar]}>+</Text></Pressable>
        <Pressable onPress={() => setSheet('color')}><Text style={[styles.action, bar]}>Palette</Text></Pressable>
        <Pressable onPress={() => { setSheet('labels'); void fetchNoteLabels({ organizationId, apiClient }).then((result) => setLabels(result.labels)); }}><Text style={[styles.action, bar]}>Label</Text></Pressable>
      </View>
      {sheet === 'menu' ? (
        <View style={styles.sheet}>
          <Pressable onPress={() => { void save({ trashed: true }); onClose(); }}><Text style={[styles.action, inkText]}>Move to trash</Text></Pressable>
          {note.deletedAt ? <Pressable onPress={() => { void save({ trashed: false }); onClose(); }}><Text style={[styles.action, inkText]}>Restore</Text></Pressable> : null}
          <Pressable onPress={() => { void save(); void duplicateNote({ organizationId, apiClient, noteId: note.id }); onClose(); }}><Text style={[styles.action, inkText]}>Make a copy</Text></Pressable>
        </View>
      ) : null}
      {sheet === 'color' ? (
        <ScrollView contentContainerStyle={[styles.row, styles.sheet]}>
          {Object.keys(KEEP_IMAGE_SOURCES).map((id) => (
            <Pressable accessibilityLabel={id} key={id} onPress={() => { setBackground(id); void save({ background: id }); setSheet('none'); }} style={{ borderWidth: background === id ? 2 : 0, borderColor: '#fff', borderRadius: 10 }}>
              <Image source={KEEP_IMAGE_SOURCES[id]} style={{ width: 48, height: 48, borderRadius: 8 }} />
            </Pressable>
          ))}
          {NOTE_BACKGROUNDS.map((id) => (
            <Pressable key={id} onPress={() => { setBackground(id); void save({ background: id }); setSheet('none'); }} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: noteSurface(id).backgroundColor ?? themeColors.secondaryBackground, borderWidth: 1 }} />
          ))}
        </ScrollView>
      ) : null}
      {sheet === 'labels' ? (
        <View style={styles.sheet}>
          {labels.map((item) => (
            <Pressable key={item} onPress={() => {
              const next = tags.includes(item) ? tags.filter((tag) => tag !== item) : [...tags, item];
              setTags(next);
              void save({ tags: next });
            }}>
              <Text style={[styles.action, inkText]}>{tags.includes(item) ? '✓ ' : ''}{item}</Text>
            </Pressable>
          ))}
          <TextInput value={labelName} onChangeText={setLabelName} placeholder="New label" placeholderTextColor={`${ink}b3`} style={[inkText, { borderWidth: 1, borderRadius: 12, padding: 8 }]} />
          <Pressable onPress={() => { if (!labelName.trim()) return; void createNoteLabel({ organizationId, apiClient, name: labelName.trim() }).then((result) => { setLabels(result.labels); setLabelName(''); }); }}>
            <Text style={[styles.action, inkText]}>Create label</Text>
          </Pressable>
        </View>
      ) : null}
      {sheet === 'add' ? (
        <View style={styles.sheet}>
          <Pressable onPress={() => void DocumentPicker.getDocumentAsync({ type: 'image/*' }).then(async (result) => {
            const file = result.assets?.[0];
            if (file) await upload(file.uri, file.name, file.mimeType ?? 'image/jpeg');
          })}><Text style={[styles.action, inkText]}>Photo</Text></Pressable>
          <Pressable onPress={() => void DocumentPicker.getDocumentAsync({ type: '*/*' }).then(async (result) => {
            const file = result.assets?.[0];
            if (file) await upload(file.uri, file.name, file.mimeType ?? 'application/octet-stream');
          })}><Text style={[styles.action, inkText]}>PDF or file</Text></Pressable>
          <TextInput value={linkInput} onChangeText={setLinkInput} placeholder="https://..." placeholderTextColor={`${ink}b3`} style={{ color: ink, borderWidth: 1, borderRadius: 12, padding: 8 }} />
          <Pressable onPress={() => { if (linkInput.startsWith('http')) { setProse((value) => `${value}\n${linkInput.trim()}`.trim()); setLinkInput(''); } }}><Text style={[styles.action, inkText]}>Add link</Text></Pressable>
          <Pressable onPress={() => { if (checklist) { setProse(writeChecklist(prose, items)); setItems([]); setChecklist(false); } else { setChecklist(true); if (items.length === 0) setItems([{ id: `${Date.now()}`, checked: false, text: '' }]); } }}><Text style={[styles.action, inkText]}>{checklist ? 'Plain text' : 'Checkboxes'}</Text></Pressable>
          <Pressable onPress={() => void (async () => {
            if (recording) {
              await recorder.stop();
              setRecording(false);
              if (recorder.uri) await upload(recorder.uri, `voice-${Date.now()}.m4a`, 'audio/m4a');
              return;
            }
            const permission = await requestRecordingPermissionsAsync();
            if (!permission.granted) return;
            await recorder.prepareToRecordAsync();
            recorder.record();
            setRecording(true);
          })()}><Text style={[styles.action, inkText]}>{recording ? 'Stop voice memo' : 'Voice memo'}</Text></Pressable>
          <Pressable onPress={() => setSheet('docs')}><Text style={[styles.action, inkText]}>Attach Keepsake document</Text></Pressable>
        </View>
      ) : null}
      {sheet === 'docs' ? (
        <View style={styles.sheet}>
          <TextInput value={docQuery} onChangeText={setDocQuery} placeholder="Search documents" placeholderTextColor={themeColors.mutedForeground} style={{ color: themeColors.foreground }} />
          <Pressable onPress={() => void fetchOrganizationDocuments({ organizationId, apiClient, pageIndex: 0, pageSize: 12, searchQuery: docQuery }).then((result) => setDocs(result.documents.map((document) => ({ id: document.id, name: document.name }))))}>
            <Text style={[styles.action, inkText]}>Search</Text>
          </Pressable>
          {docs.map((document) => (
            <Pressable key={document.id} onPress={() => void linkNoteDocument({ organizationId, apiClient, noteId: note.id, documentId: document.id }).then(() => setSheet('none'))}>
              <Text style={[styles.action, inkText]}>{document.name}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <Modal visible={photo != null} animationType="fade" onRequestClose={() => setPhoto(null)}>
        <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#000', paddingTop: insets.top }}>
          <Pressable onPress={() => setPhoto(null)} style={{ padding: 16 }}><Text style={{ color: '#fff' }}>Close</Text></Pressable>
          {photo ? <ZoomableImage uri={photo.uri} label={photo.label} /> : null}
        </GestureHandlerRootView>
      </Modal>
    </View>
    </KeyboardAvoidingView>
    </Modal>
  );
}

async function openNotePhoto({
  organizationId,
  noteId,
  attachment,
  baseUrl,
  cookie,
  onOpen,
}: {
  organizationId: string;
  noteId: string;
  attachment: { id: string; name: string };
  baseUrl: string;
  cookie: string;
  onOpen: (photo: { uri: string; label: string }) => void;
}) {
  const uri = `${FileSystem.cacheDirectory ?? ''}${attachment.id}`;
  const existing = await FileSystem.getInfoAsync(uri);

  if (!existing.exists) {
    await FileSystem.downloadAsync(
      `${baseUrl}/api/organizations/${organizationId}/notes/${noteId}/attachments/${attachment.id}`,
      uri,
      { headers: { Cookie: cookie } },
    );
  }

  onOpen({ uri, label: attachment.name });
}

function LabelRow({ organizationId, onOpen }: { organizationId: string; onOpen: (name: string) => void }) {
  const apiClient = useApiClient();
  const labelsQuery = useQuery({
    queryKey: ['organizations', organizationId, 'note-labels'],
    queryFn: () => fetchNoteLabels({ organizationId, apiClient }),
  });
  return (
    <ScrollView horizontal contentContainerStyle={{ gap: 12, paddingVertical: 8 }}>
      {(labelsQuery.data?.labels ?? []).map((item) => (
        <Pressable key={item} onPress={() => onOpen(item)}><Text>{item}</Text></Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 16, gap: 10 },
  search: { borderWidth: 1, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center' },
  capture: { borderWidth: 1, borderRadius: 16, padding: 14, flexDirection: 'row', gap: 12, alignItems: 'center' },
  section: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  list: { gap: 10 },
  card: { borderWidth: 1, borderRadius: 16, padding: 12, gap: 6, overflow: 'hidden' },
  cardGrid: { width: '48%' },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  pin: { position: 'absolute', right: 8, top: 8 },
  chip: { fontSize: 12, opacity: 0.8 },
  action: { fontWeight: '700', paddingVertical: 6 },
  editor: { ...StyleSheet.absoluteFillObject, zIndex: 20 },
  titleInput: { fontSize: 28, fontWeight: '600', marginBottom: 8 },
  sheet: { margin: 12, padding: 16, gap: 8, borderWidth: 1, borderRadius: 16, maxHeight: 280, backgroundColor: 'rgba(22,22,22,0.92)' },
});
