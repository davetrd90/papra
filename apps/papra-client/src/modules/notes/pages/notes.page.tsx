import type { Component, JSX } from 'solid-js';
import type { Note, NoteFilter, NoteLinkPreview } from '../notes.types';
import type { NoteBackgroundId } from '../note-backgrounds';
import { A, useParams } from '@solidjs/router';
import { useQuery } from '@tanstack/solid-query';
import { createEffect, createSignal, For, onCleanup, Show } from 'solid-js';
import { queryClient } from '@/modules/shared/query/query-client';
import { useDebounce } from '@/modules/shared/utils/timing';
import { Button } from '@/modules/ui/components/button';
import { fetchOrganizationDocuments } from '@/modules/documents/documents.services';
import { KEEP_IMAGE_IDS, NOTE_BACKGROUNDS, NOTE_BACKGROUND_STYLES, keepImageUrl } from '../note-backgrounds';
import { readChecklist, writeChecklist, type CheckItem } from '../keep-notes.models';
import {
  createNote,
  createNoteLabel,
  deleteNote,
  deleteNoteAttachment,
  deleteNoteLabel,
  duplicateNote,
  emptyNoteTrash,
  fetchNoteLabels,
  fetchNotes,
  linkNoteDocument,
  noteAttachmentUrl,
  renameNoteLabel,
  updateNote,
  uploadNoteAttachment,
} from '../notes.services';

const VIEWS: { id: NoteFilter; label: string }[] = [
  { id: 'notes', label: 'Notes' },
  { id: 'archive', label: 'Archive' },
  { id: 'trash', label: 'Trash' },
];

function surfaceStyle(background: string): JSX.CSSProperties {
  const image = keepImageUrl(background);

  if (image) {
    return {
      'background-color': '#1c1a16',
      color: '#f7f4ec',
      'background-image': `linear-gradient(rgba(0,0,0,0.42), rgba(0,0,0,0.42)), url(${image})`,
      'background-size': 'cover',
      'background-position': 'center',
    };
  }

  const surface = NOTE_BACKGROUND_STYLES[(background as NoteBackgroundId) ?? 'default'] ?? NOTE_BACKGROUND_STYLES.default;
  return {
    'background-color': surface.backgroundColor,
    color: surface.color,
    'background-image': surface.backgroundImage,
    'background-size': surface.backgroundSize,
  };
}

