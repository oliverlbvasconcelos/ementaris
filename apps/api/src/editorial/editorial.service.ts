import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  UnprocessableEntityException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  AuditLogItem,
  ClassStudyUnitItem,
  CollaboratorApplicationItem,
  CollaboratorCreditsSummary,
  CurationChecklist,
  CurationDraftDetail,
  CurationEditsPayload,
  DeploymentMode,
  DraftCardItem,
  HumanEditDiffItem,
  PaginatedResponse,
  EditorialEngineItem,
  EngineTestPreview,
  ExploreCatalogResponse,
  GovernanceOverviewResponse,
  InstitutionEditorialSummary,
  KnowledgeAreaItem,
  MracBreakdown,
  PublicCertificateVerificationResult,
  StudyUnitCitedSource,
  StudyUnitCommentItem,
  StudyUnitInterpretation,
  StudyUnitItem,
  StudyUnitUncertainty,
  StudyUnitVerifiedFact,
} from '@ementaris/types';
import { PrismaService } from '../prisma/prisma.service';
import { getAiConfig, getFederationConfig, isTestRuntime } from '../common/runtime-config';
import { MailService } from '../modules/mail/mail.service';
import {
  cadenceToCron,
  computeNextRunAt,
  CURRENT_TERMS_VERSION,
  DEFAULT_EXTRACTION_PROMPT,
  DEFAULT_MRAC_SCORING_PROMPT,
  DEFAULT_SYNTHESIS_PROMPT,
} from './engine-presets';
import { EditorialWorkerService } from './editorial-worker.service';
import { applyCurationEdits, computeHumanEditsDiff, type UnitContentSnapshot } from './human-edits-diff.util';
import { PautaPipelineService } from './pauta-pipeline.service';
import { computeTextEmbedding, cosineSimilarity } from './semantic-embedding.util';

function getDeploymentMode(): DeploymentMode {
  return process.env.DEPLOYMENT_MODE === 'cloud' ? 'cloud' : 'self-hosted';
}

function buildPublicMediaUrl(storageKey?: string | null): string | null {
  if (!storageKey) return null;
  const publicBase = process.env.MEDIA_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '');
  if (publicBase) return `${publicBase}/${storageKey}`;
  const apiPrefix = (process.env.API_PREFIX || 'api/v1').replace(/^\/+|\/+$/g, '');
  return `/${apiPrefix}/media/${storageKey}`;
}

const STUDY_UNIT_INCLUDE = {
  organization: { select: { name: true, slug: true, logoStorageKey: true, isPublic: true } },
  program: { select: { name: true } },
  component: { select: { name: true } },
  engine: { select: { name: true } },
  author: {
    select: {
      id: true,
      username: true,
      fullName: true,
      avatarStorageKey: true,
      profile: { select: { isPublic: true } },
    },
  },
  curatedBy: {
    select: {
      id: true,
      username: true,
      fullName: true,
      avatarStorageKey: true,
      lattesUrl: true,
      githubUrl: true,
      linkedinUrl: true,
      orcidUrl: true,
      profile: { select: { isPublic: true } },
    },
  },
  stars: { select: { userId: true } },
  _count: { select: { comments: true } },
} as const;

const ENGINE_INCLUDE = {
  owner: {
    select: {
      username: true,
      fullName: true,
      avatarStorageKey: true,
      lattesUrl: true,
      githubUrl: true,
      profile: { select: { isPublic: true } },
    },
  },
  organization: { select: { name: true, slug: true, logoStorageKey: true, isPublic: true } },
  _count: { select: { studyUnits: true } },
} as const;
import { BUILT_IN_SOURCES } from '../sources/source-catalog.seed';
import type {
  ApplyCollaboratorDto,
  CreateAreaDto,
  CreateEngineDto,
  CreateUnitCommentDto,
  ImportEngineDto,
  ModerateCommentDto,
  ReviewCollaboratorAppDto,
  ReviewCommunityEngineDto,
  ReviewStudyUnitDto,
  RunEngineDto,
  ShareUnitToClassDto,
  TestEngineDto,
  ToggleCloudPlanDto,
  UpdateAreaDto,
  UpdateCollaboratorProfileDto,
  UpdateEngineDto,
  UpdateGovernanceDto,
  UpdateOrgMracDto,
} from './editorial.dto';

export const DEFAULT_MRAC_WEIGHTS: MracBreakdown = {
  relevance: 0.22,
  recency: 0.16,
  sourceAuthority: 0.22,
  curriculumFit: 0.16,
  epistemicClarity: 0.14,
  practicalApplicability: 0.1,
};

export const AREA_COVER_IMAGES: Record<string, string> = {
  direito:
    'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?auto=format&fit=crop&w=1400&q=85',
  'tecnologia-da-informacao':
    'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1400&q=85',
  medicina:
    'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=1400&q=85',
  administracao:
    'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=1400&q=85',
  jornalismo:
    'https://images.unsplash.com/photo-1504711434969-e33886168f5c?auto=format&fit=crop&w=1400&q=85',
};

export function resolveCoverImageUrl(areaSlug: string, explicitUrl?: string | null): string {
  if (explicitUrl && explicitUrl.trim().length > 0) return explicitUrl;
  return (
    AREA_COVER_IMAGES[areaSlug] ??
    'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?auto=format&fit=crop&w=1400&q=85'
  );
}

export const DEFAULT_KNOWLEDGE_AREAS: Array<{
  slug: string;
  name: string;
  description: string;
  color: string;
}> = [
  {
    slug: 'administracao',
    name: 'Administração',
    description: 'Gestão estratégica, finanças públicas e privadas, governança corporativa e economia.',
    color: '#C98A4B',
  },
  {
    slug: 'tecnologia-da-informacao',
    name: 'Tecnologia da Informação',
    description: 'Engenharia de software, inteligência artificial, segurança cibernética e sistemas distribuídos.',
    color: '#2A594B',
  },
  {
    slug: 'jornalismo',
    name: 'Jornalismo',
    description: 'Checagem de fatos, ética jornalística, jornalismo de dados e políticas de comunicação.',
    color: '#3E6E78',
  },
  {
    slug: 'medicina',
    name: 'Medicina',
    description: 'Medicina baseada em evidências, saúde coletiva, diretrizes clínicas e bioética.',
    color: '#52806A',
  },
  {
    slug: 'direito',
    name: 'Direito',
    description: 'Legislação federal, jurisprudência, direito administrativo, constitucional e digital.',
    color: '#B95F42',
  },
];

function slugify(input: string): string {
  const base = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || 'motor-editorial';
}

function asMracBreakdown(val: unknown): MracBreakdown {
  if (!val || typeof val !== 'object') return { ...DEFAULT_MRAC_WEIGHTS };
  const obj = val as Record<string, unknown>;
  return {
    relevance: typeof obj.relevance === 'number' ? obj.relevance : DEFAULT_MRAC_WEIGHTS.relevance,
    recency: typeof obj.recency === 'number' ? obj.recency : DEFAULT_MRAC_WEIGHTS.recency,
    sourceAuthority:
      typeof obj.sourceAuthority === 'number'
        ? obj.sourceAuthority
        : DEFAULT_MRAC_WEIGHTS.sourceAuthority,
    curriculumFit:
      typeof obj.curriculumFit === 'number' ? obj.curriculumFit : DEFAULT_MRAC_WEIGHTS.curriculumFit,
    epistemicClarity:
      typeof obj.epistemicClarity === 'number'
        ? obj.epistemicClarity
        : DEFAULT_MRAC_WEIGHTS.epistemicClarity,
    practicalApplicability:
      typeof obj.practicalApplicability === 'number'
        ? obj.practicalApplicability
        : DEFAULT_MRAC_WEIGHTS.practicalApplicability,
  };
}

export interface DraftQueryFilters {
  area?: string;
  q?: string;
  programId?: string;
  componentId?: string;
  band?: 'priority' | 'ordinary' | 'all';
  sort?: 'recent' | 'oldest' | 'mrac_desc';
  page?: number;
  limit?: number;
}

function clampPage(
  page: number | undefined,
  limit: number | undefined,
  defLimit: number,
  maxLimit: number,
): { page: number; limit: number } {
  const p = Number.isFinite(page) ? Math.max(1, Math.floor(page as number)) : 1;
  const l = Number.isFinite(limit) ? Math.max(1, Math.min(maxLimit, Math.floor(limit as number))) : defLimit;
  return { page: p, limit: l };
}

