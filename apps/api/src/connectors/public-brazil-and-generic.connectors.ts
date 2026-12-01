import type { SourceUrlTestResult } from '@ementaris/types';
import type {
  ConnectorExecutionResult,
  ConnectorQueryParams,
  NormalizedSourceItem,
  SourceConnector,
} from './connector.types';
import {
  assertSafeExternalUrl,
  extractAllXmlTags,
  extractXmlTag,
  formatFromDate,
  readBoundedBody,
  resilientFetch,
  stripXmlTags,
} from './resilient-http.client';

/**
 * 7. BdtdOasisbrConnector — BDTD/IBICT & Oasisbr (VuFind REST API + OAI-PMH oai_dc)
 */
export class BdtdOasisbrConnector implements SourceConnector {
  readonly slug = 'bdtd-ibict';
  readonly aliases = ['oasisbr'];
  readonly name = 'BDTD / IBICT & Oasisbr';

  async fetchItems(params: ConnectorQueryParams): Promise<ConnectorExecutionResult> {
    const started = Date.now();
    const isOasis =
      params.requestedSlug === 'oasisbr' ||
      params.customUrl?.toLowerCase().includes('oasisbr') ||
      false;
    const effectiveSlug = isOasis ? 'oasisbr' : 'bdtd-ibict';
    const effectiveName = isOasis ? 'Oasisbr / IBICT' : 'BDTD / IBICT';
    const base = isOasis ? 'https://oasisbr.ibict.br/vufind' : 'https://bdtd.ibict.br/vufind';
    const url = `${base}/api/v1/search?lookfor=${encodeURIComponent(params.query)}&type=AllFields&limit=${Math.max(1, Math.min(20, params.limit))}&page=${Math.max(1, params.page ?? 1)}`;

    const res = await resilientFetch(url, { fetchImpl: params.fetchImpl, maxRequestsPerMinute: 30 });
    if (!res.ok) {
      return {
        sourceSlug: effectiveSlug,
        sourceName: effectiveName,
        httpStatus: res.status,
        latencyMs: Date.now() - started,
        items: [],
        error: `${effectiveName} retornou HTTP ${res.status}`,
      };
    }

    const bodyText = await readBoundedBody(res);
    let items: NormalizedSourceItem[] = [];
    try {
      const json = JSON.parse(bodyText) as {
        records?: Array<{
          id?: string;
          title?: string;
          authors?: { primary?: Record<string, unknown> };
          publicationDates?: string[];
          subjects?: string[][];
          urls?: Array<{ url?: string }>;
          institutions?: string[];
          summary?: string[];
          languages?: string[];
        }>;
      };
      items = (json.records ?? []).map((rec) => {
        const itemUrl = rec.urls?.[0]?.url || `${base}/Record/${encodeURIComponent(rec.id ?? '')}`;
        const authors = Object.keys(rec.authors?.primary ?? {});
        const pubYear = rec.publicationDates?.[0];
        return {
          sourceSlug: this.slug,
          sourceName: this.name,
          externalId: rec.id || itemUrl,
          persistentId: rec.id ? `ibict:${rec.id}` : itemUrl,
          persistentIdType: 'URI',
          title: rec.title?.trim() || 'Tese/Dissertação BDTD',
          url: itemUrl,
          authors,
          institution: rec.institutions?.[0] ?? 'IBICT',
          journalOrIssuer: 'BDTD/Oasisbr IBICT',
          publishedAt: pubYear && /^\d{4}/.test(pubYear) ? `${pubYear.slice(0, 4)}-01-01T00:00:00.000Z` : null,
          abstractText: rec.summary?.[0] ?? null,
          language: rec.languages?.[0]?.toLowerCase().slice(0, 2) ?? 'pt',
          keywords: (rec.subjects ?? []).flat().slice(0, 6),
          isOpenAccess: true,
          license: 'Acesso Aberto IBICT',
          rawPayload: rec as unknown as Record<string, unknown>,
        };
      });
    } catch {
      // Fallback: OAI-PMH oai_dc XML parsing
      items = parseOaiPmhRecords(bodyText, this.slug, this.name, params.limit);
    }

    return {
      sourceSlug: this.slug,
      sourceName: this.name,
      httpStatus: res.status,
      latencyMs: Date.now() - started,
      items,
    };
  }
}

