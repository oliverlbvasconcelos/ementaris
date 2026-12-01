export interface ConnectorQueryParams {
  query: string;
  limit: number;
  /** Página 1-based da API externa (cursor/offset). Permite avançar além da 1ª página. */
  page?: number;
  windowDays?: number;
  languages?: string[];
  includeKeywords?: string[];
  excludeKeywords?: string[];
  openAccessOnly?: boolean;
  requirePersistentId?: boolean;
  customUrl?: string;
  requestedSlug?: string;
  fetchImpl?: typeof fetch;
}

export interface NormalizedSourceItem {
  sourceSlug: string;
  sourceName: string;
  externalId: string;
  persistentId: string | null;
  persistentIdType: 'DOI' | 'URN_LEXML' | 'PMID' | 'ARXIV' | 'ISSN' | 'URI' | null;
  title: string;
  url: string;
  authors: string[];
  institution?: string | null;
  journalOrIssuer?: string | null;
  publishedAt: string | null;
  abstractText: string | null;
  language: string | null;
  keywords: string[];
  isOpenAccess: boolean;
  license: string | null;
  rawPayload: Record<string, unknown>;
}

export interface ConnectorExecutionResult {
  sourceSlug: string;
  sourceName: string;
  httpStatus: number | null;
  latencyMs: number;
  items: NormalizedSourceItem[];
  error?: string | null;
}

export interface SourceConnector {
  readonly slug: string;
  readonly aliases?: string[];
  readonly name: string;
  fetchItems(params: ConnectorQueryParams): Promise<ConnectorExecutionResult>;
}
