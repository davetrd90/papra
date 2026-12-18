import type { Component } from 'solid-js';
import { For, Show } from 'solid-js';
import type { MarkdownBlock, MarkdownInline } from '../notes-markdown.models';
import { parseMarkdown } from '../notes-markdown.models';

const InlineText: Component<{ inline: MarkdownInline }> = (props) => {
  return (
    <Show
      when={props.inline.type === 'link' ? props.inline : undefined}
      fallback={
        <Show
          when={props.inline.type === 'code' ? props.inline : undefined}
          fallback={
            <Show
              when={props.inline.type === 'strong' ? props.inline : undefined}
              fallback={
                <Show
                  when={props.inline.type === 'em' ? props.inline : undefined}
                  fallback={<span>{props.inline.type === 'text' ? props.inline.text : ''}</span>}
                >
                  {(inline) => <em>{inline().text}</em>}
                </Show>
              }
            >
              {(inline) => <strong>{inline().text}</strong>}
            </Show>
          }
        >
          {(inline) => (
            <code class="rounded bg-muted px-1 py-0.5 text-[0.9em]">{inline().text}</code>
          )}
        </Show>
      }
    >
      {(inline) => (
        <a
          class="text-primary underline underline-offset-2"
          href={inline().href}
          target="_blank"
          rel="noreferrer"
        >
          {inline().text}
        </a>
      )}
    </Show>
  );
};

const Inlines: Component<{ inlines: MarkdownInline[] }> = (props) => {
  return <For each={props.inlines}>{(inline) => <InlineText inline={inline} />}</For>;
};

function taskItems(
  items: { checked: boolean | null; inlines: MarkdownInline[] }[],
  taskOffset: number,
) {
  let cursor = taskOffset;

  return items.map((item) => {
    if (item.checked === null) {
      return { ...item, taskIndex: null };
    }

    const taskIndex = cursor;
    cursor += 1;
    return { ...item, taskIndex };
  });
}

const BlockView: Component<{
  block: MarkdownBlock;
  onToggleTask?: (index: number) => void;
  taskOffset: number;
}> = (props) => {
  return (
    <Show
      when={props.block.type === 'list' ? props.block : undefined}
      fallback={
        <Show
          when={props.block.type === 'code' ? props.block : undefined}
          fallback={
            <Show
              when={props.block.type === 'heading' ? props.block : undefined}
              fallback={
                <Show
                  when={props.block.type === 'quote' ? props.block : undefined}
                  fallback={
                    <p class="whitespace-pre-wrap">
                      <Inlines
                        inlines={props.block.type === 'paragraph' ? props.block.inlines : []}
                      />
                    </p>
                  }
                >
                  {(block) => (
                    <blockquote class="border-l-2 border-primary/50 pl-3 text-muted-foreground">
                      <Inlines inlines={block().inlines} />
                    </blockquote>
                  )}
                </Show>
              }
            >
              {(block) => {
                const Tag = `h${block().level}` as 'h1' | 'h2' | 'h3';
                return (
                  <Tag
                    class={
                      block().level === 1 ? 'text-xl font-semibold' : 'text-base font-semibold'
                    }
                  >
                    <Inlines inlines={block().inlines} />
                  </Tag>
                );
              }}
            </Show>
          }
        >
          {(block) => (
            <pre class="overflow-auto rounded-lg bg-background/80 p-3 text-xs">{block().text}</pre>
          )}
        </Show>
      }
    >
      {(block) => (
        <ul class="flex flex-col gap-1">
          <For each={taskItems(block().items, props.taskOffset)}>
            {(item) => (
              <li class="flex items-start gap-2">
                <Show
                  when={item.taskIndex !== null}
                  fallback={<span class="mt-2 size-1.5 rounded-full bg-muted-foreground" />}
                >
                  <input
                    type="checkbox"
                    class="mt-1"
                    checked={item.checked === true}
                    onChange={() => {
                      if (item.taskIndex !== null) {
                        props.onToggleTask?.(item.taskIndex);
                      }
                    }}
                  />
                </Show>
                <span class={item.checked ? 'text-muted-foreground line-through' : ''}>
                  <Inlines inlines={item.inlines} />
                </span>
              </li>
            )}
          </For>
        </ul>
      )}
    </Show>
  );
};

export const NoteMarkdown: Component<{
  content: string;
  onToggleTask?: (index: number) => void;
}> = (props) => {
  const blocks = () => {
    let taskCursor = 0;

    return parseMarkdown(props.content).map((block) => {
      const taskOffset = taskCursor;

      if (block.type === 'list') {
        taskCursor += block.items.filter((item) => item.checked !== null).length;
      }

      return { block, taskOffset };
    });
  };

  return (
    <div class="flex flex-col gap-2 text-sm leading-6">
      <For each={blocks()}>
        {(entry) => (
          <BlockView
            block={entry.block}
            taskOffset={entry.taskOffset}
            onToggleTask={props.onToggleTask}
          />
        )}
      </For>
    </div>
  );
};
