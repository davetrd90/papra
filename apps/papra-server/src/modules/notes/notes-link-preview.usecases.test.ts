import { describe, expect, test } from 'vitest';
import { syncNoteLinks } from './notes-link-preview.usecases';

describe('syncNoteLinks redirects', () => {
  test('follows a public redirect and refuses a hop onto a private address', async () => {
    const stored: { url: string; title: string }[] = [];
    const db = {
      select: () => ({
        from: () => ({
          where: async () => [],
        }),
      }),
      delete: () => ({
        where: async () => undefined,
      }),
      insert: () => ({
        values: (value: { url: string; title: string }) => ({
          onConflictDoNothing: async () => {
            stored.push(value);
          },
        }),
      }),
    };

    const fetchImpl = (async (input: URL | string) => {
      const href = input instanceof URL ? input.toString() : String(input);

      if (href.endsWith('/start')) {
        return new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/secret' } });
      }

      if (href.endsWith('/public')) {
        return new Response(null, { status: 302, headers: { location: '/landed' } });
      }

      return new Response('<title>Landed page</title>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    }) as typeof fetch;

    await syncNoteLinks({
      noteId: 'nte_1',
      organizationId: 'org_1',
      content: 'https://example.com/start https://example.com/public',
      db: db as never,
      fetchImpl,
    });

    expect(stored.map((item) => item.url).sort()).toEqual([
      'https://example.com/landed',
      'https://example.com/start',
    ]);
    expect(stored.find((item) => item.url.endsWith('/landed'))?.title).toBe('Landed page');
    expect(stored.find((item) => item.url.endsWith('/start'))?.title).toBe('example.com');
  });
});
