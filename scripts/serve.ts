/**
 * pnpm online: membangun lalu menyajikan aplikasi untuk Cloudflare Tunnel (hanya dari PC ini).
 * pnpm lan: sama, tapi dibuka langsung oleh ponsel di WiFi yang sama.
 * Keduanya berjalan di port sendiri, jadi tidak mengganggu `pnpm dev`.
 */
import { spawnSync, spawn } from 'node:child_process';
import { createSocket } from 'node:dgram';
import { createRequire } from 'node:module';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const port = process.env.SERVE_PORT ?? '3200';
const lan = process.argv[2] === 'lan';

/** Alamat kartu jaringan yang dipakai ke luar. Socket UDP ini tidak mengirim apa pun. */
const lanAddress = () =>
  new Promise<string>((resolve, reject) => {
    const socket = createSocket('udp4');
    socket.once('error', reject);
    socket.connect(53, '1.1.1.1', () => {
      resolve(socket.address().address);
      socket.close();
    });
  }).catch(() => {
    throw new Error('PC ini tidak tersambung ke jaringan');
  });

const url = lan ? `http://${await lanAddress()}:${port}` : process.env.VITE_PUBLIC_URL;
if (!url?.startsWith(lan ? 'http://' : 'https://'))
  throw new Error('Isi VITE_PUBLIC_URL di .env dengan alamat https aplikasi');

const build = spawnSync('pnpm build', { cwd: root, stdio: 'inherit', shell: true });
if (build.status) process.exit(build.status);

const server = spawn(process.execPath, ['src/server.ts'], {
  cwd: path.join(root, 'apps/api'),
  stdio: 'inherit',
  env: {
    ...process.env,
    API_HOST: lan ? '0.0.0.0' : '127.0.0.1',
    API_PORT: port,
    WEB_ORIGINS: [url, process.env.WEB_ORIGINS].filter(Boolean).join(','),
  },
});
const children = [server];
if (!lan)
  children.push(
    spawn(
      'cloudflared',
      ['tunnel', '--no-autoupdate', 'run', '--url', `http://127.0.0.1:${port}`, 'itasset'],
      { stdio: 'inherit' },
    ),
  );
// Aplikasi dan tunnel hidup dan mati bersama.
for (const child of children) {
  child.on('error', (e) =>
    console.error(`Tidak bisa menjalankan ${child.spawnfile}: ${e.message}`),
  );
  child.on('close', (code) => {
    for (const other of children) other.kill();
    process.exitCode ??= code ?? 0;
  });
}
process.on('SIGINT', () => {}); // Ctrl+C sampai ke keduanya sendiri.

const { toString } = createRequire(path.join(root, 'apps/web/package.json'))('qrcode') as {
  toString(text: string, options: object): Promise<string>;
};
console.log(await toString(url, { type: 'terminal', small: true }));
console.log(
  `${lan ? 'Buka di ponsel yang memakai WiFi yang sama' : 'Buka di ponsel atau komputer mana saja'}: ${url}\nCtrl+C untuk berhenti.`,
);
