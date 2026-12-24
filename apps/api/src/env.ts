import { z } from 'zod';

const blank = <S extends z.ZodType>(s: S) =>
  z.preprocess((v) => (v === '' ? undefined : v), s.optional());

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  API_HOST: z.string().default('127.0.0.1'),
  API_PORT: z.coerce.number().int().positive().default(3100),
  /** Alamat web yang boleh memakai sesi Clerk, dipisah koma. */
  WEB_ORIGINS: z
    .string()
    .default('http://localhost:5174')
    .transform((s) =>
      s
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean),
    )
    .pipe(z.array(z.url()).min(1)),
  /** Alamat yang dicetak di label QR. Kosong: alamat yang sedang dibuka di browser. */
  PUBLIC_URL: blank(z.url({ protocol: /^https?$/ })),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  CLERK_PUBLISHABLE_KEY: blank(z.string().regex(/^pk_(test|live)_/)),
  CLERK_SECRET_KEY: blank(z.string().regex(/^sk_(test|live)_/)),
});
export type Env = z.infer<typeof EnvSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = EnvSchema.safeParse(source);
  if (parsed.success) return parsed.data;
  // Nama kolom saja, tanpa nilainya: bisa berisi rahasia.
  const fields = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
  throw new Error(`Konfigurasi .env tidak valid: ${fields}`);
}
