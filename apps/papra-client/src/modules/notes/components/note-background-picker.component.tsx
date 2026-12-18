import type { Component, JSX } from 'solid-js';
import type { NoteBackgroundId } from '../note-backgrounds';
import { For } from 'solid-js';
import { useI18n } from '@/modules/i18n/i18n.provider';
import {
  NOTE_BACKGROUNDS,
  NOTE_BACKGROUND_LABEL_KEYS,
  NOTE_BACKGROUND_STYLES,
} from '../note-backgrounds';

export const NoteBackgroundPicker: Component<{
  value: string;
  onChange: (background: NoteBackgroundId) => void;
}> = (props) => {
  const { t } = useI18n();

  return (
    <div class="flex flex-wrap gap-1.5" role="listbox" aria-label={t('notes.background.choose')}>
      <For each={NOTE_BACKGROUNDS}>
        {(background) => (
          <button
            type="button"
            role="option"
            aria-selected={props.value === background}
            aria-label={t(NOTE_BACKGROUND_LABEL_KEYS[background])}
            class={`size-7 rounded-full border border-black/15 ${props.value === background ? 'ring-2 ring-primary ring-offset-2 ring-offset-background' : ''}`}
            style={
              {
                'background-color':
                  NOTE_BACKGROUND_STYLES[background].backgroundColor ?? 'hsl(var(--card))',
                'background-image': NOTE_BACKGROUND_STYLES[background].backgroundImage,
                'background-size': NOTE_BACKGROUND_STYLES[background].backgroundSize,
              } as JSX.CSSProperties
            }
            onClick={() => props.onChange(background)}
          />
        )}
      </For>
    </div>
  );
};
