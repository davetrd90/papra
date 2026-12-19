import type { Migration } from '../migrations.types';
import { sql } from 'drizzle-orm';

export const noteDocumentsMigration = {
  name: 'note-documents',

  up: async ({ db }) => {
    await db.batch([
      db.run(sql`
        CREATE TABLE IF NOT EXISTS "note_documents" (
          "id" text PRIMARY KEY NOT NULL,
          "created_at" integer NOT NULL,
          "note_id" text NOT NULL,
          "organization_id" text NOT NULL,
          "document_id" text NOT NULL,
          FOREIGN KEY ("note_id") REFERENCES "notes"("id") ON UPDATE cascade ON DELETE cascade,
          FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON UPDATE cascade ON DELETE cascade,
          FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON UPDATE cascade ON DELETE cascade
        )
      `),
      db.run(sql`
        CREATE UNIQUE INDEX IF NOT EXISTS "note_documents_note_id_document_id_index"
        ON "note_documents" ("note_id", "document_id")
      `),
      db.run(sql`
        CREATE INDEX IF NOT EXISTS "note_documents_organization_id_index"
        ON "note_documents" ("organization_id")
      `),
    ]);
  },

  down: async ({ db }) => {
    await db.run(sql`DROP TABLE IF EXISTS "note_documents"`);
  },
} satisfies Migration;
