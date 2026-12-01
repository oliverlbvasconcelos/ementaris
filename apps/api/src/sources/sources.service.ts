import { createHash } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import type {
  IntegrationLogItem,
  SourceCatalogItem,
  SourceRecordItem,
  SourceSearchCandidate,
  SourceSearchResponse,
} from '@ementaris/types';
import { Prisma } from '@prisma/client';
import { getSourcesDefaultRateLimitPerMin } from '../common/runtime-config';
import { assertSafeHttpUrl } from '../common/url.util';
import { SourceConnectorRegistry } from '../connectors/source-connector.registry';
import { OrganizationsService } from '../organizations/organizations.service';
import { PrismaService } from '../prisma/prisma.service';
import { BUILT_IN_SOURCES } from './source-catalog.seed';
import { executeSourceConnector } from './source-connectors';
import type { CreateSourceDto, ImportSourceRecordDto, SearchSourceDto } from './sources.dto';

interface CacheEntry {
  expiresAt: number;
  candidates: SourceSearchCandidate[];
}

@Injectable()
export class SourcesService implements OnModuleInit {
  private readonly cache = new Map<string, CacheEntry>();
  private readonly rateWindow = new Map<string, number[]>();

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(OrganizationsService) private readonly orgs: OrganizationsService,
    @Inject(SourceConnectorRegistry) private readonly connectorRegistry: SourceConnectorRegistry,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.ensureBuiltInSources();
  }

  async ensureBuiltInSources(): Promise<void> {
    for (const seed of BUILT_IN_SOURCES) {
      await this.prisma.source.upsert({
        where: { slug: seed.slug },
        update: {
          name: seed.name,
          category: seed.category,
          description: seed.description,
          documentationUrl: seed.documentationUrl,
          officialUrl: seed.officialUrl,
          license: seed.license,
          authType: seed.authType,
          rateLimitPerMinute: seed.rateLimitPerMinute,
          updateFrequency: seed.updateFrequency,
          operationalStatus: seed.operationalStatus,
          attributionPolicy: seed.attributionPolicy,
          limitations: seed.limitations,
          isBuiltIn: true,
        },
        create: {
          slug: seed.slug,
          name: seed.name,
          category: seed.category,
          description: seed.description,
          documentationUrl: seed.documentationUrl,
          officialUrl: seed.officialUrl,
          license: seed.license,
          authType: seed.authType,
          rateLimitPerMinute: seed.rateLimitPerMinute,
          updateFrequency: seed.updateFrequency,
          operationalStatus: seed.operationalStatus,
          attributionPolicy: seed.attributionPolicy,
          limitations: seed.limitations,
          isBuiltIn: true,
        },
      });
    }
  }

  private mapSource(s: {
    id: string;
    slug: string;
    name: string;
    category: SourceCatalogItem['category'];
    description: string;
    documentationUrl: string | null;
    officialUrl: string;
    license: string;
    authType: SourceCatalogItem['authType'];
    rateLimitPerMinute: number;
    updateFrequency: string;
    operationalStatus: SourceCatalogItem['operationalStatus'];
    attributionPolicy: string;
    limitations: string | null;
    isBuiltIn: boolean;
    createdAt: Date;
  }): SourceCatalogItem {
    return {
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
    };
  }

  private mapRecord(r: {
    id: string;
    sourceId: string;
    organizationId: string | null;
    externalId: string;
    title: string;
    authors: string[];
    publishedAt: Date | null;
    collectedAt: Date;
    url: string;
    doi: string | null;
    abstract: string | null;
    keywords: string[];
    license: string | null;
    attribution: string;
    validationStatus: string;
    createdAt: Date;
    source: { slug: string; name: string };
  }): SourceRecordItem {
    return {
      id: r.id,
      sourceId: r.sourceId,
      sourceSlug: r.source.slug,
      sourceName: r.source.name,
      organizationId: r.organizationId,
      externalId: r.externalId,
      title: r.title,
      authors: r.authors,
      publishedAt: r.publishedAt ? r.publishedAt.toISOString() : null,
      collectedAt: r.collectedAt.toISOString(),
      url: r.url,
      doi: r.doi,
      abstract: r.abstract,
      keywords: r.keywords,
      license: r.license,
      attribution: r.attribution,
      validationStatus: r.validationStatus,
      createdAt: r.createdAt.toISOString(),
    };
  }

  async listSources(): Promise<SourceCatalogItem[]> {
    const sources = await this.prisma.source.findMany({
      orderBy: [{ isBuiltIn: 'desc' }, { name: 'asc' }],
    });
    return sources.map((s) => this.mapSource(s));
  }

  async createCustomSource(userId: string, dto: CreateSourceDto): Promise<SourceCatalogItem> {
    const actor = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isDemo: true, isHubAdmin: true },
    });
    if (actor?.isDemo) {
      throw new ForbiddenException('Demo users cannot register global catalog sources');
    }

    if (!actor?.isHubAdmin) {
      if ((process.env.DEPLOYMENT_MODE || 'self-hosted').toLowerCase() === 'cloud') {
        throw new ForbiddenException(
          'Only Hub Central administrators can register global catalog sources',
        );
      }

      const authorizedMembership = await this.prisma.organizationMembership.findFirst({
        where: {
          userId,
          status: 'ACTIVE',
          role: { in: ['ADMIN', 'CURATOR'] },
          organization: { isDemo: false },
        },
        select: { id: true },
      });
      if (!authorizedMembership) {
        throw new ForbiddenException(
          'Only active organization admins or curators can register custom catalog sources',
        );
      }
    }

    const slug = dto.slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
    const existing = await this.prisma.source.findUnique({ where: { slug } });
    if (existing) {
      throw new ConflictException('Source slug already exists');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const source = await tx.source.create({
        data: {
          slug,
          name: dto.name.trim(),
          category: dto.category,
          description: dto.description.trim(),
          documentationUrl: dto.documentationUrl?.trim() ?? null,
          officialUrl: dto.officialUrl.trim(),
          license: dto.license.trim(),
          authType: dto.authType,
          rateLimitPerMinute: dto.rateLimitPerMinute,
          updateFrequency: dto.updateFrequency.trim(),
          operationalStatus: 'ACTIVE',
          attributionPolicy: dto.attributionPolicy.trim(),
          limitations: dto.limitations?.trim() ?? null,
          isBuiltIn: false,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          action: 'SOURCE_REGISTERED',
          targetType: 'Source',
          targetId: source.id,
          metadata: { slug: source.slug, category: source.category },
        },
      });

      return source;
    });

    return this.mapSource(created);
  }

  private setBoundedCache(key: string, entry: CacheEntry): void {
    const now = Date.now();
    if (this.cache.size >= 500) {
      for (const [k, v] of this.cache.entries()) {
        if (v.expiresAt <= now) {
          this.cache.delete(k);
        }
      }
      if (this.cache.size >= 500) {
        const oldestKey = this.cache.keys().next().value;
        if (oldestKey) this.cache.delete(oldestKey);
      }
    }
    this.cache.set(key, entry);
  }

  private checkRateLimit(sourceSlug: string, limitPerMinute: number): boolean {
    const now = Date.now();
    const windowStart = now - 60_000;
    const timestamps = (this.rateWindow.get(sourceSlug) ?? []).filter((ts) => ts > windowStart);
    if (timestamps.length >= limitPerMinute) {
      this.rateWindow.set(sourceSlug, timestamps);
      return false;
    }
    timestamps.push(now);
    this.rateWindow.set(sourceSlug, timestamps);
    return true;
  }

  async searchSource(
    userId: string,
    sourceId: string,
    dto: SearchSourceDto,
    fetchImpl?: typeof fetch,
  ): Promise<SourceSearchResponse> {
    if (dto.organizationId) {
      await this.orgs.requireMembership(userId, dto.organizationId);
    }

    const source = await this.prisma.source.findFirst({
      where: { OR: [{ id: sourceId }, { slug: sourceId }] },
    });
    if (!source) {
      throw new NotFoundException('Source not found');
    }
    if (source.operationalStatus === 'INACTIVE') {
      throw new HttpException(
        `Fonte "${source.name}" está marcada como INACTIVE pela administração.`,
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const query = dto.query.trim();
    const limit = dto.limit ?? 8;
    const cacheKey = `${source.slug}::${limit}::${query.toLowerCase()}`;
    const start = Date.now();

    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      const durationMs = Date.now() - start;
      await this.prisma.integrationLog.create({
        data: {
          sourceId: source.id,
          organizationId: dto.organizationId ?? null,
          query,
          status: 'CACHE_HIT',
          httpStatus: 200,
          durationMs,
          resultCount: cached.candidates.length,
        },
      });
      return {
        source: this.mapSource(source),
        query,
        fromCache: true,
        durationMs,
        candidates: cached.candidates,
      };
    }

    const effectiveRateLimit = Math.min(
      source.rateLimitPerMinute,
      getSourcesDefaultRateLimitPerMin(),
    );

    if (!this.checkRateLimit(source.slug, effectiveRateLimit)) {
      await this.prisma.integrationLog.create({
        data: {
          sourceId: source.id,
          organizationId: dto.organizationId ?? null,
          query,
          status: 'RATE_LIMITED',
          httpStatus: 429,
          durationMs: Date.now() - start,
          resultCount: 0,
          errorMessage: 'Rate limit exceeded for source',
        },
      });
      throw new HttpException('Source rate limit exceeded; retry shortly', HttpStatus.TOO_MANY_REQUESTS);
    }

    try {
      let httpStatus = 200;
      let candidates: SourceSearchCandidate[] = [];

      const registered = this.connectorRegistry.get(source.slug);
      if (registered) {
        const res = await this.connectorRegistry.execute(source.slug, {
          query,
          limit,
          customUrl:
            source.category === 'RSS_FEED' || source.slug === 'rss-atom' || source.slug === 'oai-pmh'
              ? source.officialUrl
              : undefined,
          fetchImpl,
        });
        if (res.error) {
          throw new Error(res.error);
        }
        httpStatus = res.httpStatus ?? 200;
        candidates = res.items.map((item) => ({
          externalId: item.externalId,
          title: item.title,
          authors: item.authors,
          publishedAt: item.publishedAt,
          url: item.url,
          doi: item.persistentIdType === 'DOI' ? item.persistentId : null,
          abstract: item.abstractText,
          keywords: item.keywords,
          license: item.license,
          attribution: `${item.sourceName} (${item.persistentId ?? item.url})`,
        }));
      } else {
        const legacy = await executeSourceConnector(source.slug, {
          query,
          limit,
          fetchImpl,
        });
        httpStatus = legacy.httpStatus;
        candidates = legacy.candidates;
      }
      const durationMs = Date.now() - start;
      this.setBoundedCache(cacheKey, {
        expiresAt: Date.now() + 5 * 60_000,
        candidates,
      });

      await this.prisma.integrationLog.create({
        data: {
          sourceId: source.id,
          organizationId: dto.organizationId ?? null,
          query,
          status: 'SUCCESS',
          httpStatus,
          durationMs,
          resultCount: candidates.length,
        },
      });

      return {
        source: this.mapSource(source),
        query,
        fromCache: false,
        durationMs,
        candidates,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Connector error';
      await this.prisma.integrationLog.create({
        data: {
          sourceId: source.id,
          organizationId: dto.organizationId ?? null,
          query,
          status: 'ERROR',
          httpStatus: null,
          durationMs: Date.now() - start,
          resultCount: 0,
          errorMessage: message,
        },
      });
      throw new HttpException(`Connector "${source.slug}" failed: ${message}`, HttpStatus.BAD_GATEWAY);
    }
  }

  async importRecord(
    userId: string,
    organizationId: string,
    dto: ImportSourceRecordDto,
  ): Promise<SourceRecordItem> {
    await this.orgs.requireMembership(userId, organizationId, ['ADMIN', 'FACULTY', 'CURATOR']);

    const source = await this.prisma.source.findFirst({
      where: { OR: [{ id: dto.sourceId }, { slug: dto.sourceId }] },
    });
    if (!source) {
      throw new NotFoundException('Source not found');
    }
    if (source.operationalStatus === 'INACTIVE') {
      throw new HttpException(
        `Fonte "${source.name}" está marcada como INACTIVE pela administração.`,
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const c = dto.candidate;
    const safeCandidateUrl = assertSafeHttpUrl(c.url, 'candidate.url');
    if (!safeCandidateUrl) {
      throw new HttpException('candidate.url is required', HttpStatus.BAD_REQUEST);
    }
    const payloadHash = createHash('sha256').update(JSON.stringify(c)).digest('hex');

    const record = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.sourceRecord.findUnique({
        where: {
          sourceId_organizationId_externalId: {
            sourceId: source.id,
            organizationId,
            externalId: c.externalId.trim(),
          },
        },
        include: { source: { select: { slug: true, name: true } } },
      });

      if (existing) {
        return existing;
      }

      const parsedPublishedAt = c.publishedAt ? new Date(c.publishedAt) : null;
      const safePublishedAt =
        parsedPublishedAt && !Number.isNaN(parsedPublishedAt.getTime()) ? parsedPublishedAt : null;

      const created = await tx.sourceRecord.create({
        data: {
          sourceId: source.id,
          organizationId,
          importedById: userId,
          externalId: c.externalId.trim(),
          title: c.title.trim(),
          authors: c.authors,
          publishedAt: safePublishedAt,
          url: safeCandidateUrl,
          doi: c.doi?.trim() ?? null,
          abstract: c.abstract?.trim() ?? null,
          keywords: c.keywords,
          license: c.license?.trim() ?? null,
          attribution: c.attribution.trim(),
          validationStatus: 'VERIFIED_METADATA',
          rawMetadata: c as unknown as Prisma.InputJsonValue,
        },
        include: { source: { select: { slug: true, name: true } } },
      });

      await tx.sourceSnapshot.create({
        data: {
          sourceRecordId: created.id,
          payloadHash,
          payload: c as unknown as Prisma.InputJsonValue,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          organizationId,
          action: 'SOURCE_RECORD_IMPORTED',
          targetType: 'SourceRecord',
          targetId: created.id,
          metadata: {
            sourceSlug: source.slug,
            externalId: created.externalId,
            doi: created.doi,
          },
        },
      });

      return created;
    });

    return this.mapRecord(record);
  }

  async listOrganizationRecords(
    userId: string,
    organizationId: string,
  ): Promise<SourceRecordItem[]> {
    await this.orgs.requireMembership(userId, organizationId);

    const records = await this.prisma.sourceRecord.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { source: { select: { slug: true, name: true } } },
    });
    return records.map((r) => this.mapRecord(r));
  }

  async listIntegrationLogs(
    userId: string,
    organizationId: string,
  ): Promise<IntegrationLogItem[]> {
    await this.orgs.requireMembership(userId, organizationId, ['ADMIN', 'FACULTY']);

    const logs = await this.prisma.integrationLog.findMany({
      where: { organizationId, sourceId: { not: null } },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { source: { select: { slug: true } } },
    });

    return logs.map((l) => ({
      id: l.id,
      sourceId: l.sourceId ?? 'mail',
      sourceSlug: l.source?.slug ?? 'mail',
      organizationId: l.organizationId,
      query: l.query,
      status: l.status,
      httpStatus: l.httpStatus,
      durationMs: l.durationMs,
      resultCount: l.resultCount,
      errorMessage: l.errorMessage,
      createdAt: l.createdAt.toISOString(),
    }));
  }
}
