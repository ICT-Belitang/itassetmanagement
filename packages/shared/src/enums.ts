/** Nilai yang disimpan di database, beserta label yang tampil di layar. */
export const ASSET_STATUS = ['available', 'assigned', 'maintenance', 'lost', 'retired'] as const;
export type AssetStatus = (typeof ASSET_STATUS)[number];
export const assetStatusLabel: Record<AssetStatus, string> = {
  available: 'Tersedia',
  assigned: 'Dipakai',
  maintenance: 'Diperbaiki',
  lost: 'Hilang',
  retired: 'Dihapuskan',
};

export const CONDITION = ['good', 'fair', 'broken'] as const;
export type Condition = (typeof CONDITION)[number];
export const conditionLabel: Record<Condition, string> = {
  good: 'Baik',
  fair: 'Kurang baik',
  broken: 'Rusak',
};

export const TICKET_STATUS = ['open', 'in_progress', 'at_vendor', 'done', 'cancelled'] as const;
export type TicketStatus = (typeof TICKET_STATUS)[number];
export const ticketStatusLabel: Record<TicketStatus, string> = {
  open: 'Baru',
  in_progress: 'Dikerjakan',
  at_vendor: 'Di vendor',
  done: 'Selesai',
  cancelled: 'Dibatalkan',
};
export const TICKET_OPEN = ['open', 'in_progress', 'at_vendor'] as const satisfies TicketStatus[];

export const LICENSE_TYPE = ['subscription', 'perpetual'] as const;
export type LicenseType = (typeof LICENSE_TYPE)[number];
export const licenseTypeLabel: Record<LicenseType, string> = {
  subscription: 'Langganan',
  perpetual: 'Beli putus',
};

export const MOVEMENT_TYPE = ['in', 'out', 'count'] as const;
export type MovementType = (typeof MOVEMENT_TYPE)[number];
export const movementTypeLabel: Record<MovementType, string> = {
  in: 'Masuk',
  out: 'Keluar',
  count: 'Koreksi hitung',
};

export const AUDIT_STATUS = ['open', 'closed'] as const;
export type AuditStatus = (typeof AUDIT_STATUS)[number];
export const auditStatusLabel: Record<AuditStatus, string> = {
  open: 'Berjalan',
  closed: 'Selesai',
};

export const AUDIT_RESULT = ['pending', 'found', 'misplaced', 'unexpected', 'missing'] as const;
export type AuditResult = (typeof AUDIT_RESULT)[number];
export const auditResultLabel: Record<AuditResult, string> = {
  pending: 'Belum dipindai',
  found: 'Sesuai',
  misplaced: 'Salah lokasi',
  unexpected: 'Di luar daftar',
  missing: 'Tidak ditemukan',
};

export const EVENT_TYPE = [
  'created',
  'updated',
  'checked_out',
  'checked_in',
  'maintenance_opened',
  'maintenance_closed',
  'audited',
  'moved',
  'lost',
  'recovered',
  'retired',
] as const;
export type EventType = (typeof EVENT_TYPE)[number];
export const eventTypeLabel: Record<EventType, string> = {
  created: 'Didaftarkan',
  updated: 'Data diubah',
  checked_out: 'Diserahkan',
  checked_in: 'Dikembalikan',
  maintenance_opened: 'Masuk perbaikan',
  maintenance_closed: 'Perbaikan ditutup',
  audited: 'Dipindai saat opname',
  moved: 'Pindah lokasi',
  lost: 'Dinyatakan hilang',
  recovered: 'Ditemukan kembali',
  retired: 'Dihapuskan',
};
