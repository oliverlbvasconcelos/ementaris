import { lookup } from 'node:dns/promises';
import net from 'node:net';
import type { SourceSearchCandidate } from '@ementaris/types';
import { getConnectorTimeoutMs, getConnectorUserAgent } from '../common/runtime-config';

export interface ConnectorFetchOptions {
  query: string;
  limit: number;
  fetchImpl?: typeof fetch;
}

const MAX_RSS_BYTES = 2 * 1024 * 1024;

async function fetchWithRetry(
  url: string,
  init: RequestInit = {},
  fetchImpl: typeof fetch = fetch,
  maxRetries = 2,
): Promise<Response> {
  let lastError: unknown;
  const timeoutMs = getConnectorTimeoutMs();
  const userAgent = getConnectorUserAgent();
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(url, {
        ...init,
        signal: controller.signal,
        headers: {
          'User-Agent': userAgent,
          Accept: 'application/json, application/xml, text/xml, */*',
          ...(init.headers ?? {}),
        },
      });
      clearTimeout(timeout);
      if (response.status === 429 || response.status >= 500) {
        if (attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
          continue;
        }
      }
      return response;
    } catch (err) {
      clearTimeout(timeout);
      lastError = err;
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Network request failed');
}

function stripTags(input: string): string {
  return input.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function reconstructOpenAlexAbstract(invertedIndex: Record<string, number[]> | null | undefined): string | null {
  if (!invertedIndex) return null;
  const words: string[] = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    for (const pos of positions) {
      words[pos] = word;
    }
  }
  const text = words.filter(Boolean).join(' ').trim();
  return text || null;
}

function isBlockedIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!ip) return true;

  if (ip === '::1' || ip === '::' || ip === '0:0:0:0:0:0:0:1' || ip === '0:0:0:0:0:0:0:0') {
    return true;
  }

  // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1)
  if (ip.startsWith('::ffff:')) {
    return isBlockedIpAddress(ip.slice(7));
  }

  // IPv6 private / link-local / multicast ranges (fc00::/7, fe80::/10, ff00::/8)
  if (ip.includes(':')) {
    if (
      ip.startsWith('fc') ||
      ip.startsWith('fd') ||
      ip.startsWith('fe8') ||
      ip.startsWith('fe9') ||
      ip.startsWith('fea') ||
      ip.startsWith('feb') ||
      ip.startsWith('ff')
    ) {
      return true;
    }
    return false;
  }

  const ipv4Match = ip.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // Multicast & reserved
  }
  return false;
}

export function isBlockedHost(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !lower ||
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.endsWith('.localhost')
  ) {
    return true;
  }
  if (net.isIP(lower) !== 0) {
    return isBlockedIpAddress(lower);
  }
  return false;
}

async function readBoundedText(res: Response, maxBytes: number): Promise<string> {
  const contentLength = res.headers.get('content-length');
  if (contentLength && Number.parseInt(contentLength, 10) > maxBytes) {
    throw new Error('RSS/Atom feed exceeds maximum allowed size (2 MB)');
  }
  if (!res.body) {
    const text = await res.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw new Error('RSS/Atom feed exceeds maximum allowed size (2 MB)');
    }
    return text;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error('RSS/Atom feed exceeds maximum allowed size (2 MB)');
      }
      chunks.push(value);
    }
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function searchCrossref(opts: ConnectorFetchOptions): Promise<{
  httpStatus: number;
  candidates: SourceSearchCandidate[];
}> {
  const url = `https://api.crossref.org/works?query=${encodeURIComponent(opts.query)}&rows=${opts.limit}`;
  const res = await fetchWithRetry(url, {}, opts.fetchImpl);
  if (!res.ok) {
    throw new Error(`Crossref returned HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    message?: {
      items?: Array<{
        DOI?: string;
        title?: string[];
        author?: Array<{ given?: string; family?: string }>;
        URL?: string;
        abstract?: string;
        subject?: string[];
        license?: Array<{ URL?: string }>;
        created?: { 'date-time'?: string };
      }>;
    };
  };
  const items = json.message?.items ?? [];
  const candidates: SourceSearchCandidate[] = items
    .filter((i) => i.DOI || i.title?.[0])
    .map((item) => {
      const doi = item.DOI ?? null;
      const authors = (item.author ?? [])
        .map((a) => [a.given, a.family].filter(Boolean).join(' ').trim())
        .filter(Boolean);
      const title = item.title?.[0]?.trim() || doi || 'Untitled work';
      const itemUrl = item.URL || (doi ? `https://doi.org/${doi}` : 'https://www.crossref.org');
      return {
        externalId: doi || itemUrl,
        title,
        authors,
        publishedAt: item.created?.['date-time'] ?? null,
        url: itemUrl,
        doi,
        abstract: item.abstract ? stripTags(item.abstract) : null,
        keywords: item.subject ?? [],
        license: item.license?.[0]?.URL ?? 'Metadata CC0',
        attribution: `Crossref (${doi ?? itemUrl})`,
      };
    });

  return { httpStatus: res.status, candidates };
}

