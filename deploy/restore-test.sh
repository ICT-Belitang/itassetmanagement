#!/bin/sh
# Membuktikan backup bisa dipulihkan, tanpa menyentuh data yang sedang dipakai.
#   ./restore-test.sh                     backup terbaru di BACKUP_DIR
#   ./restore-test.sh /lokasi/file.dump   backup tertentu
set -eu
cd "$(dirname "$0")"

dir=$(sed -n 's/^BACKUP_DIR=//p' .env | tail -n 1 | tr -d '\r'); dir=${dir:-/var/backups/itasset}
file="${1:-$(find "$dir" -name 'itam-*.dump' 2>/dev/null | sort | tail -n 1)}"
[ -n "$file" ] && [ -f "$file" ] || { echo "restore-test: backup tidak ditemukan" >&2; exit 1; }
scratch=itam_restore_test

psql() { docker compose exec -T db psql -U itam -d "$1" -v ON_ERROR_STOP=1 -qtA -c "$2"; }

echo "restore-test: $file"
psql postgres "drop database if exists $scratch"
psql postgres "create database $scratch"
trap 'psql postgres "drop database if exists $scratch"' EXIT
docker compose exec -T db pg_restore -U itam -d "$scratch" --no-owner --exit-on-error <"$file"

for t in categories assets asset_events employees licenses consumables app_users; do
  printf '  %-14s %s baris\n' "$t" "$(psql "$scratch" "select count(*) from $t")"
done
echo "restore-test: OK"
