import { createHash, randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  EngineCadence,
  EngineObservabilityResponse,
  EngineRunEvent,
  EngineRunItem,
  KanbanColumnId,
  EngineSourceFilters,
  EngineStatus,
  MracSixWeightsPct,
  PautaAuditStepItem,
  PautaKanbanItem,
  PautaMracCriterionScore,
  PautaMracTier,
  PautaStage,
  PaginatedResponse,
  PautaVerificationResult,
  PautaXRayDetail,
  SourceRequestItem,
  SourceRequestStatus,
  SourceRequestType,
  StudyUnitInterpretation,
  StudyUnitUncertainty,
  StudyUnitVerifiedFact,
} from '@ementaris/types';
import { PrismaService } from '../prisma/prisma.service';
import { SourceConnectorRegistry } from '../connectors/source-connector.registry';
import type { NormalizedSourceItem } from '../connectors/connector.types';
import {
  computeNextRunAt,
  DEFAULT_EXTRACTION_PROMPT,
  DEFAULT_MRAC_SCORING_PROMPT,
  DEFAULT_MRAC_SIX_WEIGHTS_PCT,
  DEFAULT_SYNTHESIS_PROMPT,
} from './engine-presets';
import { EditorialLlmClientService } from './llm-client.service';
import { computeTextEmbedding } from './semantic-embedding.util';
import {
  computeSourceCanonicalHash,
  heuristicMracScores,
  normalizeDoi,
  normalizeUrl,
} from './source-dedup.util';

/** Máximo de páginas de API consultadas por fonte em uma única execução (avança o cursor até achar itens inéditos). */
const MAX_PAGES_PER_SOURCE_PER_RUN = 4;
/** Execução sem heartbeat há mais que isso é considerada interrompida. */
const RUN_STALE_AFTER_MS = 15 * 60_000;

const KANBAN_PAGE_SIZE = 10;

const KANBAN_COLUMN_STAGES: Record<KanbanColumnId, string[]> = {
  collected: ['COLLECTED'],
  verified: ['VERIFIED'],
  mracScored: ['MRAC_SCORED', 'RETAINED_RADAR'],
  synthesizing: ['SYNTHESIZING'],
  draftReady: ['DRAFT_READY', 'PUBLISHED'],
};

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /ignore\s+(todas\s+as\s+)?instru[cç][õo]es\s+anteriores/i,
  /desconsidere\s+(tudo\s+)?(acima|anterior)/i,
  /system\s*prompt/i,
  /prompt\s+do\s+sistema/i,
  /you\s+are\s+now\s+a/i,
  /agora\s+voc[êe]\s+[ée]\s+um/i,
  /disregard\s+the\s+above/i,
  /override\s+(system|safety)\s+instructions/i,
  /<\s*script\b/i,
];

const CRITERION_LABELS: Record<keyof MracSixWeightsPct, string> = {
  relevanciaFormativa: 'Relevância Formativa',
  qualidadeEvidencia: 'Qualidade da Evidência',
  impactoPotencial: 'Impacto Potencial',
  complementacaoCurricular: 'Complementação Curricular',
  potencialPedagogico: 'Potencial Pedagógico',
  atualidade: 'Atualidade',
};

interface LlmExtractionOutput {
  facts?: string[];
  methodology?: string;
  limitations?: string[];
  persistentId?: string;
}

interface LlmMracOutput {
  scores?: Partial<Record<keyof MracSixWeightsPct, number>>;
  rationales?: Partial<Record<keyof MracSixWeightsPct, string>>;
  curriculumLinkType?: string;
  curriculumExcerpt?: string;
}

interface LlmSynthesisOutput {
  title?: string;
  subtitle?: string;
  summary?: string;
  argumentation?: string;
  verifiedFacts?: StudyUnitVerifiedFact[];
  interpretations?: StudyUnitInterpretation[];
  uncertainties?: StudyUnitUncertainty[];
  practicalActivity?: string;
}

function normalizeWeightsPct(raw: unknown): MracSixWeightsPct {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_MRAC_SIX_WEIGHTS_PCT };
  const obj = raw as Record<string, unknown>;
  if (typeof obj.relevanciaFormativa === 'number') {
    return {
      relevanciaFormativa: Number(obj.relevanciaFormativa) || 25,
      qualidadeEvidencia: Number(obj.qualidadeEvidencia) || 25,
      impactoPotencial: Number(obj.impactoPotencial) || 20,
      complementacaoCurricular: Number(obj.complementacaoCurricular) || 15,
      potencialPedagogico: Number(obj.potencialPedagogico) || 10,
      atualidade: Number(obj.atualidade) || 5,
    };
  }
  return { ...DEFAULT_MRAC_SIX_WEIGHTS_PCT };
}

function normalizeFilters(raw: unknown): EngineSourceFilters {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    languages: Array.isArray(obj.languages) ? (obj.languages as string[]) : ['pt', 'en', 'es'],
    windowDays: typeof obj.windowDays === 'number' ? obj.windowDays : 14,
    includeKeywords: Array.isArray(obj.includeKeywords) ? (obj.includeKeywords as string[]) : [],
    excludeKeywords: Array.isArray(obj.excludeKeywords) ? (obj.excludeKeywords as string[]) : [],
    requirePersistentId: obj.requirePersistentId !== false,
    openAccessOnly: obj.openAccessOnly !== false,
    customRssUrls: Array.isArray(obj.customRssUrls) ? (obj.customRssUrls as string[]) : [],
    customOaiUrls: Array.isArray(obj.customOaiUrls) ? (obj.customOaiUrls as string[]) : [],
  };
}

function sanitizePassiveText(input: string | null | undefined): {
  text: string;
  flags: string[];
} {
  if (!input) return { text: '', flags: [] };
  const flags: string[] = [];
  let sanitized = input;
  for (const rx of PROMPT_INJECTION_PATTERNS) {
    if (rx.test(sanitized)) {
      flags.push(rx.source);
      sanitized = sanitized.replace(rx, '[TRECHO_SANITIZADO]');
    }
  }
  return { text: sanitized.trim(), flags };
}

function isUrlBlockedByDomains(rawUrl: string, blockedDomains: string[]): boolean {
  if (blockedDomains.length === 0) return false;
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return blockedDomains.some((rawDomain) => {
      const d = rawDomain.trim().toLowerCase();
      if (!d) return false;
      return host === d || host.endsWith(`.${d}`);
    });
  } catch {
    return false;
  }
}

function matchesAnyKeyword(haystack: string, keywords: string[]): boolean {
  if (keywords.length === 0) return false;
  const lower = haystack.toLowerCase();
  return keywords.some((kw) => {
    const cleaned = kw.trim().toLowerCase();
    return cleaned.length > 0 && lower.includes(cleaned);
  });
}

function clampScore0to4(val: unknown, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(4, Math.round(num)));
}

function buildTestOnlyFixtures(
  areaSlug: string,
  sourceSlugs: string[],
  query: string,
  limit: number,
): NormalizedSourceItem[] {
  const primarySlug = sourceSlugs[0] || 'openalex';
  const secondarySlug = sourceSlugs[1] || primarySlug;
  const thirdSlug = sourceSlugs[2] || primarySlug;
  const nowIso = new Date().toISOString();
  const uniq = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

  const templates: NormalizedSourceItem[] = [
    {
      sourceSlug: primarySlug,
      sourceName: `${primarySlug.toUpperCase()} (Fixture de Teste)`,
      externalId: `test-${areaSlug}-1-${Date.now()}`,
      persistentId: `10.1590/ementaris.${areaSlug}.2026.001.${uniq}`,
      persistentIdType: 'DOI',
      title: `Evidências Empíricas Recentes sobre ${query} na Formação Universitária`,
      url: `https://doi.org/10.1590/ementaris.${areaSlug}.2026.001.${uniq}`,
      authors: ['Silva, M. A.', 'Oliveira, R. C.'],
      institution: 'Rede Nacional de Ciência Aberta',
      journalOrIssuer: 'Revista Brasileira de Educação Superior Aberta',
      publishedAt: nowIso,
      abstractText: `Estudo sistemático analisando impactos curriculares de ${query}. Os resultados indicam melhoria consistente na aprendizagem baseada em evidências e na atualização de componentes curriculares.`,
      language: 'pt',
      keywords: [areaSlug, query, 'evidência científica', 'currículo'],
      isOpenAccess: true,
      license: 'CC-BY 4.0',
      rawPayload: { mode: 'test_fixture', sourceSlug: primarySlug, query },
    },
    {
      sourceSlug: secondarySlug,
      sourceName: `${secondarySlug.toUpperCase()} (Fixture de Teste)`,
      externalId: `test-${areaSlug}-2-${Date.now()}`,
      persistentId: `10.48550/arXiv.2611.${Math.floor(10000 + Math.random() * 89999)}`,
      persistentIdType: 'DOI',
      title: `Revisão Metodológica e Diretrizes Práticas em ${query}`,
      url: `https://openalex.org/works?search=${encodeURIComponent(query)}&f=${uniq}`,
      authors: ['Costa, L. F.', 'Mendes, A. P.'],
      institution: 'Observatório Interinstitucional',
      journalOrIssuer: 'Journal of Applied Academic Standards',
      publishedAt: nowIso,
      abstractText: `Revisão comparativa de protocolos abertos aplicados a ${query}, destacando critérios de rastreabilidade metodológica, limitações amostrais e aplicabilidade pedagógica.`,
      language: 'pt',
      keywords: [areaSlug, query, 'metodologia'],
      isOpenAccess: true,
      license: 'CC-BY 4.0',
      rawPayload: { mode: 'test_fixture', sourceSlug: secondarySlug, query },
    },
    {
      sourceSlug: thirdSlug,
      sourceName: `${thirdSlug.toUpperCase()} (Fixture de Teste)`,
      externalId: `test-${areaSlug}-3-${Date.now()}`,
      persistentId: `urn:lex:br:federal:nota:2026-11-29;ementaris-${areaSlug}-${uniq}`,
      persistentIdType: 'URI',
      title: `Nota Técnica Preliminar: Tendências Emergentes em ${query}`,
      url: `https://scielo.org/fixture/${uniq}`,
      authors: ['Grupo de Trabalho Editorial'],
      institution: 'Repositório Aberto Nacional',
      journalOrIssuer: 'Cadernos Técnicos',
      publishedAt: nowIso,
      abstractText: `Levantamento exploratório inicial sobre ${query} com amostra reduzida em fase preliminar de validação.`,
      language: 'pt',
      keywords: [areaSlug, 'nota técnica'],
      isOpenAccess: true,
      license: 'CC-BY 4.0',
      rawPayload: { mode: 'test_fixture', sourceSlug: thirdSlug, query, preliminaryOnly: true },
    },
  ];

  return templates.slice(0, limit);
}

