import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.ts';

export function createDb(databaseUrl: string, max = 10) {
  const pool = new pg.Pool({ connectionString: databaseUrl, max });
  return { pool, db: drizzle({ client: pool, schema, casing: 'snake_case' }) };
}
export type Db = ReturnType<typeof createDb>['db'];
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
