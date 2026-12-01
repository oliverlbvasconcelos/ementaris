import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Link2, Sparkles, Trash2, X } from 'lucide-react';
import type {
  CurriculumComponentItem,
  CurriculumGapAnalysis,
  CurriculumSourceLinkItem,
  GeneratedProposalItem,
  Locale,
  SourceLinkType,
  SourceRecordItem,
} from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { knowledgeApi, sourcesApi } from '../services/api';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { PageHeader } from './ui/PageHeader';
import { EmptyState, ErrorState } from './ui/StateViews';
import { useToast } from './ui/ToastProvider';

interface KnowledgeWorkspaceProps {
  locale: Locale;
  authToken: string;
  activeOrgId: string;
  canEdit: boolean;
  components: CurriculumComponentItem[];
  onComponentUpdated: () => void;
}

export function KnowledgeWorkspace({
  locale,
  authToken,
  activeOrgId,
  canEdit,
  components,
  onComponentUpdated,
}: KnowledgeWorkspaceProps) {
  const isPt = locale === 'pt';
  const toast = useToast();
  const [selectedComponentId, setSelectedComponentId] = useState<string>('');
  const [orgRecords, setOrgRecords] = useState<SourceRecordItem[]>([]);
  const [links, setLinks] = useState<CurriculumSourceLinkItem[]>([]);
  const [analysis, setAnalysis] = useState<CurriculumGapAnalysis | null>(null);
  const [proposals, setProposals] = useState<GeneratedProposalItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [linkRecordId, setLinkRecordId] = useState<string>('');
  const [linkType, setLinkType] = useState<SourceLinkType>('PRIMARY_BIBLIOGRAPHY');
  const [linkRationale, setLinkRationale] = useState('');

  const [focusNotes, setFocusNotes] = useState('');
  const [generating, setGenerating] = useState(false);

  const [editingProposalId, setEditingProposalId] = useState<string | null>(null);
  const [editedSyllabus, setEditedSyllabus] = useState('');
  const [editedBibliography, setEditedBibliography] = useState('');

  const [confirmState, setConfirmState] = useState<
    | { kind: 'unlink'; id: string; title: string }
    | { kind: 'approve'; id: string }
    | { kind: 'reject'; id: string }
    | null
  >(null);

  useEffect(() => {
    if (components.length > 0 && !components.some((c) => c.id === selectedComponentId)) {
      setSelectedComponentId(components[0]!.id);
    }
  }, [components, selectedComponentId]);

  const loadComponentContext = useCallback(async () => {
    if (!activeOrgId) return;
    setError(null);
    try {
      const records = await sourcesApi.listOrganizationRecords(authToken, activeOrgId);
      setOrgRecords(records);
      if (records.length > 0 && !linkRecordId) {
        setLinkRecordId(records[0]!.id);
      }
      if (selectedComponentId) {
        const [compLinks, compAnalysis, compProposals] = await Promise.all([
          knowledgeApi.listComponentLinks(authToken, activeOrgId, selectedComponentId),
          knowledgeApi.analyzeComponent(authToken, activeOrgId, selectedComponentId),
          knowledgeApi.listProposals(authToken, activeOrgId, selectedComponentId),
        ]);
        setLinks(compLinks);
        setAnalysis(compAnalysis);
        setProposals(compProposals);
      } else {
        setLinks([]);
        setAnalysis(null);
        setProposals([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load knowledge context');
    }
  }, [authToken, activeOrgId, selectedComponentId, linkRecordId]);

  useEffect(() => {
    void loadComponentContext();
  }, [loadComponentContext]);

  async function handleLinkSource(e: FormEvent) {
    e.preventDefault();
    if (!activeOrgId || !selectedComponentId || !linkRecordId) return;
    try {
      await knowledgeApi.linkSource(authToken, activeOrgId, selectedComponentId, {
        sourceRecordId: linkRecordId,
        linkType,
        rationale: linkRationale || undefined,
      });
      setLinkRationale('');
      toast.success(isPt ? 'Referência associada ao componente.' : 'Reference linked.');
      await loadComponentContext();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to link source');
    }
  }

  async function handleGenerateProposal(e: FormEvent) {
    e.preventDefault();
    if (!activeOrgId || !selectedComponentId) return;
    setGenerating(true);
    try {
      await knowledgeApi.generateProposal(authToken, activeOrgId, selectedComponentId, {
        focusNotes: focusNotes || undefined,
      });
      setFocusNotes('');
      toast.success(
        isPt
          ? 'Proposta curricular rastreável gerada para revisão docente.'
          : 'Traceable curriculum proposal generated for faculty review.',
      );
      await loadComponentContext();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to generate proposal');
    } finally {
      setGenerating(false);
    }
  }

  async function handleSaveProposalEdit(proposalId: string) {
    if (!activeOrgId) return;
    try {
      await knowledgeApi.updateProposal(authToken, activeOrgId, proposalId, {
        editedSyllabus,
        editedBibliography,
      });
      setEditingProposalId(null);
      toast.success(isPt ? 'Edição da proposta salva.' : 'Proposal edit saved.');
      await loadComponentContext();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update proposal');
    }
  }

  async function handleConfirmAction() {
    if (!confirmState || !activeOrgId) return;
    try {
      if (confirmState.kind === 'unlink') {
        await knowledgeApi.unlinkSource(authToken, activeOrgId, confirmState.id);
        toast.info(isPt ? 'Referência desvinculada.' : 'Reference unlinked.');
      } else if (confirmState.kind === 'approve') {
        await knowledgeApi.reviewProposal(authToken, activeOrgId, confirmState.id, {
          decision: 'APPROVED',
          applyToComponent: true,
        });
        toast.success(
          isPt
            ? 'Proposta aprovada e aplicada à ementa do componente.'
            : 'Proposal approved and applied to component.',
        );
        onComponentUpdated();
      } else {
        await knowledgeApi.reviewProposal(authToken, activeOrgId, confirmState.id, {
          decision: 'REJECTED',
          applyToComponent: false,
        });
        toast.info(isPt ? 'Proposta marcada como rejeitada.' : 'Proposal rejected.');
      }
      setConfirmState(null);
      await loadComponentContext();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Operation failed');
    }
  }

  return (
    <div className="em-stack-lg">
      <PageHeader
        title={isPt ? 'Motor de Conhecimento Curricular' : 'Curriculum Knowledge Engine'}
        description={
          isPt
            ? 'Classificação temática, detecção de lacunas, associação de fontes verificáveis e propostas rastreáveis sob revisão docente.'
            : 'Thematic classification, gap detection, verifiable source linking, and traceable proposals under faculty review.'
        }
        meta={
          <Badge tone={canEdit ? 'accent' : 'neutral'} mono>
            {canEdit ? (isPt ? 'REVISÃO DOCENTE' : 'FACULTY REVIEW') : isPt ? 'CONSULTA' : 'READ-ONLY'}
          </Badge>
        }
      />

      {error && (
        <ErrorState
          title={isPt ? 'Erro ao carregar análise curricular' : 'Failed to load analysis'}
          message={error}
          onRetry={() => void loadComponentContext()}
        />
      )}

      {components.length === 0 ? (
        <EmptyState
          icon={<Sparkles size={20} />}
          title={isPt ? 'Nenhum componente curricular selecionado' : 'No curriculum components available'}
          description={
            isPt
              ? 'Selecione um curso e versão de PPC com componentes na página Estrutura Acadêmica.'
              : 'Select a program and PPC version with components in Academic Structure.'
          }
        />
      ) : (
        <>
          <Card padding="md">
            <label className="em-field">
              <span className="em-field-label">
                {isPt ? 'Componente curricular em análise' : 'Target curriculum component'}
              </span>
              <select
                value={selectedComponentId}
                onChange={(e) => setSelectedComponentId(e.target.value)}
              >
                {components.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name} ({c.workloadHours}h)
                  </option>
                ))}
              </select>
            </label>
          </Card>

          {analysis && (
            <div className="em-grid-2">
              <Card padding="lg">
                <div className="em-section-head">
                  <h2 className="em-section-heading">
                    {isPt ? 'Classificação Temática & Lacunas' : 'Themes & Detected Gaps'}
                  </h2>
                  <Badge tone={analysis.gaps.length === 0 ? 'ok' : 'warn'} mono>
                    {analysis.gaps.length} {isPt ? 'lacuna(s)' : 'gap(s)'}
                  </Badge>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '1rem' }}>
                  {analysis.themes.map((t) => (
                    <Badge key={t} tone="green">
                      {t}
                    </Badge>
                  ))}
                </div>

                {analysis.gaps.length === 0 ? (
                  <p className="em-list-meta" style={{ color: 'var(--em-status-ok)' }}>
                    {isPt
                      ? 'Nenhuma lacuna crítica detectada para este componente.'
                      : 'No critical gaps detected for this component.'}
                  </p>
                ) : (
                  <div className="em-stack-xs">
                    {analysis.gaps.map((g) => (
                      <div key={g.code} className="em-list-row">
                        <span style={{ fontSize: '0.84rem' }}>{g.message}</span>
                        <Badge tone={g.severity === 'HIGH' ? 'error' : g.severity === 'MEDIUM' ? 'warn' : 'neutral'} mono>
                          {g.severity}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card padding="lg">
                <div className="em-section-head">
                  <h2 className="em-section-heading">
                    <Link2 size={17} />
                    {isPt ? 'Referências Verificáveis Associadas' : 'Linked Verifiable References'}
                  </h2>
                  <Badge mono>{links.length}</Badge>
                </div>

                {canEdit && orgRecords.length > 0 && (
                  <form
                    onSubmit={(e) => void handleLinkSource(e)}
                    className="em-form"
                    style={{
                      paddingBottom: '1rem',
                      marginBottom: '1rem',
                      borderBottom: '1px solid var(--em-border-hairline)',
                    }}
                  >
                    <div className="em-form-row-2">
                      <select value={linkRecordId} onChange={(e) => setLinkRecordId(e.target.value)} className="em-select">
                        {orgRecords.map((r) => (
                          <option key={r.id} value={r.id}>
                            [{r.sourceSlug}] {r.title}
                          </option>
                        ))}
                      </select>
                      <select
                        value={linkType}
                        onChange={(e) => setLinkType(e.target.value as SourceLinkType)}
                        className="em-select em-mono"
                      >
                        <option value="PRIMARY_BIBLIOGRAPHY">PRIMARY_BIBLIOGRAPHY</option>
                        <option value="COMPLEMENTARY">COMPLEMENTARY</option>
                        <option value="REGULATORY">REGULATORY</option>
                        <option value="RESEARCH">RESEARCH</option>
                      </select>
                    </div>
                    <div style={{ display: 'flex', gap: '0.45rem' }}>
                      <input
                        className="em-input"
                        value={linkRationale}
                        onChange={(e) => setLinkRationale(e.target.value)}
                        placeholder={isPt ? 'Justificativa (opcional)' : 'Rationale (optional)'}
                      />
                      <Button type="submit" variant="secondary" size="sm">
                        {isPt ? 'Vincular' : 'Link'}
                      </Button>
                    </div>
                  </form>
                )}

                {links.length === 0 ? (
                  <p className="em-list-meta">
                    {isPt
                      ? 'Nenhuma referência vinculada. Importe fontes no Catálogo de Fontes.'
                      : 'No linked references yet. Import sources from the Source Catalog.'}
                  </p>
                ) : (
                  <div className="em-stack-xs" style={{ maxHeight: '16rem', overflowY: 'auto' }}>
                    {links.map((l) => (
                      <div key={l.id} className="em-list-row">
                        <div>
                          <p className="em-list-title">{l.sourceRecord.title}</p>
                          <p className="em-list-meta">
                            <span className="em-mono">{l.linkType}</span> · {l.sourceRecord.attribution}
                          </p>
                        </div>
                        {canEdit && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={isPt ? `Desvincular ${l.sourceRecord.title}` : `Unlink ${l.sourceRecord.title}`}
                            onClick={() =>
                              setConfirmState({ kind: 'unlink', id: l.id, title: l.sourceRecord.title })
                            }
                          >
                            <Trash2 size={14} />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          )}

          {canEdit && (
            <Card padding="lg">
              <div className="em-section-head">
                <h2 className="em-section-heading">
                  <Sparkles size={17} />
                  {isPt ? 'Gerar proposta curricular rastreável' : 'Generate traceable curriculum proposal'}
                </h2>
              </div>
              <form onSubmit={(e) => void handleGenerateProposal(e)} style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                <input
                  className="em-input"
                  style={{ flex: 1, minWidth: '240px' }}
                  value={focusNotes}
                  onChange={(e) => setFocusNotes(e.target.value)}
                  placeholder={
                    isPt
                      ? 'Diretriz de atualização (ex.: incluir governança de IA e ética aplicada)...'
                      : 'Focus notes (e.g. include applied ethics and modern tooling)...'
                  }
                />
                <Button type="submit" variant="primary" size="sm" disabled={generating}>
                  <Sparkles size={14} />
                  {generating
                    ? isPt
                      ? 'Gerando...'
                      : 'Generating...'
                    : isPt
                      ? 'Gerar proposta'
                      : 'Generate proposal'}
                </Button>
              </form>
            </Card>
          )}

          <div className="em-stack-md">
            {proposals.map((p) => (
              <Card key={p.id} padding="lg">
                <div className="em-section-head">
                  <div>
                    <h3 className="em-section-heading">{p.title}</h3>
                    <p className="em-section-sub em-mono">
                      {p.aiContent.provider} ({p.aiContent.model}) · {p.citedRecordIds.length}{' '}
                      {isPt ? 'fonte(s) citada(s)' : 'cited source(s)'}
                    </p>
                  </div>
                  <Badge tone={p.status === 'APPLIED' || p.status === 'APPROVED' ? 'ok' : p.status === 'REJECTED' ? 'error' : 'accent'} mono>
                    {p.status}
                  </Badge>
                </div>

                {/* Explicit 3-layer separation: Source Data / System Inferences / AI Proposal */}
                <div className="em-grid-3" style={{ marginBottom: '1rem' }}>
                  <Card padding="sm" tone="subtle">
                    <p className="em-kpi-label" style={{ margin: '0 0 0.35rem' }}>
                      1. {isPt ? 'Dados Extraídos de Fonte' : 'Extracted Source Data'}
                    </p>
                    <p className="em-list-meta" style={{ margin: 0 }}>
                      {p.extractedData.linkedSources.length}{' '}
                      {isPt ? 'referência(s) verificada(s)' : 'verified reference(s)'}
                    </p>
                    {p.extractedData.linkedSources.map((s) => (
                      <p key={s.recordId} className="em-list-meta">
                        • {s.title}
                      </p>
                    ))}
                  </Card>

                  <Card padding="sm" tone="subtle">
                    <p className="em-kpi-label" style={{ margin: '0 0 0.35rem' }}>
                      2. {isPt ? 'Inferências do Sistema' : 'System Inferences'}
                    </p>
                    <p className="em-list-title em-mono" style={{ fontSize: '0.84rem' }}>
                      {isPt ? 'Cobertura' : 'Coverage'}:{' '}
                      {Math.round(p.systemInferences.coverageScore * 100)}%
                    </p>
                    <p className="em-list-meta">{p.systemInferences.recencyAssessment}</p>
                  </Card>

                  <Card padding="sm" tone="subtle">
                    <p className="em-kpi-label" style={{ margin: '0 0 0.35rem' }}>
                      3. {isPt ? 'Proposta Assistida' : 'Assisted Proposal'}
                    </p>
                    <p className="em-list-meta" style={{ margin: 0 }}>
                      {p.aiContent.justification}
                    </p>
                  </Card>
                </div>

                {editingProposalId === p.id ? (
                  <div className="em-form">
                    <label className="em-field">
                      <span className="em-field-label">
                        {isPt ? 'Ementa proposta (editável)' : 'Proposed syllabus (editable)'}
                      </span>
                      <textarea
                        rows={3}
                        value={editedSyllabus}
                        onChange={(e) => setEditedSyllabus(e.target.value)}
                      />
                    </label>
                    <label className="em-field">
                      <span className="em-field-label">
                        {isPt ? 'Bibliografia proposta (editável)' : 'Proposed bibliography (editable)'}
                      </span>
                      <textarea
                        rows={3}
                        value={editedBibliography}
                        onChange={(e) => setEditedBibliography(e.target.value)}
                      />
                    </label>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <Button type="button" variant="primary" size="sm" onClick={() => void handleSaveProposalEdit(p.id)}>
                        {isPt ? 'Salvar edição' : 'Save edit'}
                      </Button>
                      <Button type="button" variant="secondary" size="sm" onClick={() => setEditingProposalId(null)}>
                        {isPt ? 'Cancelar' : 'Cancel'}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="em-stack-xs">
                    <p className="em-list-body">
                      <strong>{isPt ? 'Ementa:' : 'Syllabus:'}</strong>{' '}
                      {p.editedSyllabus || p.aiContent.proposedSyllabus}
                    </p>
                    <p className="em-list-body" style={{ whiteSpace: 'pre-line' }}>
                      <strong>{isPt ? 'Bibliografia:' : 'Bibliography:'}</strong>{' '}
                      {p.editedBibliography || p.aiContent.proposedBibliography}
                    </p>
                    {canEdit && p.status !== 'APPLIED' && (
                      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', paddingTop: '0.6rem' }}>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setEditingProposalId(p.id);
                            setEditedSyllabus(p.editedSyllabus || p.aiContent.proposedSyllabus);
                            setEditedBibliography(
                              p.editedBibliography || p.aiContent.proposedBibliography,
                            );
                          }}
                        >
                          {isPt ? 'Editar proposta' : 'Edit proposal'}
                        </Button>
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => setConfirmState({ kind: 'approve', id: p.id })}
                        >
                          <Check size={14} />
                          {isPt ? 'Aprovar e aplicar no componente' : 'Approve & apply'}
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => setConfirmState({ kind: 'reject', id: p.id })}
                        >
                          <X size={14} />
                          {isPt ? 'Rejeitar' : 'Reject'}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </Card>
            ))}
          </div>
        </>
      )}

      <ConfirmDialog
        open={confirmState !== null}
        title={
          confirmState?.kind === 'unlink'
            ? isPt
              ? 'Desvincular referência?'
              : 'Unlink reference?'
            : confirmState?.kind === 'approve'
              ? isPt
                ? 'Aprovar e aplicar proposta?'
                : 'Approve and apply proposal?'
              : isPt
                ? 'Rejeitar proposta curricular?'
                : 'Reject curriculum proposal?'
        }
        description={
          confirmState?.kind === 'unlink'
            ? isPt
              ? `A referência "${confirmState.title}" será removida deste componente.`
              : `Reference "${confirmState.title}" will be unlinked from this component.`
            : confirmState?.kind === 'approve'
              ? isPt
                ? 'A ementa e a bibliografia do componente curricular serão atualizadas com esta proposta.'
                : 'The component syllabus and bibliography will be updated with this proposal.'
              : isPt
                ? 'A proposta será marcada como rejeitada no histórico de revisão.'
                : 'The proposal will be marked as rejected in the review history.'
        }
        confirmLabel={
          confirmState?.kind === 'approve'
            ? isPt
              ? 'Aprovar e aplicar'
              : 'Approve & apply'
            : confirmState?.kind === 'unlink'
              ? isPt
                ? 'Desvincular'
                : 'Unlink'
              : isPt
                ? 'Rejeitar'
                : 'Reject'
        }
        cancelLabel={isPt ? 'Cancelar' : 'Cancel'}
        destructive={confirmState?.kind !== 'approve'}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => void handleConfirmAction()}
      />
    </div>
  );
}
