import { useEffect, useState, type FormEvent } from 'react';
import { InfoNoticeBanner } from '../components/InfoNoticeBanner';
import {
  Building2,
  ExternalLink,
  Eye,
  LogOut,
  Plus,
  Save,
  Settings,
  Shield,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  AuthUserSummary,
  Locale,
  MyEditableProfileResponse,
  OrganizationSummary,
  Perspective,
  ProfileMembershipSummary,
} from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { ImageUploadControl } from '../components/ImageUploadControl';
import {
  formatOrgRoleLabel,
  formatPerspectiveLabel,
  getUserInitials,
} from '../components/layout/navigation';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { PageHeader } from '../components/ui/PageHeader';
import { useToast } from '../components/ui/ToastProvider';
import { authApi, profilesApi } from '../services/api';

interface ProfilePageProps {
  locale: Locale;
  authToken: string;
  user: AuthUserSummary;
  myOrgs: OrganizationSummary[];
  onUserUpdated: (updated: AuthUserSummary) => void;
  onOrganizationsChanged?: () => Promise<void>;
  onNavigate?: (path: string) => void;
}

export function ProfilePage({
  locale,
  authToken,
  user,
  onUserUpdated,
  onOrganizationsChanged,
  onNavigate,
}: ProfilePageProps) {
  const isPt = locale === 'pt';
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<MyEditableProfileResponse | null>(null);

  // Editable fields
  const [fullName, setFullName] = useState(user.fullName);
  const [username, setUsername] = useState(user.username ?? '');
  const [perspective, setPerspective] = useState<Perspective>(user.perspective);
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [institutionText, setInstitutionText] = useState('');
  const [courseOrArea, setCourseOrArea] = useState('');
  const [interests, setInterests] = useState<string[]>(user.interests ?? []);
  const [newInterest, setNewInterest] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [lattesUrl, setLattesUrl] = useState(user.lattesUrl ?? '');
  const [githubUrl, setGithubUrl] = useState(user.githubUrl ?? '');
  const [linkedinUrl, setLinkedinUrl] = useState(user.linkedinUrl ?? '');

  // Visibility toggles
  const [isPublic, setIsPublic] = useState(true);
  const [showBio, setShowBio] = useState(true);
  const [showInstitution, setShowInstitution] = useState(true);
  const [showInterests, setShowInterests] = useState(true);
  const [showSocialLinks, setShowSocialLinks] = useState(true);
  const [showMemberships, setShowMemberships] = useState(true);
  const [showContributions, setShowContributions] = useState(true);

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingLeaveOrg, setPendingLeaveOrg] = useState<ProfileMembershipSummary | null>(null);
  const [leavingOrg, setLeavingOrg] = useState(false);

  function hydrate(data: MyEditableProfileResponse) {
    setProfile(data);
    setFullName(data.fullName);
    setUsername(data.username);
    setPerspective(data.perspective);
    setHeadline(data.headline ?? '');
    setBio(data.bio ?? '');
    setInstitutionText(data.institutionText ?? '');
    setCourseOrArea(data.courseOrArea ?? '');
    setInterests(data.interests ?? []);
    setWebsiteUrl(data.websiteUrl ?? '');
    setLattesUrl(data.lattesUrl ?? '');
    setGithubUrl(data.githubUrl ?? '');
    setLinkedinUrl(data.linkedinUrl ?? '');
    setIsPublic(data.visibility.isPublic);
    setShowBio(data.visibility.showBio);
    setShowInstitution(data.visibility.showInstitution);
    setShowInterests(data.visibility.showInterests);
    setShowSocialLinks(data.visibility.showSocialLinks);
    setShowMemberships(data.visibility.showMemberships);
    setShowContributions(data.visibility.showContributions);
  }

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void profilesApi
      .getMe(authToken)
      .then((data) => {
        if (!cancelled) hydrate(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : 'Erro ao carregar perfil.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authToken, toast]);

  function addInterest() {
    const cleaned = newInterest.trim();
    if (!cleaned || interests.includes(cleaned) || interests.length >= 20) return;
    setInterests((prev) => [...prev, cleaned]);
    setNewInterest('');
  }

  async function refreshUserSummary() {
    try {
      const fresh = await authApi.getMe(authToken);
      onUserUpdated(fresh);
    } catch {
      // ignore
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const updated = await profilesApi.updateMe(authToken, {
        fullName: fullName.trim(),
        username: username.trim().toLowerCase(),
        perspective,
        headline: headline.trim() || null,
        bio: bio.trim() || null,
        institutionText: institutionText.trim() || null,
        courseOrArea: courseOrArea.trim() || null,
        interests,
        websiteUrl: websiteUrl.trim() || null,
        lattesUrl: lattesUrl.trim() || null,
        githubUrl: githubUrl.trim() || null,
        linkedinUrl: linkedinUrl.trim() || null,
        isPublic,
        showBio,
        showInstitution,
        showInterests,
        showSocialLinks,
        showMemberships,
        showContributions,
      });
      hydrate(updated);
      await refreshUserSummary();
      toast.success(
        isPt
          ? 'Perfil pessoal e configurações de visibilidade salvos.'
          : 'Personal profile and visibility settings saved.',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar perfil.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleMembershipPublic(m: ProfileMembershipSummary) {
    try {
      const updated = await profilesApi.updateMyMembership(authToken, m.organizationId, {
        isPublic: !m.isPublic,
      });
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              memberships: prev.memberships.map((item) =>
                item.organizationId === m.organizationId ? updated : item,
              ),
            }
          : prev,
      );
      toast.success(
        updated.isPublic
          ? isPt
            ? 'Vínculo definido como público no seu perfil.'
            : 'Affiliation set to public.'
          : isPt
            ? 'Vínculo ocultado do seu perfil público.'
            : 'Affiliation hidden from public profile.',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar vínculo.');
    }
  }

  async function handleConfirmLeave() {
    if (!pendingLeaveOrg) return;
    setLeavingOrg(true);
    try {
      await profilesApi.leaveOrganization(authToken, pendingLeaveOrg.organizationId);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              memberships: prev.memberships.filter(
                (item) => item.organizationId !== pendingLeaveOrg.organizationId,
              ),
            }
          : prev,
      );
      setPendingLeaveOrg(null);
      await onOrganizationsChanged?.();
      toast.success(isPt ? 'Vínculo institucional encerrado.' : 'Institutional affiliation ended.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao encerrar vínculo.');
    } finally {
      setLeavingOrg(false);
    }
  }

  const publicSlug = profile?.username || user.username || '';

  return (
    <div className="em-stack-lg">
      <InfoNoticeBanner noticeId="complementary-hours-certification" />
      <PageHeader
        eyebrow={isPt ? 'PERFIL PESSOAL & IDENTIDADE' : 'PERSONAL PROFILE & IDENTITY'}
        title={isPt ? 'Editar Perfil Pessoal' : 'Edit Personal Profile'}
        description={
          isPt
            ? 'Gerencie sua foto, identificador público, biografia, links acadêmicos, vínculos institucionais e privacidade.'
            : 'Manage your photo, public handle, biography, academic links, institutional affiliations, and privacy.'
        }
        actions={
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {publicSlug && onNavigate && (
              <>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => onNavigate(`/perfil/${encodeURIComponent(publicSlug)}`)}
                >
                  <ExternalLink size={14} />
                  {isPt ? 'Ver perfil público' : 'View public profile'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onNavigate(`/perfil/${encodeURIComponent(publicSlug)}?preview=visitor`)}
                >
                  <Eye size={14} />
                  {isPt ? 'Ver como visitante' : 'Preview as visitor'}
                </Button>
              </>
            )}
            {onNavigate && (
              <Button size="sm" variant="ghost" onClick={() => onNavigate('/configuracoes')}>
                <Settings size={14} />
                {isPt ? 'Configurações' : 'Settings'}
              </Button>
            )}
          </div>
        }
      />

      {loading || !profile ? (
        <Card padding="lg">
          <p style={{ margin: 0, color: 'var(--em-text-muted)' }}>
            {isPt ? 'Carregando dados do perfil...' : 'Loading profile...'}
          </p>
        </Card>
      ) : (
        <>
          {/* Photo Upload Card */}
          <Card padding="lg">
            <ImageUploadControl
              locale={locale}
              currentImageUrl={profile.avatarUrl}
              fallbackLabel={getUserInitials(profile.fullName)}
              shape="circle"
              sizePx={88}
              label={isPt ? 'Foto de perfil' : 'Profile photo'}
              onUpload={async (file) => {
                const res = await profilesApi.uploadMyAvatar(authToken, file);
                setProfile((prev) => (prev ? { ...prev, avatarUrl: res.avatarUrl } : prev));
                await refreshUserSummary();
                toast.success(isPt ? 'Foto de perfil atualizada.' : 'Profile photo updated.');
              }}
              onRemove={async () => {
                await profilesApi.deleteMyAvatar(authToken);
                setProfile((prev) => (prev ? { ...prev, avatarUrl: null } : prev));
                await refreshUserSummary();
                toast.info(isPt ? 'Foto de perfil removida.' : 'Profile photo removed.');
              }}
            />
          </Card>

          {/* Main Editable Form */}
          <form onSubmit={(e) => void handleSave(e)} className="em-stack-lg">
            {formError && (
              <div className="em-banner em-banner--error" role="alert">
                {formError}
              </div>
            )}

            <Card padding="lg">
              <div className="em-section-head">
                <div>
                  <h2 className="em-section-heading">
                    <UserCheck size={17} />
                    {isPt ? 'Dados Públicos do Perfil' : 'Public Profile Information'}
                  </h2>
                  <p className="em-section-sub">
                    {isPt
                      ? 'Seu e-mail privado nunca é exibido no perfil público.'
                      : 'Your private email is never displayed on your public profile.'}
                  </p>
                </div>
              </div>

              <div className="em-form">
                <div className="em-grid-2">
                  <label className="em-field">
                    <span className="em-field-label">
                      {isPt ? 'Nome público' : 'Public name'} <span className="em-field-req">*</span>
                    </span>
                    <input
                      className="em-input"
                      required
                      minLength={2}
                      maxLength={120}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                    />
                  </label>

                  <label className="em-field">
                    <span className="em-field-label">
                      {isPt ? 'Identificador público (URL)' : 'Public handle (URL)'}{' '}
                      <span className="em-field-req">*</span>
                    </span>
                    <input
                      className="em-input em-mono"
                      required
                      minLength={3}
                      maxLength={40}
                      value={username}
                      onChange={(e) => setUsername(e.target.value.toLowerCase())}
                    />
                    <span style={{ fontSize: '0.76rem', color: 'var(--em-text-muted)' }}>
                      URL pública: <code>/perfil/{username || 'seu-identificador'}</code>
                    </span>
                  </label>
                </div>

                <div className="em-grid-2">
                  <label className="em-field">
                    <span className="em-field-label">
                      {isPt ? 'Título ou atuação resumida' : 'Headline'}
                    </span>
                    <input
                      className="em-input"
                      maxLength={160}
                      placeholder={
                        isPt
                          ? 'Ex.: Pesquisadora em Direito Digital · Doutoranda'
                          : 'e.g. Researcher in Digital Law'
                      }
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                    />
                  </label>

                  <label className="em-field">
                    <span className="em-field-label">
                      {isPt ? 'Perspectiva de experiência' : 'Usage perspective'}
                    </span>
                    <select
                      value={perspective}
                      onChange={(e) => setPerspective(e.target.value as Perspective)}
                    >
                      {(['SELF_LEARNER', 'STUDENT', 'FACULTY', 'ADMIN'] as Perspective[]).map((p) => (
                        <option key={p} value={p}>
                          {formatPerspectiveLabel(p, locale)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="em-field">
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span className="em-field-label">{isPt ? 'Biografia curta' : 'Short biography'}</span>
                    <span className="em-mono" style={{ fontSize: '0.74rem', color: 'var(--em-text-muted)' }}>
                      {bio.length}/600
                    </span>
                  </div>
                  <textarea
                    className="em-textarea"
                    rows={3}
                    maxLength={600}
                    placeholder={
                      isPt
                        ? 'Conte brevemente sobre sua trajetória acadêmica, temas de pesquisa ou interesses editoriais.'
                        : 'Briefly describe your academic background and areas of focus.'
                    }
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                  />
                </label>

                <div className="em-grid-2">
                  <label className="em-field">
                    <span className="em-field-label">
                      {isPt ? 'Instituição (texto livre, opcional)' : 'Institution (free text, optional)'}
                    </span>
                    <input
                      className="em-input"
                      maxLength={160}
                      placeholder={isPt ? 'Ex.: Universidade Federal do Ceará' : 'e.g. Federal University'}
                      value={institutionText}
                      onChange={(e) => setInstitutionText(e.target.value)}
                    />
                  </label>

                  <label className="em-field">
                    <span className="em-field-label">
                      {isPt ? 'Curso ou área de atuação' : 'Course or field'}
                    </span>
                    <input
                      className="em-input"
                      maxLength={160}
                      placeholder={isPt ? 'Ex.: Ciência da Computação' : 'e.g. Computer Science'}
                      value={courseOrArea}
                      onChange={(e) => setCourseOrArea(e.target.value)}
                    />
                  </label>
                </div>

                <div className="em-field">
                  <span className="em-field-label">
                    {isPt ? 'Áreas de conhecimento e interesses' : 'Knowledge areas & interests'}
                  </span>
                  <div style={{ display: 'flex', gap: '0.45rem' }}>
                    <input
                      className="em-input"
                      value={newInterest}
                      onChange={(e) => setNewInterest(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addInterest();
                        }
                      }}
                      placeholder={isPt ? 'Ex.: Direito Administrativo' : 'e.g. Administrative Law'}
                      maxLength={80}
                    />
                    <Button type="button" variant="secondary" size="sm" onClick={addInterest}>
                      <Plus size={14} />
                      {isPt ? 'Adicionar' : 'Add'}
                    </Button>
                  </div>
                  {interests.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.4rem' }}>
                      {interests.map((area) => (
                        <Badge key={area} tone="neutral">
                          {area}
                          <button
                            type="button"
                            onClick={() => setInterests((prev) => prev.filter((item) => item !== area))}
                            aria-label={`Remover ${area}`}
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
                    <span className="em-field-label">{isPt ? 'Site pessoal' : 'Personal website'}</span>
                    <input
                      className="em-input"
                      type="url"
                      placeholder="https://..."
                      value={websiteUrl}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                    />
                  </label>
                  <label className="em-field">
                    <span className="em-field-label">Currículo Lattes</span>
                    <input
                      className="em-input"
                      type="url"
                      placeholder="http://lattes.cnpq.br/..."
                      value={lattesUrl}
                      onChange={(e) => setLattesUrl(e.target.value)}
                    />
                  </label>
                  <label className="em-field">
                    <span className="em-field-label">GitHub</span>
                    <input
                      className="em-input"
                      type="url"
                      placeholder="https://github.com/..."
                      value={githubUrl}
                      onChange={(e) => setGithubUrl(e.target.value)}
                    />
                  </label>
                  <label className="em-field">
                    <span className="em-field-label">LinkedIn</span>
                    <input
                      className="em-input"
                      type="url"
                      placeholder="https://linkedin.com/in/..."
                      value={linkedinUrl}
                      onChange={(e) => setLinkedinUrl(e.target.value)}
                    />
                  </label>
                </div>
              </div>
            </Card>

            {/* Granular Privacy & Visibility */}
            <Card padding="lg">
              <div className="em-section-head">
                <div>
                  <h2 className="em-section-heading">
                    <Shield size={17} />
                    {isPt ? 'Privacidade do Perfil Público' : 'Public Profile Privacy'}
                  </h2>
                  <p className="em-section-sub">
                    {isPt
                      ? 'As regras abaixo são aplicadas diretamente no servidor para a página pública e para o Explorar.'
                      : 'These settings are strictly enforced on the server for public pages and Explore.'}
                  </p>
                </div>
                <Badge tone={isPublic ? 'green' : 'warning'}>
                  {isPublic ? (isPt ? 'Público' : 'Public') : isPt ? 'Privado' : 'Private'}
                </Badge>
              </div>

              <div className="em-stack-xs">
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontWeight: 600, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={isPublic}
                    onChange={(e) => setIsPublic(e.target.checked)}
                  />
                  <span>
                    {isPt
                      ? 'Tornar meu perfil pessoal público (visível em /perfil/... e no Explorar)'
                      : 'Make my personal profile public'}
                  </span>
                </label>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                    gap: '0.55rem',
                    marginTop: '0.5rem',
                    padding: '0.85rem',
                    borderRadius: '8px',
                    background: 'var(--em-bg-subtle)',
                    opacity: isPublic ? 1 : 0.6,
                  }}
                >
                  {(
                    [
                      [showBio, setShowBio, isPt ? 'Exibir título e biografia' : 'Show headline & bio'],
                      [showInstitution, setShowInstitution, isPt ? 'Exibir instituição e curso/área' : 'Show institution & field'],
                      [showInterests, setShowInterests, isPt ? 'Exibir áreas de interesse' : 'Show interests'],
                      [showSocialLinks, setShowSocialLinks, isPt ? 'Exibir links (Site, Lattes, GitHub, LinkedIn)' : 'Show links'],
                      [showMemberships, setShowMemberships, isPt ? 'Exibir vínculos institucionais públicos' : 'Show public affiliations'],
                      [showContributions, setShowContributions, isPt ? 'Exibir motores e unidades públicas' : 'Show engines & units'],
                    ] as const
                  ).map(([val, setter, labelText]) => (
                    <label
                      key={labelText}
                      style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.86rem', cursor: 'pointer' }}
                    >
                      <input
                        type="checkbox"
                        disabled={!isPublic}
                        checked={val}
                        onChange={(e) => setter(e.target.checked)}
                      />
                      <span>{labelText}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div style={{ marginTop: '1.1rem', display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                <Button type="submit" variant="primary" size="sm" disabled={saving}>
                  <Save size={14} />
                  {saving
                    ? isPt
                      ? 'Salvando...'
                      : 'Saving...'
                    : isPt
                      ? 'Salvar perfil e privacidade'
                      : 'Save profile & privacy'}
                </Button>
              </div>
            </Card>
          </form>

          {/* Institutional Affiliations Management */}
          <Card padding="lg">
            <div className="em-section-head">
              <div>
                <h2 className="em-section-heading">
                  <Building2 size={17} />
                  {isPt ? 'Meus Vínculos Institucionais' : 'My Institutional Affiliations'}
                </h2>
                <p className="em-section-sub">
                  {isPt
                    ? 'Escolha quais vínculos institucionais aparecem no seu perfil público ou encerre vínculos ativos.'
                    : 'Choose which affiliations appear publicly or end active memberships.'}
                </p>
              </div>
              <Badge tone="green" mono>
                {profile.memberships.length}
              </Badge>
            </div>

            {profile.memberships.length === 0 ? (
              <p className="em-list-meta" style={{ margin: 0 }}>
                {isPt
                  ? 'Você não possui vínculo institucional formal no momento. Vínculos exigem aprovação de um administrador institucional ou convite.'
                  : 'You have no formal institutional affiliations at this time.'}
              </p>
            ) : (
              <div className="em-stack-sm">
                {profile.memberships.map((m) => (
                  <div
                    key={m.organizationId}
                    className="em-list-row"
                    style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          style={{
                            background: 'transparent',
                            border: 'none',
                            padding: 0,
                            fontWeight: 600,
                            fontSize: '0.95rem',
                            color: 'var(--em-text-primary)',
                            cursor: 'pointer',
                          }}
                          onClick={() =>
                            onNavigate?.(`/instituicao/${encodeURIComponent(m.organizationSlug)}`)
                          }
                        >
                          {m.organizationName}
                        </button>
                        <Badge tone="accent" mono>
                          {formatOrgRoleLabel(m.role, locale)}
                        </Badge>
                        <Badge tone={m.isPublic ? 'green' : 'neutral'}>
                          {m.isPublic
                            ? isPt
                              ? 'Vínculo público'
                              : 'Public'
                            : isPt
                              ? 'Vínculo privado'
                              : 'Private'}
                        </Badge>
                      </div>
                      <div className="em-list-meta em-mono">/instituicao/{m.organizationSlug}</div>
                    </div>

                    <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void handleToggleMembershipPublic(m)}
                      >
                        {m.isPublic
                          ? isPt
                            ? 'Ocultar vínculo'
                            : 'Hide affiliation'
                          : isPt
                            ? 'Tornar público'
                            : 'Make public'}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setPendingLeaveOrg(m)}
                      >
                        <LogOut size={13} />
                        {isPt ? 'Encerrar' : 'Leave'}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}

      <ConfirmDialog
        open={pendingLeaveOrg !== null}
        title={isPt ? 'Encerrar vínculo institucional?' : 'Leave institution?'}
        description={
          isPt
            ? `Você deixará de fazer parte de ${pendingLeaveOrg?.organizationName ?? ''}. Para retornar depois, será necessário novo convite ou aprovação.`
            : `You will leave ${pendingLeaveOrg?.organizationName ?? ''}.`
        }
        confirmLabel={isPt ? 'Encerrar vínculo' : 'Leave institution'}
        cancelLabel={isPt ? 'Cancelar' : 'Cancel'}
        destructive
        busy={leavingOrg}
        onCancel={() => setPendingLeaveOrg(null)}
        onConfirm={() => void handleConfirmLeave()}
      />
    </div>
  );
}