export const NotesPage: Component = () => {
  const params = useParams();
  const [getSearch, setSearch] = createSignal('');
  const debouncedSearch = useDebounce(getSearch, 250);
  const [getView, setView] = createSignal<NoteFilter>('notes');
  const [getLabel, setLabel] = createSignal('');
  const [getLayout, setLayout] = createSignal<'grid' | 'list'>('grid');
  const [getSelected, setSelected] = createSignal<string[]>([]);
  const [getEditing, setEditing] = createSignal<Note>();
  const [getShowLabels, setShowLabels] = createSignal(false);

  const query = useQuery(() => ({
    queryKey: ['organizations', params.organizationId, 'notes', getView(), debouncedSearch(), getLabel()],
    queryFn: () =>
      fetchNotes({
        organizationId: params.organizationId,
        search: debouncedSearch(),
        filter: getView() === 'notes' ? 'all' : getView(),
        tag: getLabel(),
      }),
  }));
  const labelsQuery = useQuery(() => ({
    queryKey: ['organizations', params.organizationId, 'note-labels'],
    queryFn: () => fetchNoteLabels({ organizationId: params.organizationId }),
  }));

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['organizations', params.organizationId, 'notes'] });
    await queryClient.invalidateQueries({ queryKey: ['organizations', params.organizationId, 'note-labels'] });
  };

  const notes = () => query.data?.notes ?? [];
  const pinned = () => notes().filter((note) => note.isPinned && getView() === 'notes' && !getLabel());
  const others = () => (getView() === 'notes' && !getLabel() ? notes().filter((note) => !note.isPinned) : notes());

  const toggleSelected = (id: string) => {
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  };

  const applySelected = async (patch: { isPinned?: boolean; isArchived?: boolean; trashed?: boolean }) => {
    for (const noteId of getSelected()) {
      await updateNote({ ...patch, organizationId: params.organizationId, noteId });
    }
    setSelected([]);
    await invalidate();
  };

  const openBlank = async () => {
    const { note } = await createNote({
      organizationId: params.organizationId,
      title: '',
      content: ' ',
      kind: 'note',
    });
    setEditing(note);
  };

  return (
    <div class="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 pb-28 pt-2">
      <div class="flex flex-wrap items-center gap-2">
        <input
          class="h-11 min-w-48 flex-1 rounded-full border border-foreground/15 bg-card/80 px-4 text-sm outline-none"
          placeholder="Search your notes"
          value={getSearch()}
          onInput={(event) => setSearch(event.currentTarget.value)}
        />
        <Button size="sm" variant={getLayout() === 'grid' ? 'default' : 'outline'} onClick={() => setLayout('grid')}>
          Grid
        </Button>
        <Button size="sm" variant={getLayout() === 'list' ? 'default' : 'outline'} onClick={() => setLayout('list')}>
          List
        </Button>
      </div>
      <div class="flex flex-wrap gap-2">
        <For each={VIEWS}>
          {(item) => (
            <Button
              size="sm"
              variant={getView() === item.id && !getLabel() ? 'default' : 'outline'}
              onClick={() => {
                setView(item.id);
                setLabel('');
                setShowLabels(false);
              }}
            >
              {item.label}
            </Button>
          )}
        </For>
        <Button
          size="sm"
          variant={getShowLabels() || getLabel() ? 'default' : 'outline'}
          onClick={() => setShowLabels((value) => !value)}
        >
          Labels
        </Button>
      </div>
      <Show when={getShowLabels()}>
        <LabelManager
          labels={labelsQuery.data?.labels ?? []}
          onCreate={async (name) => {
            await createNoteLabel({ organizationId: params.organizationId, name });
            await invalidate();
          }}
          onRename={async (from, to) => {
            await renameNoteLabel({ organizationId: params.organizationId, from, to });
            await invalidate();
          }}
          onDelete={async (name) => {
            await deleteNoteLabel({ organizationId: params.organizationId, name });
            await invalidate();
          }}
          onOpen={(name) => {
            setLabel(name);
            setView('notes');
            setShowLabels(false);
          }}
        />
      </Show>
      <Show when={getView() === 'notes' && !getLabel()}>
        <button
          type="button"
          class="flex items-center gap-3 rounded-2xl border border-foreground/10 bg-card/80 px-4 py-3 text-left"
          onClick={() => void openBlank()}
        >
          <span class="flex-1 text-muted-foreground">Take a note...</span>
          <span class="text-xs font-semibold">Checklist</span>
          <span class="text-xs font-semibold">Image</span>
        </button>
      </Show>
      <Show when={getSelected().length > 0}>
        <div class="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => void applySelected({ isPinned: true })}>Pin</Button>
          <Button size="sm" onClick={() => void applySelected({ isArchived: true })}>Archive</Button>
          <Button size="sm" onClick={() => void applySelected({ trashed: true })}>Trash</Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected([])}>Clear</Button>
        </div>
      </Show>
      <Show when={getView() === 'trash'}>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void emptyNoteTrash({ organizationId: params.organizationId }).then(invalidate)}
        >
          Empty trash
        </Button>
      </Show>
      <Show when={pinned().length > 0}>
        <section>
          <h2 class="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Pinned</h2>
          <NoteGrid
            notes={pinned()}
            layout={getLayout()}
            selected={getSelected()}
            onOpen={setEditing}
            onToggle={toggleSelected}
          />
        </section>
      </Show>
      <section>
        <Show when={pinned().length > 0}>
          <h2 class="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Others</h2>
        </Show>
        <NoteGrid
          notes={others()}
          layout={getLayout()}
          selected={getSelected()}
          onOpen={setEditing}
          onToggle={toggleSelected}
        />
      </section>
      <Show when={getEditing()}>
        {(note) => (
          <NoteEditor
            note={note()}
            labels={labelsQuery.data?.labels ?? []}
            organizationId={params.organizationId}
            onClose={() => {
              setEditing(undefined);
              void invalidate();
            }}
          />
        )}
      </Show>
    </div>
  );
};

