import { useCallback, useEffect, useState } from 'react';
import { InfoNoticeBanner } from '../components/InfoNoticeBanner';
import {
  Award,
  Clock,
  Download,
  Play,
  Plus,
  Send,
  Sparkles,
  Upload,
  UserPlus,
} from 'lucide-react';
import type {
  AuthUserSummary,
  CollaboratorCreditsSummary,
  EditorialEngineItem,
  EngineTestPreview,
  KnowledgeAreaItem,
  Locale,
  OrganizationRole,
  StudyUnitItem,
} from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { PageHeader } from '../components/ui/PageHeader';
import { useToast } from '../components/ui/ToastProvider';
import { editorialApi } from '../services/api';

interface EditorialStudioPageProps {
  locale: Locale;
  authToken: string;
  user: AuthUserSummary;
  activeOrgId: string;
  activeOrgRole?: OrganizationRole | null;
  initialFocusDraftId?: string | null;
  initialTab?: StudioTab;
  onUserRefresh?: () => void;
  onOpenNewEngineWizard?: () => void;
  onOpenEngineDetail?: (engineId: string) => void;
  onOpenCurate?: (unitId: string) => void;
}

type StudioTab = 'engines' | 'credits' | 'apply';

export function EditorialStudioPage({
  locale,
  authToken,
  user,
  activeOrgId,
  activeOrgRole = null,
  initialTab,
  onOpenNewEngineWizard,
  onOpenEngineDetail,
}: EditorialStudioPageProps) {
  const isPt = locale === 'pt';
  const toast = useToast();

  const isApprovedCollaborator = user.collaboratorStatus === 'APPROVED' || Boolean(user.isHubAdmin);
  const [tab, setTab] = useState<StudioTab>(initialTab ?? 'engines');

  useEffect(() => {
    if (initialTab) {
      setTab(initialTab);
    }
  }, [initialTab]);

  const [areas, setAreas] = useState<KnowledgeAreaItem[]>([]);
  const [engines, setEngines] = useState<EditorialEngineItem[]>([]);
  const [credits, setCredits] = useState<CollaboratorCreditsSummary | null>(null);
  const [loading, setLoading] = useState(true);

  // Create Engine form
  const [showCreateEngine, setShowCreateEngine] = useState(false);
  const [engName, setEngName] = useState('');
  const [engDesc, setEngDesc] = useState('');
  const [engArea, setEngArea] = useState('direito');
  const [engSources, setEngSources] = useState<string[]>(['scielo', 'lexml']);
  const [engPrompt, setEngPrompt] = useState(
    'Analise as fontes primárias selecionadas e produza uma Unidade de Estudo separando Fatos Verificados, Interpretações e Incertezas.',
  );

  // Run & Test & Edit Engine state
  const [runEngineId, setRunEngineId] = useState<string | null>(null);
  const [runTopic, setRunTopic] = useState('');
  const [runContext, setRunContext] = useState('');
  const [running, setRunning] = useState(false);
  const [testPreview, setTestPreview] = useState<EngineTestPreview | null>(null);
  const [editingEngineId, setEditingEngineId] = useState<string | null>(null);
  const [editEngName, setEditEngName] = useState('');
  const [editEngDesc, setEditEngDesc] = useState('');
  const [editEngPrompt, setEditEngPrompt] = useState('');
  const [editEngCadence, setEditEngCadence] = useState<'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'MANUAL'>('WEEKLY');
  const [editEngVersion, setEditEngVersion] = useState('v1.1.0');
  const [editEngExtraction, setEditEngExtraction] = useState('');
  const [editEngMrac, setEditEngMrac] = useState('');
  const [editEngSynthesis, setEditEngSynthesis] = useState('');

  // Import JSON state
  const [importJsonText, setImportJsonText] = useState('');
  const [showImport, setShowImport] = useState(false);

  // Nominal credits profile
  const [lattesUrl, setLattesUrl] = useState(user.lattesUrl ?? '');
  const [githubUrl, setGithubUrl] = useState(user.githubUrl ?? '');
  const [linkedinUrl, setLinkedinUrl] = useState(user.linkedinUrl ?? '');
  const [orcidUrl, setOrcidUrl] = useState('');

  // Collaborator Application form
  const [appAreas, setAppAreas] = useState<string[]>(['direito']);
  const [appMotivation, setAppMotivation] = useState('');
  const [applying, setApplying] = useState(false);

  const [loadError, setLoadError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [areaList, engineList, creditsRes] = await Promise.all([
        editorialApi.listAreas(),
        editorialApi.listMyEngines(authToken),
        editorialApi.getCollaboratorCredits(authToken).catch(() => null),
      ]);
      setAreas(areaList);
      setEngines(engineList);
      if (creditsRes) {
        setCredits(creditsRes);
        setLattesUrl(creditsRes.lattesUrl ?? '');
        setGithubUrl(creditsRes.githubUrl ?? '');
        setLinkedinUrl(creditsRes.linkedinUrl ?? '');
        setOrcidUrl(creditsRes.orcidUrl ?? '');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao carregar Estúdio Editorial';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [authToken, toast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleCreateEngine(e: React.FormEvent) {
    e.preventDefault();
    try {
      await editorialApi.createEngine(authToken, {
        name: engName.trim(),
        description: engDesc.trim(),
        areaSlug: engArea,
        organizationId: activeOrgId || undefined,
        sourceSlugs: engSources,
        promptTemplate: engPrompt.trim(),
      });
      setEngName('');
      setEngDesc('');
      setShowCreateEngine(false);
      toast.success(isPt ? 'Motor Editorial criado!' : 'Editorial Engine created!');
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar motor');
    }
  }

  async function handleTestEngine(engineId: string) {
    const topic = runTopic.trim() || 'Teste de aderência curricular e verificação de fontes';
    try {
      const preview = await editorialApi.testEngine(authToken, engineId, topic);
      setTestPreview(preview);
      toast.info(`Dry-run concluído (${preview.matchedSources.length} fontes verificadas).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao testar motor');
    }
  }

  function startEditEngine(engine: EditorialEngineItem) {
    setEditingEngineId(engine.id);
    setEditEngName(engine.name);
    setEditEngDesc(engine.description);
    setEditEngPrompt(engine.promptTemplate);
    setEditEngCadence(engine.cadence ?? 'WEEKLY');
    setEditEngVersion(engine.promptVersion || 'v1.1.0');
    setEditEngExtraction(engine.extractionPrompt ?? '');
    setEditEngMrac(engine.mracScoringPrompt ?? '');
    setEditEngSynthesis(engine.synthesisPrompt ?? engine.promptTemplate);
  }

  async function handleSaveEditEngine(e: React.FormEvent) {
    e.preventDefault();
    if (!editingEngineId) return;
    try {
      await editorialApi.updateEngine(authToken, editingEngineId, {
        name: editEngName.trim(),
        description: editEngDesc.trim(),
        promptTemplate: editEngSynthesis.trim() || editEngPrompt.trim(),
        promptVersion: editEngVersion.trim() || undefined,
        cadence: editEngCadence,
        extractionPrompt: editEngExtraction.trim() || undefined,
        mracScoringPrompt: editEngMrac.trim() || undefined,
        synthesisPrompt: editEngSynthesis.trim() || undefined,
      });
      setEditingEngineId(null);
      toast.success('Motor Editorial e versões de prompts atualizados!');
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao editar motor');
    }
  }

  async function handleRunEngine(e: React.FormEvent) {
    e.preventDefault();
    if (!runEngineId || !runTopic.trim()) return;
    setRunning(true);
    try {
      const draft = await editorialApi.runEngine(authToken, runEngineId, {
        topic: runTopic.trim(),
        focusContext: runContext.trim() || undefined,
        organizationId: activeOrgId || undefined,
      });
      toast.success(
        isPt
          ? `Rascunho ${draft.code} gerado (MRAC ${draft.mracScore.toFixed(2)}) e enviado à fila de curadoria!`
          : `Draft ${draft.code} generated!`,
      );
      setRunTopic('');
      setRunContext('');
      setRunEngineId(null);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao executar motor');
    } finally {
      setRunning(false);
    }
  }

  async function handleImportJson(e: React.FormEvent) {
    e.preventDefault();
    try {
      const parsed = JSON.parse(importJsonText) as Record<string, unknown>;
      await editorialApi.importEngine(authToken, parsed);
      setImportJsonText('');
      setShowImport(false);
      toast.success(isPt ? 'Motor importado com sucesso!' : 'Engine imported!');
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'JSON inválido ou erro ao importar');
    }
  }

  async function handleExportEngine(engine: EditorialEngineItem) {
    try {
      const data = await editorialApi.exportEngine(engine.id, authToken);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${engine.slug}.engine.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao exportar');
    }
  }

  async function handleSubmitCommunity(engineId: string) {
    try {
      await editorialApi.submitEngineToCommunity(authToken, engineId);
      toast.success(
        isPt
          ? 'Motor submetido para homologação na aba Comunidade!'
          : 'Engine submitted to Community!',
      );
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao submeter');
    }
  }

  async function handleSaveCreditsProfile(e: React.FormEvent) {
    e.preventDefault();
    try {
      const updated = await editorialApi.updateCollaboratorProfile(authToken, {
        lattesUrl: lattesUrl.trim() || null,
        githubUrl: githubUrl.trim() || null,
        linkedinUrl: linkedinUrl.trim() || null,
        orcidUrl: orcidUrl.trim() || null,
      });
      setCredits(updated);
      toast.success(isPt ? 'Links de crédito nominal salvos.' : 'Nominal credit links saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar perfil');
    }
  }

  async function handleApplyCollaborator(e: React.FormEvent) {
    e.preventDefault();
    setApplying(true);
    try {
      await editorialApi.applyCollaborator(authToken, {
        requestedAreas: appAreas,
        motivation: appMotivation.trim(),
        lattesUrl: lattesUrl.trim() || undefined,
        githubUrl: githubUrl.trim() || undefined,
        linkedinUrl: linkedinUrl.trim() || undefined,
      });
      setAppMotivation('');
      toast.success(
        isPt
          ? 'Candidatura enviada! Aguarde aprovação do Admin do Hub Central.'
          : 'Application submitted!',
      );
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao enviar candidatura');
    } finally {
      setApplying(false);
    }
  }

  function handleExportStatement() {
    if (!credits) return;
    const blob = new Blob([JSON.stringify(credits, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `extrato-horas-ementaris-${user.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="em-stack-lg">
      <PageHeader
        eyebrow={isPt ? 'ESTÚDIO EDITORIAL & CURADORIA' : 'EDITORIAL STUDIO & CURATION'}
        title={isPt ? 'Motores Editoriais & Human-in-the-Loop' : 'Editorial Engines & Human-in-the-Loop'}
        description={
          isPt
            ? 'Construa e execute Motores Editoriais, revise rascunhos com checklist obrigatório anti-abuso e acompanhe seus créditos de horas complementares (30 min por unidade aprovada).'
            : 'Build and run Editorial Engines, review drafts with the anti-abuse checklist, and track complementary credit hours.'
        }
      />

      <InfoNoticeBanner noticeId="economic-sustainability-engines" />

      {/* Studio Tabs */}
      <Card padding="md">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
          <Button size="sm" variant={tab === 'engines' ? 'primary' : 'secondary'} onClick={() => setTab('engines')}>
            <Sparkles size={14} />
            {isPt ? 'Construtor de Motores' : 'Engine Builder'} ({engines.length})
          </Button>
          {isApprovedCollaborator && (
            <Button size="sm" variant={tab === 'credits' ? 'primary' : 'secondary'} onClick={() => setTab('credits')}>
              <Award size={14} />
              {isPt ? 'Créditos & Horas' : 'Credits & Hours'} ({credits?.totalCreditMinutes ?? 0} min)
            </Button>
          )}
          {!isApprovedCollaborator && (
            <Button size="sm" variant={tab === 'apply' ? 'primary' : 'secondary'} onClick={() => setTab('apply')}>
              <UserPlus size={14} />
              {isPt ? 'Candidatar-se a Colaborador' : 'Apply as Collaborator'}
            </Button>
          )}
        </div>
      </Card>

      {loading ? (
        <Card padding="lg">
          <p style={{ margin: 0, color: 'var(--em-text-muted)' }}>Carregando Estúdio Editorial...</p>
        </Card>
      ) : loadError ? (
        <Card padding="lg">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', alignItems: 'flex-start' }}>
            <strong style={{ color: 'var(--em-danger, #b42318)' }}>
              Não foi possível carregar o Estúdio Editorial
            </strong>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--em-text-muted)' }}>{loadError}</p>
            <Button size="sm" variant="secondary" onClick={() => void loadAll()}>
              Tentar novamente
            </Button>
          </div>
        </Card>
      ) : (
        <>
          {/* TAB 1: EDITORIAL ENGINES BUILDER */}
          {tab === 'engines' && (
            <div className="em-stack-md">
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    if (onOpenNewEngineWizard) {
                      onOpenNewEngineWizard();
                    } else {
                      setShowCreateEngine((v) => !v);
                    }
                  }}
                >
                  <Plus size={14} />
                  {isPt ? 'Novo Motor Editorial (Wizard 5 Etapas)' : 'New Editorial Engine'}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setShowImport((v) => !v)}>
                  <Upload size={14} />
                  {isPt ? 'Importar JSON' : 'Import JSON'}
                </Button>
              </div>

              {showCreateEngine && (
                <Card padding="md">
                  <h3 style={{ margin: '0 0 0.75rem', fontSize: '1.05rem' }}>
                    {isPt ? 'Criar Motor Editorial' : 'Create Editorial Engine'}
                  </h3>
                  <form onSubmit={(e) => void handleCreateEngine(e)} className="em-stack-sm">
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.65rem' }}>
                      <input
                        className="em-input"
                        placeholder="Nome do Motor (ex.: Radar Jurídico Licitações)"
                        value={engName}
                        onChange={(e) => setEngName(e.target.value)}
                        required
                      />
                      <select
                        className="em-input"
                        value={engArea}
                        onChange={(e) => setEngArea(e.target.value)}
                      >
                        {areas.map((a) => (
                          <option key={a.id} value={a.slug}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      className="em-input"
                      placeholder="Descrição curta do objetivo pedagógico"
                      value={engDesc}
                      onChange={(e) => setEngDesc(e.target.value)}
                      required
                    />
                    <div>
                      <div style={{ fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                        Fontes Verificadas vinculadas:
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                        {[
                          'scielo',
                          'bdtd-ibict',
                          'oasisbr',
                          'openalex',
                          'crossref',
                          'doaj',
                          'arxiv',
                          'pubmed-ncbi',
                          'lexml',
                          'dados-gov-br',
                        ].map((slug) => {
                          const active = engSources.includes(slug);
                          return (
                            <button
                              key={slug}
                              type="button"
                              className={`em-demo-pill ${active ? 'em-demo-pill--active' : ''}`}
                              onClick={() =>
                                setEngSources((prev) =>
                                  active ? prev.filter((s) => s !== slug) : [...prev, slug],
                                )
                              }
                            >
                              {slug}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <textarea
                      className="em-textarea"
                      rows={3}
                      placeholder="Template de prompt / diretrizes editoriais"
                      value={engPrompt}
                      onChange={(e) => setEngPrompt(e.target.value)}
                      required
                    />
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <Button type="submit" size="sm" variant="primary">
                        Salvar Motor
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => setShowCreateEngine(false)}>
                        Cancelar
                      </Button>
                    </div>
                  </form>
                </Card>
              )}

              {showImport && (
                <Card padding="md">
                  <h3 style={{ margin: '0 0 0.5rem', fontSize: '1rem' }}>Importar Motor (JSON)</h3>
                  <form onSubmit={(e) => void handleImportJson(e)} className="em-stack-xs">
                    <textarea
                      className="em-textarea"
                      rows={5}
                      placeholder='{"name":"...","description":"...","areaSlug":"direito","sourceSlugs":["lexml"],"promptTemplate":"..."}'
                      value={importJsonText}
                      onChange={(e) => setImportJsonText(e.target.value)}
                      required
                    />
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <Button type="submit" size="sm" variant="primary">
                        Importar
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => setShowImport(false)}>
                        Cancelar
                      </Button>
                    </div>
                  </form>
                </Card>
              )}

              <div className="em-stack-sm">
                {engines.map((engine) => (
                  <Card key={engine.id} padding="md">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
                      <div>
                        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginBottom: '0.35rem' }}>
                          <Badge tone="accent">{engine.areaSlug}</Badge>
                          <Badge tone={engine.visibility === 'COMMUNITY_APPROVED' ? 'green' : 'neutral'}>
                            {engine.visibility}
                          </Badge>
                          <Badge tone="neutral" mono>
                            {engine.tokensUsed} tokens · {engine.unitsGeneratedCount} unid.
                          </Badge>
                        </div>
                        <h3 style={{ margin: '0 0 0.25rem', fontSize: '1.1rem' }}>{engine.name}</h3>
                        <p style={{ margin: '0 0 0.45rem', fontSize: '0.88rem', color: 'var(--em-text-secondary)' }}>
                          {engine.description}
                        </p>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                          {engine.sourceSlugs.map((s) => (
                            <Badge key={s} tone="neutral" mono>
                              {s}
                            </Badge>
                          ))}
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                        {onOpenEngineDetail && (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => onOpenEngineDetail(engine.id)}
                          >
                            <Sparkles size={13} />
                            Observabilidade &amp; Kanban
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant={onOpenEngineDetail ? 'secondary' : 'primary'}
                          onClick={() => {
                            setRunEngineId(runEngineId === engine.id ? null : engine.id);
                            setTestPreview(null);
                          }}
                        >
                          <Play size={13} />
                          Testar / Executar
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            editingEngineId === engine.id
                              ? setEditingEngineId(null)
                              : startEditEngine(engine)
                          }
                        >
                          Editar
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => void handleExportEngine(engine)}>
                          <Download size={13} />
                          JSON
                        </Button>
                        {engine.visibility === 'PRIVATE' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => void handleSubmitCommunity(engine.id)}
                          >
                            <Send size={13} />
                            Submeter à Comunidade
                          </Button>
                        )}
                      </div>
                    </div>

                    {editingEngineId === engine.id && (
                      <form
                        onSubmit={(e) => void handleSaveEditEngine(e)}
                        className="em-stack-xs"
                        style={{
                          marginTop: '0.85rem',
                          paddingTop: '0.85rem',
                          borderTop: '1px solid var(--em-border-hairline)',
                        }}
                      >
                        <strong style={{ fontSize: '0.9rem' }}>Editar Motor Editorial &amp; Versões de Prompt</strong>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.5rem' }}>
                          <input
                            className="em-input"
                            value={editEngName}
                            onChange={(e) => setEditEngName(e.target.value)}
                            placeholder="Nome do Motor"
                            required
                          />
                          <select
                            className="em-input"
                            value={editEngCadence}
                            onChange={(e) => setEditEngCadence(e.target.value as 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'MANUAL')}
                          >
                            <option value="WEEKLY">1x por semana</option>
                            <option value="BIWEEKLY">Quinzenal</option>
                            <option value="MONTHLY">Mensal</option>
                            <option value="MANUAL">Apenas Manual</option>
                          </select>
                          <input
                            className="em-input"
                            value={editEngVersion}
                            onChange={(e) => setEditEngVersion(e.target.value)}
                            placeholder="Versão do Prompt (ex: v1.1.0)"
                          />
                        </div>
                        <input
                          className="em-input"
                          value={editEngDesc}
                          onChange={(e) => setEditEngDesc(e.target.value)}
                          placeholder="Descrição"
                          required
                        />
                        <label className="em-field">
                          <span style={{ fontSize: '0.78rem' }}>Prompt 1 — Triagem e Extração (extraction_prompt)</span>
                          <textarea
                            className="em-textarea"
                            rows={2}
                            value={editEngExtraction}
                            onChange={(e) => setEditEngExtraction(e.target.value)}
                          />
                        </label>
                        <label className="em-field">
                          <span style={{ fontSize: '0.78rem' }}>Prompt 2 — Avaliação MRAC (mrac_scoring_prompt)</span>
                          <textarea
                            className="em-textarea"
                            rows={2}
                            value={editEngMrac}
                            onChange={(e) => setEditEngMrac(e.target.value)}
                          />
                        </label>
                        <label className="em-field">
                          <span style={{ fontSize: '0.78rem' }}>Prompt 3 — Síntese Pedagógica (synthesis_prompt)</span>
                          <textarea
                            className="em-textarea"
                            rows={3}
                            value={editEngSynthesis}
                            onChange={(e) => setEditEngSynthesis(e.target.value)}
                            required
                          />
                        </label>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                          <Button type="submit" size="sm" variant="primary">
                            Salvar Alterações
                          </Button>
                          <Button type="button" size="sm" variant="ghost" onClick={() => setEditingEngineId(null)}>
                            Cancelar
                          </Button>
                        </div>
                      </form>
                    )}

                    {runEngineId === engine.id && (
                      <form
                        onSubmit={(e) => void handleRunEngine(e)}
                        className="em-stack-xs"
                        style={{
                          marginTop: '0.85rem',
                          paddingTop: '0.85rem',
                          borderTop: '1px solid var(--em-border-hairline)',
                        }}
                      >
                        <strong style={{ fontSize: '0.9rem' }}>
                          Testar (Dry-Run) ou Executar Motor → Gerar Rascunho para Curadoria
                        </strong>
                        <input
                          className="em-input"
                          placeholder="Tema / Tópico da Unidade de Estudo (ex.: Nova Lei de Licitações e IA no setor público)"
                          value={runTopic}
                          onChange={(e) => setRunTopic(e.target.value)}
                          required
                        />
                        <input
                          className="em-input"
                          placeholder="Contexto curricular ou recorte adicional (opcional)"
                          value={runContext}
                          onChange={(e) => setRunContext(e.target.value)}
                        />
                        {testPreview && testPreview.engineId === engine.id && (
                          <div
                            style={{
                              padding: '0.7rem',
                              borderRadius: '6px',
                              background: 'var(--em-bg-subtle)',
                              border: '1px solid #2A594B',
                              fontSize: '0.82rem',
                            }}
                          >
                            <div>
                              <strong>Prévia Dry-Run ({testPreview.providerMode}):</strong>{' '}
                              {testPreview.previewSummary}
                            </div>
                            <div style={{ marginTop: '0.3rem', color: 'var(--em-text-muted)' }}>
                              MRAC estimado: <code>{testPreview.estimatedMracScore.toFixed(2)}</code> ·
                              Fontes validadas: {testPreview.matchedSources.map((s) => s.name).join(', ')}
                            </div>
                          </div>
                        )}
                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => void handleTestEngine(engine.id)}
                          >
                            Testar (Dry-Run)
                          </Button>
                          <Button type="submit" size="sm" variant="primary" disabled={running}>
                            {running ? 'Gerando Rascunho...' : 'Executar e Gerar Rascunho'}
                          </Button>
                          <Button type="button" size="sm" variant="ghost" onClick={() => setRunEngineId(null)}>
                            Cancelar
                          </Button>
                        </div>
                      </form>
                    )}
                  </Card>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: CREDITS & COMPLEMENTARY HOURS */}
          {tab === 'credits' && credits && (
            <div className="em-stack-md">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                <Card padding="md">
                  <div style={{ fontSize: '0.8rem', color: 'var(--em-text-muted)' }}>Status de Colaborador</div>
                  <div style={{ marginTop: '0.35rem' }}>
                    <Badge tone={credits.collaboratorStatus === 'APPROVED' ? 'green' : 'warning'}>
                      {credits.collaboratorStatus}
                    </Badge>
                  </div>
                </Card>
                <Card padding="md">
                  <div style={{ fontSize: '0.8rem', color: 'var(--em-text-muted)' }}>Unidades Validadas</div>
                  <div style={{ fontSize: '1.65rem', fontWeight: 700, fontFamily: 'var(--em-font-display)' }}>
                    {credits.approvedUnitsCount}
                  </div>
                </Card>
                <Card padding="md">
                  <div style={{ fontSize: '0.8rem', color: 'var(--em-text-muted)' }}>
                    Crédito Auditável (30 min / unidade)
                  </div>
                  <div style={{ fontSize: '1.65rem', fontWeight: 700, fontFamily: 'var(--em-font-display)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Clock size={20} color="#2A594B" />
                    {credits.totalCreditMinutes} min ({credits.totalCreditHours}h)
                  </div>
                </Card>
                <Card padding="md">
                  <div style={{ fontSize: '0.8rem', color: 'var(--em-text-muted)' }}>
                    Hash Público do Certificado
                  </div>
                  {credits.certificateHash ? (
                    <div style={{ marginTop: '0.35rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                      <code
                        style={{
                          fontFamily: 'var(--em-font-mono)',
                          fontSize: '0.88rem',
                          fontWeight: 700,
                          color: credits.certificateRevoked ? '#b42318' : '#2A594B',
                          wordBreak: 'break-all',
                        }}
                      >
                        {credits.certificateHash}
                      </code>
                      <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap' }}>
                        <Badge tone={credits.certificateRevoked ? 'error' : 'green'}>
                          {credits.certificateRevoked ? 'Revogado' : 'Verificável Publicamente'}
                        </Badge>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            void navigator.clipboard?.writeText(credits.certificateHash ?? '');
                            toast.success('Hash do certificado copiado!');
                          }}
                        >
                          Copiar Hash
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div style={{ marginTop: '0.35rem', fontSize: '0.82rem', color: 'var(--em-text-muted)' }}>
                      Aprove sua 1ª Unidade para gerar o hash verificável.
                    </div>
                  )}
                </Card>
              </div>

              <Card padding="md">
                <h3 style={{ margin: '0 0 0.65rem', fontSize: '1rem' }}>
                  Links de Crédito Nominal (exibidos nas Unidades que você aprovar)
                </h3>
                <form onSubmit={(e) => void handleSaveCreditsProfile(e)} className="em-stack-xs">
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.6rem' }}>
                    <input
                      className="em-input"
                      type="url"
                      placeholder="URL do Currículo Lattes"
                      value={lattesUrl}
                      onChange={(e) => setLattesUrl(e.target.value)}
                    />
                    <input
                      className="em-input"
                      type="url"
                      placeholder="URL do GitHub"
                      value={githubUrl}
                      onChange={(e) => setGithubUrl(e.target.value)}
                    />
                    <input
                      className="em-input"
                      type="url"
                      placeholder="URL do ORCID (ex.: https://orcid.org/0000-...)"
                      value={orcidUrl}
                      onChange={(e) => setOrcidUrl(e.target.value)}
                    />
                    <input
                      className="em-input"
                      type="url"
                      placeholder="URL do LinkedIn"
                      value={linkedinUrl}
                      onChange={(e) => setLinkedinUrl(e.target.value)}
                    />
                  </div>
                  <div>
                    <Button type="submit" size="sm" variant="primary">
                      Salvar Créditos Nominais
                    </Button>
                  </div>
                </form>
              </Card>

              <Card padding="md">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <h3 style={{ margin: 0, fontSize: '1rem' }}>Extrato Auditável de Horas Complementares</h3>
                  <Button size="sm" variant="secondary" onClick={handleExportStatement}>
                    <Download size={14} />
                    Exportar Extrato (JSON)
                  </Button>
                </div>
                {credits.statement.length === 0 ? (
                  <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--em-text-muted)' }}>
                    Nenhuma Unidade aprovada contabilizada ainda.
                  </p>
                ) : (
                  <div className="em-stack-xs">
                    {credits.statement.map((item) => (
                      <div
                        key={item.unitId}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '0.6rem 0.75rem',
                          borderRadius: '6px',
                          border: '1px solid var(--em-border-hairline)',
                          fontSize: '0.88rem',
                        }}
                      >
                        <div>
                          <Badge tone="green" mono style={{ marginRight: '0.5rem' }}>
                            {item.unitCode}
                          </Badge>
                          <strong>{item.unitTitle}</strong>{' '}
                          <span style={{ color: 'var(--em-text-muted)' }}>
                            · {new Date(item.curatedAt).toLocaleDateString('pt-BR')}
                          </span>
                        </div>
                        <Badge tone="accent" mono>
                          +{item.creditMinutes} min
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          )}

          {/* TAB 4: COLLABORATOR APPLICATION */}
          {tab === 'apply' && !isApprovedCollaborator && (
            <Card padding="lg">
              <h3 style={{ margin: '0 0 0.4rem', fontSize: '1.15rem' }}>
                Candidatura a Colaborador (Curador Voluntário)
              </h3>
              <p style={{ margin: '0 0 1rem', fontSize: '0.92rem', color: 'var(--em-text-secondary)' }}>
                Estudantes, Docentes e Autodidatas podem se candidatar para revisar rascunhos em áreas
                específicas, receber créditos nominais (Lattes/GitHub/LinkedIn) e acumular 30 minutos
                auditáveis de horas complementares por Unidade aprovada.
              </p>

              {user.collaboratorStatus === 'PENDING' ? (
                <Badge tone="warning">
                  Sua candidatura está em análise pelo Admin do Hub Central.
                </Badge>
              ) : (
                <form onSubmit={(e) => void handleApplyCollaborator(e)} className="em-stack-sm">
                  <div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                      Selecione as áreas de interesse para curadoria:
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                      {areas.map((a) => {
                        const active = appAreas.includes(a.slug);
                        return (
                          <button
                            key={a.id}
                            type="button"
                            className={`em-demo-pill ${active ? 'em-demo-pill--active' : ''}`}
                            onClick={() =>
                              setAppAreas((prev) =>
                                active ? prev.filter((s) => s !== a.slug) : [...prev, a.slug],
                              )
                            }
                          >
                            {a.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <textarea
                    className="em-textarea"
                    rows={3}
                    placeholder="Descreva sua formação, área de atuação e motivação para curadoria científica (mín. 15 caracteres)"
                    value={appMotivation}
                    onChange={(e) => setAppMotivation(e.target.value)}
                    required
                  />
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.6rem' }}>
                    <input
                      className="em-input"
                      type="url"
                      placeholder="Lattes URL (opcional)"
                      value={lattesUrl}
                      onChange={(e) => setLattesUrl(e.target.value)}
                    />
                    <input
                      className="em-input"
                      type="url"
                      placeholder="GitHub URL (opcional)"
                      value={githubUrl}
                      onChange={(e) => setGithubUrl(e.target.value)}
                    />
                    <input
                      className="em-input"
                      type="url"
                      placeholder="LinkedIn URL (opcional)"
                      value={linkedinUrl}
                      onChange={(e) => setLinkedinUrl(e.target.value)}
                    />
                  </div>
                  <div>
                    <Button type="submit" variant="primary" disabled={applying || appAreas.length === 0}>
                      {applying ? 'Enviando...' : 'Enviar Candidatura'}
                    </Button>
                  </div>
                </form>
              )}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
