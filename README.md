# Aset IT BPR

Aplikasi web untuk mencatat aset IT: siapa memegang apa, di mana, sedang diperbaiki atau tidak,
lisensi yang terpakai, dan stok barang habis pakai. Label QR dicetak dari aplikasi dan dipindai
dengan ponsel saat stock opname.

## Menjalankan di PC ini

Butuh Node 26, pnpm 10, dan PostgreSQL 18 yang terpasang di `C:/Program Files/PostgreSQL/18`
(lokasi lain: isi `PG_BIN`). Database project berjalan sendiri di port 5434 dan tersimpan di
`.localdb`, terpisah dari service PostgreSQL di PC.

```powershell
pnpm install
pnpm db:start
pnpm dev
```

Buka http://localhost:5174. `pnpm db:start` perlu diulang setiap PC dinyalakan ulang.

Untuk pemasangan baru, salin `.env.example` menjadi `.env`, isi, lalu setelah `pnpm db:start`
jalankan `pnpm db:migrate` dan `pnpm db:seed` (mengisi kategori awal).

## Akun dan masuk

Masuk memakai **username dan kata sandi**. Email, Google, dan pendaftaran umum dimatikan.

Admin pertama dibuat di [dashboard Clerk](https://dashboard.clerk.com):

1. Buka aplikasi **IT Asset Management**, menu **Users**, lalu **Create user**. Isi username dan
   kata sandi (minimal 15 karakter). Jangan isi email: akun yang punya email akan dimintai kode
   verifikasi setiap masuk dari perangkat baru.
2. Buka user itu, bagian **Metadata**, ubah **Public** menjadi:

   ```json
   { "role": "admin", "name": "Nama Anda" }
   ```

3. Masuk ke aplikasi. Bila sudah telanjur masuk, keluar lalu masuk lagi.

Akun berikutnya dibuat admin di menu **Pengguna**. Tidak ada tautan "lupa kata sandi" karena tidak
ada email: admin menggantinya di menu yang sama. Bila satu-satunya admin yang lupa, ganti lewat
dashboard Clerk. Sebaiknya ada dua admin.

| Peran      | `role`   | Boleh                                                              |
| ---------- | -------- | ------------------------------------------------------------------ |
| Pemantau   | `viewer` | Melihat semua data kecuali kunci lisensi, mencetak label           |
| Petugas IT | `staff`  | Ditambah: aset, serah terima, perbaikan, lisensi, stok, dan opname |
| Admin      | `admin`  | Ditambah: data master dan pengguna                                 |

Peran dibaca dari klaim sesi Clerk `"role": "{{user.public_metadata.role}}"`. Perubahan peran
berlaku saat token sesi diperbarui, paling lama sekitar satu menit.

## Membuka di ponsel

```powershell
pnpm online
```

Aplikasi terbuka di https://itasset.berasraja.my.id lewat Cloudflare Tunnel `itasset`, selama
perintah ini berjalan di PC ini. Data tetap di PC ini. Halaman masuknya bisa dibuka siapa saja di
internet, isinya hanya oleh akun yang dibuat admin. Setelah mengubah kode, hentikan lalu jalankan
lagi.

Di Android: buka alamat itu di Chrome, masuk, lalu **Lainnya > Pasang di ponsel ini** (atau menu
Chrome > **Instal aplikasi**).

Tanpa internet publik, `pnpm lan` membuka aplikasi hanya untuk ponsel di WiFi yang sama.

Memasang tunnel di PC lain: `cloudflared tunnel login` (pilih `berasraja.my.id`), hapus tunnel lama
di dashboard Cloudflare, `cloudflared tunnel create itasset`, lalu
`cloudflared tunnel route dns --overwrite-dns itasset itasset.berasraja.my.id`.

| Alamat                | Buka dan pakai | Pindai dengan kamera | Pasang sebagai aplikasi   |
| --------------------- | -------------- | -------------------- | ------------------------- |
| `pnpm lan` (http)     | Ya             | Tidak, ketik kodenya | Hanya pintasan ke browser |
| `pnpm online` (https) | Ya             | Ya                   | Ya, menu Lainnya > Pasang |

Batas itu dari browser ponsel, bukan dari aplikasi. Aplikasi yang terpasang tetap butuh jaringan ke
PC ini: data tidak disimpan di ponsel.

## Memasang di server

1. Buat database PostgreSQL dan isi `DATABASE_URL`, lalu `pnpm db:migrate` dan `pnpm db:seed`.
2. Di Clerk, buat instance production lalu cocokkan setelannya dengan development: username dan
   kata sandi aktif, email dan Google mati, mode pendaftaran **Restricted**, dan klaim sesi `role`
   di atas.
3. Isi `.env`: `NODE_ENV=production`, kunci Clerk `pk_live_` dan `sk_live_`, `WEB_ORIGINS` dan
   `VITE_PUBLIC_URL` dengan alamat https aplikasi.
4. `pnpm build`, lalu `pnpm start`. Satu proses melayani web dan API di `API_PORT`. Letakkan di
   belakang reverse proxy yang menangani https.

Dua hal yang bergantung pada alamat:

- Label QR memuat `VITE_PUBLIC_URL`. Isi dan build ulang **sebelum** mencetak label yang ditempel.
- Browser ponsel hanya membuka kamera di alamat https. Tanpa itu, kode bisa diketik atau dibaca
  dengan pemindai USB.

## Mengembangkan

```powershell
pnpm test
pnpm typecheck
pnpm lint
```

Tes memakai database `itam_test` yang dibuat ulang setiap kali, tidak menyentuh data asli.

| Folder            | Isi                                                                |
| ----------------- | ------------------------------------------------------------------ |
| `apps/api`        | Fastify, Drizzle. Aturan bisnis di `src/routes`, tabel di `src/db` |
| `apps/web`        | React. Halaman di `src/pages`, komponen bersama di `src/ui.tsx`    |
| `packages/shared` | Validasi input, status, peran, dan format kode aset                |

Setelah mengubah `apps/api/src/db/schema.ts`, jalankan `pnpm db:generate` lalu `pnpm db:migrate`.
Arah tampilan ada di [DESIGN.md](DESIGN.md).
