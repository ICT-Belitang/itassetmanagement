#!/bin/sh
# Memasang satu versi image.
#   ./deploy.sh sha-1a2b3c4   memasang build itu
#   ./deploy.sh --rollback    kembali ke versi sebelum deploy terakhir
#
# Urutan: backup, unduh, nyalakan, tunggu sehat, cek alamat publik. Bila versi baru tidak
# sehat, versi lama dinyalakan lagi. Perubahan struktur database tidak ikut dibatalkan:
# bila versi lama tidak cocok lagi, pulihkan backup yang dibuat di sini (README.md).
set -eu
cd "$(dirname "$0")"

env_get() { sed -n "s/^$1=//p" .env | tail -n 1 | tr -d '\r'; }
env_set() {
  if grep -q "^$1=" .env; then sed -i "s|^$1=.*|$1=$2|" .env; else echo "$1=$2" >>.env; fi
}

[ -f .env ] || { echo "deploy: .env belum ada (cp .env.example .env)" >&2; exit 1; }

current=$(env_get IMAGE_TAG)
if [ "${1:-}" = "--rollback" ]; then
  tag=$(tail -n 1 .deploy-history 2>/dev/null | cut -d' ' -f2)
  [ -n "$tag" ] || { echo "deploy: belum ada versi sebelumnya" >&2; exit 1; }
else
  tag="${1:?pakai: ./deploy.sh <tag-image> | --rollback}"
fi
case "$tag" in
  sha-[0-9a-f]*) ;;
  *) echo "deploy: tag '$tag' tidak dikenal (harus sha-<commit>)" >&2; exit 1 ;;
esac

# Dirangkai dengan &&: di dalam `if up ...` shell mengabaikan set -e.
up() {
  env_set IMAGE_TAG "$1" &&
    docker compose pull --quiet &&
    docker compose up --detach --remove-orphans --wait --wait-timeout 180
}

if [ -n "$current" ] && docker compose ps --status running --quiet db | grep -q .; then
  ./backup.sh
fi

echo "deploy: ${current:-<kosong>} -> $tag"
if ! up "$tag"; then
  echo "deploy: $tag tidak sehat" >&2
  docker compose logs --no-color --tail 80 app >&2 || true
  if [ -n "$current" ] && [ "$current" != "$tag" ]; then
    echo "deploy: menyalakan $current lagi" >&2
    up "$current"
  fi
  exit 1
fi
if [ -n "$current" ] && [ "$current" != "$tag" ]; then
  echo "$(date -u +%FT%TZ) $current -> $tag" >>.deploy-history
fi

domain=$(env_get SITE_DOMAIN)
curl -fsS --retry 6 --retry-delay 5 --retry-all-errors --max-time 10 "https://$domain/health" >/dev/null || {
  echo "deploy: $tag sehat di server, tapi https://$domain belum bisa dibuka. Cek: docker compose logs cloudflared" >&2
  exit 1
}
echo "deploy: $tag aktif di https://$domain"
