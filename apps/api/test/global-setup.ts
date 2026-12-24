import { existsSync } from 'node:fs';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import { createDb } from '../src/db/client.ts';
import { runMigrations } from '../src/db/run-migrations.ts';

/** Database tes dikosongkan setiap kali; namanya wajib berakhiran _test. */
export default async function setup() {
  const envFile = path.resolve(import.meta.dirname, '../../../.env');
  if (!process.env.TEST_DATABASE_URL && existsSync(envFile)) process.loadEnvFile(envFile);
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL belum diisi (lihat .env.example)');
  if (!new URL(url).pathname.endsWith('_test'))
    throw new Error('TEST_DATABASE_URL harus menunjuk database berakhiran _test');
  const { db, pool } = createDb(url, 1);
  await db.execute(sql`drop schema if exists public cascade`);
  await db.execute(sql`drop schema if exists drizzle cascade`);
  await db.execute(sql`create schema public`);
  await pool.end();
  await runMigrations(url);
}
