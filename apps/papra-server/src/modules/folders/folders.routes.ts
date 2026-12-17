import type { RouteDefinitionContext } from '../app/server.types';
import * as v from 'valibot';
import { requireAuthentication } from '../app/auth/auth.middleware';
import { getUser } from '../app/auth/auth.models';
import { organizationIdSchema } from '../organizations/organization.schemas';
import { createOrganizationsRepository } from '../organizations/organizations.repository';
import { ensureUserIsInOrganization } from '../organizations/organizations.usecases';
import { validateJsonBody, validateParams } from '../shared/validation/validation';
import { documentIdSchema } from '../documents/documents.schemas';
import {
  assignDocumentFolderBodySchema,
  assignDocumentsFolderBodySchema,
  createFolderBodySchema,
  folderIdSchema,
  updateFolderBodySchema,
} from './folders.schemas';
import { createFoldersRepository } from './folders.repository';
import {
  assignOrganizationDocumentsToFolder,
  createOrganizationFolder,
  deleteOrganizationFolder,
  updateOrganizationFolder,
} from './folders.usecases';

export function registerFoldersRoutes(context: RouteDefinitionContext) {
  setupListFoldersRoute(context);
  setupCreateFolderRoute(context);
  setupUpdateFolderRoute(context);
  setupDeleteFolderRoute(context);
  setupAssignDocumentFolderRoute(context);
  setupAssignDocumentsFolderRoute(context);
}

function setupListFoldersRoute({ app, db }: RouteDefinitionContext) {
  app.get(
    '/api/organizations/:organizationId/folders',
    requireAuthentication({ apiKeyPermissions: ['documents:read'] }),
    validateParams(
      v.strictObject({
        organizationId: organizationIdSchema,
      }),
    ),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId } = context.req.valid('param');

      const organizationsRepository = createOrganizationsRepository({ db });
      const foldersRepository = createFoldersRepository({ db });

      await ensureUserIsInOrganization({ userId, organizationId, organizationsRepository });

      const { folders } = await foldersRepository.listOrganizationFolders({ organizationId });

      return context.json({ folders });
    },
  );
}

function setupCreateFolderRoute({ app, db }: RouteDefinitionContext) {
  app.post(
    '/api/organizations/:organizationId/folders',
    requireAuthentication({ apiKeyPermissions: ['documents:create'] }),
    validateParams(
      v.strictObject({
        organizationId: organizationIdSchema,
      }),
    ),
    validateJsonBody(createFolderBodySchema),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId } = context.req.valid('param');
      const { name, parentId } = context.req.valid('json');

      const organizationsRepository = createOrganizationsRepository({ db });
      const foldersRepository = createFoldersRepository({ db });

      await ensureUserIsInOrganization({ userId, organizationId, organizationsRepository });

      const { folder } = await createOrganizationFolder({
        organizationId,
        name,
        parentId,
        userId,
        foldersRepository,
      });

      return context.json({ folder }, 201);
    },
  );
}

function setupUpdateFolderRoute({ app, db }: RouteDefinitionContext) {
  app.patch(
    '/api/organizations/:organizationId/folders/:folderId',
    requireAuthentication({ apiKeyPermissions: ['documents:update'] }),
    validateParams(
      v.strictObject({
        organizationId: organizationIdSchema,
        folderId: folderIdSchema,
      }),
    ),
    validateJsonBody(updateFolderBodySchema),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId, folderId } = context.req.valid('param');
      const { name, parentId } = context.req.valid('json');

      const organizationsRepository = createOrganizationsRepository({ db });
      const foldersRepository = createFoldersRepository({ db });

      await ensureUserIsInOrganization({ userId, organizationId, organizationsRepository });

      const { folder } = await updateOrganizationFolder({
        folderId,
        organizationId,
        name,
        parentId,
        foldersRepository,
      });

      return context.json({ folder });
    },
  );
}

function setupDeleteFolderRoute({ app, db }: RouteDefinitionContext) {
  app.delete(
    '/api/organizations/:organizationId/folders/:folderId',
    requireAuthentication({ apiKeyPermissions: ['documents:update'] }),
    validateParams(
      v.strictObject({
        organizationId: organizationIdSchema,
        folderId: folderIdSchema,
      }),
    ),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId, folderId } = context.req.valid('param');

      const organizationsRepository = createOrganizationsRepository({ db });
      const foldersRepository = createFoldersRepository({ db });

      await ensureUserIsInOrganization({ userId, organizationId, organizationsRepository });

      await deleteOrganizationFolder({ folderId, organizationId, foldersRepository });

      return context.body(null, 204);
    },
  );
}

function setupAssignDocumentFolderRoute({ app, db }: RouteDefinitionContext) {
  app.put(
    '/api/organizations/:organizationId/documents/:documentId/folder',
    requireAuthentication({ apiKeyPermissions: ['documents:update'] }),
    validateParams(
      v.strictObject({
        organizationId: organizationIdSchema,
        documentId: documentIdSchema,
      }),
    ),
    validateJsonBody(assignDocumentFolderBodySchema),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId, documentId } = context.req.valid('param');
      const { folderId } = context.req.valid('json');

      const organizationsRepository = createOrganizationsRepository({ db });
      const foldersRepository = createFoldersRepository({ db });

      await ensureUserIsInOrganization({ userId, organizationId, organizationsRepository });

      const { updatedCount } = await assignOrganizationDocumentsToFolder({
        documentIds: [documentId],
        organizationId,
        folderId,
        foldersRepository,
      });

      return context.json({ updatedCount });
    },
  );
}

function setupAssignDocumentsFolderRoute({ app, db }: RouteDefinitionContext) {
  app.post(
    '/api/organizations/:organizationId/documents/batch/folder',
    requireAuthentication({ apiKeyPermissions: ['documents:update'] }),
    validateParams(
      v.strictObject({
        organizationId: organizationIdSchema,
      }),
    ),
    validateJsonBody(assignDocumentsFolderBodySchema),
    async (context) => {
      const { userId } = getUser({ context });
      const { organizationId } = context.req.valid('param');
      const { documentIds, folderId } = context.req.valid('json');

      const organizationsRepository = createOrganizationsRepository({ db });
      const foldersRepository = createFoldersRepository({ db });

      await ensureUserIsInOrganization({ userId, organizationId, organizationsRepository });

      const { updatedCount } = await assignOrganizationDocumentsToFolder({
        documentIds,
        organizationId,
        folderId,
        foldersRepository,
      });

      return context.json({ updatedCount });
    },
  );
}
