import { auditCloseInput, auditInput, parseScan, scanInput } from '@itam/shared';
import { and, asc, desc, eq, inArray, notInArray, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { FastifyInstance } from 'fastify';
import type { Db, Tx } from '../db/client.ts';
import { appUsers, assets, auditItems, audits, employees, locations, sites } from '../db/schema.ts';
import { conflict, HttpError, idOf, notFound, parse } from '../http/errors.ts';
import { lockAsset } from './assets.ts';
import { assertLocation, logEvent, staff, type RouteDeps } from './context.ts';

const auditNumber = (n: number) => `SO-${String(n).padStart(4, '0')}`;
const nOf = (result: string) =>
  sql<number>`(count(*) filter (where ${auditItems.result} = ${sql.raw(`'${result}'`)}))::int`;

export const auditSummary = (db: Db) =>
  db
    .select({
      id: audits.id,
      number: audits.number,
      name: audits.name,
      siteId: audits.siteId,
      site: sites.name,
      locationId: audits.locationId,
      location: locations.name,
      status: audits.status,
      startedAt: audits.startedAt,
      startedBy: appUsers.name,
      closedAt: audits.closedAt,
      pending: nOf('pending'),
      found: nOf('found'),
      misplaced: nOf('misplaced'),
      unexpected: nOf('unexpected'),
      missing: nOf('missing'),
    })
    .from(audits)
    .innerJoin(sites, eq(sites.id, audits.siteId))
    .leftJoin(locations, eq(locations.id, audits.locationId))
    .leftJoin(appUsers, eq(appUsers.id, audits.startedBy))
    .leftJoin(auditItems, eq(auditItems.auditId, audits.id))
    .groupBy(audits.id, sites.id, locations.id, appUsers.id);

/** Dikunci "share" saat memindai dan "update" saat menutup: tidak ada pindaian yang terlewat. */
async function openAudit(tx: Tx, id: string, lock: 'share' | 'update') {
  const [audit] = await tx.select().from(audits).where(eq(audits.id, id)).for(lock);
  if (!audit) throw notFound('Stock opname');
  if (audit.status !== 'open') throw conflict('Stock opname ini sudah ditutup');
  return audit;
}

export function auditRoutes(app: FastifyInstance, { db, actorId }: RouteDeps) {
  app.get('/audits', async () => auditSummary(db).orderBy(desc(audits.startedAt)));

  app.get('/audits/:id', async (req) => {
    const id = idOf(req);
    const [audit] = await auditSummary(db).where(eq(audits.id, id));
    if (!audit) throw notFound('Stock opname');
    const expected = alias(locations, 'expected');
    const found = alias(locations, 'found');
    const items = await db
      .select({
        id: auditItems.id,
        assetId: assets.id,
        tag: assets.tag,
        name: assets.name,
        employee: employees.name,
        result: auditItems.result,
        expectedLocation: expected.name,
        foundLocation: found.name,
        condition: auditItems.condition,
        scannedAt: auditItems.scannedAt,
      })
      .from(auditItems)
      .innerJoin(assets, eq(assets.id, auditItems.assetId))
      .leftJoin(employees, eq(employees.id, assets.employeeId))
      .leftJoin(expected, eq(expected.id, auditItems.expectedLocationId))
      .leftJoin(found, eq(found.id, auditItems.foundLocationId))
      .where(eq(auditItems.auditId, id))
      .orderBy(asc(assets.tag));
    return { ...audit, items };
  });

  app.post('/audits', staff, async (req) => {
    const input = parse(auditInput, req.body);
    const actor = await actorId(req);
    return db.transaction(async (tx) => {
      await assertLocation(tx, input.siteId, input.locationId);
      const [audit] = await tx
        .insert(audits)
        .values({ ...input, startedBy: actor })
        .returning({ id: audits.id });
      const scope = await tx
        .select({ assetId: assets.id, expectedLocationId: assets.locationId })
        .from(assets)
        .where(
          and(
            eq(assets.siteId, input.siteId),
            input.locationId ? eq(assets.locationId, input.locationId) : undefined,
            notInArray(assets.status, ['lost', 'retired']),
          ),
        );
      if (scope.length === 0)
        throw conflict('Belum ada aset terdaftar di sana, jadi tidak ada yang bisa diperiksa');
      for (let i = 0; i < scope.length; i += 1000)
        await tx
          .insert(auditItems)
          .values(scope.slice(i, i + 1000).map((s) => ({ ...s, auditId: audit!.id })));
      return audit;
    });
  });

  app.post('/audits/:id/scan', staff, async (req) => {
    const id = idOf(req);
    const input = parse(scanInput, req.body);
    const tag = parseScan(input.tag);
    if (!tag) throw new HttpError(400, 'not_a_label', 'Ini bukan label aset', ['tag']);
    const actor = await actorId(req);
    return db.transaction(async (tx) => {
      const [hit] = await tx.select({ id: assets.id }).from(assets).where(eq(assets.tag, tag));
      if (!hit) throw notFound(`Aset ${tag}`);
      const asset = await lockAsset(tx, hit.id);
      const audit = await openAudit(tx, id, 'share');
      await assertLocation(tx, audit.siteId, input.locationId);
      const [item] = await tx
        .select()
        .from(auditItems)
        .where(and(eq(auditItems.auditId, id), eq(auditItems.assetId, asset.id)));
      // Tanpa lokasi di salah satu sisi, tidak ada dasar untuk menyebutnya salah tempat.
      const moved =
        !!item?.expectedLocationId &&
        !!input.locationId &&
        item.expectedLocationId !== input.locationId;
      const result =
        !item || item.result === 'unexpected' ? 'unexpected' : moved ? 'misplaced' : 'found';
      const scan = {
        result,
        foundLocationId: input.locationId,
        condition: input.condition ?? asset.condition,
        scannedAt: sql`now()`,
        scannedBy: actor,
      } as const;
      await tx
        .insert(auditItems)
        .values({ auditId: id, assetId: asset.id, ...scan })
        .onConflictDoUpdate({ target: [auditItems.auditId, auditItems.assetId], set: scan });
      await tx
        .update(assets)
        .set({ lastAuditedAt: sql`now()`, ...(input.condition && { condition: input.condition }) })
        .where(eq(assets.id, asset.id));
      if (!item?.scannedAt)
        await logEvent(tx, {
          assetId: asset.id,
          type: 'audited',
          summary: `${auditNumber(audit.number)}: ${audit.name}`,
          actorId: actor,
        });
      return {
        tag,
        name: asset.name,
        result,
        assetStatus: asset.status,
        repeat: !!item?.scannedAt,
      };
    });
  });

  app.post('/audits/:id/close', staff, async (req) => {
    const id = idOf(req);
    const { applyLocations } = parse(auditCloseInput, req.body);
    const actor = await actorId(req);
    return db.transaction(async (tx) => {
      // Kunci semua aset yang mungkin dipindah dulu (urut id), baru opname-nya:
      // urutan yang sama dengan pemindaian, jadi tidak saling menunggu.
      const lockAssets = () =>
        tx
          .select({ id: assets.id })
          .from(assets)
          .where(
            inArray(
              assets.id,
              tx
                .select({ id: auditItems.assetId })
                .from(auditItems)
                .where(eq(auditItems.auditId, id)),
            ),
          )
          .orderBy(assets.id)
          .for('update');
      if (applyLocations) await lockAssets();
      const audit = await openAudit(tx, id, 'update');
      await tx
        .update(auditItems)
        .set({ result: 'missing' })
        .where(and(eq(auditItems.auditId, id), eq(auditItems.result, 'pending')));

      let moved = 0;
      if (applyLocations) {
        const rows = await tx
          .select({
            assetId: assets.id,
            siteId: assets.siteId,
            locationId: assets.locationId,
            to: auditItems.foundLocationId,
            toName: locations.name,
          })
          .from(auditItems)
          .innerJoin(assets, eq(assets.id, auditItems.assetId))
          .leftJoin(locations, eq(locations.id, auditItems.foundLocationId))
          .where(
            and(
              eq(auditItems.auditId, id),
              inArray(auditItems.result, ['found', 'misplaced', 'unexpected']),
              notInArray(assets.status, ['lost', 'retired']),
            ),
          );
        const [site] = await tx.select().from(sites).where(eq(sites.id, audit.siteId));
        for (const r of rows) {
          const otherSite = r.siteId !== audit.siteId;
          if (!otherSite && (!r.to || r.to === r.locationId)) continue;
          await tx
            .update(assets)
            .set({ siteId: audit.siteId, locationId: r.to, updatedAt: sql`now()` })
            .where(eq(assets.id, r.assetId));
          await logEvent(tx, {
            assetId: r.assetId,
            type: 'moved',
            summary: `Ke ${[site!.name, r.toName].filter(Boolean).join(', ')} (${auditNumber(audit.number)})`,
            actorId: actor,
          });
          moved++;
        }
      }
      await tx
        .update(audits)
        .set({ status: 'closed', closedAt: sql`now()`, closedBy: actor })
        .where(eq(audits.id, id));
      return { id, moved };
    });
  });
}
