# Guia de Curadoria Humana (*Human-in-the-Loop*) e Horas Complementares

Na Plataforma Ementaris, **nenhum conteúdo gerado por Inteligência Artificial é publicado automaticamente no Feed Editorial**. Toda Unidade de Estudo nasce na **Fila Aberta de Rascunhos** e exige validação humana documentada.

---

## 1. Quem pode ser Colaborador (Curador)?

Estudantes bolsistas, integrantes de grupos **PET**, ligas acadêmicas, mestrandos, doutorandos, pesquisadores e docentes podem se candidatar em **Estúdio Editorial & Curadoria → Candidatar-se a Colaborador**:
- Escolha suas áreas de domínio (*Administração*, *Tecnologia da Informação*, *Jornalismo*, *Medicina*, *Direito*);
- Informe sua motivação acadêmica e links de crédito nominal (**Currículo Lattes**, **GitHub** e/ou **ORCID**);
- Após aprovação pelo Administrador da instância ou do Hub Central, a aba **Fila de Curadoria** é liberada.

---

## 2. Checklist Obrigatório Anti-Abuso (4 Travas Bloqueantes)

Para aprovar um rascunho e publicá-lo no Feed, o curador deve inspecionar os 4 critérios abaixo (o botão **Aprovar e Publicar** permanece bloqueado até todos estarem confirmados):

1. **Existência da Fonte Primária:** abrir os links (DOI, SciELO, arXiv, PubMed, LexML, dados.gov.br, etc.) e confirmar que o documento realmente existe e corresponde ao título/autoria.
2. **Integridade de Metadados:** verificar autoria, data de publicação, identificador persistente e licença de uso.
3. **Sustentação Factual (Separação Epistêmica):** conferir se o bloco **Fatos Verificados** está estritamente ancorado no trecho citado da fonte, sem alucinações, e se **Interpretações** e **Incertezas** estão claramente demarcadas.
4. **Aderência Curricular e Pedagógica:** validar se a conexão com a área/ementa e a **Atividade Prática** (Alinhamento Construtivo de Biggs) fazem sentido para estudantes universitários.

> **Quando Rejeitar ou Suspender:** se houver link quebrado, afirmação sem lastro na fonte, duplicidade ou desvio curricular, clique em **Rejeitar** informando uma justificativa objetiva (mínimo 5 caracteres), que fica registrada no log imutável de auditoria.

---

## 3. Crédito Nominal & Certificado Auditável (+30 min por Unidade)

Cada Unidade de Estudo aprovada e publicada registra automaticamente:
- **Crédito nominal permanente** na página da Unidade com nome do curador e links para **Lattes**, **GitHub** e **ORCID**;
- **+30 minutos cumulativos** no extrato auditável de horas complementares (`Estúdio Editorial & Curadoria → Créditos & Horas`);
- **Código Hash Público de 20 caracteres** (SHA-256) verificável por qualquer coordenação de curso ou secretaria acadêmica.

### Como validar um Certificado Publicamente
Qualquer pessoa ou coordenação acadêmica — **sem precisar fazer login** — pode acessar:
- **Menu Lateral → Gestão & Auditoria → Auditoria Pública → Verificação Pública de Certificado**;
- Ou consultar a API aberta: `GET /api/v1/editorial/certificates/verify?hash=<CODIGO_HASH>`.

O verificador confirma autenticidade, nome do curador, quantidade de unidades validadas, carga horária total em minutos/horas e status de revogação.
