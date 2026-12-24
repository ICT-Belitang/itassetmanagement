const zone = { timeZone: 'Asia/Jakarta' } as const;
const dayFormat = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  ...zone,
});
const timeFormat = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  ...zone,
});
const moneyFormat = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

/** "2027-01-31" (tanggal saja) dibaca sebagai tengah hari UTC supaya tidak bergeser hari. */
export const day = (v: string | null) =>
  v ? dayFormat.format(new Date(v.length === 10 ? `${v}T12:00:00Z` : v)) : null;
export const time = (v: string | number | null) => (v ? timeFormat.format(new Date(v)) : null);
export const rupiah = (v: number | null) => (v === null ? null : moneyFormat.format(v));
export const code = (prefix: 'PB' | 'SO', n: number) => `${prefix}-${String(n).padStart(4, '0')}`;

export function daysLeft(n: number) {
  if (n < 0) return `berakhir ${-n} hari lalu`;
  return n === 0 ? 'berakhir hari ini' : `${n} hari lagi`;
}
