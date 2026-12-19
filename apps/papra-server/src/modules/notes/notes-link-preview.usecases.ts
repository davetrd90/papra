import type { Database } from '../app/database/database.types';
import { and, eq, inArray } from 'drizzle-orm';
import { noteLinksTable } from './notes.table';
import { assertPublicHttpUrl, extractNoteUrls, parseLinkHtml, type LinkPreview } from './notes-link-preview.models';

export async function syncNoteLinks({
  noteId,
  organizationId,
  content,
  db,
  fetchImpl = fetch,
}: {
  noteId: string;
  organizationId: string;
  content: string;
  db: Database;
  fetchImpl?: typeof fetch;
}) {
  const urls = extractNoteUrls(content);
  const existing = await db
    .select()
    .from(noteLinksTable)
    .where(and(eq(noteLinksTable.noteId, noteId), eq(noteLinksTable.organizationId, organizationId)));

  const keep = new Set(urls);
  const stale = existing.filter((link) => !keep.has(link.url)).map((link) => link.id);

  if (stale.length > 0) {
    await db.delete(noteLinksTable).where(inArray(noteLinksTable.id, stale));
  }

  const known = new Set(existing.map((link) => link.url));

  for (const url of urls) {
    if (known.has(url)) {
      continue;
    }

    const preview = await loadPreview(url, fetchImpl);
    await db.insert(noteLinksTable).values({
      noteId,
      organizationId,
      url,
      title: preview.title,
      description: preview.description,
      imageUrl: preview.imageUrl,
      siteName: preview.siteName,
      faviconUrl: preview.faviconUrl,
    });
  }
}

async function loadPreview(url: string, fetchImpl: typeof fetch): Promise<LinkPreview> {
  const fallback = fallbackPreview(url);

  try {
    const safeUrl = await assertPublicHttpUrl(url);
    const response = await fetchImpl(safeUrl, {
      redirect: 'manual',
      signal: AbortSignal.timeout(4_000),
      headers: { 'user-agent': 'KeepsakeLinkPreview/1.0' },
    });

    if (!response.ok) {
      return fallback;
    }

    const type = response.headers.get('content-type') ?? '';

    if (!type.includes('html') && !type.includes('text/')) {
      return fallback;
    }

    const html = (await response.text()).slice(0, 200_000);
    return parseLinkHtml(html, safeUrl.toString());
  } catch {
    return fallback;
  }
}

function fallbackPreview(url: string): LinkPreview {
  try {
    const parsed = new URL(url);
    return {
      url,
      title: parsed.hostname,
      description: '',
      imageUrl: null,
      siteName: parsed.hostname,
      faviconUrl: null,
    };
  } catch {
    return { url, title: url, description: '', imageUrl: null, siteName: null, faviconUrl: null };
  }
}
