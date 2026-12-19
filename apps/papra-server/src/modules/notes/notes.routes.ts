import type { RouteDefinitionContext } from '../app/server.types';
import { Readable } from 'node:stream';
import * as v from 'valibot';
import { requireAuthentication } from '../app/auth/auth.middleware';
import { getUser } from '../app/auth/auth.models';
import { documentIdSchema } from '../documents/documents.schemas';
import { organizationIdSchema } from '../organizations/organization.schemas';
import { createOrganizationsRepository } from '../organizations/organizations.repository';
import { ensureUserIsInOrganization } from '../organizations/organizations.usecases';
import { getFileStreamFromMultipartForm } from '../shared/streams/file-upload';
import { validateJsonBody, validateParams, validateQuery } from '../shared/validation/validation';
import { NOTE_ATTACHMENT_MAX_BYTES } from './notes.constants';
import { createInvalidBlinkoExportError, createNoteNotFoundError } from './notes.errors';
import { createNotesRepository } from './notes.repository';
import {
  listNotesQuerySchema,
  noteAttachmentIdSchema,
  noteIdSchema,
  createNoteBodySchema,
  updateNoteBodySchema,
} from './notes.schemas';
import { createKeepsakeAiClient } from './notes-ai.client';
import { assistNote, findDocumentsForNote, transcribeNoteAudio } from './notes-ai.usecases';
import {
  addOrganizationNoteAttachment,
  createOrganizationNote,
  deleteOrganizationNote,
  deleteOrganizationNoteAttachment,
  getOrganizationNoteAttachmentFile,
  importBlinkoNotes,
  listOrganizationNotes,
  updateOrganizationNote,
} from './notes.usecases';

const noteAiActionSchema = v.picklist(['cleanup', 'summarize', 'checklist', 'tags', 'prompt']);

export function registerNotesRoutes(context: RouteDefinitionContext) {
  setupNoteAiRoutes(context);
  setupListNotesRoute(context);
  setupCreateNoteRoute(context);
  setupImportBlinkoNotesRoute(context);
  setupGetNoteRoute(context);
  setupUpdateNoteRoute(context);
  setupDeleteNoteRoute(context);
  setupAddNoteAttachmentRoute(context);
  setupGetNoteAttachmentRoute(context);
  setupDeleteNoteAttachmentRoute(context);
}

function setupListNotesRoute({ app, db }: RouteDefinitionContext) {
  app.get(
    '/api/organizations/:organizationId/notes',
    requireAuthentication({ apiKeyPermissions: ['documents:read'] }),
    validateParams(v.strictObject({ organizationId: organizationIdSchema })),
    validateQuery(listNotesQuerySchema),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId } = context.req.valid('param');
      const { search, filter, tag } = context.req.valid('query');
      await ensureMember({ db, userId, organizationId });

      const { notes } = await listOrganizationNotes({
        organizationId,
        search,
        filter,
        tag,
        notesRepository: createNotesRepository({ db }),
      });

      return context.json({ notes });
    },
  );
}

function setupCreateNoteRoute({ app, db }: RouteDefinitionContext) {
  app.post(
    '/api/organizations/:organizationId/notes',
    requireAuthentication({ apiKeyPermissions: ['documents:create'] }),
    validateParams(v.strictObject({ organizationId: organizationIdSchema })),
    validateJsonBody(createNoteBodySchema),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId } = context.req.valid('param');
      const { content, kind, background } = context.req.valid('json');
      await ensureMember({ db, userId, organizationId });

      const { note } = await createOrganizationNote({
        organizationId,
        userId,
        content,
        kind,
        background,
        notesRepository: createNotesRepository({ db }),
      });

      return context.json({ note }, 201);
    },
  );
}

function setupImportBlinkoNotesRoute({ app, db, documentsStorageService }: RouteDefinitionContext) {
  app.post(
    '/api/organizations/:organizationId/notes/import',
    requireAuthentication({ apiKeyPermissions: ['documents:create'] }),
    validateParams(v.strictObject({ organizationId: organizationIdSchema })),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId } = context.req.valid('param');
      await ensureMember({ db, userId, organizationId });

      const bytes = await readImportBytes(context.req.raw);

      const { summary } = await importBlinkoNotes({
        organizationId,
        userId,
        bytes,
        notesRepository: createNotesRepository({ db }),
        documentsStorageService,
      });

      return context.json({ summary });
    },
  );
}

function setupGetNoteRoute({ app, db }: RouteDefinitionContext) {
  app.get(
    '/api/organizations/:organizationId/notes/:noteId',
    requireAuthentication({ apiKeyPermissions: ['documents:read'] }),
    validateParams(
      v.strictObject({
        organizationId: organizationIdSchema,
        noteId: noteIdSchema,
      }),
    ),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId, noteId } = context.req.valid('param');
      await ensureMember({ db, userId, organizationId });

      const { note } = await createNotesRepository({ db }).getNote({ noteId, organizationId });

      if (note === undefined) {
        throw createNoteNotFoundError();
      }

      return context.json({ note });
    },
  );
}

