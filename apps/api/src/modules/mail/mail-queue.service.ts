import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { isTestRuntime } from '../../common/runtime-config';
import { PrismaService } from '../../prisma/prisma.service';
import { ConsoleMailAdapter } from './adapters/console.adapter';
import { DisabledMailAdapter } from './adapters/disabled.adapter';
import { ResendMailAdapter } from './adapters/resend.adapter';
import { SmtpMailAdapter } from './adapters/smtp.adapter';
import { MailSettingsService } from './mail-settings.service';
import {
  MailPermanentError,
  type MailAdapter,
  type MailMessage,
  type MailSendResult,
  type MailTemplateId,
  type ResolvedMailConfig,
} from './mail.types';

export interface MailJobPayload {
  templateId: MailTemplateId;
  to: string;
  subject: string;
  html: string;
  text: string;
  actionUrls?: string[];
  organizationId?: string | null;
}

const RETRY_BACKOFF_MS = [10_000, 60_000, 300_000] as const;
const POLL_INTERVAL_MS = 3_000;
const MAIL_JOB_TYPE = 'mail.send';

@Injectable()
export class MailQueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MailQueueService.name);
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private isPolling = false;

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(MailSettingsService) private readonly settingsService: MailSettingsService,
  ) {}

  onModuleInit(): void {
    if (isTestRuntime()) {
      return;
    }
    this.pollTimer = setInterval(() => {
      void this.processPendingJobs();
    }, POLL_INTERVAL_MS);
    this.pollTimer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  buildAdapter(config: ResolvedMailConfig): MailAdapter {
    switch (config.driver) {
      case 'resend':
        return new ResendMailAdapter(config.secret ?? '');
      case 'smtp':
        return new SmtpMailAdapter({
          host: config.smtpHost ?? '',
          port: config.smtpPort ?? 587,
          secure: config.smtpSecure,
          user: config.smtpUser,
          pass: config.secret,
        });
      case 'disabled':
        return new DisabledMailAdapter();
      case 'console':
      default:
        return new ConsoleMailAdapter();
    }
  }

  formatFromHeader(config: ResolvedMailConfig): string {
    const cleanName = config.fromName.replace(/[\r\n"]/g, '').trim();
    const cleanEmail = config.fromEmail.replace(/[\r\n<>]/g, '').trim();
    return cleanName ? `${cleanName} <${cleanEmail}>` : cleanEmail;
  }

  async enqueueMailJob(payload: MailJobPayload): Promise<{ jobId: string }> {
    const job = await this.prisma.backgroundJob.create({
      data: {
        type: MAIL_JOB_TYPE,
        payload: payload as unknown as Prisma.InputJsonValue,
        status: 'pending',
        attempts: 0,
        maxAttempts: RETRY_BACKOFF_MS.length,
        nextRunAt: new Date(),
      },
      select: { id: true },
    });

    if (!isTestRuntime()) {
      setImmediate(() => {
        void this.processPendingJobs();
      });
    }

    return { jobId: job.id };
  }

  async sendDirect(
    payload: MailJobPayload,
    jobId: string,
    adapterOverride?: MailAdapter,
  ): Promise<{ result: MailSendResult; config: ResolvedMailConfig }> {
    const config = await this.settingsService.resolveConfig();
    const adapter = adapterOverride ?? this.buildAdapter(config);
    const message: MailMessage = {
      jobId,
      templateId: payload.templateId,
      to: payload.to,
      from: this.formatFromHeader(config),
      ...(config.replyTo ? { replyTo: config.replyTo } : {}),
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
      actionUrls: payload.actionUrls,
      environment: process.env.NODE_ENV || 'development',
    };

    const startedAt = Date.now();
    try {
      const result = await adapter.send(message);
      await this.recordIntegrationLog({
        organizationId: payload.organizationId ?? null,
        query: `mail:${payload.templateId}:${payload.to}`,
        status: result.skipped ? 'disabled' : 'sent',
        httpStatus: 200,
        durationMs: Date.now() - startedAt,
        resultCount: result.skipped ? 0 : 1,
        errorMessage: null,
      });
      return { result, config };
    } catch (err) {
      const statusCode =
        err && typeof err === 'object' && 'statusCode' in err
          ? Number((err as { statusCode?: number }).statusCode) || null
          : null;
      const isPermanent = err instanceof MailPermanentError;
      await this.recordIntegrationLog({
        organizationId: payload.organizationId ?? null,
        query: `mail:${payload.templateId}:${payload.to}`,
        status: isPermanent ? 'permanent_error' : 'transient_error',
        httpStatus: statusCode,
        durationMs: Date.now() - startedAt,
        resultCount: 0,
        errorMessage: err instanceof Error ? err.message.slice(0, 1000) : 'Unknown mail error',
      });
      throw err;
    }
  }

  async processJobById(jobId: string, adapterOverride?: MailAdapter): Promise<boolean> {
    const job = await this.prisma.backgroundJob.findUnique({ where: { id: jobId } });
    if (!job || job.status !== 'pending') {
      return false;
    }
    const claimed = await this.prisma.backgroundJob.updateMany({
      where: { id: job.id, status: 'pending' },
      data: { status: 'processing', lockedAt: new Date() },
    });
    if (claimed.count === 0) {
      return false;
    }
    await this.executeClaimedJob(job, adapterOverride);
    return true;
  }

  private async executeClaimedJob(
    job: { id: string; payload: unknown; attempts: number; maxAttempts: number },
    adapterOverride?: MailAdapter,
  ): Promise<void> {
    const payload = job.payload as unknown as MailJobPayload;
    const nextAttempt = job.attempts + 1;

    try {
      await this.sendDirect(payload, job.id, adapterOverride);
      await this.prisma.backgroundJob.update({
        where: { id: job.id },
        data: {
          status: 'completed',
          attempts: nextAttempt,
          completedAt: new Date(),
          lockedAt: null,
          lastError: null,
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Mail delivery failed';
      const isPermanent = err instanceof MailPermanentError;

      if (isPermanent || nextAttempt >= job.maxAttempts) {
        await this.prisma.backgroundJob.update({
          where: { id: job.id },
          data: {
            status: isPermanent ? 'dead_letter' : 'failed',
            attempts: nextAttempt,
            lockedAt: null,
            lastError: message.slice(0, 1000),
          },
        });
        this.logger.warn(
          `Mail job ${job.id} (${payload.templateId}) stopped (${isPermanent ? 'permanent' : 'max_attempts'}): ${message}`,
        );
      } else {
        const delayMs = RETRY_BACKOFF_MS[nextAttempt - 1] ?? 300_000;
        await this.prisma.backgroundJob.update({
          where: { id: job.id },
          data: {
            status: 'pending',
            attempts: nextAttempt,
            nextRunAt: new Date(Date.now() + delayMs),
            lockedAt: null,
            lastError: message.slice(0, 1000),
          },
        });
        this.logger.warn(
          `Mail job ${job.id} (${payload.templateId}) attempt ${nextAttempt} failed transiently; retry scheduled in ${delayMs / 1000}s`,
        );
      }
    }
  }

  async processPendingJobs(batchSize = 10, adapterOverride?: MailAdapter): Promise<number> {
    if (this.isPolling) return 0;
    this.isPolling = true;
    let processed = 0;

    try {
      const dueJobs = await this.prisma.backgroundJob.findMany({
        where: {
          type: MAIL_JOB_TYPE,
          status: 'pending',
          nextRunAt: { lte: new Date() },
        },
        orderBy: { nextRunAt: 'asc' },
        take: batchSize,
      });

      for (const job of dueJobs) {
        const claimed = await this.prisma.backgroundJob.updateMany({
          where: { id: job.id, status: 'pending' },
          data: { status: 'processing', lockedAt: new Date() },
        });
        if (claimed.count === 0) {
          continue;
        }

        processed += 1;
        await this.executeClaimedJob(job, adapterOverride);
      }
    } finally {
      this.isPolling = false;
    }

    return processed;
  }

  async recordIntegrationLog(input: {
    organizationId: string | null;
    query: string;
    status: string;
    httpStatus: number | null;
    durationMs: number;
    resultCount: number;
    errorMessage: string | null;
  }): Promise<void> {
    try {
      await this.prisma.integrationLog.create({
        data: {
          sourceId: null,
          organizationId: input.organizationId,
          query: input.query.slice(0, 500),
          status: input.status,
          httpStatus: input.httpStatus,
          durationMs: input.durationMs,
          resultCount: input.resultCount,
          errorMessage: input.errorMessage,
        },
      });
    } catch (err) {
      this.logger.error(
        `Failed to write mail integration log: ${err instanceof Error ? err.message : 'unknown'}`,
      );
    }
  }
}
