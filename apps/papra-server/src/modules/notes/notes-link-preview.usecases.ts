import type { Database } from '../app/database/database.types';
import { lookup } from 'node:dns/promises';
import { Agent, fetch as undiciFetch } from 'undici';
import { and, eq, inArray } from 'drizzle-orm';
import { isIpSsrfSafe } from '../shared/ssrf/ssrf.models';
import { noteLinksTable } from './notes.table';
import {
  assertPublicHttpUrl,
  extractNoteUrls,
  fallbackPreview,
  isHostnameOnlyPreview,
  LINK_PREVIEW_BUDGET_MS,
  LINK_PREVIEW_MAX_HOPS,
  parseLinkHtml,
  readLimitedText,
  type LinkPreview,
} from './notes-link-preview.models';

const RETRY_AFTER_MS = 10 * 60 * 1000;
const FETCH_CONCURRENCY = 4;

export async function syncNoteLinks({
  noteId,
  organizationId,
  content,
  db,
  fetchImpl,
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

  const now = Date.now();
  const fresh = new Set(
    existing
      .filter((link) => {
        const failed = isHostnameOnlyPreview(link);
        const expired = now - link.createdAt.getTime() > RETRY_AFTER_MS;
        return keep.has(link.url) && !(failed && expired);
      })
      .map((link) => link.url),
  );
  const expired = existing.filter((link) => keep.has(link.url) && !fresh.has(link.url));

  if (expired.length > 0) {
    await db.delete(noteLinksTable).where(inArray(noteLinksTable.id, expired.map((link) => link.id)));
  }

  await mapLimit(
    urls.filter((url) => !fresh.has(url)),
    FETCH_CONCURRENCY,
    async (url) => {
      const preview = await loadPreview(url, fetchImpl);
      await db
        .insert(noteLinksTable)
        .values({
          noteId,
          organizationId,
          url: preview.url,
          title: preview.title,
          description: preview.description,
          imageUrl: preview.imageUrl,
          siteName: preview.siteName,
          faviconUrl: preview.faviconUrl,
        })
        .onConflictDoNothing();
    },
  );
}

async function loadPreview(url: string, fetchImpl?: typeof fetch): Promise<LinkPreview> {
  const started = Date.now();
  let current: URL;

  try {
    current = (await assertPublicHttpUrl(url)).url;
  } catch {
    return fallbackPreview(url);
  }

  for (let hop = 0; hop <= LINK_PREVIEW_MAX_HOPS; hop += 1) {
    const remaining = LINK_PREVIEW_BUDGET_MS - (Date.now() - started);

    if (remaining <= 0) {
      return fallbackPreview(current.toString());
    }

    try {
      const response = await requestPublicUrl(current, remaining, fetchImpl);
      const location = response.headers.get('location');

      if (location && [301, 302, 303, 307, 308].includes(response.status) && hop < LINK_PREVIEW_MAX_HOPS) {
        current = (await assertPublicHttpUrl(new URL(location, current).toString())).url;
        continue;
      }

      if (!response.ok) {
        return fallbackPreview(current.toString());
      }

      const type = response.headers.get('content-type') ?? '';

      if (!type.includes('html') && !type.includes('text/')) {
        return fallbackPreview(current.toString());
      }

      return parseLinkHtml(await readLimitedText(response), current.toString());
    } catch {
      return fallbackPreview(current.toString());
    }
  }

  return fallbackPreview(current.toString());
}

async function requestPublicUrl(url: URL, timeoutMs: number, fetchImpl?: typeof fetch) {
  if (fetchImpl) {
    return fetchImpl(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'user-agent': 'KeepsakeLinkPreview/1.0' },
    });
  }

  const { addresses } = await assertPublicHttpUrl(url.toString());
  const agent = new Agent({
    connect: {
      lookup: (hostname, _options, callback) => {
        void lookup(hostname, { all: true, verbatim: true })
          .then((resolved) => {
            const allowed = new Set(addresses.map((address) => address.address));
            const chosen = resolved.find(
              (address) => allowed.has(address.address) && isIpSsrfSafe(address.address),
            );

            if (chosen === undefined) {
              callback(new Error('DNS address changed'), '', 4);
              return;
            }

            callback(null, chosen.address, chosen.family);
          })
          .catch((error: Error) => callback(error, '', 4));
      },
    },
  });

  try {
    return await undiciFetch(url, {
      redirect: 'manual',
      dispatcher: agent,
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'user-agent': 'KeepsakeLinkPreview/1.0' },
    });
  } finally {
    await agent.close();
  }
}

async function mapLimit<T>(items: T[], limit: number, task: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (queue.length > 0) {
        const item = queue.shift();

        if (item !== undefined) {
          await task(item);
        }
      }
    }),
  );
}

