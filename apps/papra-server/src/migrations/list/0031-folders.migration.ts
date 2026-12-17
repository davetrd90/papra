import type { Migration } from '../migrations.types';
import { sql } from 'drizzle-orm';
import { getRuntimeTableColumns } from '../../modules/app/database/database.usecases';

export const foldersMigration = {
  name: 'folders',

  up: async ({ db }) => {
    await db.batch([
      db.run(sql`
        CREATE TABLE IF NOT EXISTS "folders" (
          "id" text PRIMARY KEY NOT NULL,
          "created_at" integer NOT NULL,
          "updated_at" integer NOT NULL,
          "organization_id" text NOT NULL,
          "parent_id" text,
          "name" text NOT NULL,
          "created_by" text,
          FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON UPDATE cascade ON DELETE cascade,
          FOREIGN KEY ("parent_id") REFERENCES "folders"("id") ON UPDATE cascade ON DELETE set null,
          FOREIGN KEY ("created_by") REFERENCES "users"("id") ON UPDATE cascade ON DELETE set null
        )
      `),
      db.run(
        sql`CREATE INDEX IF NOT EXISTS "folders_organization_id_index" ON "folders" ("organization_id")`,
      ),
      db.run(sql`CREATE INDEX IF NOT EXISTS "folders_parent_id_index" ON "folders" ("parent_id")`),
    ]);

    const documentColumns = await getRuntimeTableColumns({ tableName: 'documents', db });

    if (!documentColumns.includes('folder_id')) {
      await db.run(
        sql`ALTER TABLE "documents" ADD COLUMN "folder_id" text REFERENCES "folders"("id") ON UPDATE cascade ON DELETE set null`,
      );
    }

    await db.run(
      sql`CREATE INDEX IF NOT EXISTS "documents_folder_id_index" ON "documents" ("folder_id")`,
    );
  },

  down: async ({ db }) => {
    await db.batch([
      db.run(sql`DROP INDEX IF EXISTS "documents_folder_id_index"`),
      db.run(sql`ALTER TABLE "documents" DROP COLUMN "folder_id"`),
      db.run(sql`DROP TABLE IF EXISTS "folders"`),
    ]);
  },
} satisfies Migration;
