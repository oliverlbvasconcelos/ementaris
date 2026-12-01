import { useEffect, useState } from 'react';
import { normalizeEditorialTitle } from '../utils/editorial-format';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BookOpen,
  Building2,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  HelpCircle,
  Info,
  Lightbulb,
  MessageSquare,
  PenTool,
  Send,
  Share2,
  ShieldCheck,
  Star,
  UserCheck,
} from 'lucide-react';
import type {
  AuditLogItem,
  AuthUserSummary,
  HumanEditDiffItem,
  Locale,
  StudyUnitCommentItem,
  StudyUnitItem,
} from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { useToast } from '../components/ui/ToastProvider';
import { editorialApi, resolveMediaUrl } from '../services/api';

interface StudyUnitPageProps {
  unitId: string;
  classId?: string;
  canModerateClass?: boolean;
  locale: Locale;
  authToken: string | null;
  user: AuthUserSummary | null;
  onBackToFeed: () => void;
  onRequireAuth: () => void;
  onOpenCuration: (unitId: string) => void;
  onNavigate?: (path: string) => void;
}

const FALLBACK_COVER =
  'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?auto=format&fit=crop&w=1400&q=85';

export function StudyUnitPage({
  unitId,
  classId,
  canModerateClass = false,
  locale,
  authToken,
  user,
  onBackToFeed,
  onRequireAuth,
  onOpenCuration,
  onNavigate,
}: StudyUnitPageProps) {
  const isPt = locale === 'pt';
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [unit, setUnit] = useState<StudyUnitItem | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [showAudit, setShowAudit] = useState(false);
  const [comments, setComments] = useState<StudyUnitCommentItem[]>([]);
  const [commentText, setCommentText] = useState('');
  const [suggestedSourceUrl, setSuggestedSourceUrl] = useState('');
  const [replyToComment, setReplyToComment] = useState<StudyUnitCommentItem | null>(null);
  const [postingComment, setPostingComment] = useState(false);
  const [starring, setStarring] = useState(false);
  const [highlightHumanEdits, setHighlightHumanEdits] = useState(true);
  const [activeDiffPopover, setActiveDiffPopover] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setShowAudit(false);

    void Promise.all([
      editorialApi.getUnitDetail(unitId, authToken),
      editorialApi.listComments(unitId, authToken, classId),
    ])
      .then(([detail, commentList]) => {
        if (!cancelled) {
          setUnit(detail.unit);
          setAuditLogs(detail.auditLogs);
          setComments(commentList);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : 'Erro ao carregar Unidade de Estudo');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [unitId, authToken, classId, toast]);

  const canCurate =
    user !== null && (user.isHubAdmin || user.collaboratorStatus === 'APPROVED');

  const diffItems: HumanEditDiffItem[] = (unit?.humanEditsDiff as HumanEditDiffItem[] | undefined) ?? [];
  const diffMap = new Map<string, HumanEditDiffItem>();
  for (const item of diffItems) {
    diffMap.set(item.field, item);
  }

  function renderDiffHighlight(field: string, currentContent: React.ReactNode) {
    const diff = diffMap.get(field);
    if (!diff || !highlightHumanEdits) {
      return currentContent;
    }

    const isOpen = activeDiffPopover === field;

    return (
      <span
        style={{
          position: 'relative',
          display: 'inline',
          borderBottom: '2px dotted #0284C7',
          backgroundColor: 'rgba(2, 132, 199, 0.08)',
          borderRadius: '3px',
          padding: '1px 3px',
          cursor: 'pointer',
        }}
        onClick={(e) => {
          e.stopPropagation();
          setActiveDiffPopover(isOpen ? null : field);
        }}
        title="Clique para comparar com o texto original da IA"
      >
        {currentContent}
        <span
          style={{
            marginLeft: '4px',
            display: 'inline-flex',
            alignItems: 'center',
            verticalAlign: 'middle',
            color: '#0284C7',
          }}
        >
          <Info size={13} />
        </span>

        {isOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'absolute',
              top: '100%',
              left: 0,
              zIndex: 50,
              marginTop: '6px',
              width: '340px',
              maxWidth: '90vw',
              padding: '0.85rem',
              borderRadius: '8px',
              background: '#0F172A',
              color: '#F8FAFC',
              boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.4)',
              border: '1px solid #334155',
              fontSize: '0.82rem',
              lineHeight: 1.45,
              textAlign: 'left',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', borderBottom: '1px solid #334155', paddingBottom: '4px' }}>
              <span style={{ fontWeight: 700, color: '#38BDF8', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <ShieldCheck size={14} /> Revisão Humana: {field}
              </span>
              <button
                type="button"
                onClick={() => setActiveDiffPopover(null)}
                style={{ background: 'transparent', border: 'none', color: '#94A3B8', cursor: 'pointer', fontSize: '0.9rem', padding: '0 4px' }}
              >
                ✕
              </button>
            </div>

            <div style={{ marginBottom: '6px' }}>
              <span style={{ color: '#94A3B8' }}>Curador: </span>
              <strong>{unit?.curator?.fullName || 'Curador Aprovado'}</strong>
            </div>

            {diff.note && (
              <div style={{ marginBottom: '8px', padding: '6px', background: '#1E293B', borderRadius: '4px', fontStyle: 'italic', color: '#E2E8F0' }}>
                "{diff.note}"
              </div>
            )}

            <div style={{ marginBottom: '6px' }}>
              <div style={{ color: '#F87171', fontWeight: 600, marginBottom: '2px' }}>Texto Original da IA:</div>
              <div style={{ background: '#450A0A', padding: '6px', borderRadius: '4px', color: '#FECACA', maxHeight: '100px', overflowY: 'auto' }}>
                {diff.original}
              </div>
            </div>

            <div>
              <div style={{ color: '#4ADE80', fontWeight: 600, marginBottom: '2px' }}>Texto Ajustado pelo Curador:</div>
              <div style={{ background: '#052E16', padding: '6px', borderRadius: '4px', color: '#BBF7D0', maxHeight: '100px', overflowY: 'auto' }}>
                {diff.revised}
              </div>
            </div>
          </div>
        )}
      </span>
    );
  }

  async function handleToggleStar() {
    if (!unit) return;
    if (!authToken || !user) {
      onRequireAuth();
      return;
    }
    setStarring(true);
    try {
      const res = await editorialApi.toggleStar(authToken, unit.id);
      setUnit((prev) =>
        prev ? { ...prev, isStarredByMe: res.starred, starCount: res.starCount } : prev,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar estrela');
    } finally {
      setStarring(false);
    }
  }

  function handleShareLink() {
    const shareUrl = window.location.href;
    void navigator.clipboard.writeText(shareUrl);
    toast.success(isPt ? 'Link da Unidade copiado!' : 'Unit link copied!');
  }

  async function handlePostComment(e: React.FormEvent) {
    e.preventDefault();
    if (!unit || !commentText.trim()) return;
    if (!authToken || !user) {
      onRequireAuth();
      return;
    }
    setPostingComment(true);
    try {
      const created = await editorialApi.createComment(authToken, unit.id, {
        content: commentText.trim(),
        classId,
        parentId: replyToComment?.id,
        suggestedSourceUrl: suggestedSourceUrl.trim() || undefined,
      });
      setComments((prev) => [...prev, created]);
      setCommentText('');
      setSuggestedSourceUrl('');
      setReplyToComment(null);
      toast.success(isPt ? 'Contribuição publicada no debate.' : 'Contribution posted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao publicar comentário');
    } finally {
      setPostingComment(false);
    }
  }

  async function handleModerate(comment: StudyUnitCommentItem) {
    if (!unit || !authToken) return;
    try {
      const updated = await editorialApi.moderateComment(
        authToken,
        unit.id,
        comment.id,
        !comment.isHidden,
      );
      setComments((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      toast.info(
        updated.isHidden
          ? isPt
            ? 'Comentário ocultado pela moderação.'
            : 'Comment hidden.'
          : isPt
            ? 'Comentário restaurado.'
            : 'Comment restored.',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro na moderação');
    }
  }

  if (loading) {
    return (
      <div className="em-article-shell">
        <Card padding="lg">
          <p style={{ margin: 0, color: 'var(--em-text-muted)' }}>
            {isPt ? 'Carregando edição completa da Unidade de Estudo...' : 'Loading Study Unit...'}
          </p>
        </Card>
      </div>
    );
  }

  if (!unit) {
    return (
      <div className="em-article-shell">
        <Card padding="lg">
          <h2 style={{ margin: '0 0 0.5rem' }}>
            {isPt ? 'Unidade de Estudo não encontrada' : 'Study Unit not found'}
          </h2>
          <Button variant="primary" size="sm" onClick={onBackToFeed}>
            <ArrowLeft size={14} />
            {isPt ? 'Voltar ao Feed Editorial' : 'Back to Editorial Feed'}
          </Button>
        </Card>
      </div>
    );
  }

  const publishedDate = unit.publishedAt
    ? new Date(unit.publishedAt).toLocaleDateString(isPt ? 'pt-BR' : 'en-US', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      })
    : new Date(unit.createdAt).toLocaleDateString(isPt ? 'pt-BR' : 'en-US');

  return (
    <article className="em-article-shell">
      {/* Top Action Bar */}
      <div className="em-article-topbar">
        <Button size="sm" variant="ghost" onClick={onBackToFeed}>
          <ArrowLeft size={15} />
          {isPt ? 'Voltar ao Feed Editorial' : 'Back to Editorial Feed'}
        </Button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Button size="sm" variant="secondary" onClick={handleShareLink}>
            <Share2 size={14} />
            {isPt ? 'Compartilhar' : 'Share'}
          </Button>
          <Button
            size="sm"
            variant={unit.isStarredByMe ? 'primary' : 'secondary'}
            disabled={starring}
            onClick={() => void handleToggleStar()}
          >
            <Star size={14} fill={unit.isStarredByMe ? 'currentColor' : 'none'} />
            {unit.starCount} {isPt ? 'Estrelas' : 'Stars'}
          </Button>
          {unit.status === 'DRAFT_PENDING_CURATION' && canCurate && (
            <Button size="sm" variant="primary" onClick={() => onOpenCuration(unit.id)}>
              {isPt ? 'Curar no Estúdio' : 'Curate in Studio'}
            </Button>
          )}
        </div>
      </div>

      {/* Draft Warning Banner */}
      {unit.status === 'DRAFT_PENDING_CURATION' && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.85rem',
            padding: '0.95rem 1.2rem',
            borderRadius: '10px',
            background: 'rgba(201, 138, 75, 0.14)',
            border: '1px solid rgba(201, 138, 75, 0.45)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', fontSize: '0.92rem' }}>
            <AlertTriangle size={19} />
            <span>
              <strong>Rascunho — Pendente de Curadoria Humana:</strong> gerado por Motor Editorial
              e aguardando validação pelo checklist anti-abuso antes de entrar no Feed oficial.
            </span>
          </div>
          {canCurate && (
            <Button size="sm" variant="primary" onClick={() => onOpenCuration(unit.id)}>
              {isPt ? 'Abrir na Fila de Curadoria' : 'Open Curation Queue'}
            </Button>
          )}
        </div>
      )}

      {/* Editorial Hero Header */}
      <header className="em-article-hero">
        <div className="em-article-kicker-row">
          <Badge tone="accent">{unit.areaName}</Badge>
          <Badge tone="green" mono>
            {unit.code}
          </Badge>
          {unit.status === 'APPROVED_PUBLISHED' ? (
            <Badge tone="green">
              <CheckCircle2 size={12} style={{ marginRight: '0.25rem' }} />
              {isPt ? 'Curadoria Humana Aprovada' : 'Human Curated'}
            </Badge>
          ) : (
            <Badge tone="warning">
              {isPt ? 'Rascunho — Pendente de Curadoria' : 'Draft — Pending Curation'}
            </Badge>
          )}
          <Badge tone="neutral" mono>
            MRAC {unit.mracScore.toFixed(2)}
          </Badge>

          {diffItems.length > 0 && (
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                fontSize: '0.82rem',
                cursor: 'pointer',
                marginLeft: 'auto',
                background: highlightHumanEdits ? 'rgba(2, 132, 199, 0.12)' : 'var(--em-bg-subtle)',
                border: highlightHumanEdits ? '1px solid #0284C7' : '1px solid var(--em-border-hairline)',
                padding: '0.25rem 0.6rem',
                borderRadius: '999px',
                fontWeight: 600,
                color: highlightHumanEdits ? '#0284C7' : 'var(--em-text-secondary)',
              }}
            >
              <input
                type="checkbox"
                checked={highlightHumanEdits}
                onChange={(e) => setHighlightHumanEdits(e.target.checked)}
                style={{ accentColor: '#0284C7', cursor: 'pointer' }}
              />
              {isPt ? 'Destacar revisões da curadoria humana' : 'Highlight human curator revisions'}
              <span style={{ fontSize: '0.75rem', opacity: 0.8 }}>({diffItems.length})</span>
            </label>
          )}
        </div>

        <h1 className="em-article-title">
          {renderDiffHighlight('title', normalizeEditorialTitle(unit.title))}
        </h1>
        {unit.subtitle && <p className="em-article-subtitle">{unit.subtitle}</p>}

        <div className="em-article-byline">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            {unit.author && unit.curator && unit.author.id === unit.curator.id ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                <UserCheck size={15} color="#2A594B" />
                {isPt ? 'Autoria e curadoria:' : 'Author & curator:'}{' '}
                {unit.author.isPublic && unit.author.slug && onNavigate ? (
                  <button
                    type="button"
                    style={{
                      border: 'none',
                      background: 'transparent',
                      padding: 0,
                      fontWeight: 700,
                      color: 'var(--em-text-primary)',
                      textDecoration: 'underline',
                      cursor: 'pointer',
                    }}
                    onClick={() => onNavigate(`/perfil/${encodeURIComponent(unit.author!.slug!)}`)}
                  >
                    {unit.author.fullName}
                  </button>
                ) : (
                  <strong style={{ color: 'var(--em-text-primary)' }}>{unit.author.fullName}</strong>
                )}
              </span>
            ) : (
              <>
                {unit.author && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <PenTool size={14} color="var(--em-accent-text)" />
                    {isPt ? 'Autoria:' : 'Author:'}{' '}
                    {unit.author.isPublic && unit.author.slug && onNavigate ? (
                      <button
                        type="button"
                        style={{
                          border: 'none',
                          background: 'transparent',
                          padding: 0,
                          fontWeight: 700,
                          color: 'var(--em-text-primary)',
                          textDecoration: 'underline',
                          cursor: 'pointer',
                        }}
                        onClick={() => onNavigate(`/perfil/${encodeURIComponent(unit.author!.slug!)}`)}
                      >
                        {unit.author.fullName}
                      </button>
                    ) : (
                      <strong style={{ color: 'var(--em-text-primary)' }}>{unit.author.fullName}</strong>
                    )}
                  </span>
                )}
                {unit.curator && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <UserCheck size={15} color="#2A594B" />
                    {isPt ? 'Curadoria:' : 'Curated by:'}{' '}
                    {unit.curator.isPublic && unit.curator.slug && onNavigate ? (
                      <button
                        type="button"
                        style={{
                          border: 'none',
                          background: 'transparent',
                          padding: 0,
                          fontWeight: 700,
                          color: 'var(--em-text-primary)',
                          textDecoration: 'underline',
                          cursor: 'pointer',
                        }}
                        onClick={() => onNavigate(`/perfil/${encodeURIComponent(unit.curator!.slug!)}`)}
                      >
                        {unit.curator.fullName}
                      </button>
                    ) : (
                      <strong style={{ color: 'var(--em-text-primary)' }}>{unit.curator.fullName}</strong>
                    )}
                  </span>
                )}
                {!unit.author && !unit.curator && (
                  <span>{isPt ? 'Edição Ementaris' : 'Ementaris Edition'}</span>
                )}
              </>
            )}

            {unit.organizationName && (
              <>
                <span>·</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  {unit.organizationLogoUrl ? (
                    <img
                      src={resolveMediaUrl(unit.organizationLogoUrl)!}
                      alt=""
                      style={{ width: 16, height: 16, borderRadius: '3px', objectFit: 'cover' }}
                    />
                  ) : (
                    <Building2 size={14} color="var(--em-text-muted)" />
                  )}
                  {unit.organizationIsPublic && unit.organizationSlug && onNavigate ? (
                    <button
                      type="button"
                      style={{
                        border: 'none',
                        background: 'transparent',
                        padding: 0,
                        fontWeight: 600,
                        color: 'var(--em-accent-text)',
                        textDecoration: 'underline',
                        cursor: 'pointer',
                      }}
                      onClick={() =>
                        onNavigate(`/instituicao/${encodeURIComponent(unit.organizationSlug!)}`)
                      }
                    >
                      {unit.organizationName}
                    </button>
                  ) : (
                    <span>{unit.organizationName}</span>
                  )}
                </span>
              </>
            )}

            <span>·</span>
            <span>{publishedDate}</span>
            {unit.componentName && (
              <>
                <span>·</span>
                <Badge tone="neutral">{unit.componentName}</Badge>
              </>
            )}
          </div>
          <div style={{ display: 'flex', gap: '0.75rem', fontSize: '0.82rem' }}>
            {unit.curator?.lattesUrl && (
              <a href={unit.curator.lattesUrl} target="_blank" rel="noopener noreferrer">
                Lattes ↗
              </a>
            )}
            {unit.curator?.githubUrl && (
              <a href={unit.curator.githubUrl} target="_blank" rel="noopener noreferrer">
                GitHub ↗
              </a>
            )}
            {unit.curator?.linkedinUrl && (
              <a href={unit.curator.linkedinUrl} target="_blank" rel="noopener noreferrer">
                LinkedIn ↗
              </a>
            )}
          </div>
        </div>

        {/* Full-bleed Editorial Cover */}
        <div className="em-article-cover">
          <img src={unit.coverImageUrl || FALLBACK_COVER} alt={unit.title} />
          <div className="em-news-media-overlay" />
          <div className="em-news-media-badges">
            <span className="em-news-kicker-pill">{unit.areaName}</span>
            <span className="em-news-mrac-pill">MRAC {unit.mracScore.toFixed(2)} / 1.00</span>
          </div>
        </div>
      </header>

      {/* Two-Column Magazine Body + Sticky Sidebar */}
      <div className="em-article-layout">
        <div className="em-article-main">
          {/* Síntese Editorial (Lead) */}
          <blockquote className="em-article-lead-quote">
            {renderDiffHighlight('summary', unit.summary)}
          </blockquote>

          {/* Argumentação */}
          <section>
            <h2 className="em-article-section-head">
              {isPt ? 'Contexto & Argumentação Curricular' : 'Curriculum Context & Argumentation'}
            </h2>
            <p className="em-article-prose">
              {renderDiffHighlight('argumentation', unit.argumentation)}
            </p>
          </section>

          {/* Separação Epistêmica Explícita */}
          <section className="em-stack-md">
            <h2 className="em-article-section-head">
              {isPt
                ? 'Separação Epistêmica: Fatos, Interpretações e Incertezas'
                : 'Epistemic Separation: Facts, Interpretations & Uncertainties'}
            </h2>

            {/* 1. Fatos Verificados */}
            <div className="em-epistemic-box" style={{ borderLeft: '4px solid #2A594B' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <CheckCircle2 size={18} color="#2A594B" />
                <strong style={{ fontSize: '1rem' }}>
                  {isPt ? 'Fatos Verificados em Fontes Primárias' : 'Verified Facts'}
                </strong>
                <Badge tone="green">{unit.verifiedFacts.length}</Badge>
              </div>
              <div className="em-stack-sm">
                {unit.verifiedFacts.map((f, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: '0.85rem',
                      borderRadius: '8px',
                      background: 'var(--em-bg-subtle)',
                    }}
                  >
                    <p style={{ margin: '0 0 0.4rem', fontWeight: 600, fontSize: '0.95rem' }}>
                      {f.statement}
                    </p>
                    <p
                      style={{
                        margin: '0 0 0.45rem',
                        fontSize: '0.88rem',
                        color: 'var(--em-text-secondary)',
                        fontStyle: 'italic',
                      }}
                    >
                      “{f.citationExcerpt}”
                    </p>
                    <a
                      href={f.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.82rem', fontWeight: 600 }}
                    >
                      {f.sourceTitle}
                      <ExternalLink size={12} />
                    </a>
                  </div>
                ))}
              </div>
            </div>

            {/* 2. Interpretações */}
            <div className="em-epistemic-box" style={{ borderLeft: '4px solid #C98A4B' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <Lightbulb size={18} color="#C98A4B" />
                <strong style={{ fontSize: '1rem' }}>
                  {isPt ? 'Interpretações & Implicações Pedagógicas' : 'Interpretations'}
                </strong>
                <Badge tone="accent">{unit.interpretations.length}</Badge>
              </div>
              <div className="em-stack-sm">
                {unit.interpretations.map((interp, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: '0.85rem',
                      borderRadius: '8px',
                      background: 'var(--em-bg-subtle)',
                    }}
                  >
                    <p style={{ margin: '0 0 0.3rem', fontWeight: 600, fontSize: '0.94rem' }}>
                      {interp.claim}
                    </p>
                    <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--em-text-secondary)', lineHeight: 1.6 }}>
                      {interp.rationale}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* 3. Incertezas */}
            <div className="em-epistemic-box" style={{ borderLeft: '4px solid #64748B' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <HelpCircle size={18} color="#64748B" />
                <strong style={{ fontSize: '1rem' }}>
                  {isPt ? 'Incertezas, Lacunas & Limites' : 'Uncertainties & Limits'}
                </strong>
                <Badge tone="neutral">{unit.uncertainties.length}</Badge>
              </div>
              <div className="em-stack-sm">
                {unit.uncertainties.map((unc, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: '0.85rem',
                      borderRadius: '8px',
                      background: 'var(--em-bg-subtle)',
                    }}
                  >
                    <p style={{ margin: '0 0 0.3rem', fontWeight: 600, fontSize: '0.94rem' }}>
                      {unc.point}
                    </p>
                    <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--em-text-secondary)', lineHeight: 1.6 }}>
                      {unc.note}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Fontes Primárias Citadas */}
          <section>
            <h2 className="em-article-section-head">
              <BookOpen size={19} />
              {isPt ? 'Trechos Citados das Fontes Primárias' : 'Cited Primary Sources'}
            </h2>
            <div className="em-stack-sm">
              {unit.citedSources.map((src, idx) => (
                <Card key={idx} padding="md">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.96rem', marginBottom: '0.3rem' }}>
                        {src.title}
                      </div>
                      <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--em-text-secondary)', lineHeight: 1.55 }}>
                        {src.excerpt}
                      </p>
                    </div>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.84rem', fontWeight: 600 }}
                    >
                      {isPt ? 'Abrir Fonte' : 'Open Source'}
                      <ExternalLink size={13} />
                    </a>
                  </div>
                </Card>
              ))}
            </div>
          </section>

          {/* Atividade Prática Sugerida */}
          <section>
            <Card padding="lg" style={{ background: 'rgba(42, 89, 75, 0.06)', borderColor: 'rgba(42, 89, 75, 0.3)' }}>
              <h2 className="em-article-section-head" style={{ marginBottom: '0.5rem' }}>
                {isPt ? 'Sugestão de Atividade Prática' : 'Suggested Practical Activity'}
              </h2>
              <p className="em-article-prose" style={{ color: 'var(--em-text-primary)' }}>
                {renderDiffHighlight(
                  'practicalActivity',
                  unit.practicalActivity ||
                    (isPt
                      ? 'Proponha um seminário crítico comparando os fatos verificados desta Unidade com a bibliografia da disciplina.'
                      : 'Lead a critical seminar comparing verified facts against the course syllabus.'),
                )}
              </p>
            </Card>
          </section>

          {/* Notas e Parecer da Curadoria Humana */}
          {(unit.curatorNotes || unit.curatorCertificateHash || unit.curator) && (
            <section>
              <Card
                padding="lg"
                style={{
                  background: 'linear-gradient(135deg, rgba(2, 132, 199, 0.05) 0%, rgba(42, 89, 75, 0.05) 100%)',
                  border: '1px solid rgba(2, 132, 199, 0.25)',
                  borderRadius: '10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.75rem' }}>
                  <ShieldCheck size={22} color="#0284C7" />
                  <h2 className="em-article-section-head" style={{ margin: 0, fontSize: '1.1rem' }}>
                    {isPt ? 'Notas e Parecer da Curadoria Humana' : 'Curator Notes & Editorial Evaluation'}
                  </h2>
                </div>

                <div style={{ fontSize: '0.92rem', lineHeight: 1.6, color: 'var(--em-text-primary)', marginBottom: '1rem' }}>
                  {unit.curatorNotes ? (
                    <blockquote
                      style={{
                        margin: 0,
                        padding: '0.75rem 1rem',
                        borderLeft: '3px solid #0284C7',
                        background: 'rgba(2, 132, 199, 0.08)',
                        borderRadius: '0 6px 6px 0',
                        fontStyle: 'italic',
                      }}
                    >
                      "{unit.curatorNotes}"
                    </blockquote>
                  ) : (
                    <p style={{ margin: 0, fontStyle: 'italic', color: 'var(--em-text-muted)' }}>
                      {isPt
                        ? 'O curador validou integralmente as evidências epistemológicas e aderência curricular da unidade sem ressalvas textuais adicionais.'
                        : 'Curator verified epistemic evidence and curriculum adherence without additional remarks.'}
                    </p>
                  )}
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    paddingTop: '0.75rem',
                    borderTop: '1px solid var(--em-border-hairline)',
                    fontSize: '0.82rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <span>
                      {isPt ? 'Parecer por:' : 'Evaluation by:'}{' '}
                      <strong>{unit.curator?.fullName || 'Curador Aprovado Ementaris'}</strong>
                    </span>
                    {unit.curatedAt && (
                      <span style={{ color: 'var(--em-text-muted)' }}>
                        em {new Date(unit.curatedAt).toLocaleDateString(isPt ? 'pt-BR' : 'en-US')}
                      </span>
                    )}
                    {unit.curator?.lattesUrl && (
                      <a href={unit.curator.lattesUrl} target="_blank" rel="noopener noreferrer">
                        Lattes ↗
                      </a>
                    )}
                    {unit.curator?.githubUrl && (
                      <a href={unit.curator.githubUrl} target="_blank" rel="noopener noreferrer">
                        GitHub ↗
                      </a>
                    )}
                  </div>

                  {unit.curatorCertificateHash && (
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        fontFamily: 'var(--em-font-mono)',
                        fontSize: '0.75rem',
                        background: 'var(--em-bg-subtle)',
                        padding: '0.2rem 0.5rem',
                        borderRadius: '4px',
                        border: '1px solid var(--em-border-hairline)',
                      }}
                      title="Hash SHA-256 criptograficamente auditável da certificação de horas complementares"
                    >
                      <Award size={13} color="#0284C7" />
                      <span>Cert: {unit.curatorCertificateHash.substring(0, 16)}...</span>
                    </div>
                  )}
                </div>
              </Card>
            </section>
          )}

          {/* Debate & Discussões na Página da Unidade */}
          <section>
            <Card padding="lg">
              <h2 className="em-article-section-head">
                <MessageSquare size={19} />
                {classId
                  ? isPt
                    ? 'Debate da Turma sobre esta Unidade'
                    : 'Class Debate on this Unit'
                  : isPt
                    ? 'Discussões, Interpretações & Fontes da Comunidade'
                    : 'Community Discussions & Sources'}
                <Badge tone="neutral">{comments.length}</Badge>
              </h2>

              <div className="em-stack-sm" style={{ marginBottom: '1.25rem' }}>
                {comments.length === 0 ? (
                  <p style={{ margin: 0, fontSize: '0.92rem', color: 'var(--em-text-muted)' }}>
                    {isPt
                      ? 'Nenhuma contribuição publicada ainda. Seja o primeiro a iniciar o debate.'
                      : 'No contributions yet. Be the first to start the debate.'}
                  </p>
                ) : (
                  comments.map((c) => (
                    <div
                      key={c.id}
                      style={{
                        padding: '0.85rem 1rem',
                        marginLeft: c.parentId ? '1.75rem' : '0',
                        borderRadius: '8px',
                        background: c.isHidden ? 'rgba(185, 95, 66, 0.08)' : 'var(--em-bg-subtle)',
                        border: '1px solid var(--em-border-hairline)',
                        borderLeft: c.parentId ? '3px solid #2A594B' : undefined,
                        opacity: c.isHidden ? 0.7 : 1,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                        <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                          {c.authorName}{' '}
                          {c.parentId && (
                            <span style={{ fontWeight: 400, color: 'var(--em-accent-text)' }}>
                              (resposta)
                            </span>
                          )}{' '}
                          <span style={{ fontWeight: 400, color: 'var(--em-text-muted)' }}>
                            · {new Date(c.createdAt).toLocaleString(isPt ? 'pt-BR' : 'en-US')}
                          </span>
                          {c.isHidden && (
                            <Badge tone="warning" style={{ marginLeft: '0.5rem' }}>
                              Oculto pela moderação
                            </Badge>
                          )}
                        </div>
                        <div style={{ display: 'flex', gap: '0.35rem' }}>
                          {user && (
                            <Button size="sm" variant="ghost" onClick={() => setReplyToComment(c)}>
                              {isPt ? 'Responder' : 'Reply'}
                            </Button>
                          )}
                          {(canModerateClass || user?.isHubAdmin) && (
                            <Button size="sm" variant="ghost" onClick={() => void handleModerate(c)}>
                              {c.isHidden ? <Eye size={13} /> : <EyeOff size={13} />}
                              {c.isHidden ? 'Restaurar' : 'Ocultar'}
                            </Button>
                          )}
                        </div>
                      </div>
                      <p style={{ margin: 0, fontSize: '0.94rem', lineHeight: 1.58 }}>{c.content}</p>
                      {c.suggestedSourceUrl && (
                        <a
                          href={c.suggestedSourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', marginTop: '0.4rem', fontSize: '0.82rem' }}
                        >
                          Fonte indicada: {c.suggestedSourceUrl}
                          <ExternalLink size={11} />
                        </a>
                      )}
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={(e) => void handlePostComment(e)} className="em-stack-xs">
                {replyToComment && (
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: '0.82rem',
                      padding: '0.4rem 0.7rem',
                      borderRadius: '6px',
                      background: 'var(--em-bg-subtle)',
                    }}
                  >
                    <span>
                      Respondendo a <strong>{replyToComment.authorName}</strong>
                    </span>
                    <button
                      type="button"
                      style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--em-text-muted)' }}
                      onClick={() => setReplyToComment(null)}
                    >
                      Cancelar
                    </button>
                  </div>
                )}
                <textarea
                  className="em-textarea"
                  rows={3}
                  placeholder={
                    user
                      ? isPt
                        ? 'Compartilhe uma interpretação crítica, pergunta ou fonte complementar...'
                        : 'Share a critical interpretation or question...'
                      : isPt
                        ? 'Faça login para participar do debate...'
                        : 'Sign in to join the debate...'
                  }
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                />
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <input
                    className="em-input"
                    style={{ flex: 1, minWidth: '220px' }}
                    type="url"
                    placeholder={isPt ? 'URL de fonte complementar (opcional)' : 'Suggested source URL (optional)'}
                    value={suggestedSourceUrl}
                    onChange={(e) => setSuggestedSourceUrl(e.target.value)}
                  />
                  <Button type="submit" size="sm" variant="primary" disabled={postingComment}>
                    <Send size={14} />
                    {user
                      ? isPt
                        ? 'Publicar no Debate'
                        : 'Post to Debate'
                      : isPt
                        ? 'Entrar para Comentar'
                        : 'Sign in to Comment'}
                  </Button>
                </div>
              </form>
            </Card>
          </section>
        </div>

        {/* Sticky Right Editorial Sidebar */}
        <aside className="em-article-aside">
          {/* MRAC Card */}
          <Card padding="md">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <strong style={{ fontSize: '0.95rem' }}>{isPt ? 'Pontuação MRAC' : 'MRAC Score'}</strong>
              <Badge tone="green" mono>
                {unit.mracScore.toFixed(2)} / 1.00
              </Badge>
            </div>
            <div className="em-stack-xs" style={{ fontSize: '0.82rem' }}>
              {(
                [
                  ['Relevância', unit.mracBreakdown.relevance],
                  ['Atualidade', unit.mracBreakdown.recency],
                  ['Autoridade da Fonte', unit.mracBreakdown.sourceAuthority],
                  ['Aderência Curricular', unit.mracBreakdown.curriculumFit],
                  ['Clareza Epistêmica', unit.mracBreakdown.epistemicClarity],
                  ['Aplicabilidade Prática', unit.mracBreakdown.practicalApplicability],
                ] as const
              ).map(([label, val]) => (
                <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--em-text-secondary)' }}>{label}</span>
                    <span style={{ fontFamily: 'var(--em-font-mono)', fontWeight: 600 }}>
                      {val.toFixed(2)}
                    </span>
                  </div>
                  <div style={{ height: '6px', background: 'var(--em-bg-subtle)', borderRadius: '999px', overflow: 'hidden' }}>
                    <div style={{ width: `${Math.round(val * 100)}%`, height: '100%', background: '#2A594B' }} />
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Curator Nominal Credits Card */}
          <Card padding="md">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.6rem' }}>
              <Award size={16} color="#2A594B" />
              <strong style={{ fontSize: '0.95rem' }}>
                {isPt ? 'Curadoria & Crédito Nominal' : 'Curation & Credits'}
              </strong>
            </div>
            {unit.curator ? (
              <div className="em-stack-xs" style={{ fontSize: '0.86rem' }}>
                <div style={{ fontWeight: 600 }}>
                  {unit.curator.isPublic && unit.curator.slug && onNavigate ? (
                    <button
                      type="button"
                      style={{
                        border: 'none',
                        background: 'transparent',
                        padding: 0,
                        fontWeight: 600,
                        color: 'var(--em-text-primary)',
                        textDecoration: 'underline',
                        cursor: 'pointer',
                      }}
                      onClick={() => onNavigate(`/perfil/${encodeURIComponent(unit.curator!.slug!)}`)}
                    >
                      {unit.curator.fullName}
                    </button>
                  ) : (
                    unit.curator.fullName
                  )}
                </div>
                <div style={{ color: 'var(--em-text-muted)' }}>
                  Checklist anti-abuso: <strong>4/4 verificado</strong> · +{unit.creditMinutesAwarded} min
                </div>
                <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', marginTop: '0.25rem' }}>
                  {unit.curator.lattesUrl && (
                    <a href={unit.curator.lattesUrl} target="_blank" rel="noopener noreferrer">
                      Lattes ↗
                    </a>
                  )}
                  {unit.curator.githubUrl && (
                    <a href={unit.curator.githubUrl} target="_blank" rel="noopener noreferrer">
                      GitHub ↗
                    </a>
                  )}
                  {unit.curator.linkedinUrl && (
                    <a href={unit.curator.linkedinUrl} target="_blank" rel="noopener noreferrer">
                      LinkedIn ↗
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--em-text-muted)' }}>
                {unit.status === 'APPROVED_PUBLISHED'
                  ? isPt
                    ? 'Validada pelo comitê editorial Ementaris.'
                    : 'Validated by the Ementaris editorial board.'
                  : isPt
                    ? 'Aguardando revisão de um curador humano.'
                    : 'Awaiting human curator review.'}
              </p>
            )}
          </Card>

          {/* Traceability & Public Audit Log */}
          <Card padding="md">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.55rem' }}>
              <FileCode2 size={16} />
              <strong style={{ fontSize: '0.95rem' }}>
                {isPt ? 'Rastreabilidade & Auditoria' : 'Traceability & Audit'}
              </strong>
            </div>
            <div className="em-stack-xs" style={{ fontSize: '0.8rem', color: 'var(--em-text-secondary)', marginBottom: '0.75rem' }}>
              <div>
                Modelo: <code>{unit.modelUsed}</code>
              </div>
              <div>
                Prompt: <code>{unit.promptVersion}</code>
              </div>
              <div>
                Tokens: <code>{unit.tokensConsumed}</code>
              </div>
            </div>
            <Button
              size="sm"
              variant="secondary"
              style={{ width: '100%' }}
              onClick={() => setShowAudit((v) => !v)}
            >
              {showAudit
                ? isPt
                  ? 'Ocultar Log Público'
                  : 'Hide Public Log'
                : isPt
                  ? `Inspecionar Log Público (${auditLogs.length})`
                  : `Inspect Public Log (${auditLogs.length})`}
            </Button>

            {showAudit && (
              <pre
                style={{
                  margin: '0.75rem 0 0',
                  padding: '0.75rem',
                  borderRadius: '8px',
                  background: '#13241F',
                  color: '#E2E8F0',
                  fontSize: '0.72rem',
                  overflowX: 'auto',
                  maxHeight: '280px',
                }}
              >
                {JSON.stringify(auditLogs, null, 2)}
              </pre>
            )}
          </Card>
        </aside>
      </div>
    </article>
  );
}
