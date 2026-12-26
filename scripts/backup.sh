#!/usr/bin/env bash
# Usage: DATABASE_URL=... scripts/backup.sh [folder]     Keeps the newest 14 files. Encrypts when BACKUP_PASSPHRASE is set.
set -euo pipefail; umask 077
dir=${1:-backups}; mkdir -p "$dir"; f="$dir/gather-$(date -u +%Y%m%dT%H%M%SZ).dump"
pg_dump --format=custom --no-owner --schema="${DB_SCHEMA:-gather}" --file="$f" "$DATABASE_URL"
pg_restore --list "$f" >/dev/null
if [ -n "${BACKUP_PASSPHRASE:-}" ]; then openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -in "$f" -out "$f.enc" -pass env:BACKUP_PASSPHRASE; rm "$f"; f="$f.enc"; fi
ls -1t "$dir"/gather-* | tail -n +15 | xargs -r rm --
echo "saved $f"
