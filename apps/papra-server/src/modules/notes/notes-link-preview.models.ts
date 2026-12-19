import { lookup } from 'node:dns/promises';
import { isIpSsrfSafe } from '../shared/ssrf/ssrf.models';

const URL_PATTERN = /https?:\/\/[^\s<>"']+/gi;

export type LinkPreview = {
  url: string;
  title: string;
  description: string;
  imageUrl: string | null;
  siteName: string | null;
  faviconUrl: string | null;
};

export function extractNoteUrls(content: string) {
  const found = new Set<string>();

  for (const match of content.matchAll(URL_PATTERN)) {
    const cleaned = match[0]?.replace(/[),.;]+$/g, '');

    if (cleaned === undefined) {
      continue;
    }

    try {
      const url = new URL(cleaned);

      if (url.protocol === 'http:' || url.protocol === 'https:') {
        found.add(url.toString());
      }
    } catch {
      // Skip text that only looks a little like a URL.
    }
  }

  return [...found].slice(0, 8);
}

export function parseLinkHtml(html: string, pageUrl: string): LinkPreview {
  const url = new URL(pageUrl);
  const title = metaContent(html, 'og:title') ?? tagText(html, 'title') ?? url.hostname;
  const description = metaContent(html, 'og:description') ?? metaContent(html, 'description') ?? '';
  const image = metaContent(html, 'og:image') ?? metaContent(html, 'twitter:image');
  const siteName = metaContent(html, 'og:site_name') ?? url.hostname;
  const icon = linkHref(html, 'icon') ?? `https://${url.hostname}/favicon.ico`;

  return {
    url: pageUrl,
    title: decode(title).slice(0, 180),
    description: decode(description).slice(0, 280),
    imageUrl: absoluteUrl(image, url),
    siteName: decode(siteName).slice(0, 80),
    faviconUrl: absoluteUrl(icon, url),
  };
}

export async function assertPublicHttpUrl(rawUrl: string) {
  const url = new URL(rawUrl);

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only http links can be previewed');
  }

  if (url.username || url.password) {
    throw new Error('Links with credentials are blocked');
  }

  const addresses = await lookup(url.hostname, { all: true, verbatim: true });

  if (addresses.length === 0 || addresses.some((address) => !isIpSsrfSafe(address.address))) {
    throw new Error('That link points at a private address');
  }

  return url;
}

function metaContent(html: string, name: string) {
  const pattern = new RegExp(
    `<meta[^>]+(?:property|name)=["']${name}["'][^>]*>|<meta[^>]+content=["'][^"']+["'][^>]*(?:property|name)=["']${name}["'][^>]*>`,
    'i',
  );
  const tag = html.match(pattern)?.[0];

  if (tag === undefined) {
    return undefined;
  }

  return tag.match(/content=["']([^"']+)["']/i)?.[1];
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
    return new URL(decode(value), page).toString();
  } catch {
    return null;
  }
}

function decode(value: string) {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}
