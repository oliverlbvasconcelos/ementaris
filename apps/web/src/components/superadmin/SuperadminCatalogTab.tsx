import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  Building2,
  CheckCircle2,
  ExternalLink,
  Globe,
  Inbox,
  RefreshCw,
  Search,
  ShieldBan,
  XCircle,
} from 'lucide-react';
import type {
  CatalogUniversityItem,
  SourceRequestItem,
  SourceUrlTestResult,
  SuperadminCatalogResponse,
} from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { Pagination } from '../ui/Pagination';
import { useToast } from '../ui/ToastProvider';
import { catalogApi, superadminApi } from '../../services/api';

interface Props {
  authToken: string;
}

const cardStyle = { background: '#FFFFFF', border: '1px solid #E5E3DC', borderRadius: '8px' };
const monoStyle = { fontFamily: '"IBM Plex Mono", monospace' };

const SOURCE_TYPE_LABELS: Record<string, string> = {
  SCIENTIFIC_PORTAL: 'Revista / Portal Científico',
  PUBLIC_LEGISLATION: 'Órgão Público / Legislação',
  OPEN_DATA: 'Base de Dados Abertos',
  RSS_OAI: 'Feed RSS / OAI-PMH',
};

const BRAZIL_UFS = [
  'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR',
  'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO',
] as const;

