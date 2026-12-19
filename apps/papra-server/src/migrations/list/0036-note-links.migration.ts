import type { Migration } from '../migrations.types';
import { sql } from 'drizzle-orm';

export const noteLinksMigration = {
  name: 'note-links',

  up: async ({ db }) => {
    await db.batch([
      db.run(sql`
        CREATE TABLE IF NOT EXISTS "note_links" (
          "id" text PRIMARY KEY NOT NULL,
          "created_at" integer NOT NULL,
          "note_id" text NOT NULL,
          "organization_id" text NOT NULL,
          "url" text NOT NULL,
          "title" text NOT NULL DEFAULT '',
          "description" text NOT NULL DEFAULT '',
          "image_url" text,
          "site_name" text,
          "favicon_url" text,
          FOREIGN KEY ("note_id") REFERENCES "notes"("id") ON UPDATE cascade ON DELETE cascade,
          FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON UPDATE cascade ON DELETE cascade
        )
      `),
      db.run(sql`
        CREATE UNIQUE INDEX IF NOT EXISTS "note_links_note_id_url_index"
        ON "note_links" ("note_id", "url")
      `),
      db.run(sql`
        CREATE INDEX IF NOT EXISTS "note_links_organization_id_index"
        ON "note_links" ("organization_id")
      `),
    ]);
  },

  down: async ({ db }) => {
    await db.run(sql`DROP TABLE IF EXISTS "note_links"`);
  },
} satisfies Migration;
