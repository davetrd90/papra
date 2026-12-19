import type { Migration } from '../migrations.types';
import { sql } from 'drizzle-orm';
import { getRuntimeTableColumns } from '../../modules/app/database/database.usecases';

export const noteKeepMigration = {
  name: 'note-keep',

  up: async ({ db }) => {
    const columns = await getRuntimeTableColumns({ tableName: 'notes', db });

    if (!columns.includes('title')) {
      await db.run(sql`ALTER TABLE "notes" ADD COLUMN "title" text NOT NULL DEFAULT ''`);
    }

    if (!columns.includes('deleted_at')) {
      await db.run(sql`ALTER TABLE "notes" ADD COLUMN "deleted_at" integer`);
    }

    await db.batch([
      db.run(sql`
        CREATE TABLE IF NOT EXISTS "note_labels" (
          "id" text PRIMARY KEY NOT NULL,
          "created_at" integer NOT NULL,
          "organization_id" text NOT NULL,
          "name" text NOT NULL,
          FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON UPDATE cascade ON DELETE cascade
        )
      `),
      db.run(sql`
        CREATE UNIQUE INDEX IF NOT EXISTS "note_labels_organization_id_name_index"
        ON "note_labels" ("organization_id", "name")
      `),
    ]);
  },

  down: async ({ db }) => {
    await db.run(sql`DROP TABLE IF EXISTS "note_labels"`);
    await db.run(sql`ALTER TABLE "notes" DROP COLUMN "deleted_at"`);
    await db.run(sql`ALTER TABLE "notes" DROP COLUMN "title"`);
  },
} satisfies Migration;
