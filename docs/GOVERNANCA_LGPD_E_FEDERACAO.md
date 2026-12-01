# Nota Técnica: Governança, Conformidade LGPD, Federação e Fronteira Open-Core

## 1. Fronteira Arquitetural Open-Core (Apache 2.0)

A Plataforma Ementaris utiliza uma única base de código aberta sob licença **Apache 2.0**, com separação explícita de escopo operacional controlada por `INSTANCE_MODE`:

| Escopo | `INSTANCE_MODE=self-hosted` (Padrão Open Source) | `INSTANCE_MODE=hub` (Hub Central Oficial) |
| :--- | :--- | :--- |
| **Aplicação Web, API, 4 Workers, 12 Conectores, MRAC, Curadoria, Turmas, MEC, E-mail e Auditoria** | ✅ 100% habilitado localmente | ✅ 100% habilitado |
| **Painel Administrativo Local (Instituição, PPCs, Motores, Curadores, Usuários, Chave IA AES-256-GCM, SMTP)** | ✅ Controle total da própria instância | ✅ Controle do Hub |
| **Gestão Multi-Instância da Rede Federada & Cotas Cloud (`/admin/global/federation/*`)** | 🔒 Bloqueado no backend (`HubOnlyGuard`) e oculto na UI | ✅ Habilitado apenas para `superadmin` do Hub |

Nenhuma chave mestra, credencial de produção ou token interno do Hub Central (`https://ementaris.vercel.app` / API `https://p7shbjmwkuwnmxwnwo8rlc4l.187.41.100.7.sslip.io`) existe no código-fonte.

---

## 2. Conformidade com a LGPD (Lei nº 13.709/2018)

### O que NUNCA sai da instância Self-Hosted
- Cadastros de estudantes, docentes, e-mails, senhas e sessões;
- Turmas, códigos de ingresso, materiais didáticos e debates discentes;
- Documentos de PPC/ementas internos marcados como institucionais;
- Chaves de API de IA (`OPENAI_API_KEY`, `GEMINI_API_KEY`, `AI_API_KEY`) e credenciais SMTP/Resend.

### O que trafega na Federação com a API do Hub Central (`p7shbjmwkuwnmxwnwo8rlc4l.187.41.100.7.sslip.io`)
- **Leitura pública (out-of-the-box):** acesso a áreas padrão, presets de Motores Editoriais, Motores homologados da Comunidade e Unidades explicitamente públicas do Hub;
- **Publicação opcional (*opt-out*):** somente metadados de Unidades explicitamente marcadas como públicas, sem dados pessoais de alunos ou turmas;
- **Controle total em 1 clique:** o Administrador da instância pode alternar entre **Conectado ao Hub Central** e **Modo Isolado (Intranet)** a qualquer momento em **Gestão & Auditoria** ou via `.env` (`HUB_FEDERATION_READ_ENABLED=false`).

---

## 3. Segurança e Criptografia

- **AES-256-GCM:** chaves de API de IA e segredos de e-mail salvos no PostgreSQL são criptografados com IV aleatório de 96 bits e tag de autenticação de 128 bits (`iv:authTag:ciphertext`), derivados da `APP_ENCRYPTION_KEY` exclusiva da instância.
- **Auditoria Imutável:** decisões editoriais, aprovações de curadores, alterações de governança e execuções dos 4 workers são gravadas em `audit_logs` e `pauta_audit_steps`, com exportação aberta em **JSON** e **CSV**.
- **Defesa contra Prompt Injection e SSRF:** textos externos passam por sanitização em camada passiva (PT/EN) e validação estrita de URLs antes de qualquer chamada externa ou envio a LLMs.