function setupUpdateNoteRoute({ app, db }: RouteDefinitionContext) {
  app.patch(
    '/api/organizations/:organizationId/notes/:noteId',
    requireAuthentication({ apiKeyPermissions: ['documents:update'] }),
    validateParams(
      v.strictObject({
        organizationId: organizationIdSchema,
        noteId: noteIdSchema,
      }),
    ),
    validateJsonBody(updateNoteBodySchema),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId, noteId } = context.req.valid('param');
      const body = context.req.valid('json');
      await ensureMember({ db, userId, organizationId });

      const { note } = await updateOrganizationNote({
        noteId,
        organizationId,
        ...body,
        notesRepository: createNotesRepository({ db }),
      });

      return context.json({ note });
    },
  );
}

function setupDeleteNoteRoute({ app, db, documentsStorageService }: RouteDefinitionContext) {
  app.delete(
    '/api/organizations/:organizationId/notes/:noteId',
    requireAuthentication({ apiKeyPermissions: ['documents:delete'] }),
    validateParams(
      v.strictObject({
        organizationId: organizationIdSchema,
        noteId: noteIdSchema,
      }),
    ),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId, noteId } = context.req.valid('param');
      await ensureMember({ db, userId, organizationId });

      await deleteOrganizationNote({
        noteId,
        organizationId,
        notesRepository: createNotesRepository({ db }),
        documentsStorageService,
      });

      return context.body(null, 204);
    },
  );
}

function setupAddNoteAttachmentRoute({ app, db, documentsStorageService }: RouteDefinitionContext) {
  app.post(
    '/api/organizations/:organizationId/notes/:noteId/attachments',
    requireAuthentication({ apiKeyPermissions: ['documents:create'] }),
    validateParams(
      v.strictObject({
        organizationId: organizationIdSchema,
        noteId: noteIdSchema,
      }),
    ),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId, noteId } = context.req.valid('param');
      await ensureMember({ db, userId, organizationId });

      const { fileStream, fileName, mimeType } = await getFileStreamFromMultipartForm({
        body: context.req.raw.body,
        headers: context.req.header(),
        maxFileSize: NOTE_ATTACHMENT_MAX_BYTES,
      });

      const { attachment } = await addOrganizationNoteAttachment({
        noteId,
        organizationId,
        fileStream,
        fileName,
        mimeType,
        notesRepository: createNotesRepository({ db }),
        documentsStorageService,
      });

      return context.json({ attachment }, 201);
    },
  );
}

function setupGetNoteAttachmentRoute({ app, db, documentsStorageService }: RouteDefinitionContext) {
  app.get(
    '/api/organizations/:organizationId/notes/:noteId/attachments/:attachmentId',
    requireAuthentication({ apiKeyPermissions: ['documents:read'] }),
    validateParams(
      v.strictObject({
        organizationId: organizationIdSchema,
        noteId: noteIdSchema,
        attachmentId: noteAttachmentIdSchema,
      }),
    ),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId, noteId, attachmentId } = context.req.valid('param');
      await ensureMember({ db, userId, organizationId });

      const { attachment, fileStream } = await getOrganizationNoteAttachmentFile({
        attachmentId,
        noteId,
        organizationId,
        notesRepository: createNotesRepository({ db }),
        documentsStorageService,
      });

      const inline = attachment.mimeType.startsWith('audio/') || attachment.mimeType.startsWith('image/');

      return context.body(Readable.toWeb(fileStream) as ReadableStream, 200, {
        'Content-Type': inline ? attachment.mimeType : 'application/octet-stream',
        'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(attachment.originalName)}`,
        'Content-Length': String(attachment.originalSize),
        'X-Content-Type-Options': 'nosniff',
      });
    },
  );
}

function setupDeleteNoteAttachmentRoute({
  app,
  db,
  documentsStorageService,
}: RouteDefinitionContext) {
  app.delete(
    '/api/organizations/:organizationId/notes/:noteId/attachments/:attachmentId',
    requireAuthentication({ apiKeyPermissions: ['documents:delete'] }),
    validateParams(
      v.strictObject({
        organizationId: organizationIdSchema,
        noteId: noteIdSchema,
        attachmentId: noteAttachmentIdSchema,
      }),
    ),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId, noteId, attachmentId } = context.req.valid('param');
      await ensureMember({ db, userId, organizationId });

      await deleteOrganizationNoteAttachment({
        attachmentId,
        noteId,
        organizationId,
        notesRepository: createNotesRepository({ db }),
        documentsStorageService,
      });

      return context.body(null, 204);
    },
  );
}

