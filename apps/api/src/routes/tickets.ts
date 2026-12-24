import { ticketInput, ticketStatusLabel, ticketUpdate } from '@itam/shared';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { appUsers, assets, employees, sites, tickets, vendors } from '../db/schema.ts';
import { conflict, idOf, notFound, parse } from '../http/errors.ts';
import { lockAsset } from './assets.ts';
import { logEvent, staff, type RouteDeps } from './context.ts';

export const ticketNumber = (n: number) => `PB-${String(n).padStart(4, '0')}`;

export function ticketRoutes(app: FastifyInstance, { db, actorId }: RouteDeps) {
  const base = () =>
    db
      .select({
        id: tickets.id,
        number: tickets.number,
        title: tickets.title,
        description: tickets.description,
        status: tickets.status,
        vendorId: tickets.vendorId,
        vendor: vendors.name,
        cost: tickets.cost,
        resolution: tickets.resolution,
        openedAt: tickets.openedAt,
        openedBy: appUsers.name,
        closedAt: tickets.closedAt,
        assetId: assets.id,
        assetTag: assets.tag,
        assetName: assets.name,
        assetCondition: assets.condition,
        site: sites.name,
        employee: employees.name,
      })
      .from(tickets)
      .innerJoin(assets, eq(assets.id, tickets.assetId))
      .innerJoin(sites, eq(sites.id, assets.siteId))
      .leftJoin(employees, eq(employees.id, assets.employeeId))
      .leftJoin(vendors, eq(vendors.id, tickets.vendorId))
      .leftJoin(appUsers, eq(appUsers.id, tickets.openedBy));

  app.get('/tickets', async (req) => {
    const { state } = parse(
      z.object({ state: z.enum(['open', 'closed']).default('open') }),
      req.query,
    );
    return state === 'open'
      ? base().where(isNull(tickets.closedAt)).orderBy(tickets.openedAt)
      : base()
          .where(sql`${tickets.closedAt} is not null`)
          .orderBy(desc(tickets.closedAt))
          .limit(500);
  });
  app.get('/tickets/:id', async (req) => {
    const [row] = await base().where(eq(tickets.id, idOf(req)));
    return row ?? Promise.reject(notFound('Tiket'));
  });

  app.post('/tickets', staff, async (req) => {
    const input = parse(ticketInput, req.body);
    const actor = await actorId(req);
    return db.transaction(async (tx) => {
      const asset = await lockAsset(tx, input.assetId);
      if (asset.status === 'maintenance')
        throw conflict('Aset ini masih punya tiket perbaikan yang terbuka');
      if (asset.status === 'lost' || asset.status === 'retired')
        throw conflict('Aset yang hilang atau dihapuskan tidak bisa diperbaiki');
      const [row] = await tx
        .insert(tickets)
        .values({ ...input, openedBy: actor })
        .returning({ id: tickets.id, number: tickets.number });
      await tx
        .update(assets)
        .set({ status: 'maintenance', updatedAt: sql`now()` })
        .where(eq(assets.id, asset.id));
      await logEvent(tx, {
        assetId: asset.id,
        type: 'maintenance_opened',
        summary: `${ticketNumber(row!.number)}: ${input.title}`,
        actorId: actor,
      });
      return row;
    });
  });

  app.put('/tickets/:id', staff, async (req) => {
    const id = idOf(req);
    const input = parse(ticketUpdate, req.body);
    const actor = await actorId(req);
    return db.transaction(async (tx) => {
      const [found] = await tx
        .select({ assetId: tickets.assetId })
        .from(tickets)
        .where(eq(tickets.id, id));
      if (!found) throw notFound('Tiket');
      // Aset dikunci lebih dulu, urutan yang sama dengan semua transaksi lain.
      const asset = await lockAsset(tx, found.assetId);
      const closing = input.status === 'done' || input.status === 'cancelled';
      const { condition, ...values } = input;
      const [row] = await tx
        .update(tickets)
        .set({ ...values, ...(closing && { closedAt: sql`now()`, closedBy: actor }) })
        .where(and(eq(tickets.id, id), isNull(tickets.closedAt)))
        .returning({ id: tickets.id, number: tickets.number });
      if (!row) throw conflict('Tiket ini sudah ditutup');
      if (closing) {
        await tx
          .update(assets)
          .set({
            status: asset.employeeId ? 'assigned' : 'available',
            ...(condition && { condition }),
            updatedAt: sql`now()`,
          })
          .where(eq(assets.id, asset.id));
        await logEvent(tx, {
          assetId: asset.id,
          type: 'maintenance_closed',
          summary: [
            `${ticketNumber(row.number)} ${ticketStatusLabel[input.status]}`,
            input.resolution,
          ]
            .filter(Boolean)
            .join(': '),
          actorId: actor,
        });
      }
      return { id };
    });
  });
}
