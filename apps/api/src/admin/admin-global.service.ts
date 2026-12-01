import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { generateOpaqueToken, hashToken } from '../common/crypto.util';
import { CatalogSyncWorkerService } from '../catalog/catalog-sync-worker.service';
import { getAiConfig, isTestRuntime } from '../common/runtime-config';
import { encryptSecret, buildSecretHint } from '../modules/mail/mail-crypto.util';
import { SourceConnectorRegistry } from '../connectors/source-connector.registry';
import { EditorialService } from '../editorial/editorial.service';
import { EditorialWorkerService } from '../editorial/editorial-worker.service';
import { PautaPipelineService } from '../editorial/pauta-pipeline.service';
import { MailService } from '../modules/mail/mail.service';
import type { RequestUrlContext } from '../modules/mail/mail.types';
import { PrismaService } from '../prisma/prisma.service';
import type {
  AdminAssignSponsoredQuotaDto,
  AdminCreateEngineDto,
  AdminCreateFederatedInstanceDto,
  AdminModerateUnitDto,
  AdminReviewCollaboratorAppDto,
  AdminReviewCommunityEngineDto,
  AdminReviewSourceRequestDto,
  AdminReviewUniversityClaimDto,
  AdminRevokeCertificateDto,
  AdminRevokeFederatedInstanceDto,
  AdminRunEngineDto,
  AdminUpdateAiLimitsDto,
  AdminUpdateBlockedDomainsDto,
  AdminUpdateCloudPlansDto,
  AdminUpdateEngineDto,
  AdminUpdateSourceDto,
  AdminUpdateUserRoleDto,
  AdminUpdateUserStatusDto,
} from './admin.dto';

export interface AdminActionMeta {
  actorUserId: string;
  ipAddress?: string | null;
  requestContext?: RequestUrlContext;
}

const DEFAULT_MRAC_CRITERIA = {
  rigor: 0.25,
  evidence: 0.25,
  clarity: 0.2,
  curriculumAlignment: 0.15,
  originality: 0.15,
};

const MODEL_USD_PER_1M_TOKENS: Record<string, { input: number; output: number }> = {
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'gpt-4o': { input: 2.5, output: 10.0 },
  'gemini-2.0-flash': { input: 0.1, output: 0.4 },
  'gemini-2.5-pro': { input: 1.25, output: 5.0 },
  'claude-3-5-sonnet': { input: 3.0, output: 15.0 },
  'editorial-engine-v2': { input: 0.08, output: 0.24 },
  'mrac-evaluator-v1': { input: 0.05, output: 0.15 },
};

