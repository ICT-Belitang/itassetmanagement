import { describe, expect, it } from 'vitest';
import {
  formatTag,
  hasRole,
  labelUrl,
  licenseInput,
  parseRole,
  parseScan,
  seatInput,
  ticketUpdate,
} from './index.ts';

describe('kode aset', () => {
  it('membaca kembali kode dari alamat yang dicetak di label', () => {
    const tag = formatTag('LPT', 42);
    expect(tag).toBe('LPT-0042');
    expect(parseScan(labelUrl('https://aset.contoh.id/', tag))).toBe(tag);
    expect(parseScan(labelUrl('http://localhost:5174', tag) + '?x=1')).toBe(tag);
  });
  it('menerima ketikan huruf kecil dan spasi', () => {
    expect(parseScan('  lpt-0042 ')).toBe('LPT-0042');
  });
  it('menolak QR yang bukan label aset', () => {
    for (const s of ['', 'https://example.com/promo', 'WIFI:S:tamu;;', 'https://x.id/a/%E0%A4%A'])
      expect(parseScan(s)).toBeNull();
  });
});

describe('peran', () => {
  it('bertingkat, dan peran tak dikenal tidak bisa apa-apa', () => {
    expect(hasRole('admin', 'staff')).toBe(true);
    expect(hasRole('viewer', 'staff')).toBe(false);
    expect(hasRole(parseRole('superuser'), 'viewer')).toBe(false);
  });
});

describe('validasi', () => {
  const license = { name: 'Office', type: 'subscription', seats: 5 };
  const id = '019b0000-0000-7000-8000-000000000001';
  it('langganan wajib punya tanggal berakhir', () => {
    expect(licenseInput.safeParse(license).success).toBe(false);
    expect(licenseInput.safeParse({ ...license, expiresOn: '2027-01-01' }).success).toBe(true);
  });
  it('kursi untuk tepat satu pemegang', () => {
    expect(seatInput.safeParse({}).success).toBe(false);
    expect(seatInput.safeParse({ employeeId: id, assetId: id }).success).toBe(false);
    expect(seatInput.safeParse({ employeeId: id, assetId: '' }).success).toBe(true);
  });
  it('tiket selesai wajib menjelaskan hasilnya', () => {
    expect(ticketUpdate.safeParse({ status: 'done' }).success).toBe(false);
    expect(ticketUpdate.safeParse({ status: 'done', resolution: 'Ganti SSD' }).success).toBe(true);
  });
});
