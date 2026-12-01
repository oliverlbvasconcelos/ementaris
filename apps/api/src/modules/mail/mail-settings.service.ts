import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import type { InstanceMailSettingsResponse, MailDriver } from '@ementaris/types';
import { assertSafeHttpUrl } from '../../common/url.util';
import { PrismaService } from '../../prisma/prisma.service';
import { buildSecretHint, decryptSecret, encryptSecret } from './mail-crypto.util';
import type { UpdateInstanceMailSettingsDto } from './mail.dto';
import type { RequestUrlContext, ResolvedMailConfig } from './mail.types';
import { UrlResolverService } from './url-resolver.service';

const VALID_DRIVERS: readonly MailDriver[] = ['resend', 'smtp', 'console', 'disabled'];

function parseMailDriver(raw: string | null | undefined): MailDriver {
  if (raw && (VALID_DRIVERS as readonly string[]).includes(raw.trim().toLowerCase())) {
    return raw.trim().toLowerCase() as MailDriver;
  }
  return 'console';
}

function parseOptionalInt(raw: string | undefined): number | null {
  if (!raw || raw.trim().length === 0) return null;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function isSimpleEmail(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw);
}

@Injectable()
export class MailSettingsService {
  private readonly logger = new Logger(MailSettingsService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(UrlResolverService) private readonly urlResolver: UrlResolverService,
  ) {}

  isLockedByEnv(): boolean {
    return process.env.MAIL_LOCK_ENV === 'true';
  }

  private readEnvConfig(): ResolvedMailConfig {
    const driver = parseMailDriver(process.env.MAIL_DRIVER);
    const secret =
      driver === 'resend'
        ? (process.env.RESEND_API_KEY || '').trim() || null
        : driver === 'smtp'
          ? (process.env.SMTP_PASS || '').trim() || null
          : null;

    return {
      driver,
      origin: 'env',
      isLockedByEnv: this.isLockedByEnv(),
      appWebUrl: (process.env.APP_WEB_URL || '').trim() || null,
      fromName: (process.env.MAIL_FROM_NAME || '').trim() || 'Plataforma Ementaris',
      fromEmail: (process.env.MAIL_FROM_EMAIL || '').trim() || 'noreply@ementaris.head2b.com',
      replyTo: (process.env.MAIL_REPLY_TO || '').trim() || null,
      smtpHost: (process.env.SMTP_HOST || '').trim() || null,
      smtpPort: parseOptionalInt(process.env.SMTP_PORT),
      smtpSecure: process.env.SMTP_SECURE === 'true' || process.env.SMTP_SECURE === '1',
      smtpUser: (process.env.SMTP_USER || '').trim() || null,
      secret,
      updatedAt: null,
    };
  }

  /**
   * Resolves active mail configuration following strict precedence:
   * - If MAIL_LOCK_ENV=true: always reads from environment variables.
   * - If MAIL_LOCK_ENV=false: reads from `instance_mail_settings` if present, otherwise falls back to `.env`.
   */
  async resolveConfig(): Promise<ResolvedMailConfig> {
    if (this.isLockedByEnv()) {
      return this.readEnvConfig();
    }

    const row = await this.prisma.instanceMailSettings.findFirst({
      orderBy: { updatedAt: 'desc' },
    });

    if (!row) {
      return this.readEnvConfig();
    }

    let decryptedSecret: string | null = null;
    if (row.encryptedSecret) {
      try {
        decryptedSecret = decryptSecret(row.encryptedSecret);
      } catch (err) {
        this.logger.error(
          `Failed to decrypt stored mail secret: ${err instanceof Error ? err.message : 'unknown error'}`,
        );
      }
    }

    return {
      driver: parseMailDriver(row.driver),
      origin: 'database',
      isLockedByEnv: false,
      appWebUrl: row.appWebUrl,
      fromName: row.fromName,
      fromEmail: row.fromEmail,
      replyTo: row.replyTo,
      smtpHost: row.smtpHost,
      smtpPort: row.smtpPort,
      smtpSecure: row.smtpSecure,
      smtpUser: row.smtpUser,
      secret: decryptedSecret,
      updatedAt: row.updatedAt,
    };
  }

