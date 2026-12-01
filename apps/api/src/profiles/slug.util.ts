import { BadRequestException } from '@nestjs/common';

export const RESERVED_PROFILE_SLUGS = new Set([
  'admin',
  'api',
  'app',
  'auth',
  'comunidade',
  'configuracoes',
  'cookies',
  'criar',
  'editar',
  'ementaris',
  'estudio-editorial',
  'explorar',
  'feed',
  'gestao',
  'instituicao',
  'instituicoes',
  'login',
  'logout',
  'me',
  'media',
  'perfil',
  'perfis',
  'privacidade',
  'rascunhos',
  'register',
  'settings',
  'sistema',
  'termos',
  'turmas',
  'unidade',
  'unidades',
  'usuario',
  'usuarios',
]);

export const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function normalizeSlugCandidate(input: string, fallback = 'usuario'): string {
  const cleaned = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);

  if (cleaned.length >= 3 && !RESERVED_PROFILE_SLUGS.has(cleaned)) {
    return cleaned;
  }
  return `${fallback}-${cleaned || 'perfil'}`.slice(0, 36);
}

export function validateExplicitSlug(raw: string): string {
  const normalized = raw.trim().toLowerCase();
  if (normalized.length < 3 || normalized.length > 40) {
    throw new BadRequestException('O identificador deve ter entre 3 e 40 caracteres.');
  }
  if (!SLUG_REGEX.test(normalized)) {
    throw new BadRequestException(
      'O identificador deve conter apenas letras minúsculas, números e hífens (sem espaços ou caracteres especiais).',
    );
  }
  if (RESERVED_PROFILE_SLUGS.has(normalized)) {
    throw new BadRequestException('Este identificador é reservado pelo sistema. Escolha outro.');
  }
  return normalized;
}

export function validateOptionalSafeUrl(raw: string | null | undefined, fieldLabel: string): string | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length > 500) {
    throw new BadRequestException(`O link informado em ${fieldLabel} é muito longo.`);
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new BadRequestException(`URL inválida em ${fieldLabel}. Utilize http:// ou https://.`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new BadRequestException(`URL em ${fieldLabel} deve usar protocolo http:// ou https://.`);
  }
  return parsed.toString();
}
