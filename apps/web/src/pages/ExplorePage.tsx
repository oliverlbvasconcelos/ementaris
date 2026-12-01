import { useEffect, useState } from 'react';
import { InfoNoticeBanner } from '../components/InfoNoticeBanner';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Database,
  ExternalLink,
  GraduationCap,
  MapPin,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  CatalogCourseItem,
  CatalogUniversityItem,
  ExploreCatalogResponse,
  ExploreProfilesResponse,
  Locale,
} from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { formatPerspectiveLabel, getUserInitials } from '../components/layout/navigation';
import { PageHeader } from '../components/ui/PageHeader';
import { useToast } from '../components/ui/ToastProvider';
import { catalogApi, editorialApi, profilesApi, resolveMediaUrl } from '../services/api';

interface ExplorePageProps {
  locale: Locale;
  onGoToClasses: () => void;
  onNavigate?: (path: string) => void;
}

type ExploreTab = 'universities' | 'people' | 'classes' | 'collaborators' | 'sources';

const BRAZIL_UFS = [
  'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR',
  'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO',
] as const;

const ADMIN_CATEGORIES = [
  'Pública Federal',
  'Pública Estadual',
  'Pública Municipal',
  'Privada com fins lucrativos',
  'Privada sem fins lucrativos',
  'Especial',
] as const;

