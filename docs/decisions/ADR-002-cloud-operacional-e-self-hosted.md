# ADR-002: Arquitetura dual Cloud Operacional e Self-Hosted

**Status:** Aceito  
**Data:** 2026-11-29

## Contexto
O Ementaris precisa operar simultaneamente como:
1. **Hub Central Online (`cloud`):** instância oficial hospedada acessível imediatamente por autodidatas, estudantes, docentes e colaboradores.
2. **Instância Independente (`self-hosted`):** implantação autônoma por universidades ou grupos em infraestrutura própria.

Ao mesmo tempo, planos comerciais, assinaturas, cobrança e painel superadmin estão explicitamente fora do escopo desta etapa.

## Decisão
- Manter um único núcleo open-source parametrizado por `DEPLOYMENT_MODE=cloud|self-hosted`.
- Expor `GET /api/v1/system/info` indicando o modo de operação e `commercialLayerEnabled: false`.
- Preparar `apps/web` para deploy estático/SPA na **Vercel** e `apps/api` + PostgreSQL para deploy containerizado no **Coolify**, além de `docker-compose.yml` completo para instalação **Self-Hosted**.
- Manter qualquer futura camada comercial isolada fora do núcleo open-source.

## Consequências
- Nenhuma bifurcação de código entre Cloud e Self-Hosted.
- Facilita portabilidade, testes reproduzíveis e implantação contínua via GitHub + Coolify + Vercel.