export async function searchOpenAlex(opts: ConnectorFetchOptions): Promise<{
  httpStatus: number;
  candidates: SourceSearchCandidate[];
}> {
  const url = `https://api.openalex.org/works?search=${encodeURIComponent(opts.query)}&per-page=${opts.limit}`;
  const res = await fetchWithRetry(url, {}, opts.fetchImpl);
  if (!res.ok) {
    throw new Error(`OpenAlex returned HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    results?: Array<{
      id?: string;
      doi?: string | null;
      title?: string;
      publication_date?: string | null;
      authorships?: Array<{ author?: { display_name?: string } }>;
      primary_location?: { landing_page_url?: string | null; license?: string | null } | null;
      concepts?: Array<{ display_name?: string }>;
      abstract_inverted_index?: Record<string, number[]> | null;
    }>;
  };
  const results = json.results ?? [];
  const candidates: SourceSearchCandidate[] = results.map((w) => {
    const cleanDoi = w.doi ? w.doi.replace(/^https?:\/\/doi\.org\//i, '') : null;
    const itemUrl = w.primary_location?.landing_page_url || w.doi || w.id || 'https://openalex.org';
    const authors = (w.authorships ?? [])
      .map((a) => a.author?.display_name)
      .filter((n): n is string => Boolean(n));
    return {
      externalId: w.id || cleanDoi || itemUrl,
      title: w.title || 'Untitled OpenAlex work',
      authors,
      publishedAt: w.publication_date ? new Date(w.publication_date).toISOString() : null,
      url: itemUrl,
      doi: cleanDoi,
      abstract: reconstructOpenAlexAbstract(w.abstract_inverted_index),
      keywords: (w.concepts ?? [])
        .slice(0, 6)
        .map((c) => c.display_name)
        .filter((n): n is string => Boolean(n)),
      license: w.primary_location?.license ?? 'OpenAlex CC0 Metadata',
      attribution: `OpenAlex (${w.id ?? cleanDoi ?? itemUrl})`,
    };
  });
  return { httpStatus: res.status, candidates };
}

export async function searchArxiv(opts: ConnectorFetchOptions): Promise<{
  httpStatus: number;
  candidates: SourceSearchCandidate[];
}> {
  const url = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(opts.query)}&start=0&max_results=${opts.limit}`;
  const res = await fetchWithRetry(url, {}, opts.fetchImpl);
  if (!res.ok) {
    throw new Error(`arXiv returned HTTP ${res.status}`);
  }
  const xml = await res.text();
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [];
  const candidates: SourceSearchCandidate[] = entries.map((entry) => {
    const extractTag = (tag: string): string => {
      const m = entry.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
      return m?.[1] ? m[1].replace(/\s+/g, ' ').trim() : '';
    };
    const idUrl = extractTag('id');
    const title = extractTag('title') || 'arXiv preprint';
    const summary = extractTag('summary') || null;
    const published = extractTag('published') || null;
    const authors = [...entry.matchAll(/<author>\s*<name>([^<]+)<\/name>/gi)]
      .map((m) => m[1]?.trim())
      .filter((n): n is string => Boolean(n));
    const categories = [...entry.matchAll(/<category[^>]*term="([^"]+)"/gi)]
      .map((m) => m[1])
      .filter((c): c is string => Boolean(c));
    return {
      externalId: idUrl || title,
      title,
      authors,
      publishedAt: published ? new Date(published).toISOString() : null,
      url: idUrl || 'https://arxiv.org',
      doi: null,
      abstract: summary,
      keywords: categories,
      license: 'arXiv License',
      attribution: `arXiv (${idUrl})`,
    };
  });
  return { httpStatus: res.status, candidates };
}

export async function searchPubMed(opts: ConnectorFetchOptions): Promise<{
  httpStatus: number;
  candidates: SourceSearchCandidate[];
}> {
  const searchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=${opts.limit}&term=${encodeURIComponent(opts.query)}`;
  const searchRes = await fetchWithRetry(searchUrl, {}, opts.fetchImpl);
  if (!searchRes.ok) {
    throw new Error(`PubMed esearch returned HTTP ${searchRes.status}`);
  }
  const searchJson = (await searchRes.json()) as {
    esearchresult?: { idlist?: string[] };
  };
  const ids = searchJson.esearchresult?.idlist ?? [];
  if (ids.length === 0) {
    return { httpStatus: searchRes.status, candidates: [] };
  }

  const summaryUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${ids.join(',')}`;
  const sumRes = await fetchWithRetry(summaryUrl, {}, opts.fetchImpl);
  if (!sumRes.ok) {
    throw new Error(`PubMed esummary returned HTTP ${sumRes.status}`);
  }
  const sumJson = (await sumRes.json()) as {
    result?: Record<
      string,
      {
        uid?: string;
        title?: string;
        pubdate?: string;
        authors?: Array<{ name?: string }>;
        articleids?: Array<{ idtype?: string; value?: string }>;
      }
    >;
  };

  const candidates: SourceSearchCandidate[] = [];
  for (const id of ids) {
    const item = sumJson.result?.[id];
    if (!item) continue;
    const doi = item.articleids?.find((a) => a.idtype === 'doi')?.value ?? null;
    const url = `https://pubmed.ncbi.nlm.nih.gov/${id}/`;
    candidates.push({
      externalId: `PMID:${id}`,
      title: stripTags(item.title || `PubMed ${id}`),
      authors: (item.authors ?? []).map((a) => a.name).filter((n): n is string => Boolean(n)),
      publishedAt: item.pubdate ? new Date(item.pubdate).toISOString() : null,
      url,
      doi,
      abstract: null,
      keywords: [],
      license: 'NLM / NIH Public Metadata',
      attribution: `PubMed (PMID:${id})`,
    });
  }
  return { httpStatus: sumRes.status, candidates };
}

export async function searchCamaraDeputados(opts: ConnectorFetchOptions): Promise<{
  httpStatus: number;
  candidates: SourceSearchCandidate[];
}> {
  const url = `https://dadosabertos.camara.leg.br/api/v2/proposicoes?keywords=${encodeURIComponent(opts.query)}&itens=${opts.limit}&ordem=DESC&ordenarPor=id`;
  const res = await fetchWithRetry(url, {}, opts.fetchImpl);
  if (!res.ok) {
    throw new Error(`Câmara dos Deputados returned HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    dados?: Array<{
      id: number;
      siglaTipo?: string;
      numero?: number;
      ano?: number;
      ementa?: string;
      uri?: string;
    }>;
  };
  const candidates: SourceSearchCandidate[] = (json.dados ?? []).map((p) => {
    const label = `${p.siglaTipo ?? 'PROP'} ${p.numero ?? ''}/${p.ano ?? ''}`.trim();
    return {
      externalId: `CAMARA-${p.id}`,
      title: `${label} — ${(p.ementa ?? '').slice(0, 140)}`,
      authors: ['Câmara dos Deputados'],
      publishedAt: p.ano ? new Date(`${p.ano}-01-01T00:00:00Z`).toISOString() : null,
      url: `https://www.camara.leg.br/propostas-legislativas/${p.id}`,
      doi: null,
      abstract: p.ementa ?? null,
      keywords: [p.siglaTipo ?? 'Legislação'].filter(Boolean),
      license: 'CC0 / Dados Abertos Câmara',
      attribution: `Câmara dos Deputados — Dados Abertos (${label})`,
    };
  });
  return { httpStatus: res.status, candidates };
}

export async function searchIbge(opts: ConnectorFetchOptions): Promise<{
  httpStatus: number;
  candidates: SourceSearchCandidate[];
}> {
  const url = `https://servicodados.ibge.gov.br/api/v3/noticias/?busca=${encodeURIComponent(opts.query)}&qtd=${opts.limit}`;
  const res = await fetchWithRetry(url, {}, opts.fetchImpl);
  if (!res.ok) {
    throw new Error(`IBGE returned HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    items?: Array<{
      id: number;
      titulo?: string;
      introducao?: string;
      data_publicacao?: string;
      link?: string;
      editorias?: string;
    }>;
  };
  const candidates: SourceSearchCandidate[] = (json.items ?? []).map((item) => ({
    externalId: `IBGE-${item.id}`,
    title: item.titulo || `IBGE #${item.id}`,
    authors: ['IBGE'],
    publishedAt: null,
    url: item.link || 'https://www.ibge.gov.br',
    doi: null,
    abstract: item.introducao ?? null,
    keywords: item.editorias ? item.editorias.split(';').map((s) => s.trim()) : [],
    license: 'Dados Abertos IBGE (CC-BY)',
    attribution: `IBGE — Instituto Brasileiro de Geografia e Estatística (#${item.id})`,
  }));
  return { httpStatus: res.status, candidates };
}