  async getPublicSettings(reqCtx?: RequestUrlContext): Promise<InstanceMailSettingsResponse> {
    const config = await this.resolveConfig();
    const resolvedBaseUrl = await this.urlResolver.resolveBaseUrl(
      reqCtx,
      config.origin === 'database' ? config.appWebUrl : null,
    );

    return {
      driver: config.driver,
      origin: config.origin,
      isLockedByEnv: config.isLockedByEnv,
      appWebUrl: config.appWebUrl,
      resolvedBaseUrl,
      fromName: config.fromName,
      fromEmail: config.fromEmail,
      replyTo: config.replyTo,
      smtpHost: config.smtpHost,
      smtpPort: config.smtpPort,
      smtpSecure: config.smtpSecure,
      smtpUser: config.smtpUser,
      hasSecret: Boolean(config.secret && config.secret.length > 0),
      secretHint: buildSecretHint(config.secret),
      updatedAt: config.updatedAt ? config.updatedAt.toISOString() : null,
    };
  }

  async updateSettings(
    actorUserId: string,
    dto: UpdateInstanceMailSettingsDto,
    reqCtx?: RequestUrlContext,
  ): Promise<InstanceMailSettingsResponse> {
    if (this.isLockedByEnv()) {
      throw new ForbiddenException(
        'Mail settings are locked by environment variables (MAIL_LOCK_ENV=true) and cannot be modified via API.',
      );
    }

    const appWebUrl =
      dto.appWebUrl && dto.appWebUrl.trim().length > 0
        ? assertSafeHttpUrl(dto.appWebUrl, 'appWebUrl')?.replace(/\/+$/, '') ?? null
        : null;

    const replyTo = dto.replyTo && dto.replyTo.trim().length > 0 ? dto.replyTo.trim() : null;
    if (replyTo && !isSimpleEmail(replyTo)) {
      throw new BadRequestException('replyTo must be a valid email address');
    }

    const existing = await this.prisma.instanceMailSettings.findFirst({
      orderBy: { updatedAt: 'desc' },
    });

    const newSecretRaw = dto.secret?.trim() ?? '';
    const secretUpdated = newSecretRaw.length > 0;
    const encryptedSecret = secretUpdated
      ? encryptSecret(newSecretRaw)
      : (existing?.encryptedSecret ?? null);

    if (dto.driver === 'resend' && !encryptedSecret) {
      throw new BadRequestException(
        'Resend API Key is required when driver is set to "resend".',
      );
    }

    const smtpHost = dto.smtpHost?.trim() || null;
    const smtpPort = dto.smtpPort ?? null;
    const smtpSecure = Boolean(dto.smtpSecure);
    const smtpUser = dto.smtpUser?.trim() || null;

    if (dto.driver === 'smtp') {
      if (!smtpHost) {
        throw new BadRequestException('SMTP host is required when driver is set to "smtp".');
      }
      if (!smtpPort || smtpPort < 1 || smtpPort > 65535) {
        throw new BadRequestException(
          'Valid SMTP port (1-65535) is required when driver is set to "smtp".',
        );
      }
    }

    const data = {
      driver: dto.driver,
      appWebUrl,
      fromName: dto.fromName.trim(),
      fromEmail: dto.fromEmail.trim().toLowerCase(),
      replyTo,
      smtpHost,
      smtpPort,
      smtpSecure,
      smtpUser,
      encryptedSecret,
      updatedByUserId: actorUserId,
    };

    const saved = existing
      ? await this.prisma.instanceMailSettings.update({
          where: { id: existing.id },
          data,
        })
      : await this.prisma.instanceMailSettings.create({ data });

    await this.prisma.auditLog.create({
      data: {
        actorUserId,
        action: 'INSTANCE_MAIL_SETTINGS_UPDATED',
        targetType: 'InstanceMailSettings',
        targetId: saved.id,
        metadata: {
          driver: saved.driver,
          fromEmail: saved.fromEmail,
          appWebUrl: saved.appWebUrl,
          secretUpdated,
        },
      },
    });

    return this.getPublicSettings(reqCtx);
  }
}
