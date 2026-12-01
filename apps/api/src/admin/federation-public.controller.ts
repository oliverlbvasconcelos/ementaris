import { createHash } from 'node:crypto';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Prisma } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { AuthGuard } from '../auth/auth.guard';
import { RequireRoles, RolesGuard } from '../auth/roles.guard';
import { generateOpaqueToken, hashToken } from '../common/crypto.util';
import { getFederationConfig } from '../common/runtime-config';
import { DEFAULT_KNOWLEDGE_AREAS, EditorialService } from '../editorial/editorial.service';
import { ENGINE_WIZARD_PRESETS } from '../editorial/engine-presets';
import { computeTextEmbedding } from '../editorial/semantic-embedding.util';
import { PrismaService } from '../prisma/prisma.service';
import { FederationClientService } from './federation-client.service';
import { assertFederationPayloadLgpdSafe } from './federation-lgpd.util';
import { type FederatedNodeRequest, FederationNodeGuard } from './federation-node.guard';

export class FederationRegisterNodeDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  nodeId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(180)
  organizationName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  platformVersion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  baseUrl?: string;
}

export class FederationHeartbeatDto {
  @IsOptional()
  @IsString()
  @MaxLength(32)
  platformVersion?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  sharedUnitsCount?: number;
}

export class FederationPublishUnitDto {
  @IsString()
  @MinLength(4)
  @MaxLength(300)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  subtitle?: string;

  @IsString()
  @MinLength(10)
  @MaxLength(3000)
  summary!: string;

  @IsOptional()
  @IsString()
  @MaxLength(6000)
  argumentation?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  areaSlug!: string;

  @IsArray()
  verifiedFacts!: unknown[];

  @IsOptional()
  @IsArray()
  interpretations?: unknown[];

  @IsOptional()
  @IsArray()
  uncertainties?: unknown[];

  @IsArray()
  citedSources!: unknown[];

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  practicalActivity?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  mracScore!: number;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  promptVersion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  curatorName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  origin_node_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  origin_institution_name?: string;

  @IsOptional()
  @IsObject()
  curator_credits?: {
    fullName?: string;
    affiliation?: string;
    lattesUrl?: string | null;
    githubUrl?: string | null;
    orcidUrl?: string | null;
  };

  @IsOptional()
  @IsString()
  @MaxLength(64)
  certificate_hash?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  integrityHash?: string;

  @IsOptional()
  @IsBoolean()
  isPrivate?: boolean;
}

export class FederationSubmitEngineDto {
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  name!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  description!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  areaSlug!: string;

  @IsArray()
  sourceSlugs!: string[];

  @IsString()
  @MinLength(10)
  @MaxLength(8000)
  promptTemplate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  promptVersion?: string;

  @IsOptional()
  @IsObject()
  mracWeights?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  filters?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  authorName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  authorInstitution?: string;
}

