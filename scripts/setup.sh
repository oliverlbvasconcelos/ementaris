#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Plataforma Ementaris — Instalador Plug-and-Play Self-Hosted (Apache 2.0)
# Uso:
#   ./scripts/setup.sh
#   ./scripts/setup.sh --email admin@universidade.edu.br --password "SuaSenhaForte123!" --name "Admin UFC"
# ==============================================================================

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$ROOT_DIR/.env"
EXAMPLE_FILE="$ROOT_DIR/.env.example"

ADMIN_EMAIL=""
ADMIN_PASSWORD=""
ADMIN_NAME="Admin Ementaris"
NO_UP=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --email)
      ADMIN_EMAIL="${2:-}"
      shift 2
      ;;
    --password)
      ADMIN_PASSWORD="${2:-}"
      shift 2
      ;;
    --name)
      ADMIN_NAME="${2:-}"
      shift 2
      ;;
    --no-up)
      NO_UP=true
      shift
      ;;
    -h|--help)
      echo "Uso: ./scripts/setup.sh [--email EMAIL] [--password SENHA] [--name NOME] [--no-up]"
      exit 0
      ;;
    *)
      echo "Flag desconhecida: $1"
      exit 1
      ;;
  esac
done

generate_hex() {
  local bytes="$1"
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex "$bytes"
  else
    node -e "console.log(require('crypto').randomBytes(${bytes}).toString('hex'))"
  fi
}

echo "=============================================================="
echo "  Plataforma Ementaris — Setup Rápido Self-Hosted (Apache 2.0)"
echo "=============================================================="

if [[ ! -f "$ENV_FILE" ]]; then
  if [[ ! -f "$EXAMPLE_FILE" ]]; then
    echo "Erro: .env.example não encontrado em $ROOT_DIR"
    exit 1
  fi
  cp "$EXAMPLE_FILE" "$ENV_FILE"
  echo "[1/4] Arquivo .env criado a partir de .env.example."
else
  echo "[1/4] Arquivo .env já existe — preservando configurações existentes."
fi

# Gera segredos criptográficos fortes se ainda estiverem vazios ou padrão
PG_PASS="$(generate_hex 16)"
ENC_KEY="$(generate_hex 32)"

upsert_env() {
  local key="$1"
  local value="$2"
  if grep -q "^${key}=" "$ENV_FILE"; then
    local escaped
    escaped=$(printf '%s\n' "$value" | sed 's/[&/\]/\\&/g')
    sed -i.bak "s|^${key}=.*|${key}=${escaped}|" "$ENV_FILE"
    rm -f "${ENV_FILE}.bak"
  else
    echo "${key}=${value}" >> "$ENV_FILE"
  fi
}

CURRENT_ENC="$(grep -E '^APP_ENCRYPTION_KEY=' "$ENV_FILE" | head -n 1 | cut -d'=' -f2- || true)"
if [[ -z "$CURRENT_ENC" || "$CURRENT_ENC" == "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef" ]]; then
  upsert_env "APP_ENCRYPTION_KEY" "$ENC_KEY"
  echo "[2/4] Chave AES-256-GCM (APP_ENCRYPTION_KEY) gerada com 32 bytes aleatórios."
else
  echo "[2/4] APP_ENCRYPTION_KEY já configurada."
fi

CURRENT_PG_PASS="$(grep -E '^POSTGRES_PASSWORD=' "$ENV_FILE" | head -n 1 | cut -d'=' -f2- || true)"
if [[ -z "$CURRENT_PG_PASS" || "$CURRENT_PG_PASS" == "ementaris_dev_password_change_me" ]]; then
  upsert_env "POSTGRES_PASSWORD" "$PG_PASS"
  upsert_env "DATABASE_URL" "postgresql://ementaris:${PG_PASS}@localhost:5433/ementaris?schema=public"
  echo "      Senha forte do PostgreSQL gerada automaticamente."
fi

# Garante padrão self-hosted + federação out-of-the-box LGPD
upsert_env "INSTANCE_MODE" "self-hosted"
upsert_env "DEPLOYMENT_MODE" "self-hosted"
upsert_env "APP_PUBLIC_URL" "http://localhost:8080"
upsert_env "HUB_CENTRAL_API_URL" "https://p7shbjmwkuwnmxwnwo8rlc4l.187.41.100.7.sslip.io"
upsert_env "HUB_FEDERATION_READ_ENABLED" "true"
upsert_env "HUB_FEDERATION_PUBLISH_PUBLIC_UNITS" "true"
upsert_env "COOKIE_SECURE" "false"
upsert_env "COOKIE_SAMESITE" "lax"

# Solicita dados do Administrador Local se não informados via flags
if [[ -z "$ADMIN_EMAIL" && -t 0 ]]; then
  echo ""
  echo "[3/4] Configuração do Administrador Local da Instância:"
  read -r -p "      E-mail do Administrador (ex.: admin@universidade.edu.br): " ADMIN_EMAIL
fi

if [[ -n "$ADMIN_EMAIL" ]]; then
  if [[ -z "$ADMIN_PASSWORD" && -t 0 ]]; then
    read -r -s -p "      Senha do Administrador (mínimo 8 caracteres): " ADMIN_PASSWORD
    echo ""
  fi
  upsert_env "SUPERADMIN_EMAIL" "$ADMIN_EMAIL"
  if [[ -n "$ADMIN_PASSWORD" ]]; then
    upsert_env "SUPERADMIN_PASSWORD" "$ADMIN_PASSWORD"
  fi
  upsert_env "SUPERADMIN_NAME" "\"${ADMIN_NAME}\""
  upsert_env "INSTANCE_ADMIN_EMAILS" "$ADMIN_EMAIL"
  echo "      Administrador local configurado ($ADMIN_EMAIL)."
else
  echo "[3/4] Nenhum e-mail informado — você poderá configurar SUPERADMIN_EMAIL depois no .env."
fi

if [[ "$NO_UP" == "true" ]]; then
  echo "[4/4] Flag --no-up ativa. Para iniciar manualmente execute:"
  echo "      docker compose up -d --build"
  exit 0
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "[4/4] Docker não encontrado no PATH. Instale Docker Engine + Compose e rode:"
  echo "      docker compose up -d --build"
  exit 0
fi

echo "[4/4] Subindo containers (PostgreSQL + pgvector, API NestJS, Web React)..."
cd "$ROOT_DIR"
docker compose up -d --build

echo ""
echo "=============================================================="
echo "  Ementaris Self-Hosted pronto!"
echo "  • Portal Web:  http://localhost:8080"
echo "  • API Health:  http://localhost:3001/api/v1/health"
echo "  • Federação:   Conectado em modo leitura pública à API do Hub Central"
echo "                 (https://p7shbjmwkuwnmxwnwo8rlc4l.187.41.100.7.sslip.io) — 100% LGPD."
echo "=============================================================="
