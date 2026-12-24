import { existsSync } from 'node:fs';
import path from 'node:path';
import fastifyStatic from '@fastify/static';
import { hasRole } from '@itam/shared';
import { sql } from 'drizzle-orm';
import Fastify, { type FastifyInstance, type RouteOptions } from 'fastify';
import { createClerkAuth, type AuthProvider } from './auth/provider.ts';
import type { Db } from './db/client.ts';
import type { Env } from './env.ts';
import { errorHandler, HttpError } from './http/errors.ts';
import { assetRoutes } from './routes/assets.ts';
import { auditRoutes } from './routes/audits.ts';
import { consumableRoutes } from './routes/consumables.ts';
import { actorResolver } from './routes/context.ts';
import { dashboardRoutes } from './routes/dashboard.ts';
import { licenseRoutes } from './routes/licenses.ts';
import { masterRoutes } from './routes/master.ts';
import { ticketRoutes } from './routes/tickets.ts';
import { userRoutes } from './routes/users.ts';

interface AppDeps {
  env: Env;
  db: Db;
  /** Bawaan: Clerk dari env. Tes memasukkan versi tiruan. */
  auth?: AuthProvider | null;
  onRoute?: (route: RouteOptions) => void;
}

const webDist = path.resolve(import.meta.dirname, '../../web/dist');

export async function buildApp({ env, db, onRoute, ...deps }: AppDeps) {
  const auth = deps.auth === undefined ? createClerkAuth(env) : deps.auth;
  const app = Fastify({
    logger:
      env.NODE_ENV === 'test'
        ? false
        : { level: env.LOG_LEVEL, redact: ['req.headers.authorization', 'req.headers.cookie'] },
  });
  if (onRoute) app.addHook('onRoute', onRoute);
  app.setErrorHandler(errorHandler);
  app.addHook('onSend', async (_req, reply) => {
    reply.header('x-content-type-options', 'nosniff');
    reply.header('x-frame-options', 'DENY');
    reply.header('referrer-policy', 'same-origin');
  });

  app.get('/health', async () => {
    await db.execute(sql`select 1`);
    return { ok: true };
  });

  // Pengaturan untuk web, dibaca saat berjalan supaya satu image cocok di semua server.
  // Hanya nilai yang memang publik.
  const config = JSON.stringify({
    clerkPublishableKey: env.CLERK_PUBLISHABLE_KEY,
    publicUrl: env.PUBLIC_URL,
  });
  app.get('/config.js', (_req, reply) =>
    reply
      .header('cache-control', 'no-store')
      .type('text/javascript; charset=utf-8')
      .send(`window.__ITAM__ = ${config};\n`),
  );

  if (!auth) app.log.warn('Kunci Clerk belum diisi: semua endpoint /api menjawab 503');
  await app.register((api) => apiRoutes(api, db, auth), { prefix: '/api' });

  // Produksi: hasil `pnpm build` disajikan dari proses yang sama.
  if (existsSync(path.join(webDist, 'index.html'))) {
    await app.register(fastifyStatic, { root: webDist });
    app.setNotFoundHandler((req, reply) =>
      req.method === 'GET' && !path.extname(req.url.split('?')[0]!)
        ? reply.sendFile('index.html')
        : reply.code(404).send({ error: 'Tidak ditemukan', code: 'not_found' }),
    );
  }
  return app;
}

/** Semua route di sini butuh pengguna yang masuk dengan peran minimal `minRole`. */
async function apiRoutes(app: FastifyInstance, db: Db, auth: AuthProvider | null) {
  app.decorateRequest('user', null);
  app.addHook('onRequest', async (req) => {
    if (!auth) throw new HttpError(503, 'auth_not_configured', 'Login belum dikonfigurasi');
    req.user = await auth.authenticate(req);
    if (!req.user) throw new HttpError(401, 'unauthorized', 'Silakan masuk dulu');
    if (!hasRole(req.user.role, req.routeOptions.config?.minRole ?? 'viewer'))
      throw new HttpError(403, 'forbidden', 'Peran Anda tidak boleh melakukan ini');
  });
  app.addHook('onSend', async (_req, reply) => {
    reply.header('cache-control', 'no-store');
  });
  app.setNotFoundHandler((_req, reply) =>
    reply.code(404).send({ error: 'Tidak ditemukan', code: 'not_found' }),
  );
  if (!auth) {
    app.all('/*', async () => null);
    return;
  }

  const routes = { db, auth, actorId: actorResolver(db, auth) };
  app.get('/me', async (req) => {
    await routes.actorId(req);
    return { id: req.user!.clerkUserId, role: req.user!.role };
  });
  masterRoutes(app, routes);
  assetRoutes(app, routes);
  ticketRoutes(app, routes);
  licenseRoutes(app, routes);
  consumableRoutes(app, routes);
  auditRoutes(app, routes);
  dashboardRoutes(app, routes);
  userRoutes(app, routes);
}
