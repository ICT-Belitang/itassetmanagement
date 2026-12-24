import { isClerkAPIResponseError } from '@clerk/backend/errors';
import { accountInput, PASSWORD_MIN, passwordInput, roleInput } from '@itam/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { conflict, HttpError, parse } from '../http/errors.ts';
import { admin, type RouteDeps } from './context.ts';

const clerkId = z.object({ id: z.string().regex(/^user_[A-Za-z0-9_]+$/) });

const clerkMessage: Record<string, [message: string, field: string]> = {
  form_identifier_exists: ['Username ini sudah dipakai', 'username'],
  form_username_invalid_length: ['Username harus 4 sampai 64 karakter', 'username'],
  form_username_invalid_character: [
    'Username hanya boleh berisi huruf, angka, - dan _',
    'username',
  ],
  form_username_needs_non_number_char: ['Username tidak boleh angka semua', 'username'],
  form_password_length_too_short: [
    `Kata sandi terlalu pendek, minimal ${PASSWORD_MIN} karakter`,
    'password',
  ],
  form_password_pwned: [
    'Kata sandi ini pernah bocor di internet, jadi mudah ditebak. Pakai yang lain',
    'password',
  ],
};

/** Penolakan Clerk karena isian pengguna diterjemahkan; gangguan lain diteruskan apa adanya. */
async function viaClerk(action: () => Promise<void>) {
  try {
    await action();
  } catch (err) {
    if (!isClerkAPIResponseError(err) || err.status >= 500) throw err;
    if (err.status === 429)
      throw new HttpError(429, 'rate_limited', 'Terlalu banyak permintaan. Coba lagi nanti');
    if (err.status === 404) throw new HttpError(404, 'not_found', 'Pengguna tidak ditemukan');
    const known = err.errors.flatMap((e) => (clerkMessage[e.code] ? [clerkMessage[e.code]!] : []));
    if (known.length === 0) throw err;
    throw new HttpError(
      400,
      'invalid_request',
      known.map(([message]) => message).join('. '),
      known.map(([, field]) => field),
    );
  }
}

/** Akun login ada di Clerk. Tidak ada email, jadi admin yang membuat akun dan kata sandi. */
export function userRoutes(app: FastifyInstance, { auth }: RouteDeps) {
  app.get('/users', admin, async () => {
    const accounts = await auth.listAccounts();
    return accounts.sort((a, b) => a.name.localeCompare(b.name, 'id'));
  });

  app.post('/users', admin, async (req) => {
    const input = parse(accountInput, req.body);
    await viaClerk(() => auth.createAccount(input));
    return { ok: true };
  });

  app.put('/users/:id/password', admin, async (req) => {
    const { id } = parse(clerkId, req.params);
    const { password } = parse(passwordInput, req.body);
    // Kata sandi sendiri diganti di Akun saya, yang meminta kata sandi lama.
    if (id === req.user!.clerkUserId)
      throw conflict('Ganti kata sandi Anda sendiri lewat Akun saya');
    await viaClerk(() => auth.setPassword(id, password));
    return { ok: true };
  });

  app.put('/users/:id/role', admin, async (req) => {
    const { id } = parse(clerkId, req.params);
    const { role } = parse(roleInput, req.body);
    // Mencegah admin terakhir mengunci dirinya sendiri di luar.
    if (id === req.user!.clerkUserId) throw conflict('Anda tidak bisa mengubah peran sendiri');
    await viaClerk(() => auth.setRole(id, role));
    return { ok: true };
  });
}
