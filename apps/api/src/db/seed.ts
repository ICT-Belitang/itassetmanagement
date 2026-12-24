/** Kategori awal supaya aset pertama bisa langsung didaftarkan. Aman diulang. */
import { loadEnv } from '../env.ts';
import { createDb } from './client.ts';
import { categories } from './schema.ts';

const { db, pool } = createDb(loadEnv().DATABASE_URL, 1);
const added = await db
  .insert(categories)
  .values([
    { name: 'Laptop', prefix: 'LPT' },
    { name: 'PC Desktop', prefix: 'PC' },
    { name: 'Monitor', prefix: 'MON' },
    { name: 'Printer', prefix: 'PRN' },
    { name: 'Server', prefix: 'SRV' },
    { name: 'Perangkat jaringan', prefix: 'NET' },
    { name: 'Ponsel & tablet', prefix: 'HP' },
    { name: 'CCTV', prefix: 'CTV' },
    { name: 'UPS', prefix: 'UPS' },
  ])
  .onConflictDoNothing()
  .returning({ id: categories.id });
console.log(`Kategori ditambahkan: ${added.length}`);
await pool.end();