export async function searchGithub(opts: ConnectorFetchOptions): Promise<{
  httpStatus: number;
  candidates: SourceSearchCandidate[];
}> {
  const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(opts.query)}&per_page=${opts.limit}`;
  const res = await fetchWithRetry(url, {}, opts.fetchImpl);
  if (!res.ok) {
    throw new Error(`GitHub returned HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    items?: Array<{
      id: number;
      full_name?: string;
      html_url?: string;
      description?: string | null;
      updated_at?: string;
      owner?: { login?: string };
      license?: { spdx_id?: string | null; name?: string | null } | null;
      topics?: string[];
    }>;
  };
  const candidates: SourceSearchCandidate[] = (json.items ?? []).map((repo) => ({
    externalId: `GH-${repo.id}`,
    title: repo.full_name || `GitHub #${repo.id}`,
    authors: repo.owner?.login ? [repo.owner.login] : [],
    publishedAt: repo.updated_at ? new Date(repo.updated_at).toISOString() : null,
    url: repo.html_url || 'https://github.com',
    doi: null,
    abstract: repo.description ?? null,
    keywords: repo.topics ?? [],
    license: repo.license?.spdx_id || repo.license?.name || null,
    attribution: `GitHub (${repo.full_name ?? repo.id})`,
  }));
  return { httpStatus: res.status, candidates };
}

