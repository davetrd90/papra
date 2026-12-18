import type { Migration } from '../migrations.types';
import { sql } from 'drizzle-orm';

export const notesMigration = {
  name: 'notes',

  up: async ({ db }) => {
    await db.batch([
      db.run(sql`
        CREATE TABLE IF NOT EXISTS "notes" (
          "id" text PRIMARY KEY NOT NULL,
          "created_at" integer NOT NULL,
          "updated_at" integer NOT NULL,
          "organization_id" text NOT NULL,
          "created_by" text,
          "kind" text NOT NULL DEFAULT 'note',
          "content" text NOT NULL DEFAULT '',
          "is_pinned" integer NOT NULL DEFAULT 0,
          "is_archived" integer NOT NULL DEFAULT 0,
          "has_open_todo" integer NOT NULL DEFAULT 0,
          "source" text,
          "source_id" text,
          FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON UPDATE cascade ON DELETE cascade,
          FOREIGN KEY ("created_by") REFERENCES "users"("id") ON UPDATE cascade ON DELETE set null
        )
      `),
      db.run(
        sql`CREATE INDEX IF NOT EXISTS "notes_organization_id_index" ON "notes" ("organization_id")`,
      ),
      db.run(
        sql`CREATE INDEX IF NOT EXISTS "notes_organization_archived_index" ON "notes" ("organization_id", "is_archived")`,
      ),
      db.run(sql`
        CREATE UNIQUE INDEX IF NOT EXISTS "notes_organization_source_id_index"
        ON "notes" ("organization_id", "source", "source_id")
      `),
      db.run(sql`
        CREATE TABLE IF NOT EXISTS "note_tags" (
          "id" text PRIMARY KEY NOT NULL,
          "note_id" text NOT NULL,
          "organization_id" text NOT NULL,
          "name" text NOT NULL,
          FOREIGN KEY ("note_id") REFERENCES "notes"("id") ON UPDATE cascade ON DELETE cascade,
          FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON UPDATE cascade ON DELETE cascade
        )
      `),
      db.run(
        sql`CREATE UNIQUE INDEX IF NOT EXISTS "note_tags_note_id_name_index" ON "note_tags" ("note_id", "name")`,
      ),
      db.run(
        sql`CREATE INDEX IF NOT EXISTS "note_tags_organization_id_index" ON "note_tags" ("organization_id")`,
      ),
      db.run(sql`
        CREATE TABLE IF NOT EXISTS "note_attachments" (
          "id" text PRIMARY KEY NOT NULL,
          "created_at" integer NOT NULL,
          "note_id" text NOT NULL,
          "organization_id" text NOT NULL,
          "original_name" text NOT NULL,
          "original_size" integer NOT NULL DEFAULT 0,
          "original_storage_key" text NOT NULL,
          "original_sha256_hash" text NOT NULL,
          "mime_type" text NOT NULL,
          "file_encryption_key_wrapped" text,
          "file_encryption_kek_version" text,
          "file_encryption_algorithm" text,
          FOREIGN KEY ("note_id") REFERENCES "notes"("id") ON UPDATE cascade ON DELETE cascade,
          FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON UPDATE cascade ON DELETE cascade
        )
      `),
      db.run(
        sql`CREATE INDEX IF NOT EXISTS "note_attachments_note_id_index" ON "note_attachments" ("note_id")`,
      ),
      db.run(
        sql`CREATE INDEX IF NOT EXISTS "note_attachments_organization_id_index" ON "note_attachments" ("organization_id")`,
      ),
    ]);
  },

  down: async ({ db }) => {
    await db.batch([
      db.run(sql`DROP TABLE IF EXISTS "note_attachments"`),
      db.run(sql`DROP TABLE IF EXISTS "note_tags"`),
      db.run(sql`DROP TABLE IF EXISTS "notes"`),
    ]);
  },
} satisfies Migration;
