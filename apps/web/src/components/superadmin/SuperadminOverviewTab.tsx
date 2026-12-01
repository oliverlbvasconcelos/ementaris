import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Award,
  Building2,
  Cpu,
  Database,
  DollarSign,
  FileCheck2,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import type { SuperadminOverviewResponse } from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { useToast } from '../ui/ToastProvider';
import { superadminApi } from '../../services/api';

interface Props {
  authToken: string;
}

const cardStyle = {
  background: '#FFFFFF',
  border: '1px solid #E5E3DC',
  borderRadius: '8px',
};

const monoStyle = { fontFamily: '"IBM Plex Mono", monospace' };

export function SuperadminOverviewTab({ authToken }: Props) {
  const toast = useToast();
  const [days, setDays] = useState<7 | 30>(30);
  const [data, setData] = useState<SuperadminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await superadminApi.getOverview(authToken, days);
      setData(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao carregar visão geral.');
    } finally {
      setLoading(false);
    }
  }, [authToken, days, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) {
    return (
      <Card style={cardStyle}>
        <p className="em-muted">Carregando telemetria em tempo real do PostgreSQL...</p>
      </Card>
    );
  }

  if (!data) return null;

  const { kpis, financialHealth, operationalHealth } = data;
  const totalUsers = Object.values(kpis.usersByJourney).reduce((a, b) => a + b, 0);

  return (
    <div className="em-stack" style={{ gap: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.15rem', color: '#0B2E59' }}>
            Visão Geral &amp; Observabilidade da Plataforma
          </h2>
          <p className="em-muted" style={{ margin: '0.2rem 0 0', fontSize: '0.875rem' }}>
            Métricas reais do banco PostgreSQL, saúde financeira de IA, filas de background e conectores externos.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <Button
            variant={days === 7 ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setDays(7)}
          >
            Últimos 7d
          </Button>
          <Button
            variant={days === 30 ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setDays(30)}
          >
            Últimos 30d
          </Button>
          <Button variant="ghost" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={14} /> Atualizar
          </Button>
        </div>
      </div>

      {/* KPIs Principais */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.85rem' }}>
        <Card style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="em-muted" style={{ fontSize: '0.78rem', textTransform: 'uppercase' }}>Unidades Publicadas / Rascunhos</span>
            <FileCheck2 size={16} color="#0B2E59" />
          </div>
          <div style={{ ...monoStyle, fontSize: '1.6rem', fontWeight: 700, color: '#0B2E59', marginTop: '0.4rem' }}>
            {kpis.publishedUnits} <span style={{ fontSize: '0.95rem', color: '#64748b' }}>/ {kpis.draftUnits}</span>
          </div>
          <div className="em-muted" style={{ fontSize: '0.76rem', marginTop: '0.25rem' }}>
            Rejeitadas: {kpis.rejectedUnits} · Suspensas: {kpis.suspendedUnits}
          </div>
        </Card>

        <Card style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="em-muted" style={{ fontSize: '0.78rem', textTransform: 'uppercase' }}>Motores Editoriais Ativos</span>
            <Cpu size={16} color="#0B2E59" />
          </div>
          <div style={{ ...monoStyle, fontSize: '1.6rem', fontWeight: 700, color: '#0B2E59', marginTop: '0.4rem' }}>
            {kpis.engines.total}
          </div>
          <div className="em-muted" style={{ fontSize: '0.76rem', marginTop: '0.25rem' }}>
            Hub: {kpis.engines.officialHub} · Comunidade: {kpis.engines.community} · Federados: {kpis.engines.selfHostedFederated}
          </div>
        </Card>

        <Card style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="em-muted" style={{ fontSize: '0.78rem', textTransform: 'uppercase' }}>Usuários por Jornada</span>
            <Users size={16} color="#0B2E59" />
          </div>
          <div style={{ ...monoStyle, fontSize: '1.6rem', fontWeight: 700, color: '#0B2E59', marginTop: '0.4rem' }}>
            {totalUsers}
          </div>
          <div className="em-muted" style={{ fontSize: '0.74rem', marginTop: '0.25rem' }}>
            Autodid.: {kpis.usersByJourney.SELF_LEARNER ?? 0} · Estud.: {kpis.usersByJourney.STUDENT ?? 0} · Doc.: {kpis.usersByJourney.FACULTY ?? 0} · Colab.: {kpis.usersByJourney.COLLABORATOR ?? 0} · Admins IES: {kpis.usersByJourney.UNIVERSITY_ADMIN ?? 0}
          </div>
        </Card>

        <Card style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="em-muted" style={{ fontSize: '0.78rem', textTransform: 'uppercase' }}>IES &amp; Cursos (MEC/INEP)</span>
            <Building2 size={16} color="#0B2E59" />
          </div>
          <div style={{ ...monoStyle, fontSize: '1.6rem', fontWeight: 700, color: '#0B2E59', marginTop: '0.4rem' }}>
            {kpis.organizationsCount} <span style={{ fontSize: '0.95rem', color: '#64748b' }}>IES · {kpis.programsCount} cursos</span>
          </div>
          <div className="em-muted" style={{ fontSize: '0.75rem', marginTop: '0.25rem' }}>
            Último sync MEC: {kpis.lastMecSyncAt ? new Date(kpis.lastMecSyncAt).toLocaleString('pt-BR') : 'Ainda não sincronizado'}
          </div>
        </Card>

        <Card style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="em-muted" style={{ fontSize: '0.78rem', textTransform: 'uppercase' }}>Horas Complementares</span>
            <Award size={16} color="#0B2E59" />
          </div>
          <div style={{ ...monoStyle, fontSize: '1.6rem', fontWeight: 700, color: '#0B2E59', marginTop: '0.4rem' }}>
            {kpis.complementaryHoursIssued.toFixed(1)}h
          </div>
          <div className="em-muted" style={{ fontSize: '0.76rem', marginTop: '0.25rem' }}>
            Fórmula auditável: {kpis.publishedUnits} unidades × 0,5h
          </div>
        </Card>
      </div>

      {/* Saúde Financeira e MRAC */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
        <Card style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
            <DollarSign size={16} color="#0B2E59" />
            <h3 style={{ margin: 0, fontSize: '0.98rem', color: '#0B2E59' }}>
              Consumo de Tokens &amp; Custo Estimado ({days}d)
            </h3>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.9rem' }}>
            <div style={{ padding: '0.65rem', background: '#FAF9F6', border: '1px solid #E5E3DC', borderRadius: '6px' }}>
              <div className="em-muted" style={{ fontSize: '0.72rem' }}>TOKENS INPUT / OUTPUT</div>
              <div style={{ ...monoStyle, fontWeight: 700, fontSize: '0.95rem' }}>
                {financialHealth.inputTokens.toLocaleString('pt-BR')} / {financialHealth.outputTokens.toLocaleString('pt-BR')}
              </div>
              <div className="em-muted" style={{ fontSize: '0.72rem' }}>
                Total: {financialHealth.totalTokens.toLocaleString('pt-BR')} / {financialHealth.monthlyTokenLimit.toLocaleString('pt-BR')}
              </div>
            </div>
            <div style={{ padding: '0.65rem', background: '#FAF9F6', border: '1px solid #E5E3DC', borderRadius: '6px' }}>
              <div className="em-muted" style={{ fontSize: '0.72rem' }}>CUSTO ESTIMADO (USD)</div>
              <div style={{ ...monoStyle, fontWeight: 700, fontSize: '1.1rem', color: '#0B2E59' }}>
                US$ {financialHealth.estimatedCostUsd.toFixed(4)}
              </div>
              <div className="em-muted" style={{ fontSize: '0.72rem' }}>
                Teto diário (Circuit Breaker): US$ {financialHealth.dailyCostLimitUsd.toFixed(2)}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.6rem 0.75rem', background: '#FAF9F6', border: '1px solid #E5E3DC', borderRadius: '6px', marginBottom: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <ShieldAlert size={15} color="#0B2E59" />
              <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>Taxa de Retenção MRAC</span>
            </div>
            <span style={{ ...monoStyle, fontWeight: 700, color: '#0B2E59' }}>
              {financialHealth.mracRetentionRatePct}% ({financialHealth.mracBlockedCount}/{financialHealth.totalEvaluatedWindow})
            </span>
          </div>

          {financialHealth.byModel.length === 0 ? (
            <p className="em-muted" style={{ fontSize: '0.82rem' }}>Nenhum consumo registrado nesta janela.</p>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #E5E3DC', textAlign: 'left' }}>
                  <th style={{ padding: '0.35rem 0' }}>Modelo</th>
                  <th style={{ padding: '0.35rem 0' }}>Unidades</th>
                  <th style={{ padding: '0.35rem 0' }}>Tokens</th>
                  <th style={{ padding: '0.35rem 0', textAlign: 'right' }}>USD Est.</th>
                </tr>
              </thead>
              <tbody>
                {financialHealth.byModel.map((m) => (
                  <tr key={m.model} style={{ borderBottom: '1px solid #F1EFEA' }}>
                    <td style={{ padding: '0.4rem 0', ...monoStyle }}>{m.model}</td>
                    <td style={{ padding: '0.4rem 0', ...monoStyle }}>{m.unitsGenerated}</td>
                    <td style={{ padding: '0.4rem 0', ...monoStyle }}>{m.totalTokens.toLocaleString('pt-BR')}</td>
                    <td style={{ padding: '0.4rem 0', textAlign: 'right', ...monoStyle }}>
                      US$ {m.estimatedCostUsd.toFixed(4)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        {/* Workers/Filas e Conectores */}
        <Card style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
            <Activity size={16} color="#0B2E59" />
            <h3 style={{ margin: 0, fontSize: '0.98rem', color: '#0B2E59' }}>
              Filas (`background_jobs`) &amp; Saúde dos Conectores
            </h3>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.5rem', marginBottom: '1rem' }}>
            <div style={{ padding: '0.55rem', background: '#FAF9F6', border: '1px solid #E5E3DC', borderRadius: '6px', textAlign: 'center' }}>
              <div className="em-muted" style={{ fontSize: '0.7rem' }}>PENDENTES</div>
              <div style={{ ...monoStyle, fontWeight: 700, fontSize: '1.1rem' }}>{operationalHealth.backgroundJobs.pending}</div>
            </div>
            <div style={{ padding: '0.55rem', background: '#FAF9F6', border: '1px solid #E5E3DC', borderRadius: '6px', textAlign: 'center' }}>
              <div className="em-muted" style={{ fontSize: '0.7rem' }}>EM EXECUÇÃO</div>
              <div style={{ ...monoStyle, fontWeight: 700, fontSize: '1.1rem' }}>{operationalHealth.backgroundJobs.processing}</div>
            </div>
            <div style={{ padding: '0.55rem', background: '#FAF9F6', border: '1px solid #E5E3DC', borderRadius: '6px', textAlign: 'center' }}>
              <div className="em-muted" style={{ fontSize: '0.7rem' }}>CONCLUÍDOS</div>
              <div style={{ ...monoStyle, fontWeight: 700, fontSize: '1.1rem', color: '#166534' }}>{operationalHealth.backgroundJobs.completed}</div>
            </div>
            <div style={{ padding: '0.55rem', background: '#FAF9F6', border: '1px solid #E5E3DC', borderRadius: '6px', textAlign: 'center' }}>
              <div className="em-muted" style={{ fontSize: '0.7rem' }}>FALHAS</div>
              <div style={{ ...monoStyle, fontWeight: 700, fontSize: '1.1rem', color: operationalHealth.backgroundJobs.failed > 0 ? '#991b1b' : '#0B2E59' }}>
                {operationalHealth.backgroundJobs.failed}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.5rem' }}>
            <Database size={14} color="#0B2E59" />
            <strong style={{ fontSize: '0.82rem' }}>Conectores Externos ({operationalHealth.connectors.length})</strong>
          </div>
          <div style={{ maxHeight: '240px', overflowY: 'auto', display: 'grid', gap: '0.4rem' }}>
            {operationalHealth.connectors.map((c) => (
              <div
                key={c.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '0.45rem 0.65rem',
                  background: '#FAF9F6',
                  border: '1px solid #E5E3DC',
                  borderRadius: '6px',
                  fontSize: '0.8rem',
                }}
              >
                <div>
                  <strong>{c.name}</strong>{' '}
                  <span className="em-muted" style={monoStyle}>({c.slug})</span>
                </div>
                <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
                  {c.avgLatencyMs !== null && (
                    <span className="em-muted" style={{ ...monoStyle, fontSize: '0.72rem' }}>
                      {c.avgLatencyMs}ms
                    </span>
                  )}
                  <Badge tone={c.operationalStatus === 'ACTIVE' ? 'ok' : c.operationalStatus === 'DEGRADED' ? 'warning' : 'error'}>
                    {c.operationalStatus}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
