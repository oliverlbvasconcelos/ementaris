# CHANGELOG — Plataforma Ementaris

## [1.0.0] — Lançamento Open Source (Apache 2.0) (2026-11-30)

### Adicionado & Consolidado
- **Modo Demonstração Interativo (6 Perfis):** alternância instantânea entre **Estudante** (perfil padrão), **Colaborador Voluntário**, **Docente**, **Admin de Universidade**, **Admin do Hub Central** e **Autodidata**, com navegação direta para a tela de destaque de cada papel, cards informativos contextuais e proteção `DemoRestrictionGuard` no backend.
- **Pipeline Editorial & Curadoria Human-in-the-Loop:** 5 Motores Editoriais padrão (Administração, TI, Jornalismo, Medicina e Direito), conectores reais (`OpenAlex`, `Crossref`, `SciELO`, `arXiv`, `PubMed`, `LexML`, `dados.gov.br`, `RSS/OAI-PMH`), avaliação ponderada **MRAC (0–100)**, Fila de Curadoria com cards quadrados e Bancada de Curadoria com checklist obrigatório de 4 itens, crédito nominal (Lattes/ORCID/GitHub) e certificado público auditável de **30 min/unidade**.
- **Minhas Turmas & Ensino:** exibição de turmas em cards quadrados com fotos temáticas exclusivas, página inteira dedicada por turma, encaminhamento de Unidades de Estudo do Feed Oficial, debates contextualizados, convite por código/e-mail e materiais complementares.
- **Administração Universitária & Painel Superadmin:** navegação unificada pela barra lateral, **Perfil da Universidade**, gestão de Cursos & Matrizes Curriculares com catálogo oficial **e-MEC/INEP**, extração de PPCs, critérios MRAC, federação LGPD e cofre **AES-256-GCM** para chaves de IA (OpenAI/Gemini) e e-mail transacional (SMTP/Resend).
- **Centralização de Links & Open Source:** link do repositório centralizado em `apps/web/src/config/links.ts` (`VITE_GITHUB_REPO_URL`), licença Apache 2.0, `CITATION.cff`, `SECURITY.md` e `CONTRIBUTING.md`.

## [0.12.0] — Fases 10, 11 e 12: Tradução, Demonstração Isolada e Self-Hosted (2026-11-29)

### Adicionado
- **Fase 10:** Preferência de idioma persistida no perfil (`PATCH /api/v1/me/preferences`), modelo `ContentTranslation` e `TranslationsModule` para tradução sob demanda preservando integralmente o conteúdo original, com registro explícito de proveniência (`sourceLocale`, `targetLocale`, `mechanism`, `isMachineTranslated`, `isHumanReviewed`) e aba `TranslationsWorkspace`.
- **Fase 11:** Modelo `DemoSession` e `DemoModule` (`/api/v1/demo/sessions*`) com criação de ambiente isolado e persistido em PostgreSQL para as quatro perspectivas (`SELF_LEARNER`, `STUDENT`, `FACULTY`, `ADMIN`), `DemoWizard` na Landing Page, alternância de perspectiva e reset de sessão com isolamento estrito contra sessões e dados reais.
- **Fase 12:** Atualização de `.env.example` e `docker-compose.yml` (armazenamento local/S3, variáveis de IA/tradução e fontes, healthcheck), scripts operacionais (`scripts/backup-postgres.sh`, `scripts/restore-postgres.sh`, `scripts/upgrade-self-hosted.sh`) e guia completo `docs/deployment/SELF_HOSTED_GUIDE.md`.
- **Testes:** Suíte de integração e isolamento em PostgreSQL real (`apps/api/src/phases-10-to-11.integration.spec.ts`).

## [0.9.0] — Fases 7, 8 e 9: Aprendizagem Pessoal, Turmas e Comunidade (2026-11-29)

### Adicionado
- **Fase 7:** Coleções pessoais (`personal_collections`, `collection_items`), trilhas de aprendizagem (`learning_paths`, `learning_path_steps`) com cálculo de progresso e vínculo opcional a componentes curriculares autorizados.
- **Fase 8:** Turmas (`course_classes`), membros (`class_memberships`), materiais didáticos (`teaching_materials`) e atividades orientadoras (`learning_activities`) sem entrega/notas, com ingresso via código de convite restrito a membros da mesma organização.
- **Fase 9:** Comunidade (`community_resources`) privada por padrão, scanner de dados pessoais/internos (`community-privacy.ts`), publicação voluntária e retirada (`resource_publications`, `resource_versions`), avaliações (`resource_ratings`), favoritos (`resource_bookmarks`) e cópias para espaço pessoal (`resource_copies`) com atribuição preservada.
- **Frontend:** `LearningWorkspace`, `ClassesWorkspace` e `CommunityWorkspace` integrados ao painel autenticado.
- **Testes:** Suíte de integração e isolamento em PostgreSQL real (`apps/api/src/phases-7-to-9.integration.spec.ts`).