@Injectable()
export class AdminGlobalService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(EditorialService) private readonly editorialService: EditorialService,
    @Inject(MailService) private readonly mailService: MailService,
    @Inject(SourceConnectorRegistry) private readonly connectorRegistry: SourceConnectorRegistry,
    @Inject(CatalogSyncWorkerService) private readonly catalogSyncWorker: CatalogSyncWorkerService,
    @Inject(PautaPipelineService) private readonly pautaPipeline: PautaPipelineService,
    @Inject(EditorialWorkerService) private readonly editorialWorker: EditorialWorkerService,
  ) {}

  private async ensureGovernanceSettings() {
    return this.prisma.governanceSettings.upsert({
      where: { id: 'singleton' },
      update: {},
      create: {
        id: 'singleton',
        syncEnabled: false,
        lgpdAnonymizeUsers: true,
        monthlyTokenLimit: 1_000_000,
        dailyCostLimitUsd: 25.0,
        defaultSynthesisModel: 'editorial-engine-v2',
        defaultMracModel: 'mrac-evaluator-v1',
        freeMonthlyExecutions: 20,
        cloudMonthlyExecutions: 500,
        blockedDomains: [],
        mracDefaultCriteria: DEFAULT_MRAC_CRITERIA,
      },
    });
  }

  private async recordAudit(params: {
    meta: AdminActionMeta;
    action: string;
    targetType: string;
    targetId: string;
    organizationId?: string | null;
    beforeSnapshot?: Prisma.InputJsonValue | null;
    afterSnapshot?: Prisma.InputJsonValue | null;
    metadata?: Prisma.InputJsonValue | null;
  }) {
    return this.prisma.auditLog.create({
      data: {
        actorUserId: params.meta.actorUserId,
        organizationId: params.organizationId ?? null,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId,
        beforeSnapshot: params.beforeSnapshot ?? undefined,
        afterSnapshot: params.afterSnapshot ?? undefined,
        ipAddress: params.meta.ipAddress?.slice(0, 64) ?? null,
        metadata: params.metadata ?? undefined,
      },
    });
  }

  private computeCertificateHash(userId: string, approvedCount: number): string {
    return createHash('sha256')
      .update(`ementaris-cert:${userId}:${approvedCount}`)
      .digest('hex')
      .slice(0, 20)
      .toUpperCase();
  }

  private estimateCostUsd(model: string, totalTokens: number): {
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
  } {
    const inputTokens = Math.round(totalTokens * 0.65);
    const outputTokens = Math.max(0, totalTokens - inputTokens);
    const pricing = MODEL_USD_PER_1M_TOKENS[model] ?? { input: 0.15, output: 0.6 };
    const estimatedCostUsd = Number(
      ((inputTokens / 1_000_000) * pricing.input + (outputTokens / 1_000_000) * pricing.output).toFixed(4),
    );
    return { inputTokens, outputTokens, estimatedCostUsd };
  }

  // =========================================================================
  // PÁGINA 1 — VISÃO GERAL & OBSERVABILIDADE
  // =========================================================================

  async getOverview(days = 30) {
    const windowDays = days === 7 ? 7 : 30;
    const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);
    const settings = await this.ensureGovernanceSettings();

    const [
      publishedUnits,
      draftUnits,
      rejectedUnits,
      suspendedUnits,
      totalEngines,
      officialHubEngines,
      communityEngines,
      federatedCount,
      usersByPerspective,
      approvedCollaborators,
      univAdminsCount,
      totalOrgs,
      totalPrograms,
      windowUnits,
      jobStats,
      sources,
      recentIntegrationLogs,
    ] = await Promise.all([
      this.prisma.studyUnit.count({ where: { status: 'APPROVED_PUBLISHED' } }),
      this.prisma.studyUnit.count({ where: { status: 'DRAFT_PENDING_CURATION' } }),
      this.prisma.studyUnit.count({ where: { status: 'REJECTED' } }),
      this.prisma.studyUnit.count({ where: { status: 'SUSPENDED' } }),
      this.prisma.editorialEngine.count(),
      this.prisma.editorialEngine.count({ where: { isOfficialHub: true } }),
      this.prisma.editorialEngine.count({ where: { visibility: 'COMMUNITY_APPROVED' } }),
      this.prisma.federatedInstance.count({ where: { status: 'ACTIVE' } }),
      this.prisma.userProfile.groupBy({
        by: ['perspective'],
        _count: { userId: true },
        where: { user: { isDemo: false } },
      }),
      this.prisma.user.count({ where: { isDemo: false, collaboratorStatus: 'APPROVED' } }),
      this.prisma.organizationMembership.count({
        where: { role: 'ADMIN', status: 'ACTIVE', organization: { isDemo: false } },
      }),
      this.prisma.organization.count({ where: { isDemo: false } }),
      this.prisma.academicProgram.count({ where: { organization: { isDemo: false } } }),
      this.prisma.studyUnit.findMany({
        where: { createdAt: { gte: since } },
        select: { modelUsed: true, tokensConsumed: true, status: true, mracScore: true },
      }),
      this.prisma.backgroundJob.groupBy({
        by: ['status'],
        _count: { id: true },
      }),
      this.prisma.source.findMany({
        orderBy: { name: 'asc' },
        select: { id: true, slug: true, name: true, operationalStatus: true, category: true },
      }),
      this.prisma.integrationLog.findMany({
        where: { createdAt: { gte: since }, sourceId: { not: null } },
        select: { sourceId: true, status: true, durationMs: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 300,
      }),
    ]);

    const journeyCounts: Record<string, number> = {
      SELF_LEARNER: 0,
      STUDENT: 0,
      FACULTY: 0,
      COLLABORATOR: approvedCollaborators,
      UNIVERSITY_ADMIN: univAdminsCount,
      HUB_ADMIN: 0,
    };
    for (const row of usersByPerspective) {
      if (row.perspective in journeyCounts) {
        journeyCounts[row.perspective] = row._count.userId;
      }
    }

    // Financial & token breakdown by model
    const byModelMap = new Map<string, { model: string; totalTokens: number; units: number }>();
    let totalTokensWindow = 0;
    let mracBlockedCount = 0;

    for (const unit of windowUnits) {
      totalTokensWindow += unit.tokensConsumed;
      if (unit.status === 'REJECTED' || unit.mracScore < 0.65) {
        mracBlockedCount += 1;
      }
      const existing = byModelMap.get(unit.modelUsed) ?? {
        model: unit.modelUsed,
        totalTokens: 0,
        units: 0,
      };
      existing.totalTokens += unit.tokensConsumed;
      existing.units += 1;
      byModelMap.set(unit.modelUsed, existing);
    }

    const costByModel = Array.from(byModelMap.values()).map((entry) => {
      const calc = this.estimateCostUsd(entry.model, entry.totalTokens);
      return {
        model: entry.model,
        unitsGenerated: entry.units,
        totalTokens: entry.totalTokens,
        inputTokens: calc.inputTokens,
        outputTokens: calc.outputTokens,
        estimatedCostUsd: calc.estimatedCostUsd,
      };
    });

    const totalInputTokens = costByModel.reduce((acc, m) => acc + m.inputTokens, 0);
    const totalOutputTokens = costByModel.reduce((acc, m) => acc + m.outputTokens, 0);
    const totalEstimatedCostUsd = Number(
      costByModel.reduce((acc, m) => acc + m.estimatedCostUsd, 0).toFixed(4),
    );
    const mracRetentionRatePct =
      windowUnits.length > 0 ? Number(((mracBlockedCount / windowUnits.length) * 100).toFixed(1)) : 0;

    const queueSummary = { pending: 0, processing: 0, completed: 0, failed: 0 };
    for (const row of jobStats) {
      if (row.status === 'pending') queueSummary.pending = row._count.id;
      else if (row.status === 'processing') queueSummary.processing = row._count.id;
      else if (row.status === 'completed') queueSummary.completed = row._count.id;
      else if (row.status === 'failed') queueSummary.failed = row._count.id;
    }

    const connectorHealth = sources.map((source) => {
      const logs = recentIntegrationLogs.filter((l) => l.sourceId === source.id);
      const failures = logs.filter((l) => l.status !== 'ok' && l.status !== 'success').length;
      const avgMs =
        logs.length > 0
          ? Math.round(logs.reduce((acc, l) => acc + l.durationMs, 0) / logs.length)
          : null;
      return {
        id: source.id,
        slug: source.slug,
        name: source.name,
        category: source.category,
        operationalStatus: source.operationalStatus,
        recentRequests: logs.length,
        recentFailures: failures,
        avgLatencyMs: avgMs,
        lastCheckedAt: logs[0]?.createdAt.toISOString() ?? null,
      };
    });

    return {
      windowDays,
      kpis: {
        publishedUnits,
        draftUnits,
        rejectedUnits,
        suspendedUnits,
        engines: {
          total: totalEngines,
          officialHub: officialHubEngines,
          community: communityEngines,
          selfHostedFederated: federatedCount,
        },
        usersByJourney: journeyCounts,
        organizationsCount: totalOrgs,
        programsCount: totalPrograms,
        lastMecSyncAt: settings.lastMecSyncAt?.toISOString() ?? null,
        complementaryHoursIssued: Number((publishedUnits * 0.5).toFixed(1)),
      },
      financialHealth: {
        totalTokens: totalTokensWindow,
        inputTokens: totalInputTokens,
        outputTokens: totalOutputTokens,
        estimatedCostUsd: totalEstimatedCostUsd,
        dailyCostLimitUsd: settings.dailyCostLimitUsd,
        monthlyTokenLimit: settings.monthlyTokenLimit,
        mracRetentionRatePct,
        mracBlockedCount,
        totalEvaluatedWindow: windowUnits.length,
        byModel: costByModel,
      },
      operationalHealth: {
        backgroundJobs: queueSummary,
        connectors: connectorHealth,
      },
    };
  }

  // =========================================================================
  // PÁGINA 2 — ÁREAS DO CONHECIMENTO & MOTORES EDITORIAIS PADRÃO
  // =========================================================================

  async listAdminEngines() {
    const [areas, engines, sources] = await Promise.all([
      this.editorialService.ensureDefaultAreas(),
      this.prisma.editorialEngine.findMany({
        orderBy: [{ isOfficialHub: 'desc' }, { updatedAt: 'desc' }],
        include: {
          owner: { select: { id: true, fullName: true, email: true } },
          organization: { select: { id: true, name: true } },
          _count: { select: { studyUnits: true } },
        },
      }),
      this.prisma.source.findMany({
        orderBy: { name: 'asc' },
        select: { slug: true, name: true, operationalStatus: true },
      }),
    ]);

    const mappedEngines = engines.map((e) => ({
      id: e.id,
      slug: e.slug,
      name: e.name,
      description: e.description,
      areaSlug: e.areaSlug,
      ownerUserId: e.ownerUserId,
      ownerName: e.owner.fullName,
      ownerEmail: e.owner.email,
      organizationName: e.organization?.name ?? null,
      sourceSlugs: e.sourceSlugs,
      promptTemplate: e.promptTemplate,
      promptVersion: e.promptVersion,
      modelName: e.modelName,
      mracWeights: e.mracWeights as Record<string, number>,
      rules: e.rules as Record<string, unknown>,
      visibility: e.visibility,
      isOfficialHub: e.isOfficialHub,
      cronSchedule: e.cronSchedule,
      lastRunAt: e.lastRunAt?.toISOString() ?? null,
      tokenBudgetMonthly: e.tokenBudgetMonthly,
      tokensUsed: e.tokensUsed,
      unitsGeneratedCount: e._count.studyUnits,
      createdAt: e.createdAt.toISOString(),
      updatedAt: e.updatedAt.toISOString(),
    }));

    return {
      areas,
      sources,
      officialEngines: mappedEngines.filter((e) => e.isOfficialHub || e.visibility !== 'COMMUNITY_PENDING'),
      communityPendingQueue: mappedEngines.filter((e) => e.visibility === 'COMMUNITY_PENDING'),
    };
  }

  async createOfficialEngine(meta: AdminActionMeta, dto: AdminCreateEngineDto) {
    const slugBase = dto.name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 48);
    const slug = `${slugBase || 'motor'}-${Date.now().toString(36)}`;

    const engine = await this.prisma.editorialEngine.create({
      data: {
        slug,
        name: dto.name.trim(),
        description: dto.description.trim(),
        areaSlug: dto.areaSlug,
        ownerUserId: meta.actorUserId,
        sourceSlugs: dto.sourceSlugs,
        promptTemplate: dto.promptTemplate.trim(),
        promptVersion: dto.promptVersion?.trim() || 'mrac-prompt@1.5.0',
        modelName: dto.modelName?.trim() || 'editorial-engine-v2',
        mracWeights: (dto.mracWeights ?? DEFAULT_MRAC_CRITERIA) as Prisma.InputJsonValue,
        rules: (dto.rules ?? {}) as Prisma.InputJsonValue,
        visibility: 'COMMUNITY_APPROVED',
        isOfficialHub: dto.isOfficialHub ?? true,
        cronSchedule: dto.cronSchedule?.trim() || null,
        tokenBudgetMonthly: dto.tokenBudgetMonthly ?? 250_000,
      },
    });

    await this.recordAudit({
      meta,
      action: 'ADMIN_OFFICIAL_ENGINE_CREATED',
      targetType: 'EditorialEngine',
      targetId: engine.id,
      afterSnapshot: {
        name: engine.name,
        areaSlug: engine.areaSlug,
        isOfficialHub: engine.isOfficialHub,
        cronSchedule: engine.cronSchedule,
      },
    });

    return engine;
  }

  async updateEngine(meta: AdminActionMeta, engineId: string, dto: AdminUpdateEngineDto) {
    const existing = await this.prisma.editorialEngine.findUnique({ where: { id: engineId } });
    if (!existing) throw new NotFoundException('Motor Editorial não encontrado.');

    const updated = await this.prisma.editorialEngine.update({
      where: { id: engineId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.areaSlug !== undefined ? { areaSlug: dto.areaSlug } : {}),
        ...(dto.sourceSlugs !== undefined ? { sourceSlugs: dto.sourceSlugs } : {}),
        ...(dto.promptTemplate !== undefined ? { promptTemplate: dto.promptTemplate.trim() } : {}),
        ...(dto.promptVersion !== undefined ? { promptVersion: dto.promptVersion.trim() } : {}),
        ...(dto.modelName !== undefined ? { modelName: dto.modelName.trim() } : {}),
        ...(dto.mracWeights !== undefined
          ? { mracWeights: dto.mracWeights as Prisma.InputJsonValue }
          : {}),
        ...(dto.cronSchedule !== undefined ? { cronSchedule: dto.cronSchedule } : {}),
        ...(dto.isOfficialHub !== undefined ? { isOfficialHub: dto.isOfficialHub } : {}),
        ...(dto.tokenBudgetMonthly !== undefined
          ? { tokenBudgetMonthly: dto.tokenBudgetMonthly }
          : {}),
      },
    });

    await this.recordAudit({
      meta,
      action: 'ADMIN_ENGINE_UPDATED',
      targetType: 'EditorialEngine',
      targetId: engineId,
      beforeSnapshot: {
        name: existing.name,
        promptVersion: existing.promptVersion,
        cronSchedule: existing.cronSchedule,
        isOfficialHub: existing.isOfficialHub,
      },
      afterSnapshot: {
        name: updated.name,
        promptVersion: updated.promptVersion,
        cronSchedule: updated.cronSchedule,
        isOfficialHub: updated.isOfficialHub,
      },
    });

    return updated;
  }

  async runEngineNow(meta: AdminActionMeta, engineId: string, dto: AdminRunEngineDto) {
    const existing = await this.prisma.editorialEngine.findUnique({ where: { id: engineId } });
    if (!existing) throw new NotFoundException('Motor Editorial não encontrado.');

    const topic = dto.topic?.trim() || existing.name;
    let result: Record<string, unknown>;

    if (isTestRuntime()) {
      const pipelineRes = await this.pautaPipeline.runEnginePipeline(engineId, meta.actorUserId, {
        topic,
        maxPautas: 3,
      });
      result = {
        mode: 'sync',
        runId: pipelineRes.runId,
        collectedCount: pipelineRes.collectedCount,
        approvedCount: pipelineRes.approvedCount,
        draftsCreated: pipelineRes.draftsCreated,
      };
    } else {
      const queued = await this.editorialWorker.enqueueEngineRun({
        engineId,
        actorUserId: meta.actorUserId,
        topic,
        maxPautas: 5,
      });
      result = {
        mode: 'async_background_job',
        ...queued,
      };
    }

    await this.recordAudit({
      meta,
      action: 'ADMIN_ENGINE_MANUAL_RUN',
      targetType: 'EditorialEngine',
      targetId: engineId,
      afterSnapshot: result as Prisma.InputJsonValue,
    });

    return result;
  }

  async reviewCommunityEngine(
    meta: AdminActionMeta,
    engineId: string,
    dto: AdminReviewCommunityEngineDto,
  ) {
    const existing = await this.prisma.editorialEngine.findUnique({ where: { id: engineId } });
    if (!existing) throw new NotFoundException('Motor Editorial não encontrado.');

    const nextVisibility = dto.decision === 'APPROVE' ? 'COMMUNITY_APPROVED' : 'PRIVATE';
    const updated = await this.prisma.editorialEngine.update({
      where: { id: engineId },
      data: { visibility: nextVisibility },
    });

    await this.recordAudit({
      meta,
      action:
        dto.decision === 'APPROVE'
          ? 'ADMIN_COMMUNITY_ENGINE_HOMOLOGATED'
          : 'ADMIN_COMMUNITY_ENGINE_REJECTED',
      targetType: 'EditorialEngine',
      targetId: engineId,
      beforeSnapshot: { visibility: existing.visibility },
      afterSnapshot: { visibility: updated.visibility, note: dto.note ?? null },
      metadata: { decision: dto.decision, note: dto.note ?? null },
    });

    return updated;
  }

  // =========================================================================
  // PÁGINA 3 — CURADORIA, COLABORADORES & MODERAÇÃO DE CONTEÚDO
  // =========================================================================

  async getCurationOverview(query?: { q?: string; status?: string }) {
    const [applications, collaborators, units, revocations] = await Promise.all([
      this.prisma.collaboratorApplication.findMany({
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        include: {
          user: { select: { id: true, fullName: true, email: true, collaboratorStatus: true } },
          reviewedBy: { select: { fullName: true } },
        },
        take: 100,
      }),
      this.prisma.user.findMany({
        where: { isDemo: false, collaboratorStatus: 'APPROVED' },
        select: {
          id: true,
          fullName: true,
          email: true,
          collaboratorAreas: true,
          cloudPlanActive: true,
          cloudMonthlyQuota: true,
          lattesUrl: true,
          githubUrl: true,
          curatedStudyUnits: {
            select: { id: true, status: true, creditMinutesAwarded: true },
          },
        },
      }),
      this.prisma.studyUnit.findMany({
        where: {
          ...(query?.status ? { status: query.status as never } : {}),
          ...(query?.q
            ? {
                OR: [
                  { title: { contains: query.q, mode: 'insensitive' } },
                  { code: { contains: query.q, mode: 'insensitive' } },
                  { areaSlug: { contains: query.q, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        orderBy: { updatedAt: 'desc' },
        take: 80,
        include: {
          curatedBy: { select: { fullName: true } },
          author: { select: { fullName: true } },
        },
      }),
      this.prisma.revokedCertificate.findMany({
        orderBy: { revokedAt: 'desc' },
        take: 50,
      }),
    ]);

    const revokedSet = new Set(revocations.map((r) => r.certificateHash));

    const ranking = collaborators
      .map((c) => {
        const approvedCount = c.curatedStudyUnits.filter((u) => u.status === 'APPROVED_PUBLISHED').length;
        const rejectedCount = c.curatedStudyUnits.filter((u) => u.status === 'REJECTED').length;
        const totalReviewed = approvedCount + rejectedCount;
        const totalMinutes = c.curatedStudyUnits.reduce((acc, u) => acc + u.creditMinutesAwarded, 0);
        const hours = Number((totalMinutes / 60).toFixed(1));
        const certificateHash = this.computeCertificateHash(c.id, approvedCount);
        return {
          userId: c.id,
          fullName: c.fullName,
          email: c.email,
          areas: c.collaboratorAreas,
          cloudPlanActive: c.cloudPlanActive,
          cloudMonthlyQuota: c.cloudMonthlyQuota,
          approvedUnits: approvedCount,
          rejectedUnits: rejectedCount,
          approvalRatePct: totalReviewed > 0 ? Math.round((approvedCount / totalReviewed) * 100) : 0,
          complementaryHours: hours,
          certificateHash,
          certificateRevoked: revokedSet.has(certificateHash),
        };
      })
      .sort((a, b) => b.approvedUnits - a.approvedUnits);

    return {
      applications: applications.map((a) => ({
        id: a.id,
        userId: a.userId,
        userFullName: a.user.fullName,
        userEmail: a.user.email,
        requestedAreas: a.requestedAreas,
        academicAffiliation: a.academicAffiliation,
        institutionName: a.institutionName,
        motivation: a.motivation,
        lattesUrl: a.lattesUrl,
        githubUrl: a.githubUrl,
        linkedinUrl: a.linkedinUrl,
        orcidUrl: a.orcidUrl,
        status: a.status,
        reviewNotes: a.reviewNotes,
        reviewedByName: a.reviewedBy?.fullName ?? null,
        reviewedAt: a.reviewedAt?.toISOString() ?? null,
        createdAt: a.createdAt.toISOString(),
      })),
      collaboratorsRanking: ranking,
      units: units.map((u) => ({
        id: u.id,
        code: u.code,
        title: u.title,
        areaSlug: u.areaSlug,
        status: u.status,
        mracScore: u.mracScore,
        authorName: u.author?.fullName ?? null,
        curatedByName: u.curatedBy?.fullName ?? null,
        curationDecisionNote: u.curationDecisionNote,
        publishedAt: u.publishedAt?.toISOString() ?? null,
        updatedAt: u.updatedAt.toISOString(),
      })),
    };
  }

  async reviewCollaboratorApplication(
    meta: AdminActionMeta,
    applicationId: string,
    dto: AdminReviewCollaboratorAppDto,
  ) {
    const application = await this.prisma.collaboratorApplication.findUnique({
      where: { id: applicationId },
      include: { user: true },
    });
    if (!application) {
      throw new NotFoundException('Candidatura a Colaborador não encontrada.');
    }

    const assignedAreas =
      dto.assignedAreas && dto.assignedAreas.length > 0
        ? dto.assignedAreas
        : application.requestedAreas;

    const beforeSnapshot = {
      applicationStatus: application.status,
      collaboratorStatus: application.user.collaboratorStatus,
      collaboratorAreas: application.user.collaboratorAreas,
      cloudPlanActive: application.user.cloudPlanActive,
      cloudMonthlyQuota: application.user.cloudMonthlyQuota,
    };

    const updatedApp = await this.prisma.$transaction(async (tx) => {
      const appRow = await tx.collaboratorApplication.update({
        where: { id: applicationId },
        data: {
          status: dto.decision,
          reviewedById: meta.actorUserId,
          reviewNotes: dto.reviewNotes?.trim() || null,
          reviewedAt: new Date(),
        },
      });

      if (dto.decision === 'APPROVED') {
        await tx.user.update({
          where: { id: application.userId },
          data: {
            collaboratorStatus: 'APPROVED',
            collaboratorAreas: assignedAreas,
            ...(dto.grantCloudPlan !== undefined ? { cloudPlanActive: dto.grantCloudPlan } : {}),
            ...(dto.cloudMonthlyQuota !== undefined
              ? { cloudMonthlyQuota: dto.cloudMonthlyQuota }
              : {}),
            ...(application.lattesUrl ? { lattesUrl: application.lattesUrl } : {}),
            ...(application.githubUrl ? { githubUrl: application.githubUrl } : {}),
            ...(application.linkedinUrl ? { linkedinUrl: application.linkedinUrl } : {}),
          },
        });
      } else {
        await tx.user.update({
          where: { id: application.userId },
          data: {
            collaboratorStatus: 'REJECTED',
          },
        });
      }

      return appRow;
    });

    const afterSnapshot = {
      applicationStatus: updatedApp.status,
      collaboratorStatus: dto.decision === 'APPROVED' ? 'APPROVED' : 'REJECTED',
      collaboratorAreas: dto.decision === 'APPROVED' ? assignedAreas : application.user.collaboratorAreas,
      cloudPlanActive: dto.grantCloudPlan ?? application.user.cloudPlanActive,
      cloudMonthlyQuota: dto.cloudMonthlyQuota ?? application.user.cloudMonthlyQuota,
      reviewNotes: dto.reviewNotes?.trim() || null,
    };

    await this.recordAudit({
      meta,
      action:
        dto.decision === 'APPROVED'
          ? 'ADMIN_COLLABORATOR_APPROVED'
          : 'ADMIN_COLLABORATOR_REJECTED',
      targetType: 'CollaboratorApplication',
      targetId: applicationId,
      beforeSnapshot,
      afterSnapshot,
      metadata: { applicantUserId: application.userId, decision: dto.decision },
    });

    const mailOutcome = await this.mailService.sendCurationVolunteerUpdate({
      to: application.user.email,
      userName: application.user.fullName,
      eventType: dto.decision === 'APPROVED' ? 'application_approved' : 'application_rejected',
      areaName: assignedAreas.join(', ') || 'Geral',
      locale: application.user.locale,
      context: {
        isDemo: application.user.isDemo,
        demoSessionId: application.user.demoSessionId,
        requestContext: meta.requestContext,
      },
    });

    return {
      application: updatedApp,
      mailOutcome,
    };
  }

  async verifyCertificateHash(certificateHash: string) {
    const normalized = certificateHash.trim().toUpperCase();
    const revoked = await this.prisma.revokedCertificate.findUnique({
      where: { certificateHash: normalized },
      include: { user: { select: { fullName: true, email: true } } },
    });
    if (revoked) {
      return {
        valid: false,
        status: 'REVOKED',
        certificateHash: normalized,
        ownerName: revoked.user.fullName,
        reason: revoked.reason,
        revokedAt: revoked.revokedAt.toISOString(),
      };
    }

    const collaborators = await this.prisma.user.findMany({
      where: { isDemo: false, collaboratorStatus: 'APPROVED' },
      select: {
        id: true,
        fullName: true,
        curatedStudyUnits: { where: { status: 'APPROVED_PUBLISHED' }, select: { id: true } },
      },
    });

    for (const c of collaborators) {
      const hash = this.computeCertificateHash(c.id, c.curatedStudyUnits.length);
      if (hash === normalized) {
        return {
          valid: true,
          status: 'VALID',
          certificateHash: normalized,
          ownerName: c.fullName,
          approvedUnits: c.curatedStudyUnits.length,
          complementaryHours: Number((c.curatedStudyUnits.length * 0.5).toFixed(1)),
        };
      }
    }

    return {
      valid: false,
      status: 'NOT_FOUND',
      certificateHash: normalized,
    };
  }

  async revokeCertificateHash(meta: AdminActionMeta, dto: AdminRevokeCertificateDto) {
    const normalized = dto.certificateHash.trim().toUpperCase();
    const record = await this.prisma.revokedCertificate.upsert({
      where: { certificateHash: normalized },
      update: { reason: dto.reason.trim(), revokedById: meta.actorUserId, revokedAt: new Date() },
      create: {
        certificateHash: normalized,
        userId: dto.userId,
        reason: dto.reason.trim(),
        revokedById: meta.actorUserId,
      },
    });

    await this.recordAudit({
      meta,
      action: 'ADMIN_CERTIFICATE_REVOKED',
      targetType: 'RevokedCertificate',
      targetId: record.id,
      afterSnapshot: { certificateHash: normalized, userId: dto.userId, reason: dto.reason.trim() },
    });

    return record;
  }

  async moderateStudyUnit(meta: AdminActionMeta, unitId: string, dto: AdminModerateUnitDto) {
    const unit = await this.prisma.studyUnit.findUnique({ where: { id: unitId } });
    if (!unit) throw new NotFoundException('Unidade de Estudo não encontrada.');

    const nextStatus = dto.action === 'SUSPEND' ? 'SUSPENDED' : 'DRAFT_PENDING_CURATION';
    const updated = await this.prisma.studyUnit.update({
      where: { id: unitId },
      data: {
        status: nextStatus,
        curationDecisionNote: dto.reason.trim(),
        ...(dto.action === 'REOPEN' ? { publishedAt: null } : {}),
      },
    });

    await this.recordAudit({
      meta,
      action: dto.action === 'SUSPEND' ? 'ADMIN_STUDY_UNIT_SUSPENDED' : 'ADMIN_STUDY_UNIT_REOPENED',
      targetType: 'StudyUnit',
      targetId: unitId,
      beforeSnapshot: { status: unit.status, curationDecisionNote: unit.curationDecisionNote },
      afterSnapshot: { status: updated.status, reason: dto.reason.trim() },
      metadata: { code: unit.code, publicReason: dto.reason.trim() },
    });

    return updated;
  }

  // =========================================================================
  // PÁGINA 4 — CATÁLOGO ACADÊMICO, UNIVERSIDADES & SINCRONIZAÇÃO MEC
  // =========================================================================

  async getCatalogOverview() {
    const settings = await this.ensureGovernanceSettings();
    const [orgsCount, programsCount, claims, pendingMemberships, ppcs, sources] = await Promise.all([
      this.prisma.organization.count({ where: { isDemo: false } }),
      this.prisma.academicProgram.count({ where: { organization: { isDemo: false } } }),
      this.prisma.universityClaimRequest.findMany({
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        include: {
          user: { select: { id: true, fullName: true, email: true } },
          organization: { select: { id: true, name: true, slug: true } },
        },
        take: 50,
      }),
      this.prisma.membershipRequest.findMany({
        where: { status: 'PENDING', organization: { isDemo: false } },
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, fullName: true, email: true } },
          organization: { select: { id: true, name: true, slug: true } },
        },
        take: 50,
      }),
      this.prisma.curriculumVersion.findMany({
        where: { organization: { isDemo: false } },
        orderBy: { updatedAt: 'desc' },
        take: 40,
        include: {
          program: { select: { name: true, code: true } },
          organization: { select: { name: true } },
          _count: { select: { components: true } },
        },
      }),
      this.prisma.source.findMany({
        orderBy: { name: 'asc' },
        select: {
          id: true,
          slug: true,
          name: true,
          category: true,
          officialUrl: true,
          operationalStatus: true,
          isBuiltIn: true,
        },
      }),
    ]);

    return {
      mecSync: {
        lastSyncAt: settings.lastMecSyncAt?.toISOString() ?? null,
        lastSyncSummary: settings.lastMecSyncSummary ?? null,
        totalOrganizations: orgsCount,
        totalPrograms: programsCount,
      },
      universityClaims: claims.map((c) => ({
        id: c.id,
        kind: 'claim' as const,
        userId: c.userId,
        userFullName: c.user.fullName,
        userEmail: c.user.email,
        institutionalEmail: c.institutionalEmail,
        organizationId: c.organizationId,
        organizationName: c.organization.name,
        requestedRole: c.requestedRole,
        documentationNote: c.documentationNote,
        status: c.status,
        createdAt: c.createdAt.toISOString(),
      })),
      pendingMembershipRequests: pendingMemberships.map((m) => ({
        id: m.id,
        kind: 'membership' as const,
        userId: m.userId,
        userFullName: m.user.fullName,
        userEmail: m.user.email,
        institutionalEmail: m.user.email,
        organizationId: m.organizationId,
        organizationName: m.organization.name,
        requestedRole: m.requestedRole,
        documentationNote: m.justification,
        status: m.status,
        createdAt: m.createdAt.toISOString(),
      })),
      ppcs: ppcs.map((p) => ({
        id: p.id,
        title: p.title,
        versionCode: p.versionCode,
        effectiveYear: p.effectiveYear,
        status: p.status,
        programName: p.program.name,
        programCode: p.program.code,
        organizationName: p.organization.name,
        componentsCount: p._count.components,
        updatedAt: p.updatedAt.toISOString(),
      })),
      sources,
      sourceRequests: await this.listSourceRequests(),
      blockedDomains: settings.blockedDomains,
    };
  }

  async syncMecCatalog(meta: AdminActionMeta) {
    const queued = await this.catalogSyncWorker.enqueueSyncJob(meta.actorUserId, {
      forceDownload: false,
    });

    const summary = {
      source: 'e-MEC / INEP Oficial (BackgroundJob)',
      jobId: queued.jobId,
      status: queued.status,
      alreadyRunning: queued.alreadyRunning,
      enqueuedAt: new Date().toISOString(),
    };

    await this.recordAudit({
      meta,
      action: 'ADMIN_MEC_CATALOG_SYNCED',
      targetType: 'GovernanceSettings',
      targetId: 'singleton',
      afterSnapshot: summary,
    });

    return summary;
  }

  async reviewInstitutionalRequest(
    meta: AdminActionMeta,
    kind: 'claim' | 'membership',
    requestId: string,
    dto: AdminReviewUniversityClaimDto,
  ) {
    if (kind === 'claim') {
      const claim = await this.prisma.universityClaimRequest.findUnique({
        where: { id: requestId },
        include: { user: true, organization: true },
      });
      if (!claim) throw new NotFoundException('Solicitação institucional não encontrada.');

      const updated = await this.prisma.$transaction(async (tx) => {
        const row = await tx.universityClaimRequest.update({
          where: { id: requestId },
          data: {
            status: dto.decision,
            reviewedById: meta.actorUserId,
            reviewNotes: dto.reviewNotes?.trim() || null,
            reviewedAt: new Date(),
          },
        });
        if (dto.decision === 'APPROVED') {
          await tx.organizationMembership.upsert({
            where: {
              organizationId_userId: {
                organizationId: claim.organizationId,
                userId: claim.userId,
              },
            },
            update: { role: claim.requestedRole, status: 'ACTIVE' },
            create: {
              organizationId: claim.organizationId,
              userId: claim.userId,
              role: claim.requestedRole,
              status: 'ACTIVE',
            },
          });
        }
        return row;
      });

      await this.recordAudit({
        meta,
        action:
          dto.decision === 'APPROVED'
            ? 'ADMIN_UNIVERSITY_CLAIM_APPROVED'
            : 'ADMIN_UNIVERSITY_CLAIM_REJECTED',
        targetType: 'UniversityClaimRequest',
        targetId: requestId,
        organizationId: claim.organizationId,
        beforeSnapshot: { status: claim.status },
        afterSnapshot: { status: updated.status, requestedRole: claim.requestedRole },
      });

      return updated;
    }

    const reqRow = await this.prisma.membershipRequest.findUnique({
      where: { id: requestId },
      include: { user: true, organization: true },
    });
    if (!reqRow) throw new NotFoundException('Solicitação de vínculo não encontrada.');

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.membershipRequest.update({
        where: { id: requestId },
        data: {
          status: dto.decision,
          reviewedById: meta.actorUserId,
          reviewedAt: new Date(),
        },
      });
      if (dto.decision === 'APPROVED') {
        await tx.organizationMembership.upsert({
          where: {
            organizationId_userId: {
              organizationId: reqRow.organizationId,
              userId: reqRow.userId,
            },
          },
          update: { role: reqRow.requestedRole, status: 'ACTIVE' },
          create: {
            organizationId: reqRow.organizationId,
            userId: reqRow.userId,
            role: reqRow.requestedRole,
            status: 'ACTIVE',
          },
        });
      }
      return row;
    });

    await this.recordAudit({
      meta,
      action:
        dto.decision === 'APPROVED'
          ? 'ADMIN_MEMBERSHIP_REQUEST_APPROVED'
          : 'ADMIN_MEMBERSHIP_REQUEST_REJECTED',
      targetType: 'MembershipRequest',
      targetId: requestId,
      organizationId: reqRow.organizationId,
      beforeSnapshot: { status: reqRow.status },
      afterSnapshot: { status: updated.status, requestedRole: reqRow.requestedRole },
    });

    return updated;
  }

  async updateSourceStatus(meta: AdminActionMeta, sourceId: string, dto: AdminUpdateSourceDto) {
    const existing = await this.prisma.source.findUnique({ where: { id: sourceId } });
    if (!existing) throw new NotFoundException('Fonte não encontrada.');

    const updated = await this.prisma.source.update({
      where: { id: sourceId },
      data: { operationalStatus: dto.operationalStatus },
    });

    await this.recordAudit({
      meta,
      action: 'ADMIN_SOURCE_STATUS_UPDATED',
      targetType: 'Source',
      targetId: sourceId,
      beforeSnapshot: { operationalStatus: existing.operationalStatus },
      afterSnapshot: { operationalStatus: updated.operationalStatus },
    });

    return updated;
  }

  async updateBlockedDomains(meta: AdminActionMeta, dto: AdminUpdateBlockedDomainsDto) {
    const settings = await this.ensureGovernanceSettings();
    const cleaned = Array.from(
      new Set(
        dto.blockedDomains
          .map((d) => d.trim().toLowerCase())
          .filter((d) => d.length > 0),
      ),
    );

    const updated = await this.prisma.governanceSettings.update({
      where: { id: 'singleton' },
      data: { blockedDomains: cleaned },
    });

    await this.recordAudit({
      meta,
      action: 'ADMIN_BLOCKED_DOMAINS_UPDATED',
      targetType: 'GovernanceSettings',
      targetId: 'singleton',
      beforeSnapshot: { blockedDomains: settings.blockedDomains },
      afterSnapshot: { blockedDomains: updated.blockedDomains },
    });

    return { blockedDomains: updated.blockedDomains };
  }

  async listSourceRequests(status?: string) {
    const rows = await this.prisma.sourceRequest.findMany({
      where: status ? { status } : undefined,
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      include: {
        requestedBy: { select: { fullName: true, email: true } },
        reviewedBy: { select: { fullName: true } },
      },
      take: 100,
    });
    return rows.map((r) => ({
      id: r.id,
      requestedById: r.requestedById,
      requesterName: r.requestedBy.fullName,
      requesterEmail: r.requestedBy.email,
      name: r.name,
      officialUrl: r.officialUrl,
      sourceType: r.sourceType,
      justification: r.justification,
      status: r.status,
      reviewNotes: r.reviewNotes,
      reviewedByName: r.reviewedBy?.fullName ?? null,
      reviewedAt: r.reviewedAt?.toISOString() ?? null,
      approvedSourceId: r.approvedSourceId,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async testSourceRequestUrl(requestId: string) {
    const req = await this.prisma.sourceRequest.findUnique({ where: { id: requestId } });
    if (!req) throw new NotFoundException('Solicitação de fonte não encontrada.');
    return this.connectorRegistry.testSourceUrl(req.officialUrl);
  }

  async reviewSourceRequest(
    meta: AdminActionMeta,
    requestId: string,
    dto: AdminReviewSourceRequestDto,
  ) {
    const req = await this.prisma.sourceRequest.findUnique({
      where: { id: requestId },
      include: { requestedBy: { select: { fullName: true, email: true } } },
    });
    if (!req) throw new NotFoundException('Solicitação de fonte não encontrada.');

    let approvedSourceId: string | null = req.approvedSourceId;

    if (dto.decision === 'APPROVED') {
      const baseSlug = req.name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'custom-source';
      const uniqueSlug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;

      const category =
        req.sourceType === 'RSS_OAI'
          ? 'RSS_FEED'
          : req.sourceType === 'PUBLIC_LEGISLATION' || req.sourceType === 'OPEN_DATA'
            ? 'BRAZILIAN_PUBLIC'
            : 'INTERNATIONAL_ACADEMIC';

      const createdSource = await this.prisma.source.create({
        data: {
          slug: uniqueSlug,
          name: req.name,
          category,
          description: req.justification,
          officialUrl: req.officialUrl,
          documentationUrl: req.officialUrl,
          license: 'Acesso Aberto / Homologado pela Administração',
          authType: 'USER_AGENT',
          rateLimitPerMinute: 20,
          updateFrequency: 'Semanal',
          operationalStatus: 'ACTIVE',
          attributionPolicy: `Citar ${req.name} e link canônico oficial (${req.officialUrl}).`,
          isBuiltIn: false,
        },
      });
      approvedSourceId = createdSource.id;
    }

    const updated = await this.prisma.sourceRequest.update({
      where: { id: requestId },
      data: {
        status: dto.decision === 'APPROVED' ? 'approved' : 'rejected',
        reviewedById: meta.actorUserId,
        reviewNotes: dto.reviewNotes?.trim() || null,
        reviewedAt: new Date(),
        approvedSourceId,
      },
      include: {
        requestedBy: { select: { fullName: true, email: true } },
        reviewedBy: { select: { fullName: true } },
      },
    });

    await this.recordAudit({
      meta,
      action:
        dto.decision === 'APPROVED'
          ? 'ADMIN_SOURCE_REQUEST_APPROVED'
          : 'ADMIN_SOURCE_REQUEST_REJECTED',
      targetType: 'SourceRequest',
      targetId: updated.id,
      afterSnapshot: {
        status: updated.status,
        approvedSourceId: updated.approvedSourceId,
        reviewNotes: updated.reviewNotes,
      },
    });

    await this.mailService
      .sendSourceRequestDecided({
        to: updated.requestedBy.email,
        userName: updated.requestedBy.fullName,
        sourceName: updated.name,
        officialUrl: updated.officialUrl,
        approved: dto.decision === 'APPROVED',
        reviewNotes: updated.reviewNotes,
        context: { requestContext: meta.requestContext },
      })
      .catch(() => undefined);

    return {
      id: updated.id,
      status: updated.status,
      approvedSourceId: updated.approvedSourceId,
      reviewNotes: updated.reviewNotes,
      reviewedAt: updated.reviewedAt?.toISOString() ?? null,
    };
  }

  // =========================================================================
  // PÁGINA 5 — USUÁRIOS, PERFIS & PERMISSÕES RBAC
  // =========================================================================

  async listUsers(params: {
    q?: string;
    role?: string;
    status?: string;
    page?: number;
    pageSize?: number;
  }) {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.min(100, Math.max(5, params.pageSize ?? 20));
    const where: Prisma.UserWhereInput = { isDemo: false };

    if (params.q && params.q.trim()) {
      const q = params.q.trim();
      where.OR = [
        { fullName: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        {
          memberships: {
            some: { organization: { name: { contains: q, mode: 'insensitive' } } },
          },
        },
      ];
    }

    if (params.status === 'ativo') {
      where.isActive = true;
      where.emailVerifiedAt = { not: null };
    } else if (params.status === 'suspenso') {
      where.isActive = false;
    } else if (params.status === 'pendente_verificacao') {
      where.emailVerifiedAt = null;
    }

    if (params.role === 'superadmin') {
      where.isHubAdmin = true;
    } else if (params.role === 'colaborador') {
      where.collaboratorStatus = 'APPROVED';
    } else if (params.role === 'admin_universidade') {
      where.memberships = { some: { role: 'ADMIN', status: 'ACTIVE' } };
    } else if (params.role === 'docente') {
      where.profile = { perspective: 'FACULTY' };
    } else if (params.role === 'estudante') {
      where.profile = { perspective: 'STUDENT' };
    } else if (params.role === 'autodidata') {
      where.profile = { perspective: 'SELF_LEARNER' };
    }

    const [total, items] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          profile: true,
          memberships: {
            where: { status: 'ACTIVE' },
            include: { organization: { select: { id: true, name: true } } },
          },
        },
      }),
    ]);

    return {
      total,
      page,
      pageSize,
      items: items.map((u) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        isHubAdmin: u.isHubAdmin,
        isActive: u.isActive,
        emailVerified: Boolean(u.emailVerifiedAt),
        perspective: u.profile?.perspective ?? 'SELF_LEARNER',
        collaboratorStatus: u.collaboratorStatus,
        collaboratorAreas: u.collaboratorAreas,
        cloudPlanActive: u.cloudPlanActive,
        cloudMonthlyQuota: u.cloudMonthlyQuota,
        organizations: u.memberships.map((m) => ({
          id: m.organization.id,
          name: m.organization.name,
          role: m.role,
        })),
        createdAt: u.createdAt.toISOString(),
      })),
    };
  }

  async getUserDetail(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        profile: true,
        memberships: { include: { organization: { select: { id: true, name: true } } } },
        classMemberships: {
          include: { courseClass: { select: { id: true, code: true, name: true, term: true } } },
          take: 20,
        },
        editorialEngines: {
          select: { id: true, name: true, areaSlug: true, visibility: true, tokensUsed: true },
          take: 20,
        },
        curatedStudyUnits: {
          select: { id: true, code: true, title: true, status: true, curatedAt: true },
          orderBy: { curatedAt: 'desc' },
          take: 20,
        },
        sessions: {
          select: {
            id: true,
            userAgent: true,
            ipAddress: true,
            createdAt: true,
            expiresAt: true,
            revokedAt: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
      },
    });
    if (!user) throw new NotFoundException('Usuário não encontrado.');

    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      locale: user.locale,
      isHubAdmin: user.isHubAdmin,
      isActive: user.isActive,
      emailVerified: Boolean(user.emailVerifiedAt),
      emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
      perspective: user.profile?.perspective ?? 'SELF_LEARNER',
      collaboratorStatus: user.collaboratorStatus,
      collaboratorAreas: user.collaboratorAreas,
      cloudPlanActive: user.cloudPlanActive,
      cloudMonthlyQuota: user.cloudMonthlyQuota,
      sponsoredQuotaReason: user.sponsoredQuotaReason,
      createdAt: user.createdAt.toISOString(),
      organizations: user.memberships.map((m) => ({
        id: m.organization.id,
        name: m.organization.name,
        role: m.role,
        status: m.status,
      })),
      classes: user.classMemberships.map((cm) => ({
        id: cm.courseClass.id,
        code: cm.courseClass.code,
        name: cm.courseClass.name,
        term: cm.courseClass.term,
        role: cm.role,
      })),
      engines: user.editorialEngines,
      curationHistory: user.curatedStudyUnits.map((u) => ({
        id: u.id,
        code: u.code,
        title: u.title,
        status: u.status,
        curatedAt: u.curatedAt?.toISOString() ?? null,
      })),
      sessions: user.sessions.map((s) => ({
        id: s.id,
        userAgent: s.userAgent,
        ipAddress: s.ipAddress,
        createdAt: s.createdAt.toISOString(),
        expiresAt: s.expiresAt.toISOString(),
        revokedAt: s.revokedAt?.toISOString() ?? null,
      })),
    };
  }

  private async ensureNotLastActiveSuperadmin(targetUserId: string) {
    const otherActiveSuperadmins = await this.prisma.user.count({
      where: {
        isHubAdmin: true,
        isActive: true,
        isDemo: false,
        id: { not: targetUserId },
      },
    });
    if (otherActiveSuperadmins === 0) {
      throw new ConflictException(
        'Não é permitido rebaixar, suspender ou excluir o último Superadmin ativo da plataforma.',
      );
    }
  }

  async updateUserRole(meta: AdminActionMeta, userId: string, dto: AdminUpdateUserRoleDto) {
    const existing = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    });
    if (!existing) throw new NotFoundException('Usuário não encontrado.');

    if (existing.isHubAdmin && dto.isHubAdmin === false) {
      await this.ensureNotLastActiveSuperadmin(userId);
    }

    const beforeSnapshot = {
      isHubAdmin: existing.isHubAdmin,
      perspective: existing.profile?.perspective ?? 'SELF_LEARNER',
      collaboratorStatus: existing.collaboratorStatus,
      collaboratorAreas: existing.collaboratorAreas,
      cloudPlanActive: existing.cloudPlanActive,
    };

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          ...(dto.isHubAdmin !== undefined ? { isHubAdmin: dto.isHubAdmin } : {}),
          ...(dto.collaboratorStatus !== undefined
            ? { collaboratorStatus: dto.collaboratorStatus }
            : {}),
          ...(dto.collaboratorAreas !== undefined
            ? { collaboratorAreas: dto.collaboratorAreas }
            : {}),
          ...(dto.cloudPlanActive !== undefined ? { cloudPlanActive: dto.cloudPlanActive } : {}),
        },
      });

      if (dto.perspective !== undefined) {
        await tx.userProfile.upsert({
          where: { userId },
          update: { perspective: dto.perspective },
          create: { userId, perspective: dto.perspective, interests: [], onboardingCompleted: true },
        });
      }
    });

    const afterSnapshot = {
      isHubAdmin: dto.isHubAdmin ?? existing.isHubAdmin,
      perspective: dto.perspective ?? existing.profile?.perspective ?? 'SELF_LEARNER',
      collaboratorStatus: dto.collaboratorStatus ?? existing.collaboratorStatus,
      collaboratorAreas: dto.collaboratorAreas ?? existing.collaboratorAreas,
      cloudPlanActive: dto.cloudPlanActive ?? existing.cloudPlanActive,
    };

    await this.recordAudit({
      meta,
      action: 'ADMIN_USER_RBAC_UPDATED',
      targetType: 'User',
      targetId: userId,
      beforeSnapshot,
      afterSnapshot,
    });

    return this.getUserDetail(userId);
  }

  async updateUserStatus(meta: AdminActionMeta, userId: string, dto: AdminUpdateUserStatusDto) {
    const existing = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!existing) throw new NotFoundException('Usuário não encontrado.');

    if (existing.isHubAdmin && dto.isActive === false) {
      await this.ensureNotLastActiveSuperadmin(userId);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { isActive: dto.isActive },
      });

      if (!dto.isActive) {
        await tx.userSession.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
    });

    await this.recordAudit({
      meta,
      action: dto.isActive ? 'ADMIN_USER_REACTIVATED' : 'ADMIN_USER_SUSPENDED',
      targetType: 'User',
      targetId: userId,
      beforeSnapshot: { isActive: existing.isActive },
      afterSnapshot: { isActive: dto.isActive, reason: dto.reason?.trim() || null },
    });

    return { id: userId, isActive: dto.isActive };
  }

  async forceVerifyUserEmail(meta: AdminActionMeta, userId: string) {
    const existing = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!existing) throw new NotFoundException('Usuário não encontrado.');

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        emailVerifiedAt: new Date(),
        verificationTokenHash: null,
        verificationExpiresAt: null,
      },
    });

    await this.recordAudit({
      meta,
      action: 'ADMIN_USER_EMAIL_FORCE_VERIFIED',
      targetType: 'User',
      targetId: userId,
      beforeSnapshot: { emailVerified: Boolean(existing.emailVerifiedAt) },
      afterSnapshot: { emailVerified: true },
    });

    return { id: updated.id, emailVerified: true };
  }

  async triggerUserPasswordReset(meta: AdminActionMeta, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Usuário não encontrado.');

    const resetToken = generateOpaqueToken(24);
    const resetTokenHash = hashToken(resetToken);
    const resetExpiresAt = new Date(Date.now() + 30 * 60_000);

    await this.prisma.user.update({
      where: { id: userId },
      data: { resetTokenHash, resetExpiresAt },
    });

    const mailOutcome = await this.mailService.sendResetPassword({
      to: user.email,
      userName: user.fullName,
      token: resetToken,
      locale: user.locale,
      expiresInMinutes: 30,
      requestedAt: new Date(),
      requestIp: meta.ipAddress ?? null,
      context: {
        isDemo: user.isDemo,
        demoSessionId: user.demoSessionId,
        requestContext: meta.requestContext,
      },
    });

    await this.recordAudit({
      meta,
      action: 'ADMIN_USER_PASSWORD_RESET_SENT',
      targetType: 'User',
      targetId: userId,
      afterSnapshot: { targetEmail: user.email, queued: mailOutcome.queued },
    });

    return { sent: true, mailOutcome };
  }

  // =========================================================================
  // PÁGINA 6 — REDE FEDERADA SELF-HOSTED & PLANOS CLOUD
  // =========================================================================

  async getFederationOverview() {
    const [settings, instances, sponsoredUsers] = await Promise.all([
      this.ensureGovernanceSettings(),
      this.prisma.federatedInstance.findMany({ orderBy: { createdAt: 'desc' } }),
      this.prisma.user.findMany({
        where: {
          isDemo: false,
          OR: [{ cloudPlanActive: true }, { sponsoredQuotaReason: { not: null } }],
        },
        select: {
          id: true,
          fullName: true,
          email: true,
          cloudPlanActive: true,
          cloudMonthlyQuota: true,
          sponsoredQuotaReason: true,
        },
        orderBy: { updatedAt: 'desc' },
        take: 50,
      }),
    ]);

    return {
      settings: {
        syncEnabled: settings.syncEnabled,
        syncHubUrl: settings.syncHubUrl,
        lgpdAnonymizeUsers: settings.lgpdAnonymizeUsers,
        freeMonthlyExecutions: settings.freeMonthlyExecutions,
        cloudMonthlyExecutions: settings.cloudMonthlyExecutions,
        monthlyTokenLimit: settings.monthlyTokenLimit,
      },
      instances: instances.map((i) => ({
        id: i.id,
        name: i.name,
        organizationName: i.organizationName,
        baseUrl: i.baseUrl,
        platformVersion: i.platformVersion,
        syncMode: i.syncMode,
        status: i.status,
        sharedUnitsCount: i.sharedUnitsCount,
        lastHeartbeatAt: i.lastHeartbeatAt?.toISOString() ?? null,
        revokedReason: i.revokedReason,
        createdAt: i.createdAt.toISOString(),
      })),
      sponsoredUsers,
    };
  }

  async createFederatedInstance(meta: AdminActionMeta, dto: AdminCreateFederatedInstanceDto) {
    const rawToken = `em_fed_${generateOpaqueToken(24)}`;
    const tokenHash = hashToken(rawToken);

    const created = await this.prisma.federatedInstance.create({
      data: {
        name: dto.name.trim(),
        organizationName: dto.organizationName.trim(),
        baseUrl: dto.baseUrl.trim(),
        platformVersion: dto.platformVersion?.trim() || '0.1.0',
        syncMode: dto.syncMode ?? 'READ_ONLY',
        tokenHash,
        status: 'ACTIVE',
        lastHeartbeatAt: new Date(),
      },
    });

    await this.recordAudit({
      meta,
      action: 'ADMIN_FEDERATED_INSTANCE_CREATED',
      targetType: 'FederatedInstance',
      targetId: created.id,
      afterSnapshot: {
        name: created.name,
        organizationName: created.organizationName,
        syncMode: created.syncMode,
      },
    });

    return {
      instance: created,
      federationToken: rawToken,
    };
  }

  async revokeFederatedInstance(
    meta: AdminActionMeta,
    instanceId: string,
    dto: AdminRevokeFederatedInstanceDto,
  ) {
    const existing = await this.prisma.federatedInstance.findUnique({ where: { id: instanceId } });
    if (!existing) throw new NotFoundException('Instância federada não encontrada.');

    const updated = await this.prisma.federatedInstance.update({
      where: { id: instanceId },
      data: { status: 'REVOKED', revokedReason: dto.reason.trim() },
    });

    await this.recordAudit({
      meta,
      action: 'ADMIN_FEDERATED_INSTANCE_REVOKED',
      targetType: 'FederatedInstance',
      targetId: instanceId,
      beforeSnapshot: { status: existing.status },
      afterSnapshot: { status: updated.status, revokedReason: updated.revokedReason },
    });

    return updated;
  }

  async updateCloudPlans(meta: AdminActionMeta, dto: AdminUpdateCloudPlansDto) {
    const before = await this.ensureGovernanceSettings();
    const updated = await this.prisma.governanceSettings.update({
      where: { id: 'singleton' },
      data: {
        ...(dto.freeMonthlyExecutions !== undefined
          ? { freeMonthlyExecutions: dto.freeMonthlyExecutions }
          : {}),
        ...(dto.cloudMonthlyExecutions !== undefined
          ? { cloudMonthlyExecutions: dto.cloudMonthlyExecutions }
          : {}),
        ...(dto.monthlyTokenLimit !== undefined
          ? { monthlyTokenLimit: dto.monthlyTokenLimit }
          : {}),
        ...(dto.syncEnabled !== undefined ? { syncEnabled: dto.syncEnabled } : {}),
        ...(dto.syncHubUrl !== undefined ? { syncHubUrl: dto.syncHubUrl } : {}),
        ...(dto.lgpdAnonymizeUsers !== undefined
          ? { lgpdAnonymizeUsers: dto.lgpdAnonymizeUsers }
          : {}),
      },
    });

    await this.recordAudit({
      meta,
      action: 'ADMIN_CLOUD_PLANS_UPDATED',
      targetType: 'GovernanceSettings',
      targetId: 'singleton',
      beforeSnapshot: {
        freeMonthlyExecutions: before.freeMonthlyExecutions,
        cloudMonthlyExecutions: before.cloudMonthlyExecutions,
        monthlyTokenLimit: before.monthlyTokenLimit,
        syncEnabled: before.syncEnabled,
      },
      afterSnapshot: {
        freeMonthlyExecutions: updated.freeMonthlyExecutions,
        cloudMonthlyExecutions: updated.cloudMonthlyExecutions,
        monthlyTokenLimit: updated.monthlyTokenLimit,
        syncEnabled: updated.syncEnabled,
      },
    });

    return updated;
  }

  async assignSponsoredQuota(meta: AdminActionMeta, dto: AdminAssignSponsoredQuotaDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new NotFoundException(`Usuário com e-mail ${email} não encontrado.`);

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        cloudPlanActive: dto.cloudPlanActive,
        cloudMonthlyQuota: dto.cloudMonthlyQuota,
        sponsoredQuotaReason: dto.reason.trim(),
      },
    });

    await this.recordAudit({
      meta,
      action: 'ADMIN_SPONSORED_QUOTA_ASSIGNED',
      targetType: 'User',
      targetId: user.id,
      beforeSnapshot: {
        cloudPlanActive: user.cloudPlanActive,
        cloudMonthlyQuota: user.cloudMonthlyQuota,
      },
      afterSnapshot: {
        cloudPlanActive: updated.cloudPlanActive,
        cloudMonthlyQuota: updated.cloudMonthlyQuota,
        sponsoredQuotaReason: updated.sponsoredQuotaReason,
      },
    });

    return {
      id: updated.id,
      fullName: updated.fullName,
      email: updated.email,
      cloudPlanActive: updated.cloudPlanActive,
      cloudMonthlyQuota: updated.cloudMonthlyQuota,
      sponsoredQuotaReason: updated.sponsoredQuotaReason,
    };
  }

  // =========================================================================
  // PÁGINA 7 — INFRAESTRUTURA, E-MAIL TRANSACIONAL & AUDITORIA IMUTÁVEL
  // =========================================================================

  async getInfrastructureOverview(filters?: {
    actor?: string;
    action?: string;
    targetType?: string;
    fromDate?: string;
    toDate?: string;
    limit?: number;
  }) {
    const settings = await this.ensureGovernanceSettings();
    const limit = Math.min(250, Math.max(10, filters?.limit ?? 100));

    const auditWhere: Prisma.AuditLogWhereInput = {};
    if (filters?.action) {
      auditWhere.action = { contains: filters.action, mode: 'insensitive' };
    }
    if (filters?.targetType) {
      auditWhere.targetType = { contains: filters.targetType, mode: 'insensitive' };
    }
    if (filters?.actor) {
      auditWhere.actor = {
        OR: [
          { fullName: { contains: filters.actor, mode: 'insensitive' } },
          { email: { contains: filters.actor, mode: 'insensitive' } },
        ],
      };
    }
    if (filters?.fromDate || filters?.toDate) {
      auditWhere.createdAt = {
        ...(filters.fromDate ? { gte: new Date(filters.fromDate) } : {}),
        ...(filters.toDate ? { lte: new Date(filters.toDate) } : {}),
      };
    }

    const [auditLogs, integrationLogs] = await Promise.all([
      this.prisma.auditLog.findMany({
        where: auditWhere,
        orderBy: { createdAt: 'desc' },
        take: limit,
        include: { actor: { select: { id: true, fullName: true, email: true } } },
      }),
      this.prisma.integrationLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 60,
        include: { source: { select: { name: true, slug: true } } },
      }),
    ]);

    const envAi = getAiConfig();
    const hasDbAiKey = Boolean(settings.encryptedAiApiKey);
    const aiKeyOrigin: 'database' | 'env' | 'none' = hasDbAiKey
      ? 'database'
      : envAi.apiKey
        ? 'env'
        : 'none';

    return {
      aiLimits: {
        dailyCostLimitUsd: settings.dailyCostLimitUsd,
        monthlyTokenLimit: settings.monthlyTokenLimit,
        defaultSynthesisModel: settings.defaultSynthesisModel,
        defaultMracModel: settings.defaultMracModel,
        hasAiApiKey: hasDbAiKey || Boolean(envAi.apiKey),
        aiApiKeyHint: hasDbAiKey
          ? settings.aiApiKeyHint
          : envAi.apiKey
            ? buildSecretHint(envAi.apiKey)
            : null,
        aiApiUrl: settings.aiApiUrl ?? envAi.apiUrl,
        aiModel: settings.aiModel ?? envAi.model,
        aiKeyOrigin,
      },
      auditLogs: auditLogs.map((l) => ({
        id: l.id,
        actorUserId: l.actorUserId,
        actorName: l.actor?.fullName ?? 'Sistema',
        actorEmail: l.actor?.email ?? null,
        action: l.action,
        targetType: l.targetType,
        targetId: l.targetId,
        ipAddress: l.ipAddress,
        beforeSnapshot: l.beforeSnapshot,
        afterSnapshot: l.afterSnapshot,
        metadata: l.metadata,
        createdAt: l.createdAt.toISOString(),
      })),
      integrationLogs: integrationLogs.map((l) => ({
        id: l.id,
        sourceName: l.source?.name ?? 'Sistema / E-mail / MEC',
        query: l.query,
        status: l.status,
        httpStatus: l.httpStatus,
        durationMs: l.durationMs,
        resultCount: l.resultCount,
        errorMessage: l.errorMessage,
        createdAt: l.createdAt.toISOString(),
      })),
    };
  }

  async updateAiLimits(meta: AdminActionMeta, dto: AdminUpdateAiLimitsDto) {
    if (
      dto.dailyCostLimitUsd === undefined &&
      dto.monthlyTokenLimit === undefined &&
      dto.defaultSynthesisModel === undefined &&
      dto.defaultMracModel === undefined &&
      dto.aiApiKey === undefined &&
      dto.aiApiUrl === undefined &&
      dto.aiModel === undefined
    ) {
      throw new BadRequestException('Informe ao menos um campo para atualizar.');
    }

    const before = await this.ensureGovernanceSettings();
    const keyPatch: Prisma.GovernanceSettingsUpdateInput = {};
    if (dto.aiApiKey !== undefined) {
      const trimmedKey = dto.aiApiKey.trim();
      if (trimmedKey.length === 0) {
        keyPatch.encryptedAiApiKey = null;
        keyPatch.aiApiKeyHint = null;
      } else {
        try {
          keyPatch.encryptedAiApiKey = encryptSecret(trimmedKey);
        } catch (err) {
          throw new BadRequestException(
            err instanceof Error
              ? `Não foi possível criptografar a chave de IA: ${err.message}`
              : 'APP_ENCRYPTION_KEY não configurada no servidor para criptografar a chave de IA.',
          );
        }
        keyPatch.aiApiKeyHint = buildSecretHint(trimmedKey);
      }
    }

    const updated = await this.prisma.governanceSettings.update({
      where: { id: 'singleton' },
      data: {
        ...(dto.dailyCostLimitUsd !== undefined ? { dailyCostLimitUsd: dto.dailyCostLimitUsd } : {}),
        ...(dto.monthlyTokenLimit !== undefined ? { monthlyTokenLimit: dto.monthlyTokenLimit } : {}),
        ...(dto.defaultSynthesisModel !== undefined
          ? { defaultSynthesisModel: dto.defaultSynthesisModel.trim() }
          : {}),
        ...(dto.defaultMracModel !== undefined
          ? { defaultMracModel: dto.defaultMracModel.trim() }
          : {}),
        ...(dto.aiApiUrl !== undefined ? { aiApiUrl: dto.aiApiUrl.trim() || null } : {}),
        ...(dto.aiModel !== undefined ? { aiModel: dto.aiModel.trim() || null } : {}),
        ...keyPatch,
      },
    });

    await this.recordAudit({
      meta,
      action: 'ADMIN_AI_LIMITS_UPDATED',
      targetType: 'GovernanceSettings',
      targetId: 'singleton',
      beforeSnapshot: {
        dailyCostLimitUsd: before.dailyCostLimitUsd,
        monthlyTokenLimit: before.monthlyTokenLimit,
        defaultSynthesisModel: before.defaultSynthesisModel,
        defaultMracModel: before.defaultMracModel,
        hasAiApiKey: Boolean(before.encryptedAiApiKey),
      },
      afterSnapshot: {
        dailyCostLimitUsd: updated.dailyCostLimitUsd,
        monthlyTokenLimit: updated.monthlyTokenLimit,
        defaultSynthesisModel: updated.defaultSynthesisModel,
        defaultMracModel: updated.defaultMracModel,
        hasAiApiKey: Boolean(updated.encryptedAiApiKey),
      },
    });

    const envAi = getAiConfig();
    const hasDbAiKey = Boolean(updated.encryptedAiApiKey);
    return {
      dailyCostLimitUsd: updated.dailyCostLimitUsd,
      monthlyTokenLimit: updated.monthlyTokenLimit,
      defaultSynthesisModel: updated.defaultSynthesisModel,
      defaultMracModel: updated.defaultMracModel,
      hasAiApiKey: hasDbAiKey || Boolean(envAi.apiKey),
      aiApiKeyHint: hasDbAiKey
        ? updated.aiApiKeyHint
        : envAi.apiKey
          ? buildSecretHint(envAi.apiKey)
          : null,
      aiApiUrl: updated.aiApiUrl ?? envAi.apiUrl,
      aiModel: updated.aiModel ?? envAi.model,
      aiKeyOrigin: hasDbAiKey ? ('database' as const) : envAi.apiKey ? ('env' as const) : ('none' as const),
    };
  }

  toFullAuditCsv(
    logs: Array<{
      id: string;
      createdAt: string;
      actorName: string;
      actorEmail: string | null;
      action: string;
      targetType: string;
      targetId: string;
      ipAddress: string | null;
    }>,
  ): string {
    const header = 'id,created_at,actor_name,actor_email,action,target_type,target_id,ip_address';
    const escape = (val: string | null | undefined) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = logs.map((l) =>
      [
        escape(l.id),
        escape(l.createdAt),
        escape(l.actorName),
        escape(l.actorEmail),
        escape(l.action),
        escape(l.targetType),
        escape(l.targetId),
        escape(l.ipAddress),
      ].join(','),
    );
    return [header, ...rows].join('\n');
  }
}
