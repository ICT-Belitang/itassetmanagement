import path from 'node:path';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createDb } from './client.ts';

/** Menjalankan migrasi yang belum diterapkan. Aman diulang. */
export async function runMigrations(databaseUrl: string) {
  const { db, pool } = createDb(databaseUrl, 1);
  try {
    await migrate(db, { migrationsFolder: path.resolve(import.meta.dirname, '../../drizzle') });
  } finally {
    await pool.end();
  }
}
