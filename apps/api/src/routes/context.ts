import type { Role } from '@itam/shared';
import { and, eq, gt, sql } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import type { AuthProvider, SessionUser } from '../auth/provider.ts';
import type { Db, Tx } from '../db/client.ts';
import { appUsers, assetEvents, locations } from '../db/schema.ts';
import { HttpError } from '../http/errors.ts';

declare module 'fastify' {
  interface FastifyRequest {
    /** Diisi hook /api; selalu ada di dalam handler /api. */
    user: SessionUser | null;
  }
  interface FastifyContextConfig {
    /** Peran terendah yang boleh memakai route ini. Bawaan: viewer. */
    minRole?: Role;
  }
}

export interface RouteDeps {
  db: Db;
  auth: AuthProvider;
  /** Id app_users milik pemanggil, untuk dicatat sebagai pelaku. */
  actorId: (req: FastifyRequest) => Promise<string>;
}

export const staff = { config: { minRole: 'staff' as Role } };
export const admin = { config: { minRole: 'admin' as Role } };

/** Menyalin nama pengguna dari Clerk pada panggilan pertama, lalu sekali sehari. */
export function actorResolver(db: Db, auth: AuthProvider) {
  return async (req: FastifyRequest): Promise<string> => {
    const { clerkUserId } = req.user!;
    const [fresh] = await db
      .select({ id: appUsers.id })
      .from(appUsers)
      .where(
        and(
          eq(appUsers.clerkUserId, clerkUserId),
          gt(appUsers.syncedAt, sql`now() - interval '1 day'`),
        ),
      );
    if (fresh) return fresh.id;
    const { name } = await auth.getAccount(clerkUserId);
    const [row] = await db
      .insert(appUsers)
      .values({ clerkUserId, name })
      .onConflictDoUpdate({
        target: appUsers.clerkUserId,
        set: { name, syncedAt: sql`now()` },
      })
      .returning({ id: appUsers.id });
    return row!.id;
  };
}

/** Tanggal hari ini di WIB; server bisa berjalan di zona waktu lain. */
export const today = sql`(now() at time zone 'Asia/Jakarta')::date`;

export const contains = (text: string) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;

export async function assertLocation(tx: Tx | Db, siteId: string, locationId: string | null) {
  if (!locationId) return;
  const [row] = await tx
    .select({ siteId: locations.siteId })
    .from(locations)
    .where(eq(locations.id, locationId));
  if (row?.siteId !== siteId)
    throw new HttpError(400, 'invalid_request', 'Lokasi bukan bagian dari site itu', [
      'locationId',
    ]);
}

export async function logEvent(tx: Tx, event: typeof assetEvents.$inferInsert) {
  await tx.insert(assetEvents).values(event);
}
