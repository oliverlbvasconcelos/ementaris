import { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  MessageSquare,
  Star,
} from 'lucide-react';
import type {
  AcademicProgramItem,
  AuthUserSummary,
  CurriculumComponentItem,
  KnowledgeAreaItem,
  Locale,
  StudyUnitItem,
} from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { Pagination } from '../components/ui/Pagination';
import { useToast } from '../components/ui/ToastProvider';
import { editorialApi } from '../services/api';
import { normalizeEditorialTitle, resolveUniqueCoverUrl } from '../utils/editorial-format';

interface FeedPageProps {
  locale: Locale;
  authToken: string | null;
  user: AuthUserSummary | null;
  programs: AcademicProgramItem[];
  components: CurriculumComponentItem[];
  searchQuery?: string;
  onRequireAuth: () => void;
  onOpenUnit: (unitCodeOrId: string) => void;
  onUserUpdated?: (user: AuthUserSummary) => void;
  onNavigate?: (path: string) => void;
}

export function FeedPage({
  locale,
  authToken,
  user,
  programs,
  components,
  searchQuery = '',
  onRequireAuth,
  onOpenUnit,
  onUserUpdated,
  onNavigate,
}: FeedPageProps) {
  const isPt = locale === 'pt';
  const toast = useToast();

  const [areas, setAreas] = useState<KnowledgeAreaItem[]>([]);
  const [units, setUnits] = useState<StudyUnitItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedArea, setSelectedArea] = useState<string>('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [onlyMyAreas, setOnlyMyAreas] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const normalizeAreaInterest = useCallback((raw: string): string => {
    const lower = raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    if (lower.includes('administracao') || lower.includes('business')) return 'administracao';
    if (lower.includes('tecnologia') || lower.includes('comput') || lower === 'ti' || lower.startsWith('ti '))
      return 'tecnologia-da-informacao';
    if (lower.includes('jornalismo') || lower.includes('journalism')) return 'jornalismo';
    if (lower.includes('medicina') || lower.includes('medicine')) return 'medicina';
    if (lower.includes('direito') || lower.includes('law')) return 'direito';
    return lower;
  }, []);

  const [preferredAreas, setPreferredAreas] = useState<string[]>(() =>
    Array.from(new Set((user?.interests ?? []).map(normalizeAreaInterest))),
  );

  useEffect(() => {
    setPreferredAreas(Array.from(new Set((user?.interests ?? []).map(normalizeAreaInterest))));
  }, [user?.interests, normalizeAreaInterest]);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [areaList, feedRes] = await Promise.all([
        editorialApi.listAreas(),
        editorialApi.listFeed(authToken, {
          area: selectedArea || undefined,
          sort: 'recent',
          q: searchQuery.trim() || undefined,
          page,
          limit: 12,
        }),
      ]);
      setAreas(Array.isArray(areaList) ? areaList : []);
      const items = Array.isArray(feedRes) ? feedRes : (feedRes?.items ?? []);
      setUnits(items);
      setTotalPages(feedRes?.totalPages ?? 1);
      setTotalItems(feedRes?.total ?? items.length);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao carregar Feed Editorial';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [authToken, selectedArea, searchQuery, page, toast]);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  async function handleStar(e: React.MouseEvent, unit: StudyUnitItem) {
    e.stopPropagation();
    if (!authToken || !user) {
      onRequireAuth();
      return;
    }
    try {
      const res = await editorialApi.toggleStar(authToken, unit.id);
      setUnits((prev) =>
        prev.map((u) =>
          u.id === unit.id ? { ...u, isStarredByMe: res.starred, starCount: res.starCount } : u,
        ),
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao favoritar');
    }
  }

  const safeUnits = units ?? [];
  const visibleUnits =
    onlyMyAreas && preferredAreas.length > 0
      ? safeUnits.filter((u) => preferredAreas.includes(u.areaSlug))
      : safeUnits;
  const featuredUnit = visibleUnits[0] ?? null;
  const gridUnits = visibleUnits.slice(1);

  const todayFormatted = new Intl.DateTimeFormat(isPt ? 'pt-BR' : 'en-US', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  return (
    <div className="em-stack-lg">
      {/* Editorial Newsroom Masthead */}
      <section className="em-news-masthead">
        <div className="em-news-dateline">
          <span>{todayFormatted}</span>
          <span>
            {isPt
              ? 'EDIÇÃO CURADA · HUMAN-IN-THE-LOOP · FONTES PRIMÁRIAS VERIFICADAS'
              : 'CURATED EDITION · HUMAN-IN-THE-LOOP · VERIFIED PRIMARY SOURCES'}
          </span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 className="em-news-masthead-title">
              {isPt ? 'Feed Editorial Ementaris' : 'Ementaris Editorial Feed'}
            </h1>
            <p style={{ margin: '0.3rem 0 0', fontSize: '0.94rem', color: 'var(--em-text-secondary)' }}>
              {isPt
                ? 'Unidades de Estudo verificadas por curadoria humana, separando fatos, interpretações e incertezas.'
                : 'Study Units verified by human curation, separating facts, interpretations, and uncertainties.'}
            </p>
          </div>
        </div>

        {/* Editorias (Areas) Strip */}
        <div className="em-news-nav-strip">
          <div className="em-news-sections" role="tablist" aria-label="Editorias">
            <button
              type="button"
              className={`em-news-section-btn ${selectedArea === '' && !onlyMyAreas ? 'em-news-section-btn--active' : ''}`}
              onClick={() => {
                setSelectedArea('');
                setOnlyMyAreas(false);
              }}
            >
              {isPt ? 'Capa (Todas)' : 'Front Page'}
            </button>
            {areas
              .filter((a) => a.isActive)
              .map((area) => (
                <button
                  key={area.id}
                  type="button"
                  className={`em-news-section-btn ${selectedArea === area.slug ? 'em-news-section-btn--active' : ''}`}
                  onClick={() => {
                    setSelectedArea(area.slug);
                    setOnlyMyAreas(false);
                  }}
                >
                  {area.name}
                </button>
              ))}
            {user && (
              <button
                type="button"
                className={`em-news-section-btn ${onlyMyAreas ? 'em-news-section-btn--active' : ''}`}
                onClick={() => {
                  setSelectedArea('');
                  setOnlyMyAreas((v) => !v);
                }}
              >
                ★ {isPt ? 'Minhas Áreas' : 'My Areas'} ({preferredAreas.length})
              </button>
            )}
          </div>
        </div>
      </section>

      {loading ? (
        <Card padding="lg">
          <p style={{ margin: 0, color: 'var(--em-text-muted)' }}>
            {isPt ? 'Carregando edição editorial...' : 'Loading editorial edition...'}
          </p>
        </Card>
      ) : loadError ? (
        <Card padding="lg">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', alignItems: 'flex-start' }}>
            <strong style={{ color: 'var(--em-danger, #b42318)' }}>
              {isPt ? 'Não foi possível carregar o Feed Editorial' : 'Could not load Editorial Feed'}
            </strong>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--em-text-muted)' }}>{loadError}</p>
            <Button size="sm" variant="secondary" onClick={() => void loadFeed()}>
              {isPt ? 'Tentar novamente' : 'Retry'}
            </Button>
          </div>
        </Card>
      ) : visibleUnits.length === 0 ? (
        <Card padding="lg">
          <h3 style={{ margin: '0 0 0.4rem' }}>
            {isPt ? 'Nenhuma Unidade aprovada nesta editoria' : 'No approved Study Units found'}
          </h3>
          <p style={{ margin: 0, color: 'var(--em-text-secondary)' }}>
            {isPt
              ? 'Ajuste os filtros ou aprove rascunhos na fila de curadoria do Estúdio Editorial.'
              : 'Adjust filters or approve drafts in the Editorial Studio.'}
          </p>
        </Card>
      ) : (
        <>
          {(() => {
            const usedFeedCovers = new Set<string>();
            const featuredCover = featuredUnit
              ? resolveUniqueCoverUrl(featuredUnit.code, featuredUnit.areaSlug, featuredUnit.coverImageUrl, usedFeedCovers)
              : null;
            const gridCovers = new Map<string, string>();
            for (const u of gridUnits) {
              gridCovers.set(u.id, resolveUniqueCoverUrl(u.code, u.areaSlug, u.coverImageUrl, usedFeedCovers));
            }
            const featuredTitle = featuredUnit ? normalizeEditorialTitle(featuredUnit.title) : '';
            return (
              <>
          {/* MANCHETE PRINCIPAL (LEAD STORY) */}
          {featuredUnit && (
            <article
              className="em-news-lead"
              onClick={() => onOpenUnit(featuredUnit.code)}
            >
              <div className="em-news-lead-media">
                <img
                  src={featuredCover!}
                  alt={featuredTitle}
                  loading="eager"
                />
                <div className="em-news-media-overlay" />
                <div className="em-news-media-badges">
                  <span className="em-news-kicker-pill">
                    {isPt ? 'MANCHETE DE CAPA' : 'COVER STORY'} · {featuredUnit.areaName}
                  </span>
                  <span className="em-news-mrac-pill">
                    MRAC {featuredUnit.mracScore.toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="em-news-lead-body">
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                    <Badge tone="green" mono>
                      {featuredUnit.code}
                    </Badge>
                    <Button
                      size="sm"
                      variant={featuredUnit.isStarredByMe ? 'primary' : 'secondary'}
                      onClick={(e) => void handleStar(e, featuredUnit)}
                    >
                      <Star size={13} fill={featuredUnit.isStarredByMe ? 'currentColor' : 'none'} />
                      {featuredUnit.starCount}
                    </Button>
                  </div>

                  <h2 className="em-news-lead-title em-clamp-2" title={featuredTitle}>
                    {featuredTitle}
                  </h2>
                  <p className="em-news-lead-standfirst em-clamp-3">{featuredUnit.summary}</p>
                </div>

                <div>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '0.85rem',
                      fontSize: '0.8rem',
                      color: 'var(--em-text-muted)',
                      paddingBottom: '0.85rem',
                      borderBottom: '1px solid var(--em-border-hairline)',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      <CheckCircle2 size={14} color="#2A594B" />
                      {featuredUnit.verifiedFacts.length} fatos verificados
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      <BookOpen size={14} />
                      {featuredUnit.citedSources.length} fontes primárias
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      <MessageSquare size={14} />
                      {featuredUnit.commentCount} debates
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      paddingTop: '0.85rem',
                      fontSize: '0.84rem',
                    }}
                  >
                    <span style={{ color: 'var(--em-text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                      {featuredUnit.author && (
                        <span>
                          {isPt ? 'Autoria:' : 'Author:'}{' '}
                          {featuredUnit.author.isPublic && featuredUnit.author.slug && onNavigate ? (
                            <button
                              type="button"
                              style={{ border: 'none', background: 'transparent', padding: 0, fontWeight: 600, textDecoration: 'underline', cursor: 'pointer', color: 'inherit' }}
                              onClick={(e) => {
                                e.stopPropagation();
                                onNavigate(`/perfil/${encodeURIComponent(featuredUnit.author!.slug!)}`);
                              }}
                            >
                              {featuredUnit.author.fullName}
                            </button>
                          ) : (
                            <strong>{featuredUnit.author.fullName}</strong>
                          )}
                        </span>
                      )}
                      {featuredUnit.curator && (!featuredUnit.author || featuredUnit.author.id !== featuredUnit.curator.id) && (
                        <span>
                          {featuredUnit.author ? '· ' : ''}
                          {isPt ? 'Curadoria:' : 'Curated:'}{' '}
                          {featuredUnit.curator.isPublic && featuredUnit.curator.slug && onNavigate ? (
                            <button
                              type="button"
                              style={{ border: 'none', background: 'transparent', padding: 0, fontWeight: 600, textDecoration: 'underline', cursor: 'pointer', color: 'inherit' }}
                              onClick={(e) => {
                                e.stopPropagation();
                                onNavigate(`/perfil/${encodeURIComponent(featuredUnit.curator!.slug!)}`);
                              }}
                            >
                              {featuredUnit.curator.fullName}
                            </button>
                          ) : (
                            <strong>{featuredUnit.curator.fullName}</strong>
                          )}
                        </span>
                      )}
                      {!featuredUnit.author && !featuredUnit.curator && (
                        <>Revisão Humana Aprovada</>
                      )}
                    </span>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                        color: 'var(--em-accent-text)',
                        fontWeight: 700,
                      }}
                    >
                      {isPt ? 'Ler edição completa' : 'Read full edition'}
                      <ArrowUpRight size={15} />
                    </span>
                  </div>
                </div>
              </div>
            </article>
          )}

          {/* GRADE EDITORIAL DE CARDS COM CAPA */}
          {gridUnits.length > 0 && (
            <section className="em-stack-sm">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderBottom: '2px solid var(--em-border-hairline)',
                  paddingBottom: '0.45rem',
                }}
              >
                <span
                  style={{
                    fontFamily: 'var(--em-font-mono)',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    color: 'var(--em-text-muted)',
                  }}
                >
                  {isPt ? 'MAIS UNIDADES CURADAS' : 'MORE CURATED UNITS'}
                </span>
                <span style={{ fontSize: '0.78rem', color: 'var(--em-text-muted)' }}>
                  {gridUnits.length} {isPt ? 'publicações' : 'publications'}
                </span>
              </div>

              <div className="em-news-grid">
                {gridUnits.map((u) => (
                  <article
                    key={u.id}
                    className="em-news-card"
                    onClick={() => onOpenUnit(u.code)}
                  >
                    <div className="em-news-card-media">
                      <img
                        src={gridCovers.get(u.id)!}
                        alt={normalizeEditorialTitle(u.title)}
                        loading="lazy"
                      />
                      <div className="em-news-media-overlay" />
                      <div className="em-news-media-badges">
                        <span className="em-news-kicker-pill">{u.areaName}</span>
                        <span className="em-news-mrac-pill">MRAC {u.mracScore.toFixed(2)}</span>
                      </div>
                    </div>

                    <div className="em-news-card-body">
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.74rem', color: 'var(--em-text-muted)', fontFamily: 'var(--em-font-mono)' }}>
                          <span>{u.code}</span>
                          <span>·</span>
                          <span>{u.verifiedFacts.length} fatos</span>
                          <span>·</span>
                          <span>{u.citedSources.length} fontes</span>
                        </div>
                        <h3 className="em-news-card-title em-clamp-2" title={normalizeEditorialTitle(u.title)}>
                          {normalizeEditorialTitle(u.title)}
                        </h3>
                        <p className="em-news-card-summary em-clamp-3">{u.summary}</p>
                      </div>

                      <div className="em-news-card-footer">
                        <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center', minWidth: 0 }}>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {u.curator ? u.curator.fullName : 'Curadoria Ementaris'}
                          </span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', flexShrink: 0 }}>
                            <MessageSquare size={12} />
                            {u.commentCount}
                          </span>
                        </div>

                        <Button
                          size="sm"
                          variant={u.isStarredByMe ? 'primary' : 'ghost'}
                          onClick={(e) => void handleStar(e, u)}
                        >
                          <Star size={13} fill={u.isStarredByMe ? 'currentColor' : 'none'} />
                          {u.starCount}
                        </Button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* Paginação Global do Feed */}
          {totalPages > 1 && (
            <Pagination
              page={page}
              totalPages={totalPages}
              total={totalItems}
              limit={12}
              onPageChange={(p) => setPage(p)}
              locale={locale}
            />
          )}
              </>
            );
          })()}
        </>
      )}
    </div>
  );
}