## [0.6.0] — Fases 4, 5 e 6: Importação Documental, Fontes e Motor Curricular (2026-11-29)

### Adicionado
- **Fase 4:** Importação de documentos (`PDF`, `DOCX`, `CSV`, `XLSX`) com validação de MIME/magic bytes/SHA-256, detecção de duplicidade, extração estruturada, comparação entre versões de PPC (`CurriculumDiffSummary`), revisão manual e aprovação explícita gerando nova `CurriculumVersion` (`DRAFT`) com `AuditLog`.
- **Fase 5:** Catálogo de 14 fontes prioritárias brasileiras (`dados.gov.br`, Câmara dos Deputados, Senado, IBGE, INEP, CAPES, Planalto, DOU) e internacionais (`Crossref`, `OpenAlex`, `PubMed/NCBI`, `arXiv`, `GitHub`, `RSS/Atom` com bloqueio SSRF), conectores com cache TTL, rate limiting, retries, `IntegrationLog` e deduplicação em `SourceRecord` + `SourceSnapshot`.
- **Fase 6:** Motor de conhecimento curricular com associação de referências (`CurriculumSourceLink`), classificação temática, análise de lacunas e geração de propostas (`GeneratedProposal`) com separação explícita entre dados de fonte, inferências do sistema, conteúdo assistido e revisão/aplicação docente.
- **Frontend:** Abas e fluxos completos em `DocumentsWorkspace`, `SourcesWorkspace` e `KnowledgeWorkspace`.
- **Testes:** Suítes unitárias (`phases-4-to-6.unit.spec.ts`) e de integração/isolamento em PostgreSQL (`phases-4-to-6.integration.spec.ts`).

## [0.3.0] — Fases 1, 2 e 3: Identidade, Organizações e Estrutura Acadêmica (2026-11-29)

### Adicionado
- **Fase 1:** Autenticação (`scrypt` + salt aleatório), sessões revogáveis (`user_sessions`), verificação de e-mail, recuperação de senha, onboarding progressivo sem concessão de privilégios e `personal_spaces` com isolamento estrito por usuário.
- **Fase 2:** Organizações (`organizations`), vínculos por papel (`organization_memberships`), solicitações de vínculo (`membership_requests`), convites (`organization_invitations`) e gestão administrativa.
- **Fase 3:** Cursos (`academic_programs`), versões de PPC (`curriculum_versions`), componentes curriculares e ementas (`curriculum_components`), pré-requisitos (`component_prerequisites`) e trilha de auditoria (`audit_logs`).
- **Testes:** Suíte de integração e isolamento multi-tenant contra PostgreSQL real (`apps/api/src/phases-1-to-3.integration.spec.ts`).

## [0.1.0] — Fase 0: Fundação e Especificação (2026-11-29)

### Adicionado
- Estrutura de monorepo via `npm workspaces` (`apps/api`, `apps/web`, `packages/types`, `packages/config`, `packages/i18n`, `packages/ui`).
- Backend NestJS (`apps/api`) com Prisma ORM, migração inicial (`0001_init`), Swagger/OpenAPI (`/api/docs`), `helmet`, CORS configurável e endpoints `/api/v1/health` e `/api/v1/system/info`.
- Frontend Vite + React (`apps/web`) com sistema visual Editorial Minimalista (`@ementaris/ui`), tema claro/escuro, internacionalização PT/EN (`@ementaris/i18n`) e painel de diagnóstico em tempo real conectado à API.
- Dockerfiles para `apps/api` e `apps/web`, `docker-compose.yml` para PostgreSQL + API + Web (Self-Hosted) e `apps/web/vercel.json` para deploy na Vercel.
- Suíte de testes Vitest para `@ementaris/config`, `@ementaris/i18n`, `@ementaris/api` e `@ementaris/web`.
- Documentação inicial (`README.md`, `ARCHITECTURE.md`, `DEVELOPMENT.md`, `PROGRESS.md`, ADRs e guias de API/deploy).
