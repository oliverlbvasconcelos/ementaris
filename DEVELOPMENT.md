# DEVELOPMENT — Plataforma Ementaris

## Pré-requisitos

- **Node.js** `>= 22.0.0`
- **npm** `>= 10.0.0`
- **PostgreSQL** `>= 16` (via Docker Compose ou instalação local)

## Configuração Inicial

1. Copie o arquivo de variáveis de ambiente:
   ```zsh
   cp .env.example .env
   ```
2. Instale as dependências do monorepo:
   ```zsh
   npm install
   ```
3. Compile os pacotes compartilhados e gere o cliente Prisma:
   ```zsh
   npm run build --workspace=@ementaris/types
   npm run build --workspace=@ementaris/config
   npm run build --workspace=@ementaris/i18n
   npm run build --workspace=@ementaris/ui
   npm run db:generate
   ```
4. Suba o PostgreSQL e aplique as migrações:
   ```zsh
   docker compose up -d postgres
   npm run db:deploy
   ```

## Comandos Principais

| Comando | Descrição |
| :--- | :--- |
| `npm run dev:api` | Inicia a API NestJS em modo watch (`http://localhost:3001/api/v1`) |
| `npm run dev:web` | Inicia o frontend Vite (`http://localhost:5173`) |
| `npm run build` | Compila todos os workspaces |
| `npm run typecheck` | Verifica tipagem TypeScript em todos os workspaces |
| `npm run lint` | Executa ESLint em todo o repositório |
| `npm test` | Executa todos os testes unitários e de integração com Vitest |
| `npm run db:migrate` | Cria e aplica nova migração Prisma em desenvolvimento |
| `npm run db:deploy` | Aplica migrações pendentes (uso em CI/produção/Docker) |

## Documentação da API

Com a API em execução, o Swagger/OpenAPI fica disponível em:
- `http://localhost:3001/api/docs`
