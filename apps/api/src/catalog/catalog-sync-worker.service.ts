import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { MecSyncJobStatusResponse } from '@ementaris/types';
import { isTestRuntime } from '../common/runtime-config';
import { PrismaService } from '../prisma/prisma.service';
import { MecSyncService } from './mec-sync.service';

export const MEC_SYNC_JOB_TYPE = 'catalog.sync_mec';
const POLL_INTERVAL_MS = 10_000;

export interface MecSyncJobPayload {
  requestedByUserId: string;
  forceDownload?: boolean;
  inepYear?: string;
  result?: Record<string, unknown>;
}

@Injectable()
export class CatalogSyncWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CatalogSyncWorkerService.name);
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private isProcessing = false;

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(MecSyncService) private readonly mecSyncService: MecSyncService,
  ) {}

  onModuleInit(): void {
    if (isTestRuntime()) return;

    // Auto-bootstrap official e-MEC catalog on startup if empty
    void this.mecSyncService.bootstrapFromBundledSnapshot().catch((err) => {
      this.logger.error(`Erro no auto-bootstrap do catálogo e-MEC: ${err instanceof Error ? err.message : String(err)}`);
    });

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

  async enqueueSyncJob(
    actorUserId: string,
    options: { forceDownload?: boolean; inepYear?: string } = {},
  ): Promise<{ jobId: string; status: string; alreadyRunning: boolean }> {
    const existing = await this.prisma.backgroundJob.findFirst({
      where: {
        type: MEC_SYNC_JOB_TYPE,
        status: { in: ['pending', 'processing'] },
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, status: true },
    });

    if (existing) {
      return {
        jobId: existing.id,
        status: existing.status,
        alreadyRunning: true,
      };
    }

    const payload: MecSyncJobPayload = {
      requestedByUserId: actorUserId,
      forceDownload: Boolean(options.forceDownload),
      ...(options.inepYear ? { inepYear: options.inepYear } : {}),
    };

    const job = await this.prisma.backgroundJob.create({
      data: {
        type: MEC_SYNC_JOB_TYPE,
        payload: payload as unknown as Prisma.InputJsonValue,
        status: 'pending',
        attempts: 0,
        maxAttempts: 2,
        nextRunAt: new Date(),
      },
      select: { id: true, status: true },
    });

    await this.prisma.auditLog.create({
      data: {
        actorUserId,
        action: 'catalog.sync_mec.enqueued',
        targetType: 'background_job',
        targetId: job.id,
        metadata: payload as unknown as Prisma.InputJsonValue,
      },
    });

    if (!isTestRuntime()) {
      setImmediate(() => {
        void this.processPendingJobs();
      });
    }

    return {
      jobId: job.id,
      status: job.status,
      alreadyRunning: false,
    };
  }

  async getSyncStatus(): Promise<MecSyncJobStatusResponse> {
    const [totalMecUniversities, totalMecCourses, recentJobs] = await Promise.all([
      this.prisma.organization.count({
        where: { mecIesCode: { not: null }, isDemo: false },
      }),
      this.prisma.academicProgram.count({
        where: { mecCourseCode: { not: null } },
      }),
      this.prisma.backgroundJob.findMany({
        where: { type: MEC_SYNC_JOB_TYPE },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ]);

    return {
      totalMecUniversities,
      totalMecCourses,
      recentJobs: recentJobs.map((j) => ({
        id: j.id,
        status: j.status,
        attempts: j.attempts,
        lastError: j.lastError,
        createdAt: j.createdAt.toISOString(),
        completedAt: j.completedAt ? j.completedAt.toISOString() : null,
        payload: (j.payload && typeof j.payload === 'object'
          ? (j.payload as Record<string, unknown>)
          : {}),
      })),
    };
  }

  async processPendingJobs(): Promise<number> {
    if (this.isProcessing) return 0;
    this.isProcessing = true;
    let processed = 0;

    try {
      const dueJob = await this.prisma.backgroundJob.findFirst({
        where: {
          type: MEC_SYNC_JOB_TYPE,
          status: 'pending',
          nextRunAt: { lte: new Date() },
        },
        orderBy: { nextRunAt: 'asc' },
      });

      if (!dueJob) return 0;

      const claimed = await this.prisma.backgroundJob.updateMany({
        where: { id: dueJob.id, status: 'pending' },
        data: { status: 'processing', lockedAt: new Date() },
      });
      if (claimed.count === 0) return 0;

      processed = 1;
      const payload = (dueJob.payload ?? {}) as unknown as MecSyncJobPayload;
      const nextAttempt = dueJob.attempts + 1;

      try {
        const summary = await this.mecSyncService.syncCatalog({
          forceDownload: payload.forceDownload,
          inepYear: payload.inepYear,
        });

        const updatedPayload = {
          ...payload,
          result: summary,
        };

        await this.prisma.backgroundJob.update({
          where: { id: dueJob.id },
          data: {
            status: 'completed',
            attempts: nextAttempt,
            payload: updatedPayload as unknown as Prisma.InputJsonValue,
            completedAt: new Date(),
            lockedAt: null,
            lastError: null,
          },
        });

        await this.prisma.auditLog.create({
          data: {
            actorUserId: payload.requestedByUserId || null,
            action: 'catalog.sync_mec.completed',
            targetType: 'background_job',
            targetId: dueJob.id,
            metadata: summary as unknown as Prisma.InputJsonValue,
          },
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'MEC catalog sync failed';
        this.logger.error(`MEC sync job ${dueJob.id} failed: ${message}`);

        await this.prisma.backgroundJob.update({
          where: { id: dueJob.id },
          data: {
            status: nextAttempt >= dueJob.maxAttempts ? 'failed' : 'pending',
            attempts: nextAttempt,
            nextRunAt: new Date(Date.now() + 60_000),
            lockedAt: null,
            lastError: message.slice(0, 1000),
          },
        });

        await this.prisma.auditLog.create({
          data: {
            actorUserId: payload.requestedByUserId || null,
            action: 'catalog.sync_mec.failed',
            targetType: 'background_job',
            targetId: dueJob.id,
            metadata: { error: message.slice(0, 1000), attempt: nextAttempt } as Prisma.InputJsonValue,
          },
        });
      }
    } finally {
      this.isProcessing = false;
    }

    return processed;
  }
}

