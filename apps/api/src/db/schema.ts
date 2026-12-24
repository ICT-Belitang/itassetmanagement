import {
  ASSET_STATUS,
  AUDIT_RESULT,
  AUDIT_STATUS,
  CONDITION,
  EVENT_TYPE,
  LICENSE_TYPE,
  MOVEMENT_TYPE,
  TICKET_STATUS,
} from '@itam/shared';
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const assetStatus = pgEnum('asset_status', ASSET_STATUS);
export const condition = pgEnum('condition', CONDITION);
export const ticketStatus = pgEnum('ticket_status', TICKET_STATUS);
export const licenseType = pgEnum('license_type', LICENSE_TYPE);
export const movementType = pgEnum('movement_type', MOVEMENT_TYPE);
export const auditStatus = pgEnum('audit_status', AUDIT_STATUS);
export const auditResult = pgEnum('audit_result', AUDIT_RESULT);
export const eventType = pgEnum('event_type', EVENT_TYPE);

const id = () =>
  uuid()
    .primaryKey()
    .default(sql`uuidv7()`);
const at = () => timestamp({ withTimezone: true });
const createdAt = () => at().notNull().defaultNow();
/** Rupiah utuh. */
const money = () => bigint({ mode: 'number' });

/** Salinan pengguna Clerk, supaya riwayat tetap punya nama pelaku. */
export const appUsers = pgTable('app_users', {
  id: id(),
  clerkUserId: text().notNull().unique(),
  name: text().notNull(),
  syncedAt: createdAt(),
});
const actor = () => uuid().references(() => appUsers.id);

export const sites = pgTable('sites', {
  id: id(),
  code: text().notNull().unique('sites_code_unique'),
  name: text().notNull(),
  address: text(),
  isActive: boolean().notNull().default(true),
});

export const locations = pgTable(
  'locations',
  {
    id: id(),
    siteId: uuid()
      .notNull()
      .references(() => sites.id),
    name: text().notNull(),
    isActive: boolean().notNull().default(true),
  },
  (t) => [uniqueIndex('locations_name_unique').on(t.siteId, sql`lower(${t.name})`)],
);

export const categories = pgTable('categories', {
  id: id(),
  name: text().notNull().unique('categories_name_unique'),
  prefix: text().notNull().unique('categories_prefix_unique'),
  /** Nomor berikutnya untuk kode aset kategori ini. */
  nextNumber: integer().notNull().default(1),
  isActive: boolean().notNull().default(true),
});

export const vendors = pgTable(
  'vendors',
  {
    id: id(),
    name: text().notNull(),
    contact: text(),
    phone: text(),
    email: text(),
    isActive: boolean().notNull().default(true),
  },
  (t) => [uniqueIndex('vendors_name_unique').on(sql`lower(${t.name})`)],
);

export const employees = pgTable('employees', {
  id: id(),
  nik: text().unique('employees_nik_unique'),
  name: text().notNull(),
  department: text(),
  siteId: uuid().references(() => sites.id),
  phone: text(),
  email: text(),
  isActive: boolean().notNull().default(true),
});

export const assets = pgTable(
  'assets',
  {
    id: id(),
    tag: text().notNull().unique('assets_tag_unique'),
    name: text().notNull(),
    categoryId: uuid()
      .notNull()
      .references(() => categories.id),
    brand: text(),
    model: text(),
    serialNumber: text(),
    status: assetStatus().notNull().default('available'),
    condition: condition().notNull().default('good'),
    siteId: uuid()
      .notNull()
      .references(() => sites.id),
    locationId: uuid().references(() => locations.id),
    /** Pemegang saat ini; sama dengan asset_assignments yang belum dikembalikan. */
    employeeId: uuid().references(() => employees.id),
    vendorId: uuid().references(() => vendors.id),
    purchaseDate: date(),
    purchasePrice: money(),
    poNumber: text(),
    warrantyUntil: date(),
    notes: text(),
    lastAuditedAt: at(),
    createdAt: createdAt(),
    updatedAt: createdAt(),
  },
  (t) => [
    uniqueIndex('assets_serial_unique').on(sql`lower(${t.serialNumber})`),
    index('assets_site_status_idx').on(t.siteId, t.status),
    index('assets_category_idx').on(t.categoryId),
    index('assets_employee_idx').on(t.employeeId),
    check('assets_holder_check', sql`${t.status} <> 'assigned' or ${t.employeeId} is not null`),
    check(
      'assets_gone_check',
      sql`${t.status} not in ('available', 'lost', 'retired') or ${t.employeeId} is null`,
    ),
  ],
);

export const assetAssignments = pgTable(
  'asset_assignments',
  {
    id: id(),
    assetId: uuid()
      .notNull()
      .references(() => assets.id),
    employeeId: uuid()
      .notNull()
      .references(() => employees.id),
    dueDate: date(),
    conditionOut: condition().notNull(),
    noteOut: text(),
    checkedOutAt: createdAt(),
    checkedOutBy: actor(),
    conditionIn: condition(),
    noteIn: text(),
    checkedInAt: at(),
    checkedInBy: actor(),
  },
  (t) => [
    uniqueIndex('assignments_one_open')
      .on(t.assetId)
      .where(sql`${t.checkedInAt} is null`),
    index('assignments_employee_idx').on(t.employeeId),
  ],
);

