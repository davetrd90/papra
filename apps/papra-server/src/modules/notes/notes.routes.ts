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
import { attachmentContentHeaders } from './notes-link-preview.models';
import { syncNoteLinks } from './notes-link-preview.usecases';
import { createInvalidBlinkoExportError, createNoteNotFoundError } from './notes.errors';
import { createNotesRepository } from './notes.repository';
import {
  listNotesQuerySchema,
  noteAttachmentIdSchema,
  noteIdSchema,
  createNoteBodySchema,
  updateNoteBodySchema,
} from './notes.schemas';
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

export function registerNotesRoutes(context: RouteDefinitionContext) {
  setupNoteLibraryRoutes(context);
  setupNoteDocumentRoutes(context);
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
      const { title, content, tags, kind, background } = context.req.valid('json');
      await ensureMember({ db, userId, organizationId });

      const { note } = await createOrganizationNote({
        organizationId,
        userId,
        title,
        content,
        tags,
        kind,
        background,
        notesRepository: createNotesRepository({ db }),
      });

      if (note) {
        await syncNoteLinks({
          noteId: note.id,
          organizationId,
          content: `${note.title}\n${note.content}`,
          db,
        });
      }

      const refreshed = note
        ? await createNotesRepository({ db }).getNote({ noteId: note.id, organizationId })
        : { note };
      return context.json({ note: refreshed.note }, 201);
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

      if (note && (body.content !== undefined || body.title !== undefined)) {
        await syncNoteLinks({
          noteId,
          organizationId,
          content: `${note.title}\n${note.content}`,
          db,
        });
      }

      const refreshed = await createNotesRepository({ db }).getNote({ noteId, organizationId });
      return context.json({ note: refreshed.note });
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

      return context.body(Readable.toWeb(fileStream) as ReadableStream, 200, {
        ...attachmentContentHeaders(attachment.mimeType, attachment.originalName),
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

function setupNoteLibraryRoutes({ app, db, documentsStorageService }: RouteDefinitionContext) {
  app.get(
    '/api/organizations/:organizationId/notes/labels',
    requireAuthentication({ apiKeyPermissions: ['documents:read'] }),
    validateParams(v.strictObject({ organizationId: organizationIdSchema })),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId } = context.req.valid('param');
      await ensureMember({ db, userId, organizationId });
      const { labels } = await createNotesRepository({ db }).listLabels({ organizationId });
      return context.json({ labels });
    },
  );

  app.post(
    '/api/organizations/:organizationId/notes/labels',
    requireAuthentication({ apiKeyPermissions: ['documents:update'] }),
    validateParams(v.strictObject({ organizationId: organizationIdSchema })),
    validateJsonBody(v.strictObject({ name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(80)) })),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId } = context.req.valid('param');
      const { name } = context.req.valid('json');
      await ensureMember({ db, userId, organizationId });
      await createNotesRepository({ db }).ensureLabel({ organizationId, name });
      const { labels } = await createNotesRepository({ db }).listLabels({ organizationId });
      return context.json({ labels }, 201);
    },
  );

  app.patch(
    '/api/organizations/:organizationId/notes/labels',
    requireAuthentication({ apiKeyPermissions: ['documents:update'] }),
    validateParams(v.strictObject({ organizationId: organizationIdSchema })),
    validateJsonBody(
      v.strictObject({
        from: v.pipe(v.string(), v.trim(), v.minLength(1)),
        to: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(80)),
      }),
    ),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId } = context.req.valid('param');
      const { from, to } = context.req.valid('json');
      await ensureMember({ db, userId, organizationId });
      await createNotesRepository({ db }).renameLabel({ organizationId, from, to });
      const { labels } = await createNotesRepository({ db }).listLabels({ organizationId });
      return context.json({ labels });
    },
  );

  app.delete(
    '/api/organizations/:organizationId/notes/labels',
    requireAuthentication({ apiKeyPermissions: ['documents:update'] }),
    validateParams(v.strictObject({ organizationId: organizationIdSchema })),
    validateJsonBody(v.strictObject({ name: v.pipe(v.string(), v.trim(), v.minLength(1)) })),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId } = context.req.valid('param');
      const { name } = context.req.valid('json');
      await ensureMember({ db, userId, organizationId });
      await createNotesRepository({ db }).deleteLabel({ organizationId, name });
      return context.body(null, 204);
    },
  );

  app.post(
    '/api/organizations/:organizationId/notes/trash/empty',
    requireAuthentication({ apiKeyPermissions: ['documents:delete'] }),
    validateParams(v.strictObject({ organizationId: organizationIdSchema })),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId } = context.req.valid('param');
      await ensureMember({ db, userId, organizationId });
      const repository = createNotesRepository({ db });
      const { noteIds } = await repository.listTrashedNoteIds({ organizationId });

      for (const noteId of noteIds) {
        await deleteOrganizationNote({
          noteId,
          organizationId,
          notesRepository: repository,
          documentsStorageService,
        });
      }

      return context.json({ deleted: noteIds.length });
    },
  );

  app.post(
    '/api/organizations/:organizationId/notes/:noteId/duplicate',
    requireAuthentication({ apiKeyPermissions: ['documents:create'] }),
    validateParams(v.strictObject({ organizationId: organizationIdSchema, noteId: noteIdSchema })),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId, noteId } = context.req.valid('param');
      await ensureMember({ db, userId, organizationId });
      const repository = createNotesRepository({ db });
      const { note: source } = await repository.getNote({ noteId, organizationId });

      if (source === undefined) {
        throw createNoteNotFoundError();
      }

      const { note } = await createOrganizationNote({
        organizationId,
        userId,
        title: source.title ? `${source.title} copy` : '',
        content: source.content || (source.title ? '' : 'Copy'),
        tags: source.tags,
        kind: source.kind,
        background: source.background,
        notesRepository: repository,
      });

      if (note) {
        for (const document of source.documents) {
          await repository.linkNoteDocument({
            noteId: note.id,
            organizationId,
            documentId: document.id,
          });
        }

        const { attachments } = await repository.listNoteAttachments({ noteId: source.id, organizationId });

        for (const attachment of attachments) {
          const { fileStream } = await getOrganizationNoteAttachmentFile({
            attachmentId: attachment.id,
            noteId: source.id,
            organizationId,
            notesRepository: repository,
            documentsStorageService,
          });
          await addOrganizationNoteAttachment({
            noteId: note.id,
            organizationId,
            fileStream,
            fileName: attachment.originalName,
            mimeType: attachment.mimeType,
            notesRepository: repository,
            documentsStorageService,
          });
        }

        await syncNoteLinks({
          noteId: note.id,
          organizationId,
          content: `${note.title}\n${note.content}`,
          db,
        });
      }

      const refreshed = note
        ? await repository.getNote({ noteId: note.id, organizationId })
        : { note };
      return context.json({ note: refreshed.note }, 201);
    },
  );
}

function setupNoteDocumentRoutes({ app, db }: RouteDefinitionContext) {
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