function setupNoteAiRoutes({
  app,
  db,
  config,
  documentSearchServices,
}: RouteDefinitionContext) {
  const settings = () => ({
    baseUrl: config.keepsakeAi.baseUrl,
    apiKey: config.keepsakeAi.apiKey,
    model: config.keepsakeAi.model,
    whisperModel: config.keepsakeAi.whisperModel,
    timeoutMs: config.keepsakeAi.timeoutMs,
  });

  app.get(
    '/api/organizations/:organizationId/notes/ai/status',
    requireAuthentication({ apiKeyPermissions: ['documents:read'] }),
    validateParams(v.strictObject({ organizationId: organizationIdSchema })),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId } = context.req.valid('param');
      await ensureMember({ db, userId, organizationId });
      const status = await createKeepsakeAiClient({ settings: settings() }).status();
      return context.json(status);
    },
  );

  app.post(
    '/api/organizations/:organizationId/notes/transcribe',
    requireAuthentication({ apiKeyPermissions: ['documents:create'] }),
    validateParams(v.strictObject({ organizationId: organizationIdSchema })),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId } = context.req.valid('param');
      await ensureMember({ db, userId, organizationId });
      const formData = await context.req.raw.formData();
      const file = formData.get('file');

      if (!(file instanceof File)) {
        return context.json({ available: false, text: null, language: null });
      }

      const transcript = await transcribeNoteAudio({ file, settings: settings() });
      return context.json(transcript);
    },
  );

  app.post(
    '/api/organizations/:organizationId/notes/ai',
    requireAuthentication({ apiKeyPermissions: ['documents:read'] }),
    validateParams(v.strictObject({ organizationId: organizationIdSchema })),
    validateJsonBody(
      v.strictObject({
        action: noteAiActionSchema,
        text: v.pipe(v.string(), v.maxLength(100_000)),
        prompt: v.optional(v.pipe(v.string(), v.maxLength(2_000))),
      }),
    ),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId } = context.req.valid('param');
      const { action, text, prompt } = context.req.valid('json');
      await ensureMember({ db, userId, organizationId });
      const result = await assistNote({ action, text, prompt, settings: settings() });
      return context.json(result);
    },
  );

  app.post(
    '/api/organizations/:organizationId/notes/ai/documents',
    requireAuthentication({ apiKeyPermissions: ['documents:read'] }),
    validateParams(v.strictObject({ organizationId: organizationIdSchema })),
    validateJsonBody(v.strictObject({ query: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(500)) })),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId } = context.req.valid('param');
      const { query } = context.req.valid('json');
      await ensureMember({ db, userId, organizationId });
      const result = await findDocumentsForNote({
        query,
        organizationId,
        settings: settings(),
        documentSearchServices,
        db,
      });
      return context.json(result);
    },
  );

  app.post(
    '/api/organizations/:organizationId/notes/:noteId/documents',
    requireAuthentication({ apiKeyPermissions: ['documents:update'] }),
    validateParams(
      v.strictObject({ organizationId: organizationIdSchema, noteId: noteIdSchema }),
    ),
    validateJsonBody(v.strictObject({ documentId: documentIdSchema })),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId, noteId } = context.req.valid('param');
      const { documentId } = context.req.valid('json');
      await ensureMember({ db, userId, organizationId });
      const { linked } = await createNotesRepository({ db }).linkNoteDocument({
        noteId,
        organizationId,
        documentId,
      });

      if (!linked) {
        throw createNoteNotFoundError();
      }

      const { note } = await createNotesRepository({ db }).getNote({ noteId, organizationId });

      if (!note) {
        throw createNoteNotFoundError();
      }

      return context.json({ note });
    },
  );

  app.delete(
    '/api/organizations/:organizationId/notes/:noteId/documents/:documentId',
    requireAuthentication({ apiKeyPermissions: ['documents:update'] }),
    validateParams(
      v.strictObject({
        organizationId: organizationIdSchema,
        noteId: noteIdSchema,
        documentId: documentIdSchema,
      }),
    ),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId, noteId, documentId } = context.req.valid('param');
      await ensureMember({ db, userId, organizationId });
      await createNotesRepository({ db }).unlinkNoteDocument({ noteId, organizationId, documentId });
      return context.body(null, 204);
    },
  );
}

async function ensureMember({
  db,
  userId,
  organizationId,
}: {
  db: RouteDefinitionContext['db'];
  userId: string;
  organizationId: string;
}) {
  await ensureUserIsInOrganization({
    userId,
    organizationId,
    organizationsRepository: createOrganizationsRepository({ db }),
  });
}

async function readImportBytes(request: Request) {
  const contentType = request.headers.get('content-type') ?? '';

  if (contentType.includes('multipart/form-data')) {
    const formData = await request.formData();
    const file = formData.get('file') ?? formData.get('export');

    if (!(file instanceof File)) {
      throw createInvalidBlinkoExportError();
    }

    return new Uint8Array(await file.arrayBuffer());
  }

  return new Uint8Array(await request.arrayBuffer());
}
