import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Building2,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Lock,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import type { Locale, PublicPersonalProfileResponse } from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import {
  formatOrgRoleLabel,
  formatPerspectiveLabel,
  getUserInitials,
} from '../components/layout/navigation';
import { ApiError, profilesApi, resolveMediaUrl } from '../services/api';

interface PublicPersonalProfilePageProps {
  slug: string;
  locale: Locale;
  authToken: string | null;
  initialPreviewAsVisitor?: boolean;
  onNavigate: (path: string, options?: { replace?: boolean }) => void;
  onOpenUnit: (unitCode: string) => void;
}

export function PublicPersonalProfilePage({
  slug,
  locale,
  authToken,
  initialPreviewAsVisitor = false,
  onNavigate,
  onOpenUnit,
}: PublicPersonalProfilePageProps) {
  const isPt = locale === 'pt';
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewAsVisitor, setPreviewAsVisitor] = useState(initialPreviewAsVisitor);
  const [data, setData] = useState<PublicPersonalProfileResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    setError(null);

    void profilesApi
      .getPublicUser(slug, authToken, previewAsVisitor)
      .then((res) => {
        if (cancelled) return;
        if (res.redirectSlug && res.redirectSlug !== slug) {
          onNavigate(`/perfil/${encodeURIComponent(res.redirectSlug)}`, { replace: true });
          return;
        }
        setData(res);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
        } else {
          setError(err instanceof Error ? err.message : 'Erro ao carregar perfil.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug, authToken, previewAsVisitor, onNavigate]);

  if (loading) {
    return (
      <Card padding="lg">
        <p style={{ margin: 0, color: 'var(--em-text-muted)' }}>
          {isPt ? 'Carregando perfil público...' : 'Loading public profile...'}
        </p>
      </Card>
    );
  }

  if (notFound) {
    return (
      <Card padding="lg">
        <div className="em-stack-sm">
          <h2 style={{ margin: 0, fontFamily: 'var(--em-font-display)' }}>
            {isPt ? 'Perfil não encontrado' : 'Profile not found'}
          </h2>
          <p style={{ margin: 0, color: 'var(--em-text-secondary)' }}>
            {isPt
              ? 'O endereço informado não corresponde a nenhum perfil disponível na plataforma.'
              : 'The requested URL does not match any available profile.'}
          </p>
          <div>
            <Button size="sm" variant="secondary" onClick={() => onNavigate('/explorar')}>
              <ArrowLeft size={14} />
              {isPt ? 'Voltar ao Explorar' : 'Back to Explore'}
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  if (error || !data) {
    return (
      <Card padding="lg">
        <div className="em-banner em-banner--error" role="alert">
          {error ?? (isPt ? 'Não foi possível carregar este perfil.' : 'Could not load profile.')}
        </div>
      </Card>
    );
  }

  if (data.status === 'private' && !data.profile) {
    return (
      <Card padding="lg">
        <div className="em-stack-sm" style={{ maxWidth: '520px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Lock size={20} color="var(--em-text-muted)" />
            <h2 style={{ margin: 0, fontFamily: 'var(--em-font-display)' }}>
              {isPt ? 'Este perfil é privado' : 'This profile is private'}
            </h2>
          </div>
          <p style={{ margin: 0, color: 'var(--em-text-secondary)', lineHeight: 1.6 }}>
            {isPt
              ? 'O titular optou por não exibir seu perfil publicamente. Nenhuma informação pessoal é exibida para visitantes.'
              : 'The account holder has chosen not to display their profile publicly.'}
          </p>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {data.isOwnProfile && (
              <>
                <Button size="sm" variant="primary" onClick={() => onNavigate('/perfil')}>
                  <Edit3 size={14} />
                  {isPt ? 'Editar perfil e privacidade' : 'Edit profile & privacy'}
                </Button>
                {previewAsVisitor && (
                  <Button size="sm" variant="secondary" onClick={() => setPreviewAsVisitor(false)}>
                    <Eye size={14} />
                    {isPt ? 'Sair da visualização de visitante' : 'Exit visitor preview'}
                  </Button>
                )}
              </>
            )}
            <Button size="sm" variant="ghost" onClick={() => onNavigate('/explorar')}>
              <ArrowLeft size={14} />
              {isPt ? 'Voltar ao Explorar' : 'Back to Explore'}
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  const p = data.profile!;
  const avatarUrl = resolveMediaUrl(p.avatarUrl);
  const initials = getUserInitials(p.fullName);
  const hasSocialLinks = Boolean(p.websiteUrl || p.lattesUrl || p.githubUrl || p.linkedinUrl);

  return (
    <div className="em-stack-lg">
      {/* Owner Controls Bar */}
      {data.isOwnProfile && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem',
            padding: '0.75rem 1rem',
            borderRadius: '8px',
            background: 'var(--em-bg-subtle)',
            border: '1px solid var(--em-border-hairline)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.86rem' }}>
            <Badge tone={data.status === 'public' ? 'green' : 'warning'}>
              {data.status === 'public'
                ? isPt
                  ? 'Perfil público'
                  : 'Public profile'
                : isPt
                  ? 'Perfil privado'
                  : 'Private profile'}
            </Badge>
            <span style={{ color: 'var(--em-text-secondary)' }}>
              {previewAsVisitor
                ? isPt
                  ? 'Visualizando exatamente como um visitante vê seu perfil.'
                  : 'Previewing how visitors see your profile.'
                : isPt
                  ? 'Este é o seu perfil público na Ementaris.'
                  : 'This is your public profile on Ementaris.'}
            </span>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setPreviewAsVisitor((v) => !v)}
            >
              {previewAsVisitor ? <EyeOff size={14} /> : <Eye size={14} />}
              {previewAsVisitor
                ? isPt
                  ? 'Sair do modo visitante'
                  : 'Exit visitor mode'
                : isPt
                  ? 'Ver como visitante'
                  : 'Preview as visitor'}
            </Button>
            <Button size="sm" variant="primary" onClick={() => onNavigate('/perfil')}>
              <Edit3 size={14} />
              {isPt ? 'Editar perfil' : 'Edit profile'}
            </Button>
          </div>
        </div>
      )}

      {/* Profile Header Card */}
      <Card padding="lg">
        <div style={{ display: 'flex', gap: '1.35rem', alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div
            style={{
              width: 96,
              height: 96,
              borderRadius: '999px',
              overflow: 'hidden',
              border: '2px solid var(--em-border-hairline)',
              background: 'var(--em-bg-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={p.fullName}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              <span
                style={{
                  fontFamily: 'var(--em-font-display)',
                  fontWeight: 700,
                  fontSize: '1.85rem',
                  color: 'var(--em-text-secondary)',
                }}
              >
                {initials}
              </span>
            )}
          </div>

          <div style={{ flex: 1, minWidth: '240px' }} className="em-stack-xs">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Badge tone="neutral">{isPt ? 'Perfil Pessoal' : 'Personal Profile'}</Badge>
              <Badge tone="green">{formatPerspectiveLabel(p.perspective, locale)}</Badge>
              {p.collaboratorStatus === 'APPROVED' && (
                <Badge tone="accent">
                  <UserCheck size={12} style={{ marginRight: '0.25rem' }} />
                  {isPt ? 'Curador Voluntário' : 'Volunteer Curator'}
                </Badge>
              )}
            </div>

            <h1
              style={{
                margin: 0,
                fontFamily: 'var(--em-font-display)',
                fontSize: '1.85rem',
                lineHeight: 1.15,
              }}
            >
              {p.fullName}
            </h1>
            <div className="em-mono" style={{ fontSize: '0.84rem', color: 'var(--em-text-muted)' }}>
              @{p.slug}
            </div>

            {p.headline && (
              <p style={{ margin: '0.25rem 0 0', fontWeight: 500, color: 'var(--em-text-primary)' }}>
                {p.headline}
              </p>
            )}

            {(p.institutionText || p.courseOrArea) && (
              <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--em-text-secondary)' }}>
                {[p.courseOrArea, p.institutionText].filter(Boolean).join(' · ')}
              </p>
            )}

            {p.bio && (
              <p
                style={{
                  margin: '0.5rem 0 0',
                  fontSize: '0.95rem',
                  lineHeight: 1.65,
                  color: 'var(--em-text-secondary)',
                  maxWidth: '72ch',
                }}
              >
                {p.bio}
              </p>
            )}

            {p.interests.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.45rem' }}>
                {p.interests.map((item) => (
                  <Badge key={item} tone="neutral">
                    {item}
                  </Badge>
                ))}
              </div>
            )}

            {hasSocialLinks && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '0.85rem',
                  marginTop: '0.6rem',
                  fontSize: '0.85rem',
                }}
              >
                {p.websiteUrl && (
                  <a
                    href={p.websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                  >
                    <Globe size={13} />
                    Site <ExternalLink size={11} />
                  </a>
                )}
                {p.lattesUrl && (
                  <a
                    href={p.lattesUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                  >
                    Lattes <ExternalLink size={11} />
                  </a>
                )}
                {p.githubUrl && (
                  <a
                    href={p.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                  >
                    GitHub <ExternalLink size={11} />
                  </a>
                )}
                {p.linkedinUrl && (
                  <a
                    href={p.linkedinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                  >
                    LinkedIn <ExternalLink size={11} />
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* Institutional Memberships */}
      {p.memberships.length > 0 && (
        <Card padding="lg">
          <div className="em-section-head">
            <h2 className="em-section-heading">
              <Building2 size={17} />
              {isPt ? 'Vínculos Institucionais' : 'Institutional Affiliations'}
            </h2>
            <Badge tone="neutral" mono>
              {p.memberships.length}
            </Badge>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '0.75rem' }}>
            {p.memberships.map((m) => (
              <button
                key={m.organizationId}
                type="button"
                className="em-list-row em-list-row--interactive"
                style={{ textAlign: 'left', alignItems: 'center', gap: '0.75rem' }}
                onClick={() => onNavigate(`/instituicao/${encodeURIComponent(m.organizationSlug)}`)}
              >
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: '8px',
                    overflow: 'hidden',
                    background: 'var(--em-bg-subtle)',
                    border: '1px solid var(--em-border-hairline)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {m.organizationLogoUrl ? (
                    <img
                      src={resolveMediaUrl(m.organizationLogoUrl)!}
                      alt={m.organizationName}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <Building2 size={18} color="var(--em-text-muted)" />
                  )}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div className="em-list-title">{m.organizationName}</div>
                  <div className="em-list-meta">
                    {m.title ? `${m.title} · ` : ''}
                    {formatOrgRoleLabel(m.role, locale)}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </Card>
      )}

      {/* Editorial Engines */}
      {p.editorialEngines.length > 0 && (
        <Card padding="lg">
          <div className="em-section-head">
            <h2 className="em-section-heading">
              <Sparkles size={17} />
              {isPt ? 'Motores Editoriais Públicos' : 'Public Editorial Engines'}
            </h2>
            <Badge tone="neutral" mono>
              {p.editorialEngines.length}
            </Badge>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '0.85rem' }}>
            {p.editorialEngines.map((eng) => (
              <div
                key={eng.id}
                style={{
                  padding: '0.9rem',
                  borderRadius: '8px',
                  border: '1px solid var(--em-border-hairline)',
                  background: 'var(--em-bg-subtle)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.4rem', marginBottom: '0.4rem' }}>
                  <Badge tone="accent">{eng.areaSlug}</Badge>
                  <Badge tone="neutral" mono>
                    {eng.unitsGeneratedCount} unid.
                  </Badge>
                </div>
                <div style={{ fontWeight: 600, marginBottom: '0.3rem' }}>{eng.name}</div>
                <p style={{ margin: '0 0 0.5rem', fontSize: '0.85rem', color: 'var(--em-text-secondary)' }}>
                  {eng.description}
                </p>
                {eng.organizationSlug && eng.organizationName && (
                  <button
                    type="button"
                    style={{
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      color: 'var(--em-accent-text)',
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                    }}
                    onClick={() => onNavigate(`/instituicao/${encodeURIComponent(eng.organizationSlug!)}`)}
                  >
                    {eng.organizationName} →
                  </button>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Authored vs Curated Study Units (Clearly Separated) */}
      <div className="em-grid-2">
        <Card padding="lg">
          <div className="em-section-head">
            <h2 className="em-section-heading">
              <BookOpen size={17} />
              {isPt ? 'Unidades de Estudo — Autoria' : 'Authored Study Units'}
            </h2>
            <Badge tone="neutral" mono>
              {p.authoredUnits.length}
            </Badge>
          </div>
          {p.authoredUnits.length === 0 ? (
            <p className="em-list-meta" style={{ margin: 0 }}>
              {isPt
                ? 'Nenhuma Unidade de Estudo publicada com autoria registrada.'
                : 'No published Study Units authored yet.'}
            </p>
          ) : (
            <div className="em-stack-xs">
              {p.authoredUnits.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  className="em-list-row em-list-row--interactive"
                  style={{ textAlign: 'left', flexDirection: 'column', alignItems: 'flex-start', gap: '0.25rem' }}
                  onClick={() => onOpenUnit(u.code)}
                >
                  <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                    <Badge tone="green" mono>
                      {u.code}
                    </Badge>
                    <Badge tone="neutral" mono>
                      MRAC {u.mracScore.toFixed(2)}
                    </Badge>
                  </div>
                  <div className="em-list-title">{u.title}</div>
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card padding="lg">
          <div className="em-section-head">
            <h2 className="em-section-heading">
              <Award size={17} />
              {isPt ? 'Unidades de Estudo — Curadoria' : 'Curated Study Units'}
            </h2>
            <Badge tone="neutral" mono>
              {p.curatedUnits.length}
            </Badge>
          </div>
          {p.curatedUnits.length === 0 ? (
            <p className="em-list-meta" style={{ margin: 0 }}>
              {isPt
                ? 'Nenhuma Unidade de Estudo curada publicada ainda.'
                : 'No published curated Study Units yet.'}
            </p>
          ) : (
            <div className="em-stack-xs">
              {p.curatedUnits.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  className="em-list-row em-list-row--interactive"
                  style={{ textAlign: 'left', flexDirection: 'column', alignItems: 'flex-start', gap: '0.25rem' }}
                  onClick={() => onOpenUnit(u.code)}
                >
                  <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                    <Badge tone="accent" mono>
                      {u.code}
                    </Badge>
                    <Badge tone="neutral" mono>
                      MRAC {u.mracScore.toFixed(2)}
                    </Badge>
                  </div>
                  <div className="em-list-title">{u.title}</div>
                </button>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
