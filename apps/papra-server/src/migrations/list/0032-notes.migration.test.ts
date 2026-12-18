import { sql } from 'drizzle-orm';
import { createNoopLogger } from '@crowlog/logger';
import { describe, expect, test } from 'vitest';
import { setupDatabase } from '../../modules/app/database/database';
import { migrations } from '../migrations.registry';
import { runMigrations } from '../migrations.usecases';

const notesMigrationIndex = migrations.findIndex((migration) => migration.name === 'notes');
const migrationsBeforeNotes = migrations.slice(0, notesMigrationIndex);

describe('notes migration', () => {
  test('existing documents and folders stay unchanged when notes tables are added', async () => {
    const { db } = setupDatabase({ url: ':memory:' });

    await runMigrations({
      db,
      migrations: migrationsBeforeNotes,
      logger: createNoopLogger(),
    });

    await db.run(sql`
      INSERT INTO organizations (id, name, created_at, updated_at)
      VALUES ('org_existing', 'Existing', 1, 1)
    `);
    await db.run(sql`
      INSERT INTO folders (id, created_at, updated_at, organization_id, name)
      VALUES ('fld_existing', 1, 1, 'org_existing', 'Payroll')
    `);
    await db.run(sql`
      INSERT INTO documents (
        id, created_at, updated_at, organization_id, folder_id,
        original_name, original_size, original_storage_key, original_sha256_hash,
        name, mime_type, content
      ) VALUES (
        'doc_existing', 1, 1, 'org_existing', 'fld_existing',
        'existing.pdf', 12, 'org_existing/existing.pdf', 'hash-existing',
        'existing.pdf', 'application/pdf', 'already here'
      )
    `);

    await runMigrations({ db, migrations, logger: createNoopLogger() });

    const { rows } = await db.run(
      sql`SELECT id, folder_id, name, content FROM documents WHERE id = 'doc_existing'`,
    );
    expect(rows).to.eql([
      {
        id: 'doc_existing',
        folder_id: 'fld_existing',
        name: 'existing.pdf',
        content: 'already here',
      },
    ]);

    const { rows: folders } = await db.run(sql`SELECT id, name FROM folders`);
    expect(folders).to.eql([{ id: 'fld_existing', name: 'Payroll' }]);

    const { rows: notes } = await db.run(sql`SELECT COUNT(*) AS count FROM notes`);
    expect(notes).to.eql([{ count: 0 }]);
  });
});
