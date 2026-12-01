# ARCHITECTURE — Plataforma Ementaris

## 1. Visão Arquitetural

O Ementaris adota uma arquitetura de **monólito modular** em TypeScript (monorepo via `npm workspaces`), evitando microserviços prematuros enquanto mantém fronteiras claras entre domínios:

- **`apps/api` (NestJS + Prisma + PostgreSQL + pgvector):** Núcleo de regras de negócio, autenticação/autorização (`scrypt` + sessões revogáveis + `DemoRestrictionGuard`), pipeline editorial MRAC, conectores de fontes científicas/normativas, catálogo e-MEC/INEP, federação LGPD, criptografia AES-256-GCM e documentação OpenAPI.
- **`apps/web` (Vite + React + TypeScript):** Interface editorial minimalista responsiva com suporte a tema claro/escuro, internacionalização PT/EN, Modo Demonstração de 6 perfis e centralização de links em `src/config/links.ts`.
- **`packages/types`, `packages/config`, `packages/i18n`, `packages/ui`:** Contratos compartilhados, resolução de modo de operação, dicionários e sistema visual.

## 2. Operação Dual: Hub Central (`hub` / `cloud`) e Self-Hosted (`self-hosted`)

As variáveis `INSTANCE_MODE` e `DEPLOYMENT_MODE` definem o contexto operacional da instância:

- **`hub` / `cloud` (Hub Central Online):** Instância central hospedada (`apps/web` na Vercel + `apps/api` e PostgreSQL no Coolify). Atende autodidatas, estudantes, docentes, universidades e colaboradores voluntários online.
- **`self-hosted` (Instância Independente):** Execução autônoma em servidor próprio via `docker-compose.yml` com PostgreSQL + `pgvector` dedicado e sincronização federada opcional (opt-out em 1 clique).

### Fronteira de Separação Open-Core & LGPD
Rotas administrativas exclusivas do Hub Central são isoladas por `HubOnlyGuard`. Em instâncias `self-hosted`, dados privados de alunos, turmas, debates, PPCs internos e chaves de API nunca saem do banco local.

## 3. Princípios de Segurança e Isolamento

- Validação estrita de entrada via `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`).
- Cabeçalhos de segurança HTTP com `helmet`, rate limiting (`ThrottlerGuard`) e CORS restrito por `CORS_ORIGINS`.
- Autorização aplicada exclusivamente no backend; troca de perspectiva na UI nunca concede privilégios.
- Proteção anti-SSRF em conectores externos e sanitização anti-prompt-injection nos dados coletados.
- Segredos e credenciais fora do Git (apenas `.env.example` versionado); chaves de IA e SMTP/Resend criptografadas em repouso com AES-256-GCM.

## 4. Decisões Arquiteturais (ADRs)

- [ADR-001: Stack base, npm workspaces, Prisma e Vitest](./docs/decisions/ADR-001-stack-e-orm.md)
- [ADR-002: Arquitetura dual Cloud Operacional e Self-Hosted](./docs/decisions/ADR-002-cloud-operacional-e-self-hosted.md)
