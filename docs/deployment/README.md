# Guia de Implantação — Ementaris

## 1. Hub Central Online (Cloud Operacional)

### Backend (`apps/api`) + PostgreSQL no Coolify
1. Crie um banco **PostgreSQL 16+** no Coolify e copie a `DATABASE_URL`.
2. Crie uma aplicação conectada ao repositório GitHub usando o `Dockerfile` em `apps/api/Dockerfile` (build context na raiz `.`).
3. Configure as variáveis de ambiente:
   - `DEPLOYMENT_MODE=cloud`
   - `NODE_ENV=production`
   - `API_PORT=3001`
   - `CORS_ORIGIN=https://<seu-dominio-vercel>`
   - `DATABASE_URL=<url-postgres-coolify>`
4. O container executa `prisma migrate deploy` automaticamente antes de subir o servidor NestJS.

### Frontend (`apps/web`) na Vercel
1. Conecte o repositório na Vercel apontando o **Root Directory** para `apps/web` (ou usando os comandos do monorepo).
2. Configure:
   - **Build Command:** `cd ../.. && npm run build --workspace=@ementaris/types && npm run build --workspace=@ementaris/i18n && npm run build --workspace=@ementaris/ui && npm run build --workspace=@ementaris/web`
   - **Output Directory:** `dist`
3. Defina as variáveis de ambiente na Vercel:
   - `VITE_API_URL=https://<seu-dominio-api-coolify>/api/v1`
   - `VITE_DEPLOYMENT_MODE=cloud`

## 2. Instância Independente (Self-Hosted)

Consulte o guia completo de instalação, armazenamento, backup, restauração e atualização em [SELF_HOSTED_GUIDE.md](./SELF_HOSTED_GUIDE.md).

Resumo rápido:
1. Copie `.env.example` para `.env` e ajuste `POSTGRES_PASSWORD` e `CORS_ORIGIN`.
2. Execute:
   ```zsh
   docker compose up -d --build
   ```
3. Acesse:
   - Frontend: `http://localhost:8080`
   - API: `http://localhost:3001/api/v1/health`
   - Swagger: `http://localhost:3001/api/docs`
