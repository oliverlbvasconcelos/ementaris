# Documentação da API — Fase 0

**Base URL local:** `http://localhost:3001/api/v1`  
**Swagger / OpenAPI:** `http://localhost:3001/api/docs`

## Endpoints Disponíveis

### `GET /api/v1/health`
Verifica o estado da API e a conectividade real com o PostgreSQL (`SELECT 1`).

Resposta de exemplo:
```json
{
  "status": "ok",
  "service": "ementaris-api",
  "version": "0.1.0",
  "deploymentMode": "self-hosted",
  "database": {
    "status": "connected",
    "latencyMs": 3
  },
  "timestamp": "2026-11-29T04:00:00.000Z"
}
```

### `GET /api/v1/system/info`
Retorna metadados públicos da instância sem expor credenciais ou dados sensíveis.

### `PATCH /api/v1/me/preferences`
Atualiza a preferência de idioma (`pt` | `en`) do usuário autenticado.

### `POST /api/v1/translations/translate`, `GET /api/v1/translations`, `GET /api/v1/translations/history`, `DELETE /api/v1/translations/:id`
Tradução sob demanda preservando o texto original intacto, com registro de proveniência (`sourceLocale`, `targetLocale`, `mechanism`, `isMachineTranslated`, `isHumanReviewed`).

### `POST /api/v1/demo/sessions`, `GET /api/v1/demo/sessions/current`, `POST /api/v1/demo/sessions/current/perspective`, `POST /api/v1/demo/sessions/current/reset`
Gerenciamento de sessões de demonstração isoladas e persistidas em PostgreSQL para as quatro perspectivas (`SELF_LEARNER`, `STUDENT`, `FACULTY`, `ADMIN`).
