import type { Component, JSX } from 'solid-js';
import type { Folder, FolderLocation } from '../folders.types';
import { useMutation, useQuery } from '@tanstack/solid-query';
import { createEffect, createMemo, createSignal, For, Show } from 'solid-js';
import { useI18n } from '@/modules/i18n/i18n.provider';
import { useConfirmModal } from '@/modules/shared/confirm';
import { queryClient } from '@/modules/shared/query/query-client';
import { cn } from '@/modules/shared/style/cn';
import { Button } from '@/modules/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/modules/ui/components/dialog';
import { Sheet, SheetContent, SheetTrigger } from '@/modules/ui/components/sheet';
import { createToast } from '@/modules/ui/components/sonner';
import { TextField, TextFieldLabel, TextFieldRoot } from '@/modules/ui/components/textfield';
import { breadcrumbFolders, childFolders, descendantFolderIds } from '../folders.models';
import {
  createFolder,
  deleteFolder,
  fetchOrganizationFolders,
  updateFolder,
} from '../folders.services';

const FolderTreeNodes: Component<{
  folders: Folder[];
  parentId: string | null;
  depth: number;
  location: FolderLocation;
  onSelect: (location: FolderLocation) => void;
}> = (props) => (
  <For each={childFolders({ folders: props.folders, parentId: props.parentId })}>
    {(folder) => (
      <div>
        <button
          type="button"
          class="flex w-full items-center gap-2 rounded-md py-1.5 pr-2 text-left text-sm hover:bg-muted"
          classList={{ 'bg-muted font-medium': props.location === folder.id }}
          style={{ 'padding-left': `${props.depth * 12 + 8}px` }}
          onClick={() => props.onSelect(folder.id)}
        >
          <div class="i-tabler-folder size-4 shrink-0 text-muted-foreground" />
          <span class="min-w-0 flex-1 truncate">{folder.name}</span>
          <span class="text-xs text-muted-foreground">{folder.documentCount}</span>
        </button>
        <FolderTreeNodes
          folders={props.folders}
          parentId={folder.id}
          depth={props.depth + 1}
          location={props.location}
          onSelect={props.onSelect}
        />
      </div>
    )}
  </For>
);

const FolderTree: Component<{
  folders: Folder[];
  location: FolderLocation;
  onSelect: (location: FolderLocation) => void;
}> = (props) => {
  const { t } = useI18n();

  return (
    <nav aria-label={t('folders.tree')} class="flex flex-col gap-0.5">
      <button
        type="button"
        class="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
        classList={{ 'bg-muted font-medium': props.location === 'all' }}
        onClick={() => props.onSelect('all')}
      >
        <div class="i-tabler-files size-4 text-muted-foreground" />
        {t('folders.all')}
      </button>
      <button
        type="button"
        class="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
        classList={{ 'bg-muted font-medium': props.location === 'root' }}
        onClick={() => props.onSelect('root')}
      >
        <div class="i-tabler-folder-off size-4 text-muted-foreground" />
        {t('folders.root')}
      </button>
      <FolderTreeNodes
        folders={props.folders}
        parentId={null}
        depth={0}
        location={props.location}
        onSelect={props.onSelect}
      />
    </nav>
  );
};

