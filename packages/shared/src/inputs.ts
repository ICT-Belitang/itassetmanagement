/** Bentuk data yang dikirim web ke API. Dipakai API untuk validasi dan web untuk tipe. */
import { z } from 'zod';
import { ASSET_STATUS, CONDITION, LICENSE_TYPE, TICKET_STATUS } from './enums.ts';
import { ROLES } from './roles.ts';

const blankToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);
const name = z.string().trim().min(1).max(120);
const optText = (max = 200) =>
  z.preprocess(blankToNull, z.string().trim().max(max).nullish()).transform((v) => v ?? null);
const optId = z.preprocess(blankToNull, z.uuid().nullish()).transform((v) => v ?? null);
const optDate = z.preprocess(blankToNull, z.iso.date().nullish()).transform((v) => v ?? null);
/** Rupiah utuh, tanpa sen. */
const optMoney = z
  .preprocess(blankToNull, z.coerce.number().int().min(0).max(1e12).nullish())
  .transform((v) => v ?? null);
const active = z.boolean().default(true);

export const siteInput = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{2,12}$/),
  name,
  address: optText(300),
  isActive: active,
});
export const locationInput = z.object({ siteId: z.uuid(), name, isActive: active });
export const categoryInput = z.object({
  name,
  prefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2,5}$/),
  isActive: active,
});
export const vendorInput = z.object({
  name,
  contact: optText(),
  phone: optText(40),
  email: optText(),
  isActive: active,
});
export const employeeInput = z.object({
  nik: optText(40),
  name,
  department: optText(120),
  siteId: optId,
  phone: optText(40),
  email: optText(),
  isActive: active,
});

export const assetInput = z.object({
  name,
  categoryId: z.uuid(),
  brand: optText(120),
  model: optText(120),
  serialNumber: optText(120),
  condition: z.enum(CONDITION).default('good'),
  siteId: z.uuid(),
  locationId: optId,
  vendorId: optId,
  purchaseDate: optDate,
  purchasePrice: optMoney,
  poNumber: optText(60),
  warrantyUntil: optDate,
  notes: optText(2000),
});
export const assetUpdate = assetInput.omit({ categoryId: true });

export const assetQuery = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(ASSET_STATUS).optional(),
  categoryId: z.uuid().optional(),
  siteId: z.uuid().optional(),
  employeeId: z.uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});

export const checkOutInput = z.object({
  employeeId: z.uuid(),
  siteId: z.uuid(),
  locationId: optId,
  condition: z.enum(CONDITION),
  dueDate: optDate,
  note: optText(500),
});
export const checkInInput = z.object({
  siteId: z.uuid(),
  locationId: optId,
  condition: z.enum(CONDITION),
  note: optText(500),
});
/** Hilang, ditemukan kembali, dihapuskan: selalu dengan alasan. */
export const dispositionInput = z.object({
  action: z.enum(['lost', 'recovered', 'retired']),
  note: z.string().trim().min(3).max(500),
});

export const ticketInput = z.object({
  assetId: z.uuid(),
  title: name,
  description: optText(2000),
  vendorId: optId,
});
export const ticketUpdate = z
  .object({
    status: z.enum(TICKET_STATUS),
    vendorId: optId,
    cost: optMoney,
    resolution: optText(2000),
    condition: z.enum(CONDITION).optional(),
  })
  .refine((t) => t.status !== 'done' || !!t.resolution, { path: ['resolution'] })
  .refine((t) => t.status !== 'at_vendor' || !!t.vendorId, { path: ['vendorId'] });

export const licenseInput = z
  .object({
    name,
    type: z.enum(LICENSE_TYPE),
    vendorId: optId,
    licenseKey: optText(1000),
    seats: z.coerce.number().int().min(1).max(100_000),
    startsOn: optDate,
    expiresOn: optDate,
    cost: optMoney,
    notes: optText(2000),
    isActive: active,
  })
  .refine((l) => l.type !== 'subscription' || !!l.expiresOn, { path: ['expiresOn'] })
  .refine((l) => !l.startsOn || !l.expiresOn || l.startsOn <= l.expiresOn, {
    path: ['expiresOn'],
  });
/** Satu kursi untuk satu karyawan atau satu aset. */
export const seatInput = z
  .object({ employeeId: optId, assetId: optId })
  .refine((s) => !!s.employeeId !== !!s.assetId, { path: ['employeeId'] });

export const consumableInput = z.object({
  name,
  unit: z.string().trim().min(1).max(20),
  siteId: z.uuid(),
  minStock: z.coerce.number().int().min(0).max(1e6),
  isActive: active,
});
const qty = z.coerce.number().int().min(1).max(1e6);
export const movementInput = z.discriminatedUnion('type', [
  z.object({ type: z.literal('in'), quantity: qty, note: optText(500) }),
  z.object({ type: z.literal('out'), quantity: qty, employeeId: optId, note: optText(500) }),
  /** quantity = hasil hitung fisik, bukan selisihnya. */
  z.object({
    type: z.literal('count'),
    quantity: z.coerce.number().int().min(0).max(1e6),
    note: z.string().trim().min(3).max(500),
  }),
]);

export const auditInput = z.object({ name, siteId: z.uuid(), locationId: optId });
export const scanInput = z.object({
  tag: z.string().trim().min(1).max(500),
  /** Lokasi tempat petugas berdiri saat memindai. */
  locationId: optId,
  condition: z.enum(CONDITION).optional(),
});
export const auditCloseInput = z.object({ applyLocations: z.boolean() });

/** Sama dengan setelan Password di Clerk, yang tetap memeriksa ulang. */
export const PASSWORD_MIN = 15;
export const PASSWORD_MAX = 72;
const password = z.string().min(PASSWORD_MIN).max(PASSWORD_MAX);
export const accountInput = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^(?=.*[a-z_-])[a-z0-9_-]{4,64}$/),
  name,
  password,
  role: z.enum(ROLES),
});
export const passwordInput = z.object({ password });
/** null mencabut akses. */
export const roleInput = z.object({ role: z.enum(ROLES).nullable() });
