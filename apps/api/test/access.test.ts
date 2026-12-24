import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import { testApp } from './helpers.ts';

const t = await testApp();
const id = '019b0000-0000-7000-8000-000000000001';
const api = t.routes.filter((r) => r.url.startsWith('/api/') && r.method !== 'HEAD');
const list = api.map((r) => [String(r.method), r.url.replace('/api', '').replace(/:\w+/g, id)]);

describe('hak akses', () => {
  it('mencakup semua route', () => expect(list.length).toBeGreaterThan(35));
  it.each(list)('%s %s menolak yang belum masuk dan yang tanpa peran', async (method, url) => {
    expect((await t.call(method, url, undefined, '')).status).toBe(401);
    expect((await t.call(method, url, undefined, 'tanpaperan')).status).toBe(403);
  });
  it.each(list.filter(([m]) => m !== 'GET'))('%s %s menolak pemantau', async (method, url) => {
    expect((await t.call(method, url, {}, 'viewer')).status).toBe(403);
  });
  it('petugas tidak bisa mengatur pengguna, site, dan kategori', async () => {
    for (const [m, u] of [
      ['GET', '/users'],
      ['POST', '/users'],
      ['PUT', `/users/user_x/password`],
      ['PUT', `/users/user_x/role`],
      ['POST', '/sites'],
      ['POST', '/locations'],
      ['POST', '/categories'],
    ] as const)
      expect((await t.call(m, u, m === 'GET' ? undefined : {}, 'staff')).status, u).toBe(403);
  });
  it('tanpa kunci Clerk semua endpoint menjawab 503', async () => {
    const env = { NODE_ENV: 'test' } as Parameters<typeof buildApp>[0]['env'];
    const app = await buildApp({ env, db: t.db, auth: null });
    const res = await app.inject({
      url: '/api/assets',
      headers: { authorization: 'Bearer admin' },
    });
    expect(res.statusCode).toBe(503);
    await app.close();
  });
});

describe('pengguna', () => {
  const password = 'kalimat rahasia uji';
  const account = { username: 'Petugas_1', name: 'Petugas', password, role: 'staff' };
  it('membuat akun dengan username huruf kecil dan peran', async () => {
    await t.ok('POST', '/users', account);
    expect(t.calls.created).toEqual([{ ...account, username: 'petugas_1' }]);
  });
  it('menandai kolom yang salah', async () => {
    const fields = async (extra: object) => {
      const res = await t.call('POST', '/users', { ...account, ...extra });
      expect(res.status).toBe(400);
      return res.body.fields;
    };
    for (const username of ['abc', '12345', 'dua kata', 'terpakai'])
      expect(await fields({ username }), username).toEqual(['username']);
    expect(await fields({ password: 'pendek' })).toEqual(['password']);
    expect(await fields({ role: 'bos' })).toEqual(['role']);
  });
  it('mengganti kata sandi orang lain, bukan milik sendiri', async () => {
    await t.ok('PUT', '/users/user_lain/password', { password });
    expect(t.calls.passwords).toEqual([['user_lain', password]]);
    expect((await t.call('PUT', '/users/user_admin/password', { password })).status).toBe(409);
  });
  it('admin tidak bisa mengubah peran sendiri', async () => {
    expect((await t.call('PUT', '/users/user_admin/role', { role: 'viewer' })).status).toBe(409);
    await t.ok('PUT', '/users/user_lain/role', { role: null });
    expect(t.calls.roles).toEqual([['user_lain', null]]);
  });
});

describe('config.js', () => {
  const load = async (extra: object) => {
    const env = { NODE_ENV: 'test', ...extra } as Parameters<typeof buildApp>[0]['env'];
    const app = await buildApp({ env, db: t.db, auth: null });
    const res = await app.inject('/config.js');
    await app.close();
    return res;
  };
  it('memuat nilai publik saja', async () => {
    const res = await load({
      CLERK_PUBLISHABLE_KEY: 'pk_test_uji',
      CLERK_SECRET_KEY: 'sk_test_rahasia',
      PUBLIC_URL: 'https://aset.contoh.com',
    });
    expect(res.headers['content-type']).toContain('text/javascript');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toBe(
      'window.__ITAM__ = {"clerkPublishableKey":"pk_test_uji","publicUrl":"https://aset.contoh.com"};\n',
    );
  });
  it('tetap sah saat belum diisi', async () =>
    expect((await load({})).body).toBe('window.__ITAM__ = {};\n'));
});
