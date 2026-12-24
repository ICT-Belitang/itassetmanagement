/** Bentuk jawaban API. Tanggal datang sebagai teks. */
import type {
  AssetStatus,
  AuditResult,
  AuditStatus,
  Condition,
  EventType,
  LicenseType,
  MovementType,
  Role,
  TicketStatus,
} from '@itam/shared';

export interface Site {
  id: string;
  code: string;
  name: string;
  address: string | null;
  isActive: boolean;
}
export interface Location {
  id: string;
  siteId: string;
  name: string;
  isActive: boolean;
}
export interface Category {
  id: string;
  name: string;
  prefix: string;
  nextNumber: number;
  isActive: boolean;
}
export interface Vendor {
  id: string;
  name: string;
  contact: string | null;
  phone: string | null;
  email: string | null;
  isActive: boolean;
}
export interface Master {
  sites: Site[];
  locations: Location[];
  categories: Category[];
  vendors: Vendor[];
}
export interface Employee {
  id: string;
  nik: string | null;
  name: string;
  department: string | null;
  siteId: string | null;
  phone: string | null;
  email: string | null;
  isActive: boolean;
  assetCount: number;
}
export interface AssetRow {
  id: string;
  tag: string;
  name: string;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  status: AssetStatus;
  condition: Condition;
  category: string;
  siteCode: string;
  siteName: string;
  location: string | null;
  employeeId: string | null;
  employee: string | null;
  warrantyUntil: string | null;
}
export interface AssetEvent {
  id: string;
  type: EventType;
  summary: string | null;
  at: string;
  actor: string | null;
  changes: Record<string, [string | null, string | null]> | null;
}
export interface Asset extends AssetRow {
  categoryId: string;
  siteId: string;
  locationId: string | null;
  vendorId: string | null;
  vendor: string | null;
  purchaseDate: string | null;
  purchasePrice: number | null;
  poNumber: string | null;
  notes: string | null;
  lastAuditedAt: string | null;
  assignment: { dueDate: string | null; checkedOutAt: string; note: string | null } | null;
  events: AssetEvent[];
  tickets: {
    id: string;
    number: number;
    title: string;
    status: TicketStatus;
    cost: number | null;
    openedAt: string;
  }[];
  licenses: { id: string; name: string }[];
}
export interface Ticket {
  id: string;
  number: number;
  title: string;
  description: string | null;
  status: TicketStatus;
  vendorId: string | null;
  vendor: string | null;
  cost: number | null;
  resolution: string | null;
  openedAt: string;
  openedBy: string | null;
  closedAt: string | null;
  assetId: string;
  assetTag: string;
  assetName: string;
  assetCondition: Condition;
  site: string;
  employee: string | null;
}
export interface License {
  id: string;
  name: string;
  type: LicenseType;
  vendorId: string | null;
  vendor: string | null;
  seats: number;
  used: number;
  startsOn: string | null;
  expiresOn: string | null;
  daysLeft: number | null;
  cost: number | null;
  notes: string | null;
  isActive: boolean;
}
export interface LicenseDetail extends License {
  licenseKey: string | null;
  hasKey: boolean;
  holders: {
    id: string;
    employee: string | null;
    assetId: string | null;
    assetTag: string | null;
    assetName: string | null;
    assignedAt: string;
  }[];
}
export interface Consumable {
  id: string;
  name: string;
  unit: string;
  siteId: string;
  site: string;
  minStock: number;
  stock: number;
  isActive: boolean;
}
export interface ConsumableDetail extends Consumable {
  movements: {
    id: string;
    type: MovementType;
    delta: number;
    balance: number;
    employee: string | null;
    note: string | null;
    actor: string | null;
    at: string;
  }[];
}
export interface Audit {
  id: string;
  number: number;
  name: string;
  siteId: string;
  site: string;
  locationId: string | null;
  location: string | null;
  status: AuditStatus;
  startedAt: string;
  startedBy: string | null;
  closedAt: string | null;
  pending: number;
  found: number;
  misplaced: number;
  unexpected: number;
  missing: number;
}
export interface AuditDetail extends Audit {
  items: {
    id: string;
    assetId: string;
    tag: string;
    name: string;
    employee: string | null;
    result: AuditResult;
    expectedLocation: string | null;
    foundLocation: string | null;
    condition: Condition | null;
    scannedAt: string | null;
  }[];
}
export interface Dashboard {
  bySite: { siteId: string; site: string; status: AssetStatus; n: number }[];
  overdue: { assetId: string; tag: string; name: string; employee: string; daysLate: number }[];
  openTickets: {
    id: string;
    number: number;
    title: string;
    status: TicketStatus;
    tag: string;
    days: number;
  }[];
  expiring: { id: string; name: string; daysLeft: number }[];
  lowStock: {
    id: string;
    name: string;
    unit: string;
    stock: number;
    minStock: number;
    site: string;
  }[];
  warranties: { assetId: string; tag: string; name: string; daysLeft: number }[];
  openAudits: Audit[];
}
export interface Account {
  id: string;
  name: string;
  username: string | null;
  role: Role | null;
  lastSignInAt: number | null;
}
