import type { Component, JSX } from 'solid-js';
import type { Note, NoteFilter, NoteKind } from '../notes.types';
import { A, useParams } from '@solidjs/router';
import { useMutation, useQuery } from '@tanstack/solid-query';
import { createSignal, For, Show } from 'solid-js';
import { useI18n } from '@/modules/i18n/i18n.provider';
import { useConfirmModal } from '@/modules/shared/confirm';
import { queryClient } from '@/modules/shared/query/query-client';
import { useDebounce } from '@/modules/shared/utils/timing';
import { Button } from '@/modules/ui/components/button';
import { EmptyState } from '@/modules/ui/components/empty';
import { createToast } from '@/modules/ui/components/sonner';
import { TextField, TextFieldRoot } from '@/modules/ui/components/textfield';
import { NoteAssistant } from '../components/note-assistant.component';
import { NoteBackgroundPicker } from '../components/note-background-picker.component';
import { NoteMarkdown } from '../components/note-markdown.component';
import type { NoteBackgroundId } from '../note-backgrounds';
import { NOTE_BACKGROUND_STYLES } from '../note-backgrounds';
import { toggleMarkdownTask } from '../notes-markdown.models';
import {
  createNote,
  deleteNote,
  deleteNoteAttachment,
  fetchNotes,
  importBlinkoNotes,
  linkNoteDocument,
  noteAttachmentUrl,
  transcribeNoteAudio,
  updateNote,
  uploadNoteAttachment,
} from '../notes.services';

const FILTERS: NoteFilter[] = ['all', 'blinko', 'note', 'todo', 'archived'];

function noteSurfaceStyle(background: NoteBackgroundId): JSX.CSSProperties {
  const surface = NOTE_BACKGROUND_STYLES[background] ?? NOTE_BACKGROUND_STYLES.default;

  return {
    'background-color': surface.backgroundColor,
    'color': surface.color,
    'background-image': surface.backgroundImage,
    'background-size': surface.backgroundSize,
  };
}