const NoteGrid: Component<{
  notes: Note[];
  layout: 'grid' | 'list';
  selected: string[];
  onOpen: (note: Note) => void;
  onToggle: (id: string) => void;
}> = (props) => (
  <div class={props.layout === 'grid' ? 'columns-1 gap-3 sm:columns-2' : 'flex flex-col gap-3'}>
    <For each={props.notes}>
      {(note) => {
        const parsed = () => readChecklist(note.content);
        const openItems = () => parsed().items.filter((item) => !item.checked);
        const checkedCount = () => parsed().items.filter((item) => item.checked).length;
        return (
          <article
            class="group relative mb-3 break-inside-avoid rounded-2xl border border-foreground/10 p-3"
            classList={{ 'ring-2 ring-primary': props.selected.includes(note.id) }}
            style={surfaceStyle(note.background)}
          >
            <button type="button" class="block w-full text-left" onClick={() => props.onOpen(note)}>
              <Show when={note.isPinned}>
                <span class="absolute right-3 top-3 text-xs">📌</span>
              </Show>
              <Show when={note.title}>
                <h3 class="mb-1 pr-6 text-base font-semibold">{note.title}</h3>
              </Show>
              <Show
                when={parsed().isChecklist}
                fallback={<p class="line-clamp-6 whitespace-pre-wrap text-sm">{parsed().prose || note.content}</p>}
              >
                <ul class="space-y-1 text-sm">
                  <For each={openItems().slice(0, 6)}>{(item) => <li>☐ {item.text}</li>}</For>
                  <Show when={checkedCount() > 0}>
                    <li class="opacity-70">{checkedCount()} checked items</li>
                  </Show>
                </ul>
              </Show>
              <div class="mt-2 flex flex-col gap-2">
                <For each={note.links ?? []}>
                  {(link) => <LinkCard link={link} />}
                </For>
              </div>
              <div class="mt-2 flex flex-wrap gap-1">
                <For each={note.attachments.filter((item) => item.mimeType.startsWith('image/'))}>
                  {(image) => (
                    <img
                      class="size-16 rounded-lg object-cover"
                      alt=""
                      src={noteAttachmentUrl({
                        organizationId: note.organizationId,
                        noteId: note.id,
                        attachmentId: image.id,
                      })}
                    />
                  )}
                </For>
                <For each={note.tags}>{(tag) => <span class="rounded-full bg-foreground/10 px-2 py-0.5 text-xs">{tag}</span>}</For>
              </div>
            </button>
            <button
              type="button"
              class="absolute left-2 top-2 hidden size-5 rounded border border-current text-xs group-hover:block"
              classList={{ block: props.selected.includes(note.id) }}
              onClick={() => props.onToggle(note.id)}
            >
              {props.selected.includes(note.id) ? '✓' : ''}
            </button>
          </article>
        );
      }}
    </For>
  </div>
);

