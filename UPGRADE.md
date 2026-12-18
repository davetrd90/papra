# Reapplying document previews on a newer Papra release

This fork is Papra **26.7.1** (`@papra/app@26.7.1`, commit `3078ac59e953ee9a96e8f5ad7a967ae39e594037`) plus a document-preview grid and an Android image-viewer fix. It is meant to be reapplied when you move to a newer upstream release. Nothing here is deployed for you.

## What changed

- Server generates three WebP previews per document (`thumb` 96px tall, `card` 400px wide, `preview` 1200px wide) with the libraries Papra already ships: `@napi-rs/canvas`, `unpdf`, and `sharp`. No new native dependency was added, so the same x86_64 image still runs on a CPU without AVX (Intel N5105).
- PDFs use the rendered first page. Raster images use the picture itself (EXIF rotation applied). SVG and other types have no bitmap and the clients show an icon card.
- Previews are stored next to the document, encrypted the same way, and served at `GET /api/organizations/:organizationId/documents/:documentId/previews/:variant` (`thumb`, `card`, or `preview`).
- Existing documents are filled in lazily: the first request claims generation and queues `generate-document-previews`. New uploads queue the same task. A failed preview is retried once. Set `DOCUMENT_PREVIEWS_ENABLED=false` to turn the feature off.
- The web documents screen defaults to a card grid and keeps the list behind the toggle. The choice is stored per user and organization (`documents_view_preferences`), including an optional per-tag override. Press Space for the quick-look overlay.
- The Android app (`Papra Previews`, package `app.papra.android.previews`) uses the `card` thumbnail in a 2-column grid, keeps list view, and fits images to the screen with pinch-zoom and pan.

