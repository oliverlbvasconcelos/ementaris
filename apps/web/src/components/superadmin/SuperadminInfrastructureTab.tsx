import { useCallback, useEffect, useState } from 'react';
import { Cpu, Download, FileText, Search, Server } from 'lucide-react';
import type { Locale, SuperadminInfrastructureResponse } from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { InstanceMailSettingsSection } from '../InstanceMailSettingsSection';
import { useToast } from '../ui/ToastProvider';
import { superadminApi } from '../../services/api';

interface Props {
  authToken: string;
  locale: Locale;
  adminEmail: string;
}

const cardStyle = { background: '#FFFFFF', border: '1px solid #E5E3DC', borderRadius: '8px' };
const monoStyle = { fontFamily: '"IBM Plex Mono", monospace' };

export function SuperadminInfrastructureTab({ authToken, locale, adminEmail }: Props) {
  const toast = useToast();
  const [data, setData] = useState<SuperadminInfrastructureResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingLimits, setSavingLimits] = useState(false);

  // AI Limits & Encrypted Institutional AI Key (AES-256-GCM)
  const [dailyLimitUsd, setDailyLimitUsd] = useState(25);
  const [monthlyTokenLimit, setMonthlyTokenLimit] = useState(1_000_000);
  const [synthesisModel, setSynthesisModel] = useState('editorial-engine-v2');
  const [mracModel, setMracModel] = useState('mrac-evaluator-v1');
  const [aiApiUrl, setAiApiUrl] = useState('');
  const [aiModel, setAiModel] = useState('');
  const [aiApiKeyInput, setAiApiKeyInput] = useState('');

  // Audit Filters
  const [actorFilter, setActorFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await superadminApi.getInfrastructureOverview(authToken, {
        actor: actorFilter.trim() || undefined,
        action: actionFilter.trim() || undefined,
        targetType: entityFilter.trim() || undefined,
      });
      setData(res);
      setDailyLimitUsd(res.aiLimits.dailyCostLimitUsd);
      setMonthlyTokenLimit(res.aiLimits.monthlyTokenLimit);
      setSynthesisModel(res.aiLimits.defaultSynthesisModel);
      setMracModel(res.aiLimits.defaultMracModel);
      setAiApiUrl(res.aiLimits.aiApiUrl ?? '');
      setAiModel(res.aiLimits.aiModel ?? '');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao carregar infraestrutura e auditoria.');
    } finally {
      setLoading(false);
    }
  }, [authToken, actorFilter, actionFilter, entityFilter, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSaveAiLimits(e: React.FormEvent) {
    e.preventDefault();
    setSavingLimits(true);
    try {
      await superadminApi.updateAiLimits(authToken, {
        dailyCostLimitUsd: dailyLimitUsd,
        monthlyTokenLimit,
        defaultSynthesisModel: synthesisModel,
        defaultMracModel: mracModel,
        aiApiUrl: aiApiUrl.trim() || undefined,
        aiModel: aiModel.trim() || undefined,
        ...(aiApiKeyInput.trim().length > 0 ? { aiApiKey: aiApiKeyInput.trim() } : {}),
      });
      setAiApiKeyInput('');
      toast.success('Limites globais de IA e chave criptografada (AES-256-GCM) atualizados.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar limites de IA.');
    } finally {
      setSavingLimits(false);
    }
  }

  function handleExportJson() {
    if (!data) return;
    const blob = new Blob([JSON.stringify(data.auditLogs, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ementaris-superadmin-audit.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleExportCsv() {
    try {
      const blob = await superadminApi.downloadAuditCsv(authToken, {
        actor: actorFilter.trim() || undefined,
        action: actionFilter.trim() || undefined,
        targetType: entityFilter.trim() || undefined,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ementaris-superadmin-audit.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao exportar CSV de auditoria');
    }
  }

  return (
    <div className="em-stack" style={{ gap: '1.25rem' }}>
      {/* E-mail Transacional integrado (Resend / SMTP / Console / Disabled + MAIL_LOCK_ENV) */}
      <Card style={cardStyle}>
        <InstanceMailSettingsSection locale={locale} authToken={authToken} adminEmail={adminEmail} />
      </Card>

      {/* Limites Globais de IA & Circuit Breaker */}
      <Card style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
          <Cpu size={16} color="#0B2E59" />
          <h3 style={{ margin: 0, fontSize: '1rem', color: '#0B2E59' }}>
            Limites Globais de IA &amp; Circuit Breaker de Fatura
          </h3>
        </div>
        <form onSubmit={(e) => void handleSaveAiLimits(e)} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.75rem', alignItems: 'end' }}>
          <label style={{ fontSize: '0.8rem' }}>
            Teto Diário Global (USD)
            <input className="em-input" type="number" step="0.5" min="0" value={dailyLimitUsd} onChange={(e) => setDailyLimitUsd(Number(e.target.value))} />
          </label>
          <label style={{ fontSize: '0.8rem' }}>
            Teto Mensal de Tokens
            <input className="em-input" type="number" step="10000" min="10000" value={monthlyTokenLimit} onChange={(e) => setMonthlyTokenLimit(Number(e.target.value))} />
          </label>
          <label style={{ fontSize: '0.8rem' }}>
            Modelo Padrão de Síntese
            <input className="em-input" value={synthesisModel} onChange={(e) => setSynthesisModel(e.target.value)} style={monoStyle} />
          </label>
          <label style={{ fontSize: '0.8rem' }}>
            Modelo Padrão MRAC
            <input className="em-input" value={mracModel} onChange={(e) => setMracModel(e.target.value)} style={monoStyle} />
          </label>
          <label style={{ fontSize: '0.8rem' }}>
            Endpoint API LLM (OpenAI / Gemini)
            <input className="em-input" placeholder="https://api.openai.com/v1/chat/completions" value={aiApiUrl} onChange={(e) => setAiApiUrl(e.target.value)} style={monoStyle} />
          </label>
          <label style={{ fontSize: '0.8rem' }}>
            Modelo LLM Ativo
            <input className="em-input" placeholder="gpt-4o-mini / gemini-2.0-flash" value={aiModel} onChange={(e) => setAiModel(e.target.value)} style={monoStyle} />
          </label>
          <label style={{ fontSize: '0.8rem' }}>
            Chave API de IA (AES-256-GCM){' '}
            {data?.aiLimits.hasAiApiKey && (
              <span style={{ color: '#2A594B', fontWeight: 600 }}>
                ({data.aiLimits.aiKeyOrigin === 'database' ? 'Banco' : 'Env'} · {data.aiLimits.aiApiKeyHint})
              </span>
            )}
            <input
              className="em-input"
              type="password"
              autoComplete="new-password"
              placeholder={data?.aiLimits.hasAiApiKey ? 'Deixe vazio para manter a chave atual' : 'Cole a API Key (criptografada em AES-256-GCM)'}
              value={aiApiKeyInput}
              onChange={(e) => setAiApiKeyInput(e.target.value)}
              style={monoStyle}
            />
          </label>
          <div>
            <Button type="submit" size="sm" disabled={savingLimits}>
              Salvar Circuit Breaker, Modelos &amp; Chave IA
            </Button>
          </div>
        </form>
      </Card>

      {/* Trilha de Auditoria Completa (audit_logs) */}
      <Card style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem', marginBottom: '0.85rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <FileText size={16} color="#0B2E59" />
            <h3 style={{ margin: 0, fontSize: '1rem', color: '#0B2E59' }}>
              Trilha de Auditoria Imutável (`audit_logs`)
            </h3>
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button variant="secondary" size="sm" onClick={handleExportJson}>
              <Download size={13} /> Exportar JSON
            </Button>
            <Button variant="secondary" size="sm" onClick={handleExportCsv}>
              <Download size={13} /> Exportar CSV
            </Button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginBottom: '0.85rem' }}>
          <input className="em-input" placeholder="Ator (nome ou e-mail)" value={actorFilter} onChange={(e) => setActorFilter(e.target.value)} style={{ width: '200px' }} />
          <input className="em-input" placeholder="Ação (ex: ADMIN_)" value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} style={{ width: '200px' }} />
          <input className="em-input" placeholder="Entidade (ex: User)" value={entityFilter} onChange={(e) => setEntityFilter(e.target.value)} style={{ width: '170px' }} />
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            <Search size={13} /> Filtrar
          </Button>
        </div>

        {loading && !data ? (
          <p className="em-muted">Carregando trilha de auditoria...</p>
        ) : (
          <div style={{ overflowX: 'auto', maxHeight: '340px', overflowY: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #E5E3DC', textAlign: 'left' }}>
                  <th style={{ padding: '0.4rem 0.35rem' }}>Data/Hora</th>
                  <th style={{ padding: '0.4rem 0.35rem' }}>Ator</th>
                  <th style={{ padding: '0.4rem 0.35rem' }}>Ação</th>
                  <th style={{ padding: '0.4rem 0.35rem' }}>Entidade / ID</th>
                  <th style={{ padding: '0.4rem 0.35rem' }}>IP</th>
                </tr>
              </thead>
              <tbody>
                {(data?.auditLogs ?? []).map((log) => (
                  <tr key={log.id} style={{ borderBottom: '1px solid #F1EFEA' }}>
                    <td style={{ padding: '0.4rem 0.35rem', ...monoStyle, whiteSpace: 'nowrap' }}>
                      {new Date(log.createdAt).toLocaleString('pt-BR')}
                    </td>
                    <td style={{ padding: '0.4rem 0.35rem' }}>
                      <strong>{log.actorName}</strong>
                      {log.actorEmail && <div className="em-muted" style={{ fontSize: '0.7rem' }}>{log.actorEmail}</div>}
                    </td>
                    <td style={{ padding: '0.4rem 0.35rem', ...monoStyle }}>{log.action}</td>
                    <td style={{ padding: '0.4rem 0.35rem', ...monoStyle }}>
                      {log.targetType} · {log.targetId.slice(0, 12)}
                    </td>
                    <td style={{ padding: '0.4rem 0.35rem', ...monoStyle }}>{log.ipAddress || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Logs de Integração (integration_logs) */}
      <Card style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.75rem' }}>
          <Server size={16} color="#0B2E59" />
          <h3 style={{ margin: 0, fontSize: '1rem', color: '#0B2E59' }}>
            Logs de Integrações, E-mail &amp; Conectores (`integration_logs`)
          </h3>
        </div>
        <div style={{ overflowX: 'auto', maxHeight: '260px', overflowY: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #E5E3DC', textAlign: 'left' }}>
                <th style={{ padding: '0.4rem 0.35rem' }}>Data</th>
                <th style={{ padding: '0.4rem 0.35rem' }}>Origem</th>
                <th style={{ padding: '0.4rem 0.35rem' }}>Operação / Query</th>
                <th style={{ padding: '0.4rem 0.35rem' }}>Status</th>
                <th style={{ padding: '0.4rem 0.35rem', textAlign: 'right' }}>Latência</th>
              </tr>
            </thead>
            <tbody>
              {(data?.integrationLogs ?? []).map((log) => (
                <tr key={log.id} style={{ borderBottom: '1px solid #F1EFEA' }}>
                  <td style={{ padding: '0.4rem 0.35rem', ...monoStyle, whiteSpace: 'nowrap' }}>
                    {new Date(log.createdAt).toLocaleString('pt-BR')}
                  </td>
                  <td style={{ padding: '0.4rem 0.35rem' }}>{log.sourceName}</td>
                  <td style={{ padding: '0.4rem 0.35rem', ...monoStyle }}>{log.query}</td>
                  <td style={{ padding: '0.4rem 0.35rem' }}>
                    <Badge tone={log.status === 'ok' || log.status === 'sent' ? 'ok' : log.status === 'simulated_demo' ? 'info' : 'error'}>
                      {log.status}
                    </Badge>
                  </td>
                  <td style={{ padding: '0.4rem 0.35rem', textAlign: 'right', ...monoStyle }}>
                    {log.durationMs}ms
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
