import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { EngineCadence } from '@ementaris/types';
import { PrismaService } from '../prisma/prisma.service';
import { isTestRuntime } from '../common/runtime-config';
import { computeNextRunAt } from './engine-presets';
import { PautaPipelineService } from './pauta-pipeline.service';

export const EDITORIAL_ENGINE_RUN_JOB_TYPE = 'editorial.engine.run';

export interface EditorialEngineRunJobPayload {
  engineId: string;
  actorUserId: string;
  runId: string;
  isInitialTest?: boolean;
  trigger?: string;
  topic?: string;
  maxPautas?: number;
}

@Injectable()
export class EditorialWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EditorialWorkerService.name);
  private jobPollTimer: ReturnType<typeof setInterval> | null = null;
  private cronTimer: ReturnType<typeof setInterval> | null = null;
  private processing = false;

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PautaPipelineService) private readonly pautaPipeline: PautaPipelineService,
  ) {}

  onModuleInit(): void {
    if (isTestRuntime()) return;

    this.jobPollTimer = setInterval(() => {
      void this.processNextJob();
    }, 2000);
    this.jobPollTimer.unref?.();

    this.cronTimer = setInterval(() => {
      void this.enqueueDueScheduledEngines();
    }, 60_000);
    this.cronTimer.unref?.();

    this.logger.log(
      'EditorialWorkerService iniciado (fila BackgroundJob 2s + agendador CRON de cadência 60s).',
    );
  }

  onModuleDestroy(): void {
    if (this.jobPollTimer) {
      clearInterval(this.jobPollTimer);
      this.jobPollTimer = null;
    }
    if (this.cronTimer) {
      clearInterval(this.cronTimer);
      this.cronTimer = null;
    }
  }

  async enqueueEngineRun(params: {
    engineId: string;
    actorUserId: string;
    isInitialTest?: boolean;
    trigger?: string;
    topic?: string;
    maxPautas?: number;
  }): Promise<{ queued: true; jobId: string; runId: string }> {
    const runId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const trigger = params.trigger ?? (params.isInitialTest ? 'initial_test' : 'manual');
    // Cria a engine_run (status 'running') imediatamente; lança 409 se já houver execução em andamento.
    await this.pautaPipeline.registerQueuedRun({
      engineId: params.engineId,
      runId,
      actorUserId: params.actorUserId,
      trigger,
      topic: params.topic?.trim() || undefined,
    });
    const payload: EditorialEngineRunJobPayload = {
      engineId: params.engineId,
      actorUserId: params.actorUserId,
      runId,
      isInitialTest: Boolean(params.isInitialTest),
      trigger,
      topic: params.topic?.trim() || undefined,
      maxPautas: params.maxPautas,
    };

    const job = await this.prisma.backgroundJob.create({
      data: {
        type: EDITORIAL_ENGINE_RUN_JOB_TYPE,
        payload: payload as unknown as Prisma.InputJsonValue,
        status: 'pending',
        attempts: 0,
        maxAttempts: 3,
        nextRunAt: new Date(),
      },
    });

    await this.prisma.editorialEngine.update({
      where: { id: params.engineId },
      data: {
        status: params.isInitialTest ? 'RUNNING_INITIAL_TEST' : 'RUNNING',
      },
    });

    return { queued: true, jobId: job.id, runId };
  }

  /**
   * CRON/Cadence Scheduler: finds all ACTIVE scheduled engines whose nextRunAt <= now
   * and enqueues a BackgroundJob for each, advancing nextRunAt immediately.
   */
  async enqueueDueScheduledEngines(now = new Date()): Promise<number> {
    const dueEngines = await this.prisma.editorialEngine.findMany({
      where: {
        status: 'ACTIVE',
        cadence: { in: ['WEEKLY', 'BIWEEKLY', 'MONTHLY'] },
        nextRunAt: { lte: now },
      },
      select: {
        id: true,
        name: true,
        ownerUserId: true,
        cadence: true,
      },
      take: 20,
    });

    let enqueued = 0;
    for (const eng of dueEngines) {
      const next = computeNextRunAt((eng.cadence as EngineCadence) || 'WEEKLY', now);
      // Advance nextRunAt first to prevent duplicate triggers
      await this.prisma.editorialEngine.update({
        where: { id: eng.id },
        data: { nextRunAt: next },
      });
      try {
        await this.enqueueEngineRun({
          engineId: eng.id,
          actorUserId: eng.ownerUserId,
          isInitialTest: false,
          trigger: 'cron',
          maxPautas: 5,
        });
        enqueued += 1;
      } catch (err) {
        this.logger.warn(
          `[CRON] Motor "${eng.name}" não enfileirado: ${err instanceof Error ? err.message : String(err)}`,
        );
        continue;
      }
      this.logger.log(
        `[CRON] Motor "${eng.name}" (${eng.cadence}) agendado para coleta em background. Próxima execução: ${next?.toISOString() ?? 'N/A'}.`,
      );
    }

    return enqueued;
  }

  /**
   * Claims and processes the next pending editorial.engine.run job from background_jobs.
   */
  async processNextJob(): Promise<boolean> {
    if (this.processing) return false;
    this.processing = true;

    try {
      const candidate = await this.prisma.backgroundJob.findFirst({
        where: {
          type: EDITORIAL_ENGINE_RUN_JOB_TYPE,
          status: 'pending',
          nextRunAt: { lte: new Date() },
        },
        orderBy: { nextRunAt: 'asc' },
      });
      if (!candidate) return false;

      const claimed = await this.prisma.backgroundJob.updateMany({
        where: { id: candidate.id, status: 'pending' },
        data: {
          status: 'processing',
          lockedAt: new Date(),
          attempts: { increment: 1 },
        },
      });
      if (claimed.count === 0) return false;

      const payload = candidate.payload as unknown as EditorialEngineRunJobPayload;
      try {
        await this.pautaPipeline.runEnginePipeline(payload.engineId, payload.actorUserId, {
          runId: payload.runId,
          trigger: payload.trigger,
          isInitialTest: payload.isInitialTest,
          topic: payload.topic,
          maxPautas: payload.maxPautas,
        });

        await this.prisma.backgroundJob.update({
          where: { id: candidate.id },
          data: {
            status: 'completed',
            completedAt: new Date(),
            lastError: null,
          },
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erro desconhecido no worker editorial';
        const attempts = candidate.attempts + 1;
        const exhausted = attempts >= candidate.maxAttempts;

        await this.prisma.backgroundJob.update({
          where: { id: candidate.id },
          data: {
            status: exhausted ? 'failed' : 'pending',
            lastError: message,
            nextRunAt: exhausted ? candidate.nextRunAt : new Date(Date.now() + 15_000 * attempts),
          },
        });

        if (exhausted) {
          await this.prisma.editorialEngine
            .update({
              where: { id: payload.engineId },
              data: { status: 'ACTIVE' },
            })
            .catch(() => undefined);
        }

        this.logger.error(`Job ${candidate.id} (engine=${payload.engineId}) falhou: ${message}`);
      }

      return true;
    } finally {
      this.processing = false;
    }
  }
}