@ApiTags('federation')
@Controller('federation')
export class FederationPublicController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(EditorialService) private readonly editorialService: EditorialService,
    @Inject(FederationClientService) private readonly federationClient: FederationClientService,
  ) {}

  @Get('local/status')
  @UseGuards(AuthGuard, RolesGuard)
  @RequireRoles('HUB_ADMIN')
  @ApiOperation({ summary: 'Status em tempo real da conexão federada desta instância (Self-Hosted)' })
  getLocalFederationStatus() {
    return this.federationClient.getStatus();
  }

  @Post('local/sync-now')
  @UseGuards(AuthGuard, RolesGuard)
  @RequireRoles('HUB_ADMIN')
  @ApiOperation({ summary: 'Força sincronização imediata com a API do Hub Central' })
  forceLocalSyncNow() {
    return this.federationClient.syncWithHub();
  }

  // ==========================================
  // CONEXÃO 1 — REGISTRO DE NÓ & HANDSHAKE AUTOMÁTICO
  // ==========================================

  @Post('nodes/register')
  @ApiOperation({
    summary: 'Handshake automático de instância Self-Hosted (emite federation_node_token público limitado)',
  })
  async registerNode(@Body() dto: FederationRegisterNodeDto) {
    assertFederationPayloadLgpdSafe(dto);

    const rawToken = `emfed_${generateOpaqueToken(24)}`;
    const tokenHash = hashToken(rawToken);
    const normalizedBaseUrl = dto.baseUrl?.trim() || 'self-hosted://local';

    const created = await this.prisma.federatedInstance.create({
      data: {
        name: dto.name.trim(),
        organizationName: dto.organizationName.trim(),
        baseUrl: normalizedBaseUrl,
        platformVersion: dto.platformVersion?.trim() || '0.1.0',
        tokenHash,
        syncMode: 'READ_AND_PUBLIC_SUBMIT',
        status: 'ACTIVE',
        lastHeartbeatAt: new Date(),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'FEDERATION_NODE_REGISTERED',
        targetType: 'FederatedInstance',
        targetId: created.id,
        metadata: {
          nodeId: dto.nodeId ?? created.id,
          name: created.name,
          organizationName: created.organizationName,
          platformVersion: created.platformVersion,
        },
      },
    });

    return {
      ok: true,
      instanceId: created.id,
      nodeId: dto.nodeId ?? created.id,
      federationNodeToken: rawToken,
      hubApiUrl: getFederationConfig().hubCentralUrl,
      status: created.status,
      syncMode: created.syncMode,
      lgpdNotice: 'Token restrito a metadados públicos; zero coleta de dados pessoais ou turmas.',
    };
  }

  // ==========================================
  // CONEXÃO 2 — HEARTBEAT & SAÚDE DA REDE
  // ==========================================

  private async handleHeartbeat(
    req: FederatedNodeRequest,
    dto: FederationHeartbeatDto,
  ) {
    assertFederationPayloadLgpdSafe(dto);
    const now = new Date();
    const updated = await this.prisma.federatedInstance.update({
      where: { id: req.federatedInstance.id },
      data: {
        lastHeartbeatAt: now,
        ...(dto.platformVersion ? { platformVersion: dto.platformVersion.trim() } : {}),
        ...(typeof dto.sharedUnitsCount === 'number'
          ? { sharedUnitsCount: dto.sharedUnitsCount }
          : {}),
      },
    });

    return {
      ok: true,
      instanceId: updated.id,
      name: updated.name,
      syncMode: updated.syncMode,
      status: updated.status,
      lastHeartbeatAt: updated.lastHeartbeatAt?.toISOString() ?? now.toISOString(),
    };
  }

  @Post('nodes/heartbeat')
  @UseGuards(FederationNodeGuard)
  @ApiOperation({ summary: 'Heartbeat periódico da instância Self-Hosted federada' })
  heartbeatNode(@Req() req: FederatedNodeRequest, @Body() dto: FederationHeartbeatDto) {
    return this.handleHeartbeat(req, dto);
  }

  @Post('heartbeat')
  @UseGuards(FederationNodeGuard)
  @ApiOperation({ summary: 'Alias de compatibilidade para heartbeat federado' })
  heartbeatLegacy(@Req() req: FederatedNodeRequest, @Body() dto: FederationHeartbeatDto) {
    return this.handleHeartbeat(req, dto);
  }

  // ==========================================
  // CONEXÃO 3 — LEITURA FEDERADA DO FEED PÚBLICO (HUB -> SELF-HOSTED)
  // ==========================================

  private async queryPublicStudyUnits(
    req: FederatedNodeRequest,
    params: { area?: string; componentId?: string; since?: string; page?: string; limit?: string },
  ) {
    const page = Math.max(1, Number.parseInt(params.page || '1', 10) || 1);
    const limit = Math.max(1, Math.min(100, Number.parseInt(params.limit || '25', 10) || 25));
    const sinceDate =
      params.since && !Number.isNaN(Date.parse(params.since)) ? new Date(params.since) : undefined;

    const where: Prisma.StudyUnitWhereInput = {
      status: 'APPROVED_PUBLISHED',
      ...(params.area ? { areaSlug: params.area.trim() } : {}),
      ...(params.componentId ? { componentId: params.componentId.trim() } : {}),
      ...(sinceDate ? { publishedAt: { gte: sinceDate } } : {}),
    };

    const [total, units] = await Promise.all([
      this.prisma.studyUnit.count({ where }),
      this.prisma.studyUnit.findMany({
        where,
        orderBy: { publishedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          code: true,
          title: true,
          subtitle: true,
          summary: true,
          argumentation: true,
          areaSlug: true,
          verifiedFacts: true,
          interpretations: true,
          uncertainties: true,
          citedSources: true,
          practicalActivity: true,
          mracScore: true,
          promptVersion: true,
          publishedAt: true,
          curatedBy: {
            select: {
              fullName: true,
              lattesUrl: true,
              githubUrl: true,
              orcidUrl: true,
            },
          },
        },
      }),
    ]);

    return {
      instanceId: req.federatedInstance.id,
      syncMode: req.federatedInstance.syncMode,
      sourceBadge: 'Rede Hub Central',
      lgpdNotice: 'Apenas metadados públicos e Unidades de Estudo aprovadas (zero PII).',
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      count: units.length,
      items: units.map((u) => ({
        ...u,
        publishedAt: u.publishedAt?.toISOString() ?? null,
        curatorCredit: u.curatedBy
          ? {
              fullName: u.curatedBy.fullName,
              lattesUrl: u.curatedBy.lattesUrl,
              githubUrl: u.curatedBy.githubUrl,
              orcidUrl: u.curatedBy.orcidUrl,
            }
          : null,
      })),
    };
  }

  @Get('public/study-units')
  @UseGuards(FederationNodeGuard)
  @ApiOperation({ summary: 'Leitura federada paginada de Unidades de Estudo públicas do Hub Central' })
  listFederatedStudyUnits(
    @Req() req: FederatedNodeRequest,
    @Query('area') area?: string,
    @Query('componentId') componentId?: string,
    @Query('since') since?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.queryPublicStudyUnits(req, { area, componentId, since, page, limit });
  }

  @Get('feed')
  @UseGuards(FederationNodeGuard)
  @ApiOperation({ summary: 'Alias de compatibilidade para pull federado do Feed Público' })
  pullPublicFeedLegacy(
    @Req() req: FederatedNodeRequest,
    @Query('since') since?: string,
    @Query('limit') limit?: string,
  ) {
    return this.queryPublicStudyUnits(req, { since, limit });
  }

  // ==========================================
  // CONEXÃO 4 — PUBLICAÇÃO FEDERADA DE UNIDADES CURADAS (SELF-HOSTED -> HUB)
  // ==========================================

  @Post('public/study-units')
  @UseGuards(FederationNodeGuard)
  @ApiOperation({ summary: 'Recebe e indexa Unidade de Estudo pública curada em nó Self-Hosted' })
  async publishFederatedStudyUnit(
    @Req() req: FederatedNodeRequest,
    @Body() dto: FederationPublishUnitDto,
  ) {
    assertFederationPayloadLgpdSafe(dto);

    if (dto.isPrivate) {
      throw new BadRequestException(
        'Barreira LGPD: Unidades marcadas como privadas/intranet não podem ser publicadas na rede federada.',
      );
    }

    if (!Array.isArray(dto.citedSources) || dto.citedSources.length === 0) {
      throw new BadRequestException(
        'Unidade federada rejeitada: ao menos 1 fonte primária verificável (DOI/URI) é obrigatória.',
      );
    }

    const normalizedMrac = dto.mracScore > 1 ? Number((dto.mracScore / 100).toFixed(4)) : dto.mracScore;
    const code = `FED-${createHash('sha256')
      .update(`${req.federatedInstance.id}:${dto.title}:${Date.now()}`)
      .digest('hex')
      .slice(0, 8)
      .toUpperCase()}`;

    const originInstitution =
      dto.origin_institution_name?.trim() || req.federatedInstance.organizationName;
    const curatorDisplayName =
      dto.curator_credits?.fullName?.trim() || dto.curatorName?.trim() || 'Curador Federado';
    const provenanceLabel = `Curado por ${curatorDisplayName} via ${originInstitution}`;

    const now = new Date();
    const created = await this.prisma.$transaction(async (tx) => {
      const unit = await tx.studyUnit.create({
        data: {
          code,
          title: dto.title.trim(),
          subtitle: dto.subtitle?.trim() || provenanceLabel,
          summary: dto.summary.trim(),
          argumentation:
            dto.argumentation?.trim() ||
            `Unidade de Estudo federada (${provenanceLabel}).`,
          areaSlug: dto.areaSlug.trim(),
          status: 'APPROVED_PUBLISHED',
          verifiedFacts: dto.verifiedFacts as Prisma.InputJsonValue,
          interpretations: (dto.interpretations ?? []) as Prisma.InputJsonValue,
          uncertainties: (dto.uncertainties ?? []) as Prisma.InputJsonValue,
          citedSources: dto.citedSources as Prisma.InputJsonValue,
          practicalActivity:
            dto.practicalActivity?.trim() ||
            'Analise as fontes primárias citadas e discuta suas implicações curriculares.',
          mracScore: normalizedMrac,
          mracBreakdown: {
            relevance: normalizedMrac,
            recency: normalizedMrac,
            sourceAuthority: normalizedMrac,
            curriculumFit: normalizedMrac,
            epistemicClarity: normalizedMrac,
            practicalApplicability: normalizedMrac,
          },
          linkType: 'explicito',
          promptVersion: dto.promptVersion?.trim() || 'federated-v1',
          modelUsed: `federated:${req.federatedInstance.name}`,
          publishedAt: now,
          curatedAt: now,
          curationDecisionNote: provenanceLabel,
          embeddingVector: computeTextEmbedding(
            `${dto.title} ${dto.summary} ${dto.areaSlug}`,
          ) as unknown as Prisma.InputJsonValue,
        },
      });

      await tx.federatedInstance.update({
        where: { id: req.federatedInstance.id },
        data: {
          sharedUnitsCount: { increment: 1 },
          lastHeartbeatAt: now,
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'FEDERATION_UNIT_PUBLISHED',
          targetType: 'StudyUnit',
          targetId: unit.id,
          metadata: {
            origin_node_id: dto.origin_node_id ?? req.federatedInstance.id,
            origin_institution_name: originInstitution,
            curator_credits: {
              fullName: curatorDisplayName,
              affiliation: dto.curator_credits?.affiliation ?? originInstitution,
              lattesUrl: dto.curator_credits?.lattesUrl ?? null,
              githubUrl: dto.curator_credits?.githubUrl ?? null,
              orcidUrl: dto.curator_credits?.orcidUrl ?? null,
            },
            certificate_hash: dto.certificate_hash ?? null,
            provenanceLabel,
            code: unit.code,
            integrityHash: dto.integrityHash ?? null,
          },
        },
      });

      return unit;
    });

    return {
      ok: true,
      unitId: created.id,
      code: created.code,
      provenanceLabel,
      status: created.status,
      publishedAt: created.publishedAt?.toISOString() ?? now.toISOString(),
    };
  }

  // ==========================================
  // CONEXÃO 5 — MOTORES EDITORIAIS DA COMUNIDADE (BIDIRECIONAL)
  // ==========================================

  @Get('public/engines')
  @UseGuards(FederationNodeGuard)
  @ApiOperation({
    summary: 'Retorna presets oficiais das 5 áreas padrão e Motores Editoriais homologados na Comunidade',
  })
  async listFederatedEngines(@Req() req: FederatedNodeRequest) {
    const engines = await this.prisma.editorialEngine.findMany({
      where: { visibility: 'COMMUNITY_APPROVED' },
      orderBy: { updatedAt: 'desc' },
      take: 100,
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
        areaSlug: true,
        sourceSlugs: true,
        promptTemplate: true,
        promptVersion: true,
        modelName: true,
        mracWeights: true,
        rules: true,
        owner: { select: { fullName: true, lattesUrl: true, githubUrl: true } },
      },
    });

    return {
      instanceId: req.federatedInstance.id,
      defaultAreas: DEFAULT_KNOWLEDGE_AREAS,
      areaPresets: Object.values(ENGINE_WIZARD_PRESETS),
      communityEngines: engines.map((e) => ({
        id: e.id,
        slug: e.slug,
        name: e.name,
        description: e.description,
        areaSlug: e.areaSlug,
        sourceSlugs: e.sourceSlugs,
        promptTemplate: e.promptTemplate,
        promptVersion: e.promptVersion,
        modelName: e.modelName,
        mracWeights: e.mracWeights,
        rules: e.rules,
        ownerName: e.owner.fullName,
        ownerLattesUrl: e.owner.lattesUrl,
        ownerGithubUrl: e.owner.githubUrl,
      })),
    };
  }

  @Post('public/engines/submit')
  @UseGuards(FederationNodeGuard)
  @ApiOperation({
    summary: 'Submete Motor Editorial de instância Self-Hosted para fila de homologação da Comunidade no Hub',
  })
  async submitFederatedEngine(
    @Req() req: FederatedNodeRequest,
    @Body() dto: FederationSubmitEngineDto,
  ) {
    assertFederationPayloadLgpdSafe(dto);

    // Attach to a hub admin owner so the engine enters COMMUNITY_PENDING moderation queue cleanly
    const hubOwner = await this.prisma.user.findFirst({
      where: { isHubAdmin: true, isActive: true, isDemo: false },
      select: { id: true },
    });
    const fallbackOwner =
      hubOwner ??
      (await this.prisma.user.findFirst({
        where: { isDemo: false, isActive: true },
        select: { id: true },
      }));
    if (!fallbackOwner) {
      throw new BadRequestException('Hub Central ainda não possui conta administradora inicializada.');
    }

    const slug = `fed-${dto.areaSlug}-${Date.now().toString(36)}`;
    const created = await this.prisma.editorialEngine.create({
      data: {
        slug,
        name: dto.name.trim(),
        description: `${dto.description.trim()} (Submetido via Federação: ${req.federatedInstance.organizationName})`,
        areaSlug: dto.areaSlug.trim(),
        ownerUserId: fallbackOwner.id,
        sourceSlugs: dto.sourceSlugs,
        promptTemplate: dto.promptTemplate.trim(),
        promptVersion: dto.promptVersion?.trim() || 'v1.0.0',
        modelName: 'editorial-engine-v2',
        mracWeights: (dto.mracWeights ?? {
          relevanciaFormativa: 25,
          qualidadeEvidencia: 25,
          impactoPotencial: 20,
          complementacaoCurricular: 15,
          potencialPedagogico: 10,
          atualidade: 5,
        }) as Prisma.InputJsonValue,
        rules: { federatedFrom: req.federatedInstance.organizationName },
        visibility: 'COMMUNITY_PENDING',
        institutionApproved: true,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'FEDERATION_ENGINE_SUBMITTED',
        targetType: 'EditorialEngine',
        targetId: created.id,
        metadata: {
          federatedInstanceId: req.federatedInstance.id,
          organizationName: req.federatedInstance.organizationName,
          name: created.name,
        },
      },
    });

    return {
      ok: true,
      engineId: created.id,
      slug: created.slug,
      visibility: created.visibility,
      message: 'Motor submetido com sucesso para homologação na aba Comunidade do Hub Central.',
    };
  }

  // ==========================================
  // CONEXÃO 6 — CATÁLOGO NACIONAL e-MEC / INEP (HUB -> SELF-HOSTED)
  // ==========================================

  @Get('public/catalog/mec')
  @UseGuards(FederationNodeGuard)
  @ApiOperation({
    summary: 'Sincronização rápida da base oficial de IES e Cursos e-MEC/INEP a partir do Hub Central',
  })
  async pullMecCatalog(
    @Req() req: FederatedNodeRequest,
    @Query('uf') uf?: string,
    @Query('page') pageRaw?: string,
    @Query('limit') limitRaw?: string,
  ) {
    const page = Math.max(1, Number.parseInt(pageRaw || '1', 10) || 1);
    const limit = Math.max(1, Math.min(200, Number.parseInt(limitRaw || '50', 10) || 50));

    const where: Prisma.OrganizationWhereInput = {
      isDemo: false,
      mecIesCode: { not: null },
      ...(uf ? { uf: uf.trim().toUpperCase() } : {}),
    };

    const [total, universities] = await Promise.all([
      this.prisma.organization.count({ where }),
      this.prisma.organization.findMany({
        where,
        orderBy: { name: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          mecIesCode: true,
          slug: true,
          name: true,
          acronym: true,
          uf: true,
          municipality: true,
          category: true,
          organizationType: true,
          programs: {
            where: { mecCourseCode: { not: null } },
            select: {
              mecCourseCode: true,
              code: true,
              name: true,
              degreeLevel: true,
              modality: true,
              cineAreaName: true,
              ementarisAreaSlug: true,
            },
            take: 100,
          },
        },
      }),
    ]);

    return {
      instanceId: req.federatedInstance.id,
      source: 'e-MEC / INEP Oficial (Hub Central)',
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      universities,
    };
  }

  // ==========================================
  // CONEXÃO 7 — VERIFICAÇÃO PÚBLICA DE CERTIFICADOS (CROSS-INSTANCE)
  // ==========================================

  @Get('public/certificates/verify')
  @ApiOperation({
    summary: 'Verificação pública cross-instance de certificados de horas complementares via hash',
  })
  async verifyCertificateCrossInstance(@Query('hash') hash?: string) {
    const result = await this.editorialService.verifyCertificatePublic(hash ?? '');
    const publicBase =
      (process.env.APP_PUBLIC_URL || process.env.APP_WEB_URL || '').trim().replace(/\/+$/, '') ||
      'https://ementaris.vercel.app';
    return {
      ...result,
      verificationUrl: result.certificateHash
        ? `${publicBase}/verificar-certificado/${encodeURIComponent(result.certificateHash)}`
        : null,
    };
  }
}
