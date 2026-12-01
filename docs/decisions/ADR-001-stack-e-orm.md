# ADR-001: Stack base, npm workspaces, Prisma ORM e Vitest

**Status:** Aceito  
**Data:** 2026-11-29

## Contexto
A Fase 0 exige um monorepo TypeScript reproduzível com frontend Vite + React, backend NestJS, banco PostgreSQL com migrações versionadas e suíte de testes unitários/integração.

## Decisão
1. **Gerenciador de pacotes:** `npm workspaces` nativo (Node 22 + npm 10), evitando dependências adicionais de toolchain no ambiente local e em pipelines Docker/Vercel/Coolify.
2. **ORM:** **Prisma** (`@prisma/client` + `prisma migrate`), pela tipagem gerada a partir do `schema.prisma`, histórico explícito de migrações SQL e integração direta com NestJS e PostgreSQL.
3. **Runner de testes:** **Vitest** unificado entre `packages/*`, `apps/api` e `apps/web` (com `@testing-library/react` no frontend e `supertest` para testes HTTP na API).

## Consequências
- Menor atrito de configuração entre pacotes ESM e CommonJS no monorepo.
- Migrações versionadas em `apps/api/prisma/migrations/` prontas para `prisma migrate deploy` em containers Docker (Coolify e Self-Hosted).