export function ExplorePage({ locale, onGoToClasses, onNavigate }: ExplorePageProps) {
  const isPt = locale === 'pt';
  const toast = useToast();

  const [tab, setTab] = useState<ExploreTab>('universities');
  const [catalog, setCatalog] = useState<ExploreCatalogResponse | null>(null);
  const [profilesData, setProfilesData] = useState<ExploreProfilesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [sourceCategory, setSourceCategory] = useState<string>('');

  // Paginated official e-MEC Universities state
  const [ufFilter, setUfFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [uniPage, setUniPage] = useState(1);
  const [universities, setUniversities] = useState<CatalogUniversityItem[]>([]);
  const [uniTotal, setUniTotal] = useState(0);
  const [uniTotalPages, setUniTotalPages] = useState(1);
  const [uniLoading, setUniLoading] = useState(true);

  // Selected university courses drawer
  const [activeUni, setActiveUni] = useState<CatalogUniversityItem | null>(null);
  const [uniCourses, setUniCourses] = useState<CatalogCourseItem[]>([]);
  const [uniCoursesTotal, setUniCoursesTotal] = useState(0);
  const [uniCoursesPage, setUniCoursesPage] = useState(1);
  const [uniCoursesTotalPages, setUniCoursesTotalPages] = useState(1);
  const [uniCourseQuery, setUniCourseQuery] = useState('');
  const [debouncedCourseQuery, setDebouncedCourseQuery] = useState('');
  const [uniCoursesLoading, setUniCoursesLoading] = useState(false);

  // Debounce main search query (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
      setUniPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  // Debounce university course search (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedCourseQuery(uniCourseQuery.trim());
      setUniCoursesPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [uniCourseQuery]);

  // Load non-paginated tabs (open classes, collaborators, verified sources)
  useEffect(() => {
    setLoading(true);
    void editorialApi
      .getExploreCatalog()
      .then(setCatalog)
      .catch((err: unknown) => {
        toast.error(err instanceof Error ? err.message : 'Erro ao carregar catálogo');
      })
      .finally(() => setLoading(false));
  }, [toast]);

  // Load paginated official e-MEC universities
  useEffect(() => {
    setUniLoading(true);
    void catalogApi
      .listUniversities({
        q: debouncedQuery || undefined,
        uf: ufFilter || undefined,
        category: categoryFilter || undefined,
        page: uniPage,
        limit: 18,
      })
      .then((res) => {
        setUniversities(res.items);
        setUniTotal(res.total);
        setUniTotalPages(res.totalPages);
      })
      .catch((err: unknown) => {
        toast.error(err instanceof Error ? err.message : 'Erro ao carregar universidades e-MEC');
      })
      .finally(() => setUniLoading(false));
  }, [debouncedQuery, ufFilter, categoryFilter, uniPage, toast]);

  // Load paginated courses for active university
  useEffect(() => {
    if (!activeUni) return;
    setUniCoursesLoading(true);
    void catalogApi
      .listUniversityCourses(activeUni.id, {
        q: debouncedCourseQuery || undefined,
        page: uniCoursesPage,
        limit: 20,
      })
      .then((res) => {
        setUniCourses(res.items);
        setUniCoursesTotal(res.total);
        setUniCoursesTotalPages(res.totalPages);
      })
      .catch((err: unknown) => {
        toast.error(err instanceof Error ? err.message : 'Erro ao carregar cursos da instituição');
      })
      .finally(() => setUniCoursesLoading(false));
  }, [activeUni, debouncedCourseQuery, uniCoursesPage, toast]);

  useEffect(() => {
    let cancelled = false;
    void profilesApi
      .explore({ q: debouncedQuery || undefined, type: 'all' })
      .then((res) => {
        if (!cancelled) setProfilesData(res);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery]);

  const q = query.trim().toLowerCase();

  return (
    <div className="em-stack-lg">
      <PageHeader
        eyebrow={isPt ? 'DIRETÓRIO PÚBLICO UNIFICADO' : 'UNIFIED PUBLIC DIRECTORY'}
        title={isPt ? 'Explorar Catálogo' : 'Explore Catalog'}
        description={
          isPt
            ? 'Navegue pelo cadastro oficial e-MEC/INEP de Universidades e Cursos de Graduação do Brasil, Turmas abertas, Colaboradores Voluntários credenciados e Fontes Verificadas.'
            : 'Browse the official Brazilian e-MEC/INEP directory of Universities and Courses, open Classes, Volunteer Collaborators, and Verified Sources.'
        }
      />

      <InfoNoticeBanner noticeId="opencore-lgpd-sovereignty" />

      <Card padding="md">
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            {(
              [
                ['universities', Building2, isPt ? 'Universidades (e-MEC)' : 'Universities (e-MEC)', uniTotal],
                ['people', UserCheck, isPt ? 'Perfis Públicos' : 'Public Profiles', profilesData?.people.length ?? 0],
                ['classes', GraduationCap, isPt ? 'Turmas Abertas' : 'Open Classes', catalog?.openClasses.length ?? 0],
                ['collaborators', Users, isPt ? 'Colaboradores' : 'Collaborators', catalog?.collaborators.length ?? 0],
                ['sources', Database, isPt ? 'Fontes Verificadas' : 'Verified Sources', catalog?.sources.length ?? 0],
              ] as const
            ).map(([id, Icon, label, count]) => (
              <Button
                key={id}
                size="sm"
                variant={tab === id ? 'primary' : 'secondary'}
                onClick={() => setTab(id)}
              >
                <Icon size={14} />
                {label} ({count.toLocaleString('pt-BR')})
              </Button>
            ))}
          </div>

          <div style={{ position: 'relative', minWidth: '250px' }}>
            <Search
              size={14}
              style={{ position: 'absolute', left: '0.7rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--em-text-muted)' }}
            />
            <input
              className="em-input"
              style={{ paddingLeft: '2.1rem' }}
              placeholder={
                tab === 'universities'
                  ? isPt
                    ? 'Buscar por nome, sigla (ex.: UFC) ou cidade...'
                    : 'Search by name, acronym (e.g. UFC), or city...'
                  : isPt
                    ? 'Filtrar catálogo...'
                    : 'Filter catalog...'
              }
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        {tab === 'universities' && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid var(--em-border-hairline)', alignItems: 'center' }}>
            <select
              className="em-input"
              style={{ width: 'auto', minWidth: '130px' }}
              value={ufFilter}
              onChange={(e) => {
                setUfFilter(e.target.value);
                setUniPage(1);
              }}
            >
              <option value="">{isPt ? 'Todas as UFs' : 'All States (UF)'}</option>
              {BRAZIL_UFS.map((uf) => (
                <option key={uf} value={uf}>
                  {uf}
                </option>
              ))}
            </select>

            <select
              className="em-input"
              style={{ width: 'auto', minWidth: '220px' }}
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setUniPage(1);
              }}
            >
              <option value="">{isPt ? 'Todas as categorias administrativas' : 'All administrative categories'}</option>
              {ADMIN_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            {(ufFilter || categoryFilter || query) && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setUfFilter('');
                  setCategoryFilter('');
                  setQuery('');
                  setUniPage(1);
                }}
              >
                {isPt ? 'Limpar filtros' : 'Clear filters'}
              </Button>
            )}

            <span style={{ marginLeft: 'auto', fontSize: '0.8rem', color: 'var(--em-text-muted)' }}>
              {uniTotal.toLocaleString('pt-BR')} {isPt ? 'instituições encontradas' : 'institutions found'} ·{' '}
              {isPt ? `Página ${uniPage} de ${uniTotalPages}` : `Page ${uniPage} of ${uniTotalPages}`}
            </span>
          </div>
        )}
      </Card>

      {tab === 'universities' && (
        <div className="em-stack-md">
          {activeUni && (
            <Card padding="md" style={{ border: '1px solid var(--em-accent-primary)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem', marginBottom: '0.75rem' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap', marginBottom: '0.3rem' }}>
                    {activeUni.mecIesCode && (
                      <Badge tone="green" mono>
                        <ShieldCheck size={12} style={{ marginRight: '0.25rem' }} />
                        e-MEC Oficial #{activeUni.mecIesCode}
                      </Badge>
                    )}
                    {activeUni.acronym && <Badge tone="accent" mono>{activeUni.acronym}</Badge>}
                    {activeUni.category && <Badge tone="neutral">{activeUni.category}</Badge>}
                  </div>
                  <h3 style={{ margin: 0, fontFamily: 'var(--em-font-display)', fontSize: '1.2rem' }}>
                    {activeUni.name}
                  </h3>
                  <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: 'var(--em-text-muted)' }}>
                    {[activeUni.organizationType, activeUni.municipality, activeUni.uf].filter(Boolean).join(' · ')} ·{' '}
                    {uniCoursesTotal.toLocaleString('pt-BR')} {isPt ? 'cursos de graduação' : 'undergraduate courses'}
                  </p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => setActiveUni(null)}>
                  <X size={16} />
                </Button>
              </div>

              <div style={{ position: 'relative', marginBottom: '0.75rem', maxWidth: '380px' }}>
                <Search
                  size={14}
                  style={{ position: 'absolute', left: '0.7rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--em-text-muted)' }}
                />
                <input
                  className="em-input"
                  style={{ paddingLeft: '2.1rem' }}
                  placeholder={isPt ? 'Buscar curso nesta instituição (ex.: Secretariado, Direito)...' : 'Search course in this institution...'}
                  value={uniCourseQuery}
                  onChange={(e) => setUniCourseQuery(e.target.value)}
                />
              </div>

              {uniCoursesLoading ? (
                <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--em-text-muted)' }}>
                  {isPt ? 'Carregando cursos oficiais...' : 'Loading official courses...'}
                </p>
              ) : uniCourses.length === 0 ? (
                <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--em-text-muted)' }}>
                  {isPt ? 'Nenhum curso encontrado para esse filtro.' : 'No courses found for this filter.'}
                </p>
              ) : (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '0.55rem' }}>
                    {uniCourses.map((c) => (
                      <div
                        key={c.id}
                        style={{
                          padding: '0.55rem 0.7rem',
                          borderRadius: '8px',
                          background: 'var(--em-bg-subtle)',
                          border: '1px solid var(--em-border-hairline)',
                          fontSize: '0.83rem',
                        }}
                      >
                        <div style={{ fontWeight: 600, marginBottom: '0.2rem' }}>{c.name}</div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', fontSize: '0.74rem', color: 'var(--em-text-muted)' }}>
                          {c.degree && <Badge tone="neutral">{c.degree}</Badge>}
                          {c.modality && <Badge tone={c.modality === 'Presencial' ? 'green' : 'accent'}>{c.modality}</Badge>}
                          {c.mecCourseCode && <Badge tone="neutral" mono>#{c.mecCourseCode}</Badge>}
                        </div>
                        {(c.municipality || c.curriculaCount > 0) && (
                          <div style={{ fontSize: '0.74rem', color: 'var(--em-text-muted)', marginTop: '0.25rem' }}>
                            {[c.municipality, c.uf].filter(Boolean).join(' / ')}
                            {c.curriculaCount > 0 ? ` · ${c.curriculaCount} PPC(s)` : ''}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {uniCoursesTotalPages > 1 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.75rem' }}>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={uniCoursesPage <= 1}
                        onClick={() => setUniCoursesPage((p) => Math.max(1, p - 1))}
                      >
                        <ChevronLeft size={14} />
                        {isPt ? 'Anterior' : 'Previous'}
                      </Button>
                      <span style={{ fontSize: '0.8rem', color: 'var(--em-text-muted)' }}>
                        {isPt
                          ? `Página ${uniCoursesPage} de ${uniCoursesTotalPages}`
                          : `Page ${uniCoursesPage} of ${uniCoursesTotalPages}`}
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={uniCoursesPage >= uniCoursesTotalPages}
                        onClick={() => setUniCoursesPage((p) => Math.min(uniCoursesTotalPages, p + 1))}
                      >
                        {isPt ? 'Próxima' : 'Next'}
                        <ChevronRight size={14} />
                      </Button>
                    </div>
                  )}
                </>
              )}
            </Card>
          )}

          {uniLoading ? (
            <Card padding="lg">
              <p style={{ margin: 0, color: 'var(--em-text-muted)' }}>
                {isPt ? 'Carregando cadastro oficial e-MEC...' : 'Loading official e-MEC directory...'}
              </p>
            </Card>
          ) : universities.length === 0 ? (
            <Card padding="lg">
              <p style={{ margin: 0, color: 'var(--em-text-muted)' }}>
                {isPt
                  ? 'Nenhuma instituição encontrada com os filtros atuais.'
                  : 'No institutions found matching the current filters.'}
              </p>
            </Card>
          ) : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))', gap: '1rem' }}>
                {universities.map((u) => (
                  <Card key={u.id} padding="md">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', alignItems: 'center' }}>
                        {u.mecIesCode ? (
                          <Badge tone="green" mono>
                            <ShieldCheck size={11} style={{ marginRight: '0.2rem' }} />
                            e-MEC #{u.mecIesCode}
                          </Badge>
                        ) : (
                          <Badge tone="neutral">Instituição</Badge>
                        )}
                        {u.acronym && <Badge tone="accent" mono>{u.acronym}</Badge>}
                      </div>
                      <Badge tone="neutral" mono>
                        {u.coursesCount} cursos
                      </Badge>
                    </div>

                    <h3 style={{ margin: '0 0 0.35rem', fontFamily: 'var(--em-font-display)', fontSize: '1.08rem', lineHeight: 1.3 }}>
                      {u.name}
                    </h3>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', marginBottom: '0.75rem', fontSize: '0.82rem', color: 'var(--em-text-secondary)' }}>
                      {u.category && (
                        <div>
                          <strong>{u.category}</strong>
                          {u.organizationType ? ` · ${u.organizationType}` : ''}
                        </div>
                      )}
                      {(u.municipality || u.uf) && (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: 'var(--em-text-muted)' }}>
                          <MapPin size={13} />
                          {[u.municipality, u.uf].filter(Boolean).join(' / ')}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setActiveUni(u);
                          setUniCourseQuery('');
                          setDebouncedCourseQuery('');
                          setUniCoursesPage(1);
                        }}
                      >
                        <GraduationCap size={14} />
                        {isPt ? `Ver cursos (${u.coursesCount})` : `View courses (${u.coursesCount})`}
                      </Button>
                      {u.curriculaCount > 0 && (
                        <Badge tone="ok">{u.curriculaCount} PPC(s)</Badge>
                      )}
                    </div>
                  </Card>
                ))}
              </div>

              {uniTotalPages > 1 && (
                <Card padding="sm">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={uniPage <= 1}
                      onClick={() => setUniPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft size={14} />
                      {isPt ? 'Anterior' : 'Previous'}
                    </Button>
                    <span style={{ fontSize: '0.84rem', color: 'var(--em-text-muted)' }}>
                      {isPt
                        ? `Página ${uniPage} de ${uniTotalPages} (${uniTotal.toLocaleString('pt-BR')} IES)`
                        : `Page ${uniPage} of ${uniTotalPages} (${uniTotal.toLocaleString('pt-BR')} institutions)`}
                    </span>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={uniPage >= uniTotalPages}
                      onClick={() => setUniPage((p) => Math.min(uniTotalPages, p + 1))}
                    >
                      {isPt ? 'Próxima' : 'Next'}
                      <ChevronRight size={14} />
                    </Button>
                  </div>
                </Card>
              )}
            </>
          )}
        </div>
      )}

      {tab !== 'universities' && (loading || !catalog) ? (
        <Card padding="lg">
          <p style={{ margin: 0, color: 'var(--em-text-muted)' }}>
            {isPt ? 'Carregando diretório...' : 'Loading directory...'}
          </p>
        </Card>
      ) : (
        catalog && (
          <>
            {tab === 'classes' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem' }}>
                {catalog.openClasses
                  .filter((c) => !q || c.name.toLowerCase().includes(q) || c.organizationName.toLowerCase().includes(q))
                  .map((c) => (
                    <Card key={c.id} padding="md">
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.45rem' }}>
                        <Badge tone="accent" mono>
                          {c.code} · {c.term}
                        </Badge>
                        <Badge tone="neutral">{c.memberCount} participantes</Badge>
                      </div>
                      <h3 style={{ margin: '0 0 0.3rem', fontSize: '1.1rem' }}>{c.name}</h3>
                      <p style={{ margin: '0 0 0.65rem', fontSize: '0.85rem', color: 'var(--em-text-secondary)' }}>
                        {c.organizationName} {c.componentName ? `· ${c.componentName}` : ''}
                      </p>
                      <Button size="sm" variant="secondary" onClick={onGoToClasses}>
                        {isPt ? 'Acessar em Minhas Turmas' : 'Open in My Classes'}
                      </Button>
                    </Card>
                  ))}
              </div>
            )}

            {tab === 'people' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '1rem' }}>
                {(profilesData?.people ?? []).length === 0 ? (
                  <Card padding="lg">
                    <p style={{ margin: 0, color: 'var(--em-text-muted)' }}>
                      {isPt ? 'Nenhum perfil público encontrado para este filtro.' : 'No public profiles found.'}
                    </p>
                  </Card>
                ) : (
                  (profilesData?.people ?? []).map((person) => {
                    const avatarSrc = resolveMediaUrl(person.avatarUrl);
                    return (
                      <Card key={person.slug} padding="md">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.65rem' }}>
                          {avatarSrc ? (
                            <img
                              src={avatarSrc}
                              alt={person.fullName}
                              style={{ width: 42, height: 42, borderRadius: '50%', objectFit: 'cover' }}
                            />
                          ) : (
                            <div
                              style={{
                                width: 42,
                                height: 42,
                                borderRadius: '50%',
                                background: '#2A594B',
                                color: '#fff',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontWeight: 700,
                                fontSize: '0.85rem',
                              }}
                            >
                              {getUserInitials(person.fullName)}
                            </div>
                          )}
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 600, fontSize: '0.98rem' }}>{person.fullName}</div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--em-text-muted)' }}>
                              @{person.slug} · {formatPerspectiveLabel(person.perspective, locale)}
                            </div>
                          </div>
                        </div>
                        {person.headline && (
                          <p style={{ margin: '0 0 0.6rem', fontSize: '0.85rem', color: 'var(--em-text-secondary)' }}>
                            {person.headline}
                          </p>
                        )}
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => onNavigate?.(`/perfil/${encodeURIComponent(person.slug)}`)}
                        >
                          {isPt ? 'Ver Perfil Público →' : 'View Public Profile →'}
                        </Button>
                      </Card>
                    );
                  })
                )}
              </div>
            )}

            {tab === 'collaborators' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem' }}>
                {catalog.collaborators
                  .filter((c) => !q || c.fullName.toLowerCase().includes(q) || c.areas.join(' ').toLowerCase().includes(q))
                  .map((c) => (
                    <Card key={c.id} padding="md">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                        <Badge tone="green">Colaborador Verificado</Badge>
                        <Badge tone="accent" mono>
                          {c.curatedCount} unid. · {(c.creditMinutes / 60).toFixed(1)}h
                        </Badge>
                      </div>
                      <h3 style={{ margin: '0 0 0.4rem', fontSize: '1.1rem' }}>{c.fullName}</h3>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.7rem' }}>
                        {c.areas.map((a) => (
                          <Badge key={a} tone="neutral">
                            {a}
                          </Badge>
                        ))}
                      </div>
                      <div style={{ display: 'flex', gap: '0.75rem', fontSize: '0.82rem', marginBottom: '0.6rem' }}>
                        {c.lattesUrl && (
                          <a href={c.lattesUrl} target="_blank" rel="noopener noreferrer">
                            Lattes ↗
                          </a>
                        )}
                        {c.githubUrl && (
                          <a href={c.githubUrl} target="_blank" rel="noopener noreferrer">
                            GitHub ↗
                          </a>
                        )}
                        {c.linkedinUrl && (
                          <a href={c.linkedinUrl} target="_blank" rel="noopener noreferrer">
                            LinkedIn ↗
                          </a>
                        )}
                      </div>
                      {c.recentCuratedUnits.length > 0 && (
                        <div style={{ borderTop: '1px solid var(--em-border-hairline)', paddingTop: '0.55rem' }}>
                          <div style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--em-text-muted)', marginBottom: '0.3rem' }}>
                            Histórico de Unidades Curadas:
                          </div>
                          <div className="em-stack-xs">
                            {c.recentCuratedUnits.map((u) => (
                              <div key={u.id} style={{ fontSize: '0.8rem', color: 'var(--em-text-secondary)' }}>
                                <code style={{ marginRight: '0.35rem' }}>{u.code}</code>
                                {u.title}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </Card>
                  ))}
              </div>
            )}

            {tab === 'sources' && (
              <div className="em-stack-md">
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                  {(
                    [
                      ['', 'Todas'],
                      ['BRAZILIAN_PUBLIC', 'Públicas Brasileiras (SciELO, IBICT, LexML, dados.gov.br)'],
                      ['INTERNATIONAL_ACADEMIC', 'Acadêmicas Internacionais (OpenAlex, Crossref, DOAJ, arXiv, PubMed)'],
                      ['CODE_REPOSITORY', 'Repositórios de Código'],
                      ['RSS_FEED', 'RSS / Atom'],
                    ] as const
                  ).map(([cat, label]) => (
                    <button
                      key={cat}
                      type="button"
                      className={`em-demo-pill ${sourceCategory === cat ? 'em-demo-pill--active' : ''}`}
                      onClick={() => setSourceCategory(cat)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '1rem' }}>
                  {catalog.sources
                    .filter(
                      (s) =>
                        (!sourceCategory || s.category === sourceCategory) &&
                        (!q ||
                          s.name.toLowerCase().includes(q) ||
                          s.slug.toLowerCase().includes(q) ||
                          s.description.toLowerCase().includes(q)),
                    )
                    .map((s) => (
                      <Card key={s.id} padding="md">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                          <Badge tone={s.operationalStatus === 'ACTIVE' ? 'green' : 'warning'}>
                            {s.operationalStatus}
                          </Badge>
                          <Badge tone="neutral" mono>
                            {s.slug}
                          </Badge>
                        </div>
                        <h3 style={{ margin: '0 0 0.35rem', fontSize: '1.05rem' }}>{s.name}</h3>
                        <p style={{ margin: '0 0 0.6rem', fontSize: '0.86rem', color: 'var(--em-text-secondary)' }}>
                          {s.description}
                        </p>
                        <div style={{ fontSize: '0.78rem', color: 'var(--em-text-muted)', marginBottom: '0.5rem' }}>
                          Licença: {s.license} · Atualização: {s.updateFrequency}
                        </div>
                        <a
                          href={s.officialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.82rem' }}
                        >
                          {s.officialUrl}
                          <ExternalLink size={12} />
                        </a>
                      </Card>
                    ))}
                </div>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}