export const FoldersBrowser: Component<{
  organizationId: string;
  location: FolderLocation;
  onLocationChange: (location: FolderLocation) => void;
  children: JSX.Element;
}> = (props) => {
  const { t } = useI18n();
  const { confirm } = useConfirmModal();
  const [getTreeOpen, setTreeOpen] = createSignal(false);
  const [getNameDialog, setNameDialog] = createSignal<
    { mode: 'create'; parentId: string | null } | { mode: 'rename'; folder: Folder } | undefined
  >();
  const [getName, setName] = createSignal('');
  const [getMoveOpen, setMoveOpen] = createSignal(false);

  const foldersQuery = useQuery(() => ({
    queryKey: ['organizations', props.organizationId, 'folders'],
    queryFn: async () => fetchOrganizationFolders({ organizationId: props.organizationId }),
  }));

  const getFolders = () => foldersQuery.data?.folders ?? [];
  const getCurrentFolder = createMemo(() =>
    props.location === 'all' || props.location === 'root'
      ? undefined
      : getFolders().find((folder) => folder.id === props.location),
  );

  createEffect(() => {
    const location = props.location;
    const folders = foldersQuery.data?.folders;
    if (!folders || location === 'all' || location === 'root') {
      return;
    }

    if (!folders.some((folder) => folder.id === location)) {
      props.onLocationChange('all');
    }
  });

  const getCrumbs = createMemo(() => {
    const current = getCurrentFolder();
    return current ? breadcrumbFolders({ folders: getFolders(), folderId: current.id }) : [];
  });

  const getCards = createMemo(() =>
    childFolders({
      folders: getFolders(),
      parentId: getCurrentFolder()?.id ?? null,
    }),
  );

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ['organizations', props.organizationId, 'folders'],
      }),
      queryClient.invalidateQueries({
        queryKey: ['organizations', props.organizationId, 'documents'],
      }),
    ]);
  };

  const saveMutation = useMutation(() => ({
    mutationFn: async () => {
      const dialog = getNameDialog();
      const name = getName().trim();
      if (!dialog || name.length === 0) {
        return;
      }

      if (dialog.mode === 'create') {
        await createFolder({
          organizationId: props.organizationId,
          name,
          parentId: dialog.parentId,
        });
        return;
      }

      await updateFolder({
        organizationId: props.organizationId,
        folderId: dialog.folder.id,
        name,
      });
    },
    onSuccess: async () => {
      const created = getNameDialog()?.mode === 'create';
      setNameDialog(undefined);
      await invalidate();
      createToast({
        type: 'success',
        message: created ? t('folders.create.success') : t('folders.rename.success'),
      });
    },
    onError: () => createToast({ type: 'error', message: t('folders.errors.generic') }),
  }));

  const moveMutation = useMutation(() => ({
    mutationFn: async (parentId: string | null) => {
      const folder = getCurrentFolder();
      if (!folder) {
        return;
      }

      await updateFolder({
        organizationId: props.organizationId,
        folderId: folder.id,
        parentId,
      });
    },
    onSuccess: async () => {
      setMoveOpen(false);
      await invalidate();
      createToast({ type: 'success', message: t('folders.move.success') });
    },
    onError: () => createToast({ type: 'error', message: t('folders.errors.generic') }),
  }));

  const openCreate = () => {
    setName('');
    setNameDialog({ mode: 'create', parentId: getCurrentFolder()?.id ?? null });
  };

  const openRename = () => {
    const folder = getCurrentFolder();
    if (!folder) {
      return;
    }

    setName(folder.name);
    setNameDialog({ mode: 'rename', folder });
  };

  const removeFolder = async () => {
    const folder = getCurrentFolder();
    if (!folder) {
      return;
    }

    const parent = folder.parentId
      ? getFolders().find((item) => item.id === folder.parentId)
      : undefined;
    const confirmed = await confirm({
      title: t('folders.delete.title'),
      message: t('folders.delete.description', {
        name: folder.name,
        destination: parent?.name ?? t('folders.root'),
      }),
      confirmButton: { text: t('folders.delete.confirm'), variant: 'destructive' },
      cancelButton: { text: t('folders.delete.cancel') },
    });

    if (!confirmed) {
      return;
    }

    try {
      await deleteFolder({ organizationId: props.organizationId, folderId: folder.id });
      props.onLocationChange(folder.parentId ?? 'root');
      await invalidate();
      createToast({ type: 'success', message: t('folders.delete.success') });
    } catch {
      createToast({ type: 'error', message: t('folders.errors.generic') });
    }
  };

  const selectLocation = (location: FolderLocation) => {
    setTreeOpen(false);
    props.onLocationChange(location);
  };

  const blockedMoveIds = createMemo(() => {
    const folder = getCurrentFolder();
    if (!folder) {
      return new Set<string>();
    }

    return new Set([
      folder.id,
      ...descendantFolderIds({ folders: getFolders(), folderId: folder.id }),
    ]);
  });

  return (
    <div class="mb-4 flex items-start gap-6">
      <aside class="sticky top-4 hidden w-56 shrink-0 lg:block">
        <FolderTree folders={getFolders()} location={props.location} onSelect={selectLocation} />
      </aside>

      <div class="min-w-0 flex-1">
        <div class="mb-3 flex flex-wrap items-center gap-2">
          <Sheet open={getTreeOpen()} onOpenChange={setTreeOpen}>
            <SheetTrigger class="lg:hidden">
              <Button variant="outline" size="sm">
                <div class="i-tabler-folders size-4 mr-1.5" />
                {t('folders.tree')}
              </Button>
            </SheetTrigger>
            <SheetContent side="left" class="w-72 overflow-y-auto bg-card p-4">
              <FolderTree
                folders={getFolders()}
                location={props.location}
                onSelect={selectLocation}
              />
            </SheetContent>
          </Sheet>

          <nav
            aria-label={t('folders.tree')}
            class="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto text-sm"
          >
            <button
              type="button"
              class="shrink-0 hover:underline"
              onClick={() => selectLocation('all')}
            >
              {t('folders.all')}
            </button>
            <Show when={props.location === 'root'}>
              <span class="text-muted-foreground">/</span>
              <span class="font-medium">{t('folders.root')}</span>
            </Show>
            <For each={getCrumbs()}>
              {(crumb, index) => (
                <span class="flex min-w-0 items-center gap-1">
                  <span class="text-muted-foreground">/</span>
                  <button
                    type="button"
                    class={cn(
                      'shrink-0 truncate hover:underline',
                      index() === getCrumbs().length - 1 && 'font-medium',
                    )}
                    onClick={() => selectLocation(crumb.id)}
                  >
                    {crumb.name}
                  </button>
                </span>
              )}
            </For>
          </nav>

          <div class="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={openCreate}>
              <div class="i-tabler-folder-plus size-4 mr-1.5" />
              {getCurrentFolder() ? t('folders.create-subfolder') : t('folders.create')}
            </Button>
            <Show when={getCurrentFolder()}>
              <Button variant="outline" size="sm" onClick={openRename}>
                {t('folders.rename')}
              </Button>
              <Button variant="outline" size="sm" onClick={() => setMoveOpen(true)}>
                {t('folders.move')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                class="text-red-500"
                onClick={() => void removeFolder()}
              >
                {t('folders.delete')}
              </Button>
            </Show>
          </div>
        </div>

        <Show when={getCards().length > 0}>
          <div class="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
            <For each={getCards()}>
              {(folder) => (
                <button
                  type="button"
                  class="flex min-w-0 items-center gap-2 rounded-lg border bg-card px-3 py-3 text-left hover:bg-muted"
                  onClick={() => selectLocation(folder.id)}
                >
                  <div class="i-tabler-folder size-5 shrink-0 text-primary" />
                  <span class="min-w-0">
                    <span class="block truncate text-sm font-medium">{folder.name}</span>
                    <span class="block text-xs text-muted-foreground">
                      {t('folders.document-count', { count: folder.documentCount })}
                    </span>
                  </span>
                </button>
              )}
            </For>
          </div>
        </Show>

        {props.children}

        <Dialog
          open={getNameDialog() !== undefined}
          onOpenChange={(open) => {
            if (!open) {
              setNameDialog(undefined);
            }
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {getNameDialog()?.mode === 'rename'
                  ? t('folders.rename.title')
                  : t('folders.create.title')}
              </DialogTitle>
            </DialogHeader>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                saveMutation.mutate();
              }}
            >
              <TextFieldRoot>
                <TextFieldLabel for="folder-name">{t('folders.create.name')}</TextFieldLabel>
                <TextField
                  id="folder-name"
                  value={getName()}
                  onInput={(event) => setName(event.currentTarget.value)}
                  autofocus
                />
              </TextFieldRoot>
              <DialogFooter class="mt-4">
                <Button
                  type="submit"
                  disabled={getName().trim().length === 0}
                  isLoading={saveMutation.isPending}
                >
                  {getNameDialog()?.mode === 'rename'
                    ? t('folders.rename.submit')
                    : t('folders.create.submit')}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        <Dialog open={getMoveOpen()} onOpenChange={setMoveOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('folders.move.title')}</DialogTitle>
            </DialogHeader>
            <div class="max-h-80 overflow-y-auto rounded-md border">
              <button
                type="button"
                class="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted"
                disabled={moveMutation.isPending}
                onClick={() => moveMutation.mutate(null)}
              >
                <div class="i-tabler-folder-off size-4" />
                {t('folders.root')}
              </button>
              <For each={getFolders()}>
                {(folder) => (
                  <button
                    type="button"
                    class="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted disabled:opacity-40"
                    disabled={blockedMoveIds().has(folder.id) || moveMutation.isPending}
                    onClick={() => moveMutation.mutate(folder.id)}
                  >
                    <div class="i-tabler-folder size-4" />
                    <span class="truncate">{folder.name}</span>
                  </button>
                )}
              </For>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setMoveOpen(false)}>
                {t('folders.delete.cancel')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
};
