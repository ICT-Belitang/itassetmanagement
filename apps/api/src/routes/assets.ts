import {
  assetInput,
  assetQuery,
  assetUpdate,
  checkInInput,
  checkOutInput,
  conditionLabel,
  dispositionInput,
  formatTag,
  parseScan,
} from '@itam/shared';
import { and, asc, count, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Tx } from '../db/client.ts';
import {
  appUsers,
  assetAssignments,
  assetEvents,
  assets,
  categories,
  employees,
  licenses,
  licenseSeats,
  locations,
  sites,
  tickets,
  vendors,
} from '../db/schema.ts';
import { conflict, HttpError, idOf, notFound, parse } from '../http/errors.ts';
import { assertLocation, contains, logEvent, staff, type RouteDeps } from './context.ts';

type Asset = typeof assets.$inferSelect;

export async function lockAsset(tx: Tx, id: string): Promise<Asset> {
  const [row] = await tx.select().from(assets).where(eq(assets.id, id)).for('update');
  if (!row) throw notFound('Aset');
  return row;
}
const patch = (tx: Tx, id: string, values: Partial<Asset>) =>
  tx
    .update(assets)
    .set({ ...values, updatedAt: sql`now()` })
    .where(eq(assets.id, id));

const listColumns = {
  id: assets.id,
  tag: assets.tag,
  name: assets.name,
  brand: assets.brand,
  model: assets.model,
  serialNumber: assets.serialNumber,
  status: assets.status,
  condition: assets.condition,
  category: categories.name,
  siteCode: sites.code,
  siteName: sites.name,
  location: locations.name,
  employeeId: assets.employeeId,
  employee: employees.name,
  warrantyUntil: assets.warrantyUntil,
};

/** Nama untuk id rujukan, supaya riwayat perubahan bisa dibaca orang. */
async function names(tx: Tx, a: Pick<Asset, 'siteId' | 'locationId' | 'vendorId'>) {
  const [s] = await tx.select({ n: sites.name }).from(sites).where(eq(sites.id, a.siteId));
  const [l] = a.locationId
    ? await tx.select({ n: locations.name }).from(locations).where(eq(locations.id, a.locationId))
    : [];
  const [v] = a.vendorId
    ? await tx.select({ n: vendors.name }).from(vendors).where(eq(vendors.id, a.vendorId))
    : [];
  return { site: s?.n ?? null, location: l?.n ?? null, vendor: v?.n ?? null };
}
const text = (v: string | number | null | undefined) => (v == null ? null : String(v));
async function snapshot(tx: Tx, a: Asset): Promise<Record<string, string | null>> {
  const n = await names(tx, a);
  return {
    Nama: a.name,
    Merek: a.brand,
    Model: a.model,
    'Nomor seri': a.serialNumber,
    Kondisi: conditionLabel[a.condition],
    Site: n.site,
    Lokasi: n.location,
    Vendor: n.vendor,
    'Tanggal beli': a.purchaseDate,
    'Harga beli': text(a.purchasePrice),
    'Nomor PO': a.poNumber,
    'Garansi sampai': a.warrantyUntil,
    Catatan: a.notes,
  };
}

