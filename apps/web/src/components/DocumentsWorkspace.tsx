import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, FileSpreadsheet, FileText, GitCompare, Upload, X } from 'lucide-react';
import type {
  AcademicProgramItem,
  CurriculumVersionItem,
  DocumentImportItem,
  ExtractedComponentCandidate,
  Locale,
} from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { academicApi, documentsApi } from '../services/api';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { PageHeader } from './ui/PageHeader';
import { EmptyState, ErrorState, LoadingState } from './ui/StateViews';
import { TechnicalMeta } from './ui/TechnicalMeta';
import { useToast } from './ui/ToastProvider';

interface DocumentsWorkspaceProps {
  locale: Locale;
  authToken: string;
  activeOrgId: string;
  canEdit: boolean;
  programs: AcademicProgramItem[];
  onVersionApproved: () => void;
}

export function DocumentsWorkspace({
  locale,
  authToken,
  activeOrgId,
  canEdit,
  programs,
  onVersionApproved,
}: DocumentsWorkspaceProps) {
  const isPt = locale === 'pt';
  const toast = useToast();
  const [docs, setDocs] = useState<DocumentImportItem[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmReject, setConfirmReject] = useState(false);

  const [file, setFile] = useState<File | null>(null);
  const [uploadProgramId, setUploadProgramId] = useState<string>('');
  const [curriculaOptions, setCurriculaOptions] = useState<CurriculumVersionItem[]>([]);
  const [baseCurriculumId, setBaseCurriculumId] = useState<string>('');

  const [editableItems, setEditableItems] = useState<ExtractedComponentCandidate[]>([]);
  const [approveProgramId, setApproveProgramId] = useState<string>('');
  const [approveVersionCode, setApproveVersionCode] = useState('2026.2');
  const [approveTitle, setApproveTitle] = useState('');
  const [approveYear, setApproveYear] = useState(2026);
  const [reviewNotes, setReviewNotes] = useState('');

  const selectedDoc = docs.find((d) => d.id === selectedDocId) ?? null;

  const loadDocuments = useCallback(async () => {
    if (!activeOrgId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await documentsApi.listDocuments(authToken, activeOrgId);
      setDocs(list);
      if (list.length > 0 && !list.some((d) => d.id === selectedDocId)) {
        setSelectedDocId(list[0]!.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load documents');
    } finally {
      setLoading(false);
    }
  }, [authToken, activeOrgId, selectedDocId]);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  useEffect(() => {
    if (programs.length > 0 && !uploadProgramId) {
      setUploadProgramId(programs[0]!.id);
      setApproveProgramId(programs[0]!.id);
    }
  }, [programs, uploadProgramId]);

  useEffect(() => {
    if (!activeOrgId || !uploadProgramId) {
      setCurriculaOptions([]);
      return;
    }
    academicApi
      .listCurricula(authToken, activeOrgId, uploadProgramId)
      .then((list) => setCurriculaOptions(list))
      .catch(() => setCurriculaOptions([]));
  }, [authToken, activeOrgId, uploadProgramId]);

  useEffect(() => {
    if (selectedDoc?.extraction?.items) {
      setEditableItems(selectedDoc.extraction.items);
      setApproveTitle(
        selectedDoc.extraction.detectedProgramName
          ? `PPC ${selectedDoc.extraction.detectedProgramName}`
          : `PPC Importado (${selectedDoc.fileName})`,
      );
      if (selectedDoc.programId) {
        setApproveProgramId(selectedDoc.programId);
      }
    } else {
      setEditableItems([]);
    }
  }, [selectedDoc]);

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!file || !activeOrgId) return;
    setUploading(true);
    try {
      const created = await documentsApi.importDocument(authToken, activeOrgId, file, {
        programId: uploadProgramId || undefined,
        baseCurriculumId: baseCurriculumId || undefined,
      });
      setFile(null);
      setSelectedDocId(created.id);
      toast.success(
        isPt
          ? `Documento "${created.fileName}" processado (${created.extraction?.items.length ?? 0} componentes).`
          : `Document "${created.fileName}" processed (${created.extraction?.items.length ?? 0} components).`,
      );
      await loadDocuments();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  async function handleSaveReview() {
    if (!selectedDoc || !activeOrgId) return;
    setSaving(true);
    try {
      const updated = await documentsApi.updateItems(authToken, activeOrgId, selectedDoc.id, {
        items: editableItems,
        baseCurriculumId: baseCurriculumId || selectedDoc.baseCurriculumId || undefined,
        notes: reviewNotes || undefined,
      });
      setDocs((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      toast.success(isPt ? 'Revisão manual salva e diff atualizado.' : 'Review saved and diff updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save review');
    } finally {
      setSaving(false);
    }
  }

  async function handleApprove(e: FormEvent) {
    e.preventDefault();
    if (!selectedDoc || !activeOrgId || !approveProgramId) return;
    setSaving(true);
    try {
      const res = await documentsApi.approveDocument(authToken, activeOrgId, selectedDoc.id, {
        programId: approveProgramId,
        versionCode: approveVersionCode,
        title: approveTitle,
        effectiveYear: Number(approveYear),
        notes: reviewNotes || undefined,
      });
      setDocs((prev) => prev.map((d) => (d.id === res.document.id ? res.document : d)));
      toast.success(
        isPt
          ? `PPC aprovado! Versão ${res.curriculum.versionCode} criada em rascunho.`
          : `PPC approved! Version ${res.curriculum.versionCode} created as draft.`,
      );
      onVersionApproved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Approval failed');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmReject() {
    if (!selectedDoc || !activeOrgId) return;
    setSaving(true);
    try {
      const updated = await documentsApi.rejectDocument(
        authToken,
        activeOrgId,
        selectedDoc.id,
        reviewNotes || undefined,
      );
      setDocs((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      setConfirmReject(false);
      toast.info(isPt ? 'Importação rejeitada.' : 'Import rejected.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Rejection failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="em-stack-lg">
      <PageHeader
        title={isPt ? 'Importação Documental de PPC' : 'PPC Document Import'}
        description={
          isPt
            ? 'Envie documentos PDF, DOCX, CSV ou XLSX com validação de integridade SHA-256, comparação de versões e revisão humana.'
            : 'Upload PDF, DOCX, CSV, or XLSX curriculum files with SHA-256 verification, version diff, and manual review.'
        }
        meta={
          <Badge tone="green" mono>
            {docs.length} {isPt ? 'importação(ões)' : 'import(s)'}
          </Badge>
        }
      />

      {error && (
        <ErrorState
          title={isPt ? 'Erro ao carregar documentos' : 'Failed to load documents'}
          message={error}
          onRetry={() => void loadDocuments()}
        />
      )}

      {canEdit && (
        <Card padding="lg">
          <div className="em-section-head">
            <h2 className="em-section-heading">
              <Upload size={17} />
              {isPt ? 'Importar novo documento de PPC' : 'Import new curriculum document'}
            </h2>
          </div>

          <form onSubmit={(e) => void handleUpload(e)} className="em-form">
            <div className="em-form-row-3">
              <label className="em-field">
                <span className="em-field-label">
                  {isPt ? 'Arquivo (máx. 10 MB)' : 'File (max 10 MB)'}{' '}
                  <span className="em-field-req">*</span>
                </span>
                <input
                  type="file"
                  accept=".pdf,.docx,.csv,.xlsx"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  required
                />
              </label>

              <label className="em-field">
                <span className="em-field-label">{isPt ? 'Curso relacionado' : 'Target program'}</span>
                <select value={uploadProgramId} onChange={(e) => setUploadProgramId(e.target.value)}>
                  <option value="">{isPt ? '— Nenhum —' : '— None —'}</option>
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="em-field">
                <span className="em-field-label">{isPt ? 'Comparar com PPC base' : 'Compare with base PPC'}</span>
                <select value={baseCurriculumId} onChange={(e) => setBaseCurriculumId(e.target.value)}>
                  <option value="">{isPt ? '— Sem comparação —' : '— No comparison —'}</option>
                  {curriculaOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.versionCode} — {c.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div>
              <Button type="submit" variant="primary" size="sm" disabled={!file || uploading}>
                <Upload size={14} />
                {uploading
                  ? isPt
                    ? 'Extraindo...'
                    : 'Extracting...'
                  : isPt
                    ? 'Enviar e extrair'
                    : 'Upload & extract'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {loading ? (
        <LoadingState rows={3} />
      ) : (
        <div className="em-grid-asymmetric">
          <Card padding="lg">
            <div className="em-section-head">
              <h2 className="em-section-heading">
                {isPt ? 'Histórico de Importações' : 'Import History'}
              </h2>
              <Badge mono>{docs.length}</Badge>
            </div>

            {docs.length === 0 ? (
              <EmptyState
                icon={<FileText size={20} />}
                title={isPt ? 'Nenhum documento importado' : 'No imported documents'}
                description={
                  isPt
                    ? 'Envie um arquivo de PPC acima para iniciar a extração.'
                    : 'Upload a curriculum file above to start extraction.'
                }
              />
            ) : (
              <div className="em-stack-xs">
                {docs.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => setSelectedDocId(doc.id)}
                    className={`em-list-row em-list-row--interactive ${
                      selectedDocId === doc.id ? 'em-list-row--selected' : ''
                    }`}
                    style={{ flexDirection: 'column', gap: '0.35rem' }}
                  >
                    <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                      <span className="em-list-title" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                        {doc.format === 'CSV' || doc.format === 'XLSX' ? (
                          <FileSpreadsheet size={14} />
                        ) : (
                          <FileText size={14} />
                        )}
                        {doc.fileName}
                      </span>
                      <Badge tone={doc.status === 'APPROVED' ? 'ok' : doc.status === 'REJECTED' ? 'error' : 'neutral'} mono>
                        {doc.status}
                      </Badge>
                    </div>
                    <div className="em-list-meta em-mono">
                      {doc.format} · {(doc.sizeBytes / 1024).toFixed(1)} KB ·{' '}
                      {Math.round((doc.extraction?.overallConfidence ?? 0) * 100)}%
                    </div>
                  </button>
                ))}
              </div>
            )}
          </Card>

          <Card padding="lg">
            {!selectedDoc ? (
              <EmptyState
                title={isPt ? 'Selecione um documento' : 'Select a document'}
                description={
                  isPt
                    ? 'Escolha uma importação ao lado para revisar componentes e comparação de versões.'
                    : 'Choose an import on the left to inspect extracted components and version diffs.'
                }
              />
            ) : (
              <div className="em-stack-md">
                <div className="em-section-head" style={{ marginBottom: 0 }}>
                  <h2 className="em-section-heading">{selectedDoc.fileName}</h2>
                  <Badge tone={selectedDoc.status === 'APPROVED' ? 'ok' : 'accent'} mono>
                    {selectedDoc.status}
                  </Badge>
                </div>

                <TechnicalMeta
                  items={[
                    { label: 'SHA-256', value: `${selectedDoc.sha256.slice(0, 18)}…` },
                    { label: isPt ? 'Formato' : 'Format', value: selectedDoc.format },
                    {
                      label: isPt ? 'Confiança' : 'Confidence',
                      value: `${Math.round((selectedDoc.extraction?.overallConfidence ?? 0) * 100)}%`,
                    },
                  ]}
                />

                {selectedDoc.extraction?.diffSummary && (
                  <Card padding="md" tone="subtle">
                    <div className="em-section-head" style={{ marginBottom: '0.6rem' }}>
                      <span className="em-list-title" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                        <GitCompare size={15} />
                        {isPt ? 'Comparação com PPC Base:' : 'Diff vs Base PPC:'}{' '}
                        {selectedDoc.extraction.diffSummary.baseCurriculumTitle}
                      </span>
                      <Badge tone="accent" mono>
                        {Math.round(selectedDoc.extraction.diffSummary.similarityScore * 100)}%
                      </Badge>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <Badge tone="ok" mono>
                        +{selectedDoc.extraction.diffSummary.added.length} {isPt ? 'Adicionadas' : 'Added'}
                      </Badge>
                      <Badge tone="warn" mono>
                        ~{selectedDoc.extraction.diffSummary.modified.length} {isPt ? 'Alteradas' : 'Modified'}
                      </Badge>
                      <Badge tone="error" mono>
                        -{selectedDoc.extraction.diffSummary.removed.length} {isPt ? 'Removidas' : 'Removed'}
                      </Badge>
                      <Badge tone="neutral" mono>
                        ={selectedDoc.extraction.diffSummary.unchangedCount} {isPt ? 'Iguais' : 'Unchanged'}
                      </Badge>
                    </div>
                  </Card>
                )}

                <div>
                  <div className="em-section-head">
                    <h3 className="em-list-title">
                      {isPt
                        ? `Componentes Extraídos (${editableItems.length})`
                        : `Extracted Components (${editableItems.length})`}
                    </h3>
                    {canEdit && selectedDoc.status !== 'APPROVED' && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={saving}
                        onClick={() => void handleSaveReview()}
                      >
                        {isPt ? 'Salvar revisão manual' : 'Save manual review'}
                      </Button>
                    )}
                  </div>

                  <div className="em-stack-sm" style={{ maxHeight: '22rem', overflowY: 'auto' }}>
                    {editableItems.map((item, idx) => (
                      <div key={`${item.code}-${idx}`} className="em-list-row" style={{ flexDirection: 'column', gap: '0.5rem' }}>
                        <div className="em-form-row-3" style={{ width: '100%' }}>
                          <input
                            className="em-input em-mono"
                            value={item.code}
                            disabled={!canEdit || selectedDoc.status === 'APPROVED'}
                            onChange={(e) => {
                              const next = [...editableItems];
                              next[idx] = { ...item, code: e.target.value };
                              setEditableItems(next);
                            }}
                          />
                          <input
                            className="em-input"
                            value={item.name}
                            disabled={!canEdit || selectedDoc.status === 'APPROVED'}
                            onChange={(e) => {
                              const next = [...editableItems];
                              next[idx] = { ...item, name: e.target.value };
                              setEditableItems(next);
                            }}
                          />
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <input
                              type="number"
                              className="em-input em-mono"
                              value={item.workloadHours}
                              disabled={!canEdit || selectedDoc.status === 'APPROVED'}
                              onChange={(e) => {
                                const next = [...editableItems];
                                next[idx] = { ...item, workloadHours: Number(e.target.value) || 60 };
                                setEditableItems(next);
                              }}
                            />
                            <span className="em-mono" style={{ fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                              h · {Math.round(item.confidence * 100)}%
                            </span>
                          </div>
                        </div>
                        <textarea
                          rows={2}
                          className="em-textarea"
                          value={item.syllabus}
                          disabled={!canEdit || selectedDoc.status === 'APPROVED'}
                          onChange={(e) => {
                            const next = [...editableItems];
                            next[idx] = { ...item, syllabus: e.target.value };
                            setEditableItems(next);
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {canEdit && selectedDoc.status !== 'APPROVED' && (
                  <Card padding="md" tone="subtle">
                    <form onSubmit={(e) => void handleApprove(e)} className="em-form">
                      <h3 className="em-list-title">
                        {isPt
                          ? 'Aprovar e gerar nova versão de PPC (DRAFT)'
                          : 'Approve & create new PPC version (DRAFT)'}
                      </h3>
                      <div className="em-form-row-2">
                        <label className="em-field">
                          <span className="em-field-label">{isPt ? 'Curso' : 'Program'}</span>
                          <select
                            value={approveProgramId}
                            onChange={(e) => setApproveProgramId(e.target.value)}
                            required
                          >
                            <option value="">{isPt ? 'Selecione...' : 'Select...'}</option>
                            {programs.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.code} — {p.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="em-field">
                          <span className="em-field-label">{isPt ? 'Versão' : 'Version code'}</span>
                          <input
                            className="em-mono"
                            value={approveVersionCode}
                            onChange={(e) => setApproveVersionCode(e.target.value)}
                            required
                          />
                        </label>
                      </div>
                      <div className="em-form-row-2">
                        <label className="em-field">
                          <span className="em-field-label">{isPt ? 'Título da versão' : 'Version title'}</span>
                          <input
                            value={approveTitle}
                            onChange={(e) => setApproveTitle(e.target.value)}
                            required
                          />
                        </label>
                        <label className="em-field">
                          <span className="em-field-label">{isPt ? 'Ano vigente' : 'Effective year'}</span>
                          <input
                            type="number"
                            value={approveYear}
                            onChange={(e) => setApproveYear(Number(e.target.value))}
                            required
                          />
                        </label>
                      </div>
                      <label className="em-field">
                        <span className="em-field-label">{isPt ? 'Notas de revisão' : 'Review notes'}</span>
                        <input
                          value={reviewNotes}
                          onChange={(e) => setReviewNotes(e.target.value)}
                          placeholder={isPt ? 'Opcional' : 'Optional'}
                        />
                      </label>
                      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <Button type="submit" variant="primary" size="sm" disabled={saving}>
                          <Check size={14} />
                          {isPt ? 'Aprovar e criar PPC' : 'Approve & create PPC'}
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          disabled={saving}
                          onClick={() => setConfirmReject(true)}
                        >
                          <X size={14} />
                          {isPt ? 'Rejeitar' : 'Reject'}
                        </Button>
                      </div>
                    </form>
                  </Card>
                )}
              </div>
            )}
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={confirmReject}
        title={isPt ? 'Rejeitar importação de PPC?' : 'Reject PPC document import?'}
        description={
          isPt
            ? 'Esta importação será marcada como rejeitada e não gerará uma nova versão de PPC.'
            : 'This import will be marked as rejected and will not create a new PPC version.'
        }
        confirmLabel={isPt ? 'Rejeitar' : 'Reject'}
        cancelLabel={isPt ? 'Cancelar' : 'Cancel'}
        destructive
        busy={saving}
        onCancel={() => setConfirmReject(false)}
        onConfirm={() => void handleConfirmReject()}
      />
    </div>
  );
}
