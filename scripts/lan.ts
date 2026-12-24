/**
 * pnpm lan: membangun lalu menyajikan aplikasi ke ponsel di WiFi yang sama.
 * Berjalan di port sendiri, jadi tidak mengganggu `pnpm dev`.
 */
import { spawnSync, spawn } from 'node:child_process';
import { createSocket } from 'node:dgram';
import { createRequire } from 'node:module';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const port = process.env.LAN_PORT ?? '3200';

/** Alamat kartu jaringan yang dipakai ke luar. Socket UDP ini tidak mengirim apa pun. */
const address = await new Promise<string>((resolve, reject) => {
  const socket = createSocket('udp4');
  socket.once('error', reject);
  socket.connect(53, '1.1.1.1', () => {
    resolve(socket.address().address);
    socket.close();
  });
}).catch(() => {
  throw new Error('PC ini tidak tersambung ke jaringan');
});
const url = `http://${address}:${port}`;

const build = spawnSync('pnpm build', { cwd: root, stdio: 'inherit', shell: true });
if (build.status) process.exit(build.status);

const server = spawn(process.execPath, ['src/server.ts'], {
  cwd: path.join(root, 'apps/api'),
  stdio: 'inherit',
  env: {
    ...process.env,
    API_HOST: '0.0.0.0',
    API_PORT: port,
    WEB_ORIGINS: [url, process.env.WEB_ORIGINS].filter(Boolean).join(','),
  },
});
server.on('exit', (code) => process.exit(code ?? 0));
process.on('SIGINT', () => {});

const { toString } = createRequire(path.join(root, 'apps/web/package.json'))('qrcode') as {
  toString(text: string, options: object): Promise<string>;
};
console.log(await toString(url, { type: 'terminal', small: true }));
console.log(`Buka di ponsel yang memakai WiFi yang sama: ${url}\nCtrl+C untuk berhenti.`);
