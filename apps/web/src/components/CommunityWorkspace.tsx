import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Bookmark, Copy, Globe2, Lock, Plus, Search, Star } from 'lucide-react';
import type { CommunityResourceItem, Locale, ResourceCopyItem } from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { communityApi } from '../services/api';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { PageHeader } from './ui/PageHeader';
import { EmptyState, ErrorState, LoadingState } from './ui/StateViews';
import { useToast } from './ui/ToastProvider';

interface CommunityWorkspaceProps {
  locale: Locale;
  authToken: string;
  onCopiedToPersonal: () => void;
}

export function CommunityWorkspace({
  locale,
  authToken,
  onCopiedToPersonal,
}: CommunityWorkspaceProps) {
  const isPt = locale === 'pt';
  const toast = useToast();
  const [discoverList, setDiscoverList] = useState<CommunityResourceItem[]>([]);
  const [myResources, setMyResources] = useState<CommunityResourceItem[]>([]);
  const [myCopies, setMyCopies] = useState<ResourceCopyItem[]>([]);
  const [searchQ, setSearchQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [title, setTitle] = useState('');
  const [subjectArea, setSubjectArea] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [license, setLicense] = useState('CC-BY-4.0');

  const [pendingUnpublishId, setPendingUnpublishId] = useState<string | null>(null);
  const [privacyPrompt, setPrivacyPrompt] = useState<{ id: string; warning: string } | null>(null);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [pub, mine, copies] = await Promise.all([
        communityApi.discover(authToken, searchQ || undefined),
        communityApi.listMyResources(authToken),
        communityApi.listMyCopies(authToken),
      ]);
      setDiscoverList(pub);
      setMyResources(mine);
      setMyCopies(copies);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load community');
    } finally {
      setLoading(false);
    }
  }, [authToken, searchQ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadAll();
    }, 220);
    return () => clearTimeout(timer);
  }, [loadAll]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await communityApi.createResource(authToken, {
        title: title.trim(),
        summary: summary.trim(),
        content: content.trim(),
        subjectArea: subjectArea.trim(),
        license: license.trim(),
      });
      setTitle('');
      setSubjectArea('');
      setSummary('');
      setContent('');
      toast.success(
        isPt
          ? 'Recurso salvo como rascunho privado.'
          : 'Resource saved as private draft.',
      );
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  async function handlePublish(id: string, acknowledgePrivacyWarnings = false) {
    setBusy(true);
    try {
      await communityApi.publishResource(authToken, id, { acknowledgePrivacyWarnings });
      setPrivacyPrompt(null);
      toast.success(isPt ? 'Recurso publicado na Comunidade.' : 'Resource published to Community.');
      await loadAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Publish failed';
      if (!acknowledgePrivacyWarnings && msg.includes('Privacy check warnings:')) {
        setPrivacyPrompt({ id, warning: msg });
      } else {
        toast.error(msg);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmUnpublish() {
    if (!pendingUnpublishId) return;
    setBusy(true);
    try {
      await communityApi.unpublishResource(authToken, pendingUnpublishId);
      setPendingUnpublishId(null);
      toast.success(isPt ? 'Publicação retirada.' : 'Resource unpublished.');
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unpublish failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleCopy(id: string) {
    try {
      const copy = await communityApi.copyToPersonalSpace(authToken, id);
      toast.success(
        isPt
          ? `Salvo na sua biblioteca com atribuição a ${copy.originalAuthorName}.`
          : `Saved to your library with attribution to ${copy.originalAuthorName}.`,
      );
      onCopiedToPersonal();
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Copy failed');
    }
  }

  return (
    <div className="em-stack-lg">
      <PageHeader
        title={isPt ? 'Comunidade Aberta' : 'Open Community'}
        description={
          isPt
            ? 'Todo recurso nasce privado por padrão. Publique voluntariamente sob licença aberta, avalie ou copie preservando atribuição.'
            : 'Every resource starts private by default. Publish voluntarily under an open license, rate, or copy with attribution.'
        }
        meta={
          <Badge tone="green" mono>
            {discoverList.length} {isPt ? 'público(s)' : 'public'}
          </Badge>
        }
      />

      {error && (
        <ErrorState
          title={isPt ? 'Erro ao carregar Comunidade' : 'Failed to load Community'}
          message={error}
          onRetry={() => void loadAll()}
        />
      )}

      <div className="em-grid-2">
        <Card padding="lg">
          <div className="em-section-head">
            <h2 className="em-section-heading">
              <Lock size={17} />
              {isPt ? 'Criar recurso (privado por padrão)' : 'Create resource (private by default)'}
            </h2>
          </div>

          <form onSubmit={(e) => void handleCreate(e)} className="em-form">
            <label className="em-field">
              <span className="em-field-label">
                {isPt ? 'Título' : 'Title'} <span className="em-field-req">*</span>
              </span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} required />
            </label>

            <div className="em-form-row-2">
              <label className="em-field">
                <span className="em-field-label">
                  {isPt ? 'Área do conhecimento' : 'Subject area'} <span className="em-field-req">*</span>
                </span>
                <input value={subjectArea} onChange={(e) => setSubjectArea(e.target.value)} required />
              </label>
              <label className="em-field">
                <span className="em-field-label">{isPt ? 'Licença' : 'License'}</span>
                <input className="em-mono" value={license} onChange={(e) => setLicense(e.target.value)} />
              </label>
            </div>

            <label className="em-field">
              <span className="em-field-label">
                {isPt ? 'Resumo objetivo' : 'Summary'} <span className="em-field-req">*</span>
              </span>
              <input value={summary} onChange={(e) => setSummary(e.target.value)} required />
            </label>

            <label className="em-field">
              <span className="em-field-label">
                {isPt ? 'Conteúdo do roteiro ou material' : 'Content'} <span className="em-field-req">*</span>
              </span>
              <textarea rows={3} value={content} onChange={(e) => setContent(e.target.value)} required />
            </label>

            <Button type="submit" variant="primary" size="sm" disabled={busy}>
              <Plus size={14} />
              {isPt ? 'Salvar rascunho privado' : 'Save private draft'}
            </Button>
          </form>
        </Card>

        <Card padding="lg">
          <div className="em-section-head">
            <h2 className="em-section-heading">
              {isPt ? 'Meus recursos & publicação voluntária' : 'My resources & publishing'}
            </h2>
            <Badge mono>{myResources.length}</Badge>
          </div>

          {loading ? (
            <LoadingState rows={2} />
          ) : myResources.length === 0 ? (
            <EmptyState
              icon={<Lock size={20} />}
              title={isPt ? 'Você ainda não criou recursos' : 'No authored resources yet'}
              description={
                isPt
                  ? 'Crie um rascunho privado ao lado e publique somente quando estiver pronto.'
                  : 'Create a private draft alongside and publish only when ready.'
              }
            />
          ) : (
            <div className="em-stack-sm">
              {myResources.map((r) => (
                <article key={r.id} className="em-list-row" style={{ flexDirection: 'column', gap: '0.5rem' }}>
                  <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <h3 className="em-list-title">{r.title}</h3>
                    <Badge tone={r.publicationStatus === 'PUBLISHED' ? 'ok' : 'neutral'} mono>
                      {r.publicationStatus} · v{r.currentVersion}
                    </Badge>
                  </div>
                  <p className="em-list-meta">{r.summary}</p>
                  <div>
                    {r.publicationStatus !== 'PUBLISHED' ? (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={busy}
                        onClick={() => void handlePublish(r.id)}
                      >
                        {isPt ? 'Publicar na Comunidade' : 'Publish to Community'}
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={busy}
                        onClick={() => setPendingUnpublishId(r.id)}
                      >
                        {isPt ? 'Retirar publicação' : 'Unpublish'}
                      </Button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card padding="lg">
        <div className="em-section-head">
          <h2 className="em-section-heading">
            <Globe2 size={17} />
            {isPt ? 'Descoberta na Comunidade' : 'Community Discovery'}
          </h2>

          <div style={{ position: 'relative', minWidth: '220px' }}>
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
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder={isPt ? 'Buscar recursos públicos...' : 'Search public resources...'}
              aria-label={isPt ? 'Buscar recursos públicos' : 'Search public resources'}
            />
          </div>
        </div>

        {loading ? (
          <LoadingState rows={2} />
        ) : discoverList.length === 0 ? (
          <EmptyState
            icon={<Globe2 size={20} />}
            title={isPt ? 'Nenhum recurso público encontrado' : 'No public resources found'}
            description={
              searchQ
                ? isPt
                  ? 'Nenhum recurso corresponde aos termos informados.'
                  : 'No resource matches your search query.'
                : isPt
                  ? 'Ainda não há recursos publicados na comunidade.'
                  : 'No community resources published yet.'
            }
          />
        ) : (
          <div className="em-grid-2">
            {discoverList.map((r) => (
              <article key={r.id} className="em-list-row" style={{ flexDirection: 'column', gap: '0.55rem' }}>
                <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                  <h3 className="em-list-title">{r.title}</h3>
                  <Badge mono>{r.license}</Badge>
                </div>
                <p className="em-list-meta">
                  {isPt ? 'Autor:' : 'Author:'} <strong>{r.authorName}</strong> · {r.subjectArea} ·{' '}
                  <span className="em-mono">v{r.currentVersion}</span>
                </p>
                <p className="em-list-body">{r.summary}</p>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', paddingTop: '0.25rem' }}>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      try {
                        await communityApi.rateResource(authToken, r.id, 5);
                        toast.success(isPt ? 'Avaliação registrada (5/5).' : 'Rating submitted (5/5).');
                        await loadAll();
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : 'Rating failed');
                      }
                    }}
                  >
                    <Star size={13} />
                    {r.averageRating ?? '—'} ({r.ratingCount})
                  </Button>

                  <Button
                    type="button"
                    variant={r.isBookmarkedByMe ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={async () => {
                      try {
                        await communityApi.toggleBookmark(authToken, r.id);
                        toast.info(
                          r.isBookmarkedByMe
                            ? isPt
                              ? 'Removido dos favoritos.'
                              : 'Removed from bookmarks.'
                            : isPt
                              ? 'Salvo nos favoritos.'
                              : 'Saved to bookmarks.',
                        );
                        await loadAll();
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : 'Bookmark failed');
                      }
                    }}
                  >
                    <Bookmark size={13} />
                    {r.bookmarkCount}
                  </Button>

                  <Button type="button" variant="primary" size="sm" onClick={() => void handleCopy(r.id)}>
                    <Copy size={13} />
                    {isPt ? 'Salvar na biblioteca' : 'Save to library'}
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </Card>

      {myCopies.length > 0 && (
        <Card padding="lg">
          <div className="em-section-head">
            <h2 className="em-section-heading">
              {isPt ? 'Minhas cópias com atribuição preservada' : 'My copies with attribution'}
            </h2>
            <Badge mono>{myCopies.length}</Badge>
          </div>
          <div className="em-stack-xs">
            {myCopies.map((c) => (
              <div key={c.id} className="em-list-row">
                <div>
                  <p className="em-list-title">
                    {c.originalTitle} <span className="em-mono">(v{c.originalVersion})</span>
                  </p>
                  <p className="em-list-meta">
                    {isPt ? 'Autor original:' : 'Original author:'} {c.originalAuthorName}
                  </p>
                </div>
                <Badge mono>{c.sourcePublicationStatus}</Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={pendingUnpublishId !== null}
        title={isPt ? 'Retirar publicação da Comunidade?' : 'Unpublish from Community?'}
        description={
          isPt
            ? 'O recurso deixará de aparecer na descoberta pública, mantendo cópias já criadas com atribuição.'
            : 'The resource will no longer appear in public discovery.'
        }
        confirmLabel={isPt ? 'Retirar publicação' : 'Unpublish'}
        cancelLabel={isPt ? 'Cancelar' : 'Cancel'}
        destructive
        busy={busy}
        onCancel={() => setPendingUnpublishId(null)}
        onConfirm={() => void handleConfirmUnpublish()}
      />

      <ConfirmDialog
        open={privacyPrompt !== null}
        title={isPt ? 'Alertas de privacidade detectados' : 'Privacy warnings detected'}
        description={
          privacyPrompt
            ? `${privacyPrompt.warning}\n\n${
                isPt
                  ? 'Deseja confirmar e publicar mesmo assim?'
                  : 'Do you want to confirm and publish anyway?'
              }`
            : ''
        }
        confirmLabel={isPt ? 'Publicar mesmo assim' : 'Publish anyway'}
        cancelLabel={isPt ? 'Cancelar para revisar' : 'Cancel to review'}
        busy={busy}
        onCancel={() => setPrivacyPrompt(null)}
        onConfirm={() => {
          if (privacyPrompt) void handlePublish(privacyPrompt.id, true);
        }}
      />
    </div>
  );
}
