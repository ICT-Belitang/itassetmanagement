/** Satu bentuk error untuk semua endpoint: { error, code, fields? }. */
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

export class HttpError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly fields: string[] | undefined;
  constructor(statusCode: number, code: string, message: string, fields?: string[]) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.fields = fields;
  }
}
export const notFound = (what: string) =>
  new HttpError(404, 'not_found', `${what} tidak ditemukan`);
export const conflict = (message: string, fields?: string[]) =>
  new HttpError(409, 'conflict', message, fields);

/** Validasi dengan Zod. Pesan error menyebut nama kolom saja, bukan isinya. */
export function parse<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const fields = [...new Set(result.error.issues.map((i) => i.path.join('.') || '(isi)'))];
  throw new HttpError(400, 'invalid_request', 'Data belum lengkap atau tidak valid', fields);
}
const idParam = z.object({ id: z.uuid() });
export const idOf = (req: FastifyRequest) => parse(idParam, req.params).id;

/** Pesan, dan kolom formulir yang ditandai. */
const uniqueMessage: Record<string, [message: string, field?: string]> = {
  sites_code_unique: ['Kode site sudah dipakai', 'code'],
  locations_name_unique: ['Lokasi dengan nama itu sudah ada di site ini', 'name'],
  categories_name_unique: ['Nama kategori sudah dipakai', 'name'],
  categories_prefix_unique: ['Awalan kode sudah dipakai kategori lain', 'prefix'],
  vendors_name_unique: ['Vendor dengan nama itu sudah ada', 'name'],
  employees_nik_unique: ['NIK sudah dipakai karyawan lain', 'nik'],
  assets_serial_unique: ['Nomor seri sudah terdaftar di aset lain', 'serialNumber'],
  tickets_one_open: ['Aset ini masih punya tiket perbaikan yang terbuka'],
  seats_employee_unique: ['Karyawan ini sudah memakai lisensi tersebut', 'employeeId'],
  seats_asset_unique: ['Aset ini sudah memakai lisensi tersebut', 'assetId'],
  consumables_name_unique: ['Barang dengan nama itu sudah ada di site ini', 'name'],
};

/** Error PostgreSQL yang disebabkan input pengguna, bukan kerusakan. */
function fromDatabase(err: unknown): HttpError | null {
  const e = (err as { cause?: unknown }).cause ?? err;
  const { code, constraint = '' } = e as { code?: string; constraint?: string };
  if (code === '23505') {
    const [message, field] = uniqueMessage[constraint] ?? ['Data itu sudah ada'];
    return conflict(message, field ? [field] : undefined);
  }
  if (code === '23503')
    return new HttpError(400, 'invalid_reference', 'Pilihan yang dirujuk tidak ditemukan');
  return null;
}

export function errorHandler(
  err: FastifyError | HttpError,
  req: FastifyRequest,
  reply: FastifyReply,
) {
  const known = err instanceof HttpError ? err : fromDatabase(err);
  if (known) {
    return reply
      .code(known.statusCode)
      .send({ error: known.message, code: known.code, fields: known.fields });
  }
  const status = err.statusCode ?? 500;
  if (status >= 500) {
    req.log.error({ err }, 'request gagal');
    return reply
      .code(status)
      .send({ error: 'Terjadi kesalahan di server. Coba lagi.', code: 'internal_error' });
  }
  return reply.code(status).send({ error: 'Permintaan tidak valid', code: 'invalid_request' });
}