const NoteEditor: Component<{
  note: Note;
  labels: string[];
  organizationId: string;
  onClose: () => void;
}> = (props) => {
  const parsed = () => readChecklist(props.note.content);
  const [getTitle, setTitle] = createSignal(props.note.title);
  const [getProse, setProse] = createSignal(parsed().prose);
  const [getItems, setItems] = createSignal<CheckItem[]>(parsed().isChecklist ? parsed().items : []);
  const [getChecklist, setChecklist] = createSignal(parsed().isChecklist);
  const [getSheet, setSheet] = createSignal<'none' | 'color' | 'labels' | 'add' | 'documents'>('none');
  const [getDocQuery, setDocQuery] = createSignal('');
  const [getDocs, setDocs] = createSignal<{ id: string; name: string }[]>([]);
  const [getShowChecked, setShowChecked] = createSignal(false);
  const [getPinned, setPinned] = createSignal(props.note.isPinned);
  const [getBackground, setBackground] = createSignal(props.note.background);
  const [getTags, setTags] = createSignal(props.note.tags);
  const [getDocuments, setDocuments] = createSignal(props.note.documents);
  const [getAttachments, setAttachments] = createSignal(props.note.attachments);
  const [getLinks, setLinks] = createSignal(props.note.links ?? []);
  let recorder: MediaRecorder | undefined;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;

  const content = () => (getChecklist() ? writeChecklist(getProse(), getItems()) : getProse());

  const save = async () => {
    const { note } = await updateNote({
      organizationId: props.organizationId,
      noteId: props.note.id,
      title: getTitle(),
      content: content().trim() || ' ',
      tags: getTags(),
    });
    setLinks(note.links ?? []);
    setAttachments(note.attachments);
    setDocuments(note.documents);
  };

  const schedule = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => void save(), 500);
  };

  onCleanup(() => clearTimeout(saveTimer));

  createEffect(() => {
    getTitle();
    getProse();
    getItems();
    schedule();
  });

  const upload = async (file: File) => {
    const { attachment } = await uploadNoteAttachment({ organizationId: props.organizationId, noteId: props.note.id, file });
    setAttachments((items) => [...items, attachment]);
  };

  return (
    <div class="fixed inset-0 z-50 flex flex-col p-4" style={surfaceStyle(getBackground())}>
      <div class="mx-auto flex w-full max-w-2xl items-center gap-2 rounded-full bg-black/60 px-2 py-1 text-[#f7f4ec]">
        <Button variant="ghost" onClick={() => { void save(); props.onClose(); }}>Back</Button>
        <div class="ml-auto flex gap-1">
          <Button size="sm" variant="ghost" onClick={() => void updateNote({ organizationId: props.organizationId, noteId: props.note.id, isPinned: !getPinned() }).then(() => setPinned((value) => !value))}>
            {getPinned() ? 'Unpin' : 'Pin'}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void updateNote({ organizationId: props.organizationId, noteId: props.note.id, isArchived: !props.note.isArchived }).then(props.onClose)}>
            {props.note.isArchived ? 'Unarchive' : 'Archive'}
          </Button>
          <details class="relative">
            <summary class="cursor-pointer list-none rounded-full px-3 py-2 text-sm">⋮</summary>
            <div class="absolute right-0 z-10 flex w-44 flex-col rounded-xl border bg-popover p-1 text-sm">
              <button type="button" class="px-2 py-1 text-left" onClick={() => void updateNote({ organizationId: props.organizationId, noteId: props.note.id, trashed: true }).then(props.onClose)}>Move to trash</button>
              <button type="button" class="px-2 py-1 text-left" onClick={() => void duplicateNote({ organizationId: props.organizationId, noteId: props.note.id }).then(props.onClose)}>Make a copy</button>
              <button type="button" class="px-2 py-1 text-left" onClick={() => setSheet('labels')}>Labels</button>
              <button type="button" class="px-2 py-1 text-left" onClick={() => void navigator.clipboard.writeText(`${getTitle()}\n${content()}`)}>Share</button>
            </div>
          </details>
        </div>
      </div>
        <div class="mx-auto mt-4 flex w-full max-w-2xl flex-1 flex-col gap-3 overflow-auto p-4">
        <input class="bg-transparent text-2xl font-medium outline-none" placeholder="Title" value={getTitle()} onInput={(event) => setTitle(event.currentTarget.value)} />
        <Show
          when={getChecklist()}
          fallback={
            <textarea class="min-h-40 flex-1 resize-none bg-transparent text-base outline-none" placeholder="Note" value={getProse()} onInput={(event) => setProse(event.currentTarget.value)} />
          }
        >
          <For each={getItems().filter((item) => !item.checked)}>
            {(item) => (
              <label class="flex items-center gap-2">
                <input type="checkbox" checked={false} onChange={() => setItems((items) => items.map((entry) => entry === item ? { ...entry, checked: true } : entry))} />
                <input class="flex-1 bg-transparent outline-none" value={item.text} onInput={(event) => setItems((items) => items.map((entry) => entry === item ? { ...entry, text: event.currentTarget.value } : entry))} />
                <button type="button" onClick={() => setItems((items) => items.filter((entry) => entry !== item))}>✕</button>
              </label>
            )}
          </For>
          <button type="button" class="text-left text-sm" onClick={() => setItems((items) => [...items, { checked: false, text: '' }])}>+ List item</button>
          <button type="button" class="text-left text-sm opacity-70" onClick={() => setShowChecked((value) => !value)}>
            {getItems().filter((item) => item.checked).length} checked items
          </button>
          <Show when={getShowChecked()}>
            <For each={getItems().filter((item) => item.checked)}>
              {(item) => (
                <label class="flex items-center gap-2 opacity-70">
                  <input type="checkbox" checked onChange={() => setItems((items) => items.map((entry) => entry === item ? { ...entry, checked: false } : entry))} />
                  <span class="line-through">{item.text}</span>
                </label>
              )}
            </For>
            <button type="button" class="text-sm" onClick={() => setItems((items) => items.map((item) => ({ ...item, checked: false })))}>Uncheck all</button>
            <button type="button" class="text-sm" onClick={() => setItems((items) => items.filter((item) => !item.checked))}>Delete checked</button>
          </Show>
        </Show>
        <div class="flex flex-wrap gap-2">
          <For each={getAttachments()}>
            {(attachment) => (
              <div class="text-sm">
                <Show when={attachment.mimeType.startsWith('image/')} fallback={
                  <Show when={attachment.mimeType.startsWith('audio/')} fallback={<span>{attachment.name}</span>}>
                    <audio controls src={noteAttachmentUrl({ organizationId: props.organizationId, noteId: props.note.id, attachmentId: attachment.id })} />
                  </Show>
                }>
                  <img class="h-24 rounded-lg" alt={attachment.name} src={noteAttachmentUrl({ organizationId: props.organizationId, noteId: props.note.id, attachmentId: attachment.id })} />
                </Show>
                <button type="button" onClick={() => void deleteNoteAttachment({ organizationId: props.organizationId, noteId: props.note.id, attachmentId: attachment.id }).then(save)}>Remove</button>
              </div>
            )}
          </For>
          <For each={getLinks()}>{(link) => <LinkCard link={link} />}</For>
          <For each={getDocuments()}>
            {(document) => (
              <A href={`/organizations/${props.organizationId}/documents/${document.id}`}>{document.name}</A>
            )}
          </For>
        </div>
        <p class="text-xs opacity-70">Edited {new Date(props.note.updatedAt).toLocaleString()}</p>
      </div>
      <div class="mx-auto mt-3 flex w-full max-w-2xl items-center gap-2 rounded-full bg-black/60 px-3 py-2 text-[#f7f4ec]">
        <Button size="sm" variant="outline" onClick={() => setSheet('add')}>+</Button>
        <Button size="sm" variant="outline" onClick={() => setSheet('color')}>Palette</Button>
        <Button size="sm" variant="outline" onClick={() => setSheet('labels')}>Label</Button>
      </div>
      <Show when={getSheet() === 'color'}>
        <div class="mx-auto mt-2 flex max-w-2xl flex-wrap gap-2">
          <For each={KEEP_IMAGE_IDS}>
            {(background) => (
              <button
                type="button"
                class="size-12 rounded-lg border bg-cover"
                style={{ 'background-image': `url(${keepImageUrl(background)})` }}
                onClick={() => void updateNote({ organizationId: props.organizationId, noteId: props.note.id, background }).then(() => { setBackground(background); setSheet('none'); })}
              />
            )}
          </For>
          <For each={NOTE_BACKGROUNDS}>
            {(background) => (
              <button
                type="button"
                class="size-8 rounded-full border"
                style={surfaceStyle(background)}
                onClick={() => void updateNote({ organizationId: props.organizationId, noteId: props.note.id, background }).then(() => { setBackground(background); setSheet('none'); })}
              />
            )}
          </For>
        </div>
      </Show>
      <Show when={getSheet() === 'labels'}>
        <div class="mx-auto mt-2 flex max-w-2xl flex-col gap-1">
          <For each={props.labels}>
            {(label) => (
              <label class="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={getTags().includes(label)}
                  onChange={() => {
                    const tags = getTags().includes(label)
                      ? getTags().filter((item) => item !== label)
                      : [...getTags(), label];
                    setTags(tags);
                    void updateNote({ organizationId: props.organizationId, noteId: props.note.id, tags });
                  }}
                />
                {label}
              </label>
            )}
          </For>
        </div>
      </Show>
      <Show when={getSheet() === 'add'}>
        <div class="mx-auto mt-2 flex max-w-2xl flex-wrap gap-2">
          <label class="cursor-pointer rounded-full border px-3 py-1 text-sm">
            Photo
            <input class="hidden" type="file" accept="image/*" onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) void upload(file); }} />
          </label>
          <label class="cursor-pointer rounded-full border px-3 py-1 text-sm">
            PDF or file
            <input class="hidden" type="file" onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) void upload(file); }} />
          </label>
          <Button size="sm" variant="outline" onClick={() => { const url = window.prompt('Link URL'); if (url?.trim()) { setProse((value) => `${value}\n${url.trim()}`.trim()); } }}>Add link</Button>
          <Button size="sm" variant="outline" onClick={() => setChecklist(true)}>Checkboxes</Button>
          <Button size="sm" variant="outline" onClick={() => void recordVoice(upload, () => { recorder = undefined; })}>Voice memo</Button>
          <Button size="sm" variant="outline" onClick={() => setSheet('documents')}>Attach Keepsake document</Button>
        </div>
      </Show>
      <Show when={getSheet() === 'documents'}>
        <div class="mx-auto mt-2 flex w-full max-w-2xl flex-col gap-2">
          <input class="rounded-full border px-3 py-2" placeholder="Search documents" value={getDocQuery()} onInput={(event) => setDocQuery(event.currentTarget.value)} />
          <Button size="sm" onClick={() => void fetchOrganizationDocuments({ organizationId: props.organizationId, pageIndex: 0, pageSize: 12, searchQuery: getDocQuery() }).then((result) => setDocs(result.documents.map((document) => ({ id: document.id, name: document.name }))))}>Search</Button>
          <For each={getDocs()}>
            {(document) => (
              <button type="button" class="text-left" onClick={() => void linkNoteDocument({ organizationId: props.organizationId, noteId: props.note.id, documentId: document.id }).then(({ note }) => { setDocuments(note.documents); setSheet('none'); })}>
                {document.name}
              </button>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
};

async function recordVoice(upload: (file: File) => Promise<void>, done: () => void) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const media = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  media.ondataavailable = (event) => { if (event.data.size > 0) chunks.push(event.data); };
  media.onstop = () => {
    stream.getTracks().forEach((track) => track.stop());
    const type = media.mimeType || 'audio/webm';
    void upload(new File(chunks, `voice-${Date.now()}.webm`, { type }));
    done();
  };
  media.start();
  setTimeout(() => media.stop(), 15000);
}

