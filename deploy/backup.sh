#!/bin/sh
# Sao lưu database SQLite của HistoMind (an toàn khi app đang chạy), giữ 14 bản gần nhất.
set -eu
DB=/var/lib/histomind/histomind.sqlite
DIR=/var/lib/histomind/backups
mkdir -p "$DIR"
[ -f "$DB" ] || exit 0
OUT="$DIR/histomind-$(date +%Y%m%d-%H%M%S).sqlite"
sqlite3 "$DB" ".backup '$OUT'"
gzip "$OUT"
ls -1t "$DIR"/histomind-*.sqlite.gz | tail -n +15 | xargs -r rm -f
