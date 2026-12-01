import type { Locale } from '@ementaris/types';

const PT_ERROR_MAP: Array<[RegExp, string]> = [
  [/^Email is already registered$/i, 'Este e-mail já está cadastrado. Faça login ou recupere sua senha.'],
  [/^Invalid email or password$/i, 'E-mail ou senha inválidos. Verifique seus dados e tente novamente.'],
  [/^Invalid or expired verification token$/i, 'Link ou token de verificação inválido ou expirado.'],
  [/^Invalid or expired reset token$/i, 'Link ou token de redefinição de senha inválido ou expirado.'],
  [/^Invalid or expired invitation token$/i, 'Convite inválido ou expirado.'],
  [/^Missing authentication credentials$/i, 'Faça login para acessar este recurso.'],
  [/^Invalid, expired, or revoked session$/i, 'Sua sessão expirou ou foi revogada. Faça login novamente.'],
  [/^User not found$/i, 'Usuário não encontrado.'],
  [/^Session not found$/i, 'Sessão não encontrada.'],
  [/^Organization slug already exists$/i, 'Já existe uma organização com este identificador (slug).'],
  [/^Organization not found$/i, 'Organização não encontrada.'],
  [/^User is already an active member$/i, 'Você já é um membro ativo desta organização.'],
  [/^A pending membership request already exists$/i, 'Já existe uma solicitação de vínculo pendente para esta organização.'],
  [/^Active organization membership required$/i, 'É necessário possuir vínculo ativo nesta organização.'],
  [/^Insufficient organization role for this operation$/i, 'Seu perfil nesta organização não tem permissão para esta operação.'],
  [/^Only instance administrators can manage mail settings$/i, 'Apenas administradores da instância podem gerenciar as configurações de e-mail.'],
  [/^Demo sessions are not allowed to view or modify instance mail settings$/i, 'Sessões de demonstração não podem visualizar ou alterar configurações de e-mail da instância.'],
  [/^Mail settings are locked by environment variables/i, 'As configurações de e-mail estão travadas por variáveis de ambiente do servidor (MAIL_LOCK_ENV=true).'],
  [/^email must be an email$/i, 'Informe um endereço de e-mail válido.'],
  [/^password must be longer than or equal to 8 characters$/i, 'A senha deve ter pelo menos 8 caracteres.'],
  [/^newPassword must be longer than or equal to 8 characters$/i, 'A nova senha deve ter pelo menos 8 caracteres.'],
  [/^fullName must be longer than or equal to 2 characters$/i, 'Informe seu nome completo (mínimo de 2 caracteres).'],
  [/^Rate limit exceeded\. Retry in (\d+)s\.$/i, 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.'],
  [/^Test email rate limit exceeded/i, 'Limite de 5 e-mails de teste por minuto atingido. Aguarde um instante e tente novamente.'],
  [/^Failed to fetch$/i, 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.'],
];

export function localizeApiError(rawMessage: string, locale?: Locale): string {
  const effectiveLocale: Locale =
    locale ??
    (typeof document !== 'undefined' && document.documentElement.lang?.startsWith('en')
      ? 'en'
      : 'pt');

  if (effectiveLocale === 'en') {
    return rawMessage;
  }

  const trimmed = rawMessage.trim();
  for (const [pattern, ptText] of PT_ERROR_MAP) {
    if (pattern.test(trimmed)) {
      return ptText;
    }
  }

  // Handle comma-separated validation messages from NestJS ValidationPipe
  if (trimmed.includes(', ')) {
    const translated = trimmed
      .split(', ')
      .map((part) => localizeApiError(part, 'pt'))
      .join(' ');
    if (translated !== trimmed) {
      return translated;
    }
  }

  return trimmed;
}
