#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${1:-./backups}"
TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
POSTGRES_USER="${POSTGRES_USER:-ementaris}"
POSTGRES_DB="${POSTGRES_DB:-ementaris}"

mkdir -p "$BACKUP_DIR"
OUT_FILE="$BACKUP_DIR/ementaris-${TIMESTAMP}.sql.gz"

echo "Creating PostgreSQL backup at $OUT_FILE ..."
docker compose exec -T postgres pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists | gzip > "$OUT_FILE"
echo "Backup completed: $OUT_FILE"
