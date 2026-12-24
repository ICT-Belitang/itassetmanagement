import { hasRole, licenseInput, seatInput } from '@itam/shared';
import { and, asc, count, eq, isNull, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { assets, employees, licenses, licenseSeats, vendors } from '../db/schema.ts';
import { conflict, HttpError, idOf, notFound, parse } from '../http/errors.ts';
import { staff, today, type RouteDeps } from './context.ts';

export function licenseRoutes(app: FastifyInstance, { db, actorId }: RouteDeps) {
  const used = db
    .select({ licenseId: licenseSeats.licenseId, n: count().as('n') })
    .from(licenseSeats)
    .where(isNull(licenseSeats.releasedAt))
    .groupBy(licenseSeats.licenseId)
    .as('used');
  const columns = {
    id: licenses.id,
    name: licenses.name,
    type: licenses.type,
    vendorId: licenses.vendorId,
    vendor: vendors.name,
    seats: licenses.seats,
    used: sql<number>`coalesce(${used.n}, 0)::int`,
    startsOn: licenses.startsOn,
    expiresOn: licenses.expiresOn,
    daysLeft: sql<number | null>`${licenses.expiresOn} - ${today}`,
    cost: licenses.cost,
    notes: licenses.notes,
    isActive: licenses.isActive,
  };

  app.get('/licenses', async () =>
    db
      .select(columns)
      .from(licenses)
      .leftJoin(vendors, eq(vendors.id, licenses.vendorId))
      .leftJoin(used, eq(used.licenseId, licenses.id))
      .orderBy(asc(licenses.expiresOn), asc(licenses.name)),
  );

  app.get('/licenses/:id', async (req) => {
    const id = idOf(req);
    const [row] = await db
      .select({ ...columns, licenseKey: licenses.licenseKey })
      .from(licenses)
      .leftJoin(vendors, eq(vendors.id, licenses.vendorId))
      .leftJoin(used, eq(used.licenseId, licenses.id))
      .where(eq(licenses.id, id));
    if (!row) throw notFound('Lisensi');
    const seats = await db
      .select({
        id: licenseSeats.id,
        employee: employees.name,
        assetId: licenseSeats.assetId,
        assetTag: assets.tag,
        assetName: assets.name,
        assignedAt: licenseSeats.assignedAt,
      })
      .from(licenseSeats)
      .leftJoin(employees, eq(employees.id, licenseSeats.employeeId))
      .leftJoin(assets, eq(assets.id, licenseSeats.assetId))
      .where(and(eq(licenseSeats.licenseId, id), isNull(licenseSeats.releasedAt)))
      .orderBy(asc(licenseSeats.assignedAt));
    // Kunci lisensi hanya untuk petugas; pemantau tahu ada, tapi tidak melihat isinya.
    const mayReadKey = hasRole(req.user!.role, 'staff');
    return {
      ...row,
      licenseKey: mayReadKey ? row.licenseKey : null,
      hasKey: !!row.licenseKey,
      holders: seats,
    };
  });

  app.post('/licenses', staff, async (req) => {
    const [row] = await db
      .insert(licenses)
      .values(parse(licenseInput, req.body))
      .returning({ id: licenses.id });
    return row;
  });

  app.put('/licenses/:id', staff, async (req) => {
    const id = idOf(req);
    const input = parse(licenseInput, req.body);
    return db.transaction(async (tx) => {
      const [old] = await tx.select().from(licenses).where(eq(licenses.id, id)).for('update');
      if (!old) throw notFound('Lisensi');
      const n = await tx.$count(
        licenseSeats,
        and(eq(licenseSeats.licenseId, id), isNull(licenseSeats.releasedAt)),
      );
      if (input.seats < n)
        throw conflict(`Sudah ada ${n} kursi terpakai. Lepaskan dulu sebelum mengurangi jumlahnya`);
      await tx.update(licenses).set(input).where(eq(licenses.id, id));
      return { id };
    });
  });

  app.post('/licenses/:id/seats', staff, async (req) => {
    const id = idOf(req);
    const holder = parse(seatInput, req.body);
    const actor = await actorId(req);
    return db.transaction(async (tx) => {
      const [license] = await tx
        .select({
          seats: licenses.seats,
          usable: sql<boolean>`${licenses.isActive} and coalesce(${licenses.expiresOn} >= ${today}, true)`,
        })
        .from(licenses)
        .where(eq(licenses.id, id))
        .for('update');
      if (!license) throw notFound('Lisensi');
      if (!license.usable) throw conflict('Lisensi ini sudah berakhir atau tidak aktif');
      if (holder.employeeId) {
        const [e] = await tx
          .select()
          .from(employees)
          .where(eq(employees.id, holder.employeeId))
          .for('share');
        if (!e?.isActive)
          throw new HttpError(400, 'invalid_request', 'Karyawan tidak aktif', ['employeeId']);
      } else {
        const [a] = await tx
          .select()
          .from(assets)
          .where(eq(assets.id, holder.assetId!))
          .for('share');
        if (!a || a.status === 'retired' || a.status === 'lost')
          throw new HttpError(400, 'invalid_request', 'Aset tidak bisa dipilih', ['assetId']);
      }
      const n = await tx.$count(
        licenseSeats,
        and(eq(licenseSeats.licenseId, id), isNull(licenseSeats.releasedAt)),
      );
      if (n >= license.seats) throw conflict(`Semua ${license.seats} kursi sudah terpakai`);
      const [row] = await tx
        .insert(licenseSeats)
        .values({ licenseId: id, ...holder, assignedBy: actor })
        .returning({ id: licenseSeats.id });
      return row;
    });
  });

  app.delete('/licenses/:id/seats/:seatId', staff, async (req) => {
    const { id, seatId } = parse(z.object({ id: z.uuid(), seatId: z.uuid() }), req.params);
    const actor = await actorId(req);
    const [row] = await db
      .update(licenseSeats)
      .set({ releasedAt: sql`now()`, releasedBy: actor })
      .where(
        and(
          eq(licenseSeats.id, seatId),
          eq(licenseSeats.licenseId, id),
          isNull(licenseSeats.releasedAt),
        ),
      )
      .returning({ id: licenseSeats.id });
    return row ?? Promise.reject(notFound('Kursi lisensi'));
  });
}
