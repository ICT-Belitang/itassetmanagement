import { loadEnv } from '../env.ts';
import { runMigrations } from './run-migrations.ts';

await runMigrations(loadEnv().DATABASE_URL);
console.log('Migrasi selesai.');
