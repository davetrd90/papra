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

| Migration                         | Table                        |
| --------------------------------- | ---------------------------- |
| `0029-document-previews`          | `document_previews`          |
| `0030-documents-view-preferences` | `documents_view_preferences` |

Back up `app-data` before upgrading. The first time each old document is shown, the server reads the original file and writes the WebP variants. That is CPU work (PDF rasterization in particular) and happens a few documents at a time as the phone scrolls.

## How to reapply on a newer release

1. Check out the new upstream tag, for example `@papra/app@26.8.0`, on a new branch in this fork. Do not start from `main` if `main` is ahead of the image you run.
2. If upstream still does not ship previews, cherry-pick the preview commits from this branch (the `feat(lecture)` and `feat(documents)` commits) and then the Android commits. Resolve conflicts in `documents.usecases.ts`, `documents.routes.ts`, `tasks.definitions.ts`, `server.routes.ts`, and `migrations.registry.ts` by keeping upstream behavior and re-attaching the preview calls.
3. **Renumber** `0029` and `0030` so they come after the latest upstream migration. Update the file names, the migration `id`s, and `migrations.registry.ts`. If you reuse `0029` after upstream has its own `0029`, startup will fail or skip a real migration.
4. Keep `DOCUMENT_PREVIEWS_ENABLED` defaulting to `true`. Do not add a native package. If a future release bumps `sharp`, `@napi-rs/canvas`, or `unpdf`, keep using that release's versions.
5. Re-apply the Android edits if the mobile app moved: `app.config.ts` (name `Papra Previews`, package `app.papra.android.previews`), `documents-list`, `document-preview`, `zoomable-image`, and `document-view.screen.tsx`. The store app stays `app.papra.android`, so this build can be installed beside it. Server URL entry is unchanged and still accepts `https://papra.davetrd.party`.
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
