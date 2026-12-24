import { categoryInput, employeeInput, locationInput, siteInput, vendorInput } from '@itam/shared';
import { and, asc, count, eq, isNull, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import {
  assets,
  categories,
  employees,
  licenseSeats,
  locations,
  sites,
  vendors,
} from '../db/schema.ts';
import { conflict, idOf, notFound, parse } from '../http/errors.ts';
import { admin, staff, type RouteDeps } from './context.ts';

/** Data rujukan. Tidak ada hapus: baris dinonaktifkan supaya riwayat tetap utuh. */
export function masterRoutes(app: FastifyInstance, { db }: RouteDeps) {
  app.get('/master', async () => {
    const [s, l, c, v] = await Promise.all([
      db.select().from(sites).orderBy(asc(sites.name)),
      db.select().from(locations).orderBy(asc(locations.name)),
      db.select().from(categories).orderBy(asc(categories.name)),
      db.select().from(vendors).orderBy(asc(vendors.name)),
    ]);
    return { sites: s, locations: l, categories: c, vendors: v };
  });

  app.post('/sites', admin, async (req) => {
    const [row] = await db.insert(sites).values(parse(siteInput, req.body)).returning();
    return row;
  });
  app.put('/sites/:id', admin, async (req) => {
    const values = parse(siteInput, req.body);
    const [row] = await db
      .update(sites)
      .set(values)
      .where(eq(sites.id, idOf(req)))
      .returning();
    return row ?? Promise.reject(notFound('Site'));
  });

  app.post('/locations', admin, async (req) => {
    const [row] = await db.insert(locations).values(parse(locationInput, req.body)).returning();
    return row;
  });
  app.put('/locations/:id', admin, async (req) => {
    // Lokasi tidak bisa pindah site: aset di dalamnya akan ikut salah site.
    const { name, isActive } = parse(locationInput, req.body);
    const [row] = await db
      .update(locations)
      .set({ name, isActive })
      .where(eq(locations.id, idOf(req)))
      .returning();
    return row ?? Promise.reject(notFound('Lokasi'));
  });

  app.post('/categories', admin, async (req) => {
    const [row] = await db.insert(categories).values(parse(categoryInput, req.body)).returning();
    return row;
  });
  app.put('/categories/:id', admin, async (req) => {
    const id = idOf(req);
    const values = parse(categoryInput, req.body);
    return db.transaction(async (tx) => {
      const [old] = await tx.select().from(categories).where(eq(categories.id, id)).for('update');
      if (!old) throw notFound('Kategori');
      if (old.nextNumber > 1 && old.prefix !== values.prefix)
        throw conflict('Awalan kode tidak bisa diubah karena sudah dipakai di label aset');
      const [row] = await tx
        .update(categories)
        .set(values)
        .where(eq(categories.id, id))
        .returning();
      return row;
    });
  });

  app.post('/vendors', staff, async (req) => {
    const [row] = await db.insert(vendors).values(parse(vendorInput, req.body)).returning();
    return row;
  });
  app.put('/vendors/:id', staff, async (req) => {
    const values = parse(vendorInput, req.body);
    const [row] = await db
      .update(vendors)
      .set(values)
      .where(eq(vendors.id, idOf(req)))
      .returning();
    return row ?? Promise.reject(notFound('Vendor'));
  });

  app.get('/employees', async () => {
    const held = db
      .select({ employeeId: assets.employeeId, n: count().as('n') })
      .from(assets)
      .groupBy(assets.employeeId)
      .as('held');
    return db
      .select({
        id: employees.id,
        nik: employees.nik,
        name: employees.name,
        department: employees.department,
        siteId: employees.siteId,
        phone: employees.phone,
        email: employees.email,
        isActive: employees.isActive,
        assetCount: sql<number>`coalesce(${held.n}, 0)::int`,
      })
      .from(employees)
      .leftJoin(held, eq(held.employeeId, employees.id))
      .orderBy(asc(employees.name));
  });
  app.post('/employees', staff, async (req) => {
    const [row] = await db.insert(employees).values(parse(employeeInput, req.body)).returning();
    return row;
  });
  app.put('/employees/:id', staff, async (req) => {
    const id = idOf(req);
    const values = parse(employeeInput, req.body);
    return db.transaction(async (tx) => {
      const [old] = await tx.select().from(employees).where(eq(employees.id, id)).for('update');
      if (!old) throw notFound('Karyawan');
      if (old.isActive && !values.isActive) {
        const nAssets = await tx.$count(assets, eq(assets.employeeId, id));
        const nSeats = await tx.$count(
          licenseSeats,
          and(eq(licenseSeats.employeeId, id), isNull(licenseSeats.releasedAt)),
        );
        if (nAssets + nSeats > 0)
          throw conflict(
            `${old.name} masih memegang ${nAssets} aset dan ${nSeats} lisensi. Kembalikan dulu sebelum dinonaktifkan`,
          );
      }
      const [row] = await tx.update(employees).set(values).where(eq(employees.id, id)).returning();
      return row;
    });
  });
}
