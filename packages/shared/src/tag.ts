/** Kode aset, contoh LPT-0042. Label QR berisi alamat web: https://host/a/LPT-0042. */
export const formatTag = (prefix: string, n: number) => `${prefix}-${String(n).padStart(4, '0')}`;

export const labelUrl = (base: string, tag: string) =>
  `${base.replace(/\/+$/, '')}/a/${encodeURIComponent(tag)}`;

/** Menerima isi QR (alamat lengkap) atau kode yang diketik, mengembalikan kode aset. */
export function parseScan(text: string): string | null {
  const raw = text.trim();
  let code = raw;
  if (/^https?:\/\//i.test(raw)) {
    const m = /\/a\/([^/?#]+)\/?(?:[?#].*)?$/.exec(raw);
    if (!m) return null;
    try {
      code = decodeURIComponent(m[1]!);
    } catch {
      return null;
    }
  }
  code = code.toUpperCase();
  return /^[A-Z0-9][A-Z0-9-]{1,31}$/.test(code) ? code : null;
}