/**
 * 8. LexMLConnector — https://www.lexml.gov.br/busca/SRU
 */
export class LexMLConnector implements SourceConnector {
  readonly slug = 'lexml';
  readonly name = 'LexML Brasil — Legislação e Jurisprudência';

  async fetchItems(params: ConnectorQueryParams): Promise<ConnectorExecutionResult> {
    const started = Date.now();
    const qs = new URLSearchParams({
      operation: 'searchRetrieve',
      version: '1.1',
      query: params.query,
      maximumRecords: String(Math.max(1, Math.min(20, params.limit))),
      startRecord: String((Math.max(1, params.page ?? 1) - 1) * Math.max(1, Math.min(20, params.limit)) + 1),
    });
    const url = `https://www.lexml.gov.br/busca/SRU?${qs.toString()}`;
    const res = await resilientFetch(url, { fetchImpl: params.fetchImpl, maxRequestsPerMinute: 30 });
    if (!res.ok) {
      return {
        sourceSlug: this.slug,
        sourceName: this.name,
        httpStatus: res.status,
        latencyMs: Date.now() - started,
        items: [],
        error: `LexML SRU retornou HTTP ${res.status}`,
      };
    }

    const xml = await readBoundedBody(res);
    if (xml.trimStart().toLowerCase().startsWith('<!doctype html') || xml.trimStart().toLowerCase().startsWith('<html')) {
      return {
        sourceSlug: this.slug,
        sourceName: this.name,
        httpStatus: res.status,
        latencyMs: Date.now() - started,
        items: [],
        error: 'LexML SRU retornou página HTML de verificação em vez de XML SRU.',
      };
    }
    const records = xml.match(/<srw:record>[\s\S]*?<\/srw:record>|<record>[\s\S]*?<\/record>/gi) ?? [];
    const items: NormalizedSourceItem[] = records.map((rec, idx) => {
      const urn = extractXmlTag(rec, 'urn') ?? extractXmlTag(rec, 'dc:identifier');
      const title =
        extractXmlTag(rec, 'dc:title') ??
        extractXmlTag(rec, 'title') ??
        urn ??
        `Norma LexML #${idx + 1}`;
      const description =
        extractXmlTag(rec, 'dc:description') ?? extractXmlTag(rec, 'description');
      const dateStr = extractXmlTag(rec, 'dc:date') ?? extractXmlTag(rec, 'date');
      const authority = extractXmlTag(rec, 'autoridade') ?? extractXmlTag(rec, 'dc:creator');
      const itemUrl = urn
        ? `https://www.lexml.gov.br/urn/${encodeURIComponent(urn)}`
        : 'https://www.lexml.gov.br';

      return {
        sourceSlug: this.slug,
        sourceName: this.name,
        externalId: urn || itemUrl,
        persistentId: urn,
        persistentIdType: urn ? 'URN_LEXML' : null,
        title,
        url: itemUrl,
        authors: authority ? [authority] : ['Rede LexML Brasil'],
        institution: authority ?? 'Senado Federal / LexML',
        journalOrIssuer: 'LexML Brasil',
        publishedAt: dateStr && /^\d{4}/.test(dateStr) ? `${dateStr.slice(0, 10)}T00:00:00.000Z` : null,
        abstractText: description,
        language: 'pt',
        keywords: extractAllXmlTags(rec, 'dc:subject').slice(0, 6),
        isOpenAccess: true,
        license: 'Domínio Público (Art. 8º, IV, Lei 9.610/98)',
        rawPayload: { urn, title, authority, dateStr },
      };
    });

    return {
      sourceSlug: this.slug,
      sourceName: this.name,
      httpStatus: res.status,
      latencyMs: Date.now() - started,
      items,
    };
  }
}

/**
 * 9. DadosGovBrConnector — CKAN API https://dados.gov.br/dados/api/publico/
 */
