import { useEffect, useState } from 'react';
import { InfoNoticeBanner } from '../components/InfoNoticeBanner';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  HelpCircle,
  Info,
  Loader2,
  Plus,
  Save,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AuthUserSummary,
  CurationChecklist,
  CurationDraftDetail,
  CurationEditsPayload,
  Locale,
  StudyUnitInterpretation,
  StudyUnitUncertainty,
  StudyUnitVerifiedFact,
} from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { PageHeader } from '../components/ui/PageHeader';
import { useToast } from '../components/ui/ToastProvider';
import { editorialApi } from '../services/api';

interface CurationWorkbenchPageProps {
  unitId: string;
  locale: Locale;
  authToken: string;
  user: AuthUserSummary;
  onBackToQueue: () => void;
  onApproved: (unitCode: string) => void;
}

export function CurationWorkbenchPage({
  unitId,
  locale,
  authToken,
  user,
  onBackToQueue,
  onApproved,
}: CurationWorkbenchPageProps) {
  const isPt = locale === 'pt';
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<CurationDraftDetail | null>(null);
  const [guideOpen, setGuideOpen] = useState(true);

  // Form State (Edits)
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [argumentation, setArgumentation] = useState('');
  const [practicalActivity, setPracticalActivity] = useState('');
  const [curatorNotes, setCuratorNotes] = useState('');
  const [verifiedFacts, setVerifiedFacts] = useState<StudyUnitVerifiedFact[]>([]);
  const [interpretations, setInterpretations] = useState<StudyUnitInterpretation[]>([]);
  const [uncertainties, setUncertainties] = useState<StudyUnitUncertainty[]>([]);

  // 4 Blocking Checklist Items
  const [checklist, setChecklist] = useState<CurationChecklist>({
    sourceExists: false,
    metadataChecked: false,
    excerptSupportsClaim: false,
    curriculumAdherence: false,
  });

  // Action states
  const [decisionNote, setDecisionNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    editorialApi
      .getCurationDraft(authToken, unitId)
      .then((res) => {
        if (cancelled) return;
        setDetail(res);
        setTitle(res.unit.title);
        setSummary(res.unit.summary);
        setArgumentation(res.unit.argumentation);
        setPracticalActivity(res.unit.practicalActivity || '');
        setCuratorNotes(res.unit.curatorNotes || '');
        setVerifiedFacts(res.unit.verifiedFacts || []);
        setInterpretations(res.unit.interpretations || []);
        setUncertainties(res.unit.uncertainties || []);
      })
      .catch((err) => {
        if (cancelled) return;
        toast.error(err instanceof Error ? err.message : 'Erro ao carregar rascunho para curadoria.');
        onBackToQueue();
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authToken, unitId, onBackToQueue, toast]);

  const isChecklistComplete =
    checklist.sourceExists &&
    checklist.metadataChecked &&
    checklist.excerptSupportsClaim &&
    checklist.curriculumAdherence;

  const handleApprove = async () => {
    if (!isChecklistComplete) {
      toast.error(
        isPt
          ? 'Checklist incompleto: confirme os 4 itens anti-abuso antes de aprovar.'
          : 'Incomplete checklist: confirm all 4 anti-abuse items.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const edits: CurationEditsPayload = {
        title: title.trim(),
        summary: summary.trim(),
        argumentation: argumentation.trim(),
        practicalActivity: practicalActivity.trim() || undefined,
        curatorNotes: curatorNotes.trim() || undefined,
        verifiedFacts,
        interpretations,
        uncertainties,
      };

      const res = await editorialApi.reviewStudyUnit(authToken, unitId, {
        decision: 'APPROVE',
        checklist,
        note: decisionNote.trim() || undefined,
        edits,
        publishToFederation: true,
      });

      toast.success(
        isPt
          ? `Unidade ${res.code} aprovada e publicada no Feed com sucesso! +30 min em certificado auditável.`
          : `Unit ${res.code} approved and published to Feed! +30 min in certificate.`,
      );
      onApproved(res.code);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao aprovar rascunho.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!rejectReason.trim()) {
      toast.error(isPt ? 'Informe o motivo da rejeição.' : 'Provide rejection reason.');
      return;
    }

    setSubmitting(true);
    try {
      await editorialApi.reviewStudyUnit(authToken, unitId, {
        decision: 'REJECT',
        note: rejectReason.trim(),
      });
      toast.info(isPt ? 'Rascunho rejeitado.' : 'Draft rejected.');
      setShowRejectModal(false);
      onBackToQueue();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao rejeitar rascunho.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !detail) {
    return (
      <Card padding="lg">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <Loader2 size={18} className="em-spin" />
          <p style={{ margin: 0, color: 'var(--em-text-muted)' }}>
            Carregando editor da bancada de curadoria e evidências da fonte...
          </p>
        </div>
      </Card>
    );
  }

  const { unit, evidence, aiOriginalSnapshot } = detail;

  return (
    <div className="em-stack-lg" style={{ paddingBottom: '3rem' }}>
      <InfoNoticeBanner noticeId="complementary-hours-certification" />
      <PageHeader
        eyebrow={`Bancada de Curadoria Humana · ${unit.areaName}`}
        title={`Revisão Editorial: ${unit.code}`}
        description="Edite livremente o rascunho gerado pela IA, adicione suas notas pedagógicas e confira o checklist anti-abuso antes de publicar no Feed oficial."
        actions={
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="secondary" size="sm" onClick={onBackToQueue}>
              <ArrowLeft size={14} /> Fila de Curadoria
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={submitting || !isChecklistComplete}
              onClick={() => void handleApprove()}
            >
              {submitting ? (
                <>
                  <Loader2 size={14} className="em-spin" /> Publicando...
                </>
              ) : (
                <>
                  <CheckCircle2 size={14} /> Aprovar e Publicar no Feed
                </>
              )}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={submitting}
              onClick={() => setShowRejectModal(true)}
              style={{ color: 'var(--em-danger, #b42318)' }}
            >
              <X size={14} /> Rejeitar
            </Button>
          </div>
        }
      />

      {/* Guia Interativo de Curadoria (4 Passos) — Colapsável */}
      <Card
        padding="md"
        style={{
          borderLeft: '4px solid var(--em-accent-text, #0284C7)',
          background: 'var(--em-bg-subtle, #F8FAFC)',
          color: 'var(--em-text-primary, #0F172A)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            cursor: 'pointer',
          }}
          onClick={() => setGuideOpen((v) => !v)}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Sparkles size={16} color="var(--em-accent-text, #0284C7)" />
            <strong style={{ fontSize: '0.92rem', color: 'var(--em-text-primary, #0F172A)' }}>
              Guia Metodológico de Curadoria Humana (Human-in-the-Loop)
            </strong>
          </div>
          <Button variant="ghost" size="sm" type="button">
            {guideOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </Button>
        </div>

        {guideOpen && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '0.85rem',
              marginTop: '0.85rem',
              fontSize: '0.82rem',
              lineHeight: 1.5,
              borderTop: '1px solid var(--em-border-hairline, #E2E8F0)',
              paddingTop: '0.75rem',
              color: 'var(--em-text-secondary, #475569)',
            }}
          >
            <div>
              <strong style={{ color: 'var(--em-accent-text, #0284C7)', display: 'block', marginBottom: '0.2rem' }}>
                1. Autenticidade da Fonte
              </strong>
              Verifique na coluna esquerda se o DOI/URI ou link oficial abre diretamente o documento primário.
            </div>
            <div>
              <strong style={{ color: 'var(--em-accent-text, #0284C7)', display: 'block', marginBottom: '0.2rem' }}>
                2. Fatos vs. Evidências
              </strong>
              Compare cada afirmação de fato com o resumo original. Ajuste distorções ou generalizações indevidas.
            </div>
            <div>
              <strong style={{ color: 'var(--em-accent-text, #0284C7)', display: 'block', marginBottom: '0.2rem' }}>
                3. Alinhamento Pedagógico
              </strong>
              Edite as interpretações pedagógicas, explicite as incertezas metodológicas e adicione suas notas.
            </div>
            <div>
              <strong style={{ color: 'var(--em-accent-text, #0284C7)', display: 'block', marginBottom: '0.2rem' }}>
                4. Checklist & Crédito
              </strong>
              Marque os 4 itens bloqueantes do checklist. Sua autoria nominal será creditada com certificado auditável.
            </div>
          </div>
        )}
      </Card>

      {/* Layout Duas Colunas: Evidências Originais (Esquerda) × Editor Completo (Direita) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: '1.25rem',
          alignItems: 'start',
        }}
      >
        {/* Coluna 1: Evidências Originais e Lastro */}
        <div className="em-stack-md">
          <Card padding="md">
            <h3 style={{ margin: '0 0 0.65rem', fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--em-text-primary)' }}>
              <BookOpen size={16} color="var(--em-accent-text, #0284C7)" /> Fonte Primária & Evidências
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', fontSize: '0.82rem' }}>
              <div>
                <span className="em-muted" style={{ display: 'block', fontSize: '0.72rem', color: 'var(--em-text-muted)' }}>
                  PERIÓDICO / VEÍCULO
                </span>
                <strong style={{ color: 'var(--em-text-primary)' }}>{evidence.venue || evidence.sourceName || 'Periódico Científico'}</strong>
                {evidence.year && <span style={{ marginLeft: '0.35rem', color: 'var(--em-text-secondary)' }}>({evidence.year})</span>}
              </div>

              {evidence.authors && evidence.authors.length > 0 && (
                <div>
                  <span className="em-muted" style={{ display: 'block', fontSize: '0.72rem', color: 'var(--em-text-muted)' }}>
                    AUTORES DA FONTE
                  </span>
                  <span style={{ color: 'var(--em-text-secondary)' }}>{evidence.authors.join('; ')}</span>
                </div>
              )}

              {evidence.persistentId && (
                <div>
                  <span className="em-muted" style={{ display: 'block', fontSize: '0.72rem', color: 'var(--em-text-muted)' }}>
                    IDENTIFICADOR PERSISTENTE (DOI/URI)
                  </span>
                  <Badge tone="neutral" mono style={{ fontSize: '0.72rem' }}>
                    {evidence.persistentId}
                  </Badge>
                </div>
              )}

              {evidence.sourceUrl && (
                <div>
                  <a
                    href={evidence.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      color: 'var(--em-accent-text, #0284C7)',
                      fontWeight: 600,
                      textDecoration: 'underline',
                    }}
                  >
                    Abrir Fonte Primária Oficial <ExternalLink size={13} />
                  </a>
                </div>
              )}

              {evidence.abstractExcerpt && (
                <div style={{ marginTop: '0.35rem', borderTop: '1px solid var(--em-border-hairline)', paddingTop: '0.6rem' }}>
                  <span className="em-muted" style={{ display: 'block', fontSize: '0.72rem', marginBottom: '0.25rem', color: 'var(--em-text-muted)' }}>
                    TRECHO ORIGINAL CITADO / RESUMO
                  </span>
                  <blockquote
                    style={{
                      margin: 0,
                      padding: '0.65rem 0.75rem',
                      borderLeft: '3px solid var(--em-accent-text, #0284C7)',
                      background: 'var(--em-bg-subtle)',
                      borderRadius: '0 6px 6px 0',
                      fontSize: '0.78rem',
                      color: 'var(--em-text-primary)',
                      lineHeight: 1.5,
                      maxHeight: '220px',
                      overflowY: 'auto',
                    }}
                  >
                    "{evidence.abstractExcerpt}"
                  </blockquote>
                </div>
              )}
            </div>
          </Card>

          {/* Card de Avaliação MRAC */}
          <Card padding="md">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
              <h3 style={{ margin: 0, fontSize: '0.92rem', color: 'var(--em-text-primary)' }}>Nota MRAC</h3>
              <Badge tone="green" mono style={{ fontSize: '0.85rem' }}>
                {evidence.mracScore100 ? `${evidence.mracScore100.toFixed(1)}/100` : 'N/A'}
              </Badge>
            </div>

            {evidence.mracBreakdown && evidence.mracBreakdown.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.76rem' }}>
                {evidence.mracBreakdown.map((crit) => (
                  <div key={crit.key} style={{ padding: '0.4rem 0.5rem', background: 'var(--em-bg-subtle)', borderRadius: '4px', border: '1px solid var(--em-border-hairline)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600, color: 'var(--em-text-primary)' }}>
                      <span>{crit.label}</span>
                      <span>{crit.score}/4 ({crit.weightPct}%)</span>
                    </div>
                    {crit.rationale && (
                      <div style={{ color: 'var(--em-text-muted)', fontSize: '0.72rem', marginTop: '0.15rem' }}>
                        {crit.rationale}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Coluna 2: Editor Completo em Página Inteira */}
        <div className="em-stack-md">
          {/* Título & Síntese */}
          <Card padding="md">
            <h3 style={{ margin: '0 0 0.85rem', fontSize: '1rem', color: 'var(--em-text-primary)' }}>
              1. Identificação & Síntese Introdutória
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                  Título da Unidade de Estudo
                </label>
                <input
                  className="em-input"
                  style={{ fontWeight: 600, fontSize: '1rem' }}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Título pedagógico claro e informativo..."
                />
              </div>

              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                  Síntese Introdutória (Summary)
                </label>
                <textarea
                  className="em-input"
                  style={{ minHeight: '90px', fontSize: '0.88rem', lineHeight: 1.55 }}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Resumo objetivo dos achados e sua relevância curricular..."
                />
              </div>

              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                  Fundamentação / Argumentação Pedagógica
                </label>
                <textarea
                  className="em-input"
                  style={{ minHeight: '110px', fontSize: '0.88rem', lineHeight: 1.55 }}
                  value={argumentation}
                  onChange={(e) => setArgumentation(e.target.value)}
                  placeholder="Articulação dos conceitos com a ementa do curso e discussão teórica..."
                />
              </div>
            </div>
          </Card>

          {/* Fatos Verificados */}
          <Card padding="md">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h3 style={{ margin: 0, fontSize: '1rem', color: '#0B2E59' }}>
                2. Fatos Verificados ({verifiedFacts.length})
              </h3>
              <Button
                size="sm"
                variant="secondary"
                type="button"
                onClick={() =>
                  setVerifiedFacts((prev) => [
                    ...prev,
                    {
                      statement: '',
                      sourceTitle: evidence.venue || 'Fonte Primária',
                      sourceUrl: evidence.sourceUrl || '',
                      citationExcerpt: '',
                      verified: true,
                    },
                  ])
                }
              >
                <Plus size={13} /> Adicionar Fato
              </Button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {verifiedFacts.map((fact, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: '0.75rem',
                    borderRadius: '6px',
                    border: '1px solid #E2E8F0',
                    background: '#F8FAFC',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.45rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: '0.82rem', color: '#0B2E59' }}>Fato Verificado #{idx + 1}</strong>
                    <Button
                      size="sm"
                      variant="ghost"
                      type="button"
                      onClick={() => setVerifiedFacts((prev) => prev.filter((_, i) => i !== idx))}
                      title="Remover Fato"
                    >
                      <Trash2 size={13} color="var(--em-danger, #b42318)" />
                    </Button>
                  </div>

                  <textarea
                    className="em-input"
                    style={{ minHeight: '60px', fontSize: '0.85rem' }}
                    value={fact.statement}
                    onChange={(e) => {
                      const v = e.target.value;
                      setVerifiedFacts((prev) =>
                        prev.map((f, i) => (i === idx ? { ...f, statement: v } : f)),
                      );
                    }}
                    placeholder="Afirmação estritamente comprovada pelo estudo..."
                  />

                  <input
                    className="em-input"
                    style={{ fontSize: '0.8rem' }}
                    value={fact.citationExcerpt}
                    onChange={(e) => {
                      const v = e.target.value;
                      setVerifiedFacts((prev) =>
                        prev.map((f, i) => (i === idx ? { ...f, citationExcerpt: v } : f)),
                      );
                    }}
                    placeholder="Trecho literal comprobatório ou página na fonte..."
                  />
                </div>
              ))}
            </div>
          </Card>

          {/* Interpretações Pedagógicas & Incertezas */}
          <Card padding="md">
            <h3 style={{ margin: '0 0 0.85rem', fontSize: '1rem', color: 'var(--em-text-primary)' }}>
              3. Interpretações & Incertezas Metodológicas
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              {/* Interpretações */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                  <label style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                    Interpretações Pedagógicas (Hipóteses e Aplicações)
                  </label>
                  <Button
                    size="sm"
                    variant="ghost"
                    type="button"
                    onClick={() =>
                      setInterpretations((prev) => [...prev, { claim: '', rationale: '' }])
                    }
                  >
                    <Plus size={13} /> Interpretação
                  </Button>
                </div>
                {interpretations.map((item, idx) => (
                  <div key={idx} style={{ marginBottom: '0.5rem', display: 'flex', gap: '0.4rem', alignItems: 'flex-start' }}>
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                      <input
                        className="em-input"
                        style={{ fontSize: '0.84rem' }}
                        value={item.claim}
                        onChange={(e) => {
                          const v = e.target.value;
                          setInterpretations((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, claim: v } : it)),
                          );
                        }}
                        placeholder="Interpretação pedagógica..."
                      />
                      <input
                        className="em-input"
                        style={{ fontSize: '0.8rem', color: 'var(--em-text-muted)' }}
                        value={item.rationale}
                        onChange={(e) => {
                          const v = e.target.value;
                          setInterpretations((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, rationale: v } : it)),
                          );
                        }}
                        placeholder="Justificativa pedagógica / vínculo curricular..."
                      />
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      type="button"
                      onClick={() => setInterpretations((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 size={13} color="var(--em-danger, #b42318)" />
                    </Button>
                  </div>
                ))}
              </div>

              {/* Incertezas */}
              <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                  <label style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                    Incertezas e Limitações Metodológicas
                  </label>
                  <Button
                    size="sm"
                    variant="ghost"
                    type="button"
                    onClick={() =>
                      setUncertainties((prev) => [...prev, { point: '', note: '' }])
                    }
                  >
                    <Plus size={13} /> Limitação
                  </Button>
                </div>
                {uncertainties.map((item, idx) => (
                  <div key={idx} style={{ marginBottom: '0.5rem', display: 'flex', gap: '0.4rem', alignItems: 'flex-start' }}>
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                      <input
                        className="em-input"
                        style={{ fontSize: '0.84rem' }}
                        value={item.point}
                        onChange={(e) => {
                          const v = e.target.value;
                          setUncertainties((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, point: v } : it)),
                          );
                        }}
                        placeholder="Ponto de incerteza (ex.: amostragem restrita, viés geográfico)..."
                      />
                      <input
                        className="em-input"
                        style={{ fontSize: '0.8rem', color: 'var(--em-text-muted)' }}
                        value={item.note}
                        onChange={(e) => {
                          const v = e.target.value;
                          setUncertainties((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, note: v } : it)),
                          );
                        }}
                        placeholder="Nota metodológica explicando a limitação..."
                      />
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      type="button"
                      onClick={() => setUncertainties((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 size={13} color="var(--em-danger, #b42318)" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </Card>

          {/* Atividade Prática & Notas do Curador */}
          <Card padding="md">
            <h3 style={{ margin: '0 0 0.85rem', fontSize: '1rem', color: 'var(--em-text-primary)' }}>
              4. Atividade Prática & Notas do Curador
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                  Sugestão de Atividade Prática (Alinhamento Construtivo de Biggs)
                </label>
                <textarea
                  className="em-input"
                  style={{ minHeight: '80px', fontSize: '0.88rem' }}
                  value={practicalActivity}
                  onChange={(e) => setPracticalActivity(e.target.value)}
                  placeholder="Proposta de debate, estudo de caso ou exercício prático para sala de aula..."
                />
              </div>

              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem', color: 'var(--em-text-primary)' }}>
                  Notas e Parecer da Curadoria Humana (Público na Unidade Aprovada)
                </label>
                <textarea
                  className="em-input"
                  style={{ minHeight: '85px', fontSize: '0.88rem' }}
                  value={curatorNotes}
                  onChange={(e) => setCuratorNotes(e.target.value)}
                  placeholder="Observações metodológicas, recomendações para docentes e justificativas das edições realizadas..."
                />
              </div>
            </div>
          </Card>

          {/* Checklist Obrigatório Anti-Abuso (4 Itens Bloqueantes) */}
          <Card
            padding="md"
            style={{
              borderLeft: '4px solid var(--em-accent-text, #059669)',
              background: 'var(--em-bg-subtle, #F0FDF4)',
              color: 'var(--em-text-primary, #0F172A)',
            }}
          >
            <h3 style={{ margin: '0 0 0.45rem', fontSize: '1rem', color: 'var(--em-accent-text, #166534)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <ShieldCheck size={18} /> Checklist Obrigatório Anti-Abuso (4 Itens Bloqueantes)
            </h3>
            <p style={{ margin: '0 0 0.75rem', fontSize: '0.82rem', color: 'var(--em-text-secondary, #15803D)' }}>
              Todos os 4 itens devem ser confirmados manualmente pelo curador antes da liberação do botão de publicação.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', fontSize: '0.84rem' }}>
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  style={{ marginTop: '0.2rem', accentColor: 'var(--em-accent-text, #059669)' }}
                  checked={checklist.sourceExists}
                  onChange={(e) =>
                    setChecklist((prev) => ({ ...prev, sourceExists: e.target.checked }))
                  }
                />
                <span style={{ color: 'var(--em-text-primary)' }}>
                  <strong style={{ color: 'var(--em-accent-text, #059669)' }}>1. Autenticidade da Fonte:</strong> Confirmo que a fonte primária citada existe, é autêntica e seu identificador persistente (DOI/URI) ou URL foi validado.
                </span>
              </label>

              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  style={{ marginTop: '0.2rem', accentColor: 'var(--em-accent-text, #059669)' }}
                  checked={checklist.metadataChecked}
                  onChange={(e) =>
                    setChecklist((prev) => ({ ...prev, metadataChecked: e.target.checked }))
                  }
                />
                <span style={{ color: 'var(--em-text-primary)' }}>
                  <strong style={{ color: 'var(--em-accent-text, #059669)' }}>2. Verificação de Metadados:</strong> Os metadados da fonte (título, autores, periódico/editora e data de publicação) foram conferidos.
                </span>
              </label>

              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  style={{ marginTop: '0.2rem', accentColor: 'var(--em-accent-text, #059669)' }}
                  checked={checklist.excerptSupportsClaim}
                  onChange={(e) =>
                    setChecklist((prev) => ({ ...prev, excerptSupportsClaim: e.target.checked }))
                  }
                />
                <span style={{ color: 'var(--em-text-primary)' }}>
                  <strong style={{ color: 'var(--em-accent-text, #059669)' }}>3. Lastro Probatório:</strong> Os trechos citados sustentam empiricamente os fatos verificados apresentados na Unidade.
                </span>
              </label>

              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  style={{ marginTop: '0.2rem', accentColor: 'var(--em-accent-text, #059669)' }}
                  checked={checklist.curriculumAdherence}
                  onChange={(e) =>
                    setChecklist((prev) => ({ ...prev, curriculumAdherence: e.target.checked }))
                  }
                />
                <span style={{ color: 'var(--em-text-primary)' }}>
                  <strong style={{ color: 'var(--em-accent-text, #059669)' }}>4. Aderência Curricular:</strong> A síntese preserva o rigor conceitual da área e atende ao alinhamento construtivo sem alucinações.
                </span>
              </label>
            </div>

            <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <Button
                variant="primary"
                size="md"
                disabled={submitting || !isChecklistComplete}
                onClick={() => void handleApprove()}
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="em-spin" /> Publicando no Feed...
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={16} /> Aprovar e Publicar no Feed
                  </>
                )}
              </Button>
            </div>
          </Card>
        </div>
      </div>

      {/* Modal de Rejeição */}
      {showRejectModal && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 99999,
            padding: '1rem',
          }}
        >
          <Card padding="lg" style={{ maxWidth: '480px', width: '100%' }}>
            <h3 style={{ margin: '0 0 0.5rem', color: 'var(--em-danger, #b42318)' }}>
              Rejeitar Rascunho
            </h3>
            <p style={{ margin: '0 0 0.75rem', fontSize: '0.85rem', color: 'var(--em-text-secondary)' }}>
              Informe a justificativa técnica/editorial da rejeição. Este registro ficará salvo na trilha de auditoria.
            </p>
            <textarea
              className="em-input"
              style={{ minHeight: '90px', marginBottom: '0.85rem' }}
              placeholder="Ex.: Fonte primária inacessível / conclusões não amparadas pelo estudo..."
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <Button variant="ghost" size="sm" onClick={() => setShowRejectModal(false)}>
                Cancelar
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={submitting || !rejectReason.trim()}
                onClick={() => void handleReject()}
                style={{ background: 'var(--em-danger, #b42318)' }}
              >
                {submitting ? 'Rejeitando...' : 'Confirmar Rejeição'}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