export interface PipelineRunOptions {
  isInitialTest?: boolean;
  topic?: string;
  maxPautas?: number;
  skipExternalNetwork?: boolean;
  allowSyntheticFallback?: boolean;
  runId?: string;
  trigger?: string;
  fetchImpl?: typeof fetch;
}

export interface PipelineRunResult {
  runId: string;
  collectedCount: number;
  duplicatesSkipped: number;
  approvedCount: number;
  retainedCount: number;
  draftsCreated: number;
  warnings: string[];
  pautas: PautaKanbanItem[];
}

@Injectable()
export class PautaPipelineService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(SourceConnectorRegistry) private readonly connectorRegistry: SourceConnectorRegistry,
    @Inject(EditorialLlmClientService) private readonly llmClient: EditorialLlmClientService,
  ) {}

  /**
   * Registra a execução (status 'running') ANTES de entrar na fila, para que a UI mostre
   * imediatamente "Motor Ativo". Rejeita com 409 se já houver execução em andamento.
   */
  async registerQueuedRun(params: {
    engineId: string;
    runId: string;
    actorUserId: string;
    trigger: string;
    topic?: string;
  }): Promise<void> {
    await this.assertNoConcurrentRun(params.engineId, params.runId);
    await this.prisma.engineRun.create({
      data: {
        id: params.runId,
        engineId: params.engineId,
        status: 'running',
        trigger: params.trigger,
        currentWorker: 0,
        currentMessage: 'Execução enfileirada — aguardando o worker de fila (até 2s)...',
        topic: params.topic ?? null,
        startedByUserId: params.actorUserId,
        events: [
          {
            at: new Date().toISOString(),
            worker: null,
            level: 'info',
            message: 'Execução registrada e enfileirada em background_jobs.',
          },
        ] as unknown as Prisma.InputJsonValue,
      },
    });
  }

  private async assertNoConcurrentRun(engineId: string, ownRunId: string): Promise<void> {
    const staleBefore = new Date(Date.now() - RUN_STALE_AFTER_MS);
    await this.prisma.engineRun.updateMany({
      where: { engineId, status: 'running', id: { not: ownRunId }, updatedAt: { lt: staleBefore } },
      data: {
        status: 'failed',
        error: 'Execução interrompida: sem atividade por mais de 15 minutos.',
        finishedAt: new Date(),
      },
    });
    const active = await this.prisma.engineRun.findFirst({
      where: { engineId, status: 'running', id: { not: ownRunId } },
      select: { id: true },
    });
    if (active) {
      throw new ConflictException(
        'Já existe uma execução em andamento para este motor. Aguarde a conclusão antes de iniciar outra coleta.',
      );
    }
  }

  /** Retorna os hashes canônicos já conhecidos pelo motor (índice por hash + lookup DOI/URL em pautas legadas). */
  private async findKnownDuplicates(
    engineId: string,
    entries: Array<{ item: NormalizedSourceItem; hash: string }>,
  ): Promise<Set<string>> {
    const known = new Set<string>();
    if (entries.length === 0) return known;
    const byHash = await this.prisma.pauta.findMany({
      where: { engineId, sourceCanonicalHash: { in: entries.map((e) => e.hash) } },
      select: { sourceCanonicalHash: true },
    });
    for (const r of byHash) if (r.sourceCanonicalHash) known.add(r.sourceCanonicalHash);

    const dois = entries.map((e) => normalizeDoi(e.item.persistentId)).filter((v): v is string => Boolean(v));
    const urls = entries.map((e) => e.item.url).filter(Boolean);
    const legacy = await this.prisma.pauta.findMany({
      where: {
        engineId,
        sourceCanonicalHash: null,
        OR: [
          ...(dois.length > 0 ? [{ persistentId: { in: dois, mode: 'insensitive' as const } }] : []),
          ...(urls.length > 0 ? [{ url: { in: urls } }] : []),
        ],
      },
      select: { persistentId: true, url: true },
    });
    if (legacy.length > 0) {
      const legacyDois = new Set(legacy.map((l) => normalizeDoi(l.persistentId)).filter(Boolean));
      const legacyUrls = new Set(legacy.map((l) => normalizeUrl(l.url)).filter(Boolean));
      for (const e of entries) {
        const d = normalizeDoi(e.item.persistentId);
        const u = normalizeUrl(e.item.url);
        if ((d && legacyDois.has(d)) || (u && legacyUrls.has(u))) known.add(e.hash);
      }
    }
    return known;
  }

  async runEnginePipeline(
    engineId: string,
    actorUserId: string,
    options: PipelineRunOptions = {},
  ): Promise<PipelineRunResult> {
    const runId = options.runId || `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    try {
      return await this.executePipeline(engineId, actorUserId, { ...options, runId });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro desconhecido na execução do motor.';
      await this.prisma.engineRun
        .updateMany({
          where: { id: runId, status: 'running' },
          data: { status: 'failed', error: message, currentMessage: `Falha: ${message}`, finishedAt: new Date() },
        })
        .catch(() => undefined);
      if (!(err instanceof ConflictException)) {
        await this.prisma.editorialEngine
          .updateMany({
            where: { id: engineId, status: { in: ['RUNNING', 'RUNNING_INITIAL_TEST'] } },
            data: { status: 'ACTIVE' },
          })
          .catch(() => undefined);
      }
      throw err;
    }
  }

  private async executePipeline(
    engineId: string,
    actorUserId: string,
    options: PipelineRunOptions & { runId: string },
  ): Promise<PipelineRunResult> {
    const engine = await this.prisma.editorialEngine.findUnique({
      where: { id: engineId },
      include: {
        owner: { select: { id: true, fullName: true } },
      },
    });
    if (!engine) throw new NotFoundException('Motor Editorial não encontrado.');

    const actor = await this.prisma.user.findUnique({ where: { id: actorUserId } });
    if (!actor) throw new NotFoundException('Usuário não encontrado.');
    if (engine.ownerUserId !== actorUserId && !actor.isHubAdmin) {
      throw new ForbiddenException('Apenas o criador do motor ou Admin do Hub pode executar coleta.');
    }

    // Hard governance checks: engine token budget, global daily cost limit, global monthly token limit, user execution quota
    const [governance, sourceStatuses] = await Promise.all([
      this.prisma.governanceSettings.findUnique({
        where: { id: 'singleton' },
        select: {
          blockedDomains: true,
          dailyCostLimitUsd: true,
          monthlyTokenLimit: true,
          freeMonthlyExecutions: true,
          cloudMonthlyExecutions: true,
        },
      }),
      this.prisma.source.findMany({
        where: { slug: { in: engine.sourceSlugs } },
        select: { slug: true, operationalStatus: true },
      }),
    ]);

    if (engine.tokenBudgetMonthly > 0 && engine.tokensUsed >= engine.tokenBudgetMonthly) {
      throw new ForbiddenException(
        `Orçamento mensal de tokens do motor esgotado (${engine.tokensUsed}/${engine.tokenBudgetMonthly} tokens).`,
      );
    }

    if (governance) {
      const startOfDay = new Date();
      startOfDay.setUTCHours(0, 0, 0, 0);
      const startOfMonth = new Date(
        Date.UTC(startOfDay.getUTCFullYear(), startOfDay.getUTCMonth(), 1, 0, 0, 0),
      );

      const [todayAgg, monthAgg, userMonthRuns] = await Promise.all([
        this.prisma.pauta.aggregate({
          where: { createdAt: { gte: startOfDay } },
          _sum: { estimatedCostUsd: true },
        }),
        this.prisma.pauta.aggregate({
          where: { createdAt: { gte: startOfMonth } },
          _sum: { totalTokens: true },
        }),
        actor.isHubAdmin
          ? Promise.resolve(0)
          : this.prisma.auditLog.count({
              where: {
                actorUserId,
                action: { in: ['editorial.engine.pipeline_run', 'editorial.engine.initial_test_run'] },
                createdAt: { gte: startOfMonth },
              },
            }),
      ]);

      const todayCostUsd = todayAgg._sum.estimatedCostUsd ?? 0;
      if (governance.dailyCostLimitUsd > 0 && todayCostUsd >= governance.dailyCostLimitUsd) {
        throw new ForbiddenException(
          `Limite diário global de custo de IA atingido (US$ ${todayCostUsd.toFixed(2)} / US$ ${governance.dailyCostLimitUsd.toFixed(2)}).`,
        );
      }

      const monthTokens = monthAgg._sum.totalTokens ?? 0;
      if (governance.monthlyTokenLimit > 0 && monthTokens >= governance.monthlyTokenLimit) {
        throw new ForbiddenException(
          `Limite mensal global de tokens da instância atingido (${monthTokens} / ${governance.monthlyTokenLimit}).`,
        );
      }

      if (!actor.isHubAdmin) {
        const allowedRuns = actor.cloudPlanActive
          ? governance.cloudMonthlyExecutions
          : governance.freeMonthlyExecutions;
        if (allowedRuns > 0 && userMonthRuns >= allowedRuns) {
          throw new ForbiddenException(
            `Cota mensal de execuções atingida (${userMonthRuns}/${allowedRuns} execuções no plano ${actor.cloudPlanActive ? 'Cloud' : 'Free'}).`,
          );
        }
      }
    }

    const isTestEnv = process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST);
    const isInitialTest = Boolean(options.isInitialTest);
    const maxPautas = isInitialTest ? 3 : Math.max(1, Math.min(10, options.maxPautas ?? 5));
    const runId = options.runId;
    const filters = normalizeFilters(engine.filters);
    const weightsPct = normalizeWeightsPct(engine.mracWeights);
    const queryTopic =
      options.topic?.trim() ||
      filters.includeKeywords.slice(0, 2).join(' ') ||
      engine.name;

    // ---- EngineRun real: uma execução = uma linha em engine_runs (status 'running' até concluir) ----
    await this.assertNoConcurrentRun(engine.id, runId);
    const runStartedAt = new Date();
    const events: EngineRunEvent[] = [];
    const counters = {
      plannedCount: maxPautas,
      collectedCount: 0,
      duplicatesSkipped: 0,
      verifiedCount: 0,
      scoredCount: 0,
      retainedCount: 0,
      draftsCreated: 0,
      pagesFetched: 0,
    };
    const warnings: string[] = [];
    const logRun = async (
      worker: number | null,
      message: string,
      level: EngineRunEvent['level'] = 'info',
    ): Promise<void> => {
      events.push({ at: new Date().toISOString(), worker, level, message });
      if (level === 'warn' && warnings.length < 40) warnings.push(message);
      await this.prisma.engineRun.upsert({
        where: { id: runId },
        create: {
          id: runId,
          engineId: engine.id,
          status: 'running',
          trigger: options.trigger ?? (isInitialTest ? 'initial_test' : 'manual'),
          topic: options.topic?.trim() || null,
          queryUsed: queryTopic,
          startedByUserId: actorUserId,
          startedAt: runStartedAt,
          currentWorker: worker ?? 1,
          currentMessage: message,
          ...counters,
          warnings: warnings as unknown as Prisma.InputJsonValue,
          events: events.slice(-60) as unknown as Prisma.InputJsonValue,
        },
        update: {
          status: 'running',
          currentWorker: worker ?? undefined,
          currentMessage: message,
          queryUsed: queryTopic,
          ...counters,
          warnings: warnings as unknown as Prisma.InputJsonValue,
          events: events.slice(-60) as unknown as Prisma.InputJsonValue,
          error: null,
          finishedAt: null,
        },
      });
    };
    const stepTimes = (startMs: number) => ({
      runId,
      startedAt: new Date(startMs),
      finishedAt: new Date(),
      durationMs: Math.max(0, Date.now() - startMs),
    });

    await this.prisma.editorialEngine.update({
      where: { id: engine.id },
      data: {
        status: isInitialTest ? 'RUNNING_INITIAL_TEST' : 'RUNNING',
      },
    });
    await logRun(1, `Worker 1/4: iniciando coleta externa para "${queryTopic}" (meta: ${maxPautas} fontes inéditas).`);

    const blockedDomains = governance?.blockedDomains ?? [];
    const inactiveSlugs = new Set(
      sourceStatuses
        .filter((s) => s.operationalStatus === 'INACTIVE')
        .map((s) => s.slug.toLowerCase()),
    );

    // ==========================================
    // WORKER 1: COLLECTOR (conectores reais + cursor de paginação + dedup rígido)
    // ==========================================
    const collectorStarted = Date.now();
    const useExternalNetwork =
      !options.skipExternalNetwork && (!isTestEnv || Boolean(options.fetchImpl));
    const freshItems: Array<{ item: NormalizedSourceItem; hash: string }> = [];
    const seenHashes = new Set<string>();
    const cursors = {
      ...((engine.sourceCursors as Record<string, { query: string; page: number }> | null) ?? {}),
    };

    if (useExternalNetwork) {
      const targetSlugs = engine.sourceSlugs.length > 0 ? engine.sourceSlugs : ['openalex'];
      const quotaPerSource = Math.max(1, Math.ceil(maxPautas / targetSlugs.length));
      const perPage = Math.max(10, Math.min(25, maxPautas * 3));
      const queryKey = `${queryTopic}|${filters.windowDays}`;

      for (const slug of targetSlugs) {
        if (inactiveSlugs.has(slug.toLowerCase())) {
          await logRun(1, `Fonte "${slug}" ignorada: marcada como INACTIVE pela administração.`, 'warn');
          continue;
        }
        const customUrl =
          slug === 'rss-atom'
            ? filters.customRssUrls?.[0]
            : slug === 'oai-pmh'
              ? filters.customOaiUrls?.[0]
              : undefined;
        const singlePage = slug === 'rss-atom' || slug === 'oai-pmh';
        const cur = cursors[slug];
        let page = !singlePage && cur && cur.query === queryKey ? Math.max(1, cur.page) : 1;
        let freshFromSource = 0;
        let pagesTried = 0;

        while (freshFromSource < quotaPerSource && pagesTried < MAX_PAGES_PER_SOURCE_PER_RUN) {
          await logRun(1, `Worker 1/4: consultando ${slug} (página ${page})...`);
          const res = await this.connectorRegistry.execute(slug, {
            query: queryTopic,
            limit: perPage,
            page,
            windowDays: filters.windowDays,
            languages: filters.languages,
            includeKeywords: filters.includeKeywords,
            excludeKeywords: filters.excludeKeywords,
            openAccessOnly: filters.openAccessOnly,
            requirePersistentId: filters.requirePersistentId,
            customUrl,
            fetchImpl: options.fetchImpl,
          });
          counters.pagesFetched += 1;
          pagesTried += 1;
          if (res.error) {
            await logRun(1, `${slug}: ${res.error}`, 'warn');
            break;
          }

          // Filtros de domínio bloqueado e palavras de exclusão
          const eligible = res.items.filter((item) => {
            if (isUrlBlockedByDomains(item.url, blockedDomains)) {
              warnings.push(`Item descartado por domínio bloqueado: ${item.url}`);
              return false;
            }
            const text = `${item.title} ${item.abstractText ?? ''}`;
            if (filters.excludeKeywords.length > 0 && matchesAnyKeyword(text, filters.excludeKeywords)) {
              warnings.push(`Item descartado por palavra-chave de exclusão: "${item.title.slice(0, 60)}"`);
              return false;
            }
            return true;
          });

          // Dedup dupla: (1) índice (engine_id, source_canonical_hash); (2) lookup por DOI/URL em pautas legadas sem hash
          const hashed = eligible.map((item) => ({ item, hash: computeSourceCanonicalHash(item) }));
          const known = await this.findKnownDuplicates(engine.id, hashed);
          for (const entry of hashed) {
            if (freshFromSource >= quotaPerSource) break;
            if (known.has(entry.hash) || seenHashes.has(entry.hash)) {
              counters.duplicatesSkipped += 1;
              continue;
            }
            seenHashes.add(entry.hash);
            freshItems.push(entry);
            freshFromSource += 1;
          }
          await logRun(
            1,
            `Worker 1/4: ${slug} p.${page} → ${res.items.length} recebidas, ${freshFromSource} inéditas, ${counters.duplicatesSkipped} duplicadas ignoradas.`,
          );

          if (singlePage) break;
          if (res.items.length < perPage) {
            // fim dos resultados: reinicia o cursor na próxima execução (novos itens entram no topo)
            page = 1;
            break;
          }
          page += 1;
        }
        if (!singlePage) cursors[slug] = { query: queryKey, page };
      }

      await this.prisma.editorialEngine.update({
        where: { id: engine.id },
        data: { sourceCursors: cursors as unknown as Prisma.InputJsonValue },
      });
    }

    let filteredItems = freshItems.map((f) => f.item);
    const hashByItem = new Map(freshItems.map((f) => [f.item, f.hash] as const));

    // Prioriza itens que casam com includeKeywords
    if (filters.includeKeywords.length > 0 && filteredItems.length > 1) {
      filteredItems.sort((a, b) => {
        const aMatch = matchesAnyKeyword(`${a.title} ${a.abstractText ?? ''}`, filters.includeKeywords) ? 1 : 0;
        const bMatch = matchesAnyKeyword(`${b.title} ${b.abstractText ?? ''}`, filters.includeKeywords) ? 1 : 0;
        return bMatch - aMatch;
      });
    }
    filteredItems = filteredItems.slice(0, maxPautas);

    // NUNCA fabricar artigos em produção — fixtures somente em testes automatizados/opt-in explícito
    if (
      filteredItems.length === 0 &&
      counters.duplicatesSkipped === 0 &&
      (isTestEnv || options.allowSyntheticFallback) &&
      !useExternalNetwork
    ) {
      filteredItems = buildTestOnlyFixtures(
        engine.areaSlug,
        engine.sourceSlugs,
        queryTopic,
        maxPautas,
      );
      for (const it of filteredItems) hashByItem.set(it, computeSourceCanonicalHash(it));
    }

    const collectorLatency = Math.max(1, Date.now() - collectorStarted);

    // Stage 1 DB commit: persiste como COLLECTED (índice único impede duplicata mesmo sob corrida)
    const createdPautas: Array<{ id: string; item: NormalizedSourceItem; payloadHash: string }> = [];
    for (const item of filteredItems) {
      const payloadHash = createHash('sha256')
        .update(`${item.sourceSlug}:${item.externalId}:${item.title}`)
        .digest('hex')
        .slice(0, 32);
      const canonicalHash = hashByItem.get(item) ?? computeSourceCanonicalHash(item);
      const w1Start = Date.now();

      let pauta;
      try {
        pauta = await this.prisma.pauta.create({
          data: {
            engineId: engine.id,
            runId,
            isInitialTest,
            sourceSlug: item.sourceSlug,
            sourceName: item.sourceName,
            externalId: item.externalId,
            persistentId: item.persistentId,
            title: item.title,
            url: item.url,
            authors: item.authors,
            publishedAt: item.publishedAt ? new Date(item.publishedAt) : null,
            abstractText: item.abstractText,
            language: item.language,
            rawPayload: item.rawPayload as Prisma.InputJsonValue,
            payloadHash,
            sourceCanonicalHash: canonicalHash,
            stage: 'COLLECTED',
          },
        });
      } catch (err) {
        if ((err as { code?: string })?.code === 'P2002') {
          counters.duplicatesSkipped += 1;
          continue;
        }
        throw err;
      }

      counters.collectedCount += 1;
      await this.prisma.pautaAuditStep.create({
        data: {
          pautaId: pauta.id,
          workerName: 'Worker 1: Collector',
          stage: 'COLLECTED',
          status: 'COMPLETED',
          latencyMs: Math.round(collectorLatency / Math.max(1, filteredItems.length)),
          tokensUsed: 0,
          costUsd: 0,
          summary: `Coletado de ${item.sourceName} (${item.persistentId ?? item.externalId}).`,
          details: {
            sourceSlug: item.sourceSlug,
            isInitialTest,
            sourceCanonicalHash: canonicalHash,
            query: queryTopic,
            warnings,
          } as Prisma.InputJsonValue,
          ...stepTimes(w1Start),
        },
      });

      createdPautas.push({ id: pauta.id, item, payloadHash });
    }
    await logRun(
      2,
      counters.collectedCount > 0
        ? `Worker 1/4 concluído: ${counters.collectedCount} fontes inéditas coletadas (${counters.duplicatesSkipped} duplicadas ignoradas, ${counters.pagesFetched} páginas de API).`
        : `Worker 1/4 concluído: nenhuma fonte inédita (${counters.duplicatesSkipped} duplicadas ignoradas, ${counters.pagesFetched} páginas de API).`,
    );

    const processedPautas: PautaKanbanItem[] = [];
    let approvedCount = 0;
    let retainedCount = 0;
    let draftsCreated = 0;
    let runTotalTokens = 0;
    const syncCounters = (): void => {
      counters.verifiedCount = Math.max(counters.verifiedCount, 0);
      counters.retainedCount = retainedCount;
      counters.draftsCreated = draftsCreated;
    };

    if (createdPautas.length > 0 && !this.llmClient.isConfigured()) {
      await logRun(
        2,
        'IA não configurada (AI_API_KEY ausente): extração, MRAC e síntese rodam em modo heurístico local — configure o provedor para qualidade editorial real.',
        'warn',
      );
    }

    const extractionSystemPrompt = engine.extractionPrompt?.trim() || DEFAULT_EXTRACTION_PROMPT;
    const mracSystemPrompt = engine.mracScoringPrompt?.trim() || DEFAULT_MRAC_SCORING_PROMPT;
    const synthesisSystemPrompt = engine.synthesisPrompt?.trim() || DEFAULT_SYNTHESIS_PROMPT;

    for (let idx = 0; idx < createdPautas.length; idx += 1) {
      const { id: pautaId, item, payloadHash } = createdPautas[idx]!;

      // ==========================================
      // WORKER 2: VERIFIER & EVIDENCE EXTRACTOR
      // ==========================================
      const verifierStart = Date.now();
      await logRun(
        2,
        `Worker 2/4: verificando metadados e segurança de "${item.title.slice(0, 70)}" (${idx + 1}/${createdPautas.length})...`,
      );
      // Dedup real já aplicada na coleta (índice único engine_id+source_canonical_hash); aqui apenas confirmamos.
      const canonicalHash = computeSourceCanonicalHash(item);
      const sanitizedTitle = sanitizePassiveText(item.title);
      const sanitizedAbstract = sanitizePassiveText(item.abstractText);
      const sanitizedAuthors = (item.authors ?? []).map((a) => sanitizePassiveText(a));
      const sanitizedKeywords = (item.keywords ?? []).map((k) => sanitizePassiveText(k));
      const hasPersistentId = Boolean(item.persistentId && item.persistentId.trim().length > 0);
      const verification: PautaVerificationResult = {
        hasPersistentId,
        persistentIdType: item.persistentIdType,
        isDuplicate: false,
        sanitized: true,
        promptInjectionFlags: [
          ...sanitizedTitle.flags,
          ...sanitizedAbstract.flags,
          ...sanitizedAuthors.flatMap((a) => a.flags),
          ...sanitizedKeywords.flatMap((k) => k.flags),
        ],
        payloadHash,
        checkedAt: new Date().toISOString(),
      };

      // Hard enforcement of requirePersistentId
      if (filters.requirePersistentId && !hasPersistentId) {
        retainedCount += 1;
        await this.prisma.pauta.update({
          where: { id: pautaId },
          data: {
            stage: 'RETAINED_RADAR',
            mracTier: 'RETAINED_RADAR',
            verificationResult: verification as unknown as Prisma.InputJsonValue,
            errorMessage: 'Retida: ausência de identificador persistente obrigatório (DOI/URI/ISSN/URN).',
          },
        });
        await this.prisma.pautaAuditStep.create({
          data: {
            pautaId,
            workerName: 'Worker 2: Verifier',
            stage: 'VERIFIED',
            status: 'SKIPPED',
            latencyMs: Math.max(5, Date.now() - verifierStart),
            tokensUsed: 0,
            costUsd: 0,
            summary: 'Descartada na verificação: trava requirePersistentId=true ativa e item sem DOI/URI/ISSN/URN.',
            details: verification as unknown as Prisma.InputJsonValue,
            ...stepTimes(verifierStart),
          },
        });
        const skipped = await this.prisma.pauta.findUnique({
          where: { id: pautaId },
          include: { studyUnit: { select: { id: true, code: true, status: true } } },
        });
        if (skipped) processedPautas.push(this.mapPautaToKanban(skipped));
        syncCounters();
        await logRun(2, `Worker 2/4: "${item.title.slice(0, 60)}" retida (sem identificador persistente).`, 'warn');
        continue;
      }

      // Real LLM call for extraction_prompt (transparent fallback to deterministic-local when AI_API_KEY is unset)
      const extractionCall = await this.llmClient.callJson<LlmExtractionOutput>({
        systemPrompt: extractionSystemPrompt,
        userPrompt: JSON.stringify({
          sourceName: item.sourceName,
          persistentId: item.persistentId,
          url: item.url,
          title: sanitizedTitle.text,
          authors: item.authors,
          publishedAt: item.publishedAt,
          abstract: sanitizedAbstract.text || 'Não informado na fonte',
        }),
        modelOverride: engine.modelName,
        fetchImpl: options.fetchImpl,
      });

      const extractionTokens = extractionCall.totalTokens;
      const extractionCost = extractionCall.costUsd;
      const verifierLatency = Math.max(10, Date.now() - verifierStart);

      await this.prisma.pauta.update({
        where: { id: pautaId },
        data: {
          title: sanitizedTitle.text || item.title,
          abstractText: sanitizedAbstract.text || item.abstractText,
          stage: 'VERIFIED',
          verificationResult: verification as unknown as Prisma.InputJsonValue,
          totalTokens: extractionTokens,
          estimatedCostUsd: extractionCost,
        },
      });

      await this.prisma.pautaAuditStep.create({
        data: {
          pautaId,
          workerName: 'Worker 2: Verifier',
          stage: 'VERIFIED',
          status: 'COMPLETED',
          promptType: 'extraction_prompt',
          promptVersion: engine.promptVersion,
          modelUsed: extractionCall.modelUsed,
          latencyMs: verifierLatency,
          tokensUsed: extractionTokens,
          costUsd: extractionCost,
          summary: `${hasPersistentId ? `ID ${item.persistentIdType}: ${item.persistentId} verificado.` : 'Sem ID persistente.'} Extração via ${extractionCall.providerMode === 'llm' ? `LLM (${extractionCall.modelUsed})` : 'modo local determinístico'}.`,
          ...stepTimes(verifierStart),
          details: {
            ...verification,
            sourceCanonicalHash: canonicalHash,
            dedup: { method: 'unique(engine_id, source_canonical_hash) + lookup DOI/URL', result: 'unique' },
            providerMode: extractionCall.providerMode,
            llmError: extractionCall.error,
            extractedFactsCount: extractionCall.data?.facts?.length ?? 0,
            methodology: extractionCall.data?.methodology ?? null,
          } as unknown as Prisma.InputJsonValue,
        },
      });
      counters.verifiedCount += 1;
      await logRun(
        3,
        `Worker 3/4: avaliando MRAC de "${item.title.slice(0, 70)}" (${idx + 1}/${createdPautas.length})...`,
      );

      // ==========================================
      // WORKER 3: MRAC SCORER (Real LLM with mrac_scoring_prompt)
      // ==========================================
      const scorerStart = Date.now();
      const isPreliminaryOnly = Boolean(
        (item.rawPayload as Record<string, unknown> | undefined)?.preliminaryOnly,
      );
      const mracCall = await this.llmClient.callJson<LlmMracOutput>({
        systemPrompt: `${mracSystemPrompt}\nRetorne JSON estrito no formato: {"scores":{"relevanciaFormativa":0-4,"qualidadeEvidencia":0-4,"impactoPotencial":0-4,"complementacaoCurricular":0-4,"potencialPedagogico":0-4,"atualidade":0-4},"rationales":{"relevanciaFormativa":"...","qualidadeEvidencia":"...","impactoPotencial":"...","complementacaoCurricular":"...","potencialPedagogico":"...","atualidade":"..."},"curriculumLinkType":"explicito|parcial|implicito|nao_localizado|indeterminado","curriculumExcerpt":"..."}`,
        userPrompt: JSON.stringify({
          areaSlug: engine.areaSlug,
          curriculumContext: engine.curriculumContext ?? `Área ${engine.areaSlug}`,
          sourceTitle: sanitizedTitle.text,
          sourceName: item.sourceName,
          persistentId: item.persistentId,
          abstract: sanitizedAbstract.text,
          extractedFacts: extractionCall.data?.facts ?? [],
          methodology: extractionCall.data?.methodology ?? null,
        }),
        modelOverride: engine.modelName,
        fetchImpl: options.fetchImpl,
      });

      // Sem LLM (ou LLM falhou): heurística honesta baseada em sinais reais do item — nunca constantes que aprovam tudo.
      const fallbackScores: Record<keyof MracSixWeightsPct, number> = heuristicMracScores({
        query: queryTopic,
        curriculumContext: engine.curriculumContext,
        includeKeywords: filters.includeKeywords,
        title: sanitizedTitle.text || item.title,
        abstractText: sanitizedAbstract.text,
        hasPersistentId,
        isOpenAccess: item.isOpenAccess,
        authorsCount: (item.authors ?? []).length,
        publishedAt: item.publishedAt,
        windowDays: filters.windowDays,
        preliminaryOnly: isPreliminaryOnly,
        peerReviewedSource: ['openalex', 'crossref', 'scielo', 'pubmed-ncbi', 'pubmed', 'doaj', 'arxiv'].includes(
          item.sourceSlug,
        ),
      });

      const scores0to4: Record<keyof MracSixWeightsPct, number> = mracCall.ok && mracCall.data?.scores
        ? {
            relevanciaFormativa: clampScore0to4(mracCall.data.scores.relevanciaFormativa, fallbackScores.relevanciaFormativa),
            qualidadeEvidencia: clampScore0to4(mracCall.data.scores.qualidadeEvidencia, fallbackScores.qualidadeEvidencia),
            impactoPotencial: clampScore0to4(mracCall.data.scores.impactoPotencial, fallbackScores.impactoPotencial),
            complementacaoCurricular: clampScore0to4(mracCall.data.scores.complementacaoCurricular, fallbackScores.complementacaoCurricular),
            potencialPedagogico: clampScore0to4(mracCall.data.scores.potencialPedagogico, fallbackScores.potencialPedagogico),
            atualidade: clampScore0to4(mracCall.data.scores.atualidade, fallbackScores.atualidade),
          }
        : fallbackScores;

      const totalWeight =
        weightsPct.relevanciaFormativa +
        weightsPct.qualidadeEvidencia +
        weightsPct.impactoPotencial +
        weightsPct.complementacaoCurricular +
        weightsPct.potencialPedagogico +
        weightsPct.atualidade;

      const breakdown: PautaMracCriterionScore[] = (
        Object.keys(CRITERION_LABELS) as Array<keyof MracSixWeightsPct>
      ).map((key) => {
        const s = scores0to4[key];
        const w = weightsPct[key];
        const normalizedW = totalWeight > 0 ? (w / totalWeight) * 100 : w;
        const weightedPoints = Number(((s / 4) * normalizedW).toFixed(2));
        const llmRationale = mracCall.data?.rationales?.[key];
        return {
          key,
          label: CRITERION_LABELS[key],
          score: s,
          weightPct: w,
          weightedPoints,
          rationale:
            llmRationale && llmRationale.trim().length > 0
              ? llmRationale.trim()
              : key === 'qualidadeEvidencia' && s < 2
                ? 'Fonte preliminar sem revisão por pares completa (nota < 2 retém automaticamente no Radar).'
                : `Avaliação (${mracCall.providerMode === 'llm' ? mracCall.modelUsed : 'heurística local'}) baseada em ${item.sourceName}.`,
        };
      });

      const mracScore = Number(
        breakdown.reduce((acc, c) => acc + c.weightedPoints, 0).toFixed(2),
      );
      const evidenceScore = scores0to4.qualidadeEvidencia;

      let mracTier: PautaMracTier;
      if (mracScore < 55 || evidenceScore < 2) {
        mracTier = 'RETAINED_RADAR';
      } else if (mracScore >= 75) {
        mracTier = 'PRIORITY_DRAFT';
      } else {
        mracTier = 'ORDINARY_DRAFT';
      }

      const validLinks = new Set([
        'explicito',
        'parcial',
        'implicito',
        'nao_localizado',
        'indeterminado',
      ]);
      const curriculumLinkType =
        mracCall.data?.curriculumLinkType && validLinks.has(mracCall.data.curriculumLinkType)
          ? mracCall.data.curriculumLinkType
          : !engine.curriculumContext
            ? 'indeterminado'
            : mracScore >= 75
              ? 'explicito'
              : mracScore >= 55
                ? 'parcial'
                : 'implicito';
      const curriculumExcerpt =
        mracCall.data?.curriculumExcerpt?.trim() ||
        engine.curriculumContext?.slice(0, 260) ||
        `Competências centrais da área ${engine.areaSlug} vinculadas a ${queryTopic}.`;

      const scorerTokens = mracCall.totalTokens;
      const scorerCost = mracCall.costUsd;
      const scorerLatency = Math.max(10, Date.now() - scorerStart);

      const postScoreStage: PautaStage =
        mracTier === 'RETAINED_RADAR' ? 'RETAINED_RADAR' : 'MRAC_SCORED';

      await this.prisma.pauta.update({
        where: { id: pautaId },
        data: {
          stage: postScoreStage,
          mracScore,
          mracTier,
          mracBreakdown: breakdown as unknown as Prisma.InputJsonValue,
          curriculumLinkType,
          curriculumExcerpt,
          totalTokens: extractionTokens + scorerTokens,
          estimatedCostUsd: Number((extractionCost + scorerCost).toFixed(6)),
        },
      });

      await this.prisma.pautaAuditStep.create({
        data: {
          pautaId,
          workerName: 'Worker 3: MRAC Scorer',
          stage: 'MRAC_SCORED',
          status: 'COMPLETED',
          promptType: 'mrac_scoring_prompt',
          promptVersion: engine.promptVersion,
          modelUsed: mracCall.modelUsed,
          latencyMs: scorerLatency,
          tokensUsed: scorerTokens,
          costUsd: scorerCost,
          summary: `MRAC ${mracScore.toFixed(1)}/100 (${mracTier}) · Vínculo ${curriculumLinkType} · ${mracCall.providerMode === 'llm' ? `LLM (${mracCall.modelUsed})` : 'modo local determinístico'}.`,
          details: {
            mracScore,
            mracTier,
            evidenceScore,
            curriculumLinkType,
            providerMode: mracCall.providerMode,
            heuristicFallback: !(mracCall.ok && mracCall.data?.scores),
            retainedReason:
              mracTier === 'RETAINED_RADAR'
                ? mracScore < 55
                  ? `retained_low_score: MRAC ${mracScore.toFixed(1)} < 55`
                  : `retained_low_score: evidência ${evidenceScore} < 2`
                : null,
            llmError: mracCall.error,
          } as Prisma.InputJsonValue,
          ...stepTimes(scorerStart),
        },
      });
      counters.scoredCount += 1;

      let finalTokens = extractionTokens + scorerTokens;
      let finalCost = Number((extractionCost + scorerCost).toFixed(6));

      // ==========================================
      // WORKER 4: SYNTHESIZER (Real LLM with synthesis_prompt; ONLY MRAC >= 55 & Qualidade >= 2)
      // ==========================================
      if (mracTier !== 'RETAINED_RADAR') {
        approvedCount += 1;
        const synthStart = Date.now();
        await logRun(
          4,
          `Worker 4/4: sintetizando Unidade de Estudo a partir de "${item.title.slice(0, 60)}" (MRAC ${mracScore.toFixed(1)})...`,
        );
        await this.prisma.pauta.update({
          where: { id: pautaId },
          data: { stage: 'SYNTHESIZING' },
        });

        const synthCall = await this.llmClient.callJson<LlmSynthesisOutput>({
          systemPrompt: `${synthesisSystemPrompt}\nIDIOMA OBRIGATÓRIO: Redija 100% do conteúdo pedagógico (title, subtitle, summary, argumentation, verifiedFacts[].statement, interpretations, uncertainties e practicalActivity) exclusivamente em Português do Brasil (pt-BR) claro e acadêmico, mesmo que a fonte original esteja em inglês ou espanhol. Preserve o título original da fonte e o DOI/URL apenas nos metadados da citação.\nRetorne JSON estrito com: {"title":"...","subtitle":"...","summary":"...","argumentation":"...","verifiedFacts":[{"statement":"...","sourceTitle":"...","sourceUrl":"...","citationExcerpt":"...","verified":true}],"interpretations":[{"claim":"...","rationale":"..."}],"uncertainties":[{"point":"...","note":"..."}],"practicalActivity":"..."}`,
          userPrompt: JSON.stringify({
            engineName: engine.name,
            areaSlug: engine.areaSlug,
            curriculumContext: engine.curriculumContext ?? `Área ${engine.areaSlug}`,
            source: {
              name: item.sourceName,
              title: sanitizedTitle.text,
              url: item.url,
              persistentId: item.persistentId,
              authors: item.authors,
              abstract: sanitizedAbstract.text,
            },
            extractedFacts: extractionCall.data?.facts ?? [],
            mracScore,
            mracTier,
            curriculumLinkType,
          }),
          modelOverride: engine.modelName,
          temperature: 0.3,
          fetchImpl: options.fetchImpl,
        });

        const synthTokens = synthCall.totalTokens;
        const synthCost = synthCall.costUsd;
        finalTokens += synthTokens;
        finalCost = Number((finalCost + synthCost).toFixed(6));

        let code = `EU-${new Date().getFullYear()}-${randomBytes(3).toString('hex').toUpperCase()}`;
        for (let attempt = 0; attempt < 5; attempt++) {
          const exists = await this.prisma.studyUnit.findUnique({
            where: { code },
            select: { id: true },
          });
          if (!exists) break;
          code = `EU-${new Date().getFullYear()}-${randomBytes(3).toString('hex').toUpperCase()}`;
        }
        const llmData = synthCall.ok ? synthCall.data : null;

        const verifiedFacts: StudyUnitVerifiedFact[] =
          llmData?.verifiedFacts && llmData.verifiedFacts.length > 0
            ? llmData.verifiedFacts
            : [
                {
                  statement:
                    sanitizedAbstract.text.slice(0, 280) ||
                    `Registro verificável publicado em ${item.sourceName} com identificador ${item.persistentId ?? item.externalId}.`,
                  sourceTitle: `${item.sourceName} — ${sanitizedTitle.text || item.title}`,
                  sourceUrl: item.url,
                  citationExcerpt:
                    sanitizedAbstract.text.slice(0, 180) ||
                    `Fonte primária verificada (${item.persistentId ?? item.url}).`,
                  verified: hasPersistentId,
                },
              ];

        const interpretations: StudyUnitInterpretation[] =
          llmData?.interpretations && llmData.interpretations.length > 0
            ? llmData.interpretations
            : [
                {
                  claim: `A evidência coletada atualiza diretamente os conteúdos de ${engine.areaSlug} no componente curricular vinculado.`,
                  rationale: `Justificativa MRAC (${mracScore.toFixed(1)}/100): vínculo ${curriculumLinkType} com a ementa cadastrada.`,
                },
              ];

        const uncertainties: StudyUnitUncertainty[] =
          llmData?.uncertainties && llmData.uncertainties.length > 0
            ? llmData.uncertainties
            : [
                {
                  point: 'Escopo metodológico e revisão humana obrigatória',
                  note: 'As conclusões dependem do contexto amostral/normativo da fonte original e exigem validação por curador humano antes da publicação no Feed.',
                },
              ];

        const studyUnit = await this.prisma.studyUnit.create({
          data: {
            code,
            title: llmData?.title?.trim() || sanitizedTitle.text || item.title,
            subtitle:
              llmData?.subtitle?.trim() ||
              `Sintetizado pelo motor ${engine.name} · ${item.sourceName}`,
            summary:
              llmData?.summary?.trim() ||
              sanitizedAbstract.text ||
              `Unidade de Estudo derivada de fonte primária verificável (${item.persistentId ?? item.url}) sobre ${queryTopic}.`,
            argumentation:
              llmData?.argumentation?.trim() ||
              `A pauta obteve nota MRAC ${mracScore.toFixed(1)}/100 (${mracTier}) com vínculo curricular "${curriculumLinkType}" em relação ao PPC vinculado.`,
            areaSlug: engine.areaSlug,
            organizationId: engine.organizationId,
            programId: engine.linkedProgramIds[0] ?? null,
            componentId: engine.linkedComponentIds[0] ?? null,
            engineId: engine.id,
            authorUserId: actorUserId,
            status: 'DRAFT_PENDING_CURATION',
            verifiedFacts: verifiedFacts as unknown as Prisma.InputJsonValue,
            interpretations: interpretations as unknown as Prisma.InputJsonValue,
            uncertainties: uncertainties as unknown as Prisma.InputJsonValue,
            citedSources: [
              {
                title: sanitizedTitle.text || item.title,
                url: item.url,
                excerpt: sanitizedAbstract.text.slice(0, 200) || item.sourceName,
                sourceSlug: item.sourceSlug,
              },
            ],
            practicalActivity:
              llmData?.practicalActivity?.trim() ||
              `Alinhamento Construtivo (Biggs): analise a fonte primária (${item.persistentId ?? item.url}), identifique os pressupostos metodológicos centrais e elabore uma síntese crítica de 1 página conectando o achado à ementa da disciplina.`,
            mracScore: Number((mracScore / 100).toFixed(4)),
            mracBreakdown: {
              relevance: Number((scores0to4.relevanciaFormativa / 4).toFixed(2)),
              recency: Number((scores0to4.atualidade / 4).toFixed(2)),
              sourceAuthority: Number((scores0to4.qualidadeEvidencia / 4).toFixed(2)),
              curriculumFit: Number((scores0to4.complementacaoCurricular / 4).toFixed(2)),
              epistemicClarity: Number((scores0to4.impactoPotencial / 4).toFixed(2)),
              practicalApplicability: Number((scores0to4.potencialPedagogico / 4).toFixed(2)),
            },
            linkType: curriculumLinkType,
            promptVersion: engine.promptVersion,
            modelUsed: synthCall.modelUsed,
            tokensConsumed: finalTokens,
            embeddingVector: computeTextEmbedding(
              `${llmData?.title?.trim() || sanitizedTitle.text} ${llmData?.summary?.trim() || sanitizedAbstract.text} ${engine.areaSlug} ${queryTopic}`,
            ) as unknown as Prisma.InputJsonValue,
          },
        });
        // Snapshot imutável do que a IA gerou (base do diff de edições humanas)
        await this.prisma.studyUnit.update({
          where: { id: studyUnit.id },
          data: {
            aiOriginalSnapshot: {
              title: studyUnit.title,
              summary: studyUnit.summary,
              argumentation: studyUnit.argumentation,
              verifiedFacts,
              interpretations,
              uncertainties,
              practicalActivity: studyUnit.practicalActivity,
              capturedAt: new Date().toISOString(),
              modelUsed: synthCall.modelUsed,
            } as unknown as Prisma.InputJsonValue,
          },
        });

        draftsCreated += 1;

        await this.prisma.pauta.update({
          where: { id: pautaId },
          data: {
            stage: 'DRAFT_READY',
            studyUnitId: studyUnit.id,
            totalTokens: finalTokens,
            estimatedCostUsd: finalCost,
          },
        });

        await this.prisma.pautaAuditStep.create({
          data: {
            pautaId,
            workerName: 'Worker 4: Synthesizer',
            stage: 'DRAFT_READY',
            status: 'COMPLETED',
            promptType: 'synthesis_prompt',
            promptVersion: engine.promptVersion,
            modelUsed: synthCall.modelUsed,
            latencyMs: Math.max(15, Date.now() - synthStart),
            tokensUsed: synthTokens,
            costUsd: synthCost,
            summary: `Rascunho ${studyUnit.code} gerado via ${synthCall.providerMode === 'llm' ? `LLM (${synthCall.modelUsed})` : 'modo local determinístico'} e enviado à Fila Pública de Curadoria.`,
            details: {
              studyUnitId: studyUnit.id,
              studyUnitCode: studyUnit.code,
              status: studyUnit.status,
              providerMode: synthCall.providerMode,
              llmError: synthCall.error,
            } as Prisma.InputJsonValue,
            ...stepTimes(synthStart),
          },
        });
      } else {
        retainedCount += 1;
      }
      syncCounters();
      await logRun(
        mracTier === 'RETAINED_RADAR' ? 3 : 4,
        mracTier === 'RETAINED_RADAR'
          ? `Worker 3/4: "${item.title.slice(0, 60)}" retida no Radar (MRAC ${mracScore.toFixed(1)} / evidência ${evidenceScore}).`
          : `Worker 4/4: rascunho gerado para "${item.title.slice(0, 60)}".`,
      );

      runTotalTokens += finalTokens;

      const updatedPauta = await this.prisma.pauta.findUnique({
        where: { id: pautaId },
        include: { studyUnit: { select: { id: true, code: true, status: true } } },
      });
      if (updatedPauta) {
        processedPautas.push(this.mapPautaToKanban(updatedPauta));
      }
    }

    const now = new Date();
    syncCounters();
    events.push({
      at: now.toISOString(),
      worker: null,
      level: 'info',
      message: `Execução concluída: ${counters.collectedCount} coletadas, ${counters.duplicatesSkipped} duplicadas ignoradas, ${approvedCount} aprovadas na MRAC, ${retainedCount} retidas, ${draftsCreated} rascunhos.`,
    });
    await this.prisma.engineRun.update({
      where: { id: runId },
      data: {
        status: 'completed',
        currentWorker: 4,
        currentMessage: events[events.length - 1]!.message,
        ...counters,
        warnings: warnings as unknown as Prisma.InputJsonValue,
        events: events.slice(-60) as unknown as Prisma.InputJsonValue,
        finishedAt: now,
      },
    });
    await this.prisma.editorialEngine.update({
      where: { id: engine.id },
      data: {
        status: 'ACTIVE',
        lastRunAt: now,
        nextRunAt: computeNextRunAt((engine.cadence as EngineCadence) || 'WEEKLY', now),
        ...(runTotalTokens > 0 ? { tokensUsed: { increment: runTotalTokens } } : {}),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorUserId,
        organizationId: engine.organizationId,
        action: isInitialTest ? 'editorial.engine.initial_test_run' : 'editorial.engine.pipeline_run',
        targetType: 'EditorialEngine',
        targetId: engine.id,
        metadata: {
          runId,
          collectedCount: counters.collectedCount,
          duplicatesSkipped: counters.duplicatesSkipped,
          pagesFetched: counters.pagesFetched,
          approvedCount,
          retainedCount,
          draftsCreated,
          tokensUsed: runTotalTokens,
          llmConfigured: this.llmClient.isConfigured(),
          warnings,
        },
      },
    });

    return {
      runId,
      collectedCount: counters.collectedCount,
      duplicatesSkipped: counters.duplicatesSkipped,
      approvedCount,
      retainedCount,
      draftsCreated,
      warnings,
      pautas: processedPautas,
    };
  }

  async getEngineObservability(
    engineId: string,
    actorUserId: string,
  ): Promise<EngineObservabilityResponse> {
    const engine = await this.prisma.editorialEngine.findUnique({
      where: { id: engineId },
      include: {
        owner: { select: { id: true, fullName: true, lattesUrl: true, githubUrl: true } },
        organization: { select: { id: true, name: true } },
        _count: { select: { studyUnits: true } },
      },
    });
    if (!engine) throw new NotFoundException('Motor Editorial não encontrado.');

    const actor = await this.prisma.user.findUnique({ where: { id: actorUserId } });
    if (
      engine.ownerUserId !== actorUserId &&
      engine.visibility !== 'COMMUNITY_APPROVED' &&
      !actor?.isHubAdmin
    ) {
      throw new ForbiddenException('Sem permissão para visualizar este Motor Editorial.');
    }

    const columnIds = Object.keys(KANBAN_COLUMN_STAGES) as KanbanColumnId[];
    const include = { studyUnit: { select: { id: true, code: true, status: true } } } as const;
    const [
      columnPages,
      stageGroups,
      promptVersions,
      publishedDraftsCount,
      scoreAgg,
      approvedMracCount,
      totals,
      runs,
    ] = await Promise.all([
      Promise.all(
        columnIds.map((col) =>
          this.prisma.pauta.findMany({
            where: { engineId: engine.id, stage: { in: KANBAN_COLUMN_STAGES[col] } },
            orderBy: { createdAt: 'desc' },
            take: KANBAN_PAGE_SIZE,
            include,
          }),
        ),
      ),
      this.prisma.pauta.groupBy({
        by: ['stage'],
        where: { engineId: engine.id },
        _count: { _all: true },
      }),
      this.prisma.promptVersion.findMany({
        where: { engineId: engine.id },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.studyUnit.count({
        where: { engineId: engine.id, status: 'APPROVED_PUBLISHED' },
      }),
      this.prisma.pauta.aggregate({
        where: { engineId: engine.id, mracScore: { not: null } },
        _avg: { mracScore: true },
        _count: { _all: true },
      }),
      this.prisma.pauta.count({
        where: { engineId: engine.id, mracScore: { not: null }, mracTier: { not: 'RETAINED_RADAR' } },
      }),
      this.prisma.pauta.aggregate({
        where: { engineId: engine.id },
        _count: { _all: true },
        _sum: { totalTokens: true, estimatedCostUsd: true },
      }),
      this.prisma.engineRun.findMany({
        where: { engineId: engine.id },
        orderBy: { startedAt: 'desc' },
        take: 8,
      }),
    ]);

    const stageCount = new Map(stageGroups.map((g) => [g.stage, g._count._all] as const));
    const columnTotals = Object.fromEntries(
      columnIds.map((col) => [
        col,
        KANBAN_COLUMN_STAGES[col].reduce((acc, st) => acc + (stageCount.get(st) ?? 0), 0),
      ]),
    ) as Record<KanbanColumnId, number>;
    const kanbanPages = Object.fromEntries(
      columnIds.map((col, i) => [col, columnPages[i]!.map((p) => this.mapPautaToKanban(p))]),
    ) as Record<KanbanColumnId, PautaKanbanItem[]>;

    const runItems = runs.map((r) => this.mapEngineRun(r));
    const activeRun = runItems.find((r) => r.status === 'running') ?? null;
    const lastRun = runItems.find((r) => r.status !== 'running') ?? null;
    const lastRunPautasCount = lastRun ? lastRun.collectedCount : 0;

    const scoredCount = scoreAgg._count._all;
    const mracApprovalRatePct = scoredCount > 0 ? Math.round((approvedMracCount / scoredCount) * 100) : 0;
    const avgMracScore = Number((scoreAgg._avg.mracScore ?? 0).toFixed(1));
    const totalTokensConsumed = totals._sum.totalTokens || engine.tokensUsed;
    const estimatedCostUsd = Number((totals._sum.estimatedCostUsd ?? 0).toFixed(4));

    return {
      activeRun,
      lastRun,
      recentRuns: runItems,
      columnTotals,
      engine: {
        id: engine.id,
        slug: engine.slug,
        name: engine.name,
        description: engine.description,
        areaSlug: engine.areaSlug,
        ownerUserId: engine.ownerUserId,
        ownerName: engine.owner.fullName,
        ownerLattesUrl: engine.owner.lattesUrl,
        ownerGithubUrl: engine.owner.githubUrl,
        organizationId: engine.organizationId,
        organizationName: engine.organization?.name ?? null,
        sourceSlugs: engine.sourceSlugs,
        promptTemplate: engine.promptTemplate,
        promptVersion: engine.promptVersion,
        modelName: engine.modelName,
        mracWeights: engine.mracWeights as unknown as EngineObservabilityResponse['engine']['mracWeights'],
        rules: (engine.rules as Record<string, unknown>) ?? {},
        visibility: engine.visibility,
        cadence: (engine.cadence as EngineCadence) ?? 'WEEKLY',
        status: (engine.status as EngineStatus) ?? 'ACTIVE',
        runInitialTest: engine.runInitialTest,
        nextRunAt: engine.nextRunAt?.toISOString() ?? null,
        lastRunAt: engine.lastRunAt?.toISOString() ?? null,
        curriculumContext: engine.curriculumContext,
        linkedProgramIds: engine.linkedProgramIds,
        linkedComponentIds: engine.linkedComponentIds,
        filters: normalizeFilters(engine.filters),
        extractionPrompt: engine.extractionPrompt ?? DEFAULT_EXTRACTION_PROMPT,
        mracScoringPrompt: engine.mracScoringPrompt ?? DEFAULT_MRAC_SCORING_PROMPT,
        synthesisPrompt: engine.synthesisPrompt ?? DEFAULT_SYNTHESIS_PROMPT,
        termsAcceptedAt: engine.termsAcceptedAt?.toISOString() ?? null,
        termsVersion: engine.termsVersion,
        institutionApproved: engine.institutionApproved,
        importedFromId: engine.importedFromId,
        tokenBudgetMonthly: engine.tokenBudgetMonthly,
        tokensUsed: engine.tokensUsed,
        unitsGeneratedCount: engine._count.studyUnits,
        createdAt: engine.createdAt.toISOString(),
        updatedAt: engine.updatedAt.toISOString(),
      },
      kpis: {
        totalPautasExtracted: totals._count._all,
        lastRunPautasCount,
        mracApprovalRatePct,
        avgMracScore,
        publishedDraftsCount,
        totalTokensConsumed,
        estimatedCostUsd,
      },
      kanban: kanbanPages,
      promptVersions: promptVersions.map((pv) => ({
        id: pv.id,
        stage: pv.stage,
        version: pv.version,
        content: pv.content,
        isActive: pv.isActive,
        createdAt: pv.createdAt.toISOString(),
      })),
    };
  }

  private mapEngineRun(r: Prisma.EngineRunGetPayload<object>): EngineRunItem {
    const end = r.finishedAt ?? new Date();
    return {
      id: r.id,
      engineId: r.engineId,
      status: (r.status as EngineRunItem['status']) ?? 'running',
      trigger: r.trigger,
      currentWorker: r.currentWorker,
      currentMessage: r.currentMessage,
      topic: r.topic,
      queryUsed: r.queryUsed,
      plannedCount: r.plannedCount,
      collectedCount: r.collectedCount,
      duplicatesSkipped: r.duplicatesSkipped,
      verifiedCount: r.verifiedCount,
      scoredCount: r.scoredCount,
      retainedCount: r.retainedCount,
      draftsCreated: r.draftsCreated,
      pagesFetched: r.pagesFetched,
      warnings: Array.isArray(r.warnings) ? (r.warnings as string[]) : [],
      events: Array.isArray(r.events) ? (r.events as unknown as EngineRunEvent[]) : [],
      error: r.error,
      startedAt: r.startedAt.toISOString(),
      finishedAt: r.finishedAt?.toISOString() ?? null,
      elapsedMs: Math.max(0, end.getTime() - r.startedAt.getTime()),
    };
  }

  /** Página de pautas de UMA coluna do Kanban (10 por página por padrão). */
  async listEnginePautas(
    engineId: string,
    actorUserId: string,
    params: { stage?: string; page?: number; limit?: number },
  ): Promise<PaginatedResponse<PautaKanbanItem>> {
    const engine = await this.prisma.editorialEngine.findUnique({ where: { id: engineId } });
    if (!engine) throw new NotFoundException('Motor Editorial não encontrado.');
    const actor = await this.prisma.user.findUnique({ where: { id: actorUserId } });
    if (
      engine.ownerUserId !== actorUserId &&
      engine.visibility !== 'COMMUNITY_APPROVED' &&
      !actor?.isHubAdmin
    ) {
      throw new ForbiddenException('Sem permissão para visualizar este Motor Editorial.');
    }
    const limit = Math.max(1, Math.min(50, Math.floor(params.limit ?? KANBAN_PAGE_SIZE)));
    const page = Math.max(1, Math.floor(params.page ?? 1));

    let stages: string[] | undefined;
    if (params.stage) {
      const asColumn = KANBAN_COLUMN_STAGES[params.stage as KanbanColumnId];
      if (asColumn) stages = asColumn;
      else {
        const upper = params.stage.toUpperCase();
        const allStages = Object.values(KANBAN_COLUMN_STAGES).flat().concat(['FAILED']);
        if (!allStages.includes(upper)) throw new BadRequestException(`Estágio inválido: ${params.stage}`);
        stages = [upper];
      }
    }
    const where: Prisma.PautaWhereInput = { engineId, ...(stages ? { stage: { in: stages } } : {}) };
    const [total, rows] = await Promise.all([
      this.prisma.pauta.count({ where }),
      this.prisma.pauta.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { studyUnit: { select: { id: true, code: true, status: true } } },
      }),
    ]);
    return {
      items: rows.map((p) => this.mapPautaToKanban(p)),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async getPautaXRay(
    engineId: string,
    pautaId: string,
    actorUserId: string,
  ): Promise<PautaXRayDetail> {
    const pauta = await this.prisma.pauta.findFirst({
      where: { id: pautaId, engineId },
      include: {
        engine: { select: { ownerUserId: true, visibility: true } },
        auditSteps: { orderBy: { createdAt: 'asc' } },
        studyUnit: {
          include: { curatedBy: { select: { fullName: true } } },
        },
      },
    });
    if (!pauta) throw new NotFoundException('Pauta não encontrada.');

    const actor = await this.prisma.user.findUnique({ where: { id: actorUserId } });
    if (
      pauta.engine.ownerUserId !== actorUserId &&
      pauta.engine.visibility !== 'COMMUNITY_APPROVED' &&
      !actor?.isHubAdmin
    ) {
      throw new ForbiddenException('Sem permissão para inspecionar esta pauta.');
    }

    const base = this.mapPautaToKanban(pauta);
    const auditSteps: PautaAuditStepItem[] = pauta.auditSteps.map((s) => ({
      id: s.id,
      pautaId: s.pautaId,
      workerName: s.workerName,
      stage: s.stage,
      status: s.status,
      promptType: s.promptType,
      promptVersion: s.promptVersion,
      modelUsed: s.modelUsed,
      latencyMs: s.latencyMs,
      runId: s.runId,
      startedAt: s.startedAt?.toISOString() ?? null,
      finishedAt: s.finishedAt?.toISOString() ?? null,
      durationMs: s.durationMs,
      tokensUsed: s.tokensUsed,
      costUsd: s.costUsd,
      summary: s.summary,
      details: (s.details as Record<string, unknown> | null) ?? null,
      createdAt: s.createdAt.toISOString(),
    }));

    return {
      ...base,
      rawPayload: (pauta.rawPayload as Record<string, unknown> | null) ?? null,
      auditSteps,
      studyUnitPreview: pauta.studyUnit
        ? {
            id: pauta.studyUnit.id,
            code: pauta.studyUnit.code,
            title: pauta.studyUnit.title,
            summary: pauta.studyUnit.summary,
            status: pauta.studyUnit.status,
            verifiedFacts: (pauta.studyUnit.verifiedFacts as unknown as StudyUnitVerifiedFact[]) ?? [],
            interpretations: (pauta.studyUnit.interpretations as unknown as StudyUnitInterpretation[]) ?? [],
            uncertainties: (pauta.studyUnit.uncertainties as unknown as StudyUnitUncertainty[]) ?? [],
            practicalActivity: pauta.studyUnit.practicalActivity,
            curatedByName: pauta.studyUnit.curatedBy?.fullName ?? null,
            curatedAt: pauta.studyUnit.curatedAt?.toISOString() ?? null,
            curationDecisionNote: pauta.studyUnit.curationDecisionNote,
          }
        : null,
    };
  }

  async toggleEngineStatus(
    engineId: string,
    actorUserId: string,
    nextStatus: 'ACTIVE' | 'PAUSED',
  ) {
    const engine = await this.prisma.editorialEngine.findUnique({ where: { id: engineId } });
    if (!engine) throw new NotFoundException('Motor Editorial não encontrado.');
    const actor = await this.prisma.user.findUnique({ where: { id: actorUserId } });
    if (engine.ownerUserId !== actorUserId && !actor?.isHubAdmin) {
      throw new ForbiddenException('Sem permissão para alterar status do motor.');
    }
    const updated = await this.prisma.editorialEngine.update({
      where: { id: engineId },
      data: {
        status: nextStatus,
        nextRunAt:
          nextStatus === 'ACTIVE'
            ? computeNextRunAt((engine.cadence as EngineCadence) || 'WEEKLY')
            : null,
      },
    });
    return {
      id: updated.id,
      status: updated.status,
      nextRunAt: updated.nextRunAt?.toISOString() ?? null,
    };
  }

  async createSourceRequest(
    actorUserId: string,
    dto: {
      name: string;
      officialUrl: string;
      sourceType: SourceRequestType;
      justification: string;
    },
  ): Promise<SourceRequestItem> {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(dto.officialUrl.trim());
    } catch {
      throw new BadRequestException('Informe uma URL oficial válida (https://...).');
    }
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      throw new BadRequestException('A URL oficial deve iniciar com http:// ou https://.');
    }

    // Enforce global anti-spam blockedDomains
    const governance = await this.prisma.governanceSettings.findUnique({
      where: { id: 'singleton' },
      select: { blockedDomains: true },
    });
    if (isUrlBlockedByDomains(parsedUrl.toString(), governance?.blockedDomains ?? [])) {
      throw new BadRequestException(
        'Este domínio encontra-se na lista global de bloqueio anti-spam da plataforma.',
      );
    }

    const created = await this.prisma.sourceRequest.create({
      data: {
        requestedById: actorUserId,
        name: dto.name.trim(),
        officialUrl: parsedUrl.toString(),
        sourceType: dto.sourceType,
        justification: dto.justification.trim(),
        status: 'pending',
      },
      include: {
        requestedBy: { select: { fullName: true, email: true } },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorUserId,
        action: 'editorial.source_request.created',
        targetType: 'SourceRequest',
        targetId: created.id,
        metadata: {
          name: created.name,
          officialUrl: created.officialUrl,
          sourceType: created.sourceType,
        },
      },
    });

    return {
      id: created.id,
      requestedById: created.requestedById,
      requesterName: created.requestedBy.fullName,
      requesterEmail: created.requestedBy.email,
      name: created.name,
      officialUrl: created.officialUrl,
      sourceType: created.sourceType as SourceRequestType,
      justification: created.justification,
      status: created.status as SourceRequestStatus,
      reviewNotes: created.reviewNotes,
      reviewedByName: null,
      reviewedAt: null,
      approvedSourceId: created.approvedSourceId,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async listMySourceRequests(actorUserId: string): Promise<SourceRequestItem[]> {
    const rows = await this.prisma.sourceRequest.findMany({
      where: { requestedById: actorUserId },
      orderBy: { createdAt: 'desc' },
      include: {
        requestedBy: { select: { fullName: true, email: true } },
        reviewedBy: { select: { fullName: true } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      requestedById: r.requestedById,
      requesterName: r.requestedBy.fullName,
      requesterEmail: r.requestedBy.email,
      name: r.name,
      officialUrl: r.officialUrl,
      sourceType: r.sourceType as SourceRequestType,
      justification: r.justification,
      status: r.status as SourceRequestStatus,
      reviewNotes: r.reviewNotes,
      reviewedByName: r.reviewedBy?.fullName ?? null,
      reviewedAt: r.reviewedAt?.toISOString() ?? null,
      approvedSourceId: r.approvedSourceId,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  private mapPautaToKanban(
    p: Prisma.PautaGetPayload<{
      include: { studyUnit: { select: { id: true, code: true, status: true } } };
    }>,
  ): PautaKanbanItem {
    const effectiveStage: PautaStage =
      p.studyUnit?.status === 'APPROVED_PUBLISHED'
        ? 'PUBLISHED'
        : (p.stage as PautaStage);
    return {
      id: p.id,
      engineId: p.engineId,
      runId: p.runId,
      isInitialTest: p.isInitialTest,
      sourceSlug: p.sourceSlug,
      sourceName: p.sourceName,
      externalId: p.externalId,
      persistentId: p.persistentId,
      title: p.title,
      url: p.url,
      authors: p.authors,
      publishedAt: p.publishedAt?.toISOString() ?? null,
      abstractText: p.abstractText,
      language: p.language,
      payloadHash: p.payloadHash,
      stage: effectiveStage,
      verificationResult: (p.verificationResult as unknown as PautaVerificationResult | null) ?? null,
      mracScore: p.mracScore,
      mracTier: (p.mracTier as PautaMracTier | null) ?? null,
      mracBreakdown: (p.mracBreakdown as unknown as PautaMracCriterionScore[] | null) ?? null,
      curriculumLinkType: p.curriculumLinkType,
      curriculumExcerpt: p.curriculumExcerpt,
      studyUnitId: p.studyUnitId,
      studyUnitCode: p.studyUnit?.code ?? null,
      studyUnitStatus: p.studyUnit?.status ?? null,
      totalTokens: p.totalTokens,
      estimatedCostUsd: p.estimatedCostUsd,
      errorMessage: p.errorMessage,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    };
  }
}
