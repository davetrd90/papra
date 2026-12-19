import { describe, expect, test } from 'vitest';
import { attachmentContentHeaders, assertPublicHttpUrl, extractNoteUrls, parseLinkHtml, readLimitedText } from './notes-link-preview.models';

describe('note link previews', () => {
  test('pulls http links out of a note and ignores junk', () => {
    expect(extractNoteUrls('See https://example.com/a, and http://news.test/b.')).toEqual([
      'https://example.com/a',
      'http://news.test/b',
    ]);
    expect(extractNoteUrls('https://en.wikipedia.org/wiki/Keep_(note)')).toEqual([
      'https://en.wikipedia.org/wiki/Keep_(note)',
    ]);
  });

  test('decodes numeric HTML entities and keeps the page port on the favicon', () => {
    const preview = parseLinkHtml(
      '<title>It&#8217;s ready</title><meta property="og:image" content="javascript:alert(1)" />',
      'https://example.com:8443/note',
    );

    expect(preview.title).toBe('It’s ready');
    expect(preview.imageUrl).toBeNull();
    expect(preview.faviconUrl).toBe('https://example.com:8443/favicon.ico');
  });

  test('stops reading a preview body after 256 KB', async () => {
    const chunk = new Uint8Array(100_000).fill(97);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(chunk);
        controller.enqueue(chunk);
        controller.enqueue(chunk);
        controller.close();
      },
    });

    const text = await readLimitedText(new Response(stream));
    expect(text.length).toBe(256 * 1024);
  });

  test('forces SVG downloads and rejects private or non-http preview targets', async () => {
    const headers = attachmentContentHeaders('image/svg+xml', 'note.svg');
    expect(headers['Content-Type']).toBe('application/octet-stream');
    expect(headers['Content-Disposition']).toContain('attachment');
    expect(attachmentContentHeaders('image/png', 'a.png')['Content-Security-Policy']).toBe('sandbox');
    await expect(assertPublicHttpUrl('javascript:alert(1)')).rejects.toThrow();
    await expect(assertPublicHttpUrl('http://127.0.0.1/secret')).rejects.toThrow();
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
