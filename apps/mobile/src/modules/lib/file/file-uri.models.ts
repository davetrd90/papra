export function toReadableFileUri(uri: string): string {
  if (
    uri.startsWith('content://') ||
    uri.startsWith('ph://') ||
    uri.startsWith('assets-library://')
  ) {
    return uri;
  }

  let path = uri;
  const scheme = 'file://';

  if (uri.startsWith('file://')) {
    path = uri.slice('file://'.length);
  } else if (/^[a-z][a-z0-9+.-]*:\/\//i.test(uri)) {
    return uri;
  }

  const encoded = path
    .split('/')
    .map((segment) => encodeFileUriSegment(segment))
    .join('/');

  return `${scheme}${encoded}`;
}

function hasNonAscii(value: string) {
  for (const character of value) {
    if (character.charCodeAt(0) > 127) {
      return true;
    }
  }

  return false;
}

function encodeFileUriSegment(segment: string) {
  try {
    return encodeURIComponent(decodeURIComponent(segment));
  } catch {
    return encodeURIComponent(segment);
  }
}

export function fileUriHasUnsafeCharacters(uri: string): boolean {
  if (
    uri.startsWith('content://') ||
    uri.startsWith('ph://') ||
    uri.startsWith('assets-library://')
  ) {
    return false;
  }

  const path = uri.startsWith('file://') ? uri.slice('file://'.length) : uri;
  return /[#?\s%[\]]/.test(path) || hasNonAscii(path);
}

export function buildUploadFileDescriptor({
  uri,
  name,
  type,
}: {
  uri: string;
  name: string;
  type?: string | null;
}) {
  return {
    uri: toReadableFileUri(uri),
    name,
    type: type ?? 'application/octet-stream',
  };
}