The preview implementation was ported from [czepter/papra@feat/upstream-document-previews](https://github.com/czepter/papra/tree/feat/upstream-document-previews) (the approach described on [papra-hq/papra#1451](https://github.com/papra-hq/papra/issues/1451)) and cherry-picked onto 26.7.1. The Android grid, the image viewer, the grid default, and this file are local to this fork.

## Database migrations

Applied automatically on container start (`start:with-migrations`), after upstream migration `0028`:

| Migration                         | Table                                 |
| --------------------------------- | ------------------------------------- |
| `0029-document-previews`          | `document_previews`                   |
| `0030-documents-view-preferences` | `documents_view_preferences`          |
| `0031-folders`                    | `folders`, plus `documents.folder_id` |
| `0032-notes`                      | `notes`, `note_tags`, `note_attachments` |
| `0033-note-backgrounds`           | `notes.background`                         |

## Folders

Migration `0031-folders` adds organization-scoped folders. `parent_id` is null for a root folder and can point at another folder, so nesting is not limited to one level. `documents.folder_id` is added as nullable. Existing rows stay unfiled (`folder_id` is null). Deleting a folder does not delete documents: its documents and direct subfolders are moved to the deleted folder's parent, or to the root when the deleted folder was already at the root.

The documents list accepts `folder=all` (default, every document), `folder=root` (unfiled only), or `folder=<folder id>`.

```
GET    /api/organizations/:organizationId/folders
POST   /api/organizations/:organizationId/folders
PATCH  /api/organizations/:organizationId/folders/:folderId
DELETE /api/organizations/:organizationId/folders/:folderId
PUT    /api/organizations/:organizationId/documents/:documentId/folder
POST   /api/organizations/:organizationId/documents/batch/folder
```

Moving a folder into itself or into a descendant returns `folders.cycle`. The web documents page and the Android app (`Papra Previews` 1.3.0, `versionCode` 3, package `app.papra.android.previews`) can browse, create, rename, move, and delete folders, and can move documents from the grid, the list, and the document page.

## Notes

Migration `0032-notes` adds organization-scoped notes. It does not alter `documents` or `folders`. Quick notes, Markdown, `#tags`, checklists, pinning, archiving, attachments, and search are available on the web Notes page and in the Android Notes tab.

To import an active Blinko 1.8 export (recycled notes are skipped):

```bash
pnpm --filter @papra/app-server notes:import-blinko -- \
  --file /path/to/blinko-export.json \
  --organization-id org_xxx
```

Details, including `.bko` zip backups and `--attachments-dir`, are in `apps/papra-server/src/modules/notes/blinko-import.md`. The web Notes page also has **Import from Blinko**.

Android file downloads now strip trailing slashes from the server URL. A saved URL such as `https://papra.davetrd.party/` used to build `https://papra.davetrd.party//api/...`, which missed `/api/*` and returned the web app's HTML instead of the PDF. The slash is removed on login, when the URL is read back from storage, and in every URL builder.

Back up `app-data` before upgrading. The first time each old document is shown, the server reads the original file and writes the WebP variants. That is CPU work (PDF rasterization in particular) and happens a few documents at a time as the phone scrolls.

## How to reapply on a newer release

1. Check out the new upstream tag, for example `@papra/app@26.8.0`, on a new branch in this fork. Do not start from `main` if `main` is ahead of the image you run.
2. If upstream still does not ship previews, cherry-pick the preview commits from this branch (the `feat(lecture)` and `feat(documents)` commits) and then the Android commits. Resolve conflicts in `documents.usecases.ts`, `documents.routes.ts`, `tasks.definitions.ts`, `server.routes.ts`, and `migrations.registry.ts` by keeping upstream behavior and re-attaching the preview calls.
3. **Renumber** `0029`, `0030`, `0031`, and `0032` so they come after the latest upstream migration. Update the file names, the migration `id`s, and `migrations.registry.ts`. If you reuse `0029` after upstream has its own `0029`, startup will fail or skip a real migration. Keep `0031-folders` before `0032-notes`, and keep `documents.folder_id` nullable so old documents stay unfiled.
4. Keep `DOCUMENT_PREVIEWS_ENABLED` defaulting to `true`. Do not add a native package. If a future release bumps `sharp`, `@napi-rs/canvas`, or `unpdf`, keep using that release's versions.
5. Re-apply the Android edits if the mobile app moved: `app.config.ts` (name `Papra Previews`, package `app.papra.android.previews`, `versionCode` higher than the installed build), the folder screens, `documents-list`, `document-preview`, `zoomable-image`, and `document-view.screen.tsx`. Keep the trailing-slash normalization in `config.models.ts` and `documents.services.ts`. The store app stays `app.papra.android`, so this build can be installed beside it. Server URL entry still accepts `https://papra.davetrd.party` and `https://papra.davetrd.party/`.
6. Build the rootless image from `packages/app/Dockerfile.rootless` (same file upstream uses for `ghcr.io/papra-hq/papra:<version>-rootless`) and tag it `ghcr.io/davetrd90/papra:<version>-previews`.

```bash
docker build -f packages/app/Dockerfile.rootless \
  --build-arg PAPRA_VERSION=<version>-previews \
  -t ghcr.io/davetrd90/papra:<version>-previews .
```

7. Sign a new APK with the same keystore as the previous Papra Previews install, or uninstall the old sideload first. This signature will never match the Play Store app. The first sideload build is arm64-v8a only (Galaxy S26 Ultra), alias `papra-previews`, store/key password `paprapreviews`. Keep that keystore (`papra-previews.keystore`) so later APKs install over the existing app.

## Deploy notes (do this yourself)

- Replace the image tag only. Keep your existing volume for `/app/app-data` so the database and files survive. Migrations run on boot.
- The first browse of a large library will spend CPU on the N5105 while previews are created. Scrolling stays on the small WebP files after that.
- `DOCUMENT_PREVIEWS_ENABLED=false` disables generation and the preview route without dropping the tables.
- Do not point this image at a database that later ran a newer upstream migration with the same numbers.
