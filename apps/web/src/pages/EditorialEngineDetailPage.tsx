import { useCallback, useEffect, useState } from 'react';
import { InfoNoticeBanner } from '../components/InfoNoticeBanner';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Cpu,
  ExternalLink,
  FileCheck2,
  Info,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  EngineObservabilityResponse,
  KanbanColumnId,
  Locale,
  PautaKanbanItem,
  PautaXRayDetail,
} from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { PageHeader } from '../components/ui/PageHeader';
import { Pagination } from '../components/ui/Pagination';
import { useToast } from '../components/ui/ToastProvider';
import { editorialApi } from '../services/api';

interface EditorialEngineDetailPageProps {
  locale: Locale;
  authToken: string;
  engineId: string;
  onBack: () => void;
  onOpenUnit: (unitId: string) => void;
  onOpenDrafts: () => void;
}

const CADENCE_LABELS: Record<string, string> = {
  WEEKLY: 'Semanal — toda segunda às 06h',
  BIWEEKLY: 'Quinzenal — dias 1 e 15 às 06h',
  MONTHLY: 'Mensal — dia 1 às 06h',
  MANUAL: 'Apenas Manual',
};

const WORKER_NAMES: Record<number, string> = {
  1: 'Worker 1/4: Coleta Externa & Paginação',
  2: 'Worker 2/4: Verificação de Metadados & Dedup',
  3: 'Worker 3/4: Avaliação MRAC',
  4: 'Worker 4/4: Síntese da Unidade',
};

const monoStyle = { fontFamily: '"IBM Plex Mono", monospace' };

