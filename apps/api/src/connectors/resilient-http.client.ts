import { lookup } from 'node:dns/promises';
import { isBlockedHost } from '../sources/source-connectors';

export const EMENTARIS_BOT_USER_AGENT =
  'EmentarisBot/1.0 (+https://ementaris.head2b.com)';
export const DEFAULT_CONNECTOR_TIMEOUT_MS = 15_000;
const MAX_BODY_BYTES = 3 * 1024 * 1024;

interface DomainWindow {
  timestamps: number[];
}

const domainRateWindows = new Map<string, DomainWindow>();

export interface ResilientFetchOptions {
  timeoutMs?: number;
  maxRetries?: number;
  maxRequestsPerMinute?: number;
  headers?: Record<string, string>;
  fetchImpl?: typeof fetch;
  validateSsrf?: boolean;
}

export function clearDomainRateLimiters(): void {
  domainRateWindows.clear();
}

async function enforceDomainRateLimit(hostname: string, maxPerMinute: number): Promise<void> {
  const now = Date.now();
  const windowMs = 60_000;
  const entry = domainRateWindows.get(hostname) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((ts) => now - ts < windowMs);
  if (entry.timestamps.length >= maxPerMinute) {
    const oldest = entry.timestamps[0]!;
    const waitMs = Math.min(2000, Math.max(50, windowMs - (now - oldest)));
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
  entry.timestamps.push(Date.now());
  domainRateWindows.set(hostname, entry);
}

export async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('URL inválida.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Apenas protocolos HTTP/HTTPS são permitidos.');
  }
  if (isBlockedHost(parsed.hostname)) {
    throw new Error('Host bloqueado por política de segurança (SSRF).');
  }
  try {
    const resolved = await lookup(parsed.hostname, { all: true });
    for (const addr of resolved) {
      if (isBlockedHost(addr.address)) {
        throw new Error('Endereço IP interno/privado bloqueado (SSRF).');
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('SSRF')) {
      throw err;
    }
    // Allow DNS resolution errors to surface naturally on fetch
  }
  return parsed;
}

export async function resilientFetch(
  url: string,
  options: ResilientFetchOptions = {},
): Promise<Response> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_CONNECTOR_TIMEOUT_MS;
  const maxRetries = options.maxRetries ?? 2;
  const maxPerMinute = options.maxRequestsPerMinute ?? 30;
  const fetchImpl = options.fetchImpl ?? fetch;

  const parsed = options.validateSsrf ? await assertSafeExternalUrl(url) : new URL(url);
  await enforceDomainRateLimit(parsed.hostname, maxPerMinute);

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': EMENTARIS_BOT_USER_AGENT,
          Accept: 'application/json, application/xml, text/xml, application/atom+xml, application/rss+xml, */*',
          ...(options.headers ?? {}),
        },
      });
      clearTimeout(timer);
      if ((response.status === 429 || response.status >= 500) && attempt < maxRetries) {
        const backoffMs = Math.min(4000, 350 * 2 ** attempt);
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
        continue;
      }
      return response;
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (attempt < maxRetries) {
        const backoffMs = Math.min(4000, 350 * 2 ** attempt);
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Falha de rede no conector HTTP');
}

export async function readBoundedBody(res: Response, maxBytes = MAX_BODY_BYTES): Promise<string> {
  const contentLength = res.headers.get('content-length');
  if (contentLength && Number.parseInt(contentLength, 10) > maxBytes) {
    throw new Error('Resposta excede o tamanho máximo permitido (3 MB).');
  }
  const text = await res.text();
  if (Buffer.byteLength(text, 'utf8') > maxBytes) {
    throw new Error('Resposta excede o tamanho máximo permitido (3 MB).');
  }
  return text;
}

export function stripXmlTags(input: string | null | undefined): string | null {
  if (!input) return null;
  const cleaned = input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || null;
}

export function reconstructOpenAlexAbstract(
  invertedIndex: Record<string, number[]> | null | undefined,
): string | null {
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

export function formatFromDate(windowDays?: number): string {
  const days = Math.max(1, Math.min(365, windowDays ?? 14));
  const d = new Date(Date.now() - days * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export function extractXmlTag(block: string, tagName: string): string | null {
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = block.match(regex);
  return match?.[1] ? stripXmlTags(match[1]) : null;
}

export function extractAllXmlTags(block: string, tagName: string): string[] {
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'gi');
  const results: string[] = [];
  for (const match of block.matchAll(regex)) {
    const val = match[1] ? stripXmlTags(match[1]) : null;
    if (val) results.push(val);
  }
  return results;
}
