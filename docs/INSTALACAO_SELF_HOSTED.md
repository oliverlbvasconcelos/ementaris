# Guia de Instalação Self-Hosted — Plataforma Ementaris (Apache 2.0)

Este guia orienta universidades, departamentos, grupos PET, laboratórios de pesquisa e docentes a implantar uma instância independente do **Ementaris** em **menos de 5 minutos**, com soberania total de dados (LGPD) e conexão opcional com a API do Hub Central (`https://p7shbjmwkuwnmxwnwo8rlc4l.187.41.100.7.sslip.io`).

---

## 1. Requisitos Mínimos

- **Servidor / VPS:** 2 vCPU, 2 GB RAM (4 GB recomendado para carga completa e-MEC/INEP), 10 GB SSD;
- **Software:** Docker Engine 24+ e Docker Compose v2 (`docker compose version`);
- **Domínio + HTTPS (produção):** Coolify, Nginx Proxy Manager, Caddy ou Traefik.

---

## 2. Instalação Rápida (Docker Compose)

### Método A — Script Automático (`scripts/setup.sh`)
```bash
git clone https://github.com/oliverlbvasconcelos/ementaris.git
cd ementaris
./scripts/setup.sh --email admin@universidade.edu.br --password "SuaSenhaForte123!" --name "Admin Universidade"
```
O script:
1. Copia `.env.example` para `.env`;
2. Gera automaticamente `APP_ENCRYPTION_KEY` (32 bytes hex AES-256-GCM) e `POSTGRES_PASSWORD`;
3. Configura `INSTANCE_MODE=self-hosted` e `HUB_CENTRAL_API_URL=https://p7shbjmwkuwnmxwnwo8rlc4l.187.41.100.7.sslip.io`;
4. Sobe `postgres` (`pgvector/pgvector:pg16`), `api` (rodando migrations automaticamente) e `web`.

### Método B — Manual
```bash
cp .env.example .env
openssl rand -hex 32   # Cole o resultado em APP_ENCRYPTION_KEY no .env
docker compose up -d --build
```

Acesse:
- **Portal Web:** `http://localhost:8080`
- **Healthcheck da API:** `http://localhost:3001/api/v1/health`

---

## 3. Implantação via Coolify (Produção com SSL)

1. Crie um novo recurso **Docker Compose** no Coolify apontando para o repositório Git do Ementaris;
2. Utilize `docker-compose.yml` (para instância universitária independente) ou `docker-compose.coolify.yml` (para operação Hub/Cloud);
3. Configure as variáveis obrigatórias no painel do Coolify:
   - `INSTANCE_MODE=self-hosted` (ou `hub` no Hub Central oficial)
   - `APP_ENCRYPTION_KEY` (`openssl rand -hex 32`)
   - `POSTGRES_PASSWORD` (senha forte)
   - `APP_WEB_URL=https://ementaris.suauniversidade.edu.br`
   - `CORS_ORIGIN=https://ementaris.suauniversidade.edu.br`
   - `VITE_API_URL=https://api.ementaris.suauniversidade.edu.br/api/v1`
   - `TRUST_PROXY=true`, `COOKIE_SECURE=true`, `COOKIE_SAMESITE=none` (ou `lax` se frontend e API compartilharem o mesmo domínio)
   - `SUPERADMIN_EMAIL` e `SUPERADMIN_PASSWORD`
4. Ative SSL automático (Let's Encrypt) para os domínios do `web` e `api`.

---

## 4. Configuração de IA e E-mail Institucional (SMTP ou Resend)

### Chave de IA (LLM Real)
Você pode configurar a IA de duas formas:
- **Pela interface (recomendado):** acesse **Gestão & Auditoria → Infra, Mail & Auditoria**, informe o endpoint (`OpenAI` ou `Gemini`), modelo e API Key — a chave é criptografada no banco em **AES-256-GCM**;
- **Por variável de ambiente:** defina `OPENAI_API_KEY`, `GEMINI_API_KEY` ou `AI_API_KEY` no `.env`.
- Sem chave de IA configurada, o sistema **não quebra** e opera em modo determinístico local.

### E-mail Transacional
- **SMTP Institucional:** configure `MAIL_DRIVER=smtp`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` (ou cadastre direto na UI criptografado em AES-256-GCM);
- **Resend:** configure `MAIL_DRIVER=resend` e `RESEND_API_KEY`;
- **Sem servidor de e-mail:** use `MAIL_DRIVER=console` (testes) ou `MAIL_DRIVER=disabled` (auto-verificação de contas locais).

---

## 5. Sincronização Oficial do Catálogo e-MEC / INEP

Para popular todas as IES e cursos oficiais do Brasil no banco local:
```bash
# Via CLI dentro do container da API
docker compose exec api npm run catalog:sync-mec --workspace=@ementaris/api
```
Ou acione diretamente pelo painel **Gestão & Auditoria → Catálogo & MEC → Sincronizar e-MEC/INEP**.

---

## 6. Backup e Atualização Segura

Os scripts oficiais estão em `scripts/`:
- Backup PostgreSQL: `./scripts/backup-postgres.sh`
- Restauração: `./scripts/restore-postgres.sh <arquivo.sql.gz>`
- Atualização sem perda de dados: `./scripts/upgrade-self-hosted.sh`