export function SuperadminCatalogTab({ authToken }: Props) {
  const toast = useToast();
  const [subTab, setSubTab] = useState<'catalog' | 'source_requests'>('catalog');
  const [data, setData] = useState<SuperadminCatalogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [blockedInput, setBlockedInput] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, SourceUrlTestResult>>({});
  const [reviewNotesMap, setReviewNotesMap] = useState<Record<string, string>>({});

  const [iesList, setIesList] = useState<CatalogUniversityItem[]>([]);
  const [iesLoading, setIesLoading] = useState(false);
  const [iesQuery, setIesQuery] = useState('');
  const [iesUf, setIesUf] = useState('');
  const [iesPage, setIesPage] = useState(1);
  const [iesTotal, setIesTotal] = useState(0);
  const [iesTotalPages, setIesTotalPages] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await superadminApi.getCatalogOverview(authToken);
      setData(res);
      setBlockedInput(res.blockedDomains.join('\n'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao carregar catálogo acadêmico.');
    } finally {
      setLoading(false);
    }
  }, [authToken, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadIes = useCallback(async () => {
    setIesLoading(true);
    try {
      const res = await catalogApi.listUniversities({
        q: iesQuery.trim() || undefined,
        uf: iesUf || undefined,
        page: iesPage,
        limit: 10,
      });
      setIesList(res.items);
      setIesTotal(res.total);
      setIesTotalPages(res.totalPages);
    } catch {
      // ignore
    } finally {
      setIesLoading(false);
    }
  }, [iesQuery, iesUf, iesPage]);

  useEffect(() => {
    if (subTab === 'catalog') {
      void loadIes();
    }
  }, [subTab, loadIes]);

  async function handleSyncMec() {
    setSyncing(true);
    try {
      const summary = await superadminApi.syncMecCatalog(authToken);
      if (summary.alreadyRunning) {
        toast.info(`Já existe uma sincronização oficial e-MEC/INEP em andamento (Job ${String(summary.jobId ?? '')}).`);
      } else {
        toast.success(
          `Sincronização oficial e-MEC/INEP enfileirada em segundo plano (Job ${String(summary.jobId ?? '')})! Os dados reais do INEP serão importados progressivamente.`,
        );
      }
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro na sincronização MEC/INEP.');
    } finally {
      setSyncing(false);
    }
  }

  async function handleReviewRequest(
    kind: 'claim' | 'membership',
    id: string,
    decision: 'APPROVED' | 'REJECTED',
  ) {
    setBusyId(id);
    try {
      await superadminApi.reviewInstitutionalRequest(authToken, kind, id, { decision });
      toast.success(
        decision === 'APPROVED' ? 'Vínculo institucional aprovado!' : 'Solicitação recusada.',
      );
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao avaliar solicitação.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleUpdateSource(
    sourceId: string,
    status: 'ACTIVE' | 'DEGRADED' | 'INACTIVE',
  ) {
    setBusyId(sourceId);
    try {
      await superadminApi.updateSourceStatus(authToken, sourceId, status);
      toast.success(`Status da fonte atualizado para ${status}.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar fonte.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveBlockedDomains(e: React.FormEvent) {
    e.preventDefault();
    const list = blockedInput
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    setBusyId('blocked');
    try {
      await superadminApi.updateBlockedDomains(authToken, list);
      toast.success('Lista global anti-spam atualizada.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar domínios bloqueados.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleTestSourceRequest(req: SourceRequestItem) {
    setBusyId(`test-${req.id}`);
    try {
      const result = await superadminApi.testSourceRequestUrl(authToken, req.id);
      setTestResults((prev) => ({ ...prev, [req.id]: result }));
      if (result.ok) {
        toast.success(
          `URL acessível (HTTP ${result.httpStatus ?? 200} · ${result.detectedFormat} · ${result.latencyMs}ms).`,
        );
      } else {
        toast.error(`Teste falhou: ${result.error ?? 'Endpoint inacessível'}`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao testar URL da fonte.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleReviewSourceRequest(
    req: SourceRequestItem,
    decision: 'APPROVED' | 'REJECTED',
  ) {
    setBusyId(req.id);
    try {
      await superadminApi.reviewSourceRequest(authToken, req.id, {
        decision,
        reviewNotes: reviewNotesMap[req.id]?.trim() || undefined,
      });
      toast.success(
        decision === 'APPROVED'
          ? `Fonte "${req.name}" homologada no catálogo oficial e solicitante notificado por e-mail!`
          : `Solicitação "${req.name}" recusada e solicitante notificado por e-mail.`,
      );
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao avaliar solicitação de fonte.');
    } finally {
      setBusyId(null);
    }
  }

  if (loading && !data) {
    return (
      <Card style={cardStyle}>
        <p className="em-muted">Carregando catálogo MEC/INEP, vínculos e fontes...</p>
      </Card>
    );
  }
  if (!data) return null;

  const allPendingRequests = [
    ...data.universityClaims.filter((c) => c.status === 'PENDING'),
    ...data.pendingMembershipRequests,
  ];
  const sourceRequests = data.sourceRequests ?? [];
  const pendingSourceRequestsCount = sourceRequests.filter((r) => r.status === 'pending').length;

  return (
    <div className="em-stack" style={{ gap: '1.25rem' }}>
      {/* Sub-abas: Catálogo & Fontes vs Solicitações de Novas Fontes */}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', borderBottom: '1px solid #E5E3DC', paddingBottom: '0.75rem' }}>
        <Button
          size="sm"
          variant={subTab === 'catalog' ? 'primary' : 'secondary'}
          onClick={() => setSubTab('catalog')}
        >
          <Globe size={14} /> Catálogo MEC, PPCs &amp; Fontes ({data.sources.length})
        </Button>
        <Button
          size="sm"
          variant={subTab === 'source_requests' ? 'primary' : 'secondary'}
          onClick={() => setSubTab('source_requests')}
        >
          <Inbox size={14} /> Solicitações de Novas Fontes
          {pendingSourceRequestsCount > 0 && (
            <Badge tone="warning" style={{ marginLeft: '0.35rem' }}>
              {pendingSourceRequestsCount} pendentes
            </Badge>
          )}
        </Button>
      </div>

      {subTab === 'source_requests' ? (
        <Card style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1rem', color: '#0B2E59' }}>
                Solicitações de Novas Fontes Primárias ({sourceRequests.length})
              </h3>
              <p className="em-muted" style={{ margin: '0.2rem 0 0', fontSize: '0.82rem' }}>
                Pedidos enviados pelos usuários na Etapa 2 do Wizard de Motor Editorial. Teste a URL/feed antes de homologar.
              </p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => void load()}>
              <RefreshCw size={13} /> Atualizar
            </Button>
          </div>

          {sourceRequests.length === 0 ? (
            <p className="em-muted" style={{ fontSize: '0.86rem', margin: 0 }}>
              Nenhuma solicitação de nova fonte registrada até o momento.
            </p>
          ) : (
            <div className="em-stack" style={{ gap: '0.85rem' }}>
              {sourceRequests.map((req) => {
                const testRes = testResults[req.id];
                const isPending = req.status === 'pending';
                return (
                  <div
                    key={req.id}
                    style={{
                      padding: '0.9rem',
                      background: '#FAF9F6',
                      border: '1px solid #E5E3DC',
                      borderRadius: '8px',
                      display: 'grid',
                      gap: '0.6rem',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: '0.95rem', color: '#0B2E59' }}>{req.name}</strong>
                          <Badge tone="neutral">
                            {SOURCE_TYPE_LABELS[req.sourceType] ?? req.sourceType}
                          </Badge>
                          <Badge tone={
                              req.status === 'approved'
                                ? 'green'
                                : req.status === 'rejected'
                                  ? 'warning'
                                  : 'accent'
                            }
                          >
                            {req.status === 'pending'
                              ? 'Pendente'
                              : req.status === 'approved'
                                ? 'Homologada'
                                : 'Recusada'}
                          </Badge>
                        </div>
                        <div style={{ fontSize: '0.8rem', marginTop: '0.25rem' }}>
                          <a
                            href={req.officialUrl}
                            target="_blank"
                            rel="noreferrer"
                            style={{ color: '#203D35', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                          >
                            <span style={monoStyle}>{req.officialUrl}</span>
                            <ExternalLink size={12} />
                          </a>
                        </div>
                        <p style={{ margin: '0.35rem 0 0', fontSize: '0.83rem', color: '#334155' }}>
                          {req.justification}
                        </p>
                        <div className="em-muted" style={{ fontSize: '0.75rem', marginTop: '0.25rem' }}>
                          Solicitado por <strong>{req.requesterName}</strong> ({req.requesterEmail}) em{' '}
                          {new Date(req.createdAt).toLocaleString('pt-BR')}
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busyId === `test-${req.id}`}
                          onClick={() => void handleTestSourceRequest(req)}
                        >
                          <Activity size={13} />{' '}
                          {busyId === `test-${req.id}` ? 'Testando...' : 'Testar URL / Feed'}
                        </Button>
                        {isPending && (
                          <>
                            <Button
                              size="sm"
                              disabled={busyId === req.id}
                              onClick={() => void handleReviewSourceRequest(req, 'APPROVED')}
                            >
                              <CheckCircle2 size={13} /> Homologar Fonte
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={busyId === req.id}
                              onClick={() => void handleReviewSourceRequest(req, 'REJECTED')}
                            >
                              <XCircle size={13} /> Recusar
                            </Button>
                          </>
                        )}
                      </div>
                    </div>

                    {testRes && (
                      <div
                        style={{
                          padding: '0.55rem 0.75rem',
                          borderRadius: '6px',
                          background: testRes.ok ? '#ECFDF5' : '#FEF2F2',
                          border: `1px solid ${testRes.ok ? '#A7F3D0' : '#FECACA'}`,
                          fontSize: '0.78rem',
                          ...monoStyle,
                        }}
                      >
                        {testRes.ok ? '✓ OK' : '✗ FALHA'} · HTTP {testRes.httpStatus ?? 'N/A'} · Formato:{' '}
                        <strong>{testRes.detectedFormat}</strong> · Latência: {testRes.latencyMs}ms
                        {testRes.sampleTitle ? ` · Título: "${testRes.sampleTitle}"` : ''}
                        {testRes.error ? ` · Erro: ${testRes.error}` : ''}
                      </div>
                    )}

                    {isPending && (
                      <input
                        className="em-input"
                        placeholder="Observação técnica/jurídica opcional para o e-mail de retorno ao solicitante..."
                        value={reviewNotesMap[req.id] ?? ''}
                        onChange={(e) =>
                          setReviewNotesMap((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        style={{ fontSize: '0.8rem' }}
                      />
                    )}

                    {!isPending && req.reviewNotes && (
                      <div className="em-muted" style={{ fontSize: '0.78rem' }}>
                        Parecer ({req.reviewedByName ?? 'Admin'}): {req.reviewNotes}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      ) : (
        <>
          {/* Card Sincronização MEC/INEP */}
          <Card style={cardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.85rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Building2 size={17} color="#0B2E59" />
                  <h3 style={{ margin: 0, fontSize: '1rem', color: '#0B2E59' }}>
                    Sincronização Oficial e-MEC / INEP
                  </h3>
                </div>
                <p className="em-muted" style={{ margin: '0.3rem 0 0', fontSize: '0.84rem' }}>
                  IES ativas: <strong style={monoStyle}>{data.mecSync.totalOrganizations}</strong> · Cursos cadastrados:{' '}
                  <strong style={monoStyle}>{data.mecSync.totalPrograms}</strong> · Última sincronização:{' '}
                  <span style={monoStyle}>
                    {data.mecSync.lastSyncAt ? new Date(data.mecSync.lastSyncAt).toLocaleString('pt-BR') : 'Nunca executada'}
                  </span>
                </p>
              </div>
              <Button onClick={() => void handleSyncMec()} disabled={syncing}>
                <RefreshCw size={14} /> {syncing ? 'Sincronizando Base MEC/INEP...' : 'Sincronizar Base Oficial MEC/INEP'}
              </Button>
            </div>
          </Card>

          {/* Navegação e Auditoria das 2.561 IES do e-MEC */}
          <Card style={cardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1rem', color: '#0B2E59' }}>
                  Base Oficial de Instituições de Ensino Superior ({iesTotal.toLocaleString('pt-BR')} IES)
                </h3>
                <p className="em-muted" style={{ margin: '0.2rem 0 0', fontSize: '0.82rem' }}>
                  Consulte, filtre e audite as instituições cadastradas no e-MEC/INEP e seus respectivos cursos de graduação.
                </p>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', width: '240px' }}>
                  <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: '#888' }} />
                  <input
                    className="em-input"
                    placeholder="Buscar por nome ou sigla..."
                    value={iesQuery}
                    onChange={(e) => {
                      setIesQuery(e.target.value);
                      setIesPage(1);
                    }}
                    style={{ paddingLeft: '2rem', fontSize: '0.85rem' }}
                  />
                </div>

                <select
                  className="em-input"
                  value={iesUf}
                  onChange={(e) => {
                    setIesUf(e.target.value);
                    setIesPage(1);
                  }}
                  style={{ width: '110px', fontSize: '0.85rem' }}
                >
                  <option value="">Todos UF</option>
                  {BRAZIL_UFS.map((uf) => (
                    <option key={uf} value={uf}>
                      {uf}
                    </option>
                  ))}
                </select>

                <Button size="sm" variant="secondary" onClick={() => void loadIes()} disabled={iesLoading}>
                  <RefreshCw size={13} /> Atualizar
                </Button>
              </div>
            </div>

            {iesLoading ? (
              <div style={{ textAlign: 'center', padding: '2rem', color: '#666', fontSize: '0.88rem' }}>
                Carregando instituições de ensino superior...
              </div>
            ) : iesList.length === 0 ? (
              <p className="em-muted" style={{ fontSize: '0.85rem', margin: '1rem 0' }}>
                Nenhuma instituição encontrada com os filtros informados.
              </p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.83rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid #E5E3DC', textAlign: 'left', color: '#666' }}>
                      <th style={{ padding: '0.55rem' }}>Cód. MEC</th>
                      <th style={{ padding: '0.55rem' }}>Instituição</th>
                      <th style={{ padding: '0.55rem' }}>UF / Cidade</th>
                      <th style={{ padding: '0.55rem' }}>Categoria Administrativa</th>
                      <th style={{ padding: '0.55rem' }}>Cursos</th>
                      <th style={{ padding: '0.55rem' }}>Origem</th>
                    </tr>
                  </thead>
                  <tbody>
                    {iesList.map((ies) => (
                      <tr key={ies.id} style={{ borderBottom: '1px solid #F0EEE6' }}>
                        <td style={{ padding: '0.55rem', ...monoStyle, color: '#0B2E59', fontWeight: 600 }}>
                          {ies.mecIesCode ?? '—'}
                        </td>
                        <td style={{ padding: '0.55rem' }}>
                          <div style={{ fontWeight: 600, color: '#1B1B1B' }}>
                            {ies.name} {ies.acronym ? `(${ies.acronym})` : ''}
                          </div>
                          <div className="em-muted" style={{ fontSize: '0.75rem' }}>
                            Tipo: {ies.organizationType ?? 'IES'}
                          </div>
                        </td>
                        <td style={{ padding: '0.55rem' }}>
                          {ies.uf} · {ies.municipality ?? 'N/A'}
                        </td>
                        <td style={{ padding: '0.55rem' }}>
                          <span style={{ fontSize: '0.78rem', color: '#444' }}>{ies.category ?? '—'}</span>
                        </td>
                        <td style={{ padding: '0.55rem' }}>
                          <Badge tone="accent">
                            {ies.coursesCount} curso{ies.coursesCount !== 1 ? 's' : ''}
                          </Badge>
                        </td>
                        <td style={{ padding: '0.55rem' }}>
                          <Badge tone={ies.source === 'mec_open_data' ? 'green' : 'neutral'}>
                            {ies.source === 'mec_open_data' ? 'e-MEC / INEP' : 'Local'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div style={{ marginTop: '0.75rem' }}>
                  <Pagination
                    page={iesPage}
                    totalPages={iesTotalPages}
                    total={iesTotal}
                    limit={10}
                    onPageChange={setIesPage}
                  />
                </div>
              </div>
            )}
          </Card>

          {/* Solicitações de Vínculo Institucional */}
          <Card style={cardStyle}>
            <h3 style={{ margin: '0 0 0.75rem', fontSize: '1rem', color: '#0B2E59' }}>
              Solicitações de Vínculo Institucional ({allPendingRequests.length} pendentes)
            </h3>
            {allPendingRequests.length === 0 ? (
              <p className="em-muted" style={{ fontSize: '0.85rem', margin: 0 }}>
                Nenhuma solicitação de vínculo institucional pendente.
              </p>
            ) : (
              <div className="em-stack" style={{ gap: '0.6rem' }}>
                {allPendingRequests.map((req) => (
                  <div
                    key={`${req.kind}-${req.id}`}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '0.6rem',
                      padding: '0.75rem',
                      background: '#FAF9F6',
                      border: '1px solid #E5E3DC',
                      borderRadius: '6px',
                    }}
                  >
                    <div>
                      <strong>{req.userFullName}</strong> ({req.institutionalEmail}) → <strong>{req.organizationName}</strong>{' '}
                      <Badge tone="accent">{req.requestedRole}</Badge>
                      {req.documentationNote && (
                        <div className="em-muted" style={{ fontSize: '0.78rem', marginTop: '0.2rem' }}>
                          {req.documentationNote}
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: '0.45rem' }}>
                      <Button
                        size="sm"
                        disabled={busyId === req.id}
                        onClick={() => void handleReviewRequest(req.kind, req.id, 'APPROVED')}
                      >
                        <CheckCircle2 size={13} /> Aprovar Vínculo
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busyId === req.id}
                        onClick={() => void handleReviewRequest(req.kind, req.id, 'REJECTED')}
                      >
                        <XCircle size={13} /> Recusar
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* PPCs Públicos & Fontes Globais */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
            <Card style={cardStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.7rem' }}>
                <BookOpen size={15} color="#0B2E59" />
                <h3 style={{ margin: 0, fontSize: '0.96rem', color: '#0B2E59' }}>
                  PPCs Indexados ({data.ppcs.length})
                </h3>
              </div>
              {data.ppcs.length === 0 ? (
                <p className="em-muted" style={{ fontSize: '0.82rem' }}>Nenhum PPC indexado ainda.</p>
              ) : (
                <div style={{ maxHeight: '260px', overflowY: 'auto', display: 'grid', gap: '0.45rem' }}>
                  {data.ppcs.map((p) => (
                    <div key={p.id} style={{ padding: '0.55rem', background: '#FAF9F6', border: '1px solid #E5E3DC', borderRadius: '6px', fontSize: '0.8rem' }}>
                      <strong>{p.title}</strong> ({p.versionCode}) · <Badge tone="neutral">{p.status}</Badge>
                      <div className="em-muted" style={{ fontSize: '0.74rem' }}>
                        {p.organizationName} · {p.programName} · {p.componentsCount} disciplinas
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card style={cardStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.7rem' }}>
                <Globe size={15} color="#0B2E59" />
                <h3 style={{ margin: 0, fontSize: '0.96rem', color: '#0B2E59' }}>
                  Repositórios &amp; APIs Confiáveis ({data.sources.length})
                </h3>
              </div>
              <div style={{ maxHeight: '260px', overflowY: 'auto', display: 'grid', gap: '0.4rem' }}>
                {data.sources.map((s) => (
                  <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.45rem 0.6rem', background: '#FAF9F6', border: '1px solid #E5E3DC', borderRadius: '6px', fontSize: '0.8rem' }}>
                    <div>
                      <strong>{s.name}</strong> <span className="em-muted" style={monoStyle}>({s.slug})</span>
                    </div>
                    <select
                      className="em-input"
                      value={s.operationalStatus}
                      disabled={busyId === s.id}
                      onChange={(e) => void handleUpdateSource(s.id, e.target.value as 'ACTIVE' | 'DEGRADED' | 'INACTIVE')}
                      style={{ width: '115px', padding: '0.2rem 0.4rem', fontSize: '0.75rem' }}
                    >
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="DEGRADED">DEGRADED</option>
                      <option value="INACTIVE">INACTIVE</option>
                    </select>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          {/* Lista de Bloqueio Anti-Spam */}
          <Card style={cardStyle}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.5rem' }}>
              <ShieldBan size={15} color="#0B2E59" />
              <h3 style={{ margin: 0, fontSize: '0.96rem', color: '#0B2E59' }}>
                Lista Global de Bloqueio Anti-Spam (Domínios)
              </h3>
            </div>
            <form onSubmit={(e) => void handleSaveBlockedDomains(e)} className="em-stack" style={{ gap: '0.5rem' }}>
              <textarea
                className="em-input"
                rows={3}
                placeholder="Um domínio por linha (ex: spam-example.xyz)"
                value={blockedInput}
                onChange={(e) => setBlockedInput(e.target.value)}
                style={monoStyle}
              />
              <div>
                <Button type="submit" size="sm" disabled={busyId === 'blocked'}>
                  Salvar Lista de Bloqueio
                </Button>
              </div>
            </form>
          </Card>
        </>
      )}
    </div>
  );
}
