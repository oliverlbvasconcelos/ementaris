import type {
  ConnectorExecutionResult,
  ConnectorQueryParams,
  NormalizedSourceItem,
  SourceConnector,
} from './connector.types';
import {
  extractAllXmlTags,
  extractXmlTag,
  formatFromDate,
  readBoundedBody,
  reconstructOpenAlexAbstract,
  resilientFetch,
  stripXmlTags,
} from './resilient-http.client';

/**
 * 1. OpenAlexConnector — https://api.openalex.org/works
 */
export class OpenAlexConnector implements SourceConnector {
  readonly slug = 'openalex';
  readonly name = 'OpenAlex Works API';

  async fetchItems(params: ConnectorQueryParams): Promise<ConnectorExecutionResult> {
    const started = Date.now();
    const filters: string[] = [];
    if (params.windowDays) {
      filters.push(`from_publication_date:${formatFromDate(params.windowDays)}`);
    }
    if (params.openAccessOnly) {
      filters.push('is_oa:true');
    }
    const qs = new URLSearchParams({
      search: params.query,
      'per-page': String(Math.max(1, Math.min(25, params.limit))),
      page: String(Math.max(1, params.page ?? 1)),
    });
    if (filters.length > 0) {
      qs.set('filter', filters.join(','));
    }
    const url = `https://api.openalex.org/works?${qs.toString()}`;
    const res = await resilientFetch(url, { fetchImpl: params.fetchImpl, maxRequestsPerMinute: 60 });
    if (!res.ok) {
      return {
        sourceSlug: this.slug,
        sourceName: this.name,
        httpStatus: res.status,
        latencyMs: Date.now() - started,
        items: [],
        error: `OpenAlex retornou HTTP ${res.status}`,
      };
    }

    const json = (await res.json()) as {
      results?: Array<{
        id?: string;
        doi?: string | null;
        title?: string;
        publication_date?: string | null;
        publication_year?: number | null;
        language?: string | null;
        open_access?: { is_oa?: boolean; oa_url?: string | null };
        authorships?: Array<{
          author?: { display_name?: string };
          institutions?: Array<{ display_name?: string }>;
        }>;
        primary_location?: {
          landing_page_url?: string | null;
          license?: string | null;
          source?: { display_name?: string | null };
        } | null;
        concepts?: Array<{ display_name?: string }>;
        abstract_inverted_index?: Record<string, number[]> | null;
      }>;
    };

    const items: NormalizedSourceItem[] = (json.results ?? []).map((w) => {
      const cleanDoi = w.doi ? w.doi.replace(/^https?:\/\/doi\.org\//i, '') : null;
      const authors = (w.authorships ?? [])
        .map((a) => a.author?.display_name)
        .filter((v): v is string => Boolean(v));
      const institution =
        w.authorships?.find((a) => a.institutions && a.institutions.length > 0)?.institutions?.[0]
          ?.display_name ?? null;
      const itemUrl =
        w.open_access?.oa_url ||
        w.primary_location?.landing_page_url ||
        w.doi ||
        w.id ||
        'https://openalex.org';
      const abstractText = reconstructOpenAlexAbstract(w.abstract_inverted_index);

      return {
        sourceSlug: this.slug,
        sourceName: this.name,
        externalId: w.id || cleanDoi || itemUrl,
        persistentId: cleanDoi ?? w.id ?? null,
        persistentIdType: cleanDoi ? 'DOI' : w.id ? 'URI' : null,
        title: w.title?.trim() || 'Artigo OpenAlex sem título',
        url: itemUrl,
        authors,
        institution,
        journalOrIssuer: w.primary_location?.source?.display_name ?? null,
        publishedAt: w.publication_date
          ? new Date(w.publication_date).toISOString()
          : w.publication_year
            ? `${w.publication_year}-01-01T00:00:00.000Z`
            : null,
        abstractText,
        language: w.language ?? null,
        keywords: (w.concepts ?? [])
          .slice(0, 6)
          .map((c) => c.display_name)
          .filter((v): v is string => Boolean(v)),
        isOpenAccess: Boolean(w.open_access?.is_oa),
        license: w.primary_location?.license ?? 'CC0 Metadata',
        rawPayload: w as unknown as Record<string, unknown>,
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
 * 2. CrossrefConnector — https://api.crossref.org/works
 */
export class CrossrefConnector implements SourceConnector {
  readonly slug = 'crossref';
  readonly name = 'Crossref REST API';

  async fetchItems(params: ConnectorQueryParams): Promise<ConnectorExecutionResult> {
    const started = Date.now();
    const qs = new URLSearchParams({
      query: params.query,
      rows: String(Math.max(1, Math.min(25, params.limit))),
      offset: String((Math.max(1, params.page ?? 1) - 1) * Math.max(1, Math.min(25, params.limit))),
    });
    if (params.windowDays) {
      qs.set('filter', `from-pub-date:${formatFromDate(params.windowDays)}`);
    }
    const url = `https://api.crossref.org/works?${qs.toString()}`;
    const res = await resilientFetch(url, { fetchImpl: params.fetchImpl, maxRequestsPerMinute: 50 });
    if (!res.ok) {
      return {
        sourceSlug: this.slug,
        sourceName: this.name,
        httpStatus: res.status,
        latencyMs: Date.now() - started,
        items: [],
        error: `Crossref retornou HTTP ${res.status}`,
      };
    }

    const json = (await res.json()) as {
      message?: {
        items?: Array<{
          DOI?: string;
          title?: string[];
          'container-title'?: string[];
          author?: Array<{ given?: string; family?: string; affiliation?: Array<{ name?: string }> }>;
          URL?: string;
          abstract?: string;
          language?: string;
          subject?: string[];
          license?: Array<{ URL?: string }>;
          created?: { 'date-time'?: string };
        }>;
      };
    };

    const items: NormalizedSourceItem[] = (json.message?.items ?? [])
      .filter((i) => i.DOI || i.title?.[0])
      .map((item) => {
        const doi = item.DOI ?? null;
        const authors = (item.author ?? [])
          .map((a) => [a.given, a.family].filter(Boolean).join(' ').trim())
          .filter(Boolean);
        const institution = item.author?.[0]?.affiliation?.[0]?.name ?? null;
        const itemUrl = item.URL || (doi ? `https://doi.org/${doi}` : 'https://www.crossref.org');
        return {
          sourceSlug: this.slug,
          sourceName: this.name,
          externalId: doi || itemUrl,
          persistentId: doi,
          persistentIdType: doi ? 'DOI' : null,
          title: item.title?.[0]?.trim() || doi || 'Trabalho Crossref',
          url: itemUrl,
          authors,
          institution,
          journalOrIssuer: item['container-title']?.[0] ?? null,
          publishedAt: item.created?.['date-time'] ?? null,
          abstractText: stripXmlTags(item.abstract),
          language: item.language ?? null,
          keywords: item.subject ?? [],
          isOpenAccess: Boolean(item.license?.some((l) => l.URL?.includes('creativecommons'))),
          license: item.license?.[0]?.URL ?? 'CC0 Metadata',
          rawPayload: item as unknown as Record<string, unknown>,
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
 * 3. SciELOConnector — Search API / ArticleMeta API (Brasil & Regional)
 */
export class SciELOConnector implements SourceConnector {
  readonly slug = 'scielo';
  readonly name = 'SciELO — Scientific Electronic Library Online';

  async fetchItems(params: ConnectorQueryParams): Promise<ConnectorExecutionResult> {
    const started = Date.now();
    const qs = new URLSearchParams({
      q: params.query,
      count: String(Math.max(1, Math.min(20, params.limit))),
      from: String((Math.max(1, params.page ?? 1) - 1) * Math.max(1, Math.min(20, params.limit)) + 1),
      output: 'json',
      lang: params.languages?.[0] ?? 'pt',
      'filter[in][]': 'scl',
    });
    const url = `https://search.scielo.org/?${qs.toString()}`;
    const res = await resilientFetch(url, { fetchImpl: params.fetchImpl, maxRequestsPerMinute: 40 });
    if (!res.ok) {
      return {
        sourceSlug: this.slug,
        sourceName: this.name,
        httpStatus: res.status,
        latencyMs: Date.now() - started,
        items: [],
        error: `SciELO retornou HTTP ${res.status}`,
      };
    }

    const bodyText = await readBoundedBody(res);
    let items: NormalizedSourceItem[] = [];

    try {
      const json = JSON.parse(bodyText) as {
        diaServerResponse?: Array<{
          response?: {
            docs?: Array<{
              id?: string;
              doi?: string;
              ti?: string[];
              ti_pt?: string[];
              ti_en?: string[];
              au?: string[];
              ab_pt?: string[];
              ab_en?: string[];
              ab?: string[];
              ur?: string[];
              ta?: string[];
              da?: string;
              la?: string[];
              kw?: string[];
            }>;
          };
        }>;
        response?: {
          docs?: Array<{
            id?: string;
            doi?: string;
            ti?: string[];
            ti_pt?: string[];
            ti_en?: string[];
            au?: string[];
            ab_pt?: string[];
            ab_en?: string[];
            ab?: string[];
            ur?: string[];
            ta?: string[];
            da?: string;
            la?: string[];
            kw?: string[];
          }>;
        };
      };

      const docs = json.diaServerResponse?.[0]?.response?.docs ?? json.response?.docs ?? [];
      items = docs.map((doc) => {
        const title =
          doc.ti_pt?.[0] || doc.ti?.[0] || doc.ti_en?.[0] || doc.id || 'Artigo SciELO';
        const abstractText = doc.ab_pt?.[0] || doc.ab?.[0] || doc.ab_en?.[0] || null;
        const doi = doc.doi ?? null;
        const itemUrl = doc.ur?.[0] || (doi ? `https://doi.org/${doi}` : `https://scielo.org`);
        return {
          sourceSlug: this.slug,
          sourceName: this.name,
          externalId: doc.id || doi || itemUrl,
          persistentId: doi ?? doc.id ?? null,
          persistentIdType: doi ? 'DOI' : doc.id ? 'URI' : null,
          title: stripXmlTags(title) ?? title,
          url: itemUrl,
          authors: doc.au ?? [],
          journalOrIssuer: doc.ta?.[0] ?? 'SciELO Brasil',
          publishedAt: doc.da ? new Date(doc.da).toISOString() : null,
          abstractText: stripXmlTags(abstractText),
          language: doc.la?.[0] ?? 'pt',
          keywords: doc.kw ?? [],
          isOpenAccess: true,
          license: 'CC-BY 4.0',
          rawPayload: doc as unknown as Record<string, unknown>,
        };
      });
    } catch {
      // Fallback: try parsing RSS/XML if search.scielo.org returned XML
      const entries = bodyText.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
      items = entries.slice(0, params.limit).map((entry, idx) => {
        const title = extractXmlTag(entry, 'title') ?? `Artigo SciELO #${idx + 1}`;
        const link = extractXmlTag(entry, 'link') ?? 'https://scielo.org';
        const description = extractXmlTag(entry, 'description');
        const pubDate = extractXmlTag(entry, 'pubDate');
        return {
          sourceSlug: this.slug,
          sourceName: this.name,
          externalId: link,
          persistentId: link,
          persistentIdType: 'URI',
          title,
          url: link,
          authors: [],
          journalOrIssuer: 'SciELO',
          publishedAt: pubDate ? new Date(pubDate).toISOString() : null,
          abstractText: description,
          language: 'pt',
          keywords: [],
          isOpenAccess: true,
          license: 'CC-BY 4.0',
          rawPayload: { title, link, pubDate },
        };
      });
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
 * 4. ArxivConnector — https://export.arxiv.org/api/query (Atom XML)
 */
export class ArxivConnector implements SourceConnector {
  readonly slug = 'arxiv';
  readonly name = 'arXiv API';

  async fetchItems(params: ConnectorQueryParams): Promise<ConnectorExecutionResult> {
    const started = Date.now();
    const url = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(params.query)}&start=${(Math.max(1, params.page ?? 1) - 1) * Math.max(1, Math.min(25, params.limit))}&max_results=${Math.max(1, Math.min(25, params.limit))}&sortBy=submittedDate&sortOrder=descending`;
    const res = await resilientFetch(url, { fetchImpl: params.fetchImpl, maxRequestsPerMinute: 20 });
    if (!res.ok) {
      return {
        sourceSlug: this.slug,
        sourceName: this.name,
        httpStatus: res.status,
        latencyMs: Date.now() - started,
        items: [],
        error: `arXiv retornou HTTP ${res.status}`,
      };
    }

    const xml = await readBoundedBody(res);
    const entries = xml.match(/<entry>[\s\S]*?<\/entry>/gi) ?? [];
    const items: NormalizedSourceItem[] = entries.map((entry) => {
      const idUrl = extractXmlTag(entry, 'id') ?? 'https://arxiv.org';
      const arxivIdMatch = idUrl.match(/abs\/([^/?#]+)/i);
      const arxivId = arxivIdMatch?.[1] ?? idUrl;
      const doi = extractXmlTag(entry, 'arxiv:doi');
      const title = extractXmlTag(entry, 'title') ?? 'arXiv preprint';
      const summary = extractXmlTag(entry, 'summary');
      const published = extractXmlTag(entry, 'published');
      const authors = [...entry.matchAll(/<author>\s*<name>([^<]+)<\/name>/gi)]
        .map((m) => m[1]?.trim())
        .filter((v): v is string => Boolean(v));
      const categories = [...entry.matchAll(/<category[^>]*term="([^"]+)"/gi)]
        .map((m) => m[1])
        .filter((v): v is string => Boolean(v));

      return {
        sourceSlug: this.slug,
        sourceName: this.name,
        externalId: arxivId,
        persistentId: doi ?? `arXiv:${arxivId}`,
        persistentIdType: doi ? 'DOI' : 'ARXIV',
        title,
        url: idUrl,
        authors,
        journalOrIssuer: 'arXiv Preprint',
        publishedAt: published ? new Date(published).toISOString() : null,
        abstractText: summary,
        language: 'en',
        keywords: categories,
        isOpenAccess: true,
        license: 'arXiv License / CC-BY',
        rawPayload: { idUrl, arxivId, doi, categories },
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
 * 5. PubMedConnector — NCBI E-utilities (esearch.fcgi + efetch.fcgi XML)
 */
export class PubMedConnector implements SourceConnector {
  readonly slug = 'pubmed-ncbi';
  readonly aliases = ['pubmed'];
  readonly name = 'PubMed / NCBI E-utilities';

  async fetchItems(params: ConnectorQueryParams): Promise<ConnectorExecutionResult> {
    const started = Date.now();
    const reldate = params.windowDays ? `&reldate=${Math.min(365, params.windowDays)}&datetype=pdat` : '';
    const searchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=${Math.max(1, Math.min(20, params.limit))}&retstart=${(Math.max(1, params.page ?? 1) - 1) * Math.max(1, Math.min(20, params.limit))}${reldate}&term=${encodeURIComponent(params.query)}`;
    const searchRes = await resilientFetch(searchUrl, {
      fetchImpl: params.fetchImpl,
      maxRequestsPerMinute: 30,
    });
    if (!searchRes.ok) {
      return {
        sourceSlug: this.slug,
        sourceName: this.name,
        httpStatus: searchRes.status,
        latencyMs: Date.now() - started,
        items: [],
        error: `PubMed esearch retornou HTTP ${searchRes.status}`,
      };
    }

    const searchJson = (await searchRes.json()) as { esearchresult?: { idlist?: string[] } };
    const pmids = searchJson.esearchresult?.idlist ?? [];
    if (pmids.length === 0) {
      return {
        sourceSlug: this.slug,
        sourceName: this.name,
        httpStatus: searchRes.status,
        latencyMs: Date.now() - started,
        items: [],
      };
    }

    const fetchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&retmode=xml&id=${pmids.join(',')}`;
    const fetchRes = await resilientFetch(fetchUrl, {
      fetchImpl: params.fetchImpl,
      maxRequestsPerMinute: 30,
    });
    if (!fetchRes.ok) {
      return {
        sourceSlug: this.slug,
        sourceName: this.name,
        httpStatus: fetchRes.status,
        latencyMs: Date.now() - started,
        items: [],
        error: `PubMed efetch retornou HTTP ${fetchRes.status}`,
      };
    }

    const xml = await readBoundedBody(fetchRes);
    const articles = xml.match(/<PubmedArticle>[\s\S]*?<\/PubmedArticle>/gi) ?? [];
    const items: NormalizedSourceItem[] = articles.map((article) => {
      const pmid = extractXmlTag(article, 'PMID') ?? '';
      const title = extractXmlTag(article, 'ArticleTitle') ?? `PubMed PMID ${pmid}`;
      const abstractParts = extractAllXmlTags(article, 'AbstractText');
      const abstractText = abstractParts.length > 0 ? abstractParts.join(' ') : null;
      const doiMatch = article.match(/<ArticleId[^>]*IdType="doi"[^>]*>([^<]+)<\/ArticleId>/i);
      const doi = doiMatch?.[1]?.trim() ?? null;
      const journal = extractXmlTag(article, 'Title');
      const year = extractXmlTag(article, 'Year');
      const meshTerms = extractAllXmlTags(article, 'DescriptorName').slice(0, 8);
      const authorBlocks = article.match(/<Author\b[^>]*>[\s\S]*?<\/Author>/gi) ?? [];
      const authors = authorBlocks
        .map((a) => {
          const last = extractXmlTag(a, 'LastName');
          const fore = extractXmlTag(a, 'ForeName') ?? extractXmlTag(a, 'Initials');
          return [fore, last].filter(Boolean).join(' ').trim();
        })
        .filter(Boolean);

      return {
        sourceSlug: this.slug,
        sourceName: this.name,
        externalId: pmid || doi || title,
        persistentId: doi ?? (pmid ? `PMID:${pmid}` : null),
        persistentIdType: doi ? 'DOI' : pmid ? 'PMID' : null,
        title,
        url: pmid ? `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` : 'https://pubmed.ncbi.nlm.nih.gov/',
        authors,
        journalOrIssuer: journal,
        publishedAt: year && /^\d{4}$/.test(year) ? `${year}-01-01T00:00:00.000Z` : null,
        abstractText,
        language: extractXmlTag(article, 'Language') ?? 'en',
        keywords: meshTerms,
        isOpenAccess: true,
        license: 'Domínio Público (NLM/NIH)',
        rawPayload: { pmid, doi, journal, meshTerms },
      };
    });

    return {
      sourceSlug: this.slug,
      sourceName: this.name,
      httpStatus: fetchRes.status,
      latencyMs: Date.now() - started,
      items,
    };
  }
}

/**
 * 6. DoajConnector — https://doaj.org/api/search/articles/...
 */
export class DoajConnector implements SourceConnector {
  readonly slug = 'doaj';
  readonly name = 'DOAJ — Directory of Open Access Journals';

  async fetchItems(params: ConnectorQueryParams): Promise<ConnectorExecutionResult> {
    const started = Date.now();
    const url = `https://doaj.org/api/search/articles/${encodeURIComponent(params.query)}?pageSize=${Math.max(1, Math.min(25, params.limit))}&page=${Math.max(1, params.page ?? 1)}`;
    const res = await resilientFetch(url, { fetchImpl: params.fetchImpl, maxRequestsPerMinute: 50 });
    if (!res.ok) {
      return {
        sourceSlug: this.slug,
        sourceName: this.name,
        httpStatus: res.status,
        latencyMs: Date.now() - started,
        items: [],
        error: `DOAJ retornou HTTP ${res.status}`,
      };
    }

    const json = (await res.json()) as {
      results?: Array<{
        id?: string;
        bibjson?: {
          title?: string;
          abstract?: string;
          year?: string;
          keywords?: string[];
          author?: Array<{ name?: string; affiliation?: string }>;
          identifier?: Array<{ type?: string; id?: string }>;
          link?: Array<{ url?: string; type?: string }>;
          journal?: { title?: string; language?: string[]; license?: Array<{ type?: string }> };
        };
      }>;
    };

    const items: NormalizedSourceItem[] = (json.results ?? []).map((r) => {
      const bib = r.bibjson ?? {};
      const doi = bib.identifier?.find((i) => i.type?.toLowerCase() === 'doi')?.id ?? null;
      const issn =
        bib.identifier?.find((i) => i.type?.toLowerCase().includes('issn'))?.id ?? null;
      const itemUrl =
        bib.link?.find((l) => l.type === 'fulltext')?.url ||
        bib.link?.[0]?.url ||
        (doi ? `https://doi.org/${doi}` : `https://doaj.org/article/${r.id ?? ''}`);
      return {
        sourceSlug: this.slug,
        sourceName: this.name,
        externalId: r.id || doi || itemUrl,
        persistentId: doi ?? issn ?? r.id ?? null,
        persistentIdType: doi ? 'DOI' : issn ? 'ISSN' : 'URI',
        title: bib.title?.trim() || 'Artigo DOAJ',
        url: itemUrl,
        authors: (bib.author ?? [])
          .map((a) => a.name)
          .filter((v): v is string => Boolean(v)),
        institution: bib.author?.[0]?.affiliation ?? null,
        journalOrIssuer: bib.journal?.title ?? 'DOAJ',
        publishedAt: bib.year && /^\d{4}$/.test(bib.year) ? `${bib.year}-01-01T00:00:00.000Z` : null,
        abstractText: stripXmlTags(bib.abstract),
        language: bib.journal?.language?.[0]?.toLowerCase() ?? null,
        keywords: bib.keywords ?? [],
        isOpenAccess: true,
        license: bib.journal?.license?.[0]?.type ?? 'CC-BY',
        rawPayload: r as unknown as Record<string, unknown>,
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