export function EditorialEngineDetailPage({
  authToken,
  engineId,
  onBack,
  onOpenUnit,
  onOpenDrafts,
}: EditorialEngineDetailPageProps) {
  const toast = useToast();
  const [data, setData] = useState<EngineObservabilityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [collecting, setCollecting] = useState(false);
  const [manualTopic, setManualTopic] = useState('');
  const [pollingEnabled, setPollingEnabled] = useState(true);

  // Column-level pagination state (10 per page)
  const [columnPages, setColumnPages] = useState<Record<KanbanColumnId, number>>({
    collected: 1,
    verified: 1,
    mracScored: 1,
    synthesizing: 1,
    draftReady: 1,
  });
  const [columnItems, setColumnItems] = useState<Record<KanbanColumnId, PautaKanbanItem[]>>({
    collected: [],
    verified: [],
    mracScored: [],
    synthesizing: [],
    draftReady: [],
  });
  const [loadingColumns, setLoadingColumns] = useState<Record<KanbanColumnId, boolean>>({
    collected: false,
    verified: false,
    mracScored: false,
    synthesizing: false,
    draftReady: false,
  });

  // Elapsed timer for active run
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // X-Ray Drawer state
  const [selectedPautaId, setSelectedPautaId] = useState<string | null>(null);
  const [xray, setXray] = useState<PautaXRayDetail | null>(null);
  const [loadingXray, setLoadingXray] = useState(false);

  const loadObservability = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await editorialApi.getEngineObservability(authToken, engineId);
        setData(res);
        // Sync column items for page 1 from the main observability response
        setColumnItems((prev) => ({
          collected: columnPages.collected === 1 ? res.kanban.collected : prev.collected,
          verified: columnPages.verified === 1 ? res.kanban.verified : prev.verified,
          mracScored: columnPages.mracScored === 1 ? res.kanban.mracScored : prev.mracScored,
          synthesizing: columnPages.synthesizing === 1 ? res.kanban.synthesizing : prev.synthesizing,
          draftReady: columnPages.draftReady === 1 ? res.kanban.draftReady : prev.draftReady,
        }));
      } catch (err) {
        if (!silent) {
          toast.error(err instanceof Error ? err.message : 'Erro ao carregar observabilidade do motor.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [authToken, engineId, columnPages, toast],
  );

  useEffect(() => {
    void loadObservability(false);
  }, [loadObservability]);

  // Is an execution actively running?
  const isRunning =
    data?.activeRun?.status === 'running' ||
    data?.engine.status === 'RUNNING' ||
    data?.engine.status === 'RUNNING_INITIAL_TEST';

  // Dynamic Polling: 3s while activeRun is running, 15s when idle
  useEffect(() => {
    if (!pollingEnabled) return;
    const intervalMs = isRunning ? 3000 : 15000;
    const timer = window.setInterval(() => {
      void loadObservability(true);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [pollingEnabled, isRunning, loadObservability]);

  // Elapsed timer tick
  useEffect(() => {
    if (!isRunning || !data?.activeRun?.startedAt) {
      setElapsedSeconds(0);
      return;
    }
    const startMs = new Date(data.activeRun.startedAt).getTime();
    const updateElapsed = () => {
      const now = Date.now();
      setElapsedSeconds(Math.max(0, Math.floor((now - startMs) / 1000)));
    };
    updateElapsed();
    const timer = setInterval(updateElapsed, 1000);
    return () => clearInterval(timer);
  }, [isRunning, data?.activeRun?.startedAt]);

  const loadColumnPage = useCallback(
    async (colId: KanbanColumnId, page: number) => {
      setLoadingColumns((prev) => ({ ...prev, [colId]: true }));
      try {
        const res = await editorialApi.listEnginePautas(authToken, engineId, {
          stage: colId,
          page,
          limit: 10,
        });
        setColumnItems((prev) => ({ ...prev, [colId]: res.items }));
        setColumnPages((prev) => ({ ...prev, [colId]: page }));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Erro ao paginar coluna.');
      } finally {
        setLoadingColumns((prev) => ({ ...prev, [colId]: false }));
      }
    },
    [authToken, engineId, toast],
  );

  async function handleManualCollect() {
    setCollecting(true);
    try {
      const res = await editorialApi.triggerEngineCollection(authToken, engineId, {
        topic: manualTopic.trim() || undefined,
        maxPautas: 5,
      });
      if (res.queued) {
        toast.info(
          'Execução do Motor iniciada! Os 4 Workers estão executando a coleta externa.',
        );
      } else {
        toast.success(
          `Coleta concluída: ${res.collectedCount ?? 0} coletadas, ${res.approvedCount ?? 0} aprovadas na MRAC, ${res.draftsCreated ?? 0} rascunhos criados!`,
        );
      }
      setManualTopic('');
      await loadObservability(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao disparar coleta manual.');
    } finally {
      setCollecting(false);
    }
  }

  async function handleTogglePause() {
    if (!data) return;
    const next = data.engine.status === 'PAUSED' ? 'ACTIVE' : 'PAUSED';
    try {
      await editorialApi.toggleEngineStatus(authToken, engineId, next);
      toast.success(next === 'PAUSED' ? 'Motor pausado.' : 'Motor reativado!');
      await loadObservability(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao alterar status.');
    }
  }

  useEffect(() => {
    if (!selectedPautaId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedPautaId(null);
        setXray(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedPautaId]);

  async function openPautaXRay(pautaId: string) {
    setSelectedPautaId(pautaId);
    setLoadingXray(true);
    setXray(null);
    try {
      const detail = await editorialApi.getPautaXRay(authToken, engineId, pautaId);
      setXray(detail);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao carregar Raio-X da pauta.');
      setSelectedPautaId(null);
    } finally {
      setLoadingXray(false);
    }
  }

  if (loading && !data) {
    return (
      <Card padding="lg">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <Loader2 size={18} className="em-spin" />
          <p className="em-muted" style={{ margin: 0 }}>
            Carregando painel de observabilidade ao vivo e Kanban do Motor...
          </p>
        </div>
      </Card>
    );
  }

  if (!data) {
    return (
      <Card padding="lg">
        <p className="em-muted">Motor Editorial não encontrado.</p>
        <Button variant="secondary" size="sm" onClick={onBack}>
          <ArrowLeft size={14} /> Voltar ao Estúdio
        </Button>
      </Card>
    );
  }

  const { engine, kpis, columnTotals, activeRun, lastRun } = data;

  const currentRun = activeRun ?? lastRun;

  const columns: Array<{
    id: KanbanColumnId;
    title: string;
    worker: string;
    accent: string;
  }> = [
    {
      id: 'collected',
      title: '1. Coletadas',
      worker: 'Worker 1: Collector',
      accent: '#64748B',
    },
    {
      id: 'verified',
      title: '2. Verificadas & Dedup',
      worker: 'Worker 2: Verifier',
      accent: '#0284C7',
    },
    {
      id: 'mracScored',
      title: '3. Avaliadas na MRAC',
      worker: 'Worker 3: MRAC Scorer',
      accent: '#D97706',
    },
    {
      id: 'synthesizing',
      title: '4. Sintetizando Unidade',
      worker: 'Worker 4: Synthesizer',
      accent: '#7C3AED',
    },
    {
      id: 'draftReady',
      title: '5. Rascunho Pronto',
      worker: 'Fila Pública de Curadoria',
      accent: '#059669',
    },
  ];

  const formatElapsed = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m > 0 ? `${m}m ` : ''}${s}s`;
  };

  return (
    <div className="em-stack" style={{ gap: '1.25rem' }}>
      <InfoNoticeBanner noticeId="economic-sustainability-engines" />
      <PageHeader
        eyebrow={`Observabilidade do Motor · ${engine.areaSlug}`}
        title={engine.name}
        description={engine.description}
        actions={
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <Button variant="secondary" size="sm" onClick={onBack}>
              <ArrowLeft size={14} /> Estúdio
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void handleTogglePause()}>
              {engine.status === 'PAUSED' ? (
                <>
                  <Play size={14} /> Reativar
                </>
              ) : (
                <>
                  <Pause size={14} /> Pausar
                </>
              )}
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={collecting || isRunning}
              onClick={() => void handleManualCollect()}
            >
              {collecting || isRunning ? (
                <>
                  <Loader2 size={14} className="em-spin" /> Coletando fontes...
                </>
              ) : (
                <>
                  <Sparkles size={14} /> Executar Coleta Manual
                </>
              )}
            </Button>
          </div>
        }
      />

      {/* A. Indicador de Atividade em Tempo Real & Cabeçalho de Status */}
      <Card padding="md">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.85rem',
            }}
          >
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center', fontSize: '0.84rem' }}>
              {isRunning ? (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    padding: '0.3rem 0.65rem',
                    borderRadius: '20px',
                    background: 'rgba(5, 150, 105, 0.12)',
                    border: '1px solid rgba(5, 150, 105, 0.4)',
                    color: '#047857',
                    fontWeight: 700,
                  }}
                >
                  <span
                    style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      background: '#10B981',
                      boxShadow: '0 0 0 0 rgba(16, 185, 129, 0.7)',
                      animation: 'em-pulse 1.5s infinite',
                    }}
                  />
                  Motor Ativo — Executando {WORKER_NAMES[activeRun?.currentWorker ?? 1] ?? 'Workers'}
                </div>
              ) : engine.status === 'PAUSED' ? (
                <Badge tone="warning">Pausado</Badge>
              ) : (
                <Badge tone="green">Ativo (Aguardando próxima cadência)</Badge>
              )}

              <span>
                <strong>Cadência:</strong> {CADENCE_LABELS[engine.cadence ?? 'WEEKLY'] ?? engine.cadence}
              </span>

              <span>
                <Clock size={13} style={{ verticalAlign: 'middle', marginRight: '0.2rem' }} />
                <strong>Próxima execução:</strong>{' '}
                <span style={monoStyle}>
                  {engine.nextRunAt ? new Date(engine.nextRunAt).toLocaleString('pt-BR') : 'Manual'}
                </span>
              </span>

              {engine.termsVersion && (
                <Badge tone="neutral">
                  <ShieldCheck size={12} /> Termos {engine.termsVersion}
                </Badge>
              )}
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                className="em-input"
                placeholder="Tópico opcional para coleta manual..."
                value={manualTopic}
                onChange={(e) => setManualTopic(e.target.value)}
                disabled={isRunning || collecting}
                style={{ width: '240px', fontSize: '0.82rem' }}
              />
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setPollingEnabled((v) => !v)}
                title={pollingEnabled ? 'Atualização ao vivo ativada' : 'Polling pausado'}
              >
                <RefreshCw size={13} className={isRunning ? 'em-spin' : undefined} />{' '}
                {pollingEnabled ? (isRunning ? 'Ao vivo (3s)' : 'Ao vivo (15s)') : 'Polling pausado'}
              </Button>
            </div>
          </div>

          {/* Barra de Progresso Real da Execução Atual / Última Execução */}
          {currentRun && (
            <div
              style={{
                marginTop: '0.35rem',
                padding: '0.75rem 1rem',
                borderRadius: '8px',
                background: isRunning ? 'rgba(5, 150, 105, 0.05)' : 'var(--em-bg-subtle, #f8f9fa)',
                border: '1px solid var(--em-border-hairline, #e9ecef)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '0.82rem',
                  marginBottom: '0.5rem',
                  flexWrap: 'wrap',
                  gap: '0.5rem',
                }}
              >
                <div>
                  <strong style={{ color: isRunning ? '#047857' : 'inherit' }}>
                    {isRunning ? 'Execução em Andamento:' : 'Última Execução:'}
                  </strong>{' '}
                  <span style={{ color: 'var(--em-text-secondary)' }}>
                    {currentRun.currentMessage || `Execução ${currentRun.trigger}`}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '0.85rem', alignItems: 'center', fontSize: '0.78rem', ...monoStyle }}>
                  {isRunning && (
                    <span style={{ color: '#047857' }}>
                      <Clock size={12} style={{ verticalAlign: 'middle' }} /> Decorrido: {formatElapsed(elapsedSeconds)}
                    </span>
                  )}
                  {currentRun.elapsedMs > 0 && !isRunning && (
                    <span>Duração: {formatElapsed(Math.round(currentRun.elapsedMs / 1000))}</span>
                  )}
                  <span>Páginas API: {currentRun.pagesFetched}</span>
                </div>
              </div>

              {/* Contadores da Execução */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                  gap: '0.5rem',
                  fontSize: '0.78rem',
                }}
              >
                <div style={{ padding: '0.35rem 0.5rem', background: '#fff', borderRadius: '5px', border: '1px solid #e2e8f0' }}>
                  <span style={{ color: '#64748b' }}>Coletadas:</span> <strong>{currentRun.collectedCount}</strong>
                </div>
                <div style={{ padding: '0.35rem 0.5rem', background: '#fff', borderRadius: '5px', border: '1px solid #e2e8f0' }}>
                  <span style={{ color: '#64748b' }}>Duplicadas Ignoradas:</span> <strong>{currentRun.duplicatesSkipped}</strong>
                </div>
                <div style={{ padding: '0.35rem 0.5rem', background: '#fff', borderRadius: '5px', border: '1px solid #e2e8f0' }}>
                  <span style={{ color: '#64748b' }}>Verificadas:</span> <strong>{currentRun.verifiedCount}</strong>
                </div>
                <div style={{ padding: '0.35rem 0.5rem', background: '#fff', borderRadius: '5px', border: '1px solid #e2e8f0' }}>
                  <span style={{ color: '#64748b' }}>Avaliadas MRAC:</span> <strong>{currentRun.scoredCount}</strong>
                </div>
                <div style={{ padding: '0.35rem 0.5rem', background: '#fff', borderRadius: '5px', border: '1px solid #e2e8f0' }}>
                  <span style={{ color: '#059669' }}>Rascunhos Prontos:</span> <strong>{currentRun.draftsCreated}</strong>
                </div>
              </div>

              {/* Últimos eventos de log da execução */}
              {currentRun.events && currentRun.events.length > 0 && (
                <div style={{ marginTop: '0.6rem', fontSize: '0.74rem', ...monoStyle, color: 'var(--em-text-muted)' }}>
                  <div style={{ fontWeight: 600, color: 'var(--em-text-secondary)', marginBottom: '0.2rem' }}>
                    Último evento registrado:
                  </div>
                  <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    [{new Date(currentRun.events[currentRun.events.length - 1]!.at).toLocaleTimeString('pt-BR')}] {currentRun.events[currentRun.events.length - 1]!.message}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* 4 Cards de Indicadores (KPIs) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '0.85rem',
        }}
      >
        <Card>
          <div className="em-muted" style={{ fontSize: '0.76rem', fontWeight: 600 }}>
            PAUTAS EXTRAÍDAS
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, marginTop: '0.25rem', ...monoStyle }}>
            {kpis.totalPautasExtracted}
          </div>
          <div className="em-muted" style={{ fontSize: '0.78rem' }}>
            Última execução: <strong>{kpis.lastRunPautasCount}</strong> pautas
          </div>
        </Card>

        <Card>
          <div className="em-muted" style={{ fontSize: '0.76rem', fontWeight: 600 }}>
            TAXA DE APROVAÇÃO MRAC
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, marginTop: '0.25rem', ...monoStyle }}>
            {kpis.mracApprovalRatePct}%
          </div>
          <div className="em-muted" style={{ fontSize: '0.78rem' }}>
            Nota Média MRAC: <strong>{kpis.avgMracScore.toFixed(1)}</strong> / 100
          </div>
        </Card>

        <Card>
          <div className="em-muted" style={{ fontSize: '0.76rem', fontWeight: 600 }}>
            RASCUNHOS PUBLICADOS POR CURADORES
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, marginTop: '0.25rem', ...monoStyle }}>
            {kpis.publishedDraftsCount}
          </div>
          <div className="em-muted" style={{ fontSize: '0.78rem' }}>
            Unidades totais geradas: <strong>{engine.unitsGeneratedCount}</strong>
          </div>
        </Card>

        <Card>
          <div className="em-muted" style={{ fontSize: '0.76rem', fontWeight: 600 }}>
            TOKENS &amp; CUSTO ESTIMADO
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, marginTop: '0.25rem', ...monoStyle }}>
            {kpis.totalTokensConsumed.toLocaleString('pt-BR')}
          </div>
          <div className="em-muted" style={{ fontSize: '0.78rem', ...monoStyle }}>
            Custo estimado: US$ {kpis.estimatedCostUsd.toFixed(4)}
          </div>
        </Card>
      </div>

      {/* B. Quadro Kanban ao Vivo por Worker com Paginação por Coluna */}
      <Card>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '0.9rem',
            flexWrap: 'wrap',
            gap: '0.5rem',
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Activity size={18} /> Quadro Kanban ao Vivo das Pautas por Worker
            </h2>
            <p className="em-muted" style={{ margin: '0.2rem 0 0', fontSize: '0.82rem' }}>
              Cada coluna exibe o total real de pautas e carrega 10 cards por página. Clique em qualquer card para abrir o Raio-X auditável.
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={onOpenDrafts}>
            <FileCheck2 size={14} /> Abrir Fila Pública de Rascunhos
          </Button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(5, minmax(230px, 1fr))',
            gap: '0.75rem',
            overflowX: 'auto',
            paddingBottom: '0.4rem',
          }}
        >
          {columns.map((col) => {
            const items = columnItems[col.id] ?? [];
            const totalInCol = columnTotals?.[col.id] ?? items.length;
            const currentPage = columnPages[col.id] ?? 1;
            const totalPages = Math.max(1, Math.ceil(totalInCol / 10));
            const isLoadingCol = loadingColumns[col.id];

            return (
              <div
                key={col.id}
                style={{
                  background: 'var(--em-surface-subtle, #FAF9F6)',
                  border: '1px solid var(--em-border, #E5E3DC)',
                  borderTop: `3px solid ${col.accent}`,
                  borderRadius: '8px',
                  padding: '0.65rem',
                  minHeight: '340px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.55rem',
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: '0.84rem' }}>{col.title}</strong>
                    <Badge tone="neutral" mono>
                      {totalInCol}
                    </Badge>
                  </div>
                  <div className="em-muted" style={{ fontSize: '0.72rem', ...monoStyle }}>
                    {col.worker}
                  </div>
                </div>

                {isLoadingCol ? (
                  <div style={{ display: 'flex', justifyContent: 'center', padding: '1.5rem', color: 'var(--em-text-muted)' }}>
                    <Loader2 size={18} className="em-spin" />
                  </div>
                ) : items.length === 0 ? (
                  <div
                    className="em-muted"
                    style={{
                      fontSize: '0.76rem',
                      textAlign: 'center',
                      padding: '1.25rem 0.5rem',
                      border: '1px dashed var(--em-border, #D6D3CB)',
                      borderRadius: '6px',
                      flex: 1,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    Sem pautas nesta etapa
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', flex: 1 }}>
                    {items.map((pauta) => {
                      const isApprovedMrac =
                        typeof pauta.mracScore === 'number' &&
                        pauta.mracScore >= 55 &&
                        pauta.mracTier !== 'RETAINED_RADAR';
                      const isPublished = pauta.studyUnitStatus === 'APPROVED_PUBLISHED';

                      return (
                        <div
                          key={pauta.id}
                          onClick={() => void openPautaXRay(pauta.id)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              void openPautaXRay(pauta.id);
                            }
                          }}
                          style={{
                            background: '#FFFFFF',
                            color: '#0F172A',
                            border: '1px solid #E5E3DC',
                            borderRadius: '7px',
                            padding: '0.65rem',
                            cursor: 'pointer',
                            display: 'grid',
                            gap: '0.35rem',
                            boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                            transition: 'border-color 0.15s',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.3rem', flexWrap: 'wrap' }}>
                            <Badge tone="neutral" style={{ fontSize: '0.68rem' }}>
                              {pauta.sourceSlug}
                            </Badge>
                            {typeof pauta.mracScore === 'number' && (
                              <Badge
                                tone={isApprovedMrac ? 'green' : 'neutral'}
                                style={{ fontSize: '0.68rem', ...monoStyle }}
                              >
                                MRAC {pauta.mracScore.toFixed(1)}
                              </Badge>
                            )}
                          </div>

                          <div style={{ fontSize: '0.82rem', fontWeight: 600, lineHeight: 1.3 }}>
                            {pauta.title}
                          </div>

                          {pauta.persistentId && (
                            <div className="em-muted" style={{ fontSize: '0.7rem', ...monoStyle, wordBreak: 'break-all' }}>
                              {pauta.persistentId}
                            </div>
                          )}

                          {pauta.mracTier === 'RETAINED_RADAR' && (
                            <Badge tone="neutral" style={{ fontSize: '0.68rem' }}>
                              Retida no Radar
                            </Badge>
                          )}

                          {pauta.studyUnitId && (
                            <div style={{ marginTop: '0.2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Badge tone={isPublished ? 'green' : 'accent'} style={{ fontSize: '0.68rem' }}>
                                {isPublished ? 'Publicado no Feed' : pauta.studyUnitCode ?? 'Rascunho'}
                              </Badge>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenUnit(pauta.studyUnitId!);
                                }}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  color: '#203D35',
                                  fontSize: '0.72rem',
                                  cursor: 'pointer',
                                  textDecoration: 'underline',
                                }}
                              >
                                Abrir →
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Paginação da Coluna (10 por página) */}
                {totalPages > 1 && (
                  <Pagination
                    compact
                    page={currentPage}
                    totalPages={totalPages}
                    total={totalInCol}
                    limit={10}
                    onPageChange={(p) => void loadColumnPage(col.id, p)}
                  />
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {/* C. Raio-X Auditável da Pauta (Drawer Lateral) */}
      {selectedPautaId && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            right: 0,
            bottom: 0,
            width: 'min(580px, 94vw)',
            background: '#FFFFFF',
            borderLeft: '1px solid #E5E3DC',
            boxShadow: '-4px 0 24px rgba(0,0,0,0.12)',
            zIndex: 9999,
            display: 'flex',
            flexDirection: 'column',
            overflowY: 'auto',
          }}
        >
          <div
            style={{
              padding: '1rem 1.25rem',
              borderBottom: '1px solid #E5E3DC',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              position: 'sticky',
              top: 0,
              background: '#FFFFFF',
              zIndex: 1,
            }}
          >
            <div>
              <div className="em-muted" style={{ fontSize: '0.72rem', ...monoStyle }}>
                RAIO-X AUDITÁVEL DA PAUTA
              </div>
              <strong style={{ fontSize: '0.98rem' }}>
                {xray?.sourceName ?? 'Carregando pauta...'}
              </strong>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setSelectedPautaId(null)}>
              <X size={16} />
            </Button>
          </div>

          <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
            {loadingXray && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--em-text-muted)' }}>
                <Loader2 size={16} className="em-spin" /> Carregando trilha de auditoria...
              </div>
            )}

            {xray && (
              <>
                <div>
                  <h3 style={{ margin: '0 0 0.35rem', fontSize: '1rem', lineHeight: 1.35 }}>
                    {xray.title}
                  </h3>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    <Badge tone="neutral">{xray.sourceSlug}</Badge>
                    {xray.persistentId && (
                      <Badge tone="neutral" mono>
                        {xray.persistentId}
                      </Badge>
                    )}
                    <a
                      href={xray.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ fontSize: '0.76rem', color: '#203D35', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}
                    >
                      Fonte Primária <ExternalLink size={12} />
                    </a>
                  </div>
                </div>

                {/* Trilha dos 4 Workers */}
                <div>
                  <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.86rem' }}>Trilha de Execução dos 4 Workers</h4>
                  <div style={{ display: 'grid', gap: '0.45rem' }}>
                    {xray.auditSteps.map((step, idx) => (
                      <div
                        key={step.id}
                        style={{
                          border: '1px solid #E5E3DC',
                          borderRadius: '6px',
                          padding: '0.6rem 0.75rem',
                          fontSize: '0.8rem',
                          background: '#FAF9F6',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong>{step.workerName}</strong>
                          <span className="em-muted" style={{ fontSize: '0.72rem', ...monoStyle }}>
                            {step.durationMs ? `${step.durationMs}ms` : `${step.latencyMs}ms`} · {step.tokensUsed} tokens
                          </span>
                        </div>
                        <div style={{ marginTop: '0.25rem', color: 'var(--em-text-secondary)' }}>
                          {step.summary ?? 'Etapa concluída com sucesso.'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 6 Critérios MRAC */}
                {xray.mracBreakdown && xray.mracBreakdown.length > 0 && (
                  <div>
                    <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.86rem' }}>
                      Breakdown dos 6 Critérios MRAC (Nota: {xray.mracScore?.toFixed(1) ?? 'N/A'}/100)
                    </h4>
                    <div style={{ display: 'grid', gap: '0.4rem' }}>
                      {xray.mracBreakdown.map((crit) => (
                        <div
                          key={crit.key}
                          style={{
                            padding: '0.5rem 0.65rem',
                            borderRadius: '5px',
                            background: '#FFFFFF',
                            border: '1px solid #E5E3DC',
                            fontSize: '0.78rem',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <strong>{crit.label}</strong>
                            <span style={monoStyle}>
                              {crit.score}/4 ({crit.weightPct}% → {crit.weightedPoints} pts)
                            </span>
                          </div>
                          <div style={{ color: 'var(--em-text-muted)', marginTop: '0.2rem', fontSize: '0.74rem' }}>
                            {crit.rationale}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Prévia do Rascunho */}
                {xray.studyUnitPreview && (
                  <div style={{ padding: '0.85rem', background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: '7px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: '0.84rem', color: '#166534' }}>
                        Rascunho Gerado ({xray.studyUnitPreview.code})
                      </strong>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setSelectedPautaId(null);
                          onOpenUnit(xray.studyUnitPreview!.id);
                        }}
                      >
                        Abrir Unidade →
                      </Button>
                    </div>
                    <p style={{ margin: '0.4rem 0 0', fontSize: '0.8rem', color: '#14532D' }}>
                      {xray.studyUnitPreview.summary.slice(0, 180)}…
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
