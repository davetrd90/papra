// oxlint-disable no-console
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { createStorageService } from '../modules/storage/storage.services';
import { isNil } from '../modules/shared/utils';
import { parseBlinkoExport, parseBlinkoExportBytes } from '../modules/notes/notes-content.models';
import { createNotesRepository } from '../modules/notes/notes.repository';
import { applyBlinkoImportPlan } from '../modules/notes/notes.usecases';
import { createOrganizationsRepository } from '../modules/organizations/organizations.repository';
import { runScriptWithDb } from './commons/run-script';

function readOption(name: string) {
  const index = process.argv.indexOf(`--${name}`);

  if (index === -1) {
    return undefined;
  }

  return process.argv[index + 1];
}

function exitWithError(message: string): never {
  console.error(`${message.trim()}\n`);
  process.exit(1);
}

await runScriptWithDb({ scriptName: 'import-blinko-notes' }, async ({ db, config, isDryRun }) => {
  const filePath = readOption('file');
  const organizationId = readOption('organization-id');
  const attachmentsDir = readOption('attachments-dir');
  const userId = readOption('user-id');

  if (isNil(filePath) || isNil(organizationId)) {
    exitWithError(
      'Usage: pnpm --filter @papra/app-server notes:import-blinko -- --file ./blinko-export.json --organization-id org_xxx [--attachments-dir ./files] [--user-id usr_xxx] [--dry-run]',
    );
  }

  const { organization } = await createOrganizationsRepository({ db }).getOrganizationById({
    organizationId,
  });

  if (isNil(organization)) {
    exitWithError(`Organization ${organizationId} was not found`);
  }

  const bytes = new Uint8Array(await readFile(filePath));
  const plan = isNil(attachmentsDir)
    ? parseBlinkoExportBytes(bytes).plan
    : parseBlinkoExport(
        JSON.parse(Buffer.from(bytes).toString('utf8')),
        await readAttachmentDirectory(attachmentsDir),
      );

  if (isDryRun) {
    const attachmentsStored = plan.notes.reduce(
      (count, note) =>
        count + note.attachments.filter((attachment) => attachment.bytes !== undefined).length,
      0,
    );
    const attachmentsMissing = plan.notes.reduce(
      (count, note) =>
        count + note.attachments.filter((attachment) => attachment.bytes === undefined).length,
      0,
    );

    console.log(
      JSON.stringify(
        {
          dryRun: true,
          imported: plan.notes.length,
          updated: 0,
          skippedRecycle: plan.skippedRecycle,
          skippedEmpty: plan.skippedEmpty,
          attachmentsStored,
          attachmentsMissing,
        },
        null,
        2,
      ),
    );
    return;
  }

  const documentsStorageService = createStorageService({
    storageConfig: config.documentsStorage,
    encryptionOptions: {
      isEncryptionEnabled: config.documentsStorage.encryption.isEncryptionEnabled,
      keyEncryptionKeys: config.documentsStorage.encryption.documentKeyEncryptionKeys,
    },
  });

  const { summary } = await applyBlinkoImportPlan({
    organizationId,
    userId,
    notes: plan.notes,
    skippedRecycle: plan.skippedRecycle,
    notesRepository: createNotesRepository({ db }),
    documentsStorageService,
  });

  console.log(JSON.stringify({ ...summary, skippedEmpty: plan.skippedEmpty }, null, 2));
});

async function readAttachmentDirectory(directory: string) {
  const files = new Map<string, Uint8Array>();
  await collectFiles({ directory, root: directory, files });
  return files;
}

async function collectFiles({
  directory,
  root,
  files,
}: {
  directory: string;
  root: string;
  files: Map<string, Uint8Array>;
}) {
  const entries = await readdir(directory, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      await collectFiles({ directory: fullPath, root, files });
      continue;
    }

    const relative = path.relative(root, fullPath).split(path.sep).join('/').toLowerCase();
    const bytes = new Uint8Array(await readFile(fullPath));
    files.set(relative, bytes);
    files.set(entry.name.toLowerCase(), bytes);
  }
}
