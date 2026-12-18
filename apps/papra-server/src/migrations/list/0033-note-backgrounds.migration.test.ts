import { createNoopLogger } from '@crowlog/logger';
import { sql } from 'drizzle-orm';
import { describe, expect, test } from 'vitest';
import { setupDatabase } from '../../modules/app/database/database';
import { migrations } from '../migrations.registry';
import { runMigrations } from '../migrations.usecases';

const migrationIndex = migrations.findIndex((migration) => migration.name === 'note-backgrounds');
const migrationsBefore = migrations.slice(0, migrationIndex);

describe('note backgrounds migration', () => {
  test('existing notes, documents, and folders stay when note backgrounds are added', async () => {
    const { db } = setupDatabase({ url: ':memory:' });

    await runMigrations({ db, migrations: migrationsBefore, logger: createNoopLogger() });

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
    await db.run(sql`
      INSERT INTO notes (
        id, created_at, updated_at, organization_id, kind, content, is_pinned, is_archived, has_open_todo
      ) VALUES (
        'nte_existing', 1, 2, 'org_existing', 'note', 'Keep this note', 1, 0, 0
      )
    `);

    await runMigrations({ db, migrations, logger: createNoopLogger() });

    const { rows: notes } = await db.run(
      sql`SELECT id, content, is_pinned, background FROM notes WHERE id = 'nte_existing'`,
    );
    expect(notes).to.eql([
      { id: 'nte_existing', content: 'Keep this note', is_pinned: 1, background: 'default' },
    ]);

    const { rows: documents } = await db.run(
      sql`SELECT id, folder_id, content FROM documents WHERE id = 'doc_existing'`,
    );
    expect(documents).to.eql([
      { id: 'doc_existing', folder_id: 'fld_existing', content: 'already here' },
    ]);

    const { rows: folders } = await db.run(sql`SELECT id, name FROM folders`);
    expect(folders).to.eql([{ id: 'fld_existing', name: 'Payroll' }]);
  });
});
