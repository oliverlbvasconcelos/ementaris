import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Building2,
  Edit3,
  ExternalLink,
  Globe,
  GraduationCap,
  Lock,
  Plus,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type {
  Locale,
  OrganizationType,
  PublicInstitutionProfileResponse,
} from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { ImageUploadControl } from '../components/ImageUploadControl';
import { formatOrgRoleLabel, getUserInitials } from '../components/layout/navigation';
import { useToast } from '../components/ui/ToastProvider';
import { ApiError, profilesApi, resolveMediaUrl } from '../services/api';

interface PublicInstitutionProfilePageProps {
  slug: string;
  locale: Locale;
  authToken: string | null;
  onNavigate: (path: string, options?: { replace?: boolean }) => void;
  onOpenUnit: (unitCode: string) => void;
}

function formatInstitutionType(type: OrganizationType, locale: Locale): string {
  const isPt = locale === 'pt';
  if (type === 'UNIVERSITY') return isPt ? 'Universidade / IES' : 'University';
  if (type === 'RESEARCH_GROUP') return isPt ? 'Grupo de Pesquisa / Lab' : 'Research Group';
  return isPt ? 'Organização Independente' : 'Independent Organization';
}

export function PublicInstitutionProfilePage({
  slug,
  locale,
  authToken,
  onNavigate,
  onOpenUnit,
}: PublicInstitutionProfilePageProps) {
  const isPt = locale === 'pt';
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<PublicInstitutionProfileResponse | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Edit form state
  const [name, setName] = useState('');
  const [orgSlug, setOrgSlug] = useState('');
  const [type, setType] = useState<OrganizationType>('UNIVERSITY');
  const [description, setDescription] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [lattes, setLattes] = useState('');
  const [github, setGithub] = useState('');
  const [linkedin, setLinkedin] = useState('');
  const [instagram, setInstagram] = useState('');
  const [youtube, setYoutube] = useState('');
  const [areas, setAreas] = useState<string[]>([]);
  const [newArea, setNewArea] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [showMembers, setShowMembers] = useState(true);

  function hydrateForm(res: PublicInstitutionProfileResponse) {
    if (!res.institution) return;
    const inst = res.institution;
    setName(inst.name);
    setOrgSlug(inst.slug);
    setType(inst.type);
    setDescription(inst.description ?? '');
    setWebsiteUrl(inst.websiteUrl ?? '');
    setLattes(inst.socialLinks?.lattes ?? '');
    setGithub(inst.socialLinks?.github ?? '');
    setLinkedin(inst.socialLinks?.linkedin ?? '');
    setInstagram(inst.socialLinks?.instagram ?? '');
    setYoutube(inst.socialLinks?.youtube ?? '');
    setAreas(inst.knowledgeAreas ?? []);
    setIsPublic(inst.isPublic);
    setShowMembers(inst.showMembers);
  }

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    setError(null);
    setEditing(false);

    void profilesApi
      .getPublicInstitution(slug, authToken)
      .then((res) => {
        if (cancelled) return;
        if (res.redirectSlug && res.redirectSlug !== slug) {
          onNavigate(`/instituicao/${encodeURIComponent(res.redirectSlug)}`, { replace: true });
          return;
        }
        setData(res);
        hydrateForm(res);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
        } else {
          setError(err instanceof Error ? err.message : 'Erro ao carregar instituição.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug, authToken, onNavigate]);

  function addArea() {
    const cleaned = newArea.trim();
    if (!cleaned || areas.includes(cleaned) || areas.length >= 20) return;
    setAreas((prev) => [...prev, cleaned]);
    setNewArea('');
  }

  async function handleSaveInstitution(e: FormEvent) {
    e.preventDefault();
    if (!authToken || !data?.institution) return;
    setSaving(true);
    setEditError(null);
    try {
      const updated = await profilesApi.updateInstitution(authToken, data.institution.id, {
        name: name.trim(),
        slug: orgSlug.trim().toLowerCase(),
        type,
        description: description.trim() || null,
        websiteUrl: websiteUrl.trim() || null,
        socialLinks: {
          lattes: lattes.trim() || null,
          github: github.trim() || null,
          linkedin: linkedin.trim() || null,
          instagram: instagram.trim() || null,
          youtube: youtube.trim() || null,
        },
        knowledgeAreas: areas,
        isPublic,
        showMembers,
      });
      setData(updated);
      hydrateForm(updated);
      setEditing(false);
      toast.success(
        isPt
          ? 'Perfil institucional atualizado com sucesso.'
          : 'Institutional profile updated.',
      );
      if (updated.institution && updated.institution.slug !== slug) {
        onNavigate(`/instituicao/${encodeURIComponent(updated.institution.slug)}`, { replace: true });
      }
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Erro ao salvar perfil institucional.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <Card padding="lg">
        <p style={{ margin: 0, color: 'var(--em-text-muted)' }}>
          {isPt ? 'Carregando perfil institucional...' : 'Loading institutional profile...'}
        </p>
      </Card>
    );
  }

  if (notFound) {
    return (
      <Card padding="lg">
        <div className="em-stack-sm">
          <h2 style={{ margin: 0, fontFamily: 'var(--em-font-display)' }}>
            {isPt ? 'Instituição não encontrada' : 'Institution not found'}
          </h2>
          <p style={{ margin: 0, color: 'var(--em-text-secondary)' }}>
            {isPt
              ? 'O endereço informado não corresponde a nenhuma instituição disponível.'
              : 'No institution matches this URL.'}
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
          {error ?? (isPt ? 'Não foi possível carregar a instituição.' : 'Failed to load institution.')}
        </div>
      </Card>
    );
  }

  if (data.status === 'private' && !data.institution) {
    return (
      <Card padding="lg">
        <div className="em-stack-sm" style={{ maxWidth: '540px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Lock size={20} color="var(--em-text-muted)" />
            <h2 style={{ margin: 0, fontFamily: 'var(--em-font-display)' }}>
              {isPt ? 'Perfil institucional não publicado' : 'Unpublished institutional profile'}
            </h2>
          </div>
          <p style={{ margin: 0, color: 'var(--em-text-secondary)', lineHeight: 1.6 }}>
            {isPt
              ? 'Esta instituição está configurada como privada e não está visível para visitantes.'
              : 'This institution profile is private and not visible to visitors.'}
          </p>
          <div>
            <Button size="sm" variant="ghost" onClick={() => onNavigate('/explorar')}>
              <ArrowLeft size={14} />
              {isPt ? 'Voltar ao Explorar' : 'Back to Explore'}
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  const inst = data.institution!;
  const logoUrl = resolveMediaUrl(inst.logoUrl);

  return (
    <div className="em-stack-lg">
      {/* Admin Controls Bar */}
      {data.canEdit && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem',
            padding: '0.8rem 1rem',
            borderRadius: '8px',
            background: 'var(--em-bg-subtle)',
            border: '1px solid var(--em-border-hairline)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', fontSize: '0.86rem' }}>
            <Badge tone="green">
              {data.myRole ? formatOrgRoleLabel(data.myRole, locale) : 'Hub Admin'}
            </Badge>
            <Badge tone={inst.isPublic ? 'ok' : 'warning'}>
              {inst.isPublic
                ? isPt
                  ? 'Perfil público'
                  : 'Public profile'
                : isPt
                  ? 'Privado / não publicado'
                  : 'Private / unpublished'}
            </Badge>
            <span style={{ color: 'var(--em-text-secondary)' }}>
              {isPt
                ? `Administrando o perfil institucional de ${inst.name}.`
                : `Administering institutional profile for ${inst.name}.`}
            </span>
          </div>
          <Button
            size="sm"
            variant={editing ? 'secondary' : 'primary'}
            onClick={() => setEditing((v) => !v)}
          >
            <Edit3 size={14} />
            {editing
              ? isPt
                ? 'Fechar edição'
                : 'Close editor'
              : isPt
                ? 'Editar perfil institucional'
                : 'Edit institutional profile'}
          </Button>
        </div>
      )}

      {/* Institutional Editor Panel (only for authorized admins) */}
      {data.canEdit && editing && authToken && (
        <Card padding="lg">
          <div className="em-stack-md">
            <div>
              <h2 className="em-section-heading">
                <Building2 size={18} />
                {isPt ? `Editar instituição: ${inst.name}` : `Edit institution: ${inst.name}`}
              </h2>
              <p className="em-section-sub">
                {isPt
                  ? `Sua função nesta instituição: ${data.myRole ? formatOrgRoleLabel(data.myRole, locale) : 'Admin do Hub Central'}. Todas as permissões são validadas no servidor.`
                  : `Your role: ${data.myRole ?? 'Hub Admin'}. All permissions are enforced server-side.`}
              </p>
            </div>

            <ImageUploadControl
              locale={locale}
              currentImageUrl={inst.logoUrl}
              fallbackLabel={inst.name.slice(0, 2).toUpperCase()}
              shape="square"
              sizePx={88}
              label={isPt ? 'Logotipo institucional' : 'Institutional logo'}
              onUpload={async (file) => {
                const res = await profilesApi.uploadInstitutionLogo(authToken, inst.id, file);
                setData((prev) =>
                  prev && prev.institution
                    ? { ...prev, institution: { ...prev.institution, logoUrl: res.logoUrl } }
                    : prev,
                );
                toast.success(isPt ? 'Logotipo atualizado.' : 'Logo updated.');
              }}
              onRemove={async () => {
                await profilesApi.deleteInstitutionLogo(authToken, inst.id);
                setData((prev) =>
                  prev && prev.institution
                    ? { ...prev, institution: { ...prev.institution, logoUrl: null } }
                    : prev,
                );
                toast.info(isPt ? 'Logotipo removido.' : 'Logo removed.');
              }}
            />

            {editError && (
              <div className="em-banner em-banner--error" role="alert">
                {editError}
              </div>
            )}

            <form onSubmit={(e) => void handleSaveInstitution(e)} className="em-form">
              <div className="em-grid-2">
                <label className="em-field">
                  <span className="em-field-label">
                    {isPt ? 'Nome público da instituição' : 'Institution public name'} *
                  </span>
                  <input
                    className="em-input"
                    required
                    minLength={2}
                    maxLength={140}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>

                <label className="em-field">
                  <span className="em-field-label">
                    {isPt ? 'Identificador público (URL /instituicao/...)' : 'Public slug'} *
                  </span>
                  <input
                    className="em-input em-mono"
                    required
                    minLength={3}
                    maxLength={48}
                    value={orgSlug}
                    onChange={(e) => setOrgSlug(e.target.value.toLowerCase())}
                  />
                </label>
              </div>

              <div className="em-grid-2">
                <label className="em-field">
                  <span className="em-field-label">{isPt ? 'Tipo institucional' : 'Type'}</span>
                  <select value={type} onChange={(e) => setType(e.target.value as OrganizationType)}>
                    <option value="UNIVERSITY">{formatInstitutionType('UNIVERSITY', locale)}</option>
                    <option value="RESEARCH_GROUP">{formatInstitutionType('RESEARCH_GROUP', locale)}</option>
                    <option value="INDEPENDENT">{formatInstitutionType('INDEPENDENT', locale)}</option>
                  </select>
                </label>

                <label className="em-field">
                  <span className="em-field-label">{isPt ? 'Site oficial' : 'Official website'}</span>
                  <input
                    className="em-input"
                    type="url"
                    placeholder="https://universidade.edu.br"
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                  />
                </label>
              </div>

              <label className="em-field">
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="em-field-label">{isPt ? 'Descrição institucional' : 'Description'}</span>
                  <span className="em-mono" style={{ fontSize: '0.74rem', color: 'var(--em-text-muted)' }}>
                    {description.length}/1500
                  </span>
                </div>
                <textarea
                  className="em-textarea"
                  rows={4}
                  maxLength={1500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </label>

              <div className="em-field">
                <span className="em-field-label">{isPt ? 'Áreas de atuação' : 'Knowledge areas'}</span>
                <div style={{ display: 'flex', gap: '0.45rem' }}>
                  <input
                    className="em-input"
                    value={newArea}
                    onChange={(e) => setNewArea(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addArea();
                      }
                    }}
                    placeholder={isPt ? 'Ex.: Direito Público, Computação' : 'e.g. Public Law, Computing'}
                    maxLength={80}
                  />
                  <Button type="button" size="sm" variant="secondary" onClick={addArea}>
                    <Plus size={14} />
                    {isPt ? 'Adicionar' : 'Add'}
                  </Button>
                </div>
                {areas.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.4rem' }}>
                    {areas.map((a) => (
                      <Badge key={a} tone="neutral">
                        {a}
                        <button
                          type="button"
                          onClick={() => setAreas((prev) => prev.filter((item) => item !== a))}
                          aria-label={`Remover ${a}`}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            cursor: 'pointer',
                            marginLeft: '0.25rem',
                            padding: 0,
                          }}
                        >
                          <X size={11} />
                        </button>
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              <div className="em-grid-2">
                <label className="em-field">
                  <span className="em-field-label">GitHub</span>
                  <input className="em-input" type="url" value={github} onChange={(e) => setGithub(e.target.value)} />
                </label>
                <label className="em-field">
                  <span className="em-field-label">LinkedIn</span>
                  <input className="em-input" type="url" value={linkedin} onChange={(e) => setLinkedin(e.target.value)} />
                </label>
                <label className="em-field">
                  <span className="em-field-label">Lattes / Diretório CNPq</span>
                  <input className="em-input" type="url" value={lattes} onChange={(e) => setLattes(e.target.value)} />
                </label>
                <label className="em-field">
                  <span className="em-field-label">YouTube / Instagram</span>
                  <input className="em-input" type="url" value={youtube} onChange={(e) => setYoutube(e.target.value)} />
                </label>
              </div>

              <div className="em-stack-xs" style={{ padding: '0.85rem', borderRadius: '8px', background: 'var(--em-bg-subtle)' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontSize: '0.88rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
                  <span>
                    {isPt
                      ? 'Perfil institucional público (visível em /instituicao/slug e no Explorar)'
                      : 'Public institutional profile'}
                  </span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontSize: '0.88rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={showMembers} onChange={(e) => setShowMembers(e.target.checked)} />
                  <span>
                    {isPt
                      ? 'Exibir representantes e administradores autorizados com vínculo público'
                      : 'Display authorized public representatives'}
                  </span>
                </label>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <Button type="submit" variant="primary" size="sm" disabled={saving}>
                  <Save size={14} />
                  {saving ? (isPt ? 'Salvando...' : 'Saving...') : isPt ? 'Salvar alterações' : 'Save changes'}
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)}>
                  {isPt ? 'Cancelar' : 'Cancel'}
                </Button>
              </div>
            </form>
          </div>
        </Card>
      )}

      {/* Institutional Identity Header */}
      <Card padding="lg">
        <div style={{ display: 'flex', gap: '1.35rem', alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div
            style={{
              width: 96,
              height: 96,
              borderRadius: '14px',
              overflow: 'hidden',
              border: '2px solid var(--em-border-hairline)',
              background: 'var(--em-bg-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={inst.name}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              <Building2 size={40} color="var(--em-text-muted)" />
            )}
          </div>

          <div style={{ flex: 1, minWidth: '240px' }} className="em-stack-xs">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
              <Badge tone="green">{isPt ? 'Perfil Institucional' : 'Institutional Profile'}</Badge>
              <Badge tone="neutral">{formatInstitutionType(inst.type, locale)}</Badge>
              {inst.verificationStatus === 'VERIFIED' ? (
                <Badge tone="ok">
                  <ShieldCheck size={12} style={{ marginRight: '0.25rem' }} />
                  {isPt ? 'Verificada' : 'Verified'}
                </Badge>
              ) : inst.verificationStatus === 'PENDING' ? (
                <Badge tone="warning">
                  <ShieldAlert size={12} style={{ marginRight: '0.25rem' }} />
                  {isPt ? 'Verificação pendente' : 'Verification pending'}
                </Badge>
              ) : null}
            </div>

            <h1 style={{ margin: 0, fontFamily: 'var(--em-font-display)', fontSize: '1.9rem', lineHeight: 1.15 }}>
              {inst.name}
            </h1>
            <div className="em-mono" style={{ fontSize: '0.84rem', color: 'var(--em-text-muted)' }}>
              /instituicao/{inst.slug}
            </div>

            {inst.description && (
              <p
                style={{
                  margin: '0.45rem 0 0',
                  fontSize: '0.95rem',
                  lineHeight: 1.65,
                  color: 'var(--em-text-secondary)',
                  maxWidth: '75ch',
                }}
              >
                {inst.description}
              </p>
            )}

            {inst.knowledgeAreas.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.45rem' }}>
                {inst.knowledgeAreas.map((a) => (
                  <Badge key={a} tone="neutral">
                    {a}
                  </Badge>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', marginTop: '0.6rem', fontSize: '0.85rem' }}>
              {inst.websiteUrl && (
                <a
                  href={inst.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                >
                  <Globe size={13} />
                  {isPt ? 'Site oficial' : 'Website'} <ExternalLink size={11} />
                </a>
              )}
              {inst.socialLinks?.github && (
                <a href={inst.socialLinks.github} target="_blank" rel="noopener noreferrer">
                  GitHub ↗
                </a>
              )}
              {inst.socialLinks?.linkedin && (
                <a href={inst.socialLinks.linkedin} target="_blank" rel="noopener noreferrer">
                  LinkedIn ↗
                </a>
              )}
              {inst.socialLinks?.lattes && (
                <a href={inst.socialLinks.lattes} target="_blank" rel="noopener noreferrer">
                  Lattes ↗
                </a>
              )}
              {inst.socialLinks?.youtube && (
                <a href={inst.socialLinks.youtube} target="_blank" rel="noopener noreferrer">
                  Canal ↗
                </a>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* Academic Programs */}
      {inst.programs.length > 0 && (
        <Card padding="lg">
          <div className="em-section-head">
            <h2 className="em-section-heading">
              <GraduationCap size={17} />
              {isPt ? 'Cursos e Programas Acadêmicos' : 'Academic Programs'}
            </h2>
            <Badge tone="neutral" mono>
              {inst.programsCount}
            </Badge>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '0.7rem' }}>
            {inst.programs.map((prog) => (
              <div
                key={prog.id}
                style={{
                  padding: '0.75rem 0.9rem',
                  borderRadius: '8px',
                  background: 'var(--em-bg-subtle)',
                  border: '1px solid var(--em-border-hairline)',
                }}
              >
                <div className="em-mono" style={{ fontSize: '0.75rem', color: 'var(--em-accent-text)' }}>
                  {prog.code} · {prog.degreeLevel}
                </div>
                <div style={{ fontWeight: 600, marginTop: '0.2rem' }}>{prog.name}</div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Linked Editorial Engines & Study Units */}
      <div className="em-grid-2">
        <Card padding="lg">
          <div className="em-section-head">
            <h2 className="em-section-heading">
              <Sparkles size={17} />
              {isPt ? 'Motores Editoriais Vinculados' : 'Linked Editorial Engines'}
            </h2>
            <Badge tone="neutral" mono>
              {inst.editorialEngines.length}
            </Badge>
          </div>
          {inst.editorialEngines.length === 0 ? (
            <p className="em-list-meta" style={{ margin: 0 }}>
              {isPt
                ? 'Nenhum motor editorial público vinculado ainda.'
                : 'No public editorial engines linked yet.'}
            </p>
          ) : (
            <div className="em-stack-xs">
              {inst.editorialEngines.map((eng) => (
                <button
                  key={eng.id}
                  type="button"
                  className="em-list-row em-list-row--interactive"
                  style={{ textAlign: 'left', flexDirection: 'column', alignItems: 'flex-start', gap: '0.25rem' }}
                  onClick={() => onNavigate('/comunidade')}
                >
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <Badge tone="accent">{eng.areaSlug}</Badge>
                    <Badge tone="neutral" mono>
                      {eng.unitsGeneratedCount} unid.
                    </Badge>
                  </div>
                  <div className="em-list-title">{eng.name}</div>
                  <div className="em-list-meta">{eng.description}</div>
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card padding="lg">
          <div className="em-section-head">
            <h2 className="em-section-heading">
              <BookOpen size={17} />
              {isPt ? 'Unidades de Estudo Vinculadas' : 'Linked Study Units'}
            </h2>
            <Badge tone="neutral" mono>
              {inst.studyUnits.length}
            </Badge>
          </div>
          {inst.studyUnits.length === 0 ? (
            <p className="em-list-meta" style={{ margin: 0 }}>
              {isPt
                ? 'Nenhuma Unidade de Estudo pública vinculada ainda.'
                : 'No public Study Units linked yet.'}
            </p>
          ) : (
            <div className="em-stack-xs">
              {inst.studyUnits.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  className="em-list-row em-list-row--interactive"
                  style={{ textAlign: 'left', flexDirection: 'column', alignItems: 'flex-start', gap: '0.25rem' }}
                  onClick={() => onOpenUnit(u.code)}
                >
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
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
      </div>

      {/* Authorized Public Representatives */}
      {inst.representatives.length > 0 && (
        <Card padding="lg">
          <div className="em-section-head">
            <h2 className="em-section-heading">
              <Users size={17} />
              {isPt ? 'Representantes e Administração' : 'Representatives & Administration'}
            </h2>
            <Badge tone="neutral" mono>
              {inst.representatives.length}
            </Badge>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '0.75rem' }}>
            {inst.representatives.map((rep) => {
              const repAvatar = resolveMediaUrl(rep.avatarUrl);
              const content = (
                <>
                  <div
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: '999px',
                      overflow: 'hidden',
                      background: 'var(--em-bg-subtle)',
                      border: '1px solid var(--em-border-hairline)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      fontWeight: 600,
                      fontSize: '0.82rem',
                    }}
                  >
                    {repAvatar ? (
                      <img src={repAvatar} alt={rep.fullName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      getUserInitials(rep.fullName)
                    )}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div className="em-list-title">{rep.fullName}</div>
                    <div className="em-list-meta">
                      {rep.title ? `${rep.title} · ` : ''}
                      {formatOrgRoleLabel(rep.role, locale)}
                    </div>
                  </div>
                </>
              );

              return rep.isProfilePublic && rep.slug ? (
                <button
                  key={rep.userId}
                  type="button"
                  className="em-list-row em-list-row--interactive"
                  style={{ textAlign: 'left', alignItems: 'center', gap: '0.75rem' }}
                  onClick={() => onNavigate(`/perfil/${encodeURIComponent(rep.slug!)}`)}
                >
                  {content}
                </button>
              ) : (
                <div key={rep.userId} className="em-list-row" style={{ alignItems: 'center', gap: '0.75rem' }}>
                  {content}
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
