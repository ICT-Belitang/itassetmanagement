import { consumableInput, movementInput } from '@itam/shared';
import { asc, desc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { appUsers, consumableMovements, consumables, employees, sites } from '../db/schema.ts';
import { conflict, idOf, notFound, parse } from '../http/errors.ts';
import { staff, type RouteDeps } from './context.ts';

export function consumableRoutes(app: FastifyInstance, { db, actorId }: RouteDeps) {
  const base = () =>
    db
      .select({
        id: consumables.id,
        name: consumables.name,
        unit: consumables.unit,
        siteId: consumables.siteId,
        site: sites.name,
        minStock: consumables.minStock,
        stock: consumables.stock,
        isActive: consumables.isActive,
      })
      .from(consumables)
      .innerJoin(sites, eq(sites.id, consumables.siteId));

  app.get('/consumables', async () => base().orderBy(asc(consumables.name), asc(sites.name)));

  app.get('/consumables/:id', async (req) => {
    const id = idOf(req);
    const [row] = await base().where(eq(consumables.id, id));
    if (!row) throw notFound('Barang');
    const movements = await db
      .select({
        id: consumableMovements.id,
        type: consumableMovements.type,
        delta: consumableMovements.delta,
        balance: consumableMovements.balance,
        employee: employees.name,
        note: consumableMovements.note,
        actor: appUsers.name,
        at: consumableMovements.at,
      })
      .from(consumableMovements)
      .leftJoin(employees, eq(employees.id, consumableMovements.employeeId))
      .leftJoin(appUsers, eq(appUsers.id, consumableMovements.actorId))
      .where(eq(consumableMovements.consumableId, id))
      .orderBy(desc(consumableMovements.at), desc(consumableMovements.id))
      .limit(200);
    return { ...row, movements };
  });

  app.post('/consumables', staff, async (req) => {
    const [row] = await db
      .insert(consumables)
      .values(parse(consumableInput, req.body))
      .returning({ id: consumables.id });
    return row;
  });
  app.put('/consumables/:id', staff, async (req) => {
    // Site tetap: stok yang tercatat ada di site itu.
    const values = parse(consumableInput.omit({ siteId: true }), req.body);
    const [row] = await db
      .update(consumables)
      .set(values)
      .where(eq(consumables.id, idOf(req)))
      .returning({ id: consumables.id });
    return row ?? Promise.reject(notFound('Barang'));
  });

  /** Satu-satunya jalan mengubah stok, supaya angka selalu bisa ditelusuri. */
  app.post('/consumables/:id/movements', staff, async (req) => {
    const id = idOf(req);
    const input = parse(movementInput, req.body);
    const actor = await actorId(req);
    return db.transaction(async (tx) => {
      const [item] = await tx
        .select()
        .from(consumables)
        .where(eq(consumables.id, id))
        .for('update');
      if (!item) throw notFound('Barang');
      const delta =
        input.type === 'in'
          ? input.quantity
          : input.type === 'out'
            ? -input.quantity
            : input.quantity - item.stock;
      const balance = item.stock + delta;
      if (balance < 0) throw conflict(`Stok hanya ${item.stock} ${item.unit}`, ['quantity']);
      await tx.update(consumables).set({ stock: balance }).where(eq(consumables.id, id));
      await tx.insert(consumableMovements).values({
        consumableId: id,
        type: input.type,
        delta,
        balance,
        employeeId: input.type === 'out' ? input.employeeId : null,
        note: input.note,
        actorId: actor,
      });
      return { stock: balance };
    });
  });
}
