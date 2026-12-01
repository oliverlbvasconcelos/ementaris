import { useCallback, useEffect, useState } from 'react';
import { DraftSquareCard } from '../components/DraftSquareCard';
import { InfoNoticeBanner } from '../components/InfoNoticeBanner';
import { resolveUniqueCoverUrl } from '../utils/editorial-format';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  Filter,
  GraduationCap,
  Loader2,
  Search,
  Sparkles,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  AuthUserSummary,
  CurriculumComponentItem,
  DraftCardItem,
  KnowledgeAreaItem,
  Locale,
} from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { PageHeader } from '../components/ui/PageHeader';
import { Pagination } from '../components/ui/Pagination';
import { useToast } from '../components/ui/ToastProvider';
import { editorialApi } from '../services/api';

interface CurationQueuePageProps {
  locale: Locale;
  authToken: string;
  user: AuthUserSummary;
  components?: CurriculumComponentItem[];
  onOpenUnit: (unitCodeOrId: string) => void;
  onOpenCurate: (unitId: string) => void;
  onBackToStudio: () => void;
}

export function CurationQueuePage({
  locale,
  authToken,
  user,
  components = [],
  onOpenUnit,
  onOpenCurate,
  onBackToStudio,
}: CurationQueuePageProps) {
  const isPt = locale === 'pt';
  const toast = useToast();
  const isApproved = user.collaboratorStatus === 'APPROVED' || Boolean(user.isHubAdmin);

  const [areas, setAreas] = useState<KnowledgeAreaItem[]>([]);
  const [drafts, setDrafts] = useState<DraftCardItem[]>([]);
  const [selectedArea, setSelectedArea] = useState<string>('');
  const [selectedComponentId, setSelectedComponentId] = useState<string>('');
  const [selectedBand, setSelectedBand] = useState<'priority' | 'ordinary' | 'all'>('all');
  const [selectedSort, setSelectedSort] = useState<'mrac_desc' | 'recent' | 'oldest'>('mrac_desc');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    if (!isApproved) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const [areaList, res] = await Promise.all([
        editorialApi.listAreas(),
        editorialApi.listCurationQueue(authToken, {
          area: selectedArea || undefined,
          componentId: selectedComponentId || undefined,
          band: selectedBand,
          sort: selectedSort,
          q: searchQuery.trim() || undefined,
          page,
          limit: 10,
        }),
      ]);
      setAreas(areaList);
      setDrafts(res.items);
      setTotalPages(res.totalPages);
      setTotalItems(res.total);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao carregar Fila de Curadoria';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [authToken, selectedArea, selectedComponentId, selectedBand, selectedSort, searchQuery, page, toast]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    void loadQueue();
  };

  if (!isApproved) {
    return (
      <div className="em-stack-lg">
        <PageHeader
          eyebrow={isPt ? 'ESTÚDIO EDITORIAL & CURADORIA' : 'EDITORIAL STUDIO & CURATION'}
          title={isPt ? 'Bancada de Curadoria Editorial' : 'Editorial Curation Workbench'}
          description={
            isPt
              ? 'Ambiente de revisão técnica e validação humana de Unidades de Estudo geradas por IA.'
              : 'Technical review and human validation environment for AI-generated Study Units.'
          }
          actions={
            <Button variant="secondary" size="sm" onClick={onBackToStudio}>
              <ArrowRight size={14} style={{ transform: 'rotate(180deg)' }} />
              {isPt ? 'Voltar ao Estúdio' : 'Back to Studio'}
            </Button>
          }
        />
        <Card padding="lg">
          <div className="em-stack-md" style={{ maxWidth: '640px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <div
                style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '10px',
                  background: 'var(--em-accent-soft, rgba(42,89,75,0.12))',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--em-accent)',
                }}
              >
                <Award size={22} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem' }}>
                  {isPt ? 'A curadoria é exclusiva para Colaboradores Aprovados' : 'Curation is exclusive to Approved Collaborators'}
                </h3>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--em-text-muted)' }}>
                  {isPt
                    ? 'Validação com checklist anti-abuso e emissão de certificados com horas complementares.'
                    : 'Validation with anti-abuse checklist and verifiable certificates.'}
                </p>
              </div>
            </div>

            <p style={{ margin: 0, fontSize: '0.92rem', color: 'var(--em-text-secondary)', lineHeight: 1.55 }}>
              {user.collaboratorStatus === 'PENDING'
                ? isPt
                  ? 'Sua candidatura a Colaborador(a) Voluntário(a) está em análise pela equipe editorial do Hub Central. Assim que for homologada, você terá acesso imediato à fila e bancada de curadoria.'
                  : 'Your application is currently being reviewed by the editorial team.'
                : isPt
                  ? 'Estes conteúdos foram gerados automaticamente pelos Motores Editoriais e aguardam revisão humana especializada. Quer atuar como curador(a), obter crédito nominal público de autoria (Lattes/GitHub/ORCID) e emitir certificados auditáveis de horas complementares (30 min por unidade curada)?'
                  : 'Want to curate content, gain nominal author credits, and earn verifiable complementary hours?'}
            </p>

            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <Button variant="primary" onClick={onBackToStudio}>
                <Sparkles size={15} />
                {isPt ? 'Ir para Motores Editoriais' : 'Go to Editorial Engines'}
              </Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="em-stack-lg">
      <PageHeader
        eyebrow={isPt ? 'BANCADA EDITORIAL DE CURADORIA HUMANA' : 'EDITORIAL HUMAN CURATION WORKBENCH'}
        title={isPt ? 'Fila de Trabalho de Curadoria' : 'Curation Work Queue'}
        description={
          isPt
            ? 'Rascunhos pendentes de revisão pedagógica e verificação de evidências primárias. A cada unidade aprovada, você acumula crédito nominal de autoria e 30 minutos em certificado de horas complementares.'
            : 'Drafts awaiting pedagogical review and primary source verification. Earn nominal authorship and 30 minutes in verifiable complementary hours per curated unit.'
        }
        actions={
          <Button variant="secondary" size="sm" onClick={onBackToStudio}>
            <ArrowRight size={14} style={{ transform: 'rotate(180deg)' }} />
            {isPt ? 'Voltar ao Estúdio' : 'Back to Studio'}
          </Button>
        }
      />

      <InfoNoticeBanner noticeId="complementary-hours-certification" />

      {/* Painel de Filtros e Busca */}
      <Card padding="md">
        <form onSubmit={handleSearchSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
              <Search
                size={14}
                style={{
                  position: 'absolute',
                  left: '0.7rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--em-text-muted)',
                }}
              />
              <input
                className="em-input"
                style={{ paddingLeft: '2.1rem', fontSize: '0.84rem' }}
                placeholder={isPt ? 'Buscar por título, termo ou fonte primária...' : 'Search by title, term or primary source...'}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <select
              className="em-input"
              style={{ width: 'auto', minWidth: '160px', fontSize: '0.82rem' }}
              value={selectedArea}
              onChange={(e) => {
                setSelectedArea(e.target.value);
                setPage(1);
              }}
            >
              <option value="">{isPt ? 'Todas as Áreas' : 'All Areas'}</option>
              {areas
                .filter((a) => a.isActive)
                .map((a) => (
                  <option key={a.id} value={a.slug}>
                    {a.name}
                  </option>
                ))}
            </select>

            {components.length > 0 && (
              <select
                className="em-input"
                style={{ width: 'auto', minWidth: '180px', fontSize: '0.82rem' }}
                value={selectedComponentId}
                onChange={(e) => {
                  setSelectedComponentId(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">{isPt ? 'Todos os Componentes' : 'All Components'}</option>
                {components.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            )}

            <select
              className="em-input"
              style={{ width: 'auto', minWidth: '160px', fontSize: '0.82rem' }}
              value={selectedBand}
              onChange={(e) => {
                setSelectedBand(e.target.value as 'priority' | 'ordinary' | 'all');
                setPage(1);
              }}
            >
              <option value="all">{isPt ? 'Todas as Notas MRAC' : 'All MRAC Scores'}</option>
              <option value="priority">{isPt ? 'Prioritários (MRAC ≥ 75)' : 'Priority (MRAC ≥ 75)'}</option>
              <option value="ordinary">{isPt ? 'Ordinários (MRAC 55–74)' : 'Ordinary (MRAC 55–74)'}</option>
            </select>

            <select
              className="em-input"
              style={{ width: 'auto', minWidth: '150px', fontSize: '0.82rem' }}
              value={selectedSort}
              onChange={(e) => {
                setSelectedSort(e.target.value as 'mrac_desc' | 'recent' | 'oldest');
                setPage(1);
              }}
            >
              <option value="mrac_desc">{isPt ? 'Maior Nota MRAC' : 'Highest MRAC'}</option>
              <option value="recent">{isPt ? 'Mais Recentes' : 'Most Recent'}</option>
              <option value="oldest">{isPt ? 'Mais Antigos' : 'Oldest'}</option>
            </select>

            <Button type="submit" size="sm" variant="secondary">
              {isPt ? 'Filtrar' : 'Filter'}
            </Button>
          </div>
        </form>
      </Card>

      {/* Resultados da Fila */}
      {loading ? (
        <Card padding="lg">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', color: 'var(--em-text-muted)' }}>
            <Loader2 size={18} className="em-spin" />
            <p style={{ margin: 0 }}>
              {isPt ? 'Carregando fila de curadoria...' : 'Loading curation queue...'}
            </p>
          </div>
        </Card>
      ) : loadError ? (
        <Card padding="lg">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', alignItems: 'flex-start' }}>
            <strong style={{ color: 'var(--em-danger, #b42318)' }}>
              {isPt ? 'Erro ao carregar Fila de Curadoria' : 'Failed to load Curation Queue'}
            </strong>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--em-text-muted)' }}>{loadError}</p>
            <Button size="sm" variant="secondary" onClick={() => void loadQueue()}>
              {isPt ? 'Tentar novamente' : 'Retry'}
            </Button>
          </div>
        </Card>
      ) : drafts.length === 0 ? (
        <Card padding="lg">
          <div style={{ textAlign: 'center', padding: '1.5rem 0' }}>
            <CheckCircle2 size={32} color="#059669" style={{ margin: '0 auto 0.5rem' }} />
            <h3 style={{ margin: '0 0 0.25rem', fontSize: '1.1rem' }}>
              {isPt ? 'Fila de Curadoria em dia!' : 'Curation queue is up to date!'}
            </h3>
            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--em-text-secondary)' }}>
              {isPt
                ? 'Nenhum rascunho pendente localizado com esses filtros no momento.'
                : 'No pending drafts matching these filters at the moment.'}
            </p>
          </div>
        </Card>
      ) : (
        <div className="em-stack-md">
          <div className="em-draft-square-grid">
            {(() => {
              const usedCovers = new Set<string>();
              return drafts.map((d) => (
                <DraftSquareCard
                  key={d.id}
                  draft={d}
                  coverUrl={resolveUniqueCoverUrl(
                    d.code,
                    d.areaSlug,
                    (d as { coverImageUrl?: string | null }).coverImageUrl,
                    usedCovers,
                  )}
                  canCurate={true}
                  onOpenUnit={onOpenUnit}
                  onOpenCurate={onOpenCurate}
                />
              ));
            })()}
          </div>

          <Pagination
            page={page}
            totalPages={totalPages}
            total={totalItems}
            limit={10}
            onPageChange={(p) => setPage(p)}
            locale={locale}
          />
        </div>
      )}
    </div>
  );
}
