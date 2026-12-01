import { useEffect, useMemo, useState } from 'react';
import { InfoNoticeBanner } from '../components/InfoNoticeBanner';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Database,
  FileText,
  Lock,
  Plus,
  Scale,
  ShieldCheck,
  Sliders,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AcademicProgramItem,
  AuthUserSummary,
  CurriculumComponentItem,
  EngineCadence,
  EngineSourceFilters,
  EngineWizardPreset,
  Locale,
  MracSixWeightsPct,
  OrganizationRole,
  SourceRequestType,
} from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { PageHeader } from '../components/ui/PageHeader';
import { useToast } from '../components/ui/ToastProvider';
import { editorialApi } from '../services/api';

interface EditorialEngineWizardPageProps {
  locale: Locale;
  authToken: string;
  user: AuthUserSummary;
  activeOrgId: string;
  activeOrgRole?: OrganizationRole | null;
  programs: AcademicProgramItem[];
  components: CurriculumComponentItem[];
  onCancel: () => void;
  onCreated: (engineId: string) => void;
}

const OFFICIAL_CONNECTORS: Array<{
  slug: string;
  name: string;
  kind: string;
  idBadge: string;
}> = [
  { slug: 'openalex', name: 'OpenAlex', kind: 'Científica Aberta', idBadge: 'DOI / OpenAlex ID' },
  { slug: 'crossref', name: 'Crossref', kind: 'Metadados DOI', idBadge: 'DOI' },
  { slug: 'scielo', name: 'SciELO', kind: 'Periódicos Brasil/LatAm', idBadge: 'DOI / SciELO ID' },
  { slug: 'doaj', name: 'DOAJ', kind: 'Periódicos Revisados OA', idBadge: 'DOI / ISSN' },
  { slug: 'arxiv', name: 'arXiv', kind: 'Preprints Científicos', idBadge: 'arXiv ID / DOI' },
  { slug: 'pubmed-ncbi', name: 'PubMed / NCBI', kind: 'Biomédica (NIH)', idBadge: 'PMID / DOI' },
  { slug: 'bdtd-ibict', name: 'BDTD / IBICT', kind: 'Teses e Dissertações BR', idBadge: 'URI IBICT' },
  { slug: 'oasisbr', name: 'Oasisbr', kind: 'Repositórios Abertos BR', idBadge: 'URI OAI-PMH' },
  { slug: 'lexml', name: 'LexML Brasil', kind: 'Legislação & Jurisprudência', idBadge: 'URN LexML' },
  { slug: 'dados-gov-br', name: 'dados.gov.br', kind: 'Dados Abertos Gov', idBadge: 'URI CKAN' },
  { slug: 'rss-atom', name: 'Feeds RSS / Atom', kind: 'Homologados', idBadge: 'GUID / URI' },
  { slug: 'oai-pmh', name: 'Repositórios OAI-PMH', kind: 'Metadados oai_dc', idBadge: 'OAI Identifier' },
];

const AREA_OPTIONS = [
  { slug: 'tecnologia-da-informacao', label: 'Tecnologia da Informação' },
  { slug: 'administracao', label: 'Administração' },
  { slug: 'direito', label: 'Direito' },
  { slug: 'medicina', label: 'Medicina' },
  { slug: 'jornalismo', label: 'Jornalismo' },
  { slug: 'geral', label: 'Geral / Interdisciplinar' },
];

const CADENCE_OPTIONS: Array<{
  value: EngineCadence;
  label: string;
  desc: string;
  recommended?: boolean;
}> = [
  {
    value: 'WEEKLY',
    label: '1x por semana',
    desc: 'Toda segunda-feira às 06h — equilíbrio ideal entre atualização e custo de tokens.',
    recommended: true,
  },
  {
    value: 'BIWEEKLY',
    label: 'Quinzenal',
    desc: 'Coleta nos dias 1 e 15 de cada mês às 06h.',
  },
  {
    value: 'MONTHLY',
    label: 'Mensal',
    desc: 'Coleta no dia 1 de cada mês às 06h.',
  },
  {
    value: 'MANUAL',
    label: 'Apenas Manual',
    desc: 'Sem agendamento automático; executa apenas sob demanda.',
  },
];

const MRAC_SLIDER_DEFS: Array<{
  key: keyof MracSixWeightsPct;
  label: string;
  hint: string;
}> = [
  {
    key: 'relevanciaFormativa',
    label: 'Relevância Formativa',
    hint: 'Impacto direto nas competências centrais do curso.',
  },
  {
    key: 'qualidadeEvidencia',
    label: 'Qualidade da Evidência',
    hint: 'Rigor metodológico, revisão por pares ou autoridade normativa (Nota < 2 retém no Radar).',
  },
  {
    key: 'impactoPotencial',
    label: 'Impacto Potencial',
    hint: 'Relevância científica, jurídica, clínica ou tecnológica.',
  },
  {
    key: 'complementacaoCurricular',
    label: 'Complementação Curricular',
    hint: 'Aderência e atualização frente à ementa / PPC vinculado.',
  },
  {
    key: 'potencialPedagogico',
    label: 'Potencial Pedagógico',
    hint: 'Aplicabilidade em sala de aula e atividades práticas.',
  },
  {
    key: 'atualidade',
    label: 'Atualidade',
    hint: 'Recência temporal da publicação ou norma.',
  },
];

const TERMS_VERSION = '2026.1-legal-editorial';