export class DadosGovBrConnector implements SourceConnector {
  readonly slug = 'dados-gov-br';
  readonly name = 'Portal Brasileiro de Dados Abertos (dados.gov.br)';

  async fetchItems(params: ConnectorQueryParams): Promise<ConnectorExecutionResult> {
    const started = Date.now();
    const qs = new URLSearchParams({
      nomeConjuntoDados: params.query,
      pagina: String(Math.max(1, params.page ?? 1)),
    });
    const url = `https://dados.gov.br/dados/api/publico/conjuntos-dados?${qs.toString()}`;
    const res = await resilientFetch(url, { fetchImpl: params.fetchImpl, maxRequestsPerMinute: 20 });
    if (!res.ok) {
      return {
        sourceSlug: this.slug,
        sourceName: this.name,
        httpStatus: res.status,
        latencyMs: Date.now() - started,
        items: [],
        error: `dados.gov.br retornou HTTP ${res.status}`,
      };
    }

    const json = (await res.json()) as {
      registros?: Array<{
        id?: string;
        titulo?: string;
        descricao?: string;
        nomeOrganizacao?: string;
        dataUltimaAtualizacao?: string;
        temas?: string[];
        tags?: string[];
      }>;
      result?: {
        results?: Array<{
          id?: string;
          name?: string;
          title?: string;
          notes?: string;
          organization?: { title?: string };
          metadata_modified?: string;
          tags?: Array<{ name?: string }>;
        }>;
      };
    };

    const items: NormalizedSourceItem[] = [];
    if (Array.isArray(json.registros)) {
      for (const r of json.registros.slice(0, params.limit)) {
        const id = r.id ?? r.titulo ?? 'dataset';
        const itemUrl = `https://dados.gov.br/dados/conjuntos-dados/${encodeURIComponent(id)}`;
        items.push({
          sourceSlug: this.slug,
          sourceName: this.name,
          externalId: id,
          persistentId: `dados.gov.br:${id}`,
          persistentIdType: 'URI',
          title: r.titulo?.trim() || 'Conjunto de Dados Abertos',
          url: itemUrl,
          authors: r.nomeOrganizacao ? [r.nomeOrganizacao] : ['Governo Federal'],
          institution: r.nomeOrganizacao ?? 'Portal Brasileiro de Dados Abertos',
          journalOrIssuer: 'dados.gov.br',
          publishedAt: r.dataUltimaAtualizacao ? new Date(r.dataUltimaAtualizacao).toISOString() : null,
          abstractText: stripXmlTags(r.descricao),
          language: 'pt',
          keywords: [...(r.temas ?? []), ...(r.tags ?? [])].slice(0, 6),
          isOpenAccess: true,
          license: 'Dados Abertos Governamentais (CC-BY)',
          rawPayload: r as unknown as Record<string, unknown>,
        });
      }
    } else if (Array.isArray(json.result?.results)) {
      for (const r of json.result.results.slice(0, params.limit)) {
        const id = r.id ?? r.name ?? 'dataset';
        const itemUrl = `https://dados.gov.br/dados/conjuntos-dados/${encodeURIComponent(r.name ?? id)}`;
        items.push({
          sourceSlug: this.slug,
          sourceName: this.name,
          externalId: id,
          persistentId: `dados.gov.br:${id}`,
          persistentIdType: 'URI',
          title: r.title?.trim() || r.name || 'Conjunto de Dados Abertos',
          url: itemUrl,
          authors: r.organization?.title ? [r.organization.title] : ['Governo Federal'],
          institution: r.organization?.title ?? 'dados.gov.br',
          journalOrIssuer: 'dados.gov.br',
          publishedAt: r.metadata_modified ? new Date(r.metadata_modified).toISOString() : null,
          abstractText: stripXmlTags(r.notes),
          language: 'pt',
          keywords: (r.tags ?? []).map((t) => t.name).filter((v): v is string => Boolean(v)).slice(0, 6),
          isOpenAccess: true,
          license: 'Dados Abertos Governamentais',
          rawPayload: r as unknown as Record<string, unknown>,
        });
      }
    }

    return {
      sourceSlug: this.slug,
      sourceName: this.name,
      httpStatus: res.status,
      latencyMs: Date.now() - started,
      items,
    };
  }
}

