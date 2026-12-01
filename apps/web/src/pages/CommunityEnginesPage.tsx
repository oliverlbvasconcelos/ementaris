import { useCallback, useEffect, useState } from 'react';
import { Building2, CheckCircle2, Download, Import, Sparkles, User } from 'lucide-react';
import type { AuthUserSummary, EditorialEngineItem, Locale } from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { PageHeader } from '../components/ui/PageHeader';
import { useToast } from '../components/ui/ToastProvider';
import { editorialApi, resolveMediaUrl } from '../services/api';

interface CommunityEnginesPageProps {
  locale: Locale;
  authToken: string | null;
  user: AuthUserSummary | null;
  onRequireAuth: () => void;
  onImportedToStudio: () => void;
  onNavigate?: (path: string) => void;
}

export function CommunityEnginesPage({
  locale,
  authToken,
  user,
  onRequireAuth,
  onImportedToStudio,
  onNavigate,
}: CommunityEnginesPageProps) {
  const isPt = locale === 'pt';
  const toast = useToast();

  const [engines, setEngines] = useState<EditorialEngineItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadEngines = useCallback(async () => {
    setLoading(true);
    try {
      const list = await editorialApi.listCommunityEngines(authToken, false);
      setEngines(list);
      setLoadError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao carregar Comunidade';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [authToken, toast]);

  useEffect(() => {
    void loadEngines();
  }, [loadEngines]);

  async function handleExportJson(engine: EditorialEngineItem) {
    try {
      const data = await editorialApi.exportEngine(engine.id);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${engine.slug}.engine.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(isPt ? 'Motor exportado em JSON.' : 'Engine exported as JSON.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao exportar');
    }
  }

  async function handleImport(engine: EditorialEngineItem) {
    if (!authToken || !user) {
      onRequireAuth();
      return;
    }
    setImportingId(engine.id);
    try {
      const exported = await editorialApi.exportEngine(engine.id);
      await editorialApi.importEngine(authToken, {
        ...exported,
        name: `${engine.name} (Cópia)`,
        importedFromId: engine.id,
      });
      toast.success(
        isPt
          ? 'Motor importado diretamente para o seu Estúdio Editorial!'
          : 'Engine imported to your Editorial Studio!',
      );
      onImportedToStudio();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao importar motor');
    } finally {
      setImportingId(null);
    }
  }

  return (
    <div className="em-stack-lg">
      <PageHeader
        eyebrow={isPt ? 'COMUNIDADE DE MOTORES EDITORIAIS' : 'EDITORIAL ENGINES COMMUNITY'}
        title={isPt ? 'Catálogo Aberto de Motores Editoriais' : 'Open Catalog of Editorial Engines'}
        description={
          isPt
            ? 'Motores Editoriais homologados e compartilhados por colaboradores independentes. Inspecione fontes, pesos MRAC, exporte em JSON ou importe diretamente para o seu Estúdio Editorial.'
            : 'Verified Editorial Engines shared by community collaborators. Export JSON or import into your Editorial Studio.'
        }
      />

      {loading ? (
        <Card padding="lg">
          <p style={{ margin: 0, color: 'var(--em-text-muted)' }}>
            {isPt ? 'Carregando motores da comunidade...' : 'Loading community engines...'}
          </p>
        </Card>
      ) : loadError ? (
        <Card padding="lg">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', alignItems: 'flex-start' }}>
            <strong style={{ color: 'var(--em-danger, #b42318)' }}>
              {isPt ? 'Erro ao carregar Motores da Comunidade' : 'Failed to load Community Engines'}
            </strong>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--em-text-muted)' }}>{loadError}</p>
            <Button size="sm" variant="secondary" onClick={() => void loadEngines()}>
              {isPt ? 'Tentar novamente' : 'Retry'}
            </Button>
          </div>
        </Card>
      ) : engines.length === 0 ? (
        <Card padding="lg">
          <p style={{ margin: 0, color: 'var(--em-text-secondary)' }}>
            {isPt
              ? 'Nenhum motor homologado na comunidade ainda.'
              : 'No approved community engines yet.'}
          </p>
        </Card>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '1rem' }}>
          {engines.map((engine) => (
            <Card key={engine.id} padding="md" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '0.85rem' }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                  <Badge tone="green">
                    <CheckCircle2 size={12} style={{ marginRight: '0.25rem' }} />
                    {isPt ? 'Homologado' : 'Approved'}
                  </Badge>
                  <Badge tone="accent">{engine.areaSlug}</Badge>
                </div>

                <h3 style={{ fontFamily: 'var(--em-font-display)', fontSize: '1.2rem', margin: '0 0 0.35rem' }}>
                  {engine.name}
                </h3>
                <p style={{ margin: '0 0 0.65rem', fontSize: '0.9rem', color: 'var(--em-text-secondary)', lineHeight: 1.5 }}>
                  {engine.description}
                </p>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', fontSize: '0.82rem', color: 'var(--em-text-muted)', marginBottom: '0.6rem' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    {engine.ownerAvatarUrl ? (
                      <img
                        src={resolveMediaUrl(engine.ownerAvatarUrl)!}
                        alt=""
                        style={{ width: 18, height: 18, borderRadius: '999px', objectFit: 'cover' }}
                      />
                    ) : (
                      <User size={13} />
                    )}
                    <span>
                      {isPt ? 'Autor:' : 'Author:'}{' '}
                      {engine.ownerIsPublic && engine.ownerSlug && onNavigate ? (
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
                          onClick={() => onNavigate(`/perfil/${encodeURIComponent(engine.ownerSlug!)}`)}
                        >
                          {engine.ownerName}
                        </button>
                      ) : (
                        <strong>{engine.ownerName}</strong>
                      )}
                    </span>
                  </span>

                  {engine.organizationName && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      <span>·</span>
                      {engine.organizationLogoUrl ? (
                        <img
                          src={resolveMediaUrl(engine.organizationLogoUrl)!}
                          alt=""
                          style={{ width: 16, height: 16, borderRadius: '3px', objectFit: 'cover' }}
                        />
                      ) : (
                        <Building2 size={12} />
                      )}
                      {engine.organizationIsPublic && engine.organizationSlug && onNavigate ? (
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
                            onNavigate(`/instituicao/${encodeURIComponent(engine.organizationSlug!)}`)
                          }
                        >
                          {engine.organizationName}
                        </button>
                      ) : (
                        <span>{engine.organizationName}</span>
                      )}
                    </span>
                  )}

                  {engine.ownerLattesUrl && (
                    <a href={engine.ownerLattesUrl} target="_blank" rel="noopener noreferrer">
                      Lattes ↗
                    </a>
                  )}
                  {engine.ownerGithubUrl && (
                    <a href={engine.ownerGithubUrl} target="_blank" rel="noopener noreferrer">
                      GitHub ↗
                    </a>
                  )}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.65rem' }}>
                  {engine.sourceSlugs.map((slug) => (
                    <Badge key={slug} tone="neutral" mono>
                      {slug}
                    </Badge>
                  ))}
                </div>

                <div style={{ fontSize: '0.78rem', color: 'var(--em-text-muted)', fontFamily: 'var(--em-font-mono)' }}>
                  <Sparkles size={11} style={{ marginRight: '0.25rem' }} />
                  {engine.modelName} · {engine.promptVersion} · {engine.unitsGeneratedCount} unid. geradas
                </div>

                {expandedId === engine.id && (
                  <div
                    style={{
                      marginTop: '0.65rem',
                      padding: '0.65rem',
                      borderRadius: '6px',
                      background: 'var(--em-bg-subtle)',
                      border: '1px solid var(--em-border-hairline)',
                      fontSize: '0.8rem',
                    }}
                  >
                    <div style={{ fontWeight: 600, marginBottom: '0.25rem' }}>Prompt & Diretrizes:</div>
                    <p style={{ margin: '0 0 0.45rem', color: 'var(--em-text-secondary)' }}>
                      {engine.promptTemplate}
                    </p>
                    <div style={{ fontWeight: 600, marginBottom: '0.2rem' }}>Regras & Pesos MRAC:</div>
                    <pre style={{ margin: 0, fontSize: '0.72rem', overflowX: 'auto' }}>
                      {JSON.stringify({ rules: engine.rules, mracWeights: engine.mracWeights }, null, 2)}
                    </pre>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', borderTop: '1px solid var(--em-border-hairline)', paddingTop: '0.75rem' }}>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setExpandedId(expandedId === engine.id ? null : engine.id)}
                >
                  {expandedId === engine.id ? 'Ocultar Regras' : 'Ver Regras'}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => void handleExportJson(engine)}>
                  <Download size={14} />
                  {isPt ? 'Exportar (JSON)' : 'Export (JSON)'}
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={importingId === engine.id}
                  onClick={() => void handleImport(engine)}
                >
                  <Import size={14} />
                  {importingId === engine.id
                    ? isPt
                      ? 'Importando...'
                      : 'Importing...'
                    : isPt
                      ? 'Importar para Estúdio'
                      : 'Import to Studio'}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
