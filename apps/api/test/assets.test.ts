import { describe, expect, it } from 'vitest';
import { testApp } from './helpers.ts';

const t = await testApp();

describe('register aset', () => {
  it('memberi kode urut tanpa kembar walau didaftarkan bersamaan', async () => {
    const w = await t.world();
    const rows = await Promise.all(Array.from({ length: 8 }, () => w.asset()));
    expect(rows.map((r) => r.tag).sort()).toEqual(
      Array.from({ length: 8 }, (_, i) => `${w.prefix}-000${i + 1}`),
    );
    const byTag = await t.ok('GET', `/assets/by-tag/${w.prefix.toLowerCase()}-0003`);
    expect(rows.map((r) => r.id)).toContain(byTag.id);
  });

  it('menolak nomor seri kembar dan lokasi milik site lain', async () => {
    const [w, other] = await Promise.all([t.world(), t.world()]);
    await w.asset({ serialNumber: `SN${w.x}` });
    const body = { name: 'X', categoryId: w.category.id, siteId: w.site.id };
    const dup = await t.call('POST', '/assets', { ...body, serialNumber: `sn${w.x}` });
    expect(dup.status).toBe(409);
    expect(dup.body.error).toContain('Nomor seri');
    expect(dup.body.fields).toEqual(['serialNumber']);
    const loc = await t.call('POST', '/assets', { ...body, locationId: other.room.id });
    expect(loc).toMatchObject({ status: 400, body: { fields: ['locationId'] } });
  });

  it('mencari beberapa kata sekaligus, dan % tidak dianggap wildcard', async () => {
    const w = await t.world();
    const a = await w.asset({ brand: 'Lenovo', model: 'T14' });
    await w.asset({ brand: 'Lenovo', model: 'X1' });
    await w.checkout(a.id);
    const find = (q: string) =>
      t.ok('GET', `/assets?siteId=${w.site.id}&q=${encodeURIComponent(q)}`);
    expect((await find('lenovo t14')).rows).toHaveLength(1);
    expect((await find(`budi ${w.x}`)).total).toBe(1);
    expect((await find('%')).total).toBe(0);
    expect((await find('lenovo')).total).toBe(2);
  });

  it('mencatat hanya kolom yang berubah, dengan nama yang bisa dibaca', async () => {
    const w = await t.world();
    const { id } = await w.asset();
    const edit = {
      name: 'Laptop uji',
      siteId: w.site.id,
      locationId: w.store.id,
      condition: 'good',
    };
    await t.ok('PUT', `/assets/${id}`, edit);
    await t.ok('PUT', `/assets/${id}`, edit);
    const { events } = await t.ok('GET', `/assets/${id}`);
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      type: 'updated',
      changes: { Lokasi: ['Ruang IT', 'Gudang'] },
      actor: 'Nama user_admin',
    });
  });
});

describe('serah terima', () => {
  it('menyerahkan, menolak penyerahan ganda, lalu menerima kembali', async () => {
    const w = await t.world();
    const { id } = await w.asset();
    const both = await Promise.all([w.checkout(id), w.checkout(id)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await t.ok('GET', `/assets/${id}`)).toMatchObject({
      status: 'assigned',
      employee: w.person.name,
    });
    expect((await w.checkin(id)).status).toBe(200);
    expect(await t.ok('GET', `/assets/${id}`)).toMatchObject({
      status: 'available',
      employee: null,
      location: 'Gudang',
      condition: 'fair',
      assignment: null,
    });
    expect((await w.checkin(id)).status).toBe(409);
  });

  it('karyawan yang masih memegang aset tidak bisa dinonaktifkan', async () => {
    const w = await t.world();
    const { id } = await w.asset();
    await w.checkout(id);
    const off = { name: w.person.name, isActive: false };
    expect((await t.call('PUT', `/employees/${w.person.id}`, off)).status).toBe(409);
    await w.checkin(id);
    await t.ok('PUT', `/employees/${w.person.id}`, off);
    expect((await w.checkout(id)).status).toBe(400);
  });

  it('hilang, ditemukan, dihapuskan', async () => {
    const w = await t.world();
    const { id } = await w.asset();
    await w.checkout(id);
    const act = (action: string) =>
      t.call('POST', `/assets/${id}/disposition`, { action, note: 'alasan uji' });
    expect((await act('retired')).status).toBe(409);
    expect((await act('lost')).status).toBe(200);
    const lost = await t.ok('GET', `/assets/${id}`);
    expect(lost).toMatchObject({ status: 'lost', employee: null, assignment: null });
    expect(lost.events[0].summary).toContain(w.person.name);
    expect((await w.checkout(id)).status).toBe(409);
    expect((await act('recovered')).status).toBe(200);
    expect((await act('retired')).status).toBe(200);
    expect((await act('recovered')).status).toBe(409);
    const edit = await t.call('PUT', `/assets/${id}`, { name: 'Y', siteId: w.site.id });
    expect(edit.status).toBe(409);
  });
});

describe('perbaikan', () => {
  it('aset kembali ke pemegangnya setelah tiket selesai', async () => {
    const w = await t.world();
    const { id } = await w.asset();
    await w.checkout(id);
    const ticket = await t.ok('POST', '/tickets', { assetId: id, title: 'Layar mati' });
    expect((await t.ok('GET', `/assets/${id}`)).status).toBe('maintenance');
    expect((await t.call('POST', '/tickets', { assetId: id, title: 'Lagi' })).status).toBe(409);
    const put = (body: object) => t.call('PUT', `/tickets/${ticket.id}`, body);
    expect((await put({ status: 'done' })).body.fields).toEqual(['resolution']);
    expect((await put({ status: 'at_vendor' })).body.fields).toEqual(['vendorId']);
    const vendor = await t.ok('POST', '/vendors', { name: `Vendor ${ticket.id}` });
    expect((await put({ status: 'at_vendor', vendorId: vendor.id })).status).toBe(200);
    const done = { status: 'done', resolution: 'Ganti panel', cost: 1500000, condition: 'good' };
    expect((await put(done)).status).toBe(200);
    expect((await put(done)).status).toBe(409);
    const after = await t.ok('GET', `/assets/${id}`);
    expect(after).toMatchObject({ status: 'assigned', employee: w.person.name });
    expect(after.tickets[0].cost).toBe(1500000);
  });

  it('aset yang dikembalikan saat diperbaiki menjadi tersedia setelah tiket ditutup', async () => {
    const w = await t.world();
    const { id } = await w.asset();
    await w.checkout(id);
    const ticket = await t.ok('POST', '/tickets', { assetId: id, title: 'Baterai' });
    expect((await w.checkin(id)).status).toBe(200);
    expect((await t.ok('GET', `/assets/${id}`)).status).toBe('maintenance');
    await t.ok('PUT', `/tickets/${ticket.id}`, { status: 'cancelled' });
    expect((await t.ok('GET', `/assets/${id}`)).status).toBe('available');
  });
});
