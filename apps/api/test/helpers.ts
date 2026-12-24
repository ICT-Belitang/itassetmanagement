import { randomUUID } from 'node:crypto';
import { ClerkAPIResponseError } from '@clerk/backend/errors';
import type { Role } from '@itam/shared';
import type { RouteOptions } from 'fastify';
import { afterAll, expect } from 'vitest';
import { buildApp } from '../src/app.ts';
import type { Account, AuthProvider } from '../src/auth/provider.ts';
import { createDb } from '../src/db/client.ts';
import { loadEnv } from '../src/env.ts';

/** Clerk tiruan: token "Bearer admin" berarti pengguna dengan peran admin. */
export function fakeAuth() {
  const calls = {
    created: [] as unknown[],
    passwords: [] as [string, string][],
    roles: [] as [string, Role | null][],
  };
  const account = (id: string): Account => ({
    id,
    name: `Nama ${id}`,
    username: id.replace('user_', ''),
    role: null,
    lastSignInAt: null,
  });
  const auth: AuthProvider = {
    async authenticate(req) {
      const token = req.headers.authorization?.replace('Bearer ', '');
      if (!token) return null;
      const role = (['viewer', 'staff', 'admin'] as const).find((r) => r === token) ?? null;
      return { clerkUserId: `user_${token}`, role };
    },
    getAccount: async (id) => account(id),
    listAccounts: async () => [account('user_admin')],
    createAccount: async (a) => {
      if (a.username === 'terpakai')
        throw new ClerkAPIResponseError('ditolak', {
          status: 422,
          data: [{ code: 'form_identifier_exists', message: 'taken' }],
        });
      calls.created.push(a);
    },
    setPassword: async (id, password) => void calls.passwords.push([id, password]),
    setRole: async (id, role) => void calls.roles.push([id, role]),
  };
  return { auth, calls };
}

export async function testApp() {
  const env = loadEnv({ NODE_ENV: 'test', DATABASE_URL: process.env.TEST_DATABASE_URL });
  const { db, pool } = createDb(env.DATABASE_URL, 8);
  const { auth, calls } = fakeAuth();
  const routes: RouteOptions[] = [];
  const app = await buildApp({ env, db, auth, onRoute: (r) => routes.push(r) });
  await app.ready();
  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Body = any;
  const call = async (method: string, url: string, body?: unknown, who: string = 'admin') => {
    const res = await app.inject({
      method: method as 'GET',
      url: `/api${url}`,
      headers: who ? { authorization: `Bearer ${who}` } : {},
      ...(body !== undefined && { payload: body as object }),
    });
    return { status: res.statusCode, body: res.json() as Body };
  };
  const ok = async (method: string, url: string, body?: unknown, who?: string) => {
    const res = await call(method, url, body, who);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body;
  };

  /** Site, lokasi, kategori dan karyawan sendiri, jadi berkas tes bisa jalan bersamaan. */
  const letters = () =>
    [...randomUUID().replace(/-/g, '')]
      .slice(0, 5)
      .map((c) => String.fromCharCode(65 + parseInt(c, 16)))
      .join('');
  async function world() {
    const x = randomUUID().slice(0, 8);
    const site = await ok('POST', '/sites', { code: `S${x}`, name: `Site ${x}` });
    const room = await ok('POST', '/locations', { siteId: site.id, name: 'Ruang IT' });
    const store = await ok('POST', '/locations', { siteId: site.id, name: 'Gudang' });
    const prefix = letters();
    const category = await ok('POST', '/categories', { name: `Kategori ${x}`, prefix });
    const person = await ok('POST', '/employees', { name: `Budi ${x}` });
    const asset = (extra: object = {}) =>
      ok('POST', '/assets', {
        name: 'Laptop uji',
        categoryId: category.id,
        siteId: site.id,
        locationId: room.id,
        ...extra,
      });
    const checkout = (id: string, employeeId: string = person.id, extra: object = {}) =>
      call('POST', `/assets/${id}/checkout`, {
        employeeId,
        siteId: site.id,
        locationId: room.id,
        condition: 'good',
        ...extra,
      });
    const checkin = (id: string) =>
      call('POST', `/assets/${id}/checkin`, {
        siteId: site.id,
        locationId: store.id,
        condition: 'fair',
      });
    return { x, site, room, store, prefix, category, person, asset, checkout, checkin };
  }
  return { app, db, call, ok, world, routes, calls };
}
