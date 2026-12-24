/** Peran bertingkat: admin bisa semua yang bisa dilakukan petugas, petugas semua yang bisa dilihat pemantau. */
export const ROLES = ['viewer', 'staff', 'admin'] as const;
export type Role = (typeof ROLES)[number];

export const roleLabel: Record<Role, string> = {
  viewer: 'Pemantau',
  staff: 'Petugas IT',
  admin: 'Admin',
};

export function parseRole(value: unknown): Role | null {
  return ROLES.includes(value as Role) ? (value as Role) : null;
}

export function hasRole(role: Role | null | undefined, required: Role): boolean {
  return !!role && ROLES.indexOf(role) >= ROLES.indexOf(required);
}
