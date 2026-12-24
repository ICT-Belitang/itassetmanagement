/**
 * PostgreSQL khusus project ini di .localdb (port LOCAL_DB_PORT), terpisah dari service
 * PostgreSQL di PC. Pakai: pnpm db:start / pnpm db:stop. Butuh binary PostgreSQL 18.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const data = path.join(root, '.localdb');
const bin = process.env.PG_BIN ?? 'C:/Program Files/PostgreSQL/18/bin';
const port = process.env.LOCAL_DB_PORT ?? '5434';
const password = process.env.LOCAL_DB_PASSWORD;

function run(tool: string, args: string[], quiet = false) {
  const r = spawnSync(path.join(bin, tool), args, {
    // pg_ctl start mewariskan stdout ke server; "ignore" supaya perintah ini bisa selesai.
    stdio: quiet ? 'ignore' : 'inherit',
    env: { ...process.env, PGPASSWORD: password },
  });
  if (r.error) throw r.error;
  return r.status ?? 1;
}
const running = () => run('pg_ctl', ['status', '-D', data], true) === 0;

function start() {
  if (!password) throw new Error('LOCAL_DB_PASSWORD belum diisi di .env');
  const fresh = !existsSync(path.join(data, 'PG_VERSION'));
  if (fresh) {
    const pwfile = path.join(root, '.localdb-pw.log');
    writeFileSync(pwfile, password, { mode: 0o600 });
    try {
      const args = ['-D', data, '-U', 'itam', '-A', 'scram-sha-256', '--pwfile', pwfile];
      if (
        run('initdb', [
          ...args,
          '-E',
          'UTF8',
          '--locale-provider=builtin',
          '--locale=C',
          '--builtin-locale=C.UTF-8',
        ])
      )
        throw new Error('initdb gagal');
    } finally {
      rmSync(pwfile, { force: true });
    }
  }
  if (!running()) {
    const options = `-p ${port} -c listen_addresses=localhost`;
    const log = path.join(data, 'server.log');
    if (run('pg_ctl', ['start', '-w', '-D', data, '-l', log, '-o', options], true))
      throw new Error(`PostgreSQL gagal start, lihat ${log}`);
  }
  if (fresh)
    for (const name of ['itam', 'itam_test'])
      run('createdb', ['-h', 'localhost', '-p', port, '-U', 'itam', name]);
  console.log(`Database siap di localhost:${port}`);
}

const command = process.argv[2];
if (command === 'start') start();
else if (command === 'stop') process.exit(running() ? run('pg_ctl', ['stop', '-D', data]) : 0);
else throw new Error('Pakai: local-db.ts start|stop');
