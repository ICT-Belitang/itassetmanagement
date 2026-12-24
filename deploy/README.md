# Memasang Aset IT di server

Satu paket Docker berisi tiga container: `app` (API dan web), `db` (PostgreSQL 18), dan
`cloudflared`. Tidak ada port yang dibuka; semua lalu lintas masuk lewat Cloudflare Tunnel.

```
internet ──https──> Cloudflare ══tunnel══> cloudflared ──> app ──> db
```

Paket ini boleh satu server dengan Turus. Keduanya terpisah penuh: jangan menggabungkan berkas
compose-nya, karena skrip deploy Turus menghapus container yang tidak dikenalnya. Batas memori
seluruh paket sekitar 1 GB (`mem_limit` di `compose.yml`).

## Image

GitHub Actions menguji setiap push. Di `main`, image yang lolos terbit sebagai
`ghcr.io/ict-belitang/itasset:sha-<commit>` untuk amd64 dan arm64. Tag yang dipasang ada di
ringkasan run tersebut.

## Pasang pertama kali

Butuh Docker dengan Compose, dan server yang sudah login ke `ghcr.io` (token GitHub klasik dengan
izin `read:packages` saja). Bila satu server dengan Turus, login-nya sudah ada.

1. Ambil berkas server dari image:

   ```sh
   sudo mkdir -p /opt/itasset && cd /opt/itasset
   docker run --rm ghcr.io/ict-belitang/itasset:main tar -C /app/deploy -cf - . | tar -xf -
   ```

2. Isi pengaturan. Kata sandi database dibuat langsung ke berkas supaya tidak tampil:

   ```sh
   cp .env.example .env && chmod 600 .env
   sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(openssl rand -hex 24)|" .env
   nano .env
   ```

   `TUNNEL_TOKEN`: jalankan `cloudflared tunnel token itasset` di PC yang pernah
   `cloudflared tunnel login`. Untuk server gladi, buat tunnel dan `SITE_DOMAIN` tersendiri.

3. **Hentikan `pnpm online` di PC** bila memakai tunnel yang sama. Kalau keduanya menyala,
   Cloudflare membagi pengunjung ke dua database yang berbeda.
4. Pasang, lalu isi kategori awal:

   ```sh
   ./deploy.sh sha-1a2b3c4
   docker compose exec app node apps/api/src/db/seed.ts
   ```

5. Pasang backup malam dengan `crontab -e` (jam server UTC, jadi 17:45 berarti 00:45 WIB), lalu
   buktikan sekali:

   ```
   45 17 * * * cd /opt/itasset && ./backup.sh >> /var/log/itasset-backup.log 2>&1
   ```

   ```sh
   ./backup.sh && ./restore-test.sh
   ```

## Clerk production

Buat instance production di aplikasi Clerk **IT Asset Management**, dengan domain
`itasset.berasraja.my.id` sebagai **secondary application** supaya tidak bentrok dengan Turus di
domain yang sama. Samakan setelannya dengan development (lihat README utama), tambahkan DNS yang
diminta Clerk, lalu isi kunci `pk_live_` dan `sk_live_`. Akun tidak ikut pindah dari development.

## Sehari-hari

```sh
./deploy.sh sha-1a2b3c4                  # backup, pasang, tunggu sehat, cek alamat publik
./deploy.sh --rollback                   # kembali ke versi sebelumnya
docker compose ps                        # status
docker compose logs -f --tail 100 app    # log
docker stats --no-stream                 # pemakaian memori
```

Berkas di folder ini tidak ikut diperbarui oleh `deploy.sh`. Bila berubah, ulangi perintah langkah 1;
`.env` tidak tertimpa.

## Memulihkan backup

Ini mengganti seluruh data yang sedang dipakai:

```sh
docker compose stop app
docker compose exec -T db dropdb -U itam itam
docker compose exec -T db createdb -U itam itam
docker compose exec -T db pg_restore -U itam -d itam --no-owner --exit-on-error < /var/backups/itasset/<file>.dump
docker compose up -d --wait
```
