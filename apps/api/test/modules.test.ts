import { describe, expect, it } from 'vitest';
import { testApp } from './helpers.ts';

const t = await testApp();
const day = (offset: number) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);

describe('lisensi', () => {
  const license = { name: 'Office', type: 'subscription', seats: 1, expiresOn: day(30) };

  it('tidak pernah melebihi jumlah kursi, walau diminta bersamaan', async () => {
    const w = await t.world();
    const { id } = await t.ok('POST', '/licenses', license);
    const other = await t.ok('POST', '/employees', { name: 'Sari' });
    const seat = (employeeId: string) => t.call('POST', `/licenses/${id}/seats`, { employeeId });
    const both = await Promise.all([seat(w.person.id), seat(other.id)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    const { holders, used } = await t.ok('GET', `/licenses/${id}`);
    expect(used).toBe(1);
    await t.ok('DELETE', `/licenses/${id}/seats/${holders[0].id}`);
    expect((await seat(other.id)).status).toBe(200);
  });

  it('menolak lisensi yang sudah berakhir dan pengurangan di bawah pemakaian', async () => {
    const w = await t.world();
    const old = await t.ok('POST', '/licenses', { ...license, expiresOn: day(-3) });
    const seat = { employeeId: w.person.id };
    expect((await t.call('POST', `/licenses/${old.id}/seats`, seat)).status).toBe(409);
    const { id } = await t.ok('POST', '/licenses', { ...license, seats: 3 });
    const a = await w.asset();
    await t.ok('POST', `/licenses/${id}/seats`, seat);
    await t.ok('POST', `/licenses/${id}/seats`, { assetId: a.id });
    expect((await t.call('PUT', `/licenses/${id}`, { ...license, seats: 1 })).status).toBe(409);
    await t.ok('POST', `/assets/${a.id}/disposition`, { action: 'retired', note: 'rusak total' });
    await t.ok('PUT', `/licenses/${id}`, { ...license, seats: 1 });
  });

  it('kunci lisensi tidak terlihat oleh pemantau', async () => {
    const { id } = await t.ok('POST', '/licenses', { ...license, licenseKey: 'AAAA-BBBB' });
    expect((await t.ok('GET', `/licenses/${id}`, undefined, 'staff')).licenseKey).toBe('AAAA-BBBB');
    const seen = await t.ok('GET', `/licenses/${id}`, undefined, 'viewer');
    expect(seen).toMatchObject({ licenseKey: null, hasKey: true });
    const rows = await t.ok('GET', '/licenses', undefined, 'viewer');
    expect(JSON.stringify(rows)).not.toContain('AAAA-BBBB');
  });
});

describe('barang habis pakai', () => {
  it('stok mengikuti pergerakan dan tidak bisa minus', async () => {
    const w = await t.world();
    const item = { name: 'Toner', unit: 'pcs', siteId: w.site.id, minStock: 2 };
    const { id } = await t.ok('POST', '/consumables', item);
    const move = (body: object) => t.call('POST', `/consumables/${id}/movements`, body);
    await move({ type: 'in', quantity: 5 });
    const out = await Promise.all([
      move({ type: 'out', quantity: 3, employeeId: w.person.id }),
      move({ type: 'out', quantity: 3 }),
    ]);
    expect(out.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await move({ type: 'count', quantity: 1 })).status).toBe(400);
    expect((await move({ type: 'count', quantity: 1, note: 'hitung fisik' })).body.stock).toBe(1);
    const { movements } = await t.ok('GET', `/consumables/${id}`);
    expect(movements.map((m: { delta: number }) => m.delta)).toEqual([-1, -3, 5]);
    const { lowStock } = await t.ok('GET', '/dashboard');
    expect(lowStock.map((c: { id: string }) => c.id)).toContain(id);
  });
});

describe('stock opname', () => {
  it('membedakan sesuai, salah lokasi, di luar daftar, dan tidak ditemukan', async () => {
    const [w, other] = await Promise.all([t.world(), t.world()]);
    const [a, b, c] = [await w.asset(), await w.asset(), await w.asset()];
    const gone = await w.asset();
    await t.ok('POST', `/assets/${gone.id}/disposition`, { action: 'lost', note: 'hilang' });
    const stray = await other.asset();
    const audit = await t.ok('POST', '/audits', { name: 'Opname', siteId: w.site.id });
    const scan = (tag: string, locationId: string) =>
      t.call('POST', `/audits/${audit.id}/scan`, { tag, locationId });

    expect((await scan(a.tag, w.room.id)).body.result).toBe('found');
    expect((await scan(`https://aset.id/a/${b.tag}`, w.store.id)).body.result).toBe('misplaced');
    expect((await scan(stray.tag, w.store.id)).body.result).toBe('unexpected');
    expect((await scan(stray.tag, w.store.id)).body).toMatchObject({
      result: 'unexpected',
      repeat: true,
    });
    expect((await scan('https://contoh.id/promo', w.room.id)).body.code).toBe('not_a_label');
    expect((await scan('ZZZZZ-9999', w.room.id)).status).toBe(404);
    expect((await scan(a.tag, other.room.id)).status).toBe(400);

    const closed = await t.ok('POST', `/audits/${audit.id}/close`, { applyLocations: true });
    expect(closed.moved).toBe(2);
    const result = await t.ok('GET', `/audits/${audit.id}`);
    expect(result).toMatchObject({
      status: 'closed',
      pending: 0,
      found: 1,
      misplaced: 1,
      unexpected: 1,
      missing: 1,
    });
    const missing = result.items.find((i: { result: string }) => i.result === 'missing');
    expect(missing.tag).toBe(c.tag);
    expect((await t.ok('GET', `/assets/${b.id}`)).location).toBe('Gudang');
    expect(await t.ok('GET', `/assets/${stray.id}`)).toMatchObject({
      siteId: w.site.id,
      location: 'Gudang',
    });
    expect((await scan(c.tag, w.room.id)).status).toBe(409);
  });
});

describe('beranda', () => {
  it('menampilkan yang terlambat, akan berakhir, dan sedang diperbaiki', async () => {
    const w = await t.world();
    const a = await w.asset({ warrantyUntil: day(20) });
    const b = await w.asset({ warrantyUntil: day(200) });
    await w.checkout(a.id, w.person.id, { dueDate: day(-5) });
    const ticket = await t.ok('POST', '/tickets', { assetId: b.id, title: 'Kipas bunyi' });
    const lic = { name: 'Antivirus', type: 'subscription', seats: 5, expiresOn: day(10) };
    const license = await t.ok('POST', '/licenses', lic);
    const d = await t.ok('GET', '/dashboard', undefined, 'viewer');
    const ids = (rows: { assetId?: string; id?: string }[]) => rows.map((r) => r.assetId ?? r.id);
    expect(ids(d.overdue)).toContain(a.id);
    expect(ids(d.warranties)).toContain(a.id);
    expect(ids(d.warranties)).not.toContain(b.id);
    expect(ids(d.openTickets)).toContain(ticket.id);
    expect(ids(d.expiring)).toContain(license.id);
    const site = d.bySite.filter((s: { siteId: string }) => s.siteId === w.site.id);
    expect(site).toHaveLength(2);
  });
});