export const assetEvents = pgTable(
  'asset_events',
  {
    id: id(),
    assetId: uuid()
      .notNull()
      .references(() => assets.id),
    type: eventType().notNull(),
    summary: text(),
    /** Untuk "updated": { "Nama kolom": [sebelum, sesudah] }. */
    changes: jsonb().$type<Record<string, [string | null, string | null]>>(),
    actorId: actor(),
    at: createdAt(),
  },
  (t) => [index('events_asset_idx').on(t.assetId, t.at.desc())],
);

export const tickets = pgTable(
  'maintenance_tickets',
  {
    id: id(),
    number: integer().notNull().generatedAlwaysAsIdentity().unique(),
    assetId: uuid()
      .notNull()
      .references(() => assets.id),
    title: text().notNull(),
    description: text(),
    status: ticketStatus().notNull().default('open'),
    vendorId: uuid().references(() => vendors.id),
    cost: money(),
    resolution: text(),
    openedAt: createdAt(),
    openedBy: actor(),
    closedAt: at(),
    closedBy: actor(),
  },
  (t) => [
    uniqueIndex('tickets_one_open')
      .on(t.assetId)
      .where(sql`${t.closedAt} is null`),
    index('tickets_opened_idx').on(t.openedAt.desc()),
    check(
      'tickets_closed_check',
      sql`(${t.closedAt} is not null) = (${t.status} in ('done', 'cancelled'))`,
    ),
  ],
);

export const licenses = pgTable(
  'licenses',
  {
    id: id(),
    name: text().notNull(),
    type: licenseType().notNull(),
    vendorId: uuid().references(() => vendors.id),
    licenseKey: text(),
    seats: integer().notNull(),
    startsOn: date(),
    expiresOn: date(),
    cost: money(),
    notes: text(),
    isActive: boolean().notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [check('licenses_seats_check', sql`${t.seats} > 0`)],
);

export const licenseSeats = pgTable(
  'license_seats',
  {
    id: id(),
    licenseId: uuid()
      .notNull()
      .references(() => licenses.id),
    employeeId: uuid().references(() => employees.id),
    assetId: uuid().references(() => assets.id),
    assignedAt: createdAt(),
    assignedBy: actor(),
    releasedAt: at(),
    releasedBy: actor(),
  },
  (t) => [
    check('seats_holder_check', sql`num_nonnulls(${t.employeeId}, ${t.assetId}) = 1`),
    uniqueIndex('seats_employee_unique')
      .on(t.licenseId, t.employeeId)
      .where(sql`${t.releasedAt} is null`),
    uniqueIndex('seats_asset_unique')
      .on(t.licenseId, t.assetId)
      .where(sql`${t.releasedAt} is null`),
  ],
);

export const consumables = pgTable(
  'consumables',
  {
    id: id(),
    name: text().notNull(),
    unit: text().notNull(),
    siteId: uuid()
      .notNull()
      .references(() => sites.id),
    minStock: integer().notNull().default(0),
    stock: integer().notNull().default(0),
    isActive: boolean().notNull().default(true),
  },
  (t) => [
    uniqueIndex('consumables_name_unique').on(t.siteId, sql`lower(${t.name})`),
    check('consumables_stock_check', sql`${t.stock} >= 0`),
  ],
);

export const consumableMovements = pgTable(
  'consumable_movements',
  {
    id: id(),
    consumableId: uuid()
      .notNull()
      .references(() => consumables.id),
    type: movementType().notNull(),
    /** Bertanda: masuk positif, keluar negatif. */
    delta: integer().notNull(),
    balance: integer().notNull(),
    employeeId: uuid().references(() => employees.id),
    note: text(),
    actorId: actor(),
    at: createdAt(),
  },
  (t) => [index('movements_consumable_idx').on(t.consumableId, t.at.desc())],
);

/** Stock opname. */
export const audits = pgTable('audits', {
  id: id(),
  number: integer().notNull().generatedAlwaysAsIdentity().unique(),
  name: text().notNull(),
  siteId: uuid()
    .notNull()
    .references(() => sites.id),
  /** Kosong = seluruh site. */
  locationId: uuid().references(() => locations.id),
  status: auditStatus().notNull().default('open'),
  startedAt: createdAt(),
  startedBy: actor(),
  closedAt: at(),
  closedBy: actor(),
});

export const auditItems = pgTable(
  'audit_items',
  {
    id: id(),
    auditId: uuid()
      .notNull()
      .references(() => audits.id),
    assetId: uuid()
      .notNull()
      .references(() => assets.id),
    result: auditResult().notNull().default('pending'),
    /** Lokasi menurut register saat opname dimulai. */
    expectedLocationId: uuid().references(() => locations.id),
    foundLocationId: uuid().references(() => locations.id),
    condition: condition(),
    scannedAt: at(),
    scannedBy: actor(),
  },
  (t) => [uniqueIndex('audit_items_unique').on(t.auditId, t.assetId)],
);
