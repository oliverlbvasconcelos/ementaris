import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Award,
  Building2,
  ChevronDown,
  ExternalLink,
  FlaskConical,
  Globe,
  LogIn,
  LogOut,
  Menu,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  AuthUserSummary,
  DemoPersonaItem,
  DemoPersonaKey,
  Locale,
  OrganizationSummary,
  Perspective,
} from '@ementaris/types';
import { Badge, Button } from '@ementaris/ui';
import type { AppRoute } from '../../hooks/useAppRoute';
import { useTheme } from '../../hooks/useTheme';
import { resolveMediaUrl } from '../../services/api';
import { DemoModeBanner, DemoWorkspaceInfoBlock } from '../DemoModeBanner';
import { PolarisMark } from '../EditorialDiagrams';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import {
  formatOrgRoleLabel,
  formatPerspectiveLabel,
  getRouteTitle,
  getUserInitials,
  NAV_GROUPS,
} from './navigation';

const SIDEBAR_STORAGE_KEY = 'ementaris.sidebarCollapsed';

function readInitialCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

interface AppShellProps {
  route: AppRoute;
  onNavigate: (route: AppRoute | string) => void;
  locale: Locale;
  onToggleLocale: () => void;
  user: AuthUserSummary | null;
  myOrgs: OrganizationSummary[];
  activeOrgId: string;
  onSelectOrg: (orgId: string) => void;
  onLogout: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  demoBusy?: boolean;
  demoPersonas?: DemoPersonaItem[];
  onEnterDemo?: () => void;
  onDemoSwitchPersona?: (personaKey: DemoPersonaKey) => void;
  onDemoExitToRegister?: () => void;
  onDemoSwitchPerspective?: (perspective: Perspective) => void;
  onDemoReset?: () => void;
  feedSearch?: string;
  onFeedSearchChange?: (q: string) => void;
  children: ReactNode;
}

