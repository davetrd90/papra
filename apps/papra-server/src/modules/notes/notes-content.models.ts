import { createHash } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';
import type { NoteKind } from './notes.constants';
import { NOTE_CONTENT_MAX_LENGTH } from './notes.constants';

const OPEN_TODO_PATTERN = /^[ \t]*[-*+][ \t]+\[ \][ \t]*/m;
const TAG_PATTERN = /(^|[\s([{"'`])#([^\s#]+)/g;
const TRAILING_TAG_PUNCTUATION = /[.,!?;:)\]"'»]+$/u;

export type BlinkoAttachmentDraft = {
  name: string;
  mimeType: string;
  path?: string;
  bytes?: Uint8Array;
};

export type BlinkoNoteDraft = {
  sourceId: string;
  kind: NoteKind;
  content: string;
  isArchived: boolean;
  isPinned: boolean;
  createdAt: Date;
  updatedAt: Date;
  tags: string[];
  attachments: BlinkoAttachmentDraft[];
};

export type BlinkoImportPlan = {
  notes: BlinkoNoteDraft[];
  skippedRecycle: number;
  skippedEmpty: number;
};

export function extractNoteTags(content: string): string[] {
  const withoutFences = content.replace(/```[\s\S]*?```/g, ' ');
  const tags: string[] = [];
  const seen = new Set<string>();

  for (const match of withoutFences.matchAll(TAG_PATTERN)) {
    const raw = match[2]?.replace(TRAILING_TAG_PUNCTUATION, '');

    if (raw === undefined || raw.length === 0 || raw.length > 80) {
      continue;
    }

    const key = raw.toLowerCase();

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    tags.push(raw);
  }

  return tags;
}

export function hasOpenTodo(content: string): boolean {
  const withoutFences = content.replace(/```[\s\S]*?```/g, ' ');
  return OPEN_TODO_PATTERN.test(withoutFences);
}

export function toggleMarkdownTask({ content, index }: { content: string; index: number }): string {
  let seen = 0;

  return content.replace(/\[( |x|X)\]/g, (token) => {
    if (seen !== index) {
      seen += 1;
      return token;
    }

    seen += 1;
    return token.toLowerCase() === '[x]' ? '[ ]' : '[x]';
  });
}

export function ensureTagsInContent({
  content,
  tags,
}: {
  content: string;
  tags: string[];
}): string {
  const present = new Set(extractNoteTags(content).map((tag) => tag.toLowerCase()));
  const missing = tags
    .map((tag) => tag.trim().replace(/^#/, ''))
    .filter((tag) => tag.length > 0 && !present.has(tag.toLowerCase()));

  if (missing.length === 0) {
    return content;
  }

  const suffix = missing.map((tag) => `#${tag}`).join(' ');
  const trimmed = content.trimEnd();

  return trimmed.length === 0 ? suffix : `${trimmed}\n${suffix}`;
}

export function parseBlinkoExport(
  payload: unknown,
  files?: Map<string, Uint8Array>,
): BlinkoImportPlan {
  const fileMap = files ?? new Map<string, Uint8Array>();
  const root = isRecord(payload) ? payload : undefined;
  const records = collectNoteRecords(payload);
  const looseAttachments = collectLooseAttachments(root);

  let skippedRecycle = 0;
  let skippedEmpty = 0;
  const notes: BlinkoNoteDraft[] = [];

  for (const record of records) {
    if (!isRecord(record)) {
      skippedEmpty += 1;
      continue;
    }

    if (isRecycled(record)) {
      skippedRecycle += 1;
      continue;
    }

    const kind = noteKindFromBlinkoType(record.type);
    const explicitTags = readExplicitTags(record);
    const rawContent = readString(record, ['content', 'text', 'markdown']) ?? '';
    const content = ensureTagsInContent({
      content: rawContent.slice(0, NOTE_CONTENT_MAX_LENGTH),
      tags: explicitTags,
    });

    if (content.trim().length === 0) {
      skippedEmpty += 1;
      continue;
    }

    const createdAt = parseTimestamp(record.createdAt ?? record.created_at, new Date());
    const updatedAt = parseTimestamp(record.updatedAt ?? record.updated_at, createdAt);
    const sourceId = readSourceId(record, content);
    const attachmentRecords = attachmentRecordsForNote({ record, looseAttachments });

    notes.push({
      sourceId,
      kind,
      content,
      isArchived: isTruthyFlag(record.isArchived ?? record.is_archived),
      isPinned: isTruthyFlag(record.isTop ?? record.is_top ?? record.isPinned ?? record.pinned),
      createdAt,
      updatedAt: updatedAt.getTime() < createdAt.getTime() ? createdAt : updatedAt,
      tags: mergeTags(extractNoteTags(content), explicitTags),
      attachments: attachmentRecords.map((attachment) => readAttachment({ attachment, fileMap })),
    });
  }

  return { notes, skippedRecycle, skippedEmpty };
}

export function parseBlinkoExportBytes(bytes: Uint8Array): {
  plan: BlinkoImportPlan;
} {
  if (isZip(bytes)) {
    const entries = readZipEntries(bytes);
    const jsonEntry = pickExportJson(entries);

    if (jsonEntry === undefined) {
      throw new Error('Blinko archive does not contain a JSON export');
    }

    const files = new Map<string, Uint8Array>();

    for (const entry of entries) {
      if (entry === jsonEntry) {
        continue;
      }

      files.set(normalizeFileKey(entry.name), entry.data);
      files.set(normalizeFileKey(fileBaseName(entry.name)), entry.data);
    }

    const payload = JSON.parse(new TextDecoder().decode(jsonEntry.data)) as unknown;
    return { plan: parseBlinkoExport(payload, files) };
  }

  const text = new TextDecoder()
    .decode(bytes)
    .replace(/^\uFEFF/, '')
    .trim();

  if (!text.startsWith('{') && !text.startsWith('[')) {
    throw new Error('Blinko export must be JSON or a .bko/.zip archive');
  }

  return { plan: parseBlinkoExport(JSON.parse(text) as unknown) };
}

function collectNoteRecords(payload: unknown): unknown[] {
  if (Array.isArray(payload)) {
    return payload;
  }

  if (!isRecord(payload)) {
    return [];
  }

  for (const key of ['notes', 'data', 'items', 'list']) {
    if (Array.isArray(payload[key])) {
      return payload[key];
    }
  }

  if ('content' in payload || 'type' in payload) {
    return [payload];
  }

  return [];
}

function collectLooseAttachments(root: Record<string, unknown> | undefined): unknown[] {
  if (root === undefined || !Array.isArray(root.attachments)) {
    return [];
  }

  return root.attachments;
}

function attachmentRecordsForNote({
  record,
  looseAttachments,
}: {
  record: Record<string, unknown>;
  looseAttachments: unknown[];
}): Record<string, unknown>[] {
  const nested = Array.isArray(record.attachments) ? record.attachments.filter(isRecord) : [];

  if (nested.length > 0) {
    return nested;
  }

  const noteId = idString(record.id);

  return looseAttachments.filter(isRecord).filter((attachment) => {
    const attachmentNoteId = idString(attachment.noteId ?? attachment.note_id);
    return noteId !== undefined && attachmentNoteId === noteId;
  });
}

function readAttachment({
  attachment,
  fileMap,
}: {
  attachment: Record<string, unknown>;
  fileMap: Map<string, Uint8Array>;
}): BlinkoAttachmentDraft {
  const path = readString(attachment, ['path', 'perfixPath', 'url', 'filePath']);
  const name =
    readString(attachment, ['name', 'fileName', 'filename']) ??
    (path === undefined ? 'attachment' : fileBaseName(path));
  const mimeType =
    readString(attachment, ['type', 'mimeType', 'mime']) ?? 'application/octet-stream';
  const encoded = readString(attachment, ['dataBase64', 'contentBase64', 'base64']);
  const bytes = encoded === undefined ? lookupFile(fileMap, path, name) : decodeBase64(encoded);

  return {
    name,
    mimeType,
    ...(path === undefined ? {} : { path }),
    ...(bytes === undefined ? {} : { bytes }),
  };
}

function lookupFile(
  fileMap: Map<string, Uint8Array>,
  path: string | undefined,
  name: string,
): Uint8Array | undefined {
  const keys = [path, path === undefined ? undefined : fileBaseName(path), name]
    .filter((key): key is string => key !== undefined && key.length > 0)
    .map(normalizeFileKey);

  for (const key of keys) {
    const bytes = fileMap.get(key);

    if (bytes !== undefined) {
      return bytes;
    }
  }

  return undefined;
}

function decodeBase64(value: string): Uint8Array | undefined {
  const dataUrl = value.trim().match(/^data:[^,]*,([\s\S]+)$/);
  const payload = (dataUrl?.[1] ?? value).replace(/\s/g, '');

  if (payload.length === 0 || !/^[A-Za-z0-9+/]+=*$/.test(payload)) {
    return undefined;
  }

  return new Uint8Array(Buffer.from(payload, 'base64'));
}

function readExplicitTags(record: Record<string, unknown>): string[] {
  if (!Array.isArray(record.tags)) {
    return [];
  }

  const tags: string[] = [];

  for (const tag of record.tags) {
    if (typeof tag === 'string') {
      tags.push(tag);
      continue;
    }

    if (!isRecord(tag)) {
      continue;
    }

    const name =
      readString(tag, ['name']) ?? (isRecord(tag.tag) ? readString(tag.tag, ['name']) : undefined);

    if (name !== undefined) {
      tags.push(name);
    }
  }

  return tags;
}

function mergeTags(extracted: string[], explicit: string[]): string[] {
  const merged = [...extracted];
  const seen = new Set(extracted.map((tag) => tag.toLowerCase()));

  for (const tag of explicit) {
    const normalized = tag.trim().replace(/^#/, '');
    const key = normalized.toLowerCase();

    if (normalized.length === 0 || seen.has(key)) {
      continue;
    }

    seen.add(key);
    merged.push(normalized);
  }

  return merged;
}

function noteKindFromBlinkoType(type: unknown): NoteKind {
  if (type === 0 || type === '0' || type === 'blinko' || type === 'BLINKO') {
    return 'blinko';
  }

  return 'note';
}

function isRecycled(record: Record<string, unknown>): boolean {
  return isTruthyFlag(
    record.isRecycle ??
      record.is_recycle ??
      record.isDeleted ??
      record.deleted ??
      record.inRecycleBin,
  );
}

function isTruthyFlag(value: unknown): boolean {
  return value === true || value === 1 || value === '1' || value === 'true';
}

function readSourceId(record: Record<string, unknown>, content: string): string {
  const id = record.id ?? record._id ?? record.noteId;

  if (typeof id === 'string' && id.trim().length > 0) {
    return id.trim();
  }

  if (typeof id === 'number' && Number.isFinite(id)) {
    return String(id);
  }

  return `hash:${createHash('sha256').update(content).digest('hex').slice(0, 24)}`;
}

function parseTimestamp(value: unknown, fallback: Date): Date {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value;
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(value < 1e12 ? value * 1000 : value);
  }

  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = new Date(value);

    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }

    const asNumber = Number(value);

    if (Number.isFinite(asNumber)) {
      return parseTimestamp(asNumber, fallback);
    }
  }

  return fallback;
}

function readString(record: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = record[key];

    if (typeof value === 'string' && value.trim().length > 0) {
      return value;
    }
  }

  return undefined;
}

function idString(value: unknown) {
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }

  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fileBaseName(path: string): string {
  const parts = path.split(/[/\\]/);
  return parts.at(-1) || path;
}

function normalizeFileKey(value: string): string {
  return decodeURIComponentSafe(value).replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
}

function decodeURIComponentSafe(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function isZip(bytes: Uint8Array): boolean {
  return bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

type ZipEntry = { name: string; data: Uint8Array };

function pickExportJson(entries: ZipEntry[]): ZipEntry | undefined {
  const jsonEntries = entries.filter((entry) => entry.name.toLowerCase().endsWith('.json'));
  const preferred = jsonEntries.find((entry) =>
    /(?:^|\/)(notes|export|data|blinko)\.json$/i.test(entry.name),
  );

  return (
    preferred ?? jsonEntries.toSorted((left, right) => right.data.length - left.data.length)[0]
  );
}

export function readZipEntries(bytes: Uint8Array): ZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocdOffset = findEndOfCentralDirectory(bytes);

  if (eocdOffset < 0) {
    throw new Error('Blinko archive is not a valid zip file');
  }

  const entryCount = view.getUint16(eocdOffset + 10, true);
  const centralDirectoryOffset = view.getUint32(eocdOffset + 16, true);
  const entries: ZipEntry[] = [];
  let cursor = centralDirectoryOffset;

  for (let index = 0; index < entryCount; index += 1) {
    if (view.getUint32(cursor, true) !== 0x02014b50) {
      break;
    }

    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
    cursor += 46 + nameLength + extraLength + commentLength;

    if (name.endsWith('/')) {
      continue;
    }

    const localNameLength = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLength = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLength + localExtraLength;
    const compressed = bytes.subarray(dataStart, dataStart + compressedSize);
    const data = method === 0 ? compressed : method === 8 ? inflateRawSync(compressed) : undefined;

    if (data === undefined) {
      continue;
    }

    entries.push({ name, data });
  }

  return entries;
}

function findEndOfCentralDirectory(bytes: Uint8Array): number {
  const minimum = Math.max(0, bytes.length - 22 - 65_535);

  for (let offset = bytes.length - 22; offset >= minimum; offset -= 1) {
    if (
      bytes[offset] === 0x50 &&
      bytes[offset + 1] === 0x4b &&
      bytes[offset + 2] === 0x05 &&
      bytes[offset + 3] === 0x06
    ) {
      return offset;
    }
  }

  return -1;
}
