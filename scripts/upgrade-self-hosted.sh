#!/usr/bin/env sh
set -eu

echo "Step 1/4: Creating pre-upgrade PostgreSQL backup..."
./scripts/backup-postgres.sh ./backups

echo "Step 2/4: Building updated API and Web containers..."
docker compose build api web

echo "Step 3/4: Restarting services (Prisma migrations run automatically on API boot)..."
docker compose up -d

echo "Step 4/4: Verifying API health..."
sleep 5
curl -fsS "http://localhost:${API_PORT:-3001}/api/v1/health"
echo ""
echo "Self-hosted upgrade completed."
