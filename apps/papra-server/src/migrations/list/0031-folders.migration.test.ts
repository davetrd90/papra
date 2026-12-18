import { createNoopLogger } from '@crowlog/logger';
import { sql } from 'drizzle-orm';
import { describe, expect, test } from 'vitest';
import { setupDatabase } from '../../modules/app/database/database';
import { migrations } from '../migrations.registry';
import { runMigrations } from '../migrations.usecases';

const foldersMigrationIndex = migrations.findIndex((migration) => migration.name === 'folders');
const migrationsBeforeFolders = migrations.slice(0, foldersMigrationIndex);

describe('folders migration', () => {
  test('existing documents stay unfiled when the folders migration is applied', async () => {
    const { db } = setupDatabase({ url: ':memory:' });

    await runMigrations({
      db,
      migrations: migrationsBeforeFolders,
      logger: createNoopLogger(),
    });

    await db.run(sql`
      INSERT INTO organizations (id, name, created_at, updated_at)
      VALUES ('org_existing', 'Existing', 1, 1)
    `);
    await db.run(sql`
      INSERT INTO documents (
        id,
        created_at,
        updated_at,
        organization_id,
        original_name,
        original_size,
        original_storage_key,
        original_sha256_hash,
        name,
        mime_type,
        content
      ) VALUES (
        'doc_existing',
        1,
        1,
        'org_existing',
        'existing.pdf',
        12,
        'org_existing/existing.pdf',
        'hash-existing',
        'existing.pdf',
        'application/pdf',
        'already here'
      )
    `);

    await runMigrations({ db, migrations, logger: createNoopLogger() });

    const { rows } = await db.run(
      sql`SELECT id, folder_id, name FROM documents WHERE id = 'doc_existing'`,
    );

    expect(rows).to.eql([
      {
        id: 'doc_existing',
        folder_id: null,
        name: 'existing.pdf',
      },
    ]);

    const { rows: folders } = await db.run(sql`SELECT COUNT(*) AS count FROM folders`);
    expect(folders).to.eql([{ count: 0 }]);
  });
});
