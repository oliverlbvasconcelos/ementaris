# Contribuindo com a Plataforma Ementaris

Agradecemos o interesse em contribuir para a **Plataforma Ementaris** (Apache 2.0)! Toda contribuição acadêmica, técnica, pedagógica ou documental fortalece o ecossistema aberto de atualização curricular.

## Formas de Contribuir

1. **Novos Conectores de Fontes Primárias (`apps/api/src/connectors/`):**
   - Implemente a interface `SourceConnector` em `apps/api/src/connectors/connector.types.ts`;
   - Utilize sempre `resilientFetch` e `assertSafeExternalUrl` (proteção anti-SSRF e rate limiting);
   - Retorne identificadores persistentes (`DOI`, `URN_LEXML`, `PMID`, `ARXIV`, `ISSN`, `URI`) e licença de uso;
   - Registre o conector em `SourceConnectorRegistry` e adicione testes unitários/integração.
2. **Templates de Motores Editoriais (`templates/motores/`):**
   - Exporte o JSON pelo Estúdio Editorial & Curadoria ou siga o formato `ementaris-engine/1.0`;
   - Garanta que os 6 pesos da MRAC somem exatamente `100%` e que os 3 prompts (`extraction_prompt`, `mrac_scoring_prompt`, `synthesis_prompt`) preservem a separação epistêmica em 4 blocos.
3. **Melhorias de Código, Acessibilidade e Tradução (`apps/web`, `apps/api`, `packages/*`):**
   - Siga o padrão TypeScript estrito, sem `any` desnecessário;
   - Rode localmente antes de abrir PR:
     ```bash
     npm run typecheck
     npm run lint
     npm run build
     npm run test
     ```

## Fluxo de Pull Request

1. Crie uma branch descritiva a partir de `main` (`feat/conector-capes`, `fix/mrac-tiebreak`);
2. Nunca commite arquivos `.env`, chaves de API, senhas ou dados pessoais reais;
3. Descreva claramente a motivação, o impacto em LGPD/segurança (se houver) e como testar;
4. Ao submeter uma contribuição, você concorda que ela será licenciada sob **Apache License 2.0** (Seção 5 da `LICENSE`).