export async function searchRssAtom(opts: ConnectorFetchOptions): Promise<{
  httpStatus: number;
  candidates: SourceSearchCandidate[];
}> {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(opts.query.trim());
  } catch {
    throw new Error('For RSS/Atom connector, query must be a valid https:// feed URL');
  }
  if (parsedUrl.protocol !== 'https:' || isBlockedHost(parsedUrl.hostname)) {
    throw new Error('RSS/Atom connector only allows public HTTPS URLs');
  }

  // Enforce DNS resolution check on real network requests to prevent DNS rebinding / private A/AAAA records
  if (!opts.fetchImpl) {
    const cleanHost = parsedUrl.hostname.replace(/^\[|\]$/g, '');
    if (net.isIP(cleanHost) === 0) {
      const addresses = await lookup(cleanHost, { all: true });
      if (addresses.length === 0 || addresses.some((a) => isBlockedIpAddress(a.address))) {
        throw new Error('RSS/Atom connector blocked private or unresolvable host');
      }
    }
  }

  const res = await fetchWithRetry(
    parsedUrl.toString(),
    { redirect: 'manual' },
    opts.fetchImpl,
  );
  if (res.status >= 300 && res.status < 400) {
    throw new Error('RSS/Atom connector does not follow HTTP redirects for security');
  }
  if (!res.ok) {
    throw new Error(`RSS/Atom feed returned HTTP ${res.status}`);
  }
  const xml = await readBoundedText(res, MAX_RSS_BYTES);
  const blocks = xml.match(/<(?:item|entry)[\s>][\s\S]*?<\/(?:item|entry)>/gi) ?? [];
  const candidates: SourceSearchCandidate[] = blocks.slice(0, opts.limit).map((block, idx) => {
    const tag = (t: string): string => {
      const m = block.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)<\\/${t}>`, 'i'));
      return m?.[1] ? stripTags(m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')) : '';
    };
    const linkHref = block.match(/<link[^>]*href="([^"]+)"/i)?.[1] ?? '';
    const link = tag('link') || linkHref || parsedUrl.toString();
    const guid = tag('guid') || tag('id') || link || `${parsedUrl.hostname}-${idx}`;
    const title = tag('title') || `Feed item #${idx + 1}`;
    const summary = tag('description') || tag('summary') || null;
    const author = tag('author') || tag('dc:creator') || parsedUrl.hostname;
    return {
      externalId: guid,
      title,
      authors: [author],
      publishedAt: null,
      url: link,
      doi: null,
      abstract: summary,
      keywords: [],
      license: 'Conforme feed de origem',
      attribution: `RSS/Atom (${parsedUrl.hostname})`,
    };
  });
  return { httpStatus: res.status, candidates };
}

export async function executeSourceConnector(
  slug: string,
  opts: ConnectorFetchOptions,
): Promise<{ httpStatus: number; candidates: SourceSearchCandidate[] }> {
  switch (slug) {
    case 'crossref':
      return searchCrossref(opts);
    case 'openalex':
      return searchOpenAlex(opts);
    case 'arxiv':
      return searchArxiv(opts);
    case 'pubmed-ncbi':
      return searchPubMed(opts);
    case 'camara-deputados':
      return searchCamaraDeputados(opts);
    case 'ibge':
      return searchIbge(opts);
    case 'github':
      return searchGithub(opts);
    case 'rss-atom':
      return searchRssAtom(opts);
    default:
      throw new Error(
        `Source "${slug}" does not have an automated live search connector yet; register or import references manually.`,
      );
  }
}