export function assetRoutes(app: FastifyInstance, { db, actorId }: RouteDeps) {
  const base = () =>
    db
      .select(listColumns)
      .from(assets)
      .innerJoin(categories, eq(categories.id, assets.categoryId))
      .innerJoin(sites, eq(sites.id, assets.siteId))
      .leftJoin(locations, eq(locations.id, assets.locationId))
      .leftJoin(employees, eq(employees.id, assets.employeeId));

  app.get('/assets', async (req) => {
    const f = parse(assetQuery, req.query);
    const where: (SQL | undefined)[] = [
      f.status && eq(assets.status, f.status),
      f.categoryId && eq(assets.categoryId, f.categoryId),
      f.siteId && eq(assets.siteId, f.siteId),
      f.employeeId && eq(assets.employeeId, f.employeeId),
    ].map((x) => x || undefined);
    // Setiap kata harus cocok di salah satu kolom, urutannya bebas.
    for (const word of f.q?.split(/\s+/).filter(Boolean) ?? []) {
      const like = contains(word);
      where.push(
        or(
          ...[
            assets.tag,
            assets.name,
            assets.brand,
            assets.model,
            assets.serialNumber,
            employees.name,
          ].map((c) => ilike(c, like)),
        ),
      );
    }
    const cond = and(...where);
    const [rows, [total]] = await Promise.all([
      base()
        .where(cond)
        .orderBy(asc(assets.tag))
        .limit(f.pageSize)
        .offset((f.page - 1) * f.pageSize),
      db
        .select({ n: count() })
        .from(assets)
        .leftJoin(employees, eq(employees.id, assets.employeeId))
        .where(cond),
    ]);
    return { rows, total: total!.n };
  });

  /** Aset untuk dicetak labelnya, urut kode. */
  app.get('/labels', async (req) => {
    const { ids } = parse(
      z.object({
        ids: z
          .string()
          .transform((s) => s.split(','))
          .pipe(z.array(z.uuid()).min(1).max(200)),
      }),
      req.query,
    );
    return base().where(inArray(assets.id, ids)).orderBy(asc(assets.tag));
  });

  /** Dari hasil pindai QR atau kode yang diketik. */
  app.get('/assets/by-tag/:tag', async (req) => {
    const tag = parseScan((req.params as { tag: string }).tag);
    const [row] = tag
      ? await db.select({ id: assets.id }).from(assets).where(eq(assets.tag, tag))
      : [];
    return row ?? Promise.reject(notFound('Aset dengan kode itu'));
  });

  app.get('/assets/:id', async (req) => {
    const id = idOf(req);
    const [row] = await db
      .select({
        ...listColumns,
        categoryId: assets.categoryId,
        siteId: assets.siteId,
        locationId: assets.locationId,
        vendorId: assets.vendorId,
        vendor: vendors.name,
        purchaseDate: assets.purchaseDate,
        purchasePrice: assets.purchasePrice,
        poNumber: assets.poNumber,
        notes: assets.notes,
        lastAuditedAt: assets.lastAuditedAt,
      })
      .from(assets)
      .innerJoin(categories, eq(categories.id, assets.categoryId))
      .innerJoin(sites, eq(sites.id, assets.siteId))
      .leftJoin(locations, eq(locations.id, assets.locationId))
      .leftJoin(employees, eq(employees.id, assets.employeeId))
      .leftJoin(vendors, eq(vendors.id, assets.vendorId))
      .where(eq(assets.id, id));
    if (!row) throw notFound('Aset');
    const [[assignment], events, ticketRows, licenseRows] = await Promise.all([
      db
        .select({
          dueDate: assetAssignments.dueDate,
          checkedOutAt: assetAssignments.checkedOutAt,
          note: assetAssignments.noteOut,
        })
        .from(assetAssignments)
        .where(and(eq(assetAssignments.assetId, id), isNull(assetAssignments.checkedInAt))),
      db
        .select({
          id: assetEvents.id,
          type: assetEvents.type,
          summary: assetEvents.summary,
          changes: assetEvents.changes,
          at: assetEvents.at,
          actor: appUsers.name,
        })
        .from(assetEvents)
        .leftJoin(appUsers, eq(appUsers.id, assetEvents.actorId))
        .where(eq(assetEvents.assetId, id))
        .orderBy(desc(assetEvents.at), desc(assetEvents.id)),
      db
        .select({
          id: tickets.id,
          number: tickets.number,
          title: tickets.title,
          status: tickets.status,
          cost: tickets.cost,
          openedAt: tickets.openedAt,
          closedAt: tickets.closedAt,
        })
        .from(tickets)
        .where(eq(tickets.assetId, id))
        .orderBy(desc(tickets.openedAt)),
      db
        .select({ id: licenses.id, name: licenses.name })
        .from(licenseSeats)
        .innerJoin(licenses, eq(licenses.id, licenseSeats.licenseId))
        .where(and(eq(licenseSeats.assetId, id), isNull(licenseSeats.releasedAt))),
    ]);
    return {
      ...row,
      assignment: assignment ?? null,
      events,
      tickets: ticketRows,
      licenses: licenseRows,
    };
  });

  app.post('/assets', staff, async (req) => {
    const input = parse(assetInput, req.body);
    const actor = await actorId(req);
    return db.transaction(async (tx) => {
      await assertLocation(tx, input.siteId, input.locationId);
      // UPDATE mengunci baris kategori, jadi dua pendaftaran bersamaan tidak dapat nomor sama.
      const [cat] = await tx
        .update(categories)
        .set({ nextNumber: sql`${categories.nextNumber} + 1` })
        .where(and(eq(categories.id, input.categoryId), eq(categories.isActive, true)))
        .returning({ prefix: categories.prefix, next: categories.nextNumber });
      if (!cat) throw new HttpError(400, 'invalid_request', 'Kategori tidak aktif', ['categoryId']);
      const [row] = await tx
        .insert(assets)
        .values({ ...input, tag: formatTag(cat.prefix, cat.next - 1) })
        .returning({ id: assets.id, tag: assets.tag });
      await logEvent(tx, { assetId: row!.id, type: 'created', actorId: actor });
      return row;
    });
  });

  app.put('/assets/:id', staff, async (req) => {
    const id = idOf(req);
    const input = parse(assetUpdate, req.body);
    const actor = await actorId(req);
    return db.transaction(async (tx) => {
      const old = await lockAsset(tx, id);
      if (old.status === 'retired') throw conflict('Aset yang sudah dihapuskan tidak bisa diubah');
      await assertLocation(tx, input.siteId, input.locationId);
      await patch(tx, id, input);
      const before = await snapshot(tx, old);
      const after = await snapshot(tx, { ...old, ...input });
      const changes = Object.fromEntries(
        Object.keys(before)
          .filter((k) => before[k] !== after[k])
          .map((k) => [k, [before[k]!, after[k]!] as [string | null, string | null]]),
      );
      if (Object.keys(changes).length)
        await logEvent(tx, { assetId: id, type: 'updated', changes, actorId: actor });
      return { id };
    });
  });

  app.post('/assets/:id/checkout', staff, async (req) => {
    const id = idOf(req);
    const input = parse(checkOutInput, req.body);
    const actor = await actorId(req);
    return db.transaction(async (tx) => {
      const asset = await lockAsset(tx, id);
      if (asset.status !== 'available')
        throw conflict('Hanya aset berstatus Tersedia yang bisa diserahkan');
      // Dikunci supaya karyawan tidak dinonaktifkan di tengah serah terima.
      const [person] = await tx
        .select()
        .from(employees)
        .where(eq(employees.id, input.employeeId))
        .for('share');
      if (!person?.isActive)
        throw new HttpError(400, 'invalid_request', 'Karyawan tidak aktif', ['employeeId']);
      await assertLocation(tx, input.siteId, input.locationId);
      await tx.insert(assetAssignments).values({
        assetId: id,
        employeeId: person.id,
        dueDate: input.dueDate,
        conditionOut: input.condition,
        noteOut: input.note,
        checkedOutBy: actor,
      });
      await patch(tx, id, {
        status: 'assigned',
        employeeId: person.id,
        siteId: input.siteId,
        locationId: input.locationId,
        condition: input.condition,
      });
      const summary = [`Kepada ${person.name}`, input.note].filter(Boolean).join('. ');
      await logEvent(tx, { assetId: id, type: 'checked_out', summary, actorId: actor });
      return { id };
    });
  });

  app.post('/assets/:id/checkin', staff, async (req) => {
    const id = idOf(req);
    const input = parse(checkInInput, req.body);
    const actor = await actorId(req);
    return db.transaction(async (tx) => {
      const asset = await lockAsset(tx, id);
      if (!asset.employeeId) throw conflict('Aset ini tidak sedang dipegang siapa pun');
      await assertLocation(tx, input.siteId, input.locationId);
      const person = await closeAssignment(tx, asset, actor, input.condition, input.note);
      await patch(tx, id, {
        // Aset yang sedang diperbaiki tetap Diperbaiki sampai tiketnya ditutup.
        status: asset.status === 'maintenance' ? 'maintenance' : 'available',
        employeeId: null,
        siteId: input.siteId,
        locationId: input.locationId,
        condition: input.condition,
      });
      const summary = [`Dari ${person}`, input.note].filter(Boolean).join('. ');
      await logEvent(tx, { assetId: id, type: 'checked_in', summary, actorId: actor });
      return { id };
    });
  });

  app.post('/assets/:id/disposition', staff, async (req) => {
    const id = idOf(req);
    const { action, note } = parse(dispositionInput, req.body);
    const actor = await actorId(req);
    return db.transaction(async (tx) => {
      const asset = await lockAsset(tx, id);
      if (asset.status === 'maintenance')
        throw conflict('Tutup tiket perbaikan aset ini terlebih dahulu');
      let summary = note;
      if (action === 'lost') {
        if (asset.status !== 'available' && asset.status !== 'assigned')
          throw conflict('Status aset ini tidak bisa diubah menjadi hilang');
        if (asset.employeeId) {
          const person = await closeAssignment(tx, asset, actor, asset.condition, note);
          summary = `Terakhir dipegang ${person}. ${note}`;
        }
        await patch(tx, id, { status: 'lost', employeeId: null });
      } else if (action === 'recovered') {
        if (asset.status !== 'lost') throw conflict('Aset ini tidak sedang berstatus hilang');
        await patch(tx, id, { status: 'available' });
      } else {
        if (asset.status !== 'available' && asset.status !== 'lost')
          throw conflict('Kembalikan aset dari pemegangnya sebelum dihapuskan');
        await tx
          .update(licenseSeats)
          .set({ releasedAt: sql`now()`, releasedBy: actor })
          .where(and(eq(licenseSeats.assetId, id), isNull(licenseSeats.releasedAt)));
        await patch(tx, id, { status: 'retired' });
      }
      await logEvent(tx, { assetId: id, type: action, summary, actorId: actor });
      return { id };
    });
  });
}

async function closeAssignment(
  tx: Tx,
  asset: Asset,
  actor: string,
  condition: Asset['condition'],
  note: string | null,
): Promise<string> {
  await tx
    .update(assetAssignments)
    .set({ checkedInAt: sql`now()`, checkedInBy: actor, conditionIn: condition, noteIn: note })
    .where(and(eq(assetAssignments.assetId, asset.id), isNull(assetAssignments.checkedInAt)));
  const [person] = await tx
    .select({ name: employees.name })
    .from(employees)
    .where(eq(employees.id, asset.employeeId!));
  return person!.name;
}
