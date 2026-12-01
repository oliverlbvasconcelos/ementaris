# Política de Segurança — Plataforma Ementaris

## Reporte Responsável de Vulnerabilidades

Se você identificar uma vulnerabilidade de segurança, falha de controle de acesso (RBAC/IDOR), vazamento de segredos ou risco de conformidade LGPD na Plataforma Ementaris:

- **Não abra uma issue pública** expondo detalhes exploráveis;
- Envie um relato privado para **contato@head2b.com** (ou utilize *GitHub Security Advisories* no repositório oficial) contendo:
  - Descrição do problema e impacto potencial;
  - Passos mínimos para reprodução;
  - Versão / commit afetado e modo de operação (`INSTANCE_MODE=hub` ou `self-hosted`).

Nosso compromisso é acusar recebimento em até **48 horas úteis** e coordenar a correção antes de qualquer divulgação pública.

## Arquitetura de Segurança e Garantias LGPD

- **Autenticação & Sessões:** senhas com `scrypt` + salt aleatório de 16 bytes + comparação em tempo constante (`timingSafeEqual`); tokens opacos de sessão armazenados apenas como hash SHA-256 em cookies `HttpOnly`.
- **Criptografia em Repouso:** chaves de API de IA e segredos SMTP/Resend salvos no banco são criptografados com **AES-256-GCM** usando `APP_ENCRYPTION_KEY` (32 bytes hex).
- **Proteção contra Prompt Injection:** conteúdos coletados de fontes externas são tratados como dados passivos e sanitizados antes de chegar aos modelos de linguagem.
- **Proteção Anti-SSRF:** conectores RSS/OAI-PMH e validação de URLs bloqueiam endereços privados/loopback e metadados de nuvem.
- **Fronteira Open-Core:** rotas exclusivas de administração do Hub Central (`INSTANCE_MODE=hub`) são bloqueadas por `HubOnlyGuard` em instalações `self-hosted`.
- **Isolamento LGPD:** instâncias *self-hosted* mantêm alunos, turmas, debates, PPCs internos e chaves de API estritamente no banco local.