export function parseOaiPmhRecords(
  xml: string,
  sourceSlug: string,
  sourceName: string,
  limit: number,
): NormalizedSourceItem[] {
  const records = xml.match(/<record>[\s\S]*?<\/record>/gi) ?? [];
  return records.slice(0, limit).map((rec, idx) => {
    const identifier = extractXmlTag(rec, 'identifier') ?? extractXmlTag(rec, 'dc:identifier');
    const title = extractXmlTag(rec, 'dc:title') ?? `Registro OAI-PMH #${idx + 1}`;
    const creators = extractAllXmlTags(rec, 'dc:creator');
    const description = extractXmlTag(rec, 'dc:description');
    const dateStr = extractXmlTag(rec, 'dc:date') ?? extractXmlTag(rec, 'datestamp');
    const identifiers = extractAllXmlTags(rec, 'dc:identifier');
    const urlId = identifiers.find((i) => /^https?:\/\//i.test(i));
    const doiId = identifiers.find((i) => /10\.\d{4,9}\//i.test(i));
    return {
      sourceSlug,
      sourceName,
      externalId: identifier ?? urlId ?? title,
      persistentId: doiId ?? identifier ?? urlId ?? null,
      persistentIdType: doiId ? 'DOI' : 'URI',
      title,
      url: urlId ?? 'https://www.openarchives.org',
      authors: creators,
      journalOrIssuer: sourceName,
      publishedAt: dateStr && /^\d{4}/.test(dateStr) ? `${dateStr.slice(0, 10)}T00:00:00.000Z` : null,
      abstractText: description,
      language: extractXmlTag(rec, 'dc:language') ?? null,
      keywords: extractAllXmlTags(rec, 'dc:subject').slice(0, 6),
      isOpenAccess: true,
      license: extractXmlTag(rec, 'dc:rights') ?? 'OAI-PMH Open Access',
      rawPayload: { identifier, title, creators, dateStr },
    };
  });
}

/**
 * 10. GenericRssOaiConnector — Universal RSS 2.0 / Atom & OAI-PMH connector
 */
export class GenericRssOaiConnector implements SourceConnector {
  readonly slug = 'rss-atom';
  readonly aliases = ['oai-pmh'];
  readonly name = 'RSS / Atom & OAI-PMH Universal';

  async fetchItems(params: ConnectorQueryParams): Promise<ConnectorExecutionResult> {
    const started = Date.now();
    const targetUrl = params.customUrl?.trim();
    if (!targetUrl) {
      return {
        sourceSlug: this.slug,
        sourceName: this.name,
        httpStatus: null,
        latencyMs: Date.now() - started,
        items: [],
        error: 'URL de feed RSS/Atom ou endpoint OAI-PMH não informada.',
      };
    }

    const isOai =
      targetUrl.toLowerCase().includes('oai') && !targetUrl.includes('verb=');
    const finalUrl = isOai
      ? `${targetUrl}${targetUrl.includes('?') ? '&' : '?'}verb=ListRecords&metadataPrefix=oai_dc&from=${formatFromDate(params.windowDays)}`
      : targetUrl;

    const res = await resilientFetch(finalUrl, {
      fetchImpl: params.fetchImpl,
      maxRequestsPerMinute: 20,
      validateSsrf: true,
    });
    if (!res.ok) {
      return {
        sourceSlug: this.slug,
        sourceName: this.name,
        httpStatus: res.status,
        latencyMs: Date.now() - started,
        items: [],
        error: `Endpoint RSS/OAI retornou HTTP ${res.status}`,
      };
    }

    const xml = await readBoundedBody(res);
    if (xml.includes('<OAI-PMH') || xml.includes('<ListRecords')) {
      return {
        sourceSlug: this.slug,
        sourceName: this.name,
        httpStatus: res.status,
        latencyMs: Date.now() - started,
        items: parseOaiPmhRecords(xml, this.slug, this.name, params.limit),
      };
    }

    const blocks =
      xml.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) ??
      xml.match(/<entry\b[^>]*>[\s\S]*?<\/entry>/gi) ??
      [];

    const items: NormalizedSourceItem[] = blocks.slice(0, params.limit).map((block, idx) => {
      const title = extractXmlTag(block, 'title') ?? `Item RSS #${idx + 1}`;
      const hrefMatch = block.match(/<link[^>]*href="([^"]+)"/i);
      const link = hrefMatch?.[1] ?? extractXmlTag(block, 'link') ?? targetUrl;
      const guid = extractXmlTag(block, 'guid') ?? extractXmlTag(block, 'id') ?? link;
      const desc =
        extractXmlTag(block, 'description') ??
        extractXmlTag(block, 'summary') ??
        extractXmlTag(block, 'content:encoded');
      const pubDate =
        extractXmlTag(block, 'pubDate') ??
        extractXmlTag(block, 'published') ??
        extractXmlTag(block, 'updated');
      const author = extractXmlTag(block, 'dc:creator') ?? extractXmlTag(block, 'author');
      return {
        sourceSlug: this.slug,
        sourceName: this.name,
        externalId: guid,
        persistentId: guid,
        persistentIdType: 'URI',
        title,
        url: link,
        authors: author ? [author] : [],
        journalOrIssuer: new URL(targetUrl).hostname,
        publishedAt: pubDate ? new Date(pubDate).toISOString() : null,
        abstractText: desc,
        language: null,
        keywords: extractAllXmlTags(block, 'category').slice(0, 6),
        isOpenAccess: true,
        license: 'Conforme política do feed',
        rawPayload: { title, link, guid, pubDate },
      };
    });

    return {
      sourceSlug: this.slug,
      sourceName: this.name,
      httpStatus: res.status,
      latencyMs: Date.now() - started,
      items,
    };
  }

  async testUrl(rawUrl: string, fetchImpl?: typeof fetch): Promise<SourceUrlTestResult> {
    const started = Date.now();
    try {
      await assertSafeExternalUrl(rawUrl);
      const res = await resilientFetch(rawUrl, {
        fetchImpl,
        timeoutMs: 10_000,
        maxRetries: 1,
        validateSsrf: true,
      });
      const contentType = res.headers.get('content-type');
      const body = await readBoundedBody(res, 512 * 1024);
      let detectedFormat: SourceUrlTestResult['detectedFormat'] = 'UNKNOWN';
      let sampleTitle: string | null = null;

      if (body.includes('<OAI-PMH')) {
        detectedFormat = 'OAI_PMH';
        sampleTitle = extractXmlTag(body, 'repositoryName') ?? extractXmlTag(body, 'dc:title');
      } else if (body.includes('<rss')) {
        detectedFormat = 'RSS';
        sampleTitle = extractXmlTag(body, 'title');
      } else if (body.includes('<feed')) {
        detectedFormat = 'ATOM';
        sampleTitle = extractXmlTag(body, 'title');
      } else if (contentType?.includes('json') || body.trim().startsWith('{') || body.trim().startsWith('[')) {
        detectedFormat = 'JSON_API';
        sampleTitle = 'JSON API Endpoint';
      } else if (contentType?.includes('html') || body.includes('<html')) {
        detectedFormat = 'HTML';
        sampleTitle = extractXmlTag(body, 'title');
      }

      return {
        ok: res.ok,
        url: rawUrl,
        httpStatus: res.status,
        contentType,
        detectedFormat,
        latencyMs: Date.now() - started,
        sampleTitle,
        error: res.ok ? null : `HTTP ${res.status}`,
      };
    } catch (err) {
      return {
        ok: false,
        url: rawUrl,
        httpStatus: null,
        contentType: null,
        detectedFormat: 'UNKNOWN',
        latencyMs: Date.now() - started,
        sampleTitle: null,
        error: err instanceof Error ? err.message : 'Erro ao testar URL',
      };
    }
  }
}
