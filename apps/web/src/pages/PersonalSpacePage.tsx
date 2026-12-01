import { useState, type FormEvent } from 'react';
import { FolderLock, Plus, Search, Trash2 } from 'lucide-react';
import type { Locale, PersonalResourceItem, PersonalSpaceResponse } from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { personalSpaceApi } from '../services/api';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState, LoadingState } from '../components/ui/StateViews';
import { useToast } from '../components/ui/ToastProvider';

interface PersonalSpacePageProps {
  locale: Locale;
  authToken: string;
  personalSpace: PersonalSpaceResponse | null;
  loading: boolean;
  onRefresh: () => Promise<void>;
}

export function PersonalSpacePage({
  locale,
  authToken,
  personalSpace,
  loading,
  onRefresh,
}: PersonalSpacePageProps) {
  const isPt = locale === 'pt';
  const toast = useToast();

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [search, setSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<PersonalResourceItem | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const resources = personalSpace?.resources ?? [];
  const filtered = search.trim()
    ? resources.filter(
        (r) =>
          r.title.toLowerCase().includes(search.toLowerCase()) ||
          r.content.toLowerCase().includes(search.toLowerCase()),
      )
    : resources;

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      await personalSpaceApi.createResource(authToken, {
        title: title.trim(),
        content: content.trim(),
      });
      setTitle('');
      setContent('');
      await onRefresh();
      toast.success(
        isPt ? 'Recurso salvo na sua biblioteca.' : 'Resource saved to your library.',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await personalSpaceApi.deleteResource(authToken, pendingDelete.id);
      setPendingDelete(null);
      await onRefresh();
      toast.success(isPt ? 'Recurso removido.' : 'Resource deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="em-stack-lg">
      <PageHeader
        title={isPt ? 'Minha Biblioteca' : 'My Library'}
        description={
          isPt
            ? 'Repositório privado e isolado para suas anotações, roteiros de leitura e referências de estudo.'
            : 'Private, isolated repository for your study notes, reading guides, and personal references.'
        }
        meta={
          <Badge tone="green" mono>
            {resources.length} {isPt ? 'registro(s)' : 'item(s)'}
          </Badge>
        }
      />

      <div className="em-grid-asymmetric">
        <Card padding="lg">
          <div className="em-section-head">
            <h2 className="em-section-heading">
              {isPt ? 'Novo recurso privado' : 'New private resource'}
            </h2>
          </div>

          {formError && (
            <div className="em-banner em-banner--error" role="alert" style={{ marginBottom: '0.9rem' }}>
              {formError}
            </div>
          )}

          <form onSubmit={(e) => void handleCreate(e)} className="em-form">
            <label className="em-field">
              <span className="em-field-label">
                {isPt ? 'Título' : 'Title'} <span className="em-field-req">*</span>
              </span>
              <input
                type="text"
                required
                minLength={2}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={isPt ? 'Ex.: Resumo de Governança de IA' : 'e.g. AI Governance Notes'}
              />
            </label>

            <label className="em-field">
              <span className="em-field-label">
                {isPt ? 'Conteúdo / Anotações' : 'Content / Notes'}{' '}
                <span className="em-field-req">*</span>
              </span>
              <textarea
                rows={5}
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder={
                  isPt
                    ? 'Registre trechos, referências bibliográficas ou sínteses pessoais...'
                    : 'Record excerpts, bibliographic references, or personal synthesis...'
                }
              />
            </label>

            <Button type="submit" variant="primary" size="sm" disabled={submitting}>
              <Plus size={14} />
              {submitting
                ? isPt
                  ? 'Salvando...'
                  : 'Saving...'
                : isPt
                  ? 'Salvar recurso'
                  : 'Save resource'}
            </Button>
          </form>
        </Card>

        <Card padding="lg">
          <div className="em-section-head">
            <div>
              <h2 className="em-section-heading">
                <FolderLock size={17} />
                {personalSpace?.name ?? (isPt ? 'Meus recursos privados' : 'My private resources')}
              </h2>
              <p className="em-section-sub">
                {isPt
                  ? 'Estes registros nunca são compartilhados automaticamente.'
                  : 'These records are never shared automatically.'}
              </p>
            </div>

            {resources.length > 0 && (
              <div style={{ position: 'relative', minWidth: '210px' }}>
                <Search
                  size={14}
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    left: '0.65rem',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--em-text-muted)',
                  }}
                />
                <input
                  type="search"
                  className="em-input"
                  style={{ paddingLeft: '2rem' }}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={isPt ? 'Filtrar anotações...' : 'Filter notes...'}
                  aria-label={isPt ? 'Filtrar anotações' : 'Filter notes'}
                />
              </div>
            )}
          </div>

          {loading ? (
            <LoadingState rows={3} />
          ) : resources.length === 0 ? (
            <EmptyState
              icon={<FolderLock size={20} />}
              title={isPt ? 'Sua biblioteca está vazia' : 'Your library is empty'}
              description={
                isPt
                  ? 'Crie sua primeira nota privada ao lado ou copie um recurso da Comunidade.'
                  : 'Create your first private note alongside or copy a resource from the Community.'
              }
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<Search size={20} />}
              title={isPt ? 'Nenhum resultado para o filtro' : 'No matching notes'}
              description={
                isPt
                  ? 'Tente outro termo de busca ou limpe o filtro.'
                  : 'Try another search term or clear the filter.'
              }
            />
          ) : (
            <div className="em-stack-sm">
              {filtered.map((res) => (
                <article key={res.id} className="em-list-row">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h3 className="em-list-title">{res.title}</h3>
                    <p className="em-list-body" style={{ whiteSpace: 'pre-wrap' }}>
                      {res.content}
                    </p>
                    <p className="em-list-meta em-mono">
                      {new Date(res.createdAt).toLocaleDateString(isPt ? 'pt-BR' : 'en-US')}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={isPt ? `Excluir ${res.title}` : `Delete ${res.title}`}
                    onClick={() => setPendingDelete(res)}
                  >
                    <Trash2 size={14} />
                  </Button>
                </article>
              ))}
            </div>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title={isPt ? 'Excluir recurso privado?' : 'Delete private resource?'}
        description={
          pendingDelete
            ? isPt
              ? `O recurso "${pendingDelete.title}" será removido permanentemente da sua biblioteca.`
              : `The resource "${pendingDelete.title}" will be permanently removed from your library.`
            : ''
        }
        confirmLabel={isPt ? 'Excluir' : 'Delete'}
        cancelLabel={isPt ? 'Cancelar' : 'Cancel'}
        destructive
        busy={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
