import { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, RotateCcw, Search, ShieldOff, UserCheck, XCircle } from 'lucide-react';
import type { SuperadminCurationResponse } from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { useToast } from '../ui/ToastProvider';
import { superadminApi } from '../../services/api';

interface Props {
  authToken: string;
}

const cardStyle = { background: '#FFFFFF', border: '1px solid #E5E3DC', borderRadius: '8px' };
const monoStyle = { fontFamily: '"IBM Plex Mono", monospace' };

export function SuperadminCurationTab({ authToken }: Props) {
  const toast = useToast();
  const [data, setData] = useState<SuperadminCurationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [unitSearch, setUnitSearch] = useState('');
  const [unitStatus, setUnitStatus] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [grantCloud, setGrantCloud] = useState<Record<string, boolean>>({});
  const [moderationReason, setModerationReason] = useState<Record<string, string>>({});

  // Verificação de Certificado Hash
  const [certQuery, setCertQuery] = useState('');
  const [certResult, setCertResult] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await superadminApi.getCurationOverview(authToken, {
        q: unitSearch.trim() || undefined,
        status: unitStatus || undefined,
      });
      setData(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao carregar painel de curadoria.');
    } finally {
      setLoading(false);
    }
  }, [authToken, unitSearch, unitStatus, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleReviewApplication(
    appId: string,
    decision: 'APPROVED' | 'REJECTED',
    requestedAreas: string[],
  ) {
    setBusyId(appId);
    try {
      await superadminApi.reviewCollaboratorApplication(authToken, appId, {
        decision,
        assignedAreas: requestedAreas,
        grantCloudPlan: decision === 'APPROVED' ? Boolean(grantCloud[appId]) : false,
        reviewNotes: reviewNotes[appId]?.trim() || undefined,
      });
      toast.success(
        decision === 'APPROVED'
          ? 'Colaborador aprovado! Registro gravado em audit_logs e e-mail disparado.'
          : 'Candidatura recusada com justificativa e e-mail disparado.',
      );
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao avaliar candidatura.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleVerifyCert(e: React.FormEvent) {
    e.preventDefault();
    if (!certQuery.trim()) return;
    try {
      const res = await superadminApi.verifyCertificate(authToken, certQuery.trim());
      if (res.valid) {
        setCertResult(`VÁLIDO — ${res.ownerName} · ${res.approvedUnits} unidades (${res.complementaryHours}h)`);
      } else if (res.status === 'REVOKED') {
        setCertResult(`REVOGADO — ${res.ownerName} · Motivo: ${res.reason}`);
      } else {
        setCertResult('NÃO ENCONTRADO — Hash não corresponde a nenhum certificado ativo.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao verificar certificado.');
    }
  }

  async function handleRevokeCert(userId: string, certificateHash: string) {
    setBusyId(certificateHash);
    try {
      await superadminApi.revokeCertificate(authToken, {
        userId,
        certificateHash,
        reason: 'Invalidação administrativa preventiva de certificado de horas complementares.',
      });
      toast.info(`Certificado ${certificateHash} invalidado e auditado.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao invalidar certificado.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleModerateUnit(unitId: string, action: 'SUSPEND' | 'REOPEN') {
    const reason =
      moderationReason[unitId]?.trim() ||
      (action === 'SUSPEND'
        ? 'Suspensão editorial preventiva registrada pelo Hub Central.'
        : 'Reabertura para nova rodada de curadoria humana.');
    setBusyId(unitId);
    try {
      await superadminApi.moderateUnit(authToken, unitId, { action, reason });
      toast.success(action === 'SUSPEND' ? 'Unidade suspensa do Feed.' : 'Unidade reaberta para curadoria.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao moderar unidade.');
    } finally {
      setBusyId(null);
    }
  }

  if (loading && !data) {
    return (
      <Card style={cardStyle}>
        <p className="em-muted">Carregando curadoria, colaboradores e moderação...</p>
      </Card>
    );
  }
  if (!data) return null;

  const pendingApps = data.applications.filter((a) => a.status === 'PENDING');

  return (
    <div className="em-stack" style={{ gap: '1.25rem' }}>
      {/* Candidaturas a Colaborador */}
      <Card style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
          <UserCheck size={16} color="#0B2E59" />
          <h3 style={{ margin: 0, fontSize: '1rem', color: '#0B2E59' }}>
            Fila de Candidaturas a Colaborador Voluntário ({pendingApps.length} pendentes)
          </h3>
        </div>

        {data.applications.length === 0 ? (
          <p className="em-muted" style={{ fontSize: '0.85rem', margin: 0 }}>
            Nenhuma candidatura registrada.
          </p>
        ) : (
          <div className="em-stack" style={{ gap: '0.7rem' }}>
            {data.applications.map((app) => (
              <div key={app.id} style={{ padding: '0.85rem', background: '#FAF9F6', border: '1px solid #E5E3DC', borderRadius: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div>
                    <strong>{app.userFullName}</strong> <span className="em-muted">({app.userEmail})</span>{' '}
                    <Badge tone={app.status === 'PENDING' ? 'warning' : app.status === 'APPROVED' ? 'ok' : 'error'}>
                      {app.status}
                    </Badge>
                    <div className="em-muted" style={{ fontSize: '0.8rem', marginTop: '0.2rem' }}>
                      Vínculo: {app.academicAffiliation || 'Pesquisador / Voluntário'} · Instituição: {app.institutionName || 'Independente'} · Áreas: <code>{app.requestedAreas.join(', ')}</code>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', fontSize: '0.78rem' }}>
                    {app.lattesUrl && <a href={app.lattesUrl} target="_blank" rel="noreferrer">Lattes</a>}
                    {app.githubUrl && <a href={app.githubUrl} target="_blank" rel="noopener noreferrer">GitHub</a>}
                    {app.orcidUrl && <a href={app.orcidUrl} target="_blank" rel="noreferrer">ORCID</a>}
                  </div>
                </div>
                <p style={{ fontSize: '0.84rem', margin: '0.5rem 0' }}>{app.motivation}</p>

                {app.status === 'PENDING' && (
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    <input
                      className="em-input"
                      placeholder="Justificativa / parecer (opcional na aprovação, recomendado na recusa)"
                      value={reviewNotes[app.id] ?? ''}
                      onChange={(e) => setReviewNotes((p) => ({ ...p, [app.id]: e.target.value }))}
                      style={{ flex: 1, minWidth: '220px' }}
                    />
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.78rem' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(grantCloud[app.id])}
                        onChange={(e) => setGrantCloud((p) => ({ ...p, [app.id]: e.target.checked }))}
                      />
                      Conceder cota Cloud
                    </label>
                    <Button
                      size="sm"
                      disabled={busyId === app.id}
                      onClick={() => void handleReviewApplication(app.id, 'APPROVED', app.requestedAreas)}
                    >
                      <CheckCircle2 size={14} /> Aprovar Colaborador
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busyId === app.id}
                      onClick={() => void handleReviewApplication(app.id, 'REJECTED', app.requestedAreas)}
                    >
                      <XCircle size={14} /> Recusar
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Ranking de Colaboradores & Certificados */}
      <Card style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Award size={16} color="#0B2E59" />
            <h3 style={{ margin: 0, fontSize: '1rem', color: '#0B2E59' }}>
              Colaboradores Ativos &amp; Horas Complementares ({data.collaboratorsRanking.length})
            </h3>
          </div>
          <form onSubmit={(e) => void handleVerifyCert(e)} style={{ display: 'flex', gap: '0.4rem' }}>
            <input
              className="em-input"
              placeholder="Verificar hash de certificado..."
              value={certQuery}
              onChange={(e) => setCertQuery(e.target.value)}
              style={{ ...monoStyle, fontSize: '0.8rem', width: '220px' }}
            />
            <Button type="submit" variant="secondary" size="sm">Verificar Hash</Button>
          </form>
        </div>

        {certResult && (
          <div style={{ padding: '0.55rem 0.75rem', background: '#FAF9F6', border: '1px solid #0B2E59', borderRadius: '6px', fontSize: '0.82rem', marginBottom: '0.75rem', ...monoStyle }}>
            {certResult}
          </div>
        )}

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #E5E3DC', textAlign: 'left' }}>
                <th style={{ padding: '0.45rem 0.35rem' }}>Revisor</th>
                <th style={{ padding: '0.45rem 0.35rem' }}>Áreas</th>
                <th style={{ padding: '0.45rem 0.35rem' }}>Aprovadas / Taxa</th>
                <th style={{ padding: '0.45rem 0.35rem' }}>Horas</th>
                <th style={{ padding: '0.45rem 0.35rem' }}>Hash Certificado</th>
                <th style={{ padding: '0.45rem 0.35rem', textAlign: 'right' }}>Ação</th>
              </tr>
            </thead>
            <tbody>
              {data.collaboratorsRanking.map((c) => (
                <tr key={c.userId} style={{ borderBottom: '1px solid #F1EFEA' }}>
                  <td style={{ padding: '0.5rem 0.35rem' }}>
                    <strong>{c.fullName}</strong>
                    <div className="em-muted" style={{ fontSize: '0.74rem' }}>{c.email}</div>
                  </td>
                  <td style={{ padding: '0.5rem 0.35rem' }}>{c.areas.join(', ') || '—'}</td>
                  <td style={{ padding: '0.5rem 0.35rem', ...monoStyle }}>
                    {c.approvedUnits} ({c.approvalRatePct}%)
                  </td>
                  <td style={{ padding: '0.5rem 0.35rem', ...monoStyle, fontWeight: 600 }}>
                    {c.complementaryHours.toFixed(1)}h
                  </td>
                  <td style={{ padding: '0.5rem 0.35rem', ...monoStyle, fontSize: '0.74rem' }}>
                    {c.certificateHash}{' '}
                    {c.certificateRevoked && <Badge tone="error">Revogado</Badge>}
                  </td>
                  <td style={{ padding: '0.5rem 0.35rem', textAlign: 'right' }}>
                    {!c.certificateRevoked && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busyId === c.certificateHash}
                        onClick={() => void handleRevokeCert(c.userId, c.certificateHash)}
                      >
                        Invalidar Hash
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Moderação Global de Unidades */}
      <Card style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
          <h3 style={{ margin: 0, fontSize: '1rem', color: '#0B2E59' }}>
            Moderação Global de Unidades e Rascunhos ({data.units.length})
          </h3>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <input
              className="em-input"
              placeholder="Buscar título, código ou área..."
              value={unitSearch}
              onChange={(e) => setUnitSearch(e.target.value)}
              style={{ width: '210px' }}
            />
            <select className="em-input" value={unitStatus} onChange={(e) => setUnitStatus(e.target.value)}>
              <option value="">Todos os status</option>
              <option value="APPROVED_PUBLISHED">Publicadas</option>
              <option value="DRAFT_PENDING_CURATION">Rascunhos</option>
              <option value="SUSPENDED">Suspensas</option>
              <option value="REJECTED">Rejeitadas</option>
            </select>
            <Button variant="secondary" size="sm" onClick={() => void load()}>
              <Search size={13} /> Filtrar
            </Button>
          </div>
        </div>

        <div className="em-stack" style={{ gap: '0.55rem' }}>
          {data.units.map((u) => (
            <div key={u.id} style={{ padding: '0.75rem', background: '#FAF9F6', border: '1px solid #E5E3DC', borderRadius: '6px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.4rem' }}>
                <div>
                  <span style={{ ...monoStyle, fontSize: '0.75rem', color: '#0B2E59' }}>{u.code}</span>{' '}
                  <strong>{u.title}</strong>{' '}
                  <Badge tone={u.status === 'APPROVED_PUBLISHED' ? 'ok' : u.status === 'SUSPENDED' ? 'error' : 'warning'}>
                    {u.status}
                  </Badge>
                  <div className="em-muted" style={{ fontSize: '0.76rem' }}>
                    Área: {u.areaSlug} · MRAC: {(u.mracScore * 100).toFixed(0)}% · Curador: {u.curatedByName || 'Pendente'}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.45rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
                <input
                  className="em-input"
                  placeholder="Motivo público obrigatório (registrado em audit_logs)"
                  value={moderationReason[u.id] ?? ''}
                  onChange={(e) => setModerationReason((p) => ({ ...p, [u.id]: e.target.value }))}
                  style={{ flex: 1, minWidth: '220px' }}
                />
                {u.status !== 'SUSPENDED' && (
                  <Button variant="secondary" size="sm" disabled={busyId === u.id} onClick={() => void handleModerateUnit(u.id, 'SUSPEND')}>
                    <ShieldOff size={13} /> Suspender Unidade
                  </Button>
                )}
                {u.status !== 'DRAFT_PENDING_CURATION' && (
                  <Button variant="ghost" size="sm" disabled={busyId === u.id} onClick={() => void handleModerateUnit(u.id, 'REOPEN')}>
                    <RotateCcw size={13} /> Reabrir para Curadoria
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
