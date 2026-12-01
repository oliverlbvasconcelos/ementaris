# Development Toolkit — Plataforma Ementaris

## Skills e Padrões Adotados

Seguindo as regras de precedência do Ementaris (`start.md` e Aditivo Superpowers), os padrões de engenharia, design, acessibilidade e segurança abaixo governam o desenvolvimento:

1. **Design & UI:** Direção editorial acadêmica minimalista documentada em [docs/design-system/README.md](../design-system/README.md), utilizando `@ementaris/ui` + `lucide-react`.
2. **ORM & Banco de Dados:** **Prisma ORM** com **PostgreSQL 16+** (decisão registrada em [ADR-001](../decisions/ADR-001-stack-e-orm.md); Drizzle ORM avaliado e descartado para evitar duplicidade).
3. **Frontend:** Vite + React + TypeScript + `@ementaris/i18n` (PT/EN).
4. **Backend:** NestJS + TypeScript + `helmet` + `ValidationPipe` + Swagger/OpenAPI.
5. **Testes:** Vitest (unitário e integração), `@testing-library/react` (UI), e Playwright + `axe-core` previstos para E2E e auditoria de acessibilidade a partir das fases com fluxos autenticados.
6. **Segurança & Multi-Tenancy:** Isolamento estrito por `organization_id` e `personal_space_id` validado exclusivamente no backend; proteção contra IDOR, XSS, SQLi e vazamento de dados entre sessões de demonstração e usuários reais.

## Dependências Ativas (Fase 0 / Landing Page)

| Pacote | Versão | Workspace | Finalidade |
| :--- | :--- | :--- | :--- |
| `@nestjs/core`, `@nestjs/common`, `@nestjs/swagger` | `^10.4.15` / `^8.0.7` | `apps/api` | API REST modular e OpenAPI |
| `@prisma/client`, `prisma` | `^6.1.0` | `apps/api` | ORM tipado e migrações PostgreSQL |
| `helmet`, `class-validator`, `class-transformer` | `^8.0.0` / `^0.14` | `apps/api` | Segurança HTTP e validação de DTOs |
| `react`, `react-dom`, `vite` | `^18.3.1` / `^6.0.3` | `apps/web` | SPA React com build otimizado |
| `lucide-react` | `^0.468.0` | `apps/web` | Ícones lineares consistentes |
| `vitest`, `@testing-library/react` | `^2.1.8` / `^16.1.0` | Todos | Suíte de testes unificada |
