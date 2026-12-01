import { useCallback, useEffect, useState } from 'react';
import { InfoNoticeBanner } from '../InfoNoticeBanner';
import { Cloud, Globe, Plus, ShieldOff, Sparkles } from 'lucide-react';
import type { SuperadminFederationResponse } from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { useToast } from '../ui/ToastProvider';
import { superadminApi } from '../../services/api';

interface Props {
  authToken: string;
}

const cardStyle = { background: '#FFFFFF', border: '1px solid #E5E3DC', borderRadius: '8px' };
const monoStyle = { fontFamily: '"IBM Plex Mono", monospace' };

export function SuperadminFederationTab({ authToken }: Props) {
  const toast = useToast();
  const [data, setData] = useState<SuperadminFederationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Nova Instância Self-Hosted
  const [instName, setInstName] = useState('');
  const [instOrg, setInstOrg] = useState('');
  const [instUrl, setInstUrl] = useState('');
  const [instSyncMode, setInstSyncMode] = useState<'READ_ONLY' | 'PUBLIC_METADATA'>('READ_ONLY');
  const [issuedToken, setIssuedToken] = useState<string | null>(null);

  // Planos Cloud
  const [freeExec, setFreeExec] = useState(20);
  const [cloudExec, setCloudExec] = useState(500);
  const [tokenLimit, setTokenLimit] = useState(1_000_000);
  const [syncEnabled, setSyncEnabled] = useState(false);
  const [lgpdAnon, setLgpdAnon] = useState(true);

  // Cota patrocinada PET / Grupo de Pesquisa
  const [sponsorEmail, setSponsorEmail] = useState('');
  const [sponsorQuota, setSponsorQuota] = useState(500_000);
  const [sponsorReason, setSponsorReason] = useState('Bolsa PET / Grupo de Pesquisa Acadêmica');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await superadminApi.getFederationOverview(authToken);
      setData(res);
      setFreeExec(res.settings.freeMonthlyExecutions);
      setCloudExec(res.settings.cloudMonthlyExecutions);
      setTokenLimit(res.settings.monthlyTokenLimit);
      setSyncEnabled(res.settings.syncEnabled);
      setLgpdAnon(res.settings.lgpdAnonymizeUsers);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao carregar rede federada.');
    } finally {
      setLoading(false);
    }
  }, [authToken, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreateInstance(e: React.FormEvent) {
    e.preventDefault();
    if (!instName.trim() || !instOrg.trim() || !instUrl.trim()) return;
    setBusy(true);
    try {
      const res = await superadminApi.createFederatedInstance(authToken, {
        name: instName.trim(),
        organizationName: instOrg.trim(),
        baseUrl: instUrl.trim(),
        syncMode: instSyncMode,
      });
      setIssuedToken(res.federationToken);
      setInstName('');
      setInstOrg('');
      setInstUrl('');
      toast.success('Instância Self-Hosted registrada e token emitido (copie agora).');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao registrar instância.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke(instanceId: string) {
    setBusy(true);
    try {
      await superadminApi.revokeFederatedInstance(
        authToken,
        instanceId,
        'Revogação administrativa preventiva pelo Hub Central.',
      );
      toast.info('Token revogado e sincronização suspensa.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao revogar token.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSavePlans(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await superadminApi.updateCloudPlans(authToken, {
        freeMonthlyExecutions: freeExec,
        cloudMonthlyExecutions: cloudExec,
        monthlyTokenLimit: tokenLimit,
        syncEnabled,
        lgpdAnonymizeUsers: lgpdAnon,
      });
      toast.success('Limites de Planos Cloud e política LGPD atualizados.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar planos.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAssignSponsored(e: React.FormEvent) {
    e.preventDefault();
    if (!sponsorEmail.trim()) return;
    setBusy(true);
    try {
      await superadminApi.assignSponsoredQuota(authToken, {
        email: sponsorEmail.trim(),
        cloudPlanActive: true,
        cloudMonthlyQuota: sponsorQuota,
        reason: sponsorReason.trim(),
      });
      setSponsorEmail('');
      toast.success('Cota patrocinada atribuída ao grupo de pesquisa / usuário.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atribuir cota patrocinada.');
    } finally {
      setBusy(false);
    }
  }

  if (loading && !data) {
    return (
      <Card style={cardStyle}>
        <p className="em-muted">Carregando rede federada e planos Cloud...</p>
      </Card>
    );
  }
  if (!data) return null;

  return (
    <div className="em-stack" style={{ gap: '1.25rem' }}>
      <InfoNoticeBanner noticeId="opencore-lgpd-sovereignty" />
      {/* Instâncias Self-Hosted Conectadas (Opt-in LGPD) */}
      <Card style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem' }}>
          <Globe size={16} color="#0B2E59" />
          <h3 style={{ margin: 0, fontSize: '1rem', color: '#0B2E59' }}>
            Instâncias Self-Hosted Conectadas (Opt-in LGPD)
          </h3>
        </div>
        <p className="em-muted" style={{ fontSize: '0.82rem', margin: '0 0 0.85rem' }}>
          O Hub Central nunca acessa dados privados de alunos, turmas ou chaves internas das instâncias remotas — apenas leitura ou metadados públicos opt-in.
        </p>

        {issuedToken && (
          <div style={{ padding: '0.75rem', background: '#FAF9F6', border: '1px solid #0B2E59', borderRadius: '6px', marginBottom: '0.85rem' }}>
            <strong style={{ fontSize: '0.82rem', color: '#0B2E59' }}>Token de Federação Emitido (exibido apenas uma vez):</strong>
            <div style={{ ...monoStyle, fontSize: '0.82rem', marginTop: '0.3rem', wordBreak: 'break-all' }}>{issuedToken}</div>
          </div>
        )}

        <form onSubmit={(e) => void handleCreateInstance(e)} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
          <input className="em-input" placeholder="Nome da instância" value={instName} onChange={(e) => setInstName(e.target.value)} style={{ flex: 1, minWidth: '160px' }} />
          <input className="em-input" placeholder="Organização / IES" value={instOrg} onChange={(e) => setInstOrg(e.target.value)} style={{ flex: 1, minWidth: '160px' }} />
          <input className="em-input" placeholder="https://ementaris.ies.edu.br" value={instUrl} onChange={(e) => setInstUrl(e.target.value)} style={{ flex: 1, minWidth: '180px' }} />
          <select className="em-input" value={instSyncMode} onChange={(e) => setInstSyncMode(e.target.value as 'READ_ONLY' | 'PUBLIC_METADATA')}>
            <option value="READ_ONLY">Somente Leitura</option>
            <option value="PUBLIC_METADATA">Metadados Públicos</option>
          </select>
          <Button type="submit" size="sm" disabled={busy}>
            <Plus size={14} /> Registrar Instância
          </Button>
        </form>

        {data.instances.length === 0 ? (
          <p className="em-muted" style={{ fontSize: '0.84rem', margin: 0 }}>
            Nenhuma instância Self-Hosted federada registrada ainda.
          </p>
        ) : (
          <div className="em-stack" style={{ gap: '0.55rem' }}>
            {data.instances.map((inst) => (
              <div
                key={inst.id}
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
                  <strong>{inst.name}</strong> ({inst.organizationName}){' '}
                  <Badge tone={inst.status === 'ACTIVE' ? 'ok' : 'error'}>{inst.status}</Badge>{' '}
                  <Badge tone="neutral">{inst.syncMode}</Badge>
                  <div className="em-muted" style={{ ...monoStyle, fontSize: '0.74rem', marginTop: '0.2rem' }}>
                    {inst.baseUrl} · v{inst.platformVersion} · Unidades: {inst.sharedUnitsCount} · Heartbeat:{' '}
                    {inst.lastHeartbeatAt ? new Date(inst.lastHeartbeatAt).toLocaleString('pt-BR') : 'n/a'}
                  </div>
                </div>
                {inst.status === 'ACTIVE' && (
                  <Button variant="secondary" size="sm" disabled={busy} onClick={() => void handleRevoke(inst.id)}>
                    <ShieldOff size={13} /> Revogar Token / Suspender Sync
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Planos Cloud & Cotas Patrocinadas */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
        <Card style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.75rem' }}>
            <Cloud size={16} color="#0B2E59" />
            <h3 style={{ margin: 0, fontSize: '0.96rem', color: '#0B2E59' }}>
              Planos Cloud &amp; Limites de Execução
            </h3>
          </div>
          <form onSubmit={(e) => void handleSavePlans(e)} className="em-stack" style={{ gap: '0.65rem' }}>
            <label style={{ fontSize: '0.8rem' }}>
              Execuções/mês (Plano Gratuito)
              <input className="em-input" type="number" value={freeExec} onChange={(e) => setFreeExec(Number(e.target.value))} />
            </label>
            <label style={{ fontSize: '0.8rem' }}>
              Execuções/mês (Plano Cloud Gerenciado)
              <input className="em-input" type="number" value={cloudExec} onChange={(e) => setCloudExec(Number(e.target.value))} />
            </label>
            <label style={{ fontSize: '0.8rem' }}>
              Teto Mensal Global de Tokens
              <input className="em-input" type="number" value={tokenLimit} onChange={(e) => setTokenLimit(Number(e.target.value))} />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem' }}>
              <input type="checkbox" checked={syncEnabled} onChange={(e) => setSyncEnabled(e.target.checked)} />
              Habilitar sincronização federada opt-in
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem' }}>
              <input type="checkbox" checked={lgpdAnon} onChange={(e) => setLgpdAnon(e.target.checked)} />
              Anonimizar metadados de usuários (LGPD estrita)
            </label>
            <div>
              <Button type="submit" size="sm" disabled={busy}>Salvar Política Cloud &amp; LGPD</Button>
            </div>
          </form>
        </Card>

        <Card style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.75rem' }}>
            <Sparkles size={16} color="#0B2E59" />
            <h3 style={{ margin: 0, fontSize: '0.96rem', color: '#0B2E59' }}>
              Cotas Patrocinadas (PET / Grupos de Pesquisa)
            </h3>
          </div>
          <form onSubmit={(e) => void handleAssignSponsored(e)} className="em-stack" style={{ gap: '0.6rem', marginBottom: '0.85rem' }}>
            <input className="em-input" type="email" placeholder="E-mail do coordenador / bolsista" value={sponsorEmail} onChange={(e) => setSponsorEmail(e.target.value)} />
            <input className="em-input" type="number" placeholder="Cota mensal de tokens" value={sponsorQuota} onChange={(e) => setSponsorQuota(Number(e.target.value))} />
            <input className="em-input" placeholder="Motivo / programa (ex: PET Computação)" value={sponsorReason} onChange={(e) => setSponsorReason(e.target.value)} />
            <div>
              <Button type="submit" size="sm" disabled={busy}>Atribuir Cota Patrocinada</Button>
            </div>
          </form>

          <div style={{ maxHeight: '190px', overflowY: 'auto', display: 'grid', gap: '0.4rem' }}>
            {data.sponsoredUsers.map((u) => (
              <div key={u.id} style={{ padding: '0.5rem 0.65rem', background: '#FAF9F6', border: '1px solid #E5E3DC', borderRadius: '6px', fontSize: '0.78rem' }}>
                <strong>{u.fullName}</strong> ({u.email}) · <span style={monoStyle}>{u.cloudMonthlyQuota.toLocaleString('pt-BR')} tokens/mês</span>
                {u.sponsoredQuotaReason && <div className="em-muted">{u.sponsoredQuotaReason}</div>}
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