export function EditorialEngineWizardPage({
  authToken,
  user,
  activeOrgId,
  activeOrgRole = null,
  programs,
  components,
  onCancel,
  onCreated,
}: EditorialEngineWizardPageProps) {
  const toast = useToast();
  const isCloudMode = import.meta.env.VITE_DEPLOYMENT_MODE === 'cloud';
  const canCreateOnCloud =
    !isCloudMode ||
    Boolean(user.isHubAdmin) ||
    Boolean(user.cloudPlanActive) ||
    user.collaboratorStatus === 'APPROVED' ||
    activeOrgRole === 'FACULTY' ||
    activeOrgRole === 'ADMIN';
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [presets, setPresets] = useState<Record<string, EngineWizardPreset>>({});
  const [loadingPresets, setLoadingPresets] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Step 1 — Identity, Curriculum, Cadence
  const [areaSlug, setAreaSlug] = useState('tecnologia-da-informacao');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [linkedProgramIds, setLinkedProgramIds] = useState<string[]>([]);
  const [linkedComponentIds, setLinkedComponentIds] = useState<string[]>([]);
  const [curriculumContext, setCurriculumContext] = useState('');
  const [visibility, setVisibility] = useState<'PRIVATE' | 'COMMUNITY_PENDING'>('PRIVATE');
  const [cadence, setCadence] = useState<EngineCadence>('WEEKLY');
  const [runInitialTest, setRunInitialTest] = useState(true);

  // Step 2 — Sources, Filters & Source Request
  const [sourceSlugs, setSourceSlugs] = useState<string[]>(['openalex', 'arxiv', 'crossref', 'doaj']);
  const [languages, setLanguages] = useState<string[]>(['pt', 'en', 'es']);
  const [windowDays, setWindowDays] = useState(14);
  const [includeKeywordsInput, setIncludeKeywordsInput] = useState('');
  const [excludeKeywordsInput, setExcludeKeywordsInput] = useState('');
  const [openAccessOnly, setOpenAccessOnly] = useState(true);
  const [showSourceReqForm, setShowSourceReqForm] = useState(false);
  const [reqName, setReqName] = useState('');
  const [reqUrl, setReqUrl] = useState('');
  const [reqType, setReqType] = useState<SourceRequestType>('SCIENTIFIC_PORTAL');
  const [reqJustification, setReqJustification] = useState('');
  const [reqSending, setReqSending] = useState(false);
  const [reqConfirmationBanner, setReqConfirmationBanner] = useState<string | null>(null);

  // Step 3 — MRAC Weights
  const [mracWeights, setMracWeights] = useState<MracSixWeightsPct>({
    relevanciaFormativa: 25,
    qualidadeEvidencia: 25,
    impactoPotencial: 20,
    complementacaoCurricular: 15,
    potencialPedagogico: 10,
    atualidade: 5,
  });

  // Step 4 — Versioned Specialized Prompts
  const [promptVersion, setPromptVersion] = useState('v1.0.0');
  const [activePromptTab, setActivePromptTab] = useState<'extraction' | 'mrac' | 'synthesis'>(
    'extraction',
  );
  const [extractionPrompt, setExtractionPrompt] = useState('');
  const [mracScoringPrompt, setMracScoringPrompt] = useState('');
  const [synthesisPrompt, setSynthesisPrompt] = useState('');

  // Step 5 — Legal Terms Modal
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);

  useEffect(() => {
    if (!showTermsModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowTermsModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showTermsModal]);

  function applyPreset(preset: EngineWizardPreset) {
    setName(preset.defaultEngineName);
    setDescription(preset.defaultDescription);
    setCurriculumContext(preset.defaultCurriculumContext);
    setSourceSlugs(preset.recommendedSourceSlugs);
    setLanguages(preset.filters.languages);
    setWindowDays(preset.filters.windowDays);
    setIncludeKeywordsInput(preset.filters.includeKeywords.join(', '));
    setExcludeKeywordsInput(preset.filters.excludeKeywords.join(', '));
    setOpenAccessOnly(preset.filters.openAccessOnly !== false);
    setMracWeights({ ...preset.mracWeightsPct });
    setPromptVersion(preset.prompts.version);
    setExtractionPrompt(preset.prompts.extractionPrompt);
    setMracScoringPrompt(preset.prompts.mracScoringPrompt);
    setSynthesisPrompt(preset.prompts.synthesisPrompt);
  }

  useEffect(() => {
    let active = true;
    void editorialApi
      .getEnginePresets()
      .then((res) => {
        if (!active) return;
        setPresets(res);
        const initial = res['tecnologia-da-informacao'] ?? res.geral;
        if (initial) applyPreset(initial);
      })
      .catch(() => {
        toast.error('Não foi possível carregar presets de área.');
      })
      .finally(() => {
        if (active) setLoadingPresets(false);
      });
    return () => {
      active = false;
    };
  }, [toast]);

  function handleAreaChange(nextArea: string) {
    setAreaSlug(nextArea);
    const preset = presets[nextArea] ?? presets.geral;
    if (preset) {
      applyPreset(preset);
      toast.info(`Preset "${preset.areaName}" aplicado com fontes, pesos MRAC e prompts prontos.`);
    }
  }

  function toggleSource(slug: string) {
    setSourceSlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug],
    );
  }

  function toggleLanguage(lang: string) {
    setLanguages((prev) =>
      prev.includes(lang) ? prev.filter((l) => l !== lang) : [...prev, lang],
    );
  }

  function handleImportComponentSyllabus(componentId: string) {
    const comp = components.find((c) => c.id === componentId);
    if (!comp) return;
    if (!linkedComponentIds.includes(comp.id)) {
      setLinkedComponentIds((prev) => [...prev, comp.id]);
    }
    const snippet = `Disciplina: ${comp.code} — ${comp.name}\nEmenta: ${comp.syllabus}${comp.objectives ? `\nObjetivos: ${comp.objectives}` : ''}`;
    setCurriculumContext((prev) => (prev.includes(comp.code) ? prev : `${prev}\n\n${snippet}`.trim()));
    toast.success(`Ementa de "${comp.name}" importada para o contexto curricular.`);
  }

  async function handleSubmitSourceRequest(e: React.FormEvent) {
    e.preventDefault();
    setReqSending(true);
    try {
      await editorialApi.createSourceRequest(authToken, {
        name: reqName.trim(),
        officialUrl: reqUrl.trim(),
        sourceType: reqType,
        justification: reqJustification.trim(),
      });
      setReqConfirmationBanner(
        'Sua solicitação foi enviada para a administração da plataforma para validação técnica e jurídica. Entraremos em contato por e-mail assim que a fonte for homologada.',
      );
      setReqName('');
      setReqUrl('');
      setReqJustification('');
      setShowSourceReqForm(false);
      toast.success('Solicitação de nova fonte enviada com sucesso!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao enviar solicitação de fonte.');
    } finally {
      setReqSending(false);
    }
  }

  const totalMracWeight = useMemo(
    () =>
      mracWeights.relevanciaFormativa +
      mracWeights.qualidadeEvidencia +
      mracWeights.impactoPotencial +
      mracWeights.complementacaoCurricular +
      mracWeights.potencialPedagogico +
      mracWeights.atualidade,
    [mracWeights],
  );

  async function handleCreateEngine() {
    if (!termsAccepted) {
      setShowTermsModal(true);
      return;
    }
    if (sourceSlugs.length === 0) {
      toast.error('Selecione pelo menos uma fonte primária verificável na Etapa 2.');
      setStep(2);
      return;
    }

    setSubmitting(true);
    try {
      const filters: EngineSourceFilters = {
        languages: languages.length > 0 ? languages : ['pt', 'en', 'es'],
        windowDays,
        includeKeywords: includeKeywordsInput
          .split(',')
          .map((k) => k.trim())
          .filter(Boolean),
        excludeKeywords: excludeKeywordsInput
          .split(',')
          .map((k) => k.trim())
          .filter(Boolean),
        requirePersistentId: true,
        openAccessOnly,
      };

      const created = await editorialApi.createEngine(authToken, {
        name: name.trim(),
        description: description.trim(),
        areaSlug,
        organizationId: activeOrgId || undefined,
        sourceSlugs,
        promptTemplate: synthesisPrompt.trim() || extractionPrompt.trim(),
        promptVersion: promptVersion.trim() || 'v1.0.0',
        mracWeights: mracWeights as unknown as Record<string, number>,
        visibility,
        cadence,
        runInitialTest,
        curriculumContext: curriculumContext.trim() || undefined,
        linkedProgramIds,
        linkedComponentIds,
        filters,
        extractionPrompt: extractionPrompt.trim(),
        mracScoringPrompt: mracScoringPrompt.trim(),
        synthesisPrompt: synthesisPrompt.trim(),
        termsAccepted: true,
        termsVersion: TERMS_VERSION,
      });

      toast.success(
        runInitialTest
          ? `Motor "${created.name}" criado e Teste Inicial (3 pautas) executado pelos 4 Workers!`
          : `Motor "${created.name}" criado com sucesso!`,
      );
      onCreated(created.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar Motor Editorial.');
    } finally {
      setSubmitting(false);
    }
  }

  const stepsMeta = [
    { num: 1, title: 'Identidade & Cadência', icon: Sparkles },
    { num: 2, title: 'Fontes Verificáveis', icon: Database },
    { num: 3, title: 'Pesos MRAC', icon: Sliders },
    { num: 4, title: 'Prompts por Etapa', icon: FileText },
    { num: 5, title: 'Revisão & Termos', icon: ShieldCheck },
  ] as const;

  return (
    <div className="em-stack" style={{ gap: '1.25rem' }}>
      <PageHeader
        eyebrow="Estúdio Editorial · Novo Motor"
        title="Wizard de Criação de Motor Editorial"
        description="Configure em 5 etapas com presets prontos por área, fontes primárias verificáveis, régua MRAC, prompts especializados e conformidade legal."
        actions={
          <Button variant="secondary" size="sm" onClick={onCancel}>
            <ArrowLeft size={14} /> Voltar ao Estúdio
          </Button>
        }
      />

      <InfoNoticeBanner noticeId="economic-sustainability-engines" />

      {!canCreateOnCloud && (
        <Card
          style={{
            border: '1px solid #D97706',
            background: '#FFFBEB',
            color: '#92400E',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem', fontSize: '0.86rem' }}>
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
            <div>
              <strong>Criação de Motores na Cloud restrita ao seu perfil atual:</strong> na instância Cloud, a criação de motores exige Plano Cloud ativo, selo de Colaborador aprovado ou vínculo institucional (Docente/Admin). Você pode explorar o Wizard abaixo, mas para ativar o motor candidate-se a Colaborador no Estúdio Editorial ou solicite vínculo em Gestão &amp; Auditoria → Organizações &amp; Vínculos.
            </div>
          </div>
        </Card>
      )}

      {/* Stepper */}
      <Card>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))',
            gap: '0.5rem',
          }}
        >
          {stepsMeta.map((s) => {
            const Icon = s.icon;
            const active = step === s.num;
            const completed = step > s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => setStep(s.num)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.65rem 0.75rem',
                  borderRadius: '8px',
                  border: active
                    ? '2px solid var(--em-primary, #203D35)'
                    : '1px solid var(--em-border, #E5E3DC)',
                  background: active
                    ? 'rgba(32, 61, 53, 0.08)'
                    : completed
                      ? 'rgba(16, 185, 129, 0.06)'
                      : 'transparent',
                  cursor: 'pointer',
                  textAlign: 'left',
                  color: 'inherit',
                }}
              >
                <span
                  style={{
                    width: '24px',
                    height: '24px',
                    borderRadius: '999px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    background: active || completed ? '#203D35' : '#E5E3DC',
                    color: active || completed ? '#FFFFFF' : '#334155',
                    flexShrink: 0,
                  }}
                >
                  {completed ? <CheckCircle2 size={14} /> : s.num}
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                    <Icon size={13} /> {s.title}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </Card>

      {loadingPresets ? (
        <Card>
          <p className="em-muted">Carregando presets por Área do Conhecimento...</p>
        </Card>
      ) : (
        <Card>
          {/* ETAPA 1 */}
          {step === 1 && (
            <div className="em-stack" style={{ gap: '1.1rem' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.15rem' }}>
                  Etapa 1 — Identidade, Vínculo Curricular e Cadência de Pesquisa
                </h2>
                <p className="em-muted" style={{ margin: '0.25rem 0 0', fontSize: '0.86rem' }}>
                  Escolha a Área do Conhecimento para carregar um preset completo e ajuste conforme sua disciplina.
                </p>
              </div>

              <div className="em-grid-2">
                <label className="em-field">
                  <span>Área do Conhecimento (Preset automático)</span>
                  <select
                    className="em-input"
                    value={areaSlug}
                    onChange={(e) => handleAreaChange(e.target.value)}
                  >
                    {AREA_OPTIONS.map((a) => (
                      <option key={a.slug} value={a.slug}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="em-field">
                  <span>Nome do Motor Editorial</span>
                  <input
                    className="em-input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: Radar Científico — Engenharia de Software"
                    required
                  />
                </label>
              </div>

              <label className="em-field">
                <span>Descrição e Objetivo Editorial</span>
                <textarea
                  className="em-input"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </label>

              {/* Vínculo Curricular */}
              <div
                style={{
                  padding: '0.9rem',
                  borderRadius: '8px',
                  border: '1px solid var(--em-border, #E5E3DC)',
                  background: 'var(--em-surface-subtle, #FAF9F6)',
                  display: 'grid',
                  gap: '0.75rem',
                }}
              >
                <strong style={{ fontSize: '0.9rem' }}>Vínculo Curricular (PPC / Ementa)</strong>
                {programs.length > 0 && (
                  <div className="em-grid-2">
                    <label className="em-field">
                      <span>Vincular Curso cadastrado</span>
                      <select
                        className="em-input"
                        value={linkedProgramIds[0] ?? ''}
                        onChange={(e) =>
                          setLinkedProgramIds(e.target.value ? [e.target.value] : [])
                        }
                      >
                        <option value="">Nenhum curso selecionado</option>
                        {programs.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.code} — {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    {components.length > 0 && (
                      <label className="em-field">
                        <span>Importar ementa de Componente Curricular</span>
                        <select
                          className="em-input"
                          defaultValue=""
                          onChange={(e) => {
                            if (e.target.value) handleImportComponentSyllabus(e.target.value);
                          }}
                        >
                          <option value="">Selecione para importar ementa...</option>
                          {components.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.code} — {c.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                )}

                <label className="em-field">
                  <span>Texto da Ementa / PPC (usado na avaliação MRAC)</span>
                  <textarea
                    className="em-input"
                    rows={3}
                    value={curriculumContext}
                    onChange={(e) => setCurriculumContext(e.target.value)}
                    placeholder="Cole aqui a ementa, objetivos de aprendizagem ou tópicos do PPC..."
                  />
                </label>
              </div>

              {/* Visibilidade */}
              <div className="em-stack" style={{ gap: '0.45rem' }}>
                <strong style={{ fontSize: '0.9rem' }}>Visibilidade do Motor</strong>
                <div className="em-grid-2">
                  <label
                    style={{
                      display: 'flex',
                      gap: '0.6rem',
                      alignItems: 'flex-start',
                      padding: '0.75rem',
                      borderRadius: '8px',
                      border:
                        visibility === 'PRIVATE'
                          ? '2px solid #203D35'
                          : '1px solid var(--em-border, #E5E3DC)',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="radio"
                      name="visibility"
                      checked={visibility === 'PRIVATE'}
                      onChange={() => setVisibility('PRIVATE')}
                    />
                    <div>
                      <strong>Privado</strong>
                      <div className="em-muted" style={{ fontSize: '0.8rem' }}>
                        Apenas para minhas turmas e minha instância.
                      </div>
                    </div>
                  </label>
                  <label
                    style={{
                      display: 'flex',
                      gap: '0.6rem',
                      alignItems: 'flex-start',
                      padding: '0.75rem',
                      borderRadius: '8px',
                      border:
                        visibility === 'COMMUNITY_PENDING'
                          ? '2px solid #203D35'
                          : '1px solid var(--em-border, #E5E3DC)',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="radio"
                      name="visibility"
                      checked={visibility === 'COMMUNITY_PENDING'}
                      onChange={() => setVisibility('COMMUNITY_PENDING')}
                    />
                    <div>
                      <strong>Submeter para a aba Comunidade do Hub Central</strong>
                      <div className="em-muted" style={{ fontSize: '0.8rem' }}>
                        Licença aberta Apache 2.0, sem chaves de API ou dados privados — envia para fila de homologação.
                      </div>
                    </div>
                  </label>
                </div>
              </div>

              {/* Cadência */}
              <div className="em-stack" style={{ gap: '0.55rem' }}>
                <strong style={{ fontSize: '0.9rem' }}>Cadência de Pesquisa (Schedule)</strong>
                <div className="em-grid-2">
                  {CADENCE_OPTIONS.map((opt) => (
                    <label
                      key={opt.value}
                      style={{
                        display: 'flex',
                        gap: '0.6rem',
                        alignItems: 'flex-start',
                        padding: '0.75rem',
                        borderRadius: '8px',
                        border:
                          cadence === opt.value
                            ? '2px solid #203D35'
                            : '1px solid var(--em-border, #E5E3DC)',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="radio"
                        name="cadence"
                        checked={cadence === opt.value}
                        onChange={() => setCadence(opt.value)}
                      />
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                          <strong>{opt.label}</strong>
                          {opt.recommended && <Badge tone="green">Recomendado</Badge>}
                        </div>
                        <div className="em-muted" style={{ fontSize: '0.78rem', marginTop: '0.15rem' }}>
                          {opt.desc}
                        </div>
                      </div>
                    </label>
                  ))}
                </div>

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.6rem',
                    padding: '0.75rem 0.9rem',
                    borderRadius: '8px',
                    background: 'rgba(32, 61, 53, 0.07)',
                    border: '1px solid rgba(32, 61, 53, 0.25)',
                    cursor: 'pointer',
                    marginTop: '0.25rem',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={runInitialTest}
                    onChange={(e) => setRunInitialTest(e.target.checked)}
                  />
                  <div>
                    <strong>Executar Teste Inicial agora ao ativar o motor</strong>
                    <div className="em-muted" style={{ fontSize: '0.78rem' }}>
                      Dispara imediatamente uma coleta-piloto limitada a 3 pautas para você acompanhar os 4 Workers no Kanban agora mesmo.
                    </div>
                  </div>
                </label>
              </div>
            </div>
          )}

          {/* ETAPA 2 */}
          {step === 2 && (
            <div className="em-stack" style={{ gap: '1.1rem' }}>
              <InfoNoticeBanner noticeId="legal-copyright-open-sources" compact />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.15rem' }}>
                    Etapa 2 — Fontes Primárias Verificáveis &amp; Filtros
                  </h2>
                  <p className="em-muted" style={{ margin: '0.25rem 0 0', fontSize: '0.86rem' }}>
                    Conectores oficiais pré-marcados conforme a área. Todas as fontes exigem identificador persistente.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setShowSourceReqForm((v) => !v)}
                >
                  <Plus size={14} /> Solicitar outra fonte / repositório
                </Button>
              </div>

              {reqConfirmationBanner && (
                <div
                  style={{
                    padding: '0.85rem 1rem',
                    borderRadius: '8px',
                    background: '#ECFDF5',
                    border: '1px solid #6EE7B7',
                    color: '#065F46',
                    fontSize: '0.86rem',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.55rem',
                  }}
                >
                  <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <strong>Solicitação registrada!</strong> {reqConfirmationBanner} Você pode continuar a criação do motor normalmente com as fontes já homologadas abaixo.
                  </div>
                </div>
              )}

              {showSourceReqForm && (
                <form
                  onSubmit={(e) => void handleSubmitSourceRequest(e)}
                  style={{
                    padding: '1rem',
                    borderRadius: '8px',
                    border: '1px solid #203D35',
                    background: '#FAF9F6',
                    display: 'grid',
                    gap: '0.75rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: '0.92rem' }}>
                      Solicitar Nova Fonte / Repositório para Homologação
                    </strong>
                    <button
                      type="button"
                      onClick={() => setShowSourceReqForm(false)}
                      style={{ background: 'none', border: 'none', cursor: 'pointer' }}
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <div className="em-grid-2">
                    <label className="em-field">
                      <span>Nome da fonte / repositório</span>
                      <input
                        className="em-input"
                        required
                        minLength={3}
                        placeholder="Ex: Portal de Periódicos da UFBA"
                        value={reqName}
                        onChange={(e) => setReqName(e.target.value)}
                      />
                    </label>
                    <label className="em-field">
                      <span>URL oficial (API, RSS, OAI-PMH ou Portal)</span>
                      <input
                        className="em-input"
                        required
                        type="url"
                        placeholder="https://periodicos.ufba.br/index.php/..."
                        value={reqUrl}
                        onChange={(e) => setReqUrl(e.target.value)}
                      />
                    </label>
                  </div>
                  <label className="em-field">
                    <span>Tipo da Fonte</span>
                    <select
                      className="em-input"
                      value={reqType}
                      onChange={(e) => setReqType(e.target.value as SourceRequestType)}
                    >
                      <option value="SCIENTIFIC_PORTAL">Revista / Portal Científico</option>
                      <option value="PUBLIC_LEGISLATION">Órgão Público / Legislação</option>
                      <option value="OPEN_DATA">Base de Dados Abertos</option>
                      <option value="RSS_OAI">Feed RSS / OAI-PMH</option>
                    </select>
                  </label>
                  <label className="em-field">
                    <span>Justificativa acadêmica breve</span>
                    <textarea
                      className="em-input"
                      rows={2}
                      required
                      minLength={10}
                      placeholder="Explique a relevância da fonte para sua área/curso..."
                      value={reqJustification}
                      onChange={(e) => setReqJustification(e.target.value)}
                    />
                  </label>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <Button type="submit" size="sm" disabled={reqSending}>
                      {reqSending ? 'Enviando...' : 'Enviar Solicitação à Administração'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setShowSourceReqForm(false)}
                    >
                      Cancelar
                    </Button>
                  </div>
                </form>
              )}

              {/* Grid of official connectors */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                  gap: '0.65rem',
                }}
              >
                {OFFICIAL_CONNECTORS.map((c) => {
                  const checked = sourceSlugs.includes(c.slug);
                  return (
                    <label
                      key={c.slug}
                      style={{
                        display: 'flex',
                        gap: '0.55rem',
                        alignItems: 'flex-start',
                        padding: '0.7rem',
                        borderRadius: '8px',
                        border: checked
                          ? '2px solid #203D35'
                          : '1px solid var(--em-border, #E5E3DC)',
                        background: checked ? 'rgba(32, 61, 53, 0.05)' : 'transparent',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSource(c.slug)}
                      />
                      <div>
                        <strong style={{ fontSize: '0.86rem' }}>{c.name}</strong>
                        <div className="em-muted" style={{ fontSize: '0.74rem' }}>
                          {c.kind}
                        </div>
                        <Badge tone="neutral" style={{ marginTop: '0.25rem', fontSize: '0.68rem' }}>
                          {c.idBadge}
                        </Badge>
                      </div>
                    </label>
                  );
                })}
              </div>

              {/* Filters */}
              <div
                style={{
                  padding: '0.9rem',
                  borderRadius: '8px',
                  border: '1px solid var(--em-border, #E5E3DC)',
                  display: 'grid',
                  gap: '0.75rem',
                }}
              >
                <strong style={{ fontSize: '0.9rem' }}>Filtros Pré-configurados</strong>
                <div className="em-grid-2">
                  <div>
                    <span style={{ fontSize: '0.82rem', fontWeight: 500, display: 'block', marginBottom: '0.35rem' }}>
                      Idiomas aceitos
                    </span>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      {['pt', 'en', 'es'].map((l) => (
                        <label
                          key={l}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.84rem' }}
                        >
                          <input
                            type="checkbox"
                            checked={languages.includes(l)}
                            onChange={() => toggleLanguage(l)}
                          />
                          {l.toUpperCase()}
                        </label>
                      ))}
                    </div>
                  </div>
                  <label className="em-field">
                    <span>Janela temporal (últimos dias)</span>
                    <input
                      className="em-input"
                      type="number"
                      min={1}
                      max={365}
                      value={windowDays}
                      onChange={(e) => setWindowDays(Number(e.target.value) || 14)}
                    />
                  </label>
                </div>

                <div className="em-grid-2">
                  <label className="em-field">
                    <span>Palavras-chave de inclusão (separadas por vírgula)</span>
                    <input
                      className="em-input"
                      value={includeKeywordsInput}
                      onChange={(e) => setIncludeKeywordsInput(e.target.value)}
                    />
                  </label>
                  <label className="em-field">
                    <span>Palavras-chave de exclusão (separadas por vírgula)</span>
                    <input
                      className="em-input"
                      value={excludeKeywordsInput}
                      onChange={(e) => setExcludeKeywordsInput(e.target.value)}
                    />
                  </label>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.6rem 0.8rem',
                    borderRadius: '6px',
                    background: '#FEF3C7',
                    color: '#92400E',
                    fontSize: '0.8rem',
                  }}
                >
                  <Lock size={15} />
                  <span>
                    <strong>Trava obrigatória ativa:</strong>{' '}
                    <code>requirePersistentId: true</code> — somente fontes com DOI, URI canônica, ISSN, PMID, arXiv ID ou URN LexML são aprovadas.
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* ETAPA 3 */}
          {step === 3 && (
            <div className="em-stack" style={{ gap: '1.1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.15rem' }}>
                    Etapa 3 — Régua de Filtragem e Pesos da MRAC
                  </h2>
                  <p className="em-muted" style={{ margin: '0.25rem 0 0', fontSize: '0.86rem' }}>
                    Ajuste os pesos da Matriz de Relevância Acadêmico-Curricular (MRAC). Soma recomendada: 100%.
                  </p>
                </div>
                <Badge tone={totalMracWeight === 100 ? 'green' : 'warning'}>
                  Soma dos pesos: {totalMracWeight}%
                </Badge>
              </div>

              <div className="em-stack" style={{ gap: '0.85rem' }}>
                {MRAC_SLIDER_DEFS.map((item) => (
                  <div
                    key={item.key}
                    style={{
                      padding: '0.75rem',
                      borderRadius: '8px',
                      border: '1px solid var(--em-border, #E5E3DC)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                      <strong>{item.label}</strong>
                      <strong style={{ fontFamily: '"IBM Plex Mono", monospace' }}>
                        {mracWeights[item.key]}%
                      </strong>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={50}
                      step={5}
                      value={mracWeights[item.key]}
                      onChange={(e) =>
                        setMracWeights((prev) => ({
                          ...prev,
                          [item.key]: Number(e.target.value),
                        }))
                      }
                      style={{ width: '100%' }}
                    />
                    <div className="em-muted" style={{ fontSize: '0.77rem' }}>
                      {item.hint}
                    </div>
                  </div>
                ))}
              </div>

              {/* Automatic cutoffs */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: '0.65rem',
                }}
              >
                <div style={{ padding: '0.75rem', borderRadius: '8px', background: '#ECFDF5', border: '1px solid #A7F3D0' }}>
                  <strong style={{ color: '#065F46', fontSize: '0.86rem' }}>MRAC &ge; 75</strong>
                  <div style={{ fontSize: '0.78rem', color: '#047857' }}>Rascunho Prioritário (sintetizado imediatamente)</div>
                </div>
                <div style={{ padding: '0.75rem', borderRadius: '8px', background: '#EFF6FF', border: '1px solid #BFDBFE' }}>
                  <strong style={{ color: '#1E40AF', fontSize: '0.86rem' }}>55 – 74,99</strong>
                  <div style={{ fontSize: '0.78rem', color: '#1D4ED8' }}>Rascunho Ordinário (fila pública de curadoria)</div>
                </div>
                <div style={{ padding: '0.75rem', borderRadius: '8px', background: '#F3F4F6', border: '1px solid #D1D5DB' }}>
                  <strong style={{ color: '#374151', fontSize: '0.86rem' }}>&lt; 55 ou Qualidade &lt; 2</strong>
                  <div style={{ fontSize: '0.78rem', color: '#4B5563' }}>Retido no Radar (não consome tokens de síntese)</div>
                </div>
              </div>
            </div>
          )}

          {/* ETAPA 4 */}
          {step === 4 && (
            <div className="em-stack" style={{ gap: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.15rem' }}>
                    Etapa 4 — Prompts Versionados por Etapa do Pipeline
                  </h2>
                  <p className="em-muted" style={{ margin: '0.25rem 0 0', fontSize: '0.86rem' }}>
                    Cada etapa com IA utiliza um prompt dedicado e auditável (salvo em <code>prompt_versions</code>).
                  </p>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem' }}>
                  <span>Versão:</span>
                  <input
                    className="em-input"
                    value={promptVersion}
                    onChange={(e) => setPromptVersion(e.target.value)}
                    style={{ width: '110px', fontFamily: '"IBM Plex Mono", monospace' }}
                  />
                </label>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <Button
                  type="button"
                  size="sm"
                  variant={activePromptTab === 'extraction' ? 'primary' : 'secondary'}
                  onClick={() => setActivePromptTab('extraction')}
                >
                  1. Triagem &amp; Extração (extraction_prompt)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={activePromptTab === 'mrac' ? 'primary' : 'secondary'}
                  onClick={() => setActivePromptTab('mrac')}
                >
                  2. Avaliação MRAC (mrac_scoring_prompt)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={activePromptTab === 'synthesis' ? 'primary' : 'secondary'}
                  onClick={() => setActivePromptTab('synthesis')}
                >
                  3. Síntese Pedagógica (synthesis_prompt)
                </Button>
              </div>

              {activePromptTab === 'extraction' && (
                <label className="em-field">
                  <span>Prompt 1 — Triagem e Extração de Evidências (Anti-Prompt Injection)</span>
                  <textarea
                    className="em-input"
                    rows={10}
                    value={extractionPrompt}
                    onChange={(e) => setExtractionPrompt(e.target.value)}
                    style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: '0.8rem' }}
                  />
                </label>
              )}

              {activePromptTab === 'mrac' && (
                <label className="em-field">
                  <span>Prompt 2 — Avaliação Curricular e Pontuação MRAC (JSON estrito 0–4)</span>
                  <textarea
                    className="em-input"
                    rows={10}
                    value={mracScoringPrompt}
                    onChange={(e) => setMracScoringPrompt(e.target.value)}
                    style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: '0.8rem' }}
                  />
                </label>
              )}

              {activePromptTab === 'synthesis' && (
                <label className="em-field">
                  <span>Prompt 3 — Síntese da Unidade de Estudo (Acionado apenas para MRAC &ge; 55)</span>
                  <textarea
                    className="em-input"
                    rows={10}
                    value={synthesisPrompt}
                    onChange={(e) => setSynthesisPrompt(e.target.value)}
                    style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: '0.8rem' }}
                  />
                </label>
              )}
            </div>
          )}

          {/* ETAPA 5 */}
          {step === 5 && (
            <div className="em-stack" style={{ gap: '1.1rem' }}>
              <InfoNoticeBanner noticeId="legal-copyright-open-sources" compact />
              <div>
                <h2 style={{ margin: 0, fontSize: '1.15rem' }}>
                  Etapa 5 — Revisão, Declaração Legal e Ativação
                </h2>
                <p className="em-muted" style={{ margin: '0.25rem 0 0', fontSize: '0.86rem' }}>
                  Confira todas as configurações e leia o Termo de Uso Ético e Conformidade Legal para ativar o motor.
                </p>
              </div>

              {/* Summary Grid */}
              <div className="em-grid-2">
                <div style={{ padding: '0.85rem', borderRadius: '8px', border: '1px solid var(--em-border, #E5E3DC)' }}>
                  <div className="em-muted" style={{ fontSize: '0.75rem' }}>MOTOR &amp; CADÊNCIA</div>
                  <strong style={{ display: 'block', marginTop: '0.2rem' }}>{name}</strong>
                  <div style={{ fontSize: '0.82rem', marginTop: '0.3rem' }}>
                    Área: <Badge tone="accent">{areaSlug}</Badge> · Visibilidade:{' '}
                    <Badge tone="neutral">
                      {visibility === 'PRIVATE' ? 'Privado' : 'Candidato à Comunidade'}
                    </Badge>
                  </div>
                  <div style={{ fontSize: '0.82rem', marginTop: '0.35rem' }}>
                    Cadência:{' '}
                    <strong>
                      {CADENCE_OPTIONS.find((c) => c.value === cadence)?.label}
                    </strong>{' '}
                    {runInitialTest ? '+ Teste Inicial (3 pautas agora)' : ''}
                  </div>
                </div>

                <div style={{ padding: '0.85rem', borderRadius: '8px', border: '1px solid var(--em-border, #E5E3DC)' }}>
                  <div className="em-muted" style={{ fontSize: '0.75rem' }}>FONTES &amp; PROMPTS</div>
                  <div style={{ fontSize: '0.82rem', marginTop: '0.25rem' }}>
                    Fontes ({sourceSlugs.length}):{' '}
                    <strong>{sourceSlugs.join(', ')}</strong>
                  </div>
                  <div style={{ fontSize: '0.82rem', marginTop: '0.3rem' }}>
                    Versão dos 3 Prompts:{' '}
                    <code style={{ fontFamily: '"IBM Plex Mono", monospace' }}>{promptVersion}</code>
                  </div>
                  <div style={{ fontSize: '0.82rem', marginTop: '0.3rem' }}>
                    Pesos MRAC: {mracWeights.relevanciaFormativa}/{mracWeights.qualidadeEvidencia}/
                    {mracWeights.impactoPotencial}/{mracWeights.complementacaoCurricular}/
                    {mracWeights.potencialPedagogico}/{mracWeights.atualidade}% (Total {totalMracWeight}%)
                  </div>
                </div>
              </div>

              {/* Blocking Legal Declaration */}
              <div
                style={{
                  padding: '1rem',
                  borderRadius: '8px',
                  border: termsAccepted ? '2px solid #059669' : '2px solid #D97706',
                  background: termsAccepted ? '#ECFDF5' : '#FFFBEB',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.85rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', flex: '1 1 320px' }}>
                  <input
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={() => {
                      if (!termsAccepted) {
                        setShowTermsModal(true);
                      } else {
                        setTermsAccepted(false);
                      }
                    }}
                    style={{ marginTop: '4px', cursor: 'pointer' }}
                  />
                  <div>
                    <strong style={{ fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Scale size={16} />
                      Li e concordo com os Termos de Uso Ético, Direitos Autorais e Conformidade Legal dos Motores Editoriais
                    </strong>
                    <div className="em-muted" style={{ fontSize: '0.78rem', marginTop: '0.2rem' }}>
                      {termsAccepted
                        ? `Aceite confirmado (versão ${TERMS_VERSION}) — pronto para ativar.`
                        : 'Obrigatório abrir e confirmar os termos antes de criar o Motor Editorial.'}
                    </div>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={termsAccepted ? 'secondary' : 'primary'}
                  onClick={() => setShowTermsModal(true)}
                >
                  {termsAccepted ? 'Rever Termos' : 'Ler Termos e Confirmar'}
                </Button>
              </div>
            </div>
          )}

          {/* Footer Navigation */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: '1.5rem',
              paddingTop: '1rem',
              borderTop: '1px solid var(--em-border, #E5E3DC)',
            }}
          >
            <Button
              type="button"
              variant="secondary"
              disabled={step === 1}
              onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4 | 5) : s))}
            >
              <ArrowLeft size={14} /> Etapa Anterior
            </Button>

            {step < 5 ? (
              <Button
                type="button"
                onClick={() => {
                  if (step === 1 && (!name.trim() || !description.trim())) {
                    toast.error('Preencha o nome e a descrição do Motor Editorial antes de avançar.');
                    return;
                  }
                  if (step === 2 && sourceSlugs.length === 0) {
                    toast.error('Selecione ao menos uma fonte verificável antes de avançar.');
                    return;
                  }
                  if (step === 3) {
                    const sum =
                      mracWeights.relevanciaFormativa +
                      mracWeights.qualidadeEvidencia +
                      mracWeights.impactoPotencial +
                      mracWeights.complementacaoCurricular +
                      mracWeights.potencialPedagogico +
                      mracWeights.atualidade;
                    if (sum !== 100) {
                      toast.error(`A soma dos 6 pesos da MRAC deve ser exatamente 100% (atual: ${sum}%).`);
                      return;
                    }
                  }
                  setStep((s) => (s < 5 ? ((s + 1) as 1 | 2 | 3 | 4 | 5) : s));
                }}
              >
                Próxima Etapa <ArrowRight size={14} />
              </Button>
            ) : (
              <Button
                type="button"
                disabled={!termsAccepted || submitting}
                onClick={() => void handleCreateEngine()}
              >
                <Sparkles size={15} />{' '}
                {submitting
                  ? 'Criando Motor e executando Teste Inicial...'
                  : runInitialTest
                    ? 'Criar Motor Editorial e Iniciar Teste'
                    : 'Criar Motor Editorial'}
              </Button>
            )}
          </div>
        </Card>
      )}

      {/* Modal / Popup Obrigatório de Termos Legais */}
      {showTermsModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-terms-modal-title"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            background: 'rgba(15, 23, 42, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <div
            style={{
              background: '#FFFFFF',
              color: '#0F172A',
              borderRadius: '12px',
              maxWidth: '640px',
              width: '100%',
              boxShadow: '0 24px 48px rgba(0, 0, 0, 0.25)',
              display: 'flex',
              flexDirection: 'column',
              maxHeight: '85vh',
            }}
          >
            <div
              style={{
                padding: '1rem 1.25rem',
                borderBottom: '1px solid #E5E3DC',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Scale size={18} color="#203D35" />
                <h3 id="legal-terms-modal-title" style={{ margin: 0, fontSize: '1.05rem' }}>
                  Termos de Uso Ético, Direitos Autorais e Conformidade Legal
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <div
              style={{
                padding: '1.25rem',
                overflowY: 'auto',
                display: 'grid',
                gap: '0.85rem',
                fontSize: '0.88rem',
                lineHeight: 1.55,
              }}
            >
              <p style={{ margin: 0 }}>
                Ao criar e ativar um <strong>Motor Editorial na Plataforma Ementaris</strong> (versão{' '}
                <code>{TERMS_VERSION}</code>), o responsável declara estar ciente e compromete-se integralmente com as seguintes diretrizes:
              </p>

              <div style={{ padding: '0.75rem', background: '#FAF9F6', borderRadius: '8px', border: '1px solid #E5E3DC' }}>
                <strong>1. Uso Exclusivo de Bases Públicas e APIs Oficiais</strong>
                <p style={{ margin: '0.3rem 0 0' }}>
                  O motor utilizará exclusivamente bases públicas, APIs oficiais homologadas, feeds RSS/Atom e repositórios abertos (OAI-PMH) em estrita conformidade com os termos de serviço e limites de taxa de cada provedor, sendo expressamente vedado burlar paywalls, captchas ou controles de acesso.
                </p>
              </div>

              <div style={{ padding: '0.75rem', background: '#FAF9F6', borderRadius: '8px', border: '1px solid #E5E3DC' }}>
                <strong>2. Respeito à Lei de Direitos Autorais (Lei nº 9.610/1998)</strong>
                <p style={{ margin: '0.3rem 0 0' }}>
                  A extração automatizada limita-se a metadados bibliográficos e trechos estritamente necessários à citação acadêmica (Art. 46, III, da Lei nº 9.610/1998), com atribuição explícita de autoria, veículo e identificador persistente (DOI, URI, ISSN ou URN LexML).
                </p>
              </div>

              <div style={{ padding: '0.75rem', background: '#FAF9F6', borderRadius: '8px', border: '1px solid #E5E3DC' }}>
                <strong>3. Conformidade com a LGPD (Lei nº 13.709/2018)</strong>
                <p style={{ margin: '0.3rem 0 0' }}>
                  É estritamente proibida a coleta, indexação ou submissão a modelos de IA de dados pessoais sensíveis, informações sigilosas, dados clínicos identificáveis ou documentos internos protegidos por sigilo legal ou institucional.
                </p>
              </div>

              <div style={{ padding: '0.75rem', background: '#FAF9F6', borderRadius: '8px', border: '1px solid #E5E3DC' }}>
                <strong>4. Curadoria Humana Obrigatória (Human-in-the-Loop)</strong>
                <p style={{ margin: '0.3rem 0 0' }}>
                  Nenhum material gerado pelo Motor Editorial será publicado diretamente no Feed Oficial. Todas as Unidades de Estudo sintetizadas ingressam obrigatoriamente na Fila Pública de Rascunhos para revisão, verificação factual e validação humana auditável.
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.78rem', color: '#475569' }}>
                <AlertCircle size={14} />
                <span>
                  O aceite será registrado com data/hora (<code>terms_accepted_at</code>) e versão (<code>terms_version</code>) na trilha de auditoria.
                </span>
              </div>
            </div>

            <div
              style={{
                padding: '0.9rem 1.25rem',
                borderTop: '1px solid #E5E3DC',
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '0.6rem',
              }}
            >
              <Button type="button" variant="secondary" onClick={() => setShowTermsModal(false)}>
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setTermsAccepted(true);
                  setShowTermsModal(false);
                  toast.success('Termos de Uso Ético e Conformidade Legal aceitos!');
                }}
              >
                <CheckCircle2 size={15} /> Confirmar e Aceitar Termos
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
