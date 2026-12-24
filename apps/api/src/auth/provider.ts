import { createClerkClient, type User } from '@clerk/backend';
import { parseRole, type Role } from '@itam/shared';
import type { FastifyRequest } from 'fastify';
import type { Env } from '../env.ts';

export interface SessionUser {
  clerkUserId: string;
  /** Dari klaim `role` di token sesi (publicMetadata.role di Clerk). */
  role: Role | null;
}
export interface Account {
  id: string;
  name: string;
  username: string | null;
  role: Role | null;
  lastSignInAt: number | null;
}

/** Yang dibutuhkan API dari penyedia login. Tes memakai versi tiruan. */
export interface AuthProvider {
  authenticate(req: FastifyRequest): Promise<SessionUser | null>;
  getAccount(clerkUserId: string): Promise<Account>;
  listAccounts(): Promise<Account[]>;
  createAccount(input: {
    username: string;
    name: string;
    password: string;
    role: Role;
  }): Promise<void>;
  /** Sekaligus mengeluarkan orangnya dari semua perangkat. */
  setPassword(clerkUserId: string, password: string): Promise<void>;
  /** null mencabut akses. Token sesi ikut berubah dalam sekitar satu menit. */
  setRole(clerkUserId: string, role: Role | null): Promise<void>;
}

const metaName = (m: Record<string, unknown> | null | undefined) =>
  typeof m?.name === 'string' && m.name.trim() ? m.name.trim() : null;

const toAccount = (u: User): Account => {
  const own = [u.firstName, u.lastName].filter(Boolean).join(' ').trim();
  return {
    id: u.id,
    name: metaName(u.publicMetadata) ?? (own || u.username || u.id),
    username: u.username,
    role: parseRole(u.publicMetadata.role),
    lastSignInAt: u.lastSignInAt,
  };
};
/** null bila kunci Clerk belum diisi: semua endpoint /api lalu menjawab 503. */
export function createClerkAuth(env: Env): AuthProvider | null {
  const { CLERK_SECRET_KEY: secretKey, CLERK_PUBLISHABLE_KEY: publishableKey } = env;
  if (!secretKey || !publishableKey) return null;
  const clerk = createClerkClient({ secretKey, publishableKey });

  return {
    async authenticate(req) {
      const { authorization } = req.headers;
      if (!authorization) return null;
      // Hanya header Authorization yang diteruskan. Cookie diabaikan, jadi situs lain
      // tidak bisa menumpang sesi pengguna (CSRF).
      const state = await clerk.authenticateRequest(
        new Request(new URL(req.url, env.WEB_ORIGINS[0]), { headers: { authorization } }),
        { authorizedParties: env.WEB_ORIGINS },
      );
      if (!state.isAuthenticated) return null;
      const { userId, sessionClaims } = state.toAuth();
      const claims = sessionClaims as Record<string, unknown>;
      return { clerkUserId: userId, role: parseRole(claims.role) };
    },
    getAccount: async (id) => toAccount(await clerk.users.getUser(id)),
    async listAccounts() {
      const all: Account[] = [];
      for (;;) {
        const page = await clerk.users.getUserList({ limit: 100, offset: all.length });
        all.push(...page.data.map(toAccount));
        if (page.data.length === 0 || all.length >= page.totalCount) return all;
      }
    },
    async createAccount({ username, name, password, role }) {
      await clerk.users.createUser({ username, password, publicMetadata: { role, name } });
    },
    async setPassword(id, password) {
      await clerk.users.updateUser(id, { password, signOutOfOtherSessions: true });
    },
    async setRole(id, role) {
      await clerk.users.updateUserMetadata(id, { publicMetadata: { role } });
    },
  };
}
