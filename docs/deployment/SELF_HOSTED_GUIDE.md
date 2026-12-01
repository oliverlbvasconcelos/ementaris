# Guia Completo Self-Hosted — Ementaris

Este guia descreve como instalar, configurar, fazer backup, restaurar e atualizar uma instância **independente (self-hosted)** do Ementaris em um servidor Linux/macOS limpo usando Docker Compose.

## 1. Pré-requisitos

- Docker Engine 24+ e Docker Compose v2 (`docker compose version`)
- 2 GB+ de RAM recomendados (PostgreSQL 16 + NestJS API + Nginx Web)
- Portas configuráveis (padrão: `8080` para Web, `3001` para API, `5433` para PostgreSQL)

## 2. Instalação Reprodutível em Servidor Limpo

1. Clone o repositório e entre no diretório:
   ```sh
   git clone https://github.com/oliverlbvasconcelos/ementaris.git
   cd ementaris
   ```

2. Crie o arquivo `.env` a partir do modelo:
   ```sh
   cp .env.example .env
   ```

3. Edite o `.env` para sua instituição:
   - `DEPLOYMENT_MODE=self-hosted` e `VITE_DEPLOYMENT_MODE=self-hosted`
   - `POSTGRES_PASSWORD=<senha-forte-gerada>`
   - `CORS_ORIGIN=https://ementas.suauniversidade.edu.br` (ou `http://localhost:8080` em rede local)
   - `VITE_API_URL=https://api-ementas.suauniversidade.edu.br/api/v1` (ou `http://localhost:3001/api/v1`)

4. Suba os serviços:
   ```sh
   docker compose up -d --build
   ```

5. Verifique a saúde da instância:
   ```sh
   curl -fsS http://localhost:3001/api/v1/health
   ```
   - Frontend: `http://localhost:8080`
   - Swagger/OpenAPI: `http://localhost:3001/api/docs`

## 3. Armazenamento de Documentos (PPCs)

- Por padrão, `STORAGE_DRIVER=local` armazena arquivos no volume persistente `ementaris_storage` montado em `/app/storage`.
- Para ambientes com múltiplas réplicas ou bucket institucional, configure `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID` e `S3_SECRET_ACCESS_KEY` no `.env`.

## 4. Fontes Acadêmicas, IA e Tradução

- **Fontes Públicas:** Crossref, OpenAlex, arXiv, PubMed, Câmara dos Deputados, IBGE, GitHub e RSS/Atom funcionam sem chave obrigatória. Ajuste `SOURCES_RATE_LIMIT_PER_MIN` conforme a política de rede da instituição.
- **IA e Tradução:** Se `AI_API_URL`/`AI_API_KEY` ou `TRANSLATION_API_URL`/`TRANSLATION_API_KEY` não estiverem definidos, o Ementaris opera com o motor determinístico local (`EMENTARIS_ACADEMIC_GLOSSARY_V1`), mantendo proveniência explícita e sem custo externo.

## 5. Migrações, Backup e Restauração

- **Migrações:** Executadas automaticamente na inicialização do container `api` via `prisma migrate deploy`.
- **Backup do PostgreSQL:**
  ```sh
  ./scripts/backup-postgres.sh ./backups
  ```
- **Restauração:**
  ```sh
  ./scripts/restore-postgres.sh ./backups/ementaris-YYYYMMDD-HHMMSS.sql.gz
  ```

## 6. Atualizações Seguras

1. Atualize o código (`git pull origin main`).
2. Execute o script de atualização (que realiza backup automático antes do rebuild e migração):
   ```sh
   ./scripts/upgrade-self-hosted.sh
   ```
