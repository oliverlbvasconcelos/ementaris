import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import type { RequestUrlContext } from './mail.types';

const DEFAULT_DEV_WEB_URL = 'http://localhost:5173';
const SAFE_HOST_REGEX = /^[a-zA-Z0-9.-]+(?::\d{1,5})?$|^\[[0-9a-fA-F:]+\](?::\d{1,5})?$/;

function normalizeHttpBaseUrl(raw: string | null | undefined): string | null {
  if (!raw || raw.trim().length === 0) return null;
  const trimmed = raw.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    // Keep origin + optional path prefix, strip trailing slashes
    const combined = `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
    return combined;
  } catch {
    return null;
  }
}

function readSingleHeader(
  headers: Record<string, string | string[] | undefined> | undefined,
  name: string,
): string | null {
  if (!headers) return null;
  const value = headers[name] ?? headers[name.toLowerCase()];
  if (!value) return null;
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return null;
  // Take first value in case of proxy comma-separated lists
  const first = raw.split(',')[0]?.trim();
  return first && first.length > 0 ? first : null;
}

function getAllowedCorsOrigins(): string[] {
  const raw = process.env.CORS_ORIGINS || process.env.CORS_ORIGIN || '';
  return raw
    .split(',')
    .map((o) => normalizeHttpBaseUrl(o))
    .filter((o): o is string => o !== null);
}

@Injectable()
export class UrlResolverService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /**
   * Resolves the public frontend base URL (without trailing slash) following strict precedence:
   * 1. `app_web_url` saved by Admin in `instance_mail_settings` (when valid http/https)
   * 2. `APP_WEB_URL` environment variable
   * 3. Sanitized dynamic fallback from HTTP request (`X-Forwarded-Proto` + `X-Forwarded-Host`/`Host`),
   *    validated against `CORS_ORIGINS`/`CORS_ORIGIN` when configured
   * 4. Final dev fallback: `http://localhost:5173`
   */
  async resolveBaseUrl(
    reqCtx?: RequestUrlContext,
    overrideDbAppWebUrl?: string | null,
  ): Promise<string> {
    const isLockedByEnv = process.env.MAIL_LOCK_ENV === 'true';

    // 1. Database app_web_url (unless MAIL_LOCK_ENV=true)
    if (!isLockedByEnv) {
      let dbUrl = overrideDbAppWebUrl;
      if (dbUrl === undefined) {
        const settings = await this.prisma.instanceMailSettings.findFirst({
          select: { appWebUrl: true },
          orderBy: { updatedAt: 'desc' },
        });
        dbUrl = settings?.appWebUrl ?? null;
      }
      const normalizedDb = normalizeHttpBaseUrl(dbUrl);
      if (normalizedDb) {
        return normalizedDb;
      }
    }

    // 2. Environment variable APP_PUBLIC_URL or APP_WEB_URL
    const normalizedEnv = normalizeHttpBaseUrl(
      process.env.APP_PUBLIC_URL || process.env.APP_WEB_URL,
    );
    if (normalizedEnv) {
      return normalizedEnv;
    }

    // 3. Dynamic HTTP request fallback (sanitized against Host Header Injection)
    const fromRequest = this.resolveFromRequestContext(reqCtx);
    if (fromRequest) {
      return fromRequest;
    }

    // 4. Development fallback
    return DEFAULT_DEV_WEB_URL;
  }

  resolveFromRequestContext(reqCtx?: RequestUrlContext): string | null {
    if (!reqCtx?.headers) return null;

    const rawHost =
      readSingleHeader(reqCtx.headers, 'x-forwarded-host') ??
      readSingleHeader(reqCtx.headers, 'host');
    if (!rawHost || !SAFE_HOST_REGEX.test(rawHost)) {
      return null;
    }

    const rawProto =
      readSingleHeader(reqCtx.headers, 'x-forwarded-proto') ?? reqCtx.protocol ?? 'http';
    const proto = rawProto.toLowerCase().replace(/:$/, '');
    if (proto !== 'http' && proto !== 'https') {
      return null;
    }

    const candidate = normalizeHttpBaseUrl(`${proto}://${rawHost}`);
    if (!candidate) {
      return null;
    }

    const allowedOrigins = getAllowedCorsOrigins();
    if (allowedOrigins.length > 0 && !allowedOrigins.includes(candidate)) {
      return null;
    }

    return candidate;
  }

  async buildVerifyEmailUrl(token: string, reqCtx?: RequestUrlContext): Promise<string> {
    const baseUrl = await this.resolveBaseUrl(reqCtx);
    return `${baseUrl}/auth/verificar-email?token=${encodeURIComponent(token)}`;
  }

  async buildResetPasswordUrl(token: string, reqCtx?: RequestUrlContext): Promise<string> {
    const baseUrl = await this.resolveBaseUrl(reqCtx);
    return `${baseUrl}/auth/redefinir-senha?token=${encodeURIComponent(token)}`;
  }

  async buildClassInviteUrl(inviteCode: string, reqCtx?: RequestUrlContext): Promise<string> {
    const baseUrl = await this.resolveBaseUrl(reqCtx);
    return `${baseUrl}/turmas/entrar?codigo=${encodeURIComponent(inviteCode)}`;
  }

  async buildOrgApprovalUrl(orgSlug: string, reqCtx?: RequestUrlContext): Promise<string> {
    const baseUrl = await this.resolveBaseUrl(reqCtx);
    return `${baseUrl}/organizacoes/${encodeURIComponent(orgSlug)}/membros`;
  }

  async buildCurationQueueUrl(draftId?: string, reqCtx?: RequestUrlContext): Promise<string> {
    const baseUrl = await this.resolveBaseUrl(reqCtx);
    return `${baseUrl}/rascunhos${draftId ? `/${encodeURIComponent(draftId)}` : ''}`;
  }

  async buildCuratorStudioUrl(reqCtx?: RequestUrlContext): Promise<string> {
    const baseUrl = await this.resolveBaseUrl(reqCtx);
    return `${baseUrl}/estudio-editorial`;
  }
}
