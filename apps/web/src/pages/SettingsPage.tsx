import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Eye,
  Globe,
  KeyRound,
  Lock,
  Mail,
  Monitor,
  Moon,
  Palette,
  Save,
  Shield,
  Sun,
  User,
} from 'lucide-react';
import type {
  AuthUserSummary,
  Locale,
  MyEditableProfileResponse,
  SessionInfo,
} from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { InstanceMailSettingsSection } from '../components/InstanceMailSettingsSection';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState } from '../components/ui/StateViews';
import { useToast } from '../components/ui/ToastProvider';
import { useTheme, type ThemePreference } from '../hooks/useTheme';
import { authApi, profilesApi } from '../services/api';

type SettingsSection =
  | 'account'
  | 'privacy'
  | 'preferences'
  | 'security'
  | 'instance_mail';

interface SettingsPageProps {
  locale: Locale;
  authToken: string;
  user: AuthUserSummary;
  sessions: SessionInfo[];
  isInstanceAdmin?: boolean;
  onLocaleChange: (next: Locale) => void;
  onUserUpdated: (updated: AuthUserSummary) => void;
  onRefreshSessions: () => Promise<void>;
  onNavigate?: (path: string) => void;
}

export function SettingsPage({
  locale,
  authToken,
  user,
  sessions,
  isInstanceAdmin = false,
  onLocaleChange,
  onUserUpdated,
  onRefreshSessions,
  onNavigate,
}: SettingsPageProps) {
  const isPt = locale === 'pt';
  const toast = useToast();
  const { preference, resolved, setPreference } = useTheme();

  const [section, setSection] = useState<SettingsSection>('account');
  const [savingLocale, setSavingLocale] = useState(false);

  // Privacy state
  const [profileData, setProfileData] = useState<MyEditableProfileResponse | null>(null);
  const [savingPrivacy, setSavingPrivacy] = useState(false);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Sessions revocation state
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [pendingRevoke, setPendingRevoke] = useState<SessionInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    void profilesApi
      .getMe(authToken)
      .then((data) => {
        if (!cancelled) setProfileData(data);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [authToken]);

  async function handleSaveLocale(next: Locale) {
    setSavingLocale(true);
    try {
      const updated = await authApi.updatePreferences(authToken, next);
      onLocaleChange(next);
      onUserUpdated(updated);
      toast.success(
        next === 'pt'
          ? 'Idioma salvo na sua conta: Português (PT-BR).'
          : 'Account language saved: English (EN).',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error');
    } finally {
      setSavingLocale(false);
    }
  }

  async function handleSavePrivacy(e: FormEvent) {
    e.preventDefault();
    if (!profileData) return;
    setSavingPrivacy(true);
    try {
      const updated = await profilesApi.updateMe(authToken, {
        ...profileData.visibility,
      });
      setProfileData(updated);
      toast.success(
        isPt
          ? 'Configurações de privacidade aplicadas ao perfil público e ao Explorar.'
          : 'Privacy settings applied to your public profile and Explore.',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar privacidade.');
    } finally {
      setSavingPrivacy(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPasswordError(null);
    if (newPassword.length < 8) {
      setPasswordError(
        isPt
          ? 'A nova senha deve ter pelo menos 8 caracteres.'
          : 'New password must be at least 8 characters.',
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError(
        isPt ? 'A confirmação da nova senha não confere.' : 'Password confirmation does not match.',
      );
      return;
    }

    setChangingPassword(true);
    try {
      await authApi.changePassword(authToken, { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      await onRefreshSessions();
      toast.success(
        isPt
          ? 'Senha alterada com sucesso. Outras sessões foram revogadas.'
          : 'Password changed successfully. Other sessions have been revoked.',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao alterar senha.';
      setPasswordError(msg);
      toast.error(msg);
    } finally {
      setChangingPassword(false);
    }
  }

  async function handleConfirmRevoke() {
    if (!pendingRevoke) return;
    setRevokingId(pendingRevoke.id);
    try {
      await authApi.revokeSession(authToken, pendingRevoke.id);
      setPendingRevoke(null);
      await onRefreshSessions();
      toast.success(isPt ? 'Sessão revogada.' : 'Session revoked.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error');
    } finally {
      setRevokingId(null);
    }
  }

  const tabs: Array<{ id: SettingsSection; pt: string; en: string; Icon: typeof User }> = [
    { id: 'account', pt: 'Conta', en: 'Account', Icon: User },
    { id: 'privacy', pt: 'Perfil Público & Privacidade', en: 'Public Profile & Privacy', Icon: Eye },
    { id: 'preferences', pt: 'Preferências', en: 'Preferences', Icon: Palette },
    { id: 'security', pt: 'Segurança', en: 'Security', Icon: Shield },
    ...(isInstanceAdmin
      ? [
          {
            id: 'instance_mail' as SettingsSection,
            pt: 'E-mail Transacional',
            en: 'Transactional Email',
            Icon: Mail,
          },
        ]
      : []),
  ];

  const publicSlug = profileData?.username || user.username || '';

  return (
    <div className="em-stack-lg">
      <PageHeader
        eyebrow={isPt ? 'CONTA, PRIVACIDADE & SEGURANÇA' : 'ACCOUNT, PRIVACY & SECURITY'}
        title={isPt ? 'Configurações da Conta' : 'Account Settings'}
        description={
          isPt
            ? 'Gerencie os dados da sua conta, controle o que aparece publicamente, ajuste preferências reais e proteja suas sessões.'
            : 'Manage your account details, control public visibility, update preferences, and secure your sessions.'
        }
      />

      <div className="em-tabs" role="tablist" aria-label={isPt ? 'Seções de configurações' : 'Settings sections'}>
        {tabs.map(({ id, pt, en, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={section === id}
            className={`em-tab ${section === id ? 'em-tab--active' : ''}`}
            onClick={() => setSection(id)}
          >
            <Icon size={15} />
            {isPt ? pt : en}
          </button>
        ))}
      </div>

      {/* 1. CONTA */}
      {section === 'account' && (
        <div className="em-stack-md">
          <Card padding="lg">
            <div className="em-section-head">
              <div>
                <h2 className="em-section-heading">
                  <User size={17} />
                  {isPt ? 'Identidade da Conta' : 'Account Identity'}
                </h2>
                <p className="em-section-sub">
                  {isPt
                    ? 'Informações principais vinculadas à sua autenticação.'
                    : 'Core details tied to your authentication.'}
                </p>
              </div>
              {onNavigate && (
                <Button size="sm" variant="secondary" onClick={() => onNavigate('/perfil')}>
                  {isPt ? 'Editar perfil público' : 'Edit public profile'}
                </Button>
              )}
            </div>

            <div className="em-stack-sm">
              <div className="em-grid-2">
                <div>
                  <div className="em-field-label" style={{ marginBottom: '0.3rem' }}>
                    {isPt ? 'Nome público' : 'Public name'}
                  </div>
                  <div className="em-readonly-field">{user.fullName}</div>
                </div>
                <div>
                  <div className="em-field-label" style={{ marginBottom: '0.3rem' }}>
                    {isPt ? 'Identificador público' : 'Public handle'}
                  </div>
                  <div className="em-readonly-field em-mono">
                    {publicSlug ? `@${publicSlug}` : '—'}
                  </div>
                </div>
              </div>

              <div>
                <div className="em-field-label" style={{ marginBottom: '0.3rem' }}>
                  <span>E-mail</span>
                  <Badge tone="neutral">
                    <Lock size={10} />
                    {isPt ? 'Privado' : 'Private'}
                  </Badge>
                </div>
                <div className="em-readonly-field">
                  <span>{user.email}</span>
                  <Badge tone={user.emailVerified ? 'ok' : 'warn'}>
                    {user.emailVerified
                      ? isPt
                        ? 'Verificado'
                        : 'Verified'
                      : isPt
                        ? 'Não verificado'
                        : 'Unverified'}
                  </Badge>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', paddingTop: '0.4rem', fontSize: '0.84rem' }}>
                <a href="/termos" target="_blank" rel="noopener noreferrer">
                  {isPt ? 'Termos de Uso' : 'Terms of Use'}
                </a>
                <a href="/privacidade" target="_blank" rel="noopener noreferrer">
                  {isPt ? 'Política de Privacidade' : 'Privacy Policy'}
                </a>
                <a href="/cookies" target="_blank" rel="noopener noreferrer">
                  {isPt ? 'Política de Cookies' : 'Cookie Policy'}
                </a>
              </div>
            </div>
          </Card>

          <Card padding="lg">
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
              <AlertCircle size={18} color="var(--em-text-muted)" style={{ marginTop: '0.15rem', flexShrink: 0 }} />
              <div className="em-stack-xs">
                <h3 style={{ margin: 0, fontSize: '1rem' }}>
                  {isPt ? 'Desativação ou exclusão de conta' : 'Account deactivation or deletion'}
                </h3>
                <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--em-text-secondary)', lineHeight: 1.6 }}>
                  {isPt
                    ? 'A exclusão definitiva de contas envolve verificação de vínculos de administração institucional, autoria de motores editoriais e retenção de logs de auditoria acadêmica (LGPD). Para ocultar imediatamente seus dados públicos, desative a visibilidade pública na aba Privacidade.'
                    : 'Permanent account deletion requires checking institutional admin locks and academic audit retention policies. To immediately hide your public profile, disable public visibility in the Privacy tab.'}
                </p>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* 2. PERFIL PÚBLICO & PRIVACIDADE */}
      {section === 'privacy' && (
        <Card padding="lg">
          <div className="em-section-head">
            <div>
              <h2 className="em-section-heading">
                <Eye size={17} />
                {isPt ? 'Visibilidade do Perfil Público' : 'Public Profile Visibility'}
              </h2>
              <p className="em-section-sub">
                {isPt
                  ? 'Controle o que visitantes e o Explorar podem ver. E-mail, senha, sessões e IDs internos nunca são expostos.'
                  : 'Control what visitors and Explore can see. Email, credentials, sessions, and internal IDs are never exposed.'}
              </p>
            </div>
            {publicSlug && onNavigate && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => onNavigate(`/perfil/${encodeURIComponent(publicSlug)}?preview=visitor`)}
              >
                <Eye size={14} />
                {isPt ? 'Ver como visitante' : 'Preview as visitor'}
              </Button>
            )}
          </div>

          {!profileData ? (
            <p style={{ margin: 0, color: 'var(--em-text-muted)' }}>
              {isPt ? 'Carregando configurações de privacidade...' : 'Loading privacy settings...'}
            </p>
          ) : (
            <form onSubmit={(e) => void handleSavePrivacy(e)} className="em-stack-md">
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontWeight: 600, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={profileData.visibility.isPublic}
                  onChange={(e) =>
                    setProfileData((prev) =>
                      prev
                        ? { ...prev, visibility: { ...prev.visibility, isPublic: e.target.checked } }
                        : prev,
                    )
                  }
                />
                <span>
                  {isPt
                    ? 'Perfil pessoal público ativo (visível para visitantes e no Explorar)'
                    : 'Public personal profile enabled'}
                </span>
              </label>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                  gap: '0.55rem',
                  padding: '0.9rem',
                  borderRadius: '8px',
                  background: 'var(--em-bg-subtle)',
                  opacity: profileData.visibility.isPublic ? 1 : 0.6,
                }}
              >
                {(
                  [
                    ['showBio', isPt ? 'Exibir título e biografia' : 'Show headline & bio'],
                    ['showInstitution', isPt ? 'Exibir instituição e curso/área' : 'Show institution & field'],
                    ['showInterests', isPt ? 'Exibir áreas de interesse' : 'Show interests'],
                    ['showSocialLinks', isPt ? 'Exibir links acadêmicos e site' : 'Show academic links'],
                    ['showMemberships', isPt ? 'Exibir vínculos institucionais públicos' : 'Show public affiliations'],
                    ['showContributions', isPt ? 'Exibir motores e unidades públicas' : 'Show engines & units'],
                  ] as const
                ).map(([key, labelText]) => (
                  <label
                    key={key}
                    style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.86rem', cursor: 'pointer' }}
                  >
                    <input
                      type="checkbox"
                      disabled={!profileData.visibility.isPublic}
                      checked={profileData.visibility[key]}
                      onChange={(e) =>
                        setProfileData((prev) =>
                          prev
                            ? {
                                ...prev,
                                visibility: { ...prev.visibility, [key]: e.target.checked },
                              }
                            : prev,
                        )
                      }
                    />
                    <span>{labelText}</span>
                  </label>
                ))}
              </div>

              <div>
                <Button type="submit" variant="primary" size="sm" disabled={savingPrivacy}>
                  <Save size={14} />
                  {savingPrivacy
                    ? isPt
                      ? 'Salvando...'
                      : 'Saving...'
                    : isPt
                      ? 'Salvar privacidade'
                      : 'Save privacy'}
                </Button>
              </div>
            </form>
          )}
        </Card>
      )}

      {/* 3. PREFERÊNCIAS (Tema + Idioma) */}
      {section === 'preferences' && (
        <div className="em-stack-md">
          <Card padding="lg">
            <div className="em-section-head">
              <div>
                <h2 className="em-section-heading">
                  <Palette size={17} />
                  {isPt ? 'Tema da Interface' : 'Interface Theme'}
                </h2>
                <p className="em-section-sub">
                  {isPt
                    ? `Preferência salva neste navegador. Tema ativo: ${resolved === 'dark' ? 'Escuro' : 'Claro'}.`
                    : `Saved in this browser. Active theme: ${resolved === 'dark' ? 'Dark' : 'Light'}.`}
                </p>
              </div>
              <Badge tone="neutral" mono>
                {preference.toUpperCase()}
              </Badge>
            </div>

            <div className="em-grid-3">
              {(
                [
                  { id: 'light' as ThemePreference, pt: 'Claro', en: 'Light', Icon: Sun },
                  { id: 'dark' as ThemePreference, pt: 'Escuro', en: 'Dark', Icon: Moon },
                  { id: 'system' as ThemePreference, pt: 'Seguir sistema', en: 'System', Icon: Monitor },
                ] as const
              ).map(({ id, pt, en, Icon }) => (
                <button
                  key={id}
                  type="button"
                  className={`em-list-row em-list-row--interactive ${
                    preference === id ? 'em-list-row--selected' : ''
                  }`}
                  style={{ alignItems: 'center', justifyContent: 'space-between' }}
                  onClick={() => setPreference(id)}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', fontWeight: 500 }}>
                    <Icon size={16} />
                    {isPt ? pt : en}
                  </span>
                  {preference === id && <Badge tone="accent">{isPt ? 'Ativo' : 'Active'}</Badge>}
                </button>
              ))}
            </div>
          </Card>

          <Card padding="lg">
            <div className="em-section-head">
              <div>
                <h2 className="em-section-heading">
                  <Globe size={17} />
                  {isPt ? 'Idioma da Conta' : 'Account Language'}
                </h2>
                <p className="em-section-sub">
                  {isPt
                    ? `Persistido no backend para ${user.email}.`
                    : `Persisted on the backend for ${user.email}.`}
                </p>
              </div>
              <Badge tone="ok" mono>
                {user.locale.toUpperCase()}
              </Badge>
            </div>

            <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
              <Button
                type="button"
                variant={locale === 'pt' ? 'primary' : 'secondary'}
                disabled={savingLocale}
                onClick={() => void handleSaveLocale('pt')}
              >
                Português (PT-BR)
              </Button>
              <Button
                type="button"
                variant={locale === 'en' ? 'primary' : 'secondary'}
                disabled={savingLocale}
                onClick={() => void handleSaveLocale('en')}
              >
                English (EN)
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* 4. SEGURANÇA (Alteração de senha + Sessões) */}
      {section === 'security' && (
        <div className="em-stack-md">
          <Card padding="lg">
            <div className="em-section-head">
              <div>
                <h2 className="em-section-heading">
                  <KeyRound size={17} />
                  {isPt ? 'Alterar Senha' : 'Change Password'}
                </h2>
                <p className="em-section-sub">
                  {isPt
                    ? 'Exige confirmação da senha atual e revoga automaticamente outras sessões abertas.'
                    : 'Requires your current password and automatically revokes other open sessions.'}
                </p>
              </div>
            </div>

            {passwordError && (
              <div className="em-banner em-banner--error" role="alert" style={{ marginBottom: '0.85rem' }}>
                {passwordError}
              </div>
            )}

            <form onSubmit={(e) => void handleChangePassword(e)} className="em-form" style={{ maxWidth: '460px' }}>
              <label className="em-field">
                <span className="em-field-label">{isPt ? 'Senha atual' : 'Current password'} *</span>
                <input
                  type="password"
                  className="em-input"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </label>

              <label className="em-field">
                <span className="em-field-label">
                  {isPt ? 'Nova senha (mín. 8 caracteres)' : 'New password (min. 8 chars)'} *
                </span>
                <input
                  type="password"
                  className="em-input"
                  required
                  minLength={8}
                  maxLength={128}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </label>

              <label className="em-field">
                <span className="em-field-label">{isPt ? 'Confirmar nova senha' : 'Confirm new password'} *</span>
                <input
                  type="password"
                  className="em-input"
                  required
                  minLength={8}
                  maxLength={128}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </label>

              <div>
                <Button type="submit" variant="primary" size="sm" disabled={changingPassword}>
                  <KeyRound size={14} />
                  {changingPassword
                    ? isPt
                      ? 'Atualizando...'
                      : 'Updating...'
                    : isPt
                      ? 'Alterar senha'
                      : 'Change password'}
                </Button>
              </div>
            </form>
          </Card>

          <Card padding="lg">
            <div className="em-section-head">
              <div>
                <h2 className="em-section-heading">
                  <Shield size={17} />
                  {isPt ? 'Sessões Ativas e Revogação' : 'Active Sessions & Revocation'}
                </h2>
                <p className="em-section-sub">
                  {isPt
                    ? 'Gerencie sessões autenticadas via cookie HttpOnly e revogue acessos anteriores.'
                    : 'Manage authenticated HttpOnly cookie sessions and revoke previous access.'}
                </p>
              </div>
              <Badge tone="neutral" mono>
                {sessions.length}
              </Badge>
            </div>

            {sessions.length === 0 ? (
              <EmptyState title={isPt ? 'Nenhuma sessão registrada' : 'No sessions recorded'} />
            ) : (
              <div className="em-stack-sm">
                {sessions.map((s) => (
                  <div key={s.id} className="em-list-row">
                    <div>
                      <p className="em-list-title">
                        {s.isCurrent
                          ? isPt
                            ? 'Sessão atual'
                            : 'Current session'
                          : isPt
                            ? 'Outra sessão'
                            : 'Other session'}
                      </p>
                      <p className="em-list-meta em-mono">
                        {s.revokedAt
                          ? isPt
                            ? 'Revogada'
                            : 'Revoked'
                          : `${isPt ? 'Expira em' : 'Expires'} ${new Date(s.expiresAt).toLocaleDateString(
                              isPt ? 'pt-BR' : 'en-US',
                            )}`}
                        {s.ipAddress ? ` · ${s.ipAddress}` : ''}
                      </p>
                    </div>

                    {s.isCurrent ? (
                      <Badge tone="ok">{isPt ? 'Atual' : 'Current'}</Badge>
                    ) : !s.revokedAt ? (
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={revokingId === s.id}
                        onClick={() => setPendingRevoke(s)}
                      >
                        {isPt ? 'Revogar' : 'Revoke'}
                      </Button>
                    ) : (
                      <Badge tone="neutral">{isPt ? 'Revogada' : 'Revoked'}</Badge>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* 5. E-MAIL TRANSACIONAL (Instance Admin) */}
      {section === 'instance_mail' && isInstanceAdmin && (
        <InstanceMailSettingsSection
          locale={locale}
          authToken={authToken}
          adminEmail={user.email}
        />
      )}

      <ConfirmDialog
        open={pendingRevoke !== null}
        title={isPt ? 'Revogar sessão?' : 'Revoke session?'}
        description={
          isPt
            ? 'O dispositivo que utiliza esta sessão será desconectado imediatamente.'
            : 'The device using this session will be signed out immediately.'
        }
        confirmLabel={isPt ? 'Revogar sessão' : 'Revoke session'}
        cancelLabel={isPt ? 'Cancelar' : 'Cancel'}
        destructive
        busy={revokingId !== null}
        onCancel={() => setPendingRevoke(null)}
        onConfirm={() => void handleConfirmRevoke()}
      />
    </div>
  );
}
