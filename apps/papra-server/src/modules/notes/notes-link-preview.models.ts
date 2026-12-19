import { lookup } from 'node:dns/promises';
import { isIpSsrfSafe } from '../shared/ssrf/ssrf.models';

const URL_PATTERN = /https?:\/\/[^\s<>"']+/gi;
export const LINK_PREVIEW_BYTE_CAP = 256 * 1024;
export const LINK_PREVIEW_MAX_HOPS = 5;
export const LINK_PREVIEW_BUDGET_MS = 3_000;
const ALLOWED_PORTS = new Set(['', '80', '443']);

export type LinkPreview = {
  url: string;
  title: string;
  description: string;
  imageUrl: string | null;
  siteName: string | null;
  faviconUrl: string | null;
};

export type ResolvedAddress = { address: string; family: 4 | 6 };

export function extractNoteUrls(content: string) {
  const found = new Set<string>();

  for (const match of content.matchAll(URL_PATTERN)) {
    const cleaned = trimUrlTail(match[0] ?? '');

    try {
      const url = new URL(cleaned);

      if ((url.protocol === 'http:' || url.protocol === 'https:') && ALLOWED_PORTS.has(url.port)) {
        found.add(url.toString());
      }
    } catch {
      // Skip text that only looks a little like a URL.
    }
  }

  return [...found].slice(0, 8);
}

export function trimUrlTail(raw: string) {
  let value = raw.replace(/[.,;]+$/g, '');

  while (value.endsWith(')') && count(value, ')') > count(value, '(')) {
    value = value.slice(0, -1);
  }

  return value;
}

export function parseLinkHtml(html: string, pageUrl: string): LinkPreview {
  const url = new URL(pageUrl);
  const title = metaContent(html, 'og:title') ?? tagText(html, 'title') ?? url.hostname;
  const description = metaContent(html, 'og:description') ?? metaContent(html, 'description') ?? '';
  const image = metaContent(html, 'og:image') ?? metaContent(html, 'twitter:image');
  const siteName = metaContent(html, 'og:site_name') ?? url.hostname;
  const icon = linkHref(html, 'icon') ?? new URL('/favicon.ico', url).toString();

  return {
    url: pageUrl,
    title: decodeHtml(title).slice(0, 180),
    description: decodeHtml(description).slice(0, 280),
    imageUrl: absoluteUrl(image, url),
    siteName: decodeHtml(siteName).slice(0, 80),
    faviconUrl: absoluteUrl(icon, url),
  };
}

export async function resolvePublicAddresses(hostname: string): Promise<ResolvedAddress[]> {
  const addresses = await lookup(hostname, { all: true, verbatim: true });
  const safe = addresses.filter((address) => isIpSsrfSafe(address.address));

  if (addresses.length === 0 || safe.length !== addresses.length) {
    throw new Error('That link points at a private address');
  }

  return safe.map((address) => ({
    address: address.address,
    family: address.family === 6 ? 6 : 4,
  }));
}

export function attachmentContentHeaders(mimeType: string, fileName: string) {
  const inline = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/avif',
    'audio/webm',
    'audio/mpeg',
    'audio/mp4',
    'audio/aac',
    'audio/wav',
    'application/pdf',
  ]).has(mimeType);

  return {
    'Content-Type': inline ? mimeType : 'application/octet-stream',
    'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    ...(inline ? { 'Content-Security-Policy': 'sandbox' } : {}),
  };
}

export async function assertPublicHttpUrl(rawUrl: string) {
  const url = new URL(rawUrl);

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only http links can be previewed');
  }

  if (url.username || url.password || !ALLOWED_PORTS.has(url.port)) {
    throw new Error('That link is not allowed');
  }

  const addresses = await resolvePublicAddresses(url.hostname);
  return { url, addresses };
}

export async function readLimitedText(response: Response, maxBytes = LINK_PREVIEW_BYTE_CAP) {
  const reader = response.body?.getReader();

  if (reader === undefined) {
    return '';
  }

  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();

      if (done || value === undefined) {
        break;
      }

      const room = maxBytes - total;
      const slice = value.byteLength > room ? value.subarray(0, room) : value;
      chunks.push(slice);
      total += slice.byteLength;

      if (value.byteLength > room) {
        await reader.cancel();
        break;
      }
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(total);
  let offset = 0;

  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder().decode(merged);
}

export function fallbackPreview(url: string): LinkPreview {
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

export function isHostnameOnlyPreview(preview: { title: string; description: string; imageUrl: string | null; siteName: string | null; url: string }) {
  try {
    return preview.imageUrl === null && preview.description === '' && preview.title === new URL(preview.url).hostname;
  } catch {
    return false;
  }
}

function metaContent(html: string, name: string) {
  const pattern = new RegExp(
    `<meta[^>]+(?:property|name)=["']${name}["'][^>]*>|<meta[^>]+content=["'][^"']+["'][^>]*(?:property|name)=["']${name}["'][^>]*>`,
    'i',
  );
  const tag = html.match(pattern)?.[0];
  return tag?.match(/content=["']([^"']+)["']/i)?.[1];
}

function tagText(html: string, tag: string) {
  return html.match(new RegExp(`<${tag}[^>]*>([^<]+)</${tag}>`, 'i'))?.[1];
}

function linkHref(html: string, rel: string) {
  const tag = html.match(new RegExp(`<link[^>]+rel=["'][^"']*${rel}[^"']*["'][^>]*>`, 'i'))?.[0];
  return tag?.match(/href=["']([^"']+)["']/i)?.[1];
}

function absoluteUrl(value: string | undefined, page: URL) {
  if (value === undefined || value.length === 0) {
    return null;
  }

  try {
    const url = new URL(decodeHtml(value), page);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

export function decodeHtml(value: string) {
  return value
    .replace(/&#(\d+);/g, (_, digits: string) => String.fromCodePoint(Number(digits)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();
}

function count(value: string, character: string) {
  return value.split(character).length - 1;
}