function toPage<T>(items: T[], page: number, limit: number, total: number): PaginatedResponse<T> {
  return { items, page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

function truncateAtWord(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

@Injectable()
export class EditorialService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PautaPipelineService) private readonly pautaPipeline: PautaPipelineService,
    @Inject(EditorialWorkerService) private readonly editorialWorker: EditorialWorkerService,
    @Optional() @Inject(MailService) private readonly mailService?: MailService,
  ) {}

  private computeCertificateHash(userId: string, approvedCount: number): string {
    return createHash('sha256')
      .update(`ementaris-cert:${userId}:${approvedCount}`)
      .digest('hex')
      .slice(0, 20)
      .toUpperCase();
  }

  private async assertEngineAccess(
    userId: string,
    engine: { ownerUserId: string; organizationId: string | null },
    actionLabel: string,
  ): Promise<void> {
    if (engine.ownerUserId === userId) return;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        isHubAdmin: true,
        memberships: engine.organizationId
          ? {
              where: {
                organizationId: engine.organizationId,
                status: 'ACTIVE',
                role: { in: ['ADMIN', 'FACULTY'] },
              },
              select: { id: true },
            }
          : false,
      },
    });
    if (user?.isHubAdmin) return;
    if (Array.isArray(user?.memberships) && user.memberships.length > 0) return;
    throw new ForbiddenException(
      `Sem permissão para ${actionLabel} este Motor Editorial privado.`,
    );
  }

  async ensureDefaultAreas(): Promise<KnowledgeAreaItem[]> {
    const count = await this.prisma.knowledgeArea.count();
    if (count === 0) {
      for (const area of DEFAULT_KNOWLEDGE_AREAS) {
        await this.prisma.knowledgeArea.upsert({
          where: { slug: area.slug },
          update: {},
          create: {
            slug: area.slug,
            name: area.name,
            description: area.description,
            color: area.color,
            isDefault: true,
            isActive: true,
          },
        });
      }
    }
    return this.prisma.knowledgeArea.findMany({
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });
  }

  async ensureBuiltInSources(): Promise<void> {
    for (const src of BUILT_IN_SOURCES) {
      await this.prisma.source.upsert({
        where: { slug: src.slug },
        update: {},
        create: {
          slug: src.slug,
          name: src.name,
          category: src.category,
          description: src.description,
          documentationUrl: src.documentationUrl,
          officialUrl: src.officialUrl,
          license: src.license,
          authType: src.authType,
          rateLimitPerMinute: src.rateLimitPerMinute,
          updateFrequency: src.updateFrequency,
          operationalStatus: src.operationalStatus,
          attributionPolicy: src.attributionPolicy,
          limitations: src.limitations,
          isBuiltIn: true,
        },
      });
    }
  }

  async createArea(actorUserId: string, dto: CreateAreaDto): Promise<KnowledgeAreaItem> {
    const slug = slugify(dto.slug);
    const existing = await this.prisma.knowledgeArea.findUnique({ where: { slug } });
    if (existing) {
      throw new ConflictException('Já existe uma área do conhecimento com este identificador.');
    }
    const area = await this.prisma.knowledgeArea.create({
      data: {
        slug,
        name: dto.name.trim(),
        description: dto.description.trim(),
        color: dto.color?.trim() || '#2A594B',
        isDefault: false,
        isActive: true,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        actorUserId,
        action: 'editorial.area.created',
        targetType: 'KnowledgeArea',
        targetId: area.id,
        metadata: { slug: area.slug, name: area.name },
      },
    });
    return area;
  }

  async updateArea(actorUserId: string, id: string, dto: UpdateAreaDto): Promise<KnowledgeAreaItem> {
    const existing = await this.prisma.knowledgeArea.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Área do conhecimento não encontrada.');

    const updated = await this.prisma.knowledgeArea.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.color !== undefined ? { color: dto.color.trim() } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
    await this.prisma.auditLog.create({
      data: {
        actorUserId,
        action: 'editorial.area.updated',
        targetType: 'KnowledgeArea',
        targetId: updated.id,
        metadata: { slug: updated.slug, isActive: updated.isActive },
      },
    });
    return updated;
  }

  // ==========================================
  // 1. FEED EDITORIAL & 2. RASCUNHOS
  // ==========================================

  async ensureInitialEditorialCatalog(): Promise<void> {
    const unitCount = await this.prisma.studyUnit.count();
    if (unitCount > 0) return;

    await this.ensureDefaultAreas();
    await this.ensureBuiltInSources();

    const now = new Date();
    const initialUnits: Prisma.StudyUnitCreateInput[] = [
      {
        code: 'EU-2026-0418',
        title: 'Governança de Contratações Públicas na Lei nº 14.133/2021 e Transparência no PNCP',
        subtitle: 'Como o Estudo Técnico Preliminar e os dados abertos remodelam o ensino de Direito Administrativo',
        coverImageUrl: AREA_COVER_IMAGES.direito,
        summary: 'A Nova Lei de Licitações institui o Portal Nacional de Contratações Públicas (PNCP) como repositório central obrigatório e reforça o planejamento prévio baseado em evidências e gestão de riscos.',
        argumentation: 'A substituição definitiva da Lei nº 8.666/1993 exige revisão imediata das ementas de Direito Administrativo. O foco desloca-se do controle meramente formal para a governança de resultados e transparência ativa em formato aberto.',
        areaSlug: 'direito',
        status: 'APPROVED_PUBLISHED',
        verifiedFacts: [
          {
            statement: 'A Lei nº 14.133/2021 criou o Portal Nacional de Contratações Públicas (PNCP) no art. 174 como sítio eletrônico oficial de divulgação centralizada.',
            sourceTitle: 'LexML Brasil — Lei nº 14.133/2021',
            sourceUrl: 'https://www.lexml.gov.br',
            citationExcerpt: 'Art. 174. É criado o Portal Nacional de Contratações Públicas (PNCP), sítio eletrônico oficial destinado à divulgação centralizada e obrigatória dos atos exigidos por esta Lei.',
            verified: true,
          },
        ],
        interpretations: [
          {
            claim: 'A obrigatoriedade do Estudo Técnico Preliminar aproxima o Direito Administrativo da análise econômica e da ciência de dados.',
            rationale: 'Estudos empíricos indexados no SciELO associam planejamento prévio auditável a menor incidência de aditivos emergenciais.',
          },
        ],
        uncertainties: [
          {
            point: 'Assimetria tecnológica em municípios de pequeno porte',
            note: 'A adoção plena do PNCP ainda enfrenta barreiras de infraestrutura digital em entes federativos menores.',
          },
        ],
        citedSources: [
          {
            title: 'Lei nº 14.133/2021 — Lei de Licitações e Contratos Administrativos',
            url: 'https://www.lexml.gov.br',
            excerpt: 'Texto integral consolidado e normas regulamentares do PNCP.',
            sourceSlug: 'lexml',
          },
          {
            title: 'Transparência e Dados Abertos nas Compras Públicas (SciELO)',
            url: 'https://scielo.org',
            excerpt: 'Análise empírica sobre controle social e compras públicas abertas.',
            sourceSlug: 'scielo',
          },
        ],
        practicalActivity: 'Consulte uma licitação recente no PNCP ou dados.gov.br e elabore um parecer crítico avaliando o Estudo Técnico Preliminar à luz do art. 18 da Lei 14.133/2021.',
        mracScore: 0.93,
        mracBreakdown: {
          relevance: 0.95,
          recency: 0.92,
          sourceAuthority: 0.96,
          curriculumFit: 0.94,
          epistemicClarity: 0.91,
          practicalApplicability: 0.89,
        },
        linkType: 'explicita',
        promptVersion: 'mrac-prompt@1.4.0',
        modelUsed: 'editorial-engine-v2',
        tokensConsumed: 1450,
        curatedAt: now,
        publishedAt: now,
        curationChecklist: {
          sourceExists: true,
          metadataChecked: true,
          excerptSupportsClaim: true,
          curriculumAdherence: true,
        },
        creditMinutesAwarded: 30,
      },
      {
        code: 'EU-2026-0419',
        title: 'Grounding e Redução de Alucinações em Sistemas de IA Generativa na Educação Superior',
        subtitle: 'Arquiteturas RAG auditáveis e o papel insubstituível da curadoria humana',
        coverImageUrl: AREA_COVER_IMAGES['tecnologia-da-informacao'],
        summary: 'Revisões recentes no OpenAlex e arXiv demonstram que a citação obrigatória de trechos verificáveis reduz drasticamente afirmações sem lastro, mas exige protocolos Human-in-the-Loop.',
        argumentation: 'Ensinar engenharia de software e inteligência artificial sem rastreabilidade epistêmica cria profissionais despreparados para sistemas críticos em saúde, direito e setor público.',
        areaSlug: 'tecnologia-da-informacao',
        status: 'APPROVED_PUBLISHED',
        verifiedFacts: [
          {
            statement: 'Pipelines de geração aumentada por recuperação (RAG) com verificação de citação reduzem erros factuais em benchmarks acadêmicos abertos.',
            sourceTitle: 'OpenAlex Works API',
            sourceUrl: 'https://openalex.org',
            citationExcerpt: 'Grounded generation paired with explicit citation verification measurably lowers unsupported claims.',
            verified: true,
          },
        ],
        interpretations: [
          {
            claim: 'Checklists humanos estruturados devem compor a arquitetura padrão de plataformas educacionais com IA.',
            rationale: 'Combina a escala da triagem automatizada com a responsabilidade científica humana.',
          },
        ],
        uncertainties: [
          {
            point: 'Cobertura de benchmarks em língua portuguesa',
            note: 'A maioria das avaliações de grounding ainda concentra-se em corpora em inglês.',
          },
        ],
        citedSources: [
          {
            title: 'OpenAlex — Grounded Retrieval-Augmented Generation in Education',
            url: 'https://openalex.org',
            excerpt: 'Síntese de métodos de verificação de citações em LLMs educacionais.',
            sourceSlug: 'openalex',
          },
        ],
        practicalActivity: 'Construa um script de validação que cruze afirmações geradas por LLM contra 3 artigos do arXiv e aponte frases sem evidência direta.',
        mracScore: 0.91,
        mracBreakdown: {
          relevance: 0.93,
          recency: 0.94,
          sourceAuthority: 0.9,
          curriculumFit: 0.89,
          epistemicClarity: 0.91,
          practicalApplicability: 0.88,
        },
        linkType: 'explicita',
        promptVersion: 'mrac-prompt@1.4.0',
        modelUsed: 'editorial-engine-v2',
        tokensConsumed: 1520,
        curatedAt: new Date(now.getTime() - 3600_000),
        publishedAt: new Date(now.getTime() - 3600_000),
        curationChecklist: {
          sourceExists: true,
          metadataChecked: true,
          excerptSupportsClaim: true,
          curriculumAdherence: true,
        },
        creditMinutesAwarded: 30,
      },
      {
        code: 'EU-2026-0420',
        title: 'Relatórios de Sustentabilidade ESG e Governança Corporativa Orientada por Dados Abertos',
        subtitle: 'Padronização IFRS S1/S2 e rastreabilidade socioambiental nos currículos de Administração',
        coverImageUrl: AREA_COVER_IMAGES.administracao,
        summary: 'A convergência regulatória internacional das normas IFRS S1 e S2 transforma a divulgação climática e de governança em requisito auditável para gestão estratégica e finanças.',
        argumentation: 'Cursos de Administração precisam incorporar metodologias quantitativas de auditoria ESG e análise de cadeias produtivas para além de abordagens meramente declaratórias.',
        areaSlug: 'administracao',
        status: 'APPROVED_PUBLISHED',
        verifiedFacts: [
          {
            statement: 'As normas IFRS S1 e S2 estabelecem requisitos globais de divulgação financeira relacionada à sustentabilidade e riscos climáticos.',
            sourceTitle: 'Crossref / DOAJ — Corporate Sustainability Disclosure',
            sourceUrl: 'https://doaj.org',
            citationExcerpt: 'Standardized sustainability disclosure frameworks align climate risk metrics with financial reporting.',
            verified: true,
          },
        ],
        interpretations: [
          {
            claim: 'A adoção de métricas verificáveis reduz o risco de greenwashing e eleva o padrão de governança corporativa.',
            rationale: 'Investidores institucionais e reguladores passam a exigir lastro documental comparável.',
          },
        ],
        uncertainties: [
          {
            point: 'Custo de conformidade para pequenas e médias empresas brasileiras',
            note: 'Modelos proporcionais de reporte para PMEs seguem em fase de regulamentação gradual.',
          },
        ],
        citedSources: [
          {
            title: 'DOAJ — Sustainability Reporting and IFRS S1/S2 Adoption',
            url: 'https://doaj.org',
            excerpt: 'Estudo comparado sobre implementação de métricas ESG auditáveis.',
            sourceSlug: 'doaj',
          },
        ],
        practicalActivity: 'Compare o relatório anual de duas empresas listadas na B3 identificando indicadores verificáveis versus compromissos declaratórios.',
        mracScore: 0.88,
        mracBreakdown: {
          relevance: 0.9,
          recency: 0.89,
          sourceAuthority: 0.88,
          curriculumFit: 0.87,
          epistemicClarity: 0.88,
          practicalApplicability: 0.86,
        },
        linkType: 'explicita',
        promptVersion: 'mrac-prompt@1.4.0',
        modelUsed: 'editorial-engine-v2',
        tokensConsumed: 1390,
        curatedAt: new Date(now.getTime() - 7200_000),
        publishedAt: new Date(now.getTime() - 7200_000),
        curationChecklist: {
          sourceExists: true,
          metadataChecked: true,
          excerptSupportsClaim: true,
          curriculumAdherence: true,
        },
        creditMinutesAwarded: 30,
      },
      {
        code: 'EU-2026-0421',
        title: 'Jornalismo de Dados e Verificação Forense de Fontes Públicas na Era da Mídia Sintética',
        subtitle: 'Protocolos abertos de checagem de fatos e rastreabilidade documental em redações',
        coverImageUrl: AREA_COVER_IMAGES.jornalismo,
        summary: 'A proliferação de conteúdos sintéticos exige que a formação em Jornalismo combine técnicas de investigação em bases abertas (dados.gov.br, BDTD) com auditoria transparente de fontes.',
        argumentation: 'Separar rigorosamente fato verificado, interpretação editorial e incerteza aberta deixa de ser apenas boa prática estilística e torna-se infraestrutura de confiança pública.',
        areaSlug: 'jornalismo',
        status: 'APPROVED_PUBLISHED',
        verifiedFacts: [
          {
            statement: 'Portais públicos brasileiros de dados abertos permitem auditoria independente de políticas públicas e orçamentos por redações e pesquisadores.',
            sourceTitle: 'Portal Brasileiro de Dados Abertos',
            sourceUrl: 'https://dados.gov.br',
            citationExcerpt: 'Conjuntos de dados abertos governamentais disponíveis para reutilização e controle social.',
            verified: true,
          },
        ],
        interpretations: [
          {
            claim: 'A publicação do log de verificação junto à reportagem amplia a credibilidade editorial perante leitores críticos.',
            rationale: 'Permite reprodutibilidade jornalística semelhante à revisão por pares científica.',
          },
        ],
        uncertainties: [
          {
            point: 'Limites técnicos de detecção automática de áudio e vídeo sintéticos',
            note: 'Ferramentas automáticas ainda apresentam taxas relevantes de falsos positivos e falsos negativos.',
          },
        ],
        citedSources: [
          {
            title: 'Portal Brasileiro de Dados Abertos — Catálogo Federal',
            url: 'https://dados.gov.br',
            excerpt: 'Base pública para jornalismo investigativo orientado por dados.',
            sourceSlug: 'dados-gov-br',
          },
        ],
        practicalActivity: 'Escolha um conjunto de dados em dados.gov.br, reproduza uma checagem factual em 5 passos e documente explicitamente as lacunas dos dados.',
        mracScore: 0.9,
        mracBreakdown: {
          relevance: 0.92,
          recency: 0.91,
          sourceAuthority: 0.89,
          curriculumFit: 0.9,
          epistemicClarity: 0.92,
          practicalApplicability: 0.87,
        },
        linkType: 'explicita',
        promptVersion: 'mrac-prompt@1.4.0',
        modelUsed: 'editorial-engine-v2',
        tokensConsumed: 1410,
        curatedAt: new Date(now.getTime() - 10800_000),
        publishedAt: new Date(now.getTime() - 10800_000),
        curationChecklist: {
          sourceExists: true,
          metadataChecked: true,
          excerptSupportsClaim: true,
          curriculumAdherence: true,
        },
        creditMinutesAwarded: 30,
      },
      {
        code: 'EU-2026-0501',
        title: 'Diretrizes Clínicas Abertas e Medicina Baseada em Evidências na Atenção Primária',
        subtitle: 'Rascunho gerado pelo Motor Editorial — aguardando revisão humana',
        coverImageUrl: AREA_COVER_IMAGES.medicina,
        summary: 'Síntese preliminar sobre uso de revisões sistemáticas indexadas no PubMed e SciELO para atualização de protocolos clínicos na graduação em Medicina.',
        argumentation: 'A integração de protocolos atualizados do SUS com evidências internacionais requer validação cuidadosa de aplicabilidade epidemiológica local antes da publicação no Feed.',
        areaSlug: 'medicina',
        status: 'DRAFT_PENDING_CURATION',
        verifiedFacts: [
          {
            statement: 'PubMed/NCBI e SciELO disponibilizam metadados abertos de ensaios clínicos e revisões sistemáticas relevantes para saúde coletiva.',
            sourceTitle: 'PubMed / NCBI',
            sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov',
            citationExcerpt: 'Indexação diária de literatura biomédica revisada por pares.',
            verified: true,
          },
        ],
        interpretations: [
          {
            claim: 'A leitura crítica de evidências clínicas deve ser integrada desde os semestres iniciais.',
            rationale: 'Fortalece autonomia clínica e atualização baseada em revisão sistemática.',
          },
        ],
        uncertainties: [
          {
            point: 'Pendente validação humana dos descritores DeCS/MeSH e protocolos vigentes do Ministério da Saúde',
            note: 'Rascunho automático aguardando checklist de curadoria.',
          },
        ],
        citedSources: [
          {
            title: 'PubMed / NCBI — Evidence-Based Primary Care Guidelines',
            url: 'https://pubmed.ncbi.nlm.nih.gov',
            excerpt: 'Revisão de diretrizes clínicas de atenção primária.',
            sourceSlug: 'pubmed-ncbi',
          },
        ],
        mracScore: 0.86,
        mracBreakdown: {
          relevance: 0.88,
          recency: 0.85,
          sourceAuthority: 0.91,
          curriculumFit: 0.84,
          epistemicClarity: 0.86,
          practicalApplicability: 0.82,
        },
        linkType: 'explicita',
        promptVersion: 'mrac-prompt@1.4.0',
        modelUsed: 'editorial-engine-v2',
        tokensConsumed: 1380,
      },
    ];

    for (const unit of initialUnits) {
      await this.prisma.studyUnit.upsert({
        where: { code: unit.code },
        update: {},
        create: unit,
      });
    }
  }

  async listFeed(
    viewerUserId: string | null,
    filters: {
      area?: string;
      programId?: string;
      componentId?: string;
      sort?: 'recent' | 'stars';
      q?: string;
      page?: number;
      limit?: number;
    },
  ): Promise<PaginatedResponse<StudyUnitItem>> {
    await this.ensureInitialEditorialCatalog();
    const areas = await this.ensureDefaultAreas();
    const areaMap = new Map(areas.map((a) => [a.slug, a.name]));
    const { page, limit } = clampPage(filters.page, filters.limit, 12, 48);

    const where: Prisma.StudyUnitWhereInput = {
      status: 'APPROVED_PUBLISHED',
      ...(filters.area ? { areaSlug: filters.area } : {}),
      ...(filters.programId ? { programId: filters.programId } : {}),
      ...(filters.componentId ? { componentId: filters.componentId } : {}),
    };

    const queryText = filters.q?.trim() ?? '';
    const needsInMemory = queryText.length > 0 || filters.sort === 'stars';

    if (!needsInMemory) {
      const [total, rows] = await Promise.all([
        this.prisma.studyUnit.count({ where }),
        this.prisma.studyUnit.findMany({
          where,
          include: STUDY_UNIT_INCLUDE,
          orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
          skip: (page - 1) * limit,
          take: limit,
        }),
      ]);
      return toPage(rows.map((u) => this.toStudyUnitItem(u, viewerUserId, areaMap)), page, limit, total);
    }

    // Busca híbrida (lexical + semântica) e ordenação por estrelas dependem de pontuação em memória.
    const units = await this.prisma.studyUnit.findMany({
      where,
      include: STUDY_UNIT_INCLUDE,
      orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
    });
    let filteredUnits = units;
    if (queryText.length > 0) {
      const lowerQ = queryText.toLowerCase();
      const qVec = computeTextEmbedding(queryText);
      const scored = units
        .map((u) => {
          const lexicalHit =
            u.title.toLowerCase().includes(lowerQ) ||
            u.summary.toLowerCase().includes(lowerQ) ||
            u.code.toLowerCase().includes(lowerQ) ||
            u.argumentation.toLowerCase().includes(lowerQ);
          const storedVec = Array.isArray(u.embeddingVector)
            ? (u.embeddingVector as number[])
            : computeTextEmbedding(`${u.title} ${u.summary} ${u.areaSlug}`);
          const semScore = cosineSimilarity(qVec, storedVec);
          const hybridScore = (lexicalHit ? 1.0 : 0) + semScore;
          return { u, lexicalHit, semScore, hybridScore };
        })
        .filter((entry) => entry.lexicalHit || entry.semScore >= 0.22)
        .sort((a, b) => b.hybridScore - a.hybridScore);
      filteredUnits = scored.map((s) => s.u);
    }

    const mapped = filteredUnits.map((u) => this.toStudyUnitItem(u, viewerUserId, areaMap));
    if (filters.sort === 'stars') {
      mapped.sort((a, b) => b.starCount - a.starCount || b.mracScore - a.mracScore);
    }
    return toPage(mapped.slice((page - 1) * limit, page * limit), page, limit, mapped.length);
  }

  /** Query comum da fila pública de rascunhos e da fila de curadoria (cards resumidos, paginados). */
  private async queryDraftCards(
    baseWhere: Prisma.StudyUnitWhereInput,
    filters: DraftQueryFilters,
  ): Promise<PaginatedResponse<DraftCardItem>> {
    const areas = await this.ensureDefaultAreas();
    const areaMap = new Map(areas.map((a) => [a.slug, a.name]));
    const { page, limit } = clampPage(filters.page, filters.limit, 12, 48);
    const q = filters.q?.trim();
    const and: Prisma.StudyUnitWhereInput[] = [baseWhere];
    if (filters.area) and.push({ areaSlug: filters.area });
    if (filters.programId) and.push({ programId: filters.programId });
    if (filters.componentId) and.push({ componentId: filters.componentId });
    if (filters.band === 'priority') and.push({ mracScore: { gte: 0.75 } });
    if (filters.band === 'ordinary') and.push({ mracScore: { gte: 0.55, lt: 0.75 } });
    if (q) {
      // Busca por fonte (título/periódico/DOI dentro de cited_sources JSONB) via SQL, sem acentos
      const sourceHits = await this.prisma.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM study_units
        WHERE lower(public.f_unaccent(title || ' ' || summary || ' ' || code || ' ' || cited_sources::text)) LIKE lower(public.f_unaccent(${`%${q}%`}))
        LIMIT 500`;
      and.push({
        OR: [
          ...(sourceHits.length > 0 ? [{ id: { in: sourceHits.map((r) => r.id) } }] : []),
          { engine: { name: { contains: q, mode: 'insensitive' } } },
          { component: { name: { contains: q, mode: 'insensitive' } } },
        ],
      });
    }
    const where: Prisma.StudyUnitWhereInput = { AND: and };
    const orderBy: Prisma.StudyUnitOrderByWithRelationInput[] =
      filters.sort === 'mrac_desc'
        ? [{ mracScore: 'desc' }, { createdAt: 'desc' }]
        : filters.sort === 'oldest'
          ? [{ createdAt: 'asc' }]
          : [{ createdAt: 'desc' }];
    const [total, rows] = await Promise.all([
      this.prisma.studyUnit.count({ where }),
      this.prisma.studyUnit.findMany({
        where,
        include: STUDY_UNIT_INCLUDE,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    return toPage(rows.map((u) => this.toDraftCard(u, areaMap)), page, limit, total);
  }

  async listDrafts(
    _viewerUserId: string | null,
    filters: DraftQueryFilters,
  ): Promise<PaginatedResponse<DraftCardItem>> {
    await this.ensureInitialEditorialCatalog();
    return this.queryDraftCards({ status: 'DRAFT_PENDING_CURATION' }, filters);
  }

  private toDraftCard(
    u: {
      id: string;
      code: string;
      title: string;
      summary: string;
      areaSlug: string;
      componentId: string | null;
      mracScore: number;
      citedSources: unknown;
      createdAt: Date;
      component: { name: string } | null;
      program: { name: string } | null;
    },
    areaMap: Map<string, string>,
  ): DraftCardItem {
    const sources = Array.isArray(u.citedSources) ? (u.citedSources as StudyUnitCitedSource[]) : [];
    const primary = sources[0] ?? null;
    const score100 = Math.round(u.mracScore * 1000) / 10;
    return {
      id: u.id,
      code: u.code,
      title: u.title,
      areaSlug: u.areaSlug,
      areaName: areaMap.get(u.areaSlug) ?? u.areaSlug,
      componentId: u.componentId,
      componentName: u.component?.name ?? null,
      programName: u.program?.name ?? null,
      summaryExcerpt: truncateAtWord(u.summary, 280),
      mracScore: score100,
      mracBand: score100 >= 75 ? 'PRIORITY' : 'ORDINARY',
      primarySourceTitle: primary?.title ?? null,
      primarySourceVenue: primary?.venue ?? null,
      primarySourceYear: primary?.year ?? null,
      primarySourceUrl: primary?.url ?? null,
      createdAt: u.createdAt.toISOString(),
    };
  }

  async getUnitDetail(
    unitId: string,
    viewerUserId: string | null,
  ): Promise<{ unit: StudyUnitItem; auditLogs: AuditLogItem[] }> {
    const areas = await this.ensureDefaultAreas();
    const areaMap = new Map(areas.map((a) => [a.slug, a.name]));

    const u = await this.prisma.studyUnit.findFirst({
      where: {
        OR: [{ id: unitId }, { code: unitId }],
      },
      include: STUDY_UNIT_INCLUDE,
    });

    if (!u) throw new NotFoundException('Unidade de Estudo não encontrada.');

    const logs = await this.prisma.auditLog.findMany({
      where: { targetType: 'StudyUnit', targetId: u.id },
      include: { actor: { select: { email: true } } },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });

    return {
      unit: this.toStudyUnitItem(u, viewerUserId, areaMap),
      auditLogs: logs.map((l) => ({
        id: l.id,
        actorUserId: l.actorUserId,
        actorEmail: l.actor?.email ?? null,
        organizationId: l.organizationId,
        action: l.action,
        targetType: l.targetType,
        targetId: l.targetId,
        metadata: l.metadata,
        createdAt: l.createdAt.toISOString(),
      })),
    };
  }

  async toggleStar(unitId: string, userId: string): Promise<{ starred: boolean; starCount: number }> {
    const unit = await this.prisma.studyUnit.findUnique({
      where: { id: unitId },
      select: { id: true, status: true },
    });
    if (!unit) throw new NotFoundException('Unidade de Estudo não encontrada.');

    const existing = await this.prisma.studyUnitStar.findUnique({
      where: { unitId_userId: { unitId, userId } },
    });

    let starred = false;
    if (existing) {
      await this.prisma.studyUnitStar.delete({ where: { id: existing.id } });
      starred = false;
    } else {
      await this.prisma.studyUnitStar.create({ data: { unitId, userId } });
      starred = true;
    }

    const starCount = await this.prisma.studyUnitStar.count({ where: { unitId } });
    return { starred, starCount };
  }

  // ==========================================
  // DEBATES NA PÁGINA DA UNIDADE (MINHAS TURMAS)
  // ==========================================

  async listUnitComments(
    unitId: string,
    viewerUserId: string | null,
    classId?: string,
  ): Promise<StudyUnitCommentItem[]> {
    const unit = await this.prisma.studyUnit.findFirst({
      where: { OR: [{ id: unitId }, { code: unitId }] },
      select: { id: true },
    });
    if (!unit) throw new NotFoundException('Unidade de Estudo não encontrada.');
    const resolvedUnitId = unit.id;

    let canSeeHidden = false;
    if (viewerUserId) {
      const user = await this.prisma.user.findUnique({
        where: { id: viewerUserId },
        select: { isHubAdmin: true },
      });
      if (user?.isHubAdmin) {
        canSeeHidden = true;
      } else if (classId) {
        const cm = await this.prisma.classMembership.findUnique({
          where: { classId_userId: { classId, userId: viewerUserId } },
          select: { role: true },
        });
        if (cm?.role === 'TEACHER') canSeeHidden = true;
      }
    }

    const comments = await this.prisma.studyUnitComment.findMany({
      where: {
        unitId: resolvedUnitId,
        ...(classId ? { classId } : {}),
        ...(canSeeHidden ? {} : { isHidden: false }),
      },
      include: { author: { select: { fullName: true } } },
      orderBy: { createdAt: 'asc' },
    });

    return comments.map((c) => ({
      id: c.id,
      unitId: c.unitId,
      classId: c.classId,
      authorUserId: c.authorUserId,
      authorName: c.author.fullName,
      parentId: c.parentId,
      content: c.content,
      suggestedSourceUrl: c.suggestedSourceUrl,
      isHidden: c.isHidden,
      createdAt: c.createdAt.toISOString(),
    }));
  }

  async createUnitComment(
    unitId: string,
    userId: string,
    dto: CreateUnitCommentDto,
  ): Promise<StudyUnitCommentItem> {
    const unit = await this.prisma.studyUnit.findUnique({
      where: { id: unitId },
      select: { id: true, organizationId: true },
    });
    if (!unit) throw new NotFoundException('Unidade de Estudo não encontrada.');

    if (dto.classId) {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { isHubAdmin: true },
      });
      if (!user?.isHubAdmin) {
        const membership = await this.prisma.classMembership.findUnique({
          where: { classId_userId: { classId: dto.classId, userId } },
        });
        if (!membership) {
          throw new ForbiddenException('Apenas membros desta turma podem participar do debate.');
        }
      }
    }

    const created = await this.prisma.studyUnitComment.create({
      data: {
        unitId,
        classId: dto.classId ?? null,
        authorUserId: userId,
        parentId: dto.parentId ?? null,
        content: dto.content.trim(),
        suggestedSourceUrl: dto.suggestedSourceUrl?.trim() || null,
      },
      include: { author: { select: { fullName: true } } },
    });

    return {
      id: created.id,
      unitId: created.unitId,
      classId: created.classId,
      authorUserId: created.authorUserId,
      authorName: created.author.fullName,
      parentId: created.parentId,
      content: created.content,
      suggestedSourceUrl: created.suggestedSourceUrl,
      isHidden: created.isHidden,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async moderateUnitComment(
    unitId: string,
    commentId: string,
    actorUserId: string,
    dto: ModerateCommentDto,
  ): Promise<StudyUnitCommentItem> {
    const comment = await this.prisma.studyUnitComment.findFirst({
      where: { id: commentId, unitId },
      include: { courseClass: { select: { organizationId: true } } },
    });
    if (!comment) throw new NotFoundException('Comentário não encontrado.');

    const actor = await this.prisma.user.findUnique({
      where: { id: actorUserId },
      select: { isHubAdmin: true },
    });

    if (!actor?.isHubAdmin) {
      let allowed = false;
      if (comment.classId) {
        const cm = await this.prisma.classMembership.findUnique({
          where: { classId_userId: { classId: comment.classId, userId: actorUserId } },
        });
        if (cm?.role === 'TEACHER') allowed = true;
        if (!allowed && comment.courseClass?.organizationId) {
          const om = await this.prisma.organizationMembership.findUnique({
            where: {
              organizationId_userId: {
                organizationId: comment.courseClass.organizationId,
                userId: actorUserId,
              },
            },
          });
          if (om?.status === 'ACTIVE' && (om.role === 'ADMIN' || om.role === 'FACULTY')) {
            allowed = true;
          }
        }
      }
      if (!allowed) {
        throw new ForbiddenException('Apenas docentes da turma ou administradores podem moderar debates.');
      }
    }

    const updated = await this.prisma.studyUnitComment.update({
      where: { id: commentId },
      data: { isHidden: dto.isHidden },
      include: { author: { select: { fullName: true } } },
    });

    await this.prisma.auditLog.create({
      data: {
        actorUserId,
        action: dto.isHidden ? 'editorial.comment.hidden' : 'editorial.comment.restored',
        targetType: 'StudyUnit',
        targetId: unitId,
        metadata: { commentId, classId: comment.classId },
      },
    });

    return {
      id: updated.id,
      unitId: updated.unitId,
      classId: updated.classId,
      authorUserId: updated.authorUserId,
      authorName: updated.author.fullName,
      parentId: updated.parentId,
      content: updated.content,
      suggestedSourceUrl: updated.suggestedSourceUrl,
      isHidden: updated.isHidden,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  // ==========================================
  // COMPARTILHAMENTO DE UNIDADES EM TURMAS
  // ==========================================

  async listClassStudyUnits(
    classId: string,
    userId: string,
  ): Promise<ClassStudyUnitItem[]> {
    const courseClass = await this.prisma.courseClass.findUnique({
      where: { id: classId },
      select: { id: true, organizationId: true },
    });
    if (!courseClass) throw new NotFoundException('Turma não encontrada.');

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isHubAdmin: true },
    });
    if (!user?.isHubAdmin) {
      const [cm, om] = await Promise.all([
        this.prisma.classMembership.findUnique({
          where: { classId_userId: { classId, userId } },
        }),
        this.prisma.organizationMembership.findUnique({
          where: { organizationId_userId: { organizationId: courseClass.organizationId, userId } },
        }),
      ]);
      if (!cm && !(om?.status === 'ACTIVE' && om.role === 'ADMIN')) {
        throw new ForbiddenException('Acesso restrito aos membros desta turma.');
      }
    }

    const areas = await this.ensureDefaultAreas();
    const areaMap = new Map(areas.map((a) => [a.slug, a.name]));

    const shares = await this.prisma.classStudyUnit.findMany({
      where: { classId },
      include: {
        sharedBy: { select: { fullName: true } },
        unit: {
          include: {
            organization: { select: { name: true } },
            program: { select: { name: true } },
            component: { select: { name: true } },
            engine: { select: { name: true } },
            curatedBy: {
              select: {
                id: true,
                fullName: true,
                lattesUrl: true,
                githubUrl: true,
                linkedinUrl: true,
              },
            },
            stars: { select: { userId: true } },
            _count: { select: { comments: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return shares.map((s) => ({
      id: s.id,
      classId: s.classId,
      unitId: s.unitId,
      note: s.note,
      sharedByName: s.sharedBy.fullName,
      createdAt: s.createdAt.toISOString(),
      unit: this.toStudyUnitItem(s.unit, userId, areaMap),
    }));
  }

  async shareUnitToClass(
    classId: string,
    userId: string,
    dto: ShareUnitToClassDto,
  ): Promise<ClassStudyUnitItem> {
    const courseClass = await this.prisma.courseClass.findUnique({
      where: { id: classId },
      select: { id: true, organizationId: true },
    });
    if (!courseClass) throw new NotFoundException('Turma não encontrada.');

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isHubAdmin: true },
    });

    if (!user?.isHubAdmin) {
      const [cm, om] = await Promise.all([
        this.prisma.classMembership.findUnique({
          where: { classId_userId: { classId, userId } },
        }),
        this.prisma.organizationMembership.findUnique({
          where: { organizationId_userId: { organizationId: courseClass.organizationId, userId } },
        }),
      ]);
      const isTeacher = cm?.role === 'TEACHER';
      const isOrgManager = om?.status === 'ACTIVE' && (om.role === 'ADMIN' || om.role === 'FACULTY');
      if (!isTeacher && !isOrgManager) {
        throw new ForbiddenException('Apenas docentes ou administradores podem enviar Unidades para a turma.');
      }
    }

    const unit = await this.prisma.studyUnit.findUnique({
      where: { id: dto.unitId },
      select: { id: true, status: true },
    });
    if (!unit) throw new NotFoundException('Unidade de Estudo não encontrada.');

    const share = await this.prisma.classStudyUnit.upsert({
      where: { classId_unitId: { classId, unitId: dto.unitId } },
      update: { note: dto.note?.trim() || null },
      create: {
        classId,
        unitId: dto.unitId,
        sharedByUserId: userId,
        note: dto.note?.trim() || null,
      },
      include: {
        sharedBy: { select: { fullName: true } },
        unit: {
          include: {
            organization: { select: { name: true } },
            program: { select: { name: true } },
            component: { select: { name: true } },
            engine: { select: { name: true } },
            curatedBy: {
              select: {
                id: true,
                fullName: true,
                lattesUrl: true,
                githubUrl: true,
                linkedinUrl: true,
              },
            },
            stars: { select: { userId: true } },
            _count: { select: { comments: true } },
          },
        },
      },
    });

    const areas = await this.ensureDefaultAreas();
    const areaMap = new Map(areas.map((a) => [a.slug, a.name]));

    return {
      id: share.id,
      classId: share.classId,
      unitId: share.unitId,
      note: share.note,
      sharedByName: share.sharedBy.fullName,
      createdAt: share.createdAt.toISOString(),
      unit: this.toStudyUnitItem(share.unit, userId, areaMap),
    };
  }

  // ==========================================
  // 4. COMUNIDADE & 6. MOTORES EDITORIAIS
  // ==========================================

  async assertCanManageEngines(userId: string): Promise<void> {
    const mode = getDeploymentMode();
    if (mode === 'self-hosted') return;

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        isHubAdmin: true,
        cloudPlanActive: true,
        collaboratorStatus: true,
        memberships: {
          where: { status: 'ACTIVE', role: { in: ['FACULTY', 'ADMIN'] } },
          select: { id: true },
        },
      },
    });

    if (!user) throw new ForbiddenException('Usuário não encontrado.');
    if (
      user.isHubAdmin ||
      user.cloudPlanActive ||
      user.collaboratorStatus === 'APPROVED' ||
      user.memberships.length > 0
    ) {
      return;
    }

    throw new ForbiddenException(
      'Criação/execução de Motores Editoriais na Cloud exige plano ativo, selo de Colaborador aprovado ou vínculo Docente/Institucional.',
    );
  }

  async listMyEngines(userId: string): Promise<EditorialEngineItem[]> {
    const memberships = await this.prisma.organizationMembership.findMany({
      where: { userId, status: 'ACTIVE' },
      select: { organizationId: true },
    });
    const orgIds = memberships.map((m) => m.organizationId);

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isHubAdmin: true },
    });

    const engines = await this.prisma.editorialEngine.findMany({
      where: user?.isHubAdmin
        ? {}
        : {
            OR: [
              { ownerUserId: userId },
              ...(orgIds.length > 0 ? [{ organizationId: { in: orgIds } }] : []),
            ],
          },
      include: ENGINE_INCLUDE,
      orderBy: { updatedAt: 'desc' },
    });

    return engines.map((e) => this.toEngineItem(e));
  }

  async listCommunityEngines(includePending = false): Promise<EditorialEngineItem[]> {
    const engines = await this.prisma.editorialEngine.findMany({
      where: includePending
        ? { visibility: { in: ['COMMUNITY_APPROVED', 'COMMUNITY_PENDING'] } }
        : { visibility: 'COMMUNITY_APPROVED' },
      include: ENGINE_INCLUDE,
      orderBy: { updatedAt: 'desc' },
    });

    return engines.map((e) => this.toEngineItem(e));
  }

  async createEngine(userId: string, dto: CreateEngineDto): Promise<EditorialEngineItem> {
    await this.assertCanManageEngines(userId);
    if (dto.termsAccepted !== true) {
      throw new BadRequestException(
        'É obrigatório ler e aceitar os Termos de Uso Ético, Direitos Autorais e Conformidade Legal antes de criar o Motor Editorial.',
      );
    }
    const slug = `${slugify(dto.name)}-${Date.now().toString(36).slice(-4)}`;

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isHubAdmin: true },
    });

    const cadence = dto.cadence ?? 'WEEKLY';
    const promptVersion = dto.promptVersion?.trim() || 'v1.0.0';
    const extractionPrompt = dto.extractionPrompt?.trim() || DEFAULT_EXTRACTION_PROMPT;
    const mracScoringPrompt = dto.mracScoringPrompt?.trim() || DEFAULT_MRAC_SCORING_PROMPT;
    const synthesisPrompt = dto.synthesisPrompt?.trim() || DEFAULT_SYNTHESIS_PROMPT;
    const now = new Date();
    const shouldRunInitialTest = Boolean(dto.runInitialTest);

    const created = await this.prisma.editorialEngine.create({
      data: {
        slug,
        name: dto.name.trim(),
        description: dto.description.trim(),
        areaSlug: dto.areaSlug.trim(),
        ownerUserId: userId,
        organizationId: dto.organizationId ?? null,
        sourceSlugs: dto.sourceSlugs,
        promptTemplate: dto.promptTemplate.trim(),
        promptVersion,
        modelName: dto.modelName?.trim() || 'editorial-engine-v2',
        mracWeights: (dto.mracWeights ?? DEFAULT_MRAC_WEIGHTS) as unknown as Prisma.InputJsonValue,
        rules: (dto.rules ?? {}) as unknown as Prisma.InputJsonValue,
        visibility: dto.visibility === 'COMMUNITY_PENDING' ? 'COMMUNITY_PENDING' : 'PRIVATE',
        cadence,
        cronSchedule: cadenceToCron(cadence),
        status: shouldRunInitialTest ? 'RUNNING_INITIAL_TEST' : 'ACTIVE',
        runInitialTest: shouldRunInitialTest,
        nextRunAt: computeNextRunAt(cadence, now),
        curriculumContext: dto.curriculumContext?.trim() || null,
        linkedProgramIds: dto.linkedProgramIds ?? [],
        linkedComponentIds: dto.linkedComponentIds ?? [],
        filters: (dto.filters ?? {
          languages: ['pt', 'en', 'es'],
          windowDays: 14,
          includeKeywords: [],
          excludeKeywords: [],
          requirePersistentId: true,
        }) as Prisma.InputJsonValue,
        extractionPrompt,
        mracScoringPrompt,
        synthesisPrompt,
        termsAcceptedAt: dto.termsAccepted ? now : null,
        termsVersion: dto.termsAccepted ? dto.termsVersion?.trim() || CURRENT_TERMS_VERSION : null,
        institutionApproved: Boolean(user?.isHubAdmin || !dto.organizationId),
      },
      include: {
        owner: { select: { fullName: true, lattesUrl: true, githubUrl: true } },
        organization: { select: { name: true } },
        _count: { select: { studyUnits: true } },
      },
    });

    // Save initial versioned prompts for audit trail
    await this.prisma.promptVersion.createMany({
      data: [
        {
          engineId: created.id,
          stage: 'extraction_prompt',
          version: promptVersion,
          content: extractionPrompt,
          isActive: true,
          createdById: userId,
        },
        {
          engineId: created.id,
          stage: 'mrac_scoring_prompt',
          version: promptVersion,
          content: mracScoringPrompt,
          isActive: true,
          createdById: userId,
        },
        {
          engineId: created.id,
          stage: 'synthesis_prompt',
          version: promptVersion,
          content: synthesisPrompt,
          isActive: true,
          createdById: userId,
        },
      ],
    });

    await this.prisma.auditLog.create({
      data: {
        actorUserId: userId,
        organizationId: dto.organizationId ?? null,
        action: 'editorial.engine.created',
        targetType: 'EditorialEngine',
        targetId: created.id,
        metadata: {
          name: created.name,
          areaSlug: created.areaSlug,
          sources: created.sourceSlugs,
          cadence,
          termsVersion: created.termsVersion,
          runInitialTest: shouldRunInitialTest,
        },
      },
    });

    if (shouldRunInitialTest) {
      if (isTestRuntime()) {
        await this.pautaPipeline.runEnginePipeline(created.id, userId, {
          isInitialTest: true,
          maxPautas: 3,
        });
      } else {
        await this.editorialWorker.enqueueEngineRun({
          engineId: created.id,
          actorUserId: userId,
          isInitialTest: true,
          maxPautas: 3,
        });
      }
    }

    return this.toEngineItem(created);
  }

  async updateEngine(
    userId: string,
    engineId: string,
    dto: UpdateEngineDto,
  ): Promise<EditorialEngineItem> {
    const engine = await this.prisma.editorialEngine.findUnique({ where: { id: engineId } });
    if (!engine) throw new NotFoundException('Motor Editorial não encontrado.');

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isHubAdmin: true },
    });
    if (engine.ownerUserId !== userId && !user?.isHubAdmin) {
      throw new ForbiddenException('Apenas o autor do motor ou Admin Hub pode editá-lo.');
    }

    const nextCadence = dto.cadence ?? (engine.cadence as 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'MANUAL');
    const nextVersion = dto.promptVersion?.trim() || engine.promptVersion;

    const updated = await this.prisma.editorialEngine.update({
      where: { id: engineId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.areaSlug !== undefined ? { areaSlug: dto.areaSlug.trim() } : {}),
        ...(dto.sourceSlugs !== undefined ? { sourceSlugs: dto.sourceSlugs } : {}),
        ...(dto.promptTemplate !== undefined ? { promptTemplate: dto.promptTemplate.trim() } : {}),
        ...(dto.promptVersion !== undefined ? { promptVersion: nextVersion } : {}),
        ...(dto.modelName !== undefined ? { modelName: dto.modelName.trim() } : {}),
        ...(dto.cadence !== undefined
          ? {
              cadence: nextCadence,
              cronSchedule: cadenceToCron(nextCadence),
              nextRunAt: computeNextRunAt(nextCadence),
            }
          : {}),
        ...(dto.curriculumContext !== undefined
          ? { curriculumContext: dto.curriculumContext.trim() || null }
          : {}),
        ...(dto.extractionPrompt !== undefined
          ? { extractionPrompt: dto.extractionPrompt.trim() }
          : {}),
        ...(dto.mracScoringPrompt !== undefined
          ? { mracScoringPrompt: dto.mracScoringPrompt.trim() }
          : {}),
        ...(dto.synthesisPrompt !== undefined
          ? { synthesisPrompt: dto.synthesisPrompt.trim() }
          : {}),
        ...(dto.filters !== undefined
          ? { filters: dto.filters as unknown as Prisma.InputJsonValue }
          : {}),
        ...(dto.mracWeights !== undefined
          ? { mracWeights: dto.mracWeights as unknown as Prisma.InputJsonValue }
          : {}),
        ...(dto.rules !== undefined ? { rules: dto.rules as unknown as Prisma.InputJsonValue } : {}),
      },
      include: {
        owner: { select: { fullName: true, lattesUrl: true, githubUrl: true } },
        organization: { select: { name: true } },
        _count: { select: { studyUnits: true } },
      },
    });

    // Record new PromptVersion entries whenever specialized prompts are updated
    const promptUpdates: Array<{ stage: string; content: string }> = [];
    if (dto.extractionPrompt !== undefined && dto.extractionPrompt.trim() !== engine.extractionPrompt) {
      promptUpdates.push({ stage: 'extraction_prompt', content: dto.extractionPrompt.trim() });
    }
    if (dto.mracScoringPrompt !== undefined && dto.mracScoringPrompt.trim() !== engine.mracScoringPrompt) {
      promptUpdates.push({ stage: 'mrac_scoring_prompt', content: dto.mracScoringPrompt.trim() });
    }
    if (dto.synthesisPrompt !== undefined && dto.synthesisPrompt.trim() !== engine.synthesisPrompt) {
      promptUpdates.push({ stage: 'synthesis_prompt', content: dto.synthesisPrompt.trim() });
    }

    for (const pu of promptUpdates) {
      await this.prisma.promptVersion.updateMany({
        where: { engineId, stage: pu.stage, isActive: true },
        data: { isActive: false },
      });
      await this.prisma.promptVersion.create({
        data: {
          engineId,
          stage: pu.stage,
          version: nextVersion,
          content: pu.content,
          isActive: true,
          createdById: userId,
        },
      });
    }

    return this.toEngineItem(updated);
  }

  async exportEngine(engineId: string, requesterUserId?: string | null) {
    const engine = await this.prisma.editorialEngine.findUnique({
      where: { id: engineId },
      include: { owner: { select: { fullName: true } } },
    });
    if (!engine) throw new NotFoundException('Motor Editorial não encontrado.');

    if (engine.visibility !== 'COMMUNITY_APPROVED') {
      if (!requesterUserId) {
        throw new ForbiddenException(
          'Apenas Motores aprovados na Comunidade podem ser exportados publicamente.',
        );
      }
      await this.assertEngineAccess(requesterUserId, engine, 'exportar');
    }

    return {
      schemaVersion: 'ementaris-engine/1.0',
      exportedAt: new Date().toISOString(),
      originalId: engine.id,
      originalAuthor: engine.owner.fullName,
      name: engine.name,
      description: engine.description,
      areaSlug: engine.areaSlug,
      sourceSlugs: engine.sourceSlugs,
      promptTemplate: engine.promptTemplate,
      promptVersion: engine.promptVersion,
      modelName: engine.modelName,
      mracWeights: asMracBreakdown(engine.mracWeights),
      rules: engine.rules,
    };
  }

  async importEngine(userId: string, dto: ImportEngineDto): Promise<EditorialEngineItem> {
    await this.assertCanManageEngines(userId);
    const slug = `${slugify(dto.name)}-imp-${Date.now().toString(36).slice(-4)}`;

    const created = await this.prisma.editorialEngine.create({
      data: {
        slug,
        name: dto.name.trim(),
        description: dto.description.trim(),
        areaSlug: dto.areaSlug.trim(),
        ownerUserId: userId,
        sourceSlugs: dto.sourceSlugs,
        promptTemplate: dto.promptTemplate.trim(),
        promptVersion: dto.promptVersion?.trim() || 'mrac-prompt@1.4.0',
        modelName: dto.modelName?.trim() || 'editorial-engine-v2',
        mracWeights: (dto.mracWeights ?? DEFAULT_MRAC_WEIGHTS) as unknown as Prisma.InputJsonValue,
        rules: (dto.rules ?? {}) as unknown as Prisma.InputJsonValue,
        visibility: 'PRIVATE',
        institutionApproved: true,
        importedFromId: dto.importedFromId ?? null,
      },
      include: {
        owner: { select: { fullName: true, lattesUrl: true, githubUrl: true } },
        organization: { select: { name: true } },
        _count: { select: { studyUnits: true } },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorUserId: userId,
        action: 'editorial.engine.imported',
        targetType: 'EditorialEngine',
        targetId: created.id,
        metadata: { importedFromId: dto.importedFromId ?? null, name: created.name },
      },
    });

    return this.toEngineItem(created);
  }

  async submitEngineToCommunity(userId: string, engineId: string): Promise<EditorialEngineItem> {
    const engine = await this.prisma.editorialEngine.findUnique({ where: { id: engineId } });
    if (!engine) throw new NotFoundException('Motor Editorial não encontrado.');

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isHubAdmin: true, collaboratorStatus: true },
    });

    if (engine.ownerUserId !== userId && !user?.isHubAdmin) {
      throw new ForbiddenException('Apenas o proprietário do motor pode submetê-lo à Comunidade.');
    }

    const nextVisibility = user?.isHubAdmin ? 'COMMUNITY_APPROVED' : 'COMMUNITY_PENDING';
    const updated = await this.prisma.editorialEngine.update({
      where: { id: engineId },
      data: { visibility: nextVisibility },
      include: {
        owner: { select: { fullName: true, lattesUrl: true, githubUrl: true } },
        organization: { select: { name: true } },
        _count: { select: { studyUnits: true } },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorUserId: userId,
        action: 'editorial.engine.submitted_community',
        targetType: 'EditorialEngine',
        targetId: engine.id,
        metadata: { visibility: nextVisibility },
      },
    });

    return this.toEngineItem(updated);
  }

  async reviewCommunityEngine(
    actorUserId: string,
    engineId: string,
    dto: ReviewCommunityEngineDto,
  ): Promise<EditorialEngineItem> {
    const engine = await this.prisma.editorialEngine.findUnique({ where: { id: engineId } });
    if (!engine) throw new NotFoundException('Motor Editorial não encontrado.');

    const nextVisibility = dto.decision === 'APPROVE' ? 'COMMUNITY_APPROVED' : 'PRIVATE';
    const updated = await this.prisma.editorialEngine.update({
      where: { id: engineId },
      data: { visibility: nextVisibility },
      include: {
        owner: { select: { fullName: true, lattesUrl: true, githubUrl: true } },
        organization: { select: { name: true } },
        _count: { select: { studyUnits: true } },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorUserId,
        action:
          dto.decision === 'APPROVE'
            ? 'editorial.engine.community_approved'
            : 'editorial.engine.community_rejected',
        targetType: 'EditorialEngine',
        targetId: engine.id,
        metadata: { note: dto.note ?? null },
      },
    });

    return this.toEngineItem(updated);
  }

  async approveInstitutionEngine(
    actorUserId: string,
    engineId: string,
  ): Promise<EditorialEngineItem> {
    const engine = await this.prisma.editorialEngine.findUnique({ where: { id: engineId } });
    if (!engine) throw new NotFoundException('Motor Editorial não encontrado.');

    const actor = await this.prisma.user.findUnique({
      where: { id: actorUserId },
      select: { isHubAdmin: true },
    });

    if (!actor?.isHubAdmin) {
      if (!engine.organizationId) {
        throw new ForbiddenException(
          'Este Motor Editorial não está vinculado a uma instituição sob sua administração.',
        );
      }
      const orgAdmin = await this.prisma.organizationMembership.findUnique({
        where: {
          organizationId_userId: {
            organizationId: engine.organizationId,
            userId: actorUserId,
          },
        },
        select: { role: true, status: true },
      });
      if (!orgAdmin || orgAdmin.status !== 'ACTIVE' || orgAdmin.role !== 'ADMIN') {
        throw new ForbiddenException(
          'Apenas Administradores ativos da própria universidade vinculada podem aprovar este Motor Editorial.',
        );
      }
    }

    const updated = await this.prisma.editorialEngine.update({
      where: { id: engineId },
      data: { institutionApproved: true },
      include: {
        owner: { select: { fullName: true, lattesUrl: true, githubUrl: true } },
        organization: { select: { name: true } },
        _count: { select: { studyUnits: true } },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorUserId,
        organizationId: engine.organizationId,
        action: 'editorial.engine.institution_approved',
        targetType: 'EditorialEngine',
        targetId: engine.id,
        metadata: { name: engine.name },
      },
    });

    return this.toEngineItem(updated);
  }

  async testEngine(userId: string, engineId: string, dto: TestEngineDto): Promise<EngineTestPreview> {
    await this.assertCanManageEngines(userId);
    await this.ensureBuiltInSources();

    const engine = await this.prisma.editorialEngine.findUnique({ where: { id: engineId } });
    if (!engine) throw new NotFoundException('Motor Editorial não encontrado.');
    await this.assertEngineAccess(userId, engine, 'testar');

    const sources = await this.prisma.source.findMany({
      where: {
        slug: { in: engine.sourceSlugs.length > 0 ? engine.sourceSlugs : ['scielo', 'openalex'] },
      },
      select: { slug: true, name: true, officialUrl: true },
    });

    const hasAiKey = Boolean(getAiConfig().apiKey);
    return {
      engineId: engine.id,
      engineName: engine.name,
      topic: dto.topic.trim(),
      matchedSources: sources.map((s) => ({ slug: s.slug, name: s.name, url: s.officialUrl })),
      estimatedMracScore: 0.89,
      previewSummary: `Prévia do motor "${engine.name}" (${engine.promptVersion}): cruzará ${sources.length} fonte(s) verificada(s) para estruturar Fatos Verificados, Interpretações e Incertezas sobre "${dto.topic.trim()}".`,
      providerMode: hasAiKey ? 'ai' : 'deterministic',
    };
  }

  /**
   * Execução síncrona "um tema → um rascunho". Antes (stub) fabricava um rascunho com MRAC fixa e fontes
   * de catálogo, sem coleta nem workers. Agora delega ao pipeline real dos 4 Workers (engine_run, dedup,
   * MRAC e audit steps) e devolve a Unidade gerada — ou 422 se nada inédito/aprovado foi produzido.
   */
  async runEngine(userId: string, engineId: string, dto: RunEngineDto): Promise<StudyUnitItem> {
    await this.assertCanManageEngines(userId);
    await this.ensureBuiltInSources();

    const engine = await this.prisma.editorialEngine.findUnique({ where: { id: engineId } });
    if (!engine) throw new NotFoundException('Motor Editorial não encontrado.');
    await this.assertEngineAccess(userId, engine, 'executar');

    const result = await this.pautaPipeline.runEnginePipeline(engineId, userId, {
      topic: dto.topic.trim(),
      maxPautas: 1,
      trigger: 'manual',
    });
    const draft = result.pautas.find((p) => p.studyUnitId);
    if (!draft?.studyUnitId) {
      throw new UnprocessableEntityException(
        `Nenhum rascunho inédito foi gerado: ${result.collectedCount} coletada(s), ${result.duplicatesSkipped} duplicada(s) ignorada(s), ${result.retainedCount} retida(s) no Radar. Consulte a observabilidade do motor.`,
      );
    }

    if (dto.organizationId || dto.programId || dto.componentId) {
      await this.prisma.studyUnit.update({
        where: { id: draft.studyUnitId },
        data: {
          ...(dto.organizationId ? { organizationId: dto.organizationId } : {}),
          ...(dto.programId ? { programId: dto.programId } : {}),
          ...(dto.componentId ? { componentId: dto.componentId } : {}),
        },
      });
    }
    const unit = await this.prisma.studyUnit.findUniqueOrThrow({
      where: { id: draft.studyUnitId },
      include: STUDY_UNIT_INCLUDE,
    });
    const areas = await this.ensureDefaultAreas();
    const areaMap = new Map(areas.map((a) => [a.slug, a.name]));
    return this.toStudyUnitItem(unit, userId, areaMap);
  }

  // ==========================================
  // 6. CURADORIA HUMAN-IN-THE-LOOP & CRÉDITOS (30 MIN)
  // ==========================================

  private async getCuratorOrThrow(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        isHubAdmin: true,
        collaboratorStatus: true,
        collaboratorAreas: true,
        lattesUrl: true,
        githubUrl: true,
        memberships: {
          where: { status: 'ACTIVE' },
          select: { organization: { select: { name: true } }, title: true },
          take: 1,
        },
      },
    });
    if (!user) throw new ForbiddenException('Usuário não encontrado.');
    if (!user.isHubAdmin && user.collaboratorStatus !== 'APPROVED') {
      throw new ForbiddenException(
        'A curadoria é exclusiva de Colaboradores aprovados. Candidate-se a Colaborador para atuar como curador(a).',
      );
    }
    return user;
  }

  async listCurationQueue(
    userId: string,
    filters: DraftQueryFilters = {},
  ): Promise<PaginatedResponse<DraftCardItem>> {
    const user = await this.getCuratorOrThrow(userId);
    const baseWhere: Prisma.StudyUnitWhereInput =
      !user.isHubAdmin && user.collaboratorAreas.length > 0
        ? { status: 'DRAFT_PENDING_CURATION', areaSlug: { in: user.collaboratorAreas } }
        : { status: 'DRAFT_PENDING_CURATION' };
    return this.queryDraftCards(baseWhere, { sort: 'mrac_desc', ...filters });
  }

  /** Dados da página inteira de curadoria: unidade, snapshot original da IA e evidências da fonte primária. */
  async getCurationDraft(unitId: string, userId: string): Promise<CurationDraftDetail> {
    const user = await this.getCuratorOrThrow(userId);
    const unit = await this.prisma.studyUnit.findFirst({
      where: { OR: [{ id: unitId }, { code: unitId }] },
      include: STUDY_UNIT_INCLUDE,
    });
    if (!unit) throw new NotFoundException('Rascunho não encontrado.');
    if (
      !user.isHubAdmin &&
      user.collaboratorAreas.length > 0 &&
      !user.collaboratorAreas.includes(unit.areaSlug)
    ) {
      throw new ForbiddenException(
        `Este rascunho pertence à área "${unit.areaSlug}", fora das áreas atribuídas ao seu perfil de curador.`,
      );
    }
    const areas = await this.ensureDefaultAreas();
    const areaMap = new Map(areas.map((a) => [a.slug, a.name]));
    const item = this.toStudyUnitItem(unit, userId, areaMap);

    const snap = (unit.aiOriginalSnapshot as Partial<CurationDraftDetail['aiOriginalSnapshot']> | null) ?? null;
    const aiOriginalSnapshot: CurationDraftDetail['aiOriginalSnapshot'] = {
      title: snap?.title ?? unit.title,
      summary: snap?.summary ?? unit.summary,
      argumentation: snap?.argumentation ?? unit.argumentation,
      verifiedFacts: snap?.verifiedFacts ?? item.verifiedFacts,
      interpretations: snap?.interpretations ?? item.interpretations,
      uncertainties: snap?.uncertainties ?? item.uncertainties,
      practicalActivity: snap ? (snap.practicalActivity ?? null) : unit.practicalActivity,
    };

    const pauta = await this.prisma.pauta.findFirst({ where: { studyUnitId: unit.id } });
    const cited = item.citedSources[0];
    const publishedYear = pauta?.publishedAt ? pauta.publishedAt.getUTCFullYear() : (cited?.year ?? null);
    const raw = (pauta?.rawPayload as Record<string, unknown> | null) ?? null;
    const venueFromRaw =
      (raw?.primary_location as { source?: { display_name?: string } } | undefined)?.source?.display_name ??
      null;
    return {
      unit: item,
      aiOriginalSnapshot,
      evidence: {
        pautaId: pauta?.id ?? null,
        sourceName: pauta?.sourceName ?? null,
        sourceUrl: pauta?.url ?? cited?.url ?? null,
        persistentId: pauta?.persistentId ?? cited?.doi ?? null,
        authors: pauta?.authors ?? cited?.authors ?? [],
        year: publishedYear,
        venue: cited?.venue ?? venueFromRaw,
        abstractExcerpt: pauta?.abstractText?.slice(0, 1200) ?? cited?.excerpt ?? null,
        mracScore100: pauta?.mracScore ?? Math.round(unit.mracScore * 1000) / 10,
        mracBreakdown:
          (pauta?.mracBreakdown as unknown as CurationDraftDetail['evidence']['mracBreakdown']) ?? null,
        curriculumLinkType: pauta?.curriculumLinkType ?? unit.linkType,
        curriculumExcerpt: pauta?.curriculumExcerpt ?? null,
      },
    };
  }

  async reviewStudyUnit(
    unitId: string,
    reviewerUserId: string,
    dto: ReviewStudyUnitDto,
  ): Promise<StudyUnitItem> {
    const [unit, reviewer] = await Promise.all([
      this.prisma.studyUnit.findUnique({ where: { id: unitId } }),
      this.prisma.user.findUnique({
        where: { id: reviewerUserId },
        select: {
          id: true,
          email: true,
          fullName: true,
          isHubAdmin: true,
          collaboratorStatus: true,
          collaboratorAreas: true,
          memberships: {
            where: { status: 'ACTIVE', role: { in: ['ADMIN', 'FACULTY'] } },
            select: { organizationId: true, role: true, organization: { select: { name: true } } },
          },
        },
      }),
    ]);

    if (!unit) throw new NotFoundException('Unidade de Estudo não encontrada.');
    if (!reviewer) throw new ForbiddenException('Revisor não encontrado.');

    if (dto.decision === 'APPROVE') {
      if (unit.status !== 'DRAFT_PENDING_CURATION') {
        throw new ConflictException(
          'Apenas Rascunhos pendentes de curadoria podem ser aprovados e publicados no Feed.',
        );
      }

      // Somente Colaborador com selo aprovado ou Admin do Hub (docente sem selo NÃO cura)
      if (!reviewer.isHubAdmin && reviewer.collaboratorStatus !== 'APPROVED') {
        throw new ForbiddenException(
          'Apenas Colaboradores Voluntários aprovados ou Admin do Hub Central podem aprovar esta Unidade.',
        );
      }
      if (
        !reviewer.isHubAdmin &&
        reviewer.collaboratorAreas.length > 0 &&
        !reviewer.collaboratorAreas.includes(unit.areaSlug)
      ) {
        throw new ForbiddenException(
          `Esta Unidade pertence à área "${unit.areaSlug}", fora das áreas atribuídas ao seu perfil de curador.`,
        );
      }

      const cl = dto.checklist;
      if (
        !cl ||
        !cl.sourceExists ||
        !cl.metadataChecked ||
        !cl.excerptSupportsClaim ||
        !cl.curriculumAdherence
      ) {
        throw new BadRequestException(
          'Checklist obrigatório anti-abuso incompleto: todos os 4 critérios de verificação humana devem ser confirmados antes de publicar no Feed.',
        );
      }

      const now = new Date();
      // Snapshot original da IA (se o rascunho é legado e ainda não tem) + diff humano calculado ANTES de gravar.
      const currentContent: UnitContentSnapshot = {
        title: unit.title,
        summary: unit.summary,
        argumentation: unit.argumentation,
        verifiedFacts: (unit.verifiedFacts as unknown as StudyUnitVerifiedFact[]) ?? [],
        interpretations: (unit.interpretations as unknown as StudyUnitInterpretation[]) ?? [],
        uncertainties: (unit.uncertainties as unknown as StudyUnitUncertainty[]) ?? [],
        practicalActivity: unit.practicalActivity,
      };
      const storedSnapshot = unit.aiOriginalSnapshot as unknown as Partial<UnitContentSnapshot> | null;
      const aiOriginal: UnitContentSnapshot = storedSnapshot?.title
        ? { ...currentContent, ...(storedSnapshot as UnitContentSnapshot) }
        : currentContent;
      const revised = applyCurationEdits(currentContent, dto.edits as CurationEditsPayload | undefined);
      const orgTitle = reviewer.memberships[0]?.organization?.name ?? null;
      const humanEditsDiff = computeHumanEditsDiff(
        aiOriginal,
        revised,
        { id: reviewer.id, name: reviewer.fullName, affiliation: orgTitle },
        dto.edits?.editNotes,
        now,
      );
      const curatorNotes = dto.edits?.curatorNotes?.trim() || null;

      const updated = await this.prisma.$transaction(async (tx) => {
        const u = await tx.studyUnit.update({
          where: { id: unit.id },
          data: {
            title: revised.title,
            summary: revised.summary,
            argumentation: revised.argumentation,
            practicalActivity: revised.practicalActivity,
            verifiedFacts: revised.verifiedFacts as unknown as Prisma.InputJsonValue,
            interpretations: revised.interpretations as unknown as Prisma.InputJsonValue,
            uncertainties: revised.uncertainties as unknown as Prisma.InputJsonValue,
            aiOriginalSnapshot: (storedSnapshot?.title
              ? (unit.aiOriginalSnapshot as unknown as Prisma.InputJsonValue)
              : ({
                  ...aiOriginal,
                  capturedAt: now.toISOString(),
                  legacyCapturedAtReview: true,
                } as unknown as Prisma.InputJsonValue)),
            humanEditsDiff: humanEditsDiff as unknown as Prisma.InputJsonValue,
            curatorNotes,
            embeddingVector: computeTextEmbedding(
              `${revised.title} ${revised.summary} ${unit.areaSlug}`,
            ) as unknown as Prisma.InputJsonValue,
            status: 'APPROVED_PUBLISHED',
            curatedById: reviewer.id,
            curatedAt: now,
            publishedAt: now,
            curationChecklist: cl as unknown as Prisma.InputJsonValue,
            curationDecisionNote: dto.note?.trim() || 'Aprovada após checklist completo de curadoria humana.',
            creditMinutesAwarded: 30,
          },
          include: {
            organization: { select: { name: true } },
            program: { select: { name: true } },
            component: { select: { name: true } },
            engine: { select: { name: true } },
            curatedBy: {
              select: {
                id: true,
                fullName: true,
                lattesUrl: true,
                githubUrl: true,
                linkedinUrl: true,
              },
            },
            stars: { select: { userId: true } },
            _count: { select: { comments: true } },
          },
        });

        await tx.auditLog.create({
          data: {
            actorUserId: reviewer.id,
            organizationId: unit.organizationId,
            action: 'editorial.unit.approved_published',
            targetType: 'StudyUnit',
            targetId: unit.id,
            metadata: {
              unit_code: unit.code,
              area_slug: unit.areaSlug,
              mrac_score: unit.mracScore,
              prompt_version: unit.promptVersion,
              model_used: unit.modelUsed,
              human_review: {
                decision: 'APPROVED',
                reviewer_name: reviewer.fullName,
                checklist: {
                  sourceExists: cl.sourceExists,
                  metadataChecked: cl.metadataChecked,
                  excerptSupportsClaim: cl.excerptSupportsClaim,
                  curriculumAdherence: cl.curriculumAdherence,
                },
                complementary_credit_minutes: 30,
                human_edits_count: humanEditsDiff.length,
                human_edited_fields: [...new Set(humanEditsDiff.map((d: HumanEditDiffItem) => d.field))],
                curator_notes_present: Boolean(curatorNotes),
                reviewed_at: now.toISOString(),
                note: dto.note?.trim() || null,
              },
            } as unknown as Prisma.InputJsonValue,
          },
        });

        return u;
      });

      const areas = await this.ensureDefaultAreas();
      const areaMap = new Map(areas.map((a) => [a.slug, a.name]));
      return this.toStudyUnitItem(updated, reviewerUserId, areaMap);
    }

    // REJECT or SUSPEND
    if (!dto.note || dto.note.trim().length < 5) {
      throw new BadRequestException(
        'É obrigatório informar uma justificativa (mínimo 5 caracteres) ao rejeitar ou suspender uma Unidade.',
      );
    }

    if (!reviewer.isHubAdmin && reviewer.collaboratorStatus !== 'APPROVED') {
      throw new ForbiddenException('Sem permissão para rejeitar ou suspender esta Unidade.');
    }

    const nextStatus = dto.decision === 'REJECT' ? 'REJECTED' : 'SUSPENDED';
    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const u = await tx.studyUnit.update({
        where: { id: unit.id },
        data: {
          status: nextStatus,
          curatedById: reviewer.id,
          curatedAt: now,
          curationDecisionNote: dto.note!.trim(),
        },
        include: STUDY_UNIT_INCLUDE,
      });

      await tx.auditLog.create({
        data: {
          actorUserId: reviewer.id,
          organizationId: unit.organizationId,
          action:
            dto.decision === 'REJECT' ? 'editorial.unit.rejected' : 'editorial.unit.suspended',
          targetType: 'StudyUnit',
          targetId: unit.id,
          metadata: {
            unit_code: unit.code,
            decision: dto.decision,
            note: dto.note!.trim(),
            reviewed_at: now.toISOString(),
          },
        },
      });

      return u;
    });

    const areas = await this.ensureDefaultAreas();
    const areaMap = new Map(areas.map((a) => [a.slug, a.name]));
    return this.toStudyUnitItem(updated, reviewerUserId, areaMap);
  }

  async getCollaboratorCredits(userId: string): Promise<CollaboratorCreditsSummary> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        collaboratorStatus: true,
        collaboratorAreas: true,
        lattesUrl: true,
        githubUrl: true,
        linkedinUrl: true,
        orcidUrl: true,
      },
    });
    if (!user) throw new NotFoundException('Usuário não encontrado.');

    const curatedUnits = await this.prisma.studyUnit.findMany({
      where: {
        curatedById: userId,
        status: 'APPROVED_PUBLISHED',
        creditMinutesAwarded: { gt: 0 },
      },
      select: {
        id: true,
        code: true,
        title: true,
        areaSlug: true,
        curatedAt: true,
        creditMinutesAwarded: true,
      },
      orderBy: { curatedAt: 'desc' },
    });

    const totalCreditMinutes = curatedUnits.reduce((acc, u) => acc + u.creditMinutesAwarded, 0);
    const certificateHash =
      curatedUnits.length > 0 ? this.computeCertificateHash(userId, curatedUnits.length) : null;
    const revokedRecord = certificateHash
      ? await this.prisma.revokedCertificate.findUnique({
          where: { certificateHash },
          select: { id: true },
        })
      : null;

    return {
      collaboratorStatus: user.collaboratorStatus,
      collaboratorAreas: user.collaboratorAreas,
      lattesUrl: user.lattesUrl,
      githubUrl: user.githubUrl,
      linkedinUrl: user.linkedinUrl,
      orcidUrl: user.orcidUrl,
      approvedUnitsCount: curatedUnits.length,
      totalCreditMinutes,
      totalCreditHours: Math.round((totalCreditMinutes / 60) * 100) / 100,
      certificateHash,
      certificateRevoked: Boolean(revokedRecord),
      statement: curatedUnits.map((u) => ({
        unitId: u.id,
        unitCode: u.code,
        unitTitle: u.title,
        areaSlug: u.areaSlug,
        curatedAt: (u.curatedAt ?? new Date()).toISOString(),
        creditMinutes: u.creditMinutesAwarded,
      })),
    };
  }

  async verifyCertificatePublic(rawHash: string): Promise<PublicCertificateVerificationResult> {
    const normalizedHash = rawHash.trim().toUpperCase();
    const verifiedAt = new Date().toISOString();
    if (!normalizedHash || normalizedHash.length < 8) {
      return {
        valid: false,
        revoked: false,
        certificateHash: normalizedHash,
        verifiedAt,
      };
    }

    const revoked = await this.prisma.revokedCertificate.findUnique({
      where: { certificateHash: normalizedHash },
      select: { reason: true },
    });

    const grouped = await this.prisma.studyUnit.groupBy({
      by: ['curatedById'],
      where: {
        status: 'APPROVED_PUBLISHED',
        curatedById: { not: null },
        creditMinutesAwarded: { gt: 0 },
      },
      _count: { id: true },
      _sum: { creditMinutesAwarded: true },
    });

    const matched = grouped.find(
      (g) => g.curatedById && this.computeCertificateHash(g.curatedById, g._count.id) === normalizedHash,
    );

    if (!matched || !matched.curatedById) {
      return {
        valid: false,
        revoked: Boolean(revoked),
        revocationReason: revoked?.reason ?? null,
        certificateHash: normalizedHash,
        verifiedAt,
      };
    }

    const curator = await this.prisma.user.findUnique({
      where: { id: matched.curatedById },
      select: { fullName: true, lattesUrl: true, githubUrl: true, orcidUrl: true },
    });

    const totalMinutes = matched._sum.creditMinutesAwarded ?? matched._count.id * 30;
    return {
      valid: !revoked,
      revoked: Boolean(revoked),
      revocationReason: revoked?.reason ?? null,
      certificateHash: normalizedHash,
      curatorName: curator?.fullName ?? 'Colaborador Ementaris',
      lattesUrl: curator?.lattesUrl ?? null,
      githubUrl: curator?.githubUrl ?? null,
      orcidUrl: curator?.orcidUrl ?? null,
      approvedUnitsCount: matched._count.id,
      totalCreditMinutes: totalMinutes,
      totalCreditHours: Math.round((totalMinutes / 60) * 100) / 100,
      verifiedAt,
    };
  }

  async updateCollaboratorProfile(
    userId: string,
    dto: UpdateCollaboratorProfileDto,
  ): Promise<CollaboratorCreditsSummary> {
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.lattesUrl !== undefined ? { lattesUrl: dto.lattesUrl?.trim() || null } : {}),
        ...(dto.githubUrl !== undefined ? { githubUrl: dto.githubUrl?.trim() || null } : {}),
        ...(dto.linkedinUrl !== undefined ? { linkedinUrl: dto.linkedinUrl?.trim() || null } : {}),
        ...(dto.orcidUrl !== undefined ? { orcidUrl: dto.orcidUrl?.trim() || null } : {}),
      },
    });
    return this.getCollaboratorCredits(userId);
  }

  async applyCollaborator(
    userId: string,
    dto: ApplyCollaboratorDto,
  ): Promise<CollaboratorApplicationItem> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { collaboratorStatus: true, fullName: true, email: true },
    });
    if (!user) throw new NotFoundException('Usuário não encontrado.');
    if (user.collaboratorStatus === 'APPROVED') {
      throw new ConflictException('Sua conta já possui o selo de Colaborador aprovado.');
    }

    const app = await this.prisma.$transaction(async (tx) => {
      const created = await tx.collaboratorApplication.create({
        data: {
          userId,
          requestedAreas: dto.requestedAreas,
          motivation: dto.motivation.trim(),
          lattesUrl: dto.lattesUrl?.trim() || null,
          githubUrl: dto.githubUrl?.trim() || null,
          linkedinUrl: dto.linkedinUrl?.trim() || null,
          status: 'PENDING',
        },
        include: { user: { select: { fullName: true, email: true } } },
      });

      await tx.user.update({
        where: { id: userId },
        data: {
          collaboratorStatus: 'PENDING',
          ...(dto.lattesUrl ? { lattesUrl: dto.lattesUrl.trim() } : {}),
          ...(dto.githubUrl ? { githubUrl: dto.githubUrl.trim() } : {}),
          ...(dto.linkedinUrl ? { linkedinUrl: dto.linkedinUrl.trim() } : {}),
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          action: 'editorial.collaborator.applied',
          targetType: 'CollaboratorApplication',
          targetId: created.id,
          metadata: { requestedAreas: dto.requestedAreas },
        },
      });

      return created;
    });

    return this.toCollabAppItem(app);
  }

  async listCollaboratorApplications(userId: string): Promise<CollaboratorApplicationItem[]> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isHubAdmin: true },
    });

    const apps = await this.prisma.collaboratorApplication.findMany({
      where: user?.isHubAdmin ? {} : { userId },
      include: { user: { select: { fullName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
    });

    return apps.map((a) => this.toCollabAppItem(a));
  }

  async reviewCollaboratorApplication(
    appId: string,
    reviewerUserId: string,
    dto: ReviewCollaboratorAppDto,
  ): Promise<CollaboratorApplicationItem> {
    const existing = await this.prisma.collaboratorApplication.findUnique({
      where: { id: appId },
    });
    if (!existing) throw new NotFoundException('Candidatura não encontrada.');

    const now = new Date();
    const assignedAreas =
      dto.assignedAreas && dto.assignedAreas.length > 0
        ? dto.assignedAreas
        : existing.requestedAreas;

    const updated = await this.prisma.$transaction(async (tx) => {
      const app = await tx.collaboratorApplication.update({
        where: { id: appId },
        data: {
          status: dto.decision,
          reviewedById: reviewerUserId,
          reviewNotes: dto.reviewNotes?.trim() || null,
          reviewedAt: now,
        },
        include: { user: { select: { fullName: true, email: true } } },
      });

      await tx.user.update({
        where: { id: existing.userId },
        data: {
          collaboratorStatus: dto.decision === 'APPROVED' ? 'APPROVED' : 'REJECTED',
          ...(dto.decision === 'APPROVED' ? { collaboratorAreas: assignedAreas } : {}),
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: reviewerUserId,
          action:
            dto.decision === 'APPROVED'
              ? 'editorial.collaborator.approved'
              : 'editorial.collaborator.rejected',
          targetType: 'CollaboratorApplication',
          targetId: app.id,
          metadata: {
            applicantUserId: existing.userId,
            assignedAreas,
            reviewNotes: dto.reviewNotes ?? null,
          },
        },
      });

      return app;
    });

    if (this.mailService && updated.user?.email) {
      void this.mailService
        .sendCurationVolunteerUpdate({
          to: updated.user.email,
          userName: updated.user.fullName,
          eventType:
            dto.decision === 'APPROVED' ? 'application_approved' : 'application_rejected',
          areaName: assignedAreas.join(', ') || 'Geral',
        })
        .catch(() => {
          // Best-effort transactional notification
        });
    }

    return this.toCollabAppItem(updated);
  }

  // ==========================================
  // 3. EXPLORAR CATÁLOGO UNIFICADO
  // ==========================================

  async getExploreCatalog(): Promise<ExploreCatalogResponse> {
    await this.ensureBuiltInSources();

    const [orgs, classes, collaborators, sources] = await Promise.all([
      this.prisma.organization.findMany({
        where: { isDemo: false, status: 'active' },
        include: {
          _count: { select: { programs: true } },
          programs: {
            include: { _count: { select: { curriculumVersions: true } } },
            orderBy: { name: 'asc' },
            take: 5,
          },
        },
        orderBy: [{ name: 'asc' }],
        take: 24,
      }),
      this.prisma.courseClass.findMany({
        where: { isActive: true, isPublic: true, organization: { isDemo: false } },
        include: {
          organization: { select: { name: true } },
          component: { select: { name: true } },
          _count: { select: { memberships: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.user.findMany({
        where: { collaboratorStatus: 'APPROVED', isDemo: false },
        select: {
          id: true,
          fullName: true,
          collaboratorAreas: true,
          lattesUrl: true,
          githubUrl: true,
          linkedinUrl: true,
          curatedStudyUnits: {
            where: { status: 'APPROVED_PUBLISHED' },
            select: {
              id: true,
              code: true,
              title: true,
              areaSlug: true,
              curatedAt: true,
              creditMinutesAwarded: true,
            },
            orderBy: { curatedAt: 'desc' },
          },
        },
        orderBy: { fullName: 'asc' },
      }),
      this.prisma.source.findMany({
        orderBy: [{ isBuiltIn: 'desc' }, { name: 'asc' }],
      }),
    ]);

    return {
      universities: orgs.map((o) => ({
        id: o.id,
        name: o.name,
        slug: o.slug,
        type: o.type,
        description: o.description,
        programsCount: o._count.programs,
        programs: o.programs.map((p) => ({
          id: p.id,
          code: p.code,
          name: p.name,
          degreeLevel: p.degreeLevel,
          curriculaCount: p._count.curriculumVersions,
        })),
      })),
      openClasses: classes.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        term: c.term,
        description: c.description,
        organizationId: c.organizationId,
        organizationName: c.organization.name,
        componentName: c.component?.name ?? null,
        memberCount: c._count.memberships,
      })),
      collaborators: collaborators.map((u) => ({
        id: u.id,
        fullName: u.fullName,
        areas: u.collaboratorAreas,
        lattesUrl: u.lattesUrl,
        githubUrl: u.githubUrl,
        linkedinUrl: u.linkedinUrl,
        curatedCount: u.curatedStudyUnits.length,
        creditMinutes: u.curatedStudyUnits.reduce((acc, item) => acc + item.creditMinutesAwarded, 0),
        recentCuratedUnits: u.curatedStudyUnits.slice(0, 5).map((item) => ({
          id: item.id,
          code: item.code,
          title: item.title,
          areaSlug: item.areaSlug,
          curatedAt: (item.curatedAt ?? new Date()).toISOString(),
        })),
      })),
      sources: sources.map((s) => ({
        id: s.id,
        slug: s.slug,
        name: s.name,
        category: s.category,
        description: s.description,
        documentationUrl: s.documentationUrl,
        officialUrl: s.officialUrl,
        license: s.license,
        authType: s.authType,
        rateLimitPerMinute: s.rateLimitPerMinute,
        updateFrequency: s.updateFrequency,
        operationalStatus: s.operationalStatus,
        attributionPolicy: s.attributionPolicy,
        limitations: s.limitations,
        isBuiltIn: s.isBuiltIn,
        createdAt: s.createdAt.toISOString(),
      })),
    };
  }

  // ==========================================
  // 7. GESTÃO, AUDITORIA PÚBLICA & GOVERNANÇA GLOBAL
  // ==========================================

  async listPublicAuditLogs(filters: {
    action?: string;
    targetType?: string;
    q?: string;
    limit?: number;
  }): Promise<AuditLogItem[]> {
    const take = Math.min(Math.max(filters.limit ?? 100, 1), 500);
    const logs = await this.prisma.auditLog.findMany({
      where: {
        ...(filters.action ? { action: { contains: filters.action, mode: 'insensitive' } } : {}),
        ...(filters.targetType ? { targetType: filters.targetType } : {}),
        ...(filters.q
          ? {
              OR: [
                { action: { contains: filters.q, mode: 'insensitive' } },
                { targetType: { contains: filters.q, mode: 'insensitive' } },
                { targetId: { contains: filters.q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: { actor: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' },
      take,
    });

    return logs.map((l) => ({
      id: l.id,
      actorUserId: null, // LGPD: auditoria pública não expõe IDs privados/e-mails pessoais
      actorEmail: l.actor?.fullName ?? 'Sistema Ementaris',
      organizationId: l.organizationId,
      action: l.action,
      targetType: l.targetType,
      targetId: l.targetId,
      metadata: l.metadata,
      createdAt: l.createdAt.toISOString(),
    }));
  }

  toAuditCsv(logs: AuditLogItem[]): string {
    const header = ['id', 'created_at', 'actor', 'action', 'target_type', 'target_id', 'metadata'];
    const escape = (val: unknown) => {
      const str = typeof val === 'string' ? val : JSON.stringify(val ?? '');
      return `"${str.replace(/"/g, '""')}"`;
    };
    const rows = logs.map((l) =>
      [
        escape(l.id),
        escape(l.createdAt),
        escape(l.actorEmail ?? 'Sistema'),
        escape(l.action),
        escape(l.targetType),
        escape(l.targetId),
        escape(l.metadata),
      ].join(','),
    );
    return [header.join(','), ...rows].join('\n');
  }

  async getGovernanceOverview(): Promise<GovernanceOverviewResponse> {
    const areas = await this.ensureDefaultAreas();

    let settings = await this.prisma.governanceSettings.findUnique({ where: { id: 'singleton' } });
    if (!settings) {
      const fed = getFederationConfig();
      settings = await this.prisma.governanceSettings.create({
        data: {
          id: 'singleton',
          syncEnabled: fed.readEnabled,
          syncHubUrl: fed.hubCentralUrl,
          lgpdAnonymizeUsers: true,
          monthlyTokenLimit: 1000000,
          mracDefaultCriteria: DEFAULT_MRAC_WEIGHTS as unknown as Prisma.InputJsonValue,
        },
      });
    }

    const [
      tokenAgg,
      enginesCount,
      publishedUnitsCount,
      draftUnitsCount,
      pendingApps,
      pendingEngines,
      managedUsers,
    ] = await Promise.all([
      this.prisma.editorialEngine.aggregate({ _sum: { tokensUsed: true } }),
      this.prisma.editorialEngine.count(),
      this.prisma.studyUnit.count({ where: { status: 'APPROVED_PUBLISHED' } }),
      this.prisma.studyUnit.count({ where: { status: 'DRAFT_PENDING_CURATION' } }),
      this.prisma.collaboratorApplication.findMany({
        where: { status: 'PENDING' },
        include: { user: { select: { fullName: true, email: true } } },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.editorialEngine.findMany({
        where: { visibility: 'COMMUNITY_PENDING' },
        include: {
          owner: { select: { fullName: true, lattesUrl: true, githubUrl: true } },
          organization: { select: { name: true } },
          _count: { select: { studyUnits: true } },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.user.findMany({
        where: { isDemo: false },
        select: {
          id: true,
          fullName: true,
          email: true,
          isHubAdmin: true,
          cloudPlanActive: true,
          collaboratorStatus: true,
          profile: { select: { perspective: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);

    return {
      deploymentMode: getDeploymentMode(),
      settings: {
        syncEnabled: settings.syncEnabled,
        syncHubUrl: settings.syncHubUrl,
        lgpdAnonymizeUsers: settings.lgpdAnonymizeUsers,
        monthlyTokenLimit: settings.monthlyTokenLimit,
        mracDefaultCriteria: asMracBreakdown(settings.mracDefaultCriteria),
        updatedAt: settings.updatedAt.toISOString(),
      },
      tokenStats: {
        totalTokensUsed: tokenAgg._sum.tokensUsed ?? 0,
        monthlyTokenLimit: settings.monthlyTokenLimit,
        enginesCount,
        publishedUnitsCount,
        draftUnitsCount,
      },
      pendingCollaboratorApps: pendingApps.map((a) => this.toCollabAppItem(a)),
      pendingCommunityEngines: pendingEngines.map((e) => this.toEngineItem(e)),
      areas,
      managedUsers: managedUsers.map((u) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        perspective: (u.profile?.perspective as GovernanceOverviewResponse['managedUsers'][number]['perspective']) ?? 'SELF_LEARNER',
        isHubAdmin: u.isHubAdmin,
        cloudPlanActive: u.cloudPlanActive,
        collaboratorStatus: u.collaboratorStatus,
      })),
    };
  }

  async toggleUserCloudPlan(
    actorUserId: string,
    targetUserId: string,
    dto: ToggleCloudPlanDto,
  ): Promise<{ userId: string; cloudPlanActive: boolean }> {
    const user = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!user) throw new NotFoundException('Usuário não encontrado.');

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: { cloudPlanActive: dto.cloudPlanActive },
      select: { id: true, cloudPlanActive: true },
    });

    await this.prisma.auditLog.create({
      data: {
        actorUserId,
        action: 'editorial.governance.cloud_plan_updated',
        targetType: 'User',
        targetId: targetUserId,
        metadata: { cloudPlanActive: dto.cloudPlanActive },
      },
    });

    return { userId: updated.id, cloudPlanActive: updated.cloudPlanActive };
  }

  async getInstitutionEditorialSummary(
    actorUserId: string,
    orgId: string,
  ): Promise<InstitutionEditorialSummary> {
    const actor = await this.prisma.user.findUnique({
      where: { id: actorUserId },
      select: { isHubAdmin: true },
    });
    if (!actor?.isHubAdmin) {
      const om = await this.prisma.organizationMembership.findUnique({
        where: { organizationId_userId: { organizationId: orgId, userId: actorUserId } },
      });
      if (!om || om.status !== 'ACTIVE' || om.role !== 'ADMIN') {
        throw new ForbiddenException('Acesso restrito a Administradores da Universidade.');
      }
    }

    const areas = await this.ensureDefaultAreas();
    const areaMap = new Map(areas.map((a) => [a.slug, a.name]));

    const [org, orgEngines, orgUnits] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: orgId },
        select: { id: true, mracCriteria: true },
      }),
      this.prisma.editorialEngine.findMany({
        where: { organizationId: orgId },
        include: {
          owner: { select: { fullName: true, lattesUrl: true, githubUrl: true } },
          organization: { select: { name: true } },
          _count: { select: { studyUnits: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.studyUnit.findMany({
        where: { organizationId: orgId },
        include: {
          organization: { select: { name: true } },
          program: { select: { name: true } },
          component: { select: { name: true } },
          engine: { select: { name: true } },
          curatedBy: {
            select: {
              id: true,
              fullName: true,
              lattesUrl: true,
              githubUrl: true,
              linkedinUrl: true,
            },
          },
          stars: { select: { userId: true } },
          _count: { select: { comments: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    if (!org) throw new NotFoundException('Universidade não encontrada.');

    return {
      organizationId: org.id,
      mracCriteria: asMracBreakdown(org.mracCriteria),
      orgEngines: orgEngines.map((e) => this.toEngineItem(e)),
      orgUnits: orgUnits.map((u) => this.toStudyUnitItem(u, actorUserId, areaMap)),
    };
  }

  async updateGovernanceSettings(
    actorUserId: string,
    dto: UpdateGovernanceDto,
  ): Promise<GovernanceOverviewResponse> {
    await this.prisma.governanceSettings.upsert({
      where: { id: 'singleton' },
      update: {
        ...(dto.syncEnabled !== undefined ? { syncEnabled: dto.syncEnabled } : {}),
        ...(dto.syncHubUrl !== undefined ? { syncHubUrl: dto.syncHubUrl?.trim() || null } : {}),
        ...(dto.lgpdAnonymizeUsers !== undefined
          ? { lgpdAnonymizeUsers: dto.lgpdAnonymizeUsers }
          : {}),
        ...(dto.monthlyTokenLimit !== undefined ? { monthlyTokenLimit: dto.monthlyTokenLimit } : {}),
        ...(dto.mracDefaultCriteria !== undefined
          ? { mracDefaultCriteria: dto.mracDefaultCriteria as unknown as Prisma.InputJsonValue }
          : {}),
      },
      create: {
        id: 'singleton',
        syncEnabled: dto.syncEnabled ?? false,
        syncHubUrl: dto.syncHubUrl?.trim() || null,
        lgpdAnonymizeUsers: dto.lgpdAnonymizeUsers ?? true,
        monthlyTokenLimit: dto.monthlyTokenLimit ?? 1000000,
        mracDefaultCriteria: (dto.mracDefaultCriteria ??
          DEFAULT_MRAC_WEIGHTS) as unknown as Prisma.InputJsonValue,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorUserId,
        action: 'editorial.governance.updated',
        targetType: 'GovernanceSettings',
        targetId: 'singleton',
        metadata: {
          syncEnabled: dto.syncEnabled,
          lgpdAnonymizeUsers: dto.lgpdAnonymizeUsers,
          monthlyTokenLimit: dto.monthlyTokenLimit,
        },
      },
    });

    return this.getGovernanceOverview();
  }

  async updateOrganizationMrac(
    actorUserId: string,
    orgId: string,
    dto: UpdateOrgMracDto,
  ): Promise<{ organizationId: string; mracCriteria: MracBreakdown }> {
    const actor = await this.prisma.user.findUnique({
      where: { id: actorUserId },
      select: { isHubAdmin: true },
    });
    if (!actor?.isHubAdmin) {
      const om = await this.prisma.organizationMembership.findUnique({
        where: { organizationId_userId: { organizationId: orgId, userId: actorUserId } },
      });
      if (!om || om.status !== 'ACTIVE' || om.role !== 'ADMIN') {
        throw new ForbiddenException('Apenas Administradores da Universidade podem configurar critérios MRAC.');
      }
    }

    const updated = await this.prisma.organization.update({
      where: { id: orgId },
      data: { mracCriteria: dto.mracCriteria as unknown as Prisma.InputJsonValue },
      select: { id: true, mracCriteria: true },
    });

    await this.prisma.auditLog.create({
      data: {
        actorUserId,
        organizationId: orgId,
        action: 'organization.mrac.updated',
        targetType: 'Organization',
        targetId: orgId,
        metadata: { mracCriteria: dto.mracCriteria },
      },
    });

    return {
      organizationId: updated.id,
      mracCriteria: asMracBreakdown(updated.mracCriteria),
    };
  }

  // ==========================================
  // MAPPERS
  // ==========================================

  private toStudyUnitItem(
    u: {
      id: string;
      code: string;
      title: string;
      subtitle: string | null;
      coverImageUrl: string | null;
      summary: string;
      argumentation: string;
      areaSlug: string;
      organizationId: string | null;
      programId: string | null;
      componentId: string | null;
      engineId: string | null;
      status: StudyUnitItem['status'];
      verifiedFacts: unknown;
      interpretations: unknown;
      uncertainties: unknown;
      citedSources: unknown;
      practicalActivity: string | null;
      mracScore: number;
      mracBreakdown: unknown;
      linkType: string;
      promptVersion: string;
      modelUsed: string;
      tokensConsumed: number;
      curatedAt: Date | null;
      curationChecklist: unknown;
      curationDecisionNote: string | null;
      creditMinutesAwarded: number;
      publishedAt: Date | null;
      createdAt: Date;
      organization: {
        name: string;
        slug?: string | null;
        logoStorageKey?: string | null;
        isPublic?: boolean;
      } | null;
      program: { name: string } | null;
      component: { name: string } | null;
      engine: { name: string } | null;
      author?: {
        id: string;
        username?: string | null;
        fullName: string;
        avatarStorageKey?: string | null;
        profile?: { isPublic: boolean } | null;
      } | null;
      curatedBy: {
        id: string;
        username?: string | null;
        fullName: string;
        avatarStorageKey?: string | null;
        lattesUrl: string | null;
        githubUrl: string | null;
        linkedinUrl: string | null;
        profile?: { isPublic: boolean } | null;
      } | null;
      stars: Array<{ userId: string }>;
      _count: { comments: number };
    },
    viewerUserId: string | null,
    areaMap: Map<string, string>,
  ): StudyUnitItem {
    const orgIsPublic = u.organization?.isPublic ?? true;
    const authorIsPublic = u.author?.profile?.isPublic ?? true;
    const curatorIsPublic = u.curatedBy?.profile?.isPublic ?? true;

    return {
      id: u.id,
      code: u.code,
      title: u.title,
      subtitle: u.subtitle,
      coverImageUrl: resolveCoverImageUrl(u.areaSlug, u.coverImageUrl),
      summary: u.summary,
      argumentation: u.argumentation,
      areaSlug: u.areaSlug,
      areaName: areaMap.get(u.areaSlug) ?? u.areaSlug,
      organizationId: u.organizationId,
      organizationSlug: orgIsPublic ? (u.organization?.slug ?? null) : null,
      organizationName: u.organization?.name ?? null,
      organizationLogoUrl: orgIsPublic ? buildPublicMediaUrl(u.organization?.logoStorageKey) : null,
      organizationIsPublic: orgIsPublic,
      programId: u.programId,
      programName: u.program?.name ?? null,
      componentId: u.componentId,
      componentName: u.component?.name ?? null,
      engineId: u.engineId,
      engineName: u.engine?.name ?? null,
      author: u.author
        ? {
            id: u.author.id,
            slug: authorIsPublic ? (u.author.username ?? null) : null,
            fullName: u.author.fullName,
            avatarUrl: authorIsPublic ? buildPublicMediaUrl(u.author.avatarStorageKey) : null,
            isPublic: authorIsPublic,
          }
        : null,
      status: u.status,
      verifiedFacts: Array.isArray(u.verifiedFacts)
        ? (u.verifiedFacts as StudyUnitVerifiedFact[])
        : [],
      interpretations: Array.isArray(u.interpretations)
        ? (u.interpretations as StudyUnitInterpretation[])
        : [],
      uncertainties: Array.isArray(u.uncertainties)
        ? (u.uncertainties as StudyUnitUncertainty[])
        : [],
      citedSources: Array.isArray(u.citedSources) ? (u.citedSources as StudyUnitCitedSource[]) : [],
      practicalActivity: u.practicalActivity,
      mracScore: u.mracScore,
      mracBreakdown: asMracBreakdown(u.mracBreakdown),
      linkType: u.linkType,
      promptVersion: u.promptVersion,
      modelUsed: u.modelUsed,
      tokensConsumed: u.tokensConsumed,
      starCount: u.stars.length,
      isStarredByMe: viewerUserId ? u.stars.some((s) => s.userId === viewerUserId) : false,
      commentCount: u._count.comments,
      curator: u.curatedBy
        ? {
            id: u.curatedBy.id,
            slug: curatorIsPublic ? (u.curatedBy.username ?? null) : null,
            fullName: u.curatedBy.fullName,
            avatarUrl: curatorIsPublic ? buildPublicMediaUrl(u.curatedBy.avatarStorageKey) : null,
            isPublic: curatorIsPublic,
            lattesUrl: u.curatedBy.lattesUrl,
            githubUrl: u.curatedBy.githubUrl,
            linkedinUrl: u.curatedBy.linkedinUrl,
          }
        : null,
      curatedAt: u.curatedAt ? u.curatedAt.toISOString() : null,
      curationChecklist: (u.curationChecklist as CurationChecklist | null) ?? null,
      curationDecisionNote: u.curationDecisionNote,
      curatorNotes: (u as any).curatorNotes ?? null,
      humanEditsDiff: ((u as any).humanEditsDiff as HumanEditDiffItem[] | null) ?? [],
      curatorCertificateHash: (u as any).curatedById && u.curatedAt
        ? createHash('sha256').update(`cert:${u.id}:${(u as any).curatedById}:${u.curatedAt.toISOString()}`).digest('hex')
        : null,
      creditMinutesAwarded: u.creditMinutesAwarded,
      publishedAt: u.publishedAt ? u.publishedAt.toISOString() : null,
      createdAt: u.createdAt.toISOString(),
    };
  }

  private toEngineItem(e: {
    id: string;
    slug: string;
    name: string;
    description: string;
    areaSlug: string;
    ownerUserId: string;
    organizationId: string | null;
    sourceSlugs: string[];
    promptTemplate: string;
    promptVersion: string;
    modelName: string;
    mracWeights: unknown;
    rules: unknown;
    visibility: EditorialEngineItem['visibility'];
    cadence?: string;
    status?: string;
    runInitialTest?: boolean;
    nextRunAt?: Date | null;
    lastRunAt?: Date | null;
    curriculumContext?: string | null;
    linkedProgramIds?: string[];
    linkedComponentIds?: string[];
    filters?: unknown;
    extractionPrompt?: string | null;
    mracScoringPrompt?: string | null;
    synthesisPrompt?: string | null;
    termsAcceptedAt?: Date | null;
    termsVersion?: string | null;
    institutionApproved: boolean;
    importedFromId: string | null;
    tokenBudgetMonthly: number;
    tokensUsed: number;
    createdAt: Date;
    updatedAt: Date;
    owner: {
      username?: string | null;
      fullName: string;
      avatarStorageKey?: string | null;
      lattesUrl: string | null;
      githubUrl: string | null;
      profile?: { isPublic: boolean } | null;
    };
    organization: {
      name: string;
      slug?: string | null;
      logoStorageKey?: string | null;
      isPublic?: boolean;
    } | null;
    _count: { studyUnits: number };
  }): EditorialEngineItem {
    const ownerIsPublic = e.owner.profile?.isPublic ?? true;
    const orgIsPublic = e.organization?.isPublic ?? true;
    return {
      id: e.id,
      slug: e.slug,
      name: e.name,
      description: e.description,
      areaSlug: e.areaSlug,
      ownerUserId: e.ownerUserId,
      ownerSlug: ownerIsPublic ? (e.owner.username ?? null) : null,
      ownerName: e.owner.fullName,
      ownerAvatarUrl: ownerIsPublic ? buildPublicMediaUrl(e.owner.avatarStorageKey) : null,
      ownerIsPublic,
      ownerLattesUrl: e.owner.lattesUrl,
      ownerGithubUrl: e.owner.githubUrl,
      organizationId: e.organizationId,
      organizationSlug: orgIsPublic ? (e.organization?.slug ?? null) : null,
      organizationName: e.organization?.name ?? null,
      organizationLogoUrl: orgIsPublic ? buildPublicMediaUrl(e.organization?.logoStorageKey) : null,
      organizationIsPublic: orgIsPublic,
      sourceSlugs: e.sourceSlugs,
      promptTemplate: e.promptTemplate,
      promptVersion: e.promptVersion,
      modelName: e.modelName,
      mracWeights: asMracBreakdown(e.mracWeights),
      rules: (e.rules && typeof e.rules === 'object' ? e.rules : {}) as Record<string, unknown>,
      visibility: e.visibility,
      cadence: (e.cadence as EditorialEngineItem['cadence']) ?? 'WEEKLY',
      status: (e.status as EditorialEngineItem['status']) ?? 'ACTIVE',
      runInitialTest: e.runInitialTest ?? true,
      nextRunAt: e.nextRunAt ? e.nextRunAt.toISOString() : null,
      lastRunAt: e.lastRunAt ? e.lastRunAt.toISOString() : null,
      curriculumContext: e.curriculumContext ?? null,
      linkedProgramIds: e.linkedProgramIds ?? [],
      linkedComponentIds: e.linkedComponentIds ?? [],
      filters:
        e.filters && typeof e.filters === 'object'
          ? (e.filters as EditorialEngineItem['filters'])
          : undefined,
      extractionPrompt: e.extractionPrompt ?? null,
      mracScoringPrompt: e.mracScoringPrompt ?? null,
      synthesisPrompt: e.synthesisPrompt ?? null,
      termsAcceptedAt: e.termsAcceptedAt ? e.termsAcceptedAt.toISOString() : null,
      termsVersion: e.termsVersion ?? null,
      institutionApproved: e.institutionApproved,
      importedFromId: e.importedFromId,
      tokenBudgetMonthly: e.tokenBudgetMonthly,
      tokensUsed: e.tokensUsed,
      unitsGeneratedCount: e._count.studyUnits,
      createdAt: e.createdAt.toISOString(),
      updatedAt: e.updatedAt.toISOString(),
    };
  }

  private toCollabAppItem(a: {
    id: string;
    userId: string;
    requestedAreas: string[];
    motivation: string;
    lattesUrl: string | null;
    githubUrl: string | null;
    linkedinUrl: string | null;
    status: CollaboratorApplicationItem['status'];
    reviewNotes: string | null;
    reviewedAt: Date | null;
    createdAt: Date;
    user: { fullName: string; email: string };
  }): CollaboratorApplicationItem {
    return {
      id: a.id,
      userId: a.userId,
      userFullName: a.user.fullName,
      userEmail: a.user.email,
      requestedAreas: a.requestedAreas,
      motivation: a.motivation,
      lattesUrl: a.lattesUrl,
      githubUrl: a.githubUrl,
      linkedinUrl: a.linkedinUrl,
      status: a.status,
      reviewNotes: a.reviewNotes,
      reviewedAt: a.reviewedAt ? a.reviewedAt.toISOString() : null,
      createdAt: a.createdAt.toISOString(),
    };
  }
}