export const NotesPage: Component = () => {
  const params = useParams();
  const { t, formatRelativeTime } = useI18n();
  const { confirm } = useConfirmModal();
  const [getSearch, setSearch] = createSignal('');
  const debouncedSearch = useDebounce(getSearch, 250);
  const [getFilter, setFilter] = createSignal<NoteFilter>('all');
  const [getTag, setTag] = createSignal('');
  const [getDraft, setDraft] = createSignal('');
  const [getKind, setKind] = createSignal<NoteKind>('blinko');
  const [getDraftBackground, setDraftBackground] = createSignal<NoteBackgroundId>('default');
  const [getPreview, setPreview] = createSignal(false);
  const [getEditingId, setEditingId] = createSignal<string>();
  const [getEditingContent, setEditingContent] = createSignal('');
  const [getRecording, setRecording] = createSignal(false);
  const [getVoiceNotice, setVoiceNotice] = createSignal('');
  const [getAssistantNoteId, setAssistantNoteId] = createSignal<string>();
  let mediaRecorder: MediaRecorder | undefined;
  let recordingChunks: Blob[] = [];
  let composer: HTMLTextAreaElement | undefined;
  let importInput: HTMLInputElement | undefined;
  let attachmentInput: HTMLInputElement | undefined;
  const setComposer = (element: HTMLTextAreaElement) => {
    composer = element;
  };
  const setImportInput = (element: HTMLInputElement) => {
    importInput = element;
  };
  const setAttachmentInput = (element: HTMLInputElement) => {
    attachmentInput = element;
  };
  let attachmentNoteId = '';

  const query = useQuery(() => ({
    queryKey: [
      'organizations',
      params.organizationId,
      'notes',
      getFilter(),
      debouncedSearch(),
      getTag(),
    ],
    queryFn: async () =>
      fetchNotes({
        organizationId: params.organizationId,
        search: debouncedSearch(),
        filter: getFilter(),
        tag: getTag(),
      }),
  }));

  const invalidate = async () => {
    await queryClient.invalidateQueries({
      queryKey: ['organizations', params.organizationId, 'notes'],
    });
  };

  const appendTranscript = (content: string, transcript: string) => {
    const next = transcript.trim();

    if (!next) {
      return content;
    }

    if (!content.trim() || content.trim() === 'Voice note') {
      return next;
    }

    return `${content.trim()}\n\n${next}`;
  };

  const ensureComposerNote = async (fallback = 'Note') => {
    const content = getDraft().trim() || fallback;
    const { note } = await createNote({
      organizationId: params.organizationId,
      content,
      kind: getKind(),
      background: getDraftBackground(),
    });
    setDraft('');
    await invalidate();
    return note;
  };

  const saveVoiceFile = async (file: File) => {
    setVoiceNotice('');
    const note = await ensureComposerNote('Voice note');
    await uploadNoteAttachment({
      organizationId: params.organizationId,
      noteId: note.id,
      file,
    });

    try {
      const transcript = await transcribeNoteAudio({
        organizationId: params.organizationId,
        file,
      });

      if (transcript.available && transcript.text) {
        await updateNote({
          organizationId: params.organizationId,
          noteId: note.id,
          content: appendTranscript(note.content, transcript.text),
        });
      } else {
        setVoiceNotice('The recording is saved. The Mac mini is offline, so you can transcribe it later.');
      }
    } catch {
      setVoiceNotice('The recording is saved. The Mac mini is offline, so you can transcribe it later.');
    }

    await invalidate();
  };

  const retryTranscription = async (note: Note, attachment: Note['attachments'][number]) => {
    setVoiceNotice('');

    try {
      const response = await fetch(
        noteAttachmentUrl({
          organizationId: params.organizationId,
          noteId: note.id,
          attachmentId: attachment.id,
        }),
        { credentials: 'include' },
      );
      const blob = await response.blob();
      const file = new File([blob], attachment.name, { type: attachment.mimeType || blob.type });
      const transcript = await transcribeNoteAudio({ organizationId: params.organizationId, file });

      if (!transcript.available || !transcript.text) {
        setVoiceNotice('The Mac mini is still offline. The recording is safe.');
        return;
      }

      await updateNote({
        organizationId: params.organizationId,
        noteId: note.id,
        content: appendTranscript(note.content, transcript.text),
      });
      await invalidate();
    } catch {
      setVoiceNotice('The Mac mini is still offline. The recording is safe.');
    }
  };

  const toggleRecording = async () => {
    if (getRecording() && mediaRecorder) {
      mediaRecorder.stop();
      setRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordingChunks = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          recordingChunks.push(event.data);
        }
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const type = recorder.mimeType || 'audio/webm';
        const file = new File(recordingChunks, `voice-note-${Date.now()}.webm`, { type });
        void saveVoiceFile(file);
      };
      recorder.start();
      mediaRecorder = recorder;
      setRecording(true);
    } catch {
      setVoiceNotice('Microphone access is needed to record a voice note.');
    }
  };

  const attachDocumentToNote = async (noteId: string | undefined, documentId: string) => {
    const targetId = noteId ?? (await ensureComposerNote()).id;
    await linkNoteDocument({
      organizationId: params.organizationId,
      noteId: targetId,
      documentId,
    });
    await invalidate();
  };

  const createMutation = useMutation(() => ({
    mutationFn: async () =>
      createNote({
        organizationId: params.organizationId,
        content: getDraft(),
        kind: getKind(),
        background: getDraftBackground(),
      }),
    onSuccess: async () => {
      setDraft('');
      setDraftBackground('default');
      setPreview(false);
      await invalidate();
      createToast({ type: 'success', message: t('notes.saved') });
    },
  }));

  const updateMutation = useMutation(() => ({
    mutationFn: async (input: {
      noteId: string;
      content?: string;
      kind?: NoteKind;
      isPinned?: boolean;
      isArchived?: boolean;
      background?: NoteBackgroundId;
    }) => updateNote({ organizationId: params.organizationId, ...input }),
    onSuccess: async () => {
      setEditingId(undefined);
      await invalidate();
    },
  }));

  const deleteMutation = useMutation(() => ({
    mutationFn: async (noteId: string) =>
      deleteNote({ organizationId: params.organizationId, noteId }),
    onSuccess: invalidate,
  }));

  const filterLabel = (filter: NoteFilter) => {
    if (filter === 'all') return t('notes.filters.all');
    if (filter === 'blinko') return t('notes.filters.quick');
    if (filter === 'note') return t('notes.filters.notes');
    if (filter === 'todo') return t('notes.filters.todo');
    return t('notes.filters.archived');
  };

  const insertMarkup = (before: string, after = before) => {
    const element = composer;
    if (!element) {
      setDraft((current) => `${current}${before}${after}`);
      return;
    }

    const start = element.selectionStart ?? getDraft().length;
    const end = element.selectionEnd ?? start;
    const selected = getDraft().slice(start, end);
    const next = `${getDraft().slice(0, start)}${before}${selected}${after}${getDraft().slice(end)}`;
    setDraft(next);
    queueMicrotask(() => {
      element.focus();
      element.selectionStart = start + before.length;
      element.selectionEnd = start + before.length + selected.length;
    });
  };

  const importFile = async (file: File | undefined) => {
    if (!file) {
      return;
    }

    try {
      const { summary } = await importBlinkoNotes({
        organizationId: params.organizationId,
        file,
      });
      await invalidate();
      createToast({
        type: 'success',
        message: t('notes.import.success', { count: summary.imported + summary.updated }),
      });
    } catch {
      createToast({ type: 'error', message: t('notes.import.failed') });
    }
  };

  const removeNote = async (note: Note) => {
    const confirmed = await confirm({
      title: t('notes.delete.title'),
      message: t('notes.delete.message'),
      confirmButton: { text: t('notes.actions.delete'), variant: 'destructive' },
      cancelButton: { text: t('notes.actions.cancel') },
    });

    if (confirmed) {
      await deleteMutation.mutateAsync(note.id);
    }
  };

  return (
    <div class="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 pb-16 pt-2">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h1 class="text-2xl font-semibold">{t('notes.title')}</h1>
        <div class="flex items-center gap-2">
          <Button variant="outline" onClick={() => importInput?.click()}>
            <div class="i-tabler-file-import size-4 mr-2" />
            {t('notes.import.button')}
          </Button>
          <input
            ref={setImportInput}
            type="file"
            accept="application/json,.json,.bko,.zip,application/zip"
            class="hidden"
            onChange={(event) => {
              void importFile(event.currentTarget.files?.[0]);
              event.currentTarget.value = '';
            }}
          />
        </div>
      </div>

      <TextFieldRoot>
        <TextField
          placeholder={t('notes.search.placeholder')}
          value={getSearch()}
          onInput={(event) => setSearch(event.currentTarget.value)}
        />
      </TextFieldRoot>

      <div class="flex flex-wrap gap-2">
        <For each={FILTERS}>
          {(filter) => (
            <Button
              size="sm"
              variant={getFilter() === filter ? 'default' : 'outline'}
              onClick={() => setFilter(filter)}
            >
              {filterLabel(filter)}
            </Button>
          )}
        </For>
        <Show when={getTag()}>
          <Button size="sm" variant="secondary" onClick={() => setTag('')}>
            #{getTag()}
          </Button>
        </Show>
      </div>

      <Show when={getFilter() !== 'archived'}>
        <section
          class="rounded-3xl border border-foreground/10 bg-card/70 p-3"
          classList={{ 'note-ink': getDraftBackground() !== 'default' }}
          style={noteSurfaceStyle(getDraftBackground())}
        >
          <div class="mb-2 flex flex-wrap items-center gap-1">
            <Button size="icon" variant="ghost" onClick={() => insertMarkup('**')}>
              <div class="i-tabler-bold size-4" />
            </Button>
            <Button size="icon" variant="ghost" onClick={() => insertMarkup('*')}>
              <div class="i-tabler-italic size-4" />
            </Button>
            <Button size="icon" variant="ghost" onClick={() => insertMarkup('\n- ', '')}>
              <div class="i-tabler-list size-4" />
            </Button>
            <Button size="icon" variant="ghost" onClick={() => insertMarkup('\n- [ ] ', '')}>
              <div class="i-tabler-checkbox size-4" />
            </Button>
            <Button size="icon" variant="ghost" onClick={() => insertMarkup('`')}>
              <div class="i-tabler-code size-4" />
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setPreview((value) => !value)}>
              {getPreview() ? t('notes.composer.write') : t('notes.composer.preview')}
            </Button>
            <Button size="sm" variant={getRecording() ? 'default' : 'outline'} onClick={() => void toggleRecording()}>
              <div class="i-tabler-microphone size-4 mr-1" />
              {getRecording() ? 'Stop' : 'Voice note'}
            </Button>
            <div class="ml-auto flex gap-1">
              <Button
                size="sm"
                variant={getKind() === 'blinko' ? 'default' : 'outline'}
                onClick={() => setKind('blinko')}
              >
                {t('notes.composer.quick')}
              </Button>
              <Button
                size="sm"
                variant={getKind() === 'note' ? 'default' : 'outline'}
                onClick={() => setKind('note')}
              >
                {t('notes.composer.note')}
              </Button>
            </div>
          </div>
          <Show
            when={getPreview()}
            fallback={
              <textarea
                ref={setComposer}
                class="min-h-28 w-full resize-y bg-transparent px-2 py-1 text-sm outline-none placeholder:text-muted-foreground"
                placeholder={t('notes.composer.placeholder')}
                value={getDraft()}
                onInput={(event) => setDraft(event.currentTarget.value)}
              />
            }
          >
            <div class="min-h-28 px-2 py-1">
              <NoteMarkdown content={getDraft()} />
            </div>
          </Show>
          <Show when={getVoiceNotice()}>
            <p class="mt-2 text-xs">{getVoiceNotice()}</p>
          </Show>
          <NoteAssistant
            organizationId={params.organizationId}
            text={getDraft()}
            onApply={(suggestion) => setDraft(suggestion)}
            onAttach={(documentId) => attachDocumentToNote(undefined, documentId)}
          />
          <div class="mt-2">
            <NoteBackgroundPicker value={getDraftBackground()} onChange={setDraftBackground} />
          </div>
          <div class="mt-2 flex justify-end">
            <Button
              disabled={getDraft().trim().length === 0 || createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              {t('notes.composer.save')}
            </Button>
          </div>
        </section>
      </Show>

      <Show
        when={!query.isError}
        fallback={<p class="text-sm text-destructive">{t('notes.error.load')}</p>}
      >
        <Show
          when={(query.data?.notes.length ?? 0) > 0}
          fallback={
            <Show when={!query.isLoading}>
              <EmptyState
                icon="i-tabler-notebook"
                title={t('notes.empty.title')}
                description={t('notes.empty.description')}
              />
            </Show>
          }
        >
          <div class="flex flex-col gap-3">
            <For each={query.data?.notes ?? []}>
              {(note) => (
                <article
                  class="rounded-3xl border border-foreground/10 bg-card/75 p-4"
                  classList={{
                    'ring-2 ring-primary/70': note.isPinned && (note.background ?? 'default') === 'default',
                    'ring-2 ring-current': note.isPinned && (note.background ?? 'default') !== 'default',
                    'note-ink': (note.background ?? 'default') !== 'default',
                  }}
                  style={noteSurfaceStyle((note.background ?? 'default') as NoteBackgroundId)}
                >
                  <div
                    class="mb-2 flex items-center gap-2 text-xs font-medium"
                    classList={{ 'text-muted-foreground': (note.background ?? 'default') === 'default' }}
                  >
                    <span
                      class="rounded-full px-2 py-0.5"
                      classList={{
                        'note-badge': (note.background ?? 'default') !== 'default',
                        'bg-primary/15 text-foreground': (note.background ?? 'default') === 'default',
                      }}
                    >
                      {note.kind === 'blinko' ? t('notes.kind.blinko') : t('notes.kind.note')}
                    </span>
                    <span>{formatRelativeTime(note.updatedAt)}</span>
                    <Show when={note.isPinned}>
                      <div class="i-tabler-pin size-3.5" />
                    </Show>
                  </div>

                  <Show
                    when={getEditingId() === note.id}
                    fallback={
                      <NoteMarkdown
                        content={note.content}
                        onToggleTask={(index) =>
                          updateMutation.mutate({
                            noteId: note.id,
                            content: toggleMarkdownTask({ content: note.content, index }),
                          })
                        }
                      />
                    }
                  >
                    <textarea
                      class="min-h-28 w-full rounded-xl border border-border bg-background/40 p-2 text-sm"
                      value={getEditingContent()}
                      onInput={(event) => setEditingContent(event.currentTarget.value)}
                    />
                    <div class="mt-2 flex justify-end gap-2">
                      <Button size="sm" variant="ghost" onClick={() => setEditingId(undefined)}>
                        {t('notes.actions.cancel')}
                      </Button>
                      <Button
                        size="sm"
                        onClick={() =>
                          updateMutation.mutate({ noteId: note.id, content: getEditingContent() })
                        }
                      >
                        {t('notes.actions.save')}
                      </Button>
                    </div>
                  </Show>

                  <div class="mt-3 flex flex-wrap gap-1">
                    <For each={note.tags}>
                      {(tag) => (
                        <button
                          type="button"
                          class="rounded-full px-2 py-0.5 text-xs"
                          classList={{
                            'note-chip': (note.background ?? 'default') !== 'default',
                            'bg-muted text-primary': (note.background ?? 'default') === 'default',
                          }}
                          onClick={() => setTag(tag)}
                        >
                          #{tag}
                        </button>
                      )}
                    </For>
                  </div>

                  <Show when={note.attachments.length > 0}>
                    <ul class="mt-3 flex flex-col gap-1">
                      <For each={note.attachments}>
                        {(attachment) => (
                          <li class="flex flex-col gap-1 text-sm">
                            <Show when={attachment.mimeType.startsWith('audio/')}>
                              <audio
                                controls
                                preload="none"
                                src={noteAttachmentUrl({
                                  organizationId: params.organizationId,
                                  noteId: note.id,
                                  attachmentId: attachment.id,
                                })}
                              />
                              <Button size="sm" variant="outline" onClick={() => void retryTranscription(note, attachment)}>
                                Transcribe
                              </Button>
                            </Show>
                            <div class="flex items-center justify-between gap-2">
                              <a
                                class="truncate"
                                classList={{ 'text-primary': (note.background ?? 'default') === 'default' }}
                                href={noteAttachmentUrl({
                                  organizationId: params.organizationId,
                                  noteId: note.id,
                                  attachmentId: attachment.id,
                                })}
                              >
                                {attachment.name}
                              </a>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  void deleteNoteAttachment({
                                    organizationId: params.organizationId,
                                    noteId: note.id,
                                    attachmentId: attachment.id,
                                  }).then(invalidate)
                                }
                              >
                                {t('notes.attachments.remove')}
                              </Button>
                            </div>
                          </li>
                        )}
                      </For>
                    </ul>
                  </Show>

                  <Show when={note.documents.length > 0}>
                    <ul class="mt-3 flex flex-col gap-1">
                      <For each={note.documents}>
                        {(document) => (
                          <li>
                            <A
                              class="flex items-center gap-2 rounded-xl border border-current/15 p-2 text-sm"
                              href={`/organizations/${params.organizationId}/documents/${document.id}`}
                            >
                              <img
                                class="size-10 rounded-lg object-cover"
                                alt=""
                                src={`/api/organizations/${params.organizationId}/documents/${document.id}/previews/thumb`}
                                onError={(event) => {
                                  event.currentTarget.style.display = 'none';
                                }}
                              />
                              <span class="truncate">{document.name}</span>
                            </A>
                          </li>
                        )}
                      </For>
                    </ul>
                  </Show>
                  <div class="mt-3">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setAssistantNoteId((current) => (current === note.id ? undefined : note.id))
                      }
                    >
                      Helper
                    </Button>
                    <Show when={getAssistantNoteId() === note.id}>
                      <NoteAssistant
                        organizationId={params.organizationId}
                        text={note.content}
                        onApply={(suggestion) =>
                          updateMutation.mutate({ noteId: note.id, content: suggestion })
                        }
                        onAttach={(documentId) => attachDocumentToNote(note.id, documentId)}
                      />
                    </Show>
                  </div>
                  <div class="mt-3">
                    <NoteBackgroundPicker
                      value={note.background ?? 'default'}
                      onChange={(background) =>
                        updateMutation.mutate({ noteId: note.id, background })
                      }
                    />
                  </div>
                  <div class="mt-3 flex flex-wrap gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      class="note-action font-semibold"
                      onClick={() =>
                        updateMutation.mutate({ noteId: note.id, isPinned: !note.isPinned })
                      }
                    >
                      {note.isPinned ? t('notes.actions.unpin') : t('notes.actions.pin')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      class="note-action"
                      onClick={() =>
                        updateMutation.mutate({ noteId: note.id, isArchived: !note.isArchived })
                      }
                    >
                      {note.isArchived ? t('notes.actions.unarchive') : t('notes.actions.archive')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      class="note-action"
                      onClick={() => {
                        setEditingId(note.id);
                        setEditingContent(note.content);
                      }}
                    >
                      {t('notes.actions.edit')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      class="note-action"
                      onClick={() => {
                        attachmentNoteId = note.id;
                        attachmentInput?.click();
                      }}
                    >
                      {t('notes.attachments.add')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      class="note-action"
                      onClick={() => void removeNote(note)}
                    >
                      {t('notes.actions.delete')}
                    </Button>
                  </div>
                </article>
              )}
            </For>
          </div>
        </Show>
      </Show>

      <input
        ref={setAttachmentInput}
        type="file"
        class="hidden"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          const noteId = attachmentNoteId;
          event.currentTarget.value = '';
          if (!file || noteId.length === 0) {
            return;
          }
          void uploadNoteAttachment({
            organizationId: params.organizationId,
            noteId,
            file,
          }).then(invalidate);
        }}
      />
    </div>
  );
};
