#!/bin/sh
# Backup database. Dijalankan cron setiap malam, dan oleh deploy.sh sebelum memasang versi
# baru. Isinya data aset, nama karyawan, dan kunci lisensi: jaga kerahasiaannya.
set -eu
cd "$(dirname "$0")"

env_get() { sed -n "s/^$1=//p" .env | tail -n 1 | tr -d '\r'; }
dir=$(env_get BACKUP_DIR); dir=${dir:-/var/backups/itasset}
keep=$(env_get BACKUP_KEEP_DAYS); keep=${keep:-14}
s3=$(env_get BACKUP_S3_URI)

mkdir -p "$dir"
chmod 700 "$dir"
file="$dir/itam-$(date -u +%Y%m%dT%H%M%SZ).dump"

(umask 077 && docker compose exec -T db pg_dump -U itam -d itam --format=custom >"$file.part")
# Berkas yang tidak bisa dibaca pg_restore bukan backup.
docker compose exec -T db pg_restore --list <"$file.part" >/dev/null
mv "$file.part" "$file"
echo "backup: $file ($(du -h "$file" | cut -f1))"

if [ -n "$s3" ]; then
  aws s3 cp "$file" "${s3%/}/$(basename "$file")" --only-show-errors
  echo "backup: disalin ke ${s3%/}/"
fi

find "$dir" -name 'itam-*.dump' -mtime +"$keep" -delete
find "$dir" -name 'itam-*.part' -mmin +60 -delete