export function AppShell({
  route,
  onNavigate,
  locale,
  onToggleLocale,
  user,
  myOrgs,
  activeOrgId,
  onSelectOrg,
  onLogout,
  onOpenAuth,
  demoBusy = false,
  demoPersonas = [],
  onEnterDemo,
  onDemoSwitchPersona,
  onDemoExitToRegister,
  onDemoSwitchPerspective,
  onDemoReset,
  feedSearch = '',
  onFeedSearchChange,
  children,
}: AppShellProps) {
  const isPt = locale === 'pt';
  const { preference, setPreference } = useTheme();

  const [collapsed, setCollapsed] = useState<boolean>(readInitialCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [confirmDemoReset, setConfirmDemoReset] = useState(false);
  const [showDemoInfoCards, setShowDemoInfoCards] = useState(true);

  const showVolunteerSidebarCard =
    Boolean(user) &&
    !user?.isHubAdmin &&
    user?.collaboratorStatus !== 'APPROVED' &&
    user?.demoPersonaKey !== 'demo_colaborador';

  const profileRef = useRef<HTMLDivElement | null>(null);
  const themeRef = useRef<HTMLDivElement | null>(null);

  const activeOrg = myOrgs.find((o) => o.id === activeOrgId) ?? null;
  const navCtx = { user, activeOrg, orgRole: activeOrg?.myRole ?? null };
  const visibleGroups = NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((item) => item.isVisible(navCtx)),
  })).filter((g) => g.items.length > 0);

  const sectionTitle = getRouteTitle(route, locale);
  const initials = user ? getUserInitials(user.fullName) : 'V';

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
    } catch {
      // ignore storage errors
    }
  }, [collapsed]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
      if (themeRef.current && !themeRef.current.contains(e.target as Node)) {
        setThemeMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProfileMenuOpen(false);
        setThemeMenuOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  function handleNavClick(target: AppRoute | string) {
    onNavigate(target);
    setMobileOpen(false);
    setProfileMenuOpen(false);
  }

  const themeIcon =
    preference === 'light' ? (
      <Sun size={15} />
    ) : preference === 'dark' ? (
      <Moon size={15} />
    ) : (
      <Monitor size={15} />
    );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', width: '100%' }}>
      {user?.isDemo && onDemoSwitchPersona && onDemoExitToRegister && (
        <DemoModeBanner
          user={user}
          locale={locale}
          personas={demoPersonas}
          busy={demoBusy}
          showInfoCards={showDemoInfoCards}
          onToggleInfoCards={() => setShowDemoInfoCards((v) => !v)}
          onSwitchPersona={onDemoSwitchPersona}
          onExitToRegister={onDemoExitToRegister}
        />
      )}
      <div className={`em-shell ${collapsed ? 'em-shell--collapsed' : ''}`} style={{ flex: 1 }}>
      {mobileOpen && (
        <div
          className="em-sidebar-backdrop"
          aria-hidden="true"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`em-sidebar ${mobileOpen ? 'em-sidebar--mobile-open' : ''}`}
        aria-label={isPt ? 'Navegação principal' : 'Primary navigation'}
      >
        <div className="em-sidebar-head">
          <button
            type="button"
            className="em-sidebar-brand"
            onClick={() => handleNavClick('/')}
            title="Ementaris — Página Inicial"
          >
            <PolarisMark size={26} />
            {!collapsed && <span className="em-sidebar-wordmark">Ementaris</span>}
          </button>

          <button
            type="button"
            className="em-sidebar-close-mobile"
            onClick={() => setMobileOpen(false)}
            aria-label={isPt ? 'Fechar navegação' : 'Close navigation'}
          >
            <X size={18} />
          </button>
        </div>

        <nav className="em-sidebar-nav">
          {visibleGroups.map((group) => (
            <div key={group.id} className="em-sidebar-group">
              {!collapsed && (
                <div className="em-sidebar-group-label">
                  {isPt ? group.ptTitle : group.enTitle}
                </div>
              )}
              <ul className="em-sidebar-list">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    route === item.route ||
                    (item.route !== '/estudio-editorial' && route.startsWith(`${item.route}/`)) ||
                    (item.route === '/turmas' && route === '/turmas/entrar');
                  const label = isPt ? item.ptLabel : item.enLabel;
                  return (
                    <li key={item.route}>
                      <button
                        type="button"
                        className={`em-sidebar-item ${active ? 'em-sidebar-item--active' : ''}`}
                        onClick={() => handleNavClick(item.route)}
                        aria-current={active ? 'page' : undefined}
                        title={collapsed ? label : undefined}
                        aria-label={collapsed ? label : undefined}
                      >
                        <Icon size={19} className="em-sidebar-item-icon" aria-hidden="true" />
                        {!collapsed && <span className="em-sidebar-item-label">{label}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="em-sidebar-footer">
          {!collapsed && showVolunteerSidebarCard && (
            <div
              style={{
                background: 'rgba(185, 95, 66, 0.16)',
                border: '1px solid rgba(185, 95, 66, 0.45)',
                borderRadius: '8px',
                padding: '0.72rem 0.78rem',
                marginBottom: '0.45rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.42rem',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  color: '#FAF9F6',
                }}
              >
                <Award size={15} style={{ color: '#F5C451', flexShrink: 0 }} aria-hidden="true" />
                <span>{isPt ? 'Seja Colaborador Voluntário' : 'Become a Volunteer Curator'}</span>
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: '0.74rem',
                  lineHeight: 1.4,
                  color: 'rgba(250, 249, 246, 0.86)',
                }}
              >
                {isPt
                  ? 'Revise rascunhos de IA, ganhe crédito nominal e acumule 30 min por unidade aprovada.'
                  : 'Review AI drafts, earn nominal credit and 30 min per approved unit.'}
              </p>
              <button
                type="button"
                onClick={() => handleNavClick('/estudio-editorial/candidatar')}
                style={{
                  width: '100%',
                  background: '#B95F42',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '5px',
                  padding: '0.4rem 0.6rem',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {isPt ? 'Quero me candidatar' : 'Apply as Collaborator'}
              </button>
            </div>
          )}

          <button
            type="button"
            className="em-sidebar-collapse-btn"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-expanded={!collapsed}
            aria-label={
              collapsed
                ? isPt
                  ? 'Expandir barra lateral'
                  : 'Expand sidebar'
                : isPt
                  ? 'Recolher barra lateral'
                  : 'Collapse sidebar'
            }
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
            {!collapsed && <span>{isPt ? 'Recolher menu' : 'Collapse menu'}</span>}
          </button>
        </div>
      </aside>

      <div className="em-shell-body">
        <header className="em-topbar">
          <div className="em-topbar-left">
            <button
              type="button"
              className="em-topbar-mobile-trigger"
              onClick={() => setMobileOpen(true)}
              aria-label={isPt ? 'Abrir navegação' : 'Open navigation'}
            >
              <Menu size={18} />
            </button>

            <span className="em-topbar-section">{sectionTitle}</span>

            {route === '/feed' && onFeedSearchChange && (
              <div style={{ position: 'relative', minWidth: '180px', maxWidth: '520px', flex: '0 1 420px' }}>
                <Search
                  size={16}
                  style={{
                    position: 'absolute',
                    left: '0.85rem',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--em-text-muted)',
                    pointerEvents: 'none',
                  }}
                />
                <input
                  type="search"
                  className="em-input"
                  style={{
                    paddingLeft: '2.4rem',
                    paddingRight: '0.9rem',
                    width: '100%',
                    height: '38px',
                    fontSize: '0.92rem',
                  }}
                  placeholder={isPt ? 'Buscar manchetes, tema ou código da unidade...' : 'Search headlines, topic, or unit code...'}
                  value={feedSearch}
                  onChange={(e) => onFeedSearchChange(e.target.value)}
                  aria-label={isPt ? 'Buscar manchetes ou código' : 'Search headlines or code'}
                />
              </div>
            )}

            {user?.isHubAdmin && (
              <button
                type="button"
                className="em-topbar-org-pill"
                style={{
                  cursor: 'pointer',
                  background: 'var(--em-accent-soft, rgba(42,89,75,0.15))',
                  border: '1px solid var(--em-accent)',
                  color: 'var(--em-accent-text, #2A594B)',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  padding: '0.25rem 0.6rem',
                  borderRadius: '6px',
                  fontSize: '0.78rem',
                }}
                onClick={() => handleNavClick('/gestao/visao-geral')}
                title={isPt ? 'Ir para o Painel Superadmin' : 'Go to Superadmin Dashboard'}
              >
                <ShieldCheck size={13} aria-hidden="true" />
                <span>Superadmin Hub Central</span>
              </button>
            )}

            {!user?.isHubAdmin && (user?.perspective === 'ADMIN' || activeOrg?.myRole === 'ADMIN') && (
              <button
                type="button"
                className="em-topbar-org-pill"
                style={{
                  cursor: 'pointer',
                  background: 'rgba(2, 132, 199, 0.12)',
                  border: '1px solid rgba(2, 132, 199, 0.35)',
                  color: '#38bdf8',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  padding: '0.25rem 0.6rem',
                  borderRadius: '6px',
                  fontSize: '0.78rem',
                }}
                onClick={() => handleNavClick('/gestao/instituicao')}
                title={isPt ? 'Ir para Gestão Universitária' : 'Go to University Dashboard'}
              >
                <Building2 size={13} aria-hidden="true" />
                <span>{isPt ? 'Admin de Universidade' : 'University Admin'}</span>
              </button>
            )}

            {activeOrg && (
              <button
                type="button"
                className="em-topbar-org-pill"
                style={{ cursor: 'pointer', background: 'transparent' }}
                onClick={() => handleNavClick(`/instituicao/${encodeURIComponent(activeOrg.slug)}`)}
                title={isPt ? 'Abrir perfil institucional' : 'Open institutional profile'}
              >
                <Building2 size={13} aria-hidden="true" />
                <span className="em-topbar-org-name">{activeOrg.name}</span>
                <span className="em-topbar-org-role">
                  {formatOrgRoleLabel(activeOrg.myRole, locale)}
                </span>
              </button>
            )}
          </div>

          <div className="em-topbar-right">
            {!user?.isDemo && onEnterDemo && (
              <button
                type="button"
                disabled={demoBusy}
                onClick={onEnterDemo}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.38rem',
                  background: '#B95F42',
                  color: '#FFFFFF',
                  border: '1px solid #9A4B32',
                  borderRadius: '6px',
                  padding: '0.35rem 0.78rem',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: demoBusy ? 'wait' : 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                <FlaskConical size={13} aria-hidden="true" />
                {demoBusy
                  ? isPt
                    ? 'Ativando...'
                    : 'Activating...'
                  : isPt
                    ? 'Ativar Modo Demonstração'
                    : 'Activate Demo Mode'}
              </button>
            )}

            {myOrgs.length > 1 && (
              <select
                aria-label={isPt ? 'Organização ativa' : 'Active organization'}
                className="em-topbar-select"
                value={activeOrgId}
                onChange={(e) => onSelectOrg(e.target.value)}
              >
                {myOrgs.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name} ({formatOrgRoleLabel(org.myRole, locale)})
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              className="em-topbar-btn"
              onClick={onToggleLocale}
              aria-label={isPt ? 'Alternar idioma' : 'Switch language'}
            >
              <Globe size={15} />
              <span>{locale.toUpperCase()}</span>
            </button>

            <div className="em-dropdown" ref={themeRef}>
              <button
                type="button"
                className="em-topbar-btn"
                onClick={() => {
                  setThemeMenuOpen((o) => !o);
                  setProfileMenuOpen(false);
                }}
                aria-haspopup="menu"
                aria-expanded={themeMenuOpen}
                aria-label={isPt ? 'Tema da interface' : 'Interface theme'}
              >
                {themeIcon}
              </button>

              {themeMenuOpen && (
                <div className="em-dropdown-menu" role="menu">
                  <div className="em-dropdown-header">{isPt ? 'Tema' : 'Theme'}</div>
                  {(
                    [
                      { id: 'light', pt: 'Claro', en: 'Light', Icon: Sun },
                      { id: 'dark', pt: 'Escuro', en: 'Dark', Icon: Moon },
                      { id: 'system', pt: 'Seguir sistema', en: 'System', Icon: Monitor },
                    ] as const
                  ).map(({ id, pt, en, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={preference === id}
                      className={`em-dropdown-item ${preference === id ? 'em-dropdown-item--active' : ''}`}
                      onClick={() => {
                        setPreference(id);
                        setThemeMenuOpen(false);
                      }}
                    >
                      <Icon size={14} />
                      <span>{isPt ? pt : en}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {user ? (
              <div className="em-dropdown" ref={profileRef}>
                <button
                  type="button"
                  className="em-profile-trigger"
                  onClick={() => {
                    setProfileMenuOpen((o) => !o);
                    setThemeMenuOpen(false);
                  }}
                  aria-haspopup="menu"
                  aria-expanded={profileMenuOpen}
                  aria-label={isPt ? 'Menu da conta' : 'Account menu'}
                >
                  <span
                    className="em-avatar"
                    aria-hidden="true"
                    style={{ overflow: 'hidden' }}
                  >
                    {user.avatarUrl ? (
                      <img
                        src={resolveMediaUrl(user.avatarUrl)!}
                        alt=""
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      initials
                    )}
                  </span>
                  <span className="em-profile-trigger-name">{user.fullName}</span>
                  <ChevronDown size={14} aria-hidden="true" />
                </button>

                {profileMenuOpen && (
                  <div className="em-dropdown-menu em-dropdown-menu--profile" role="menu">
                    <div className="em-profile-menu-summary">
                      <div className="em-profile-menu-name">{user.fullName}</div>
                      <div className="em-profile-menu-email">{user.email}</div>
                      <div className="em-profile-menu-badges">
                        <Badge tone="green">
                          {user.isHubAdmin
                            ? isPt
                              ? 'Admin do Hub Central'
                              : 'Hub Central Admin'
                            : formatPerspectiveLabel(user.perspective, locale)}
                        </Badge>
                        {user.collaboratorStatus === 'APPROVED' && (
                          <Badge tone="accent" mono>
                            {isPt ? 'Colaborador' : 'Collaborator'}
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div className="em-dropdown-divider" />

                    {user.isHubAdmin && (
                      <button
                        type="button"
                        role="menuitem"
                        className="em-dropdown-item"
                        style={{ color: 'var(--em-accent)', fontWeight: 600 }}
                        onClick={() => handleNavClick('/gestao/visao-geral')}
                      >
                        <ShieldCheck size={15} />
                        <span>{isPt ? 'Painel Superadmin' : 'Superadmin Dashboard'}</span>
                      </button>
                    )}

                    {!user.isHubAdmin && (user.perspective === 'ADMIN' || activeOrg?.myRole === 'ADMIN') && (
                      <button
                        type="button"
                        role="menuitem"
                        className="em-dropdown-item"
                        style={{ color: '#0B2E59', fontWeight: 600 }}
                        onClick={() => handleNavClick('/gestao/instituicao')}
                      >
                        <Building2 size={15} />
                        <span>{isPt ? 'Gestão da Universidade' : 'University Management'}</span>
                      </button>
                    )}

                    {user.username && (
                      <button
                        type="button"
                        role="menuitem"
                        className="em-dropdown-item"
                        onClick={() => handleNavClick(`/perfil/${encodeURIComponent(user.username!)}`)}
                      >
                        <ExternalLink size={15} />
                        <span>{isPt ? 'Meu perfil público' : 'My public profile'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      role="menuitem"
                      className="em-dropdown-item"
                      onClick={() => handleNavClick('/perfil')}
                    >
                      <User size={15} />
                      <span>{isPt ? 'Editar perfil' : 'Edit profile'}</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      className="em-dropdown-item"
                      onClick={() => handleNavClick('/configuracoes')}
                    >
                      <Settings size={15} />
                      <span>{isPt ? 'Configurações' : 'Settings'}</span>
                    </button>

                    <div className="em-dropdown-divider" />

                    <button
                      type="button"
                      role="menuitem"
                      className="em-dropdown-item em-dropdown-item--danger"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onLogout();
                      }}
                    >
                      <LogOut size={15} />
                      <span>{isPt ? 'Sair' : 'Sign out'}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Badge tone="neutral">{isPt ? 'Visitante' : 'Visitor'}</Badge>
                <Button size="sm" variant="secondary" onClick={() => onOpenAuth('login')}>
                  <LogIn size={14} />
                  {isPt ? 'Entrar' : 'Sign in'}
                </Button>
                <Button size="sm" variant="primary" onClick={() => onOpenAuth('register')}>
                  <UserPlus size={14} />
                  {isPt ? 'Criar conta' : 'Sign up'}
                </Button>
              </div>
            )}
          </div>
        </header>

        {user?.isDemo && !(onDemoSwitchPersona && onDemoExitToRegister) ? (
          <div className="em-demo-bar" role="region" aria-label="Demo session">
            <div className="em-demo-bar-inner">
              <div className="em-demo-bar-copy">
                <Badge tone="accent" mono>
                  {isPt ? 'DEMO ISOLADA' : 'ISOLATED DEMO'}
                </Badge>
                <span>
                  {isPt
                    ? 'Alterne de perspectiva para explorar cada perfil:'
                    : 'Switch perspective to inspect each profile:'}
                </span>
              </div>

              <div className="em-demo-bar-actions">
                {(['SELF_LEARNER', 'STUDENT', 'FACULTY', 'ADMIN'] as Perspective[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    disabled={demoBusy}
                    className={`em-demo-pill ${user.perspective === p ? 'em-demo-pill--active' : ''}`}
                    onClick={() => onDemoSwitchPerspective?.(p)}
                  >
                    {formatPerspectiveLabel(p, locale)}
                  </button>
                ))}

                {onDemoReset && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={demoBusy}
                    onClick={() => setConfirmDemoReset(true)}
                  >
                    <RotateCcw size={13} />
                    {isPt ? 'Reiniciar' : 'Reset'}
                  </Button>
                )}
              </div>
            </div>
          </div>
        ) : null}

        <main className="em-shell-main">
          <div className="em-shell-content">
            {user?.isDemo && (
              <DemoWorkspaceInfoBlock
                user={user}
                locale={locale}
                personas={demoPersonas}
                visible={showDemoInfoCards}
                onHide={() => setShowDemoInfoCards(false)}
              />
            )}
            {children}
          </div>
        </main>
      </div>

      <ConfirmDialog
        open={confirmDemoReset}
        title={isPt ? 'Reiniciar sessão de demonstração?' : 'Reset demonstration session?'}
        description={
          isPt
            ? 'Todas as alterações realizadas nesta sessão demo serão descartadas e o estado inicial será restaurado.'
            : 'All changes made in this demo session will be discarded and the initial state will be restored.'
        }
        confirmLabel={isPt ? 'Reiniciar demo' : 'Reset demo'}
        cancelLabel={isPt ? 'Cancelar' : 'Cancel'}
        destructive
        busy={demoBusy}
        onCancel={() => setConfirmDemoReset(false)}
        onConfirm={() => {
          setConfirmDemoReset(false);
          onDemoReset?.();
        }}
      />
      </div>
    </div>
  );
}
