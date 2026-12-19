import type { Component } from 'solid-js';
import type { NoteAiAction, NoteDocumentLink } from '../notes.types';
import { A } from '@solidjs/router';
import { createSignal, For, Show } from 'solid-js';
import { Button } from '@/modules/ui/components/button';
import { TextField, TextFieldRoot } from '@/modules/ui/components/textfield';
import { assistNote, fetchNoteAiStatus, findNoteDocuments } from '../notes.services';

const ACTIONS: { action: NoteAiAction; label: string }[] = [
  { action: 'cleanup', label: 'Clean up' },
  { action: 'summarize', label: 'Summarize' },
  { action: 'checklist', label: 'Turn into checklist' },
  { action: 'tags', label: 'Suggest #tags' },
];

export const NoteAssistant: Component<{
  organizationId: string;
  text: string;
  onApply: (suggestion: string) => void;
  onAttach: (documentId: string) => Promise<void>;
}> = (props) => {
  const [getPrompt, setPrompt] = createSignal('');
  const [getSuggestion, setSuggestion] = createSignal<string>();
  const [getBusy, setBusy] = createSignal(false);
  const [getNotice, setNotice] = createSignal('');
  const [getMatches, setMatches] = createSignal<NoteDocumentLink[]>([]);
  const [getFinder, setFinder] = createSignal('');

  const run = async (action: NoteAiAction, prompt?: string) => {
    setBusy(true);
    setNotice('');

    try {
      const status = await fetchNoteAiStatus({ organizationId: props.organizationId });

      if (!status.chat) {
        setNotice('The Mac mini helper is offline. Your note is unchanged.');
        setSuggestion(undefined);
        return;
      }

      const result = await assistNote({
        organizationId: props.organizationId,
        action,
        text: props.text,
        prompt,
      });

      if (!result.available || !result.suggestion) {
        setNotice('The Mac mini helper is offline. Your note is unchanged.');
        setSuggestion(undefined);
        return;
      }

      setSuggestion(result.suggestion);
    } catch {
      setNotice('The Mac mini helper is offline. Your note is unchanged.');
    } finally {
      setBusy(false);
    }
  };

  const searchDocuments = async () => {
    const query = getFinder().trim();

    if (!query) {
      return;
    }

    setBusy(true);
    setNotice('');

    try {
      const result = await findNoteDocuments({ organizationId: props.organizationId, query });
      setMatches(result.documents);

      if (result.documents.length === 0) {
        setNotice(result.usedAi ? 'No matching documents.' : 'No matching documents. The helper used a keyword search.');
      } else if (!result.usedAi) {
        setNotice('The Mac mini is offline, so these matches are from a keyword search.');
      }
    } catch {
      setNotice('Document search is unavailable right now.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div class="mt-3 flex flex-col gap-2 rounded-2xl border border-foreground/10 p-2">
      <div class="flex flex-wrap gap-1">
        <For each={ACTIONS}>
          {(item) => (
            <Button size="sm" variant="outline" disabled={getBusy()} onClick={() => void run(item.action)}>
              {item.label}
            </Button>
          )}
        </For>
      </div>
      <div class="flex gap-2">
        <TextFieldRoot class="flex-1">
          <TextField
            placeholder="Ask the helper, or describe a document to find"
            value={getPrompt()}
            onInput={(event) => {
              setPrompt(event.currentTarget.value);
              setFinder(event.currentTarget.value);
            }}
          />
        </TextFieldRoot>
        <Button size="sm" variant="outline" disabled={getBusy()} onClick={() => void run('prompt', getPrompt())}>
          Ask
        </Button>
        <Button size="sm" variant="outline" disabled={getBusy()} onClick={() => void searchDocuments()}>
          Find
        </Button>
      </div>
      <Show when={getSuggestion()}>
        {(suggestion) => (
          <div class="rounded-xl bg-background/70 p-2 text-sm">
            <p class="whitespace-pre-wrap">{suggestion()}</p>
            <Button class="mt-2" size="sm" onClick={() => props.onApply(suggestion())}>
              Apply
            </Button>
          </div>
        )}
      </Show>
      <Show when={getMatches().length > 0}>
        <ul class="flex flex-col gap-1">
          <For each={getMatches()}>
            {(document) => (
              <li class="flex items-center gap-2 rounded-xl bg-background/70 p-2 text-sm">
                <img
                  class="size-10 rounded-lg object-cover"
                  alt=""
                  src={`/api/organizations/${props.organizationId}/documents/${document.id}/previews/thumb`}
                  onError={(event) => {
                    event.currentTarget.style.display = 'none';
                  }}
                />
                <A class="min-w-0 flex-1 truncate" href={`/organizations/${props.organizationId}/documents/${document.id}`}>
                  {document.name}
                </A>
                <Button size="sm" variant="outline" onClick={() => void props.onAttach(document.id)}>
                  Attach
                </Button>
              </li>
            )}
          </For>
        </ul>
      </Show>
      <Show when={getNotice()}>
        <p class="text-xs">{getNotice()}</p>
      </Show>
    </div>
  );
};
