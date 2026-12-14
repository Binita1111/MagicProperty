#!/bin/sh
# Nightly backup of the database and uploaded files, with retention and a checksum.   crontab:  see deploy/crontab.example
#   Restore:  see DEPLOYMENT.md -> "Restore"
set -eu
APP=${APP_DIR:-/srv/magic_property/backend}
OUT=${BACKUP_DIR:-/var/backups/magicproperty}
KEEP_DAYS=${KEEP_DAYS:-14}
STAMP=$(date +%F-%H%M)
umask 077                                    # backups contain personal data and private documents: owner-only
mkdir -p "$OUT"

# database (PostgreSQL via .env, else the SQLite file)
set -a; . "$APP/.env"; set +a
if [ -n "${DB_NAME:-}" ]; then
  PGPASSWORD="${DB_PASSWORD:-}" pg_dump -Fc -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" "$DB_NAME" > "$OUT/db-$STAMP.dump"
else
  cp "$APP/db.sqlite3" "$OUT/db-$STAMP.sqlite3"
fi
# uploaded files: public images + private documents
tar czf "$OUT/files-$STAMP.tgz" -C "$APP" media "${PRIVATE_MEDIA_ROOT:-private_media}" 2>/dev/null || tar czf "$OUT/files-$STAMP.tgz" -C "$APP" media private_media
( cd "$OUT" && sha256sum db-$STAMP.* files-$STAMP.tgz > "sha256-$STAMP.txt" )
# retention
find "$OUT" -type f -mtime +"$KEEP_DAYS" -delete
echo "backup $STAMP written to $OUT"
# Copy $OUT off this server too (object storage, another machine). A backup on the same disk is not a backup.
