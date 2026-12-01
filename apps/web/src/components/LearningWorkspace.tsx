import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CheckSquare, ExternalLink, FolderPlus, Plus, Route, Square, Trash2 } from 'lucide-react';
import type {
  CurriculumComponentItem,
  LearningPathItem,
  Locale,
  PersonalCollectionItem,
} from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { learningApi } from '../services/api';
import { sanitizeHttpUrl } from '../utils/url';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { PageHeader } from './ui/PageHeader';
import { EmptyState, ErrorState, LoadingState } from './ui/StateViews';
import { useToast } from './ui/ToastProvider';

interface LearningWorkspaceProps {
  locale: Locale;
  authToken: string;
  components: CurriculumComponentItem[];
}

export function LearningWorkspace({ locale, authToken, components }: LearningWorkspaceProps) {
  const isPt = locale === 'pt';
  const toast = useToast();
  const [collections, setCollections] = useState<PersonalCollectionItem[]>([]);
  const [paths, setPaths] = useState<LearningPathItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [colName, setColName] = useState('');
  const [colDesc, setColDesc] = useState('');
  const [itemColId, setItemColId] = useState('');
  const [itemTitle, setItemTitle] = useState('');
  const [itemUrl, setItemUrl] = useState('');

  const [pathTitle, setPathTitle] = useState('');
  const [pathGoal, setPathGoal] = useState('');
  const [pathCompId, setPathCompId] = useState('');
  const [stepTitleByPath, setStepTitleByPath] = useState<Record<string, string>>({});
  const [pendingDeleteCol, setPendingDeleteCol] = useState<PersonalCollectionItem | null>(null);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [cols, lpaths] = await Promise.all([
        learningApi.listCollections(authToken),
        learningApi.listPaths(authToken),
      ]);
      setCollections(cols);
      setPaths(lpaths);
      if (cols.length > 0 && !cols.some((c) => c.id === itemColId)) {
        setItemColId(cols[0]!.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load learning space');
    } finally {
      setLoading(false);
    }
  }, [authToken, itemColId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleCreateCollection(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await learningApi.createCollection(authToken, {
        name: colName.trim(),
        description: colDesc.trim() || undefined,
      });
      setColName('');
      setColDesc('');
      setItemColId(created.id);
      toast.success(isPt ? 'Coleção criada.' : 'Collection created.');
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddItem(e: FormEvent) {
    e.preventDefault();
    if (!itemColId) return;
    setBusy(true);
    try {
      await learningApi.addCollectionItem(authToken, itemColId, {
        title: itemTitle.trim(),
        url: itemUrl.trim() || undefined,
      });
      setItemTitle('');
      setItemUrl('');
      toast.success(isPt ? 'Item salvo na coleção.' : 'Item saved to collection.');
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreatePath(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await learningApi.createPath(authToken, {
        title: pathTitle.trim(),
        goal: pathGoal.trim() || undefined,
        componentId: pathCompId || undefined,
      });
      setPathTitle('');
      setPathGoal('');
      toast.success(isPt ? 'Trilha de aprendizagem criada.' : 'Learning path created.');
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddStep(pathId: string) {
    const title = stepTitleByPath[pathId]?.trim();
    if (!title) return;
    setBusy(true);
    try {
      await learningApi.addPathStep(authToken, pathId, { title });
      setStepTitleByPath((prev) => ({ ...prev, [pathId]: '' }));
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleStep(stepId: string, completed: boolean) {
    try {
      await learningApi.togglePathStep(authToken, stepId, completed);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error');
    }
  }

  async function handleConfirmDeleteCollection() {
    if (!pendingDeleteCol) return;
    setBusy(true);
    try {
      await learningApi.deleteCollection(authToken, pendingDeleteCol.id);
      setPendingDeleteCol(null);
      toast.success(isPt ? 'Coleção excluída.' : 'Collection deleted.');
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="em-stack-lg">
      <PageHeader
        title={isPt ? 'Trilhas & Coleções' : 'Learning Paths & Collections'}
        description={
          isPt
            ? 'Organize trilhas de estudo com progresso por etapas e coleções temáticas na sua conta.'
            : 'Organize step-by-step study paths and thematic collections in your account.'
        }
        meta={
          <Badge tone="green" mono>
            {paths.length} {isPt ? 'trilha(s)' : 'path(s)'} · {collections.length}{' '}
            {isPt ? 'coleção(ões)' : 'collection(s)'}
          </Badge>
        }
      />

      {error && (
        <ErrorState
          title={isPt ? 'Falha ao carregar trilhas e coleções' : 'Failed to load learning space'}
          message={error}
          retryLabel={isPt ? 'Tentar novamente' : 'Retry'}
          onRetry={() => void loadAll()}
        />
      )}

      {loading ? (
        <LoadingState rows={3} />
      ) : (
        <div className="em-grid-2">
          {/* Learning Paths */}
          <Card padding="lg">
            <div className="em-section-head">
              <h2 className="em-section-heading">
                <Route size={17} />
                {isPt ? 'Trilhas de Aprendizagem' : 'Personal Learning Paths'}
              </h2>
              <Badge mono>{paths.length}</Badge>
            </div>

            <form
              onSubmit={(e) => void handleCreatePath(e)}
              className="em-form"
              style={{
                paddingBottom: '1.1rem',
                marginBottom: '1.1rem',
                borderBottom: '1px solid var(--em-border-hairline)',
              }}
            >
              <label className="em-field">
                <span className="em-field-label">
                  {isPt ? 'Título da trilha' : 'Path title'} <span className="em-field-req">*</span>
                </span>
                <input
                  value={pathTitle}
                  onChange={(e) => setPathTitle(e.target.value)}
                  placeholder={isPt ? 'Ex.: Fundamentos de IA' : 'e.g. Foundations of AI'}
                  required
                />
              </label>

              <div className="em-form-row-2">
                <label className="em-field">
                  <span className="em-field-label">{isPt ? 'Objetivo (opcional)' : 'Goal (optional)'}</span>
                  <input
                    value={pathGoal}
                    onChange={(e) => setPathGoal(e.target.value)}
                    placeholder={isPt ? 'Meta de estudo' : 'Study goal'}
                  />
                </label>

                <label className="em-field">
                  <span className="em-field-label">{isPt ? 'Disciplina (opcional)' : 'Component'}</span>
                  <select value={pathCompId} onChange={(e) => setPathCompId(e.target.value)}>
                    <option value="">
                      {isPt ? 'Autodidata (sem vínculo)' : 'Self-paced (unlinked)'}
                    </option>
                    {components.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <Button type="submit" variant="primary" size="sm" disabled={busy}>
                <Plus size={14} />
                {isPt ? 'Criar trilha' : 'Create path'}
              </Button>
            </form>

            {paths.length === 0 ? (
              <EmptyState
                icon={<Route size={20} />}
                title={isPt ? 'Nenhuma trilha criada ainda' : 'No learning paths yet'}
                description={
                  isPt
                    ? 'Crie uma trilha acima para acompanhar suas leituras e etapas de estudo.'
                    : 'Create a path above to track your study steps.'
                }
              />
            ) : (
              <div className="em-stack-md">
                {paths.map((p) => (
                  <article key={p.id} className="em-list-row" style={{ flexDirection: 'column', gap: '0.65rem' }}>
                    <div
                      style={{
                        width: '100%',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: '0.5rem',
                      }}
                    >
                      <div>
                        <h3 className="em-list-title">{p.title}</h3>
                        {p.componentCode && (
                          <p className="em-list-meta em-mono">
                            {p.componentCode} — {p.componentName}
                          </p>
                        )}
                        {p.goal && <p className="em-list-meta">{p.goal}</p>}
                      </div>
                      <Badge tone={p.progressPercent === 100 ? 'ok' : 'accent'} mono>
                        {p.progressPercent}%
                      </Badge>
                    </div>

                    <div className="em-progress-track" aria-hidden="true">
                      <div className="em-progress-fill" style={{ width: `${p.progressPercent}%` }} />
                    </div>

                    <div className="em-stack-xs" style={{ width: '100%' }}>
                      {p.steps.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => void handleToggleStep(s.id, !s.completed)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            width: '100%',
                            textAlign: 'left',
                            background: 'transparent',
                            border: 'none',
                            padding: '0.28rem 0.2rem',
                            cursor: 'pointer',
                            color: s.completed ? 'var(--em-text-muted)' : 'var(--em-text-primary)',
                            textDecoration: s.completed ? 'line-through' : 'none',
                            fontSize: '0.84rem',
                          }}
                        >
                          {s.completed ? (
                            <CheckSquare size={15} style={{ color: 'var(--em-status-ok)', flexShrink: 0 }} />
                          ) : (
                            <Square size={15} style={{ color: 'var(--em-text-muted)', flexShrink: 0 }} />
                          )}
                          <span>
                            {s.orderIndex}. {s.title}
                          </span>
                        </button>
                      ))}
                    </div>

                    <div style={{ display: 'flex', gap: '0.45rem', width: '100%' }}>
                      <input
                        className="em-input"
                        value={stepTitleByPath[p.id] ?? ''}
                        onChange={(e) =>
                          setStepTitleByPath((prev) => ({ ...prev, [p.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleAddStep(p.id);
                          }
                        }}
                        placeholder={isPt ? 'Nova etapa...' : 'New step...'}
                        aria-label={isPt ? `Nova etapa para ${p.title}` : `New step for ${p.title}`}
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={busy}
                        onClick={() => void handleAddStep(p.id)}
                      >
                        {isPt ? 'Adicionar' : 'Add'}
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </Card>

          {/* Collections */}
          <Card padding="lg">
            <div className="em-section-head">
              <h2 className="em-section-heading">
                <FolderPlus size={17} />
                {isPt ? 'Coleções & Materiais Salvos' : 'Collections & Saved Materials'}
              </h2>
              <Badge mono>{collections.length}</Badge>
            </div>

            <form
              onSubmit={(e) => void handleCreateCollection(e)}
              className="em-form"
              style={{
                paddingBottom: '1rem',
                marginBottom: '1rem',
                borderBottom: '1px solid var(--em-border-hairline)',
              }}
            >
              <div className="em-form-row-2">
                <label className="em-field">
                  <span className="em-field-label">
                    {isPt ? 'Nome da coleção' : 'Collection name'} <span className="em-field-req">*</span>
                  </span>
                  <input
                    value={colName}
                    onChange={(e) => setColName(e.target.value)}
                    placeholder={isPt ? 'Ex.: Artigos Seminais' : 'e.g. Seminal Papers'}
                    required
                  />
                </label>
                <label className="em-field">
                  <span className="em-field-label">{isPt ? 'Descrição' : 'Description'}</span>
                  <input
                    value={colDesc}
                    onChange={(e) => setColDesc(e.target.value)}
                    placeholder={isPt ? 'Opcional' : 'Optional'}
                  />
                </label>
              </div>
              <Button type="submit" variant="primary" size="sm" disabled={busy}>
                <Plus size={14} />
                {isPt ? 'Criar coleção' : 'Create collection'}
              </Button>
            </form>

            {collections.length > 0 && (
              <form
                onSubmit={(e) => void handleAddItem(e)}
                className="em-form"
                style={{
                  paddingBottom: '1rem',
                  marginBottom: '1rem',
                  borderBottom: '1px solid var(--em-border-hairline)',
                }}
              >
                <label className="em-field">
                  <span className="em-field-label">{isPt ? 'Coleção destino' : 'Target collection'}</span>
                  <select value={itemColId} onChange={(e) => setItemColId(e.target.value)}>
                    {collections.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="em-form-row-2">
                  <label className="em-field">
                    <span className="em-field-label">{isPt ? 'Título do item' : 'Item title'}</span>
                    <input
                      value={itemTitle}
                      onChange={(e) => setItemTitle(e.target.value)}
                      required
                    />
                  </label>
                  <label className="em-field">
                    <span className="em-field-label">URL ({isPt ? 'opcional' : 'optional'})</span>
                    <input
                      type="url"
                      value={itemUrl}
                      onChange={(e) => setItemUrl(e.target.value)}
                      placeholder="https://..."
                    />
                  </label>
                </div>
                <Button type="submit" variant="secondary" size="sm" disabled={busy}>
                  {isPt ? 'Salvar na coleção' : 'Save to collection'}
                </Button>
              </form>
            )}

            {collections.length === 0 ? (
              <EmptyState
                icon={<FolderPlus size={20} />}
                title={isPt ? 'Nenhuma coleção criada' : 'No collections yet'}
                description={
                  isPt
                    ? 'Agrupe links, artigos e leituras recomendadas em coleções temáticas.'
                    : 'Group links, papers, and recommended readings into thematic collections.'
                }
              />
            ) : (
              <div className="em-stack-sm">
                {collections.map((c) => (
                  <article key={c.id} className="em-list-row" style={{ flexDirection: 'column', gap: '0.5rem' }}>
                    <div
                      style={{
                        width: '100%',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <div>
                        <h3 className="em-list-title">{c.name}</h3>
                        {c.description && <p className="em-list-meta">{c.description}</p>}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={isPt ? `Excluir coleção ${c.name}` : `Delete collection ${c.name}`}
                        onClick={() => setPendingDeleteCol(c)}
                      >
                        <Trash2 size={14} />
                      </Button>
                    </div>

                    {c.items.length === 0 ? (
                      <p className="em-list-meta">{isPt ? 'Coleção vazia.' : 'Empty collection.'}</p>
                    ) : (
                      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }} className="em-stack-xs">
                        {c.items.map((item) => {
                          const safeUrl = sanitizeHttpUrl(item.url);
                          return (
                            <li key={item.id} style={{ fontSize: '0.84rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                              <span>• {item.title}</span>
                              {safeUrl && (
                                <a
                                  href={safeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  style={{ color: 'var(--em-accent-text)', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}
                                >
                                  <ExternalLink size={12} />
                                </a>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </article>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={pendingDeleteCol !== null}
        title={isPt ? 'Excluir coleção?' : 'Delete collection?'}
        description={
          pendingDeleteCol
            ? isPt
              ? `A coleção "${pendingDeleteCol.name}" e todos os seus itens serão removidos.`
              : `Collection "${pendingDeleteCol.name}" and all its items will be removed.`
            : ''
        }
        confirmLabel={isPt ? 'Excluir' : 'Delete'}
        cancelLabel={isPt ? 'Cancelar' : 'Cancel'}
        destructive
        busy={busy}
        onCancel={() => setPendingDeleteCol(null)}
        onConfirm={() => void handleConfirmDeleteCollection()}
      />
    </div>
  );
}