const LinkCard: Component<{ link: NoteLinkPreview }> = (props) => (
  <a class="block overflow-hidden rounded-xl border border-white/30 bg-black/35 text-[#f7f4ec] no-underline" href={props.link.url} target="_blank" rel="noreferrer">
    <Show when={props.link.imageUrl}>
      <img class="h-28 w-full object-cover" alt="" src={props.link.imageUrl ?? ''} />
    </Show>
    <div class="p-2">
      <div class="text-sm font-semibold">{props.link.title}</div>
      <Show when={props.link.description}>
        <p class="line-clamp-2 text-xs opacity-80">{props.link.description}</p>
      </Show>
      <div class="mt-1 flex items-center gap-1 text-xs opacity-80">
        <Show when={props.link.faviconUrl}>
          <img class="size-3" alt="" src={props.link.faviconUrl ?? ''} />
        </Show>
        {props.link.siteName}
      </div>
    </div>
  </a>
);

const LabelManager: Component<{
  labels: string[];
  onCreate: (name: string) => Promise<void>;
  onRename: (from: string, to: string) => Promise<void>;
  onDelete: (name: string) => Promise<void>;
  onOpen: (name: string) => void;
}> = (props) => {
  const [getName, setName] = createSignal('');
  return (
    <div class="rounded-2xl border p-3">
      <div class="flex gap-2">
        <input class="flex-1 rounded-full border px-3 py-1" placeholder="New label" value={getName()} onInput={(event) => setName(event.currentTarget.value)} />
        <Button size="sm" onClick={() => { if (getName().trim()) { void props.onCreate(getName().trim()); setName(''); } }}>Create</Button>
      </div>
      <ul class="mt-2 space-y-1">
        <For each={props.labels}>
          {(label) => (
            <li class="flex items-center gap-2 text-sm">
              <button type="button" onClick={() => props.onOpen(label)}>{label}</button>
              <button type="button" onClick={() => { const next = window.prompt('Rename label', label); if (next?.trim()) void props.onRename(label, next.trim()); }}>Rename</button>
              <button type="button" onClick={() => void props.onDelete(label)}>Delete</button>
            </li>
          )}
        </For>
      </ul>
    </div>
  );
};
