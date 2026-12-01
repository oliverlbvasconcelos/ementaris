import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Database, ExternalLink, Plus, Search } from 'lucide-react';
import type {
  IntegrationLogItem,
  Locale,
  SourceCatalogItem,
  SourceRecordItem,
  SourceSearchCandidate,
} from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { sourcesApi } from '../services/api';
import { sanitizeHttpUrl } from '../utils/url';
import { PageHeader } from './ui/PageHeader';
import { EmptyState, ErrorState, LoadingState } from './ui/StateViews';
import { useToast } from './ui/ToastProvider';

interface SourcesWorkspaceProps {
  locale: Locale;
  authToken: string;
  activeOrgId: string;
  canImport: boolean;
  canViewLogs: boolean;
}

export function SourcesWorkspace({
  locale,
  authToken,
  activeOrgId,
  canImport,
  canViewLogs,
}: SourcesWorkspaceProps) {
  const isPt = locale === 'pt';
  const toast = useToast();
  const [catalog, setCatalog] = useState<SourceCatalogItem[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string>('openalex');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [candidates, setCandidates] = useState<SourceSearchCandidate[]>([]);
  const [searchMeta, setSearchMeta] = useState<{ fromCache: boolean; durationMs: number } | null>(
    null,
  );
  const [records, setRecords] = useState<SourceRecordItem[]>([]);
  const [logs, setLogs] = useState<IntegrationLogItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadInitial = useCallback(async () => {
    setError(null);
    try {
      const sources = await sourcesApi.listCatalog(authToken);
      setCatalog(sources);
      if (activeOrgId) {
        const [orgRecords, orgLogs] = await Promise.all([
          sourcesApi.listOrganizationRecords(authToken, activeOrgId),
          canViewLogs ? sourcesApi.listIntegrationLogs(authToken, activeOrgId) : Promise.resolve([]),
        ]);
        setRecords(orgRecords);
        setLogs(orgLogs);
      } else {
        setRecords([]);
        setLogs([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sources');
    } finally {
      setLoading(false);
    }
  }, [authToken, activeOrgId, canViewLogs]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  async function handleSearch(e: FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setError(null);
    try {
      const res = await sourcesApi.search(
        authToken,
        selectedSlug,
        query.trim(),
        activeOrgId || undefined,
        8,
      );
      setCandidates(res.candidates);
      setSearchMeta({ fromCache: res.fromCache, durationMs: res.durationMs });
      if (activeOrgId && canViewLogs) {
        const orgLogs = await sourcesApi.listIntegrationLogs(authToken, activeOrgId);
        setLogs(orgLogs);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Search failed';
      toast.error(msg);
      setCandidates([]);
    } finally {
      setSearching(false);
    }
  }

  async function handleImport(candidate: SourceSearchCandidate) {
    if (!activeOrgId) return;
    try {
      const saved = await sourcesApi.importRecord(authToken, activeOrgId, selectedSlug, candidate);
      toast.success(
        isPt
          ? `Referência "${saved.title}" salva no acervo da organização.`
          : `Reference "${saved.title}" saved to organization repository.`,
      );
      const orgRecords = await sourcesApi.listOrganizationRecords(authToken, activeOrgId);
      setRecords(orgRecords);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Import failed');
    }
  }

  const selectedSource = catalog.find((s) => s.slug === selectedSlug) ?? null;

  return (
    <div className="em-stack-lg">
      <PageHeader
        title={isPt ? 'Catálogo de Fontes & Conectores' : 'Source Catalog & Connectors'}
        description={
          isPt
            ? 'Pesquise em bases científicas, legislativas e repositórios abertos verificáveis (Brasil e Internacional) com cache e rastreabilidade.'
            : 'Search verifiable scientific, legislative, and open repository connectors with caching and traceability.'
        }
        meta={
          <Badge tone="green" mono>
            {catalog.length} {isPt ? 'conectores' : 'connectors'}
          </Badge>
        }
      />

      {error && (
        <ErrorState
          title={isPt ? 'Erro ao carregar catálogo de fontes' : 'Failed to load source catalog'}
          message={error}
          onRetry={() => void loadInitial()}
        />
      )}

      {loading ? (
        <LoadingState rows={3} />
      ) : (
        <>
          <Card padding="lg">
            <div className="em-section-head">
              <h2 className="em-section-heading">
                <Search size={17} />
                {isPt ? 'Pesquisar em fontes verificáveis' : 'Search verifiable sources'}
              </h2>
            </div>

            <form onSubmit={(e) => void handleSearch(e)} className="em-form">
              <div className="em-form-row-3">
                <label className="em-field">
                  <span className="em-field-label">{isPt ? 'Fonte / Conector' : 'Source'}</span>
                  <select value={selectedSlug} onChange={(e) => setSelectedSlug(e.target.value)}>
                    {catalog.map((s) => (
                      <option key={s.id} value={s.slug}>
                        {s.name} ({s.operationalStatus})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="em-field" style={{ gridColumn: 'span 2' }}>
                  <span className="em-field-label">
                    {selectedSlug === 'rss-atom'
                      ? 'URL HTTPS do Feed RSS/Atom'
                      : isPt
                        ? 'Termos de busca acadêmica ou legislativa'
                        : 'Academic or legislative search query'}
                  </span>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={
                        selectedSlug === 'rss-atom'
                          ? 'https://...'
                          : isPt
                            ? 'Ex.: algoritmos, diretrizes curriculares, machine learning...'
                            : 'e.g. algorithms, curriculum guidelines, machine learning...'
                      }
                      required
                    />
                    <Button type="submit" variant="primary" size="sm" disabled={searching}>
                      <Search size={14} />
                      {searching
                        ? isPt
                          ? 'Consultando...'
                          : 'Searching...'
                        : isPt
                          ? 'Pesquisar'
                          : 'Search'}
                    </Button>
                  </div>
                </label>
              </div>
            </form>

            {selectedSource && (
              <div
                style={{
                  marginTop: '0.85rem',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: '0.5rem 0.85rem',
                  fontSize: '0.78rem',
                  color: 'var(--em-text-muted)',
                }}
              >
                <Badge tone="neutral" mono>
                  {selectedSource.category}
                </Badge>
                <span>{selectedSource.license}</span>
                <span className="em-mono">{selectedSource.rateLimitPerMinute} req/min</span>
                {selectedSource.limitations && <span>· {selectedSource.limitations}</span>}
              </div>
            )}

            {searchMeta && (
              <div
                style={{
                  marginTop: '1rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.6rem',
                  fontSize: '0.8rem',
                  color: 'var(--em-text-muted)',
                }}
              >
                <Badge tone={searchMeta.fromCache ? 'info' : 'ok'} mono>
                  {searchMeta.fromCache ? 'CACHE HIT' : 'LIVE API'}
                </Badge>
                <span className="em-mono">
                  {candidates.length} {isPt ? 'resultado(s)' : 'result(s)'} · {searchMeta.durationMs}ms
                </span>
              </div>
            )}

            {searchMeta && candidates.length === 0 && (
              <div style={{ marginTop: '1rem' }}>
                <EmptyState
                  title={isPt ? 'Nenhum resultado retornado' : 'No results returned'}
                  description={
                    isPt
                      ? 'Tente termos mais amplos ou selecione outro conector.'
                      : 'Try broader terms or choose another connector.'
                  }
                />
              </div>
            )}

            {candidates.length > 0 && (
              <div className="em-stack-sm" style={{ marginTop: '1rem' }}>
                {candidates.map((c) => {
                  const safeUrl = sanitizeHttpUrl(c.url);
                  return (
                    <article key={c.externalId} className="em-list-row">
                      <div style={{ flex: 1, minWidth: 0 }}>
                        {safeUrl ? (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="em-list-title"
                            style={{
                              color: 'var(--em-text-primary)',
                              textDecoration: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                            }}
                          >
                            {c.title}
                            <ExternalLink size={13} />
                          </a>
                        ) : (
                          <h3 className="em-list-title">{c.title}</h3>
                        )}
                        <p className="em-list-meta">
                          {c.authors.slice(0, 4).join(', ') || c.attribution}
                          {c.doi ? <span className="em-mono"> · DOI: {c.doi}</span> : null}
                        </p>
                        {c.abstract && (
                          <p className="em-list-body">
                            {c.abstract.length > 220 ? `${c.abstract.slice(0, 220)}…` : c.abstract}
                          </p>
                        )}
                      </div>

                      {activeOrgId && canImport && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => void handleImport(c)}
                        >
                          <Plus size={14} />
                          {isPt ? 'Importar' : 'Import'}
                        </Button>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </Card>

          <div className={canViewLogs && activeOrgId ? 'em-grid-2' : ''}>
            <Card padding="lg">
              <div className="em-section-head">
                <h2 className="em-section-heading">
                  <Database size={17} />
                  {isPt ? 'Acervo de Referências da Organização' : 'Organization Reference Repository'}
                </h2>
                <Badge mono>{records.length}</Badge>
              </div>

              {!activeOrgId ? (
                <p className="em-list-meta">
                  {isPt
                    ? 'Vincule-se a uma organização para importar e consultar referências institucionais.'
                    : 'Join an organization to import and view institutional references.'}
                </p>
              ) : records.length === 0 ? (
                <EmptyState
                  title={isPt ? 'Nenhuma referência importada ainda' : 'No imported references yet'}
                  description={
                    canImport
                      ? isPt
                        ? 'Pesquise acima e clique em Importar para adicionar fontes ao acervo.'
                        : 'Search above and click Import to add sources to the repository.'
                      : undefined
                  }
                />
              ) : (
                <div className="em-stack-xs" style={{ maxHeight: '22rem', overflowY: 'auto' }}>
                  {records.map((r) => (
                    <div key={r.id} className="em-list-row" style={{ flexDirection: 'column', gap: '0.25rem' }}>
                      <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                        <span className="em-list-title">{r.title}</span>
                        <Badge mono>{r.sourceSlug}</Badge>
                      </div>
                      <p className="em-list-meta">
                        {r.attribution}
                        {r.doi ? <span className="em-mono"> · DOI: {r.doi}</span> : null}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {canViewLogs && activeOrgId && (
              <Card padding="lg">
                <div className="em-section-head">
                  <h2 className="em-section-heading">
                    {isPt ? 'Logs de Integração' : 'Integration Logs'}
                  </h2>
                  <Badge mono>{logs.length}</Badge>
                </div>

                {logs.length === 0 ? (
                  <p className="em-list-meta">
                    {isPt
                      ? 'Nenhuma consulta registrada nesta organização.'
                      : 'No connector logs recorded yet.'}
                  </p>
                ) : (
                  <div className="em-stack-xs" style={{ maxHeight: '22rem', overflowY: 'auto' }}>
                    {logs.map((l) => (
                      <div key={l.id} className="em-list-row">
                        <div style={{ minWidth: 0 }}>
                          <span className="em-mono" style={{ fontWeight: 600, fontSize: '0.8rem' }}>
                            {l.sourceSlug}
                          </span>
                          <span style={{ fontSize: '0.82rem', color: 'var(--em-text-secondary)' }}>
                            {' '}
                            · &ldquo;{l.query}&rdquo;
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0 }}>
                          <span className="em-mono" style={{ fontSize: '0.75rem', color: 'var(--em-text-muted)' }}>
                            {l.durationMs}ms
                          </span>
                          <Badge tone={l.status === 'SUCCESS' ? 'ok' : 'neutral'} mono>
                            {l.status}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            )}
          </div>
        </>
      )}
    </div>
  );
}
