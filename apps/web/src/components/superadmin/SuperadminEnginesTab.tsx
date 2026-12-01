import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, Cpu, Play, Plus, Sliders, XCircle } from 'lucide-react';
import type { SuperadminEngineItem, SuperadminEnginesResponse } from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { useToast } from '../ui/ToastProvider';
import { editorialApi, superadminApi } from '../../services/api';

interface Props {
  authToken: string;
}

const cardStyle = { background: '#FFFFFF', border: '1px solid #E5E3DC', borderRadius: '8px' };
const monoStyle = { fontFamily: '"IBM Plex Mono", monospace' };

export function SuperadminEnginesTab({ authToken }: Props) {
  const toast = useToast();
  const [data, setData] = useState<SuperadminEnginesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Nova Área
  const [areaSlug, setAreaSlug] = useState('');
  const [areaName, setAreaName] = useState('');
  const [areaDesc, setAreaDesc] = useState('');

  // Wizard 5 Etapas para Novo Motor Oficial
  const [showWizard, setShowWizard] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [wName, setWName] = useState('');
  const [wDesc, setWDesc] = useState('');
  const [wArea, setWArea] = useState('administracao');
  const [wSources, setWSources] = useState<string[]>(['scielo', 'openalex']);
  const [wPrompt, setWPrompt] = useState(
    'Sintetize uma Unidade de Estudo verificável separando Fatos Verificados, Interpretações Analíticas e Incertezas, citando apenas fontes recuperadas.',
  );
  const [wPromptVersion, setWPromptVersion] = useState('mrac-prompt@1.5.0');
  const [wModel, setWModel] = useState('editorial-engine-v2');
  const [wCron, setWCron] = useState('0 6 * * *');
  const [wWeights, setWWeights] = useState({
    rigor: 0.25,
    evidence: 0.25,
    clarity: 0.2,
    curriculumAlignment: 0.15,
    originality: 0.15,
  });

  // Edição rápida de motor
  const [editingEngine, setEditingEngine] = useState<SuperadminEngineItem | null>(null);
  const [editPromptVersion, setEditPromptVersion] = useState('');
  const [editCron, setEditCron] = useState('');
  const [editPrompt, setEditPrompt] = useState('');
  const [rejectNotes, setRejectNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await superadminApi.listEngines(authToken);
      setData(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao carregar motores editoriais.');
    } finally {
      setLoading(false);
    }
  }, [authToken, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleToggleArea(id: string, isActive: boolean) {
    setBusyId(id);
    try {
      await editorialApi.updateArea(authToken, id, { isActive: !isActive });
      toast.success(!isActive ? 'Área ativada no Hub.' : 'Área desativada.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar área.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateArea(e: React.FormEvent) {
    e.preventDefault();
    if (!areaSlug.trim() || !areaName.trim()) return;
    try {
      await editorialApi.createArea(authToken, {
        slug: areaSlug.trim().toLowerCase(),
        name: areaName.trim(),
        description: areaDesc.trim() || 'Nova área do conhecimento gerida pelo Hub Central.',
      });
      setAreaSlug('');
      setAreaName('');
      setAreaDesc('');
      toast.success('Nova área do conhecimento criada.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar área.');
    }
  }

  async function handleCreateOfficialEngine() {
    setBusyId('wizard');
    try {
      await superadminApi.createOfficialEngine(authToken, {
        name: wName,
        description: wDesc,
        areaSlug: wArea,
        sourceSlugs: wSources,
        promptTemplate: wPrompt,
        promptVersion: wPromptVersion,
        modelName: wModel,
        mracWeights: wWeights,
        cronSchedule: wCron || undefined,
        isOfficialHub: true,
      });
      toast.success('Motor Editorial Oficial do Hub criado com sucesso!');
      setShowWizard(false);
      setWizardStep(1);
      setWName('');
      setWDesc('');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar motor oficial.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingEngine) return;
    setBusyId(editingEngine.id);
    try {
      await superadminApi.updateEngine(authToken, editingEngine.id, {
        promptVersion: editPromptVersion,
        cronSchedule: editCron.trim() || null,
        promptTemplate: editPrompt,
      });
      toast.success('Motor Editorial atualizado e registrado em auditoria.');
      setEditingEngine(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar motor.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleRunNow(engine: SuperadminEngineItem) {
    setBusyId(engine.id);
    try {
      const unit = await superadminApi.runEngineNow(authToken, engine.id, {
        topic: `Coleta Oficial Hub — ${engine.name}`,
      });
      toast.success(`Coleta executada! Rascunho ${unit.code} enviado à fila de curadoria.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao executar coleta.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleReviewCommunity(engineId: string, decision: 'APPROVE' | 'REJECT') {
    setBusyId(engineId);
    try {
      await superadminApi.reviewCommunityEngine(authToken, engineId, {
        decision,
        note: rejectNotes[engineId]?.trim() || undefined,
      });
      toast.success(
        decision === 'APPROVE'
          ? 'Motor homologado e publicado na aba Comunidade!'
          : 'Motor recusado com parecer registrado.',
      );
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao revisar motor da comunidade.');
    } finally {
      setBusyId(null);
    }
  }

  if (loading && !data) {
    return (
      <Card style={cardStyle}>
        <p className="em-muted">Carregando áreas e motores editoriais...</p>
      </Card>
    );
  }
  if (!data) return null;

  return (
    <div className="em-stack" style={{ gap: '1.25rem' }}>
      {/* Áreas do Conhecimento */}
      <Card style={cardStyle}>
        <h3 style={{ margin: '0 0 0.75rem', fontSize: '1rem', color: '#0B2E59' }}>
          Áreas do Conhecimento Ativas ({data.areas.length})
        </h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
          {data.areas.map((area) => (
            <div
              key={area.id}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.4rem 0.65rem',
                background: '#FAF9F6',
                border: '1px solid #E5E3DC',
                borderRadius: '6px',
                fontSize: '0.82rem',
              }}
            >
              <strong>{area.name}</strong>
              <Badge tone={area.isActive ? 'ok' : 'neutral'}>
                {area.isActive ? 'Ativa' : 'Inativa'}
              </Badge>
              <Button
                variant="ghost"
                size="sm"
                disabled={busyId === area.id}
                onClick={() => void handleToggleArea(area.id, area.isActive)}
              >
                {area.isActive ? 'Desativar' : 'Ativar'}
              </Button>
            </div>
          ))}
        </div>

        <form onSubmit={(e) => void handleCreateArea(e)} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <input
            className="em-input"
            placeholder="slug (ex: engenharia-civil)"
            value={areaSlug}
            onChange={(e) => setAreaSlug(e.target.value)}
            style={{ maxWidth: '200px' }}
          />
          <input
            className="em-input"
            placeholder="Nome da nova área"
            value={areaName}
            onChange={(e) => setAreaName(e.target.value)}
            style={{ maxWidth: '220px' }}
          />
          <input
            className="em-input"
            placeholder="Descrição editorial"
            value={areaDesc}
            onChange={(e) => setAreaDesc(e.target.value)}
            style={{ flex: 1, minWidth: '200px' }}
          />
          <Button type="submit" size="sm">
            <Plus size={14} /> Adicionar Área
          </Button>
        </form>
      </Card>

      {/* Motores Oficiais + Wizard de 5 Etapas */}
      <Card style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Cpu size={16} color="#0B2E59" />
            <h3 style={{ margin: 0, fontSize: '1rem', color: '#0B2E59' }}>
              Motores Editoriais Oficiais do Hub ({data.officialEngines.length})
            </h3>
          </div>
          <Button size="sm" onClick={() => setShowWizard((v) => !v)}>
            <Plus size={14} /> {showWizard ? 'Fechar Wizard' : 'Novo Motor Oficial (Wizard 5 Etapas)'}
          </Button>
        </div>

        {showWizard && (
          <div style={{ padding: '1rem', background: '#FAF9F6', border: '1px solid #E5E3DC', borderRadius: '6px', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.85rem', flexWrap: 'wrap' }}>
              {[1, 2, 3, 4, 5].map((s) => (
                <Badge key={s} tone={wizardStep === s ? 'accent' : 'neutral'}>
                  Etapa {s}/5
                </Badge>
              ))}
            </div>

            {wizardStep === 1 && (
              <div className="em-stack" style={{ gap: '0.6rem' }}>
                <label className="em-label">1. Identidade &amp; Área do Conhecimento</label>
                <input className="em-input" placeholder="Nome do Motor Oficial" value={wName} onChange={(e) => setWName(e.target.value)} />
                <textarea className="em-input" rows={2} placeholder="Descrição editorial" value={wDesc} onChange={(e) => setWDesc(e.target.value)} />
                <select className="em-input" value={wArea} onChange={(e) => setWArea(e.target.value)}>
                  {data.areas.map((a) => (
                    <option key={a.slug} value={a.slug}>{a.name}</option>
                  ))}
                </select>
              </div>
            )}

            {wizardStep === 2 && (
              <div className="em-stack" style={{ gap: '0.6rem' }}>
                <label className="em-label">2. Fontes &amp; Conectores Confiáveis</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                  {data.sources.map((src) => {
                    const checked = wSources.includes(src.slug);
                    return (
                      <label
                        key={src.slug}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          padding: '0.35rem 0.6rem',
                          background: '#FFFFFF',
                          border: '1px solid #E5E3DC',
                          borderRadius: '6px',
                          fontSize: '0.8rem',
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setWSources((prev) =>
                              checked ? prev.filter((s) => s !== src.slug) : [...prev, src.slug],
                            )
                          }
                        />
                        {src.name}
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {wizardStep === 3 && (
              <div className="em-stack" style={{ gap: '0.6rem' }}>
                <label className="em-label">3. Pesos da Matriz MRAC</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.6rem' }}>
                  {Object.entries(wWeights).map(([k, val]) => (
                    <label key={k} style={{ fontSize: '0.8rem' }}>
                      {k}
                      <input
                        className="em-input"
                        type="number"
                        step="0.05"
                        min="0"
                        max="1"
                        value={val}
                        onChange={(e) => setWWeights((p) => ({ ...p, [k]: Number(e.target.value) }))}
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}

            {wizardStep === 4 && (
              <div className="em-stack" style={{ gap: '0.6rem' }}>
                <label className="em-label">4. Prompt Versionado &amp; Modelo de Síntese</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <input className="em-input" value={wPromptVersion} onChange={(e) => setWPromptVersion(e.target.value)} placeholder="Versão do prompt" />
                  <input className="em-input" value={wModel} onChange={(e) => setWModel(e.target.value)} placeholder="Modelo IA" />
                </div>
                <textarea className="em-input" rows={4} value={wPrompt} onChange={(e) => setWPrompt(e.target.value)} />
              </div>
            )}

            {wizardStep === 5 && (
              <div className="em-stack" style={{ gap: '0.6rem' }}>
                <label className="em-label">5. Agendamento CRON &amp; Revisão Final</label>
                <input className="em-input" value={wCron} onChange={(e) => setWCron(e.target.value)} placeholder="Expressão CRON (ex: 0 6 * * *)" />
                <p className="em-muted" style={{ fontSize: '0.82rem', margin: 0 }}>
                  Motor <strong>{wName || '(sem nome)'}</strong> · Área <code>{wArea}</code> · {wSources.length} conectores · Versão <code>{wPromptVersion}</code>
                </p>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.85rem' }}>
              <Button variant="secondary" size="sm" disabled={wizardStep === 1} onClick={() => setWizardStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4 | 5) : s))}>
                Voltar
              </Button>
              {wizardStep < 5 ? (
                <Button size="sm" onClick={() => setWizardStep((s) => (s < 5 ? ((s + 1) as 1 | 2 | 3 | 4 | 5) : s))}>
                  Próxima Etapa
                </Button>
              ) : (
                <Button size="sm" disabled={busyId === 'wizard' || !wName.trim()} onClick={() => void handleCreateOfficialEngine()}>
                  Publicar Motor Oficial
                </Button>
              )}
            </div>
          </div>
        )}

        {editingEngine && (
          <form onSubmit={(e) => void handleSaveEdit(e)} style={{ padding: '0.9rem', background: '#FAF9F6', border: '1px solid #0B2E59', borderRadius: '6px', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.6rem' }}>
              <strong>Editando: {editingEngine.name}</strong>
              <Button type="button" variant="ghost" size="sm" onClick={() => setEditingEngine(null)}>Cancelar</Button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '0.5rem' }}>
              <input className="em-input" value={editPromptVersion} onChange={(e) => setEditPromptVersion(e.target.value)} placeholder="Versão do prompt" />
              <input className="em-input" value={editCron} onChange={(e) => setEditCron(e.target.value)} placeholder="CRON (ex: 0 6 * * *)" />
            </div>
            <textarea className="em-input" rows={3} value={editPrompt} onChange={(e) => setEditPrompt(e.target.value)} />
            <div style={{ marginTop: '0.6rem' }}>
              <Button type="submit" size="sm" disabled={busyId === editingEngine.id}>Salvar Alterações</Button>
            </div>
          </form>
        )}

        <div className="em-stack" style={{ gap: '0.6rem' }}>
          {data.officialEngines.map((eng) => (
            <div
              key={eng.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '0.75rem',
                padding: '0.75rem',
                background: '#FAF9F6',
                border: '1px solid #E5E3DC',
                borderRadius: '6px',
              }}
            >
              <div style={{ flex: 1, minWidth: '240px' }}>
                <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap' }}>
                  <strong>{eng.name}</strong>
                  <Badge tone="accent">{eng.areaSlug}</Badge>
                  {eng.isOfficialHub && <Badge tone="ok">Hub Oficial</Badge>}
                  <span className="em-muted" style={{ ...monoStyle, fontSize: '0.74rem' }}>{eng.promptVersion}</span>
                </div>
                <div className="em-muted" style={{ fontSize: '0.8rem', marginTop: '0.2rem' }}>
                  {eng.description}
                </div>
                <div className="em-muted" style={{ ...monoStyle, fontSize: '0.73rem', marginTop: '0.25rem' }}>
                  CRON: {eng.cronSchedule || 'manual'} · Unidades: {eng.unitsGeneratedCount} · Tokens: {eng.tokensUsed.toLocaleString('pt-BR')}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setEditingEngine(eng);
                    setEditPromptVersion(eng.promptVersion);
                    setEditCron(eng.cronSchedule ?? '');
                    setEditPrompt(eng.promptTemplate);
                  }}
                >
                  <Sliders size={13} /> Editar
                </Button>
                <Button size="sm" disabled={busyId === eng.id} onClick={() => void handleRunNow(eng)}>
                  <Play size={13} /> Executar Coleta Agora
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Fila de Homologação da Comunidade */}
      <Card style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
          <Clock size={16} color="#0B2E59" />
          <h3 style={{ margin: 0, fontSize: '1rem', color: '#0B2E59' }}>
            Fila de Homologação da Aba Comunidade ({data.communityPendingQueue.length})
          </h3>
        </div>

        {data.communityPendingQueue.length === 0 ? (
          <p className="em-muted" style={{ fontSize: '0.85rem', margin: 0 }}>
            Nenhum motor pendente de homologação no momento.
          </p>
        ) : (
          <div className="em-stack" style={{ gap: '0.75rem' }}>
            {data.communityPendingQueue.map((eng) => (
              <div key={eng.id} style={{ padding: '0.85rem', background: '#FAF9F6', border: '1px solid #E5E3DC', borderRadius: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div>
                    <strong>{eng.name}</strong> <Badge tone="warning">Pendente</Badge>
                    <div className="em-muted" style={{ fontSize: '0.8rem' }}>
                      Autor: {eng.ownerName} ({eng.ownerEmail}) · Área: <code>{eng.areaSlug}</code> · Fontes: {eng.sourceSlugs.join(', ')}
                    </div>
                  </div>
                </div>
                <pre style={{ ...monoStyle, fontSize: '0.75rem', background: '#FFFFFF', border: '1px solid #E5E3DC', padding: '0.55rem', borderRadius: '4px', whiteSpace: 'pre-wrap', margin: '0.6rem 0' }}>
                  {eng.promptTemplate}
                </pre>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    className="em-input"
                    placeholder="Parecer técnico (obrigatório em caso de recusa)"
                    value={rejectNotes[eng.id] ?? ''}
                    onChange={(e) => setRejectNotes((p) => ({ ...p, [eng.id]: e.target.value }))}
                    style={{ flex: 1, minWidth: '220px' }}
                  />
                  <Button size="sm" disabled={busyId === eng.id} onClick={() => void handleReviewCommunity(eng.id, 'APPROVE')}>
                    <CheckCircle2 size={14} /> Homologar e Publicar na Comunidade
                  </Button>
                  <Button variant="secondary" size="sm" disabled={busyId === eng.id} onClick={() => void handleReviewCommunity(eng.id, 'REJECT')}>
                    <XCircle size={14} /> Recusar com Parecer
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
