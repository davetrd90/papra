import type { Component } from 'solid-js';
import { useMutation, useQuery } from '@tanstack/solid-query';
import { createMemo, createSignal, For, Show } from 'solid-js';
import { useI18n } from '@/modules/i18n/i18n.provider';
import { queryClient } from '@/modules/shared/query/query-client';
import { Button } from '@/modules/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/modules/ui/components/dialog';
import { createToast } from '@/modules/ui/components/sonner';
import { childFolders } from '../folders.models';
import { fetchOrganizationFolders, moveDocumentsToFolder } from '../folders.services';

export const MoveDocumentsDialog: Component<{
  open: boolean;
  organizationId: string;
  documentIds: string[];
  onOpenChange: (open: boolean) => void;
}> = (props) => {
  const { t } = useI18n();
  const [getFolderId, setFolderId] = createSignal<string | null>(null);

  const foldersQuery = useQuery(() => ({
    queryKey: ['organizations', props.organizationId, 'folders'],
    queryFn: async () => fetchOrganizationFolders({ organizationId: props.organizationId }),
    enabled: props.open,
  }));

  const rows = createMemo(() => {
    const folders = foldersQuery.data?.folders ?? [];
    const flat: { id: string | null; name: string; depth: number }[] = [
      { id: null, name: t('documents.move.root'), depth: 0 },
    ];

    const walk = (parentId: string | null, depth: number) => {
      for (const folder of childFolders({ folders, parentId })) {
        flat.push({ id: folder.id, name: folder.name, depth });
        walk(folder.id, depth + 1);
      }
    };

    walk(null, 0);
    return flat;
  });

  const moveMutation = useMutation(() => ({
    mutationFn: async () =>
      moveDocumentsToFolder({
        organizationId: props.organizationId,
        documentIds: props.documentIds,
        folderId: getFolderId(),
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['organizations', props.organizationId, 'documents'],
        }),
        queryClient.invalidateQueries({
          queryKey: ['organizations', props.organizationId, 'folders'],
        }),
      ]);
      createToast({ type: 'success', message: t('documents.move.success') });
      props.onOpenChange(false);
    },
    onError: () => {
      createToast({ type: 'error', message: t('folders.errors.generic') });
    },
  }));

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent class="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('documents.move.title')}</DialogTitle>
        </DialogHeader>

        <div class="max-h-80 overflow-y-auto rounded-md border">
          <For each={rows()}>
            {(row) => (
              <button
                type="button"
                class="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted"
                classList={{ 'bg-muted font-medium': getFolderId() === row.id }}
                style={{ 'padding-left': `${row.depth * 16 + 12}px` }}
                onClick={() => setFolderId(row.id)}
              >
                <div class={row.id == null ? 'i-tabler-files size-4' : 'i-tabler-folder size-4'} />
                <span class="truncate">{row.name}</span>
              </button>
            )}
          </For>
          <Show when={foldersQuery.isPending}>
            <p class="px-3 py-2 text-sm text-muted-foreground">{t('folders.tree')}</p>
          </Show>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => props.onOpenChange(false)}>
            {t('folders.delete.cancel')}
          </Button>
          <Button
            onClick={() => moveMutation.mutate()}
            disabled={props.documentIds.length === 0}
            isLoading={moveMutation.isPending}
          >
            {t('documents.move.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
