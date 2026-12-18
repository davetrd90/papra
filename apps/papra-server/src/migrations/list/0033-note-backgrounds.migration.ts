import type { Migration } from '../migrations.types';
import { sql } from 'drizzle-orm';
import { getRuntimeTableColumns } from '../../modules/app/database/database.usecases';

export const noteBackgroundsMigration = {
  name: 'note-backgrounds',

  up: async ({ db }) => {
    const columns = await getRuntimeTableColumns({ tableName: 'notes', db });

    if (!columns.includes('background')) {
      await db.run(
        sql`ALTER TABLE "notes" ADD COLUMN "background" text NOT NULL DEFAULT 'default'`,
      );
    }
  },

  down: async ({ db }) => {
    await db.run(sql`ALTER TABLE "notes" DROP COLUMN "background"`);
  },
} satisfies Migration;
