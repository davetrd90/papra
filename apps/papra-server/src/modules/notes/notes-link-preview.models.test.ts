import { describe, expect, test } from 'vitest';
import { extractNoteUrls, parseLinkHtml } from './notes-link-preview.models';

describe('note link previews', () => {
  test('pulls http links out of a note and ignores junk', () => {
    expect(extractNoteUrls('See https://example.com/a, and http://news.test/b.')).toEqual([
      'https://example.com/a',
      'http://news.test/b',
    ]);
  });

  test('reads Open Graph title, description, image, and site name', () => {
    const preview = parseLinkHtml(
      `<html><head>
        <title>Fallback</title>
        <meta property="og:title" content="Payroll memo" />
        <meta name="description" content="A short note" />
        <meta property="og:image" content="/cover.jpg" />
        <meta property="og:site_name" content="Example" />
        <link rel="icon" href="/favicon.ico" />
      </head></html>`,
      'https://example.com/memo',
    );

    expect(preview.title).toBe('Payroll memo');
    expect(preview.description).toBe('A short note');
    expect(preview.imageUrl).toBe('https://example.com/cover.jpg');
    expect(preview.siteName).toBe('Example');
    expect(preview.faviconUrl).toBe('https://example.com/favicon.ico');
  });
});
