# Plataforma Ementaris

[![License](https://img.shields.io/badge/License-Apache_2.0-2A594B.svg)](./LICENSE)
[![Node](https://img.shields.io/badge/Node.js-%3E%3D22.0-339933.svg)](https://nodejs.org)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16%20%2B%20pgvector-336791.svg)](https://github.com/pgvector/pgvector)
[![LGPD](https://img.shields.io/badge/LGPD-Isolamento%20Self--Hosted-0B2E59.svg)](./docs/GOVERNANCA_LGPD_E_FEDERACAO.md)

**Plataforma web de código aberto (Apache 2.0) para atualização curricular e aprendizagem complementar com inteligência artificial**, conectando fontes científicas, legislativas e dados abertos verificáveis a Projetos Pedagógicos de Curso (PPCs) e componentes curriculares com **curadoria humana obrigatória (*human-in-the-loop*)**.

> **Escopo Acadêmico:** O Ementaris apoia a formação universitária sem substituir o PPC oficial, o calendário acadêmico, o lançamento de notas ou a autonomia docente.

---

## Arquitetura Open-Core Híbrida (Hub Central + Self-Hosted Federado)

```mermaid
flowchart LR
  subgraph Fontes["Fontes Primárias Verificáveis"]
    F1["OpenAlex · Crossref · SciELO · arXiv · PubMed · DOAJ"]
    F2["BDTD/IBICT · Oasisbr · LexML · dados.gov.br · RSS/OAI-PMH"]
  end

  subgraph Pipeline["Pipeline Editorial (4 Workers Auditáveis)"]
    W1["1. Coletor"] --> W2["2. Verificador & Sanitizador"]
    W2 --> W3["3. Avaliador MRAC (0-100)"]
    W3 --> W4["4. Sintetizador (4 Blocos)"]
  end

  subgraph Curadoria["Curadoria Humana Obrigatória"]
    D["Fila Aberta de Rascunhos"] --> C["Checklist 4 Itens + +30 min + Hash Público"]
    C --> Feed["Feed Editorial & Turmas"]
  end

  Fontes --> Pipeline --> Curadoria
  SelfHosted["Instância Self-Hosted (Universidade / Lab)"] <-->|"Apenas metadados públicos (LGPD opt-out)"| Hub["Hub Central (ementaris.vercel.app)"]
```

- **Hub Central (`INSTANCE_MODE=hub`):** instância pública mantida na nuvem ([https://ementaris.vercel.app](https://ementaris.vercel.app), API em `https://p7shbjmwkuwnmxwnwo8rlc4l.187.41.100.7.sslip.io`) com cadastro gratuito e **Modo Demonstração interativo** (6 perfis prontos para avaliação).
- **Instância Self-Hosted (`INSTANCE_MODE=self-hosted`):** implantação independente via Docker ou Coolify com banco PostgreSQL + `pgvector` próprio, criptografia **AES-256-GCM** para chaves de IA e e-mail institucional, isolamento estrito LGPD e conexão federada de leitura pública pré-configurada para a API do Hub Central (desligável em 1 clique).

### Destaques da Versão 1.0.0
- **Open Source (Apache 2.0) & Self-Hosted:** rode na infraestrutura da sua universidade ou laboratório com controle total de dados (LGPD).
- **Conhecimento Acadêmico Descentralizado:** rede federada de instituições, docentes e curadores voluntários revisando evidências científicas e normativas.
- **Pipeline Editorial Auditável (MRAC 0–100):** 5 áreas padrão (Administração, TI, Jornalismo, Medicina e Direito), separação epistêmica em 4 blocos (Fatos Verificados, Interpretações, Incertezas e Vínculo Curricular) e revisão humana obrigatória (*human-in-the-loop*) com certificado hash de **30 minutos/unidade**.
- **6 Perfis Integrados:** Estudante, Colaborador Voluntário, Docente, Admin de Universidade, Admin do Hub Central e Autodidata.

---

## Requisitos Mínimos (Self-Hosted)

| Recurso | Mínimo Recomendado |
| :--- | :--- |
| **CPU** | 2 vCPU |
| **Memória RAM** | 2 GB RAM (4 GB recomendado para sincronização completa e-MEC/INEP) |
| **Disco** | 10 GB SSD |
| **Runtime** | Docker Engine 24+ e Docker Compose v2 (ou Node.js 22+ para desenvolvimento) |

---

## Instalação Rápida em Menos de 5 Minutos (*Plug-and-Play*)

### Opção 1 — Script Automático (`scripts/setup.sh`)
```bash
git clone https://github.com/oliverlbvasconcelos/ementaris.git
cd ementaris
./scripts/setup.sh --email admin@universidade.edu.br --password "SuaSenhaForte123!"
```
O instalador cria `.env`, gera segredos criptográficos fortes (`APP_ENCRYPTION_KEY` AES-256-GCM e senha do PostgreSQL), configura o administrador local e sobe os containers com healthchecks.

### Opção 2 — Docker Compose Direto
```bash
cp .env.example .env
# Edite APP_ENCRYPTION_KEY (openssl rand -hex 32) e SUPERADMIN_EMAIL/PASSWORD
docker compose up -d --build
```
- **Portal Web:** `http://localhost:8080`
- **API Health:** `http://localhost:3001/api/v1/health`

> **Zero-Friction:** Se você subir sem `OPENAI_API_KEY` / `GEMINI_API_KEY`, a plataforma **não quebra** — funciona imediatamente em modo determinístico local e exibe um guia no painel administrativo para inserir sua chave de IA (criptografada em AES-256-GCM) e SMTP institucional quando desejar.

---

## Principais Variáveis de Ambiente

| Variável | Padrão | Descrição |
| :--- | :--- | :--- |
| `INSTANCE_MODE` | `self-hosted` | `self-hosted` (instância independente) ou `hub` (Hub Central oficial). |
| `APP_PUBLIC_URL` | `https://ementaris.vercel.app` | URL pública do frontend (links clicáveis, e-mails, certificados e CORS). |
| `HUB_CENTRAL_API_URL` | `https://p7shbjmwkuwnmxwnwo8rlc4l.187.41.100.7.sslip.io` | URL base da API do Hub Central para federação self-hosted e frontend Vercel. |
| `HUB_FEDERATION_READ_ENABLED` | `true` | Habilita leitura de catálogo/motores públicos do Hub (desligável via painel ou `.env`). |
| `HUB_FEDERATION_PUBLISH_PUBLIC_UNITS` | `true` | Permite publicar metadados de Unidades explicitamente públicas na federação. |
| `APP_ENCRYPTION_KEY` | *(gerar 64 chars hex)* | Chave AES-256-GCM para criptografar chaves de IA e segredos SMTP/Resend no banco. |
| `AI_API_KEY` / `OPENAI_API_KEY` / `GEMINI_API_KEY` | *(opcional)* | Chave de LLM (ou configure pela UI em *Gestão & Auditoria*). |
| `MAIL_DRIVER` | `console` | `smtp`, `resend`, `console` ou `disabled`. |
| `VITE_GITHUB_REPO_URL` | `https://github.com/oliverlbvasconcelos/ementaris` | URL do repositório GitHub centralizada em `apps/web/src/config/links.ts`. |
| `SUPERADMIN_EMAIL` / `SUPERADMIN_PASSWORD` | *(recomendado)* | Bootstrap seguro do Administrador da Instância no primeiro boot. |

Consulte a tabela completa comentada em [.env.example](./.env.example).

---

## Documentação & Templates Prontos

- [Arquitetura da Plataforma](./ARCHITECTURE.md) · [Guia de Desenvolvimento Local](./DEVELOPMENT.md) · [Histórico de Versões (CHANGELOG)](./CHANGELOG.md)
- [Guia Completo de Instalação Self-Hosted (Docker, Coolify, SSL, SMTP e MEC)](./docs/INSTALACAO_SELF_HOSTED.md)
- [Guia de Curadoria Humana e Certificado de Horas Complementares](./docs/GUIA_CURADORIA_E_HORAS_COMPLEMENTARES.md)
- [Nota Técnica de Governança, LGPD, Criptografia e Fronteira Open-Core](./docs/GOVERNANCA_LGPD_E_FEDERACAO.md)
- [Templates JSON de Motores Editoriais (5 Áreas Padrão)](./templates/motores/)
- [Modelo de PPC / Ementa para Vinculação Curricular](./templates/ppc-exemplo/)
- [Como Contribuir](./CONTRIBUTING.md) · [Política de Segurança](./SECURITY.md) · [Citação Acadêmica](./CITATION.cff)

---

## Citação Acadêmica

Se utilizar o Ementaris em pesquisas, grupos PET, disciplinas ou projetos institucionais, cite conforme [CITATION.cff](./CITATION.cff):

```bibtex
@software{ementaris2026,
  title   = {Plataforma Ementaris: infraestrutura web de código aberto para atualização curricular e aprendizagem complementar com inteligência artificial},
  author  = {Vasconcelos, Oliver and Contribuidores da Plataforma Ementaris},
  year    = {2026},
  license = {Apache-2.0},
  url     = {https://github.com/oliverlbvasconcelos/ementaris}
}
```

## Licença

Distribuído sob a **Apache License, Version 2.0**. Consulte [LICENSE](./LICENSE).
