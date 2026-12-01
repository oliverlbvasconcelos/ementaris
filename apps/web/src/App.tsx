import { useCallback, useEffect, useState } from 'react';
import type {
  AcademicProgramItem,
  AuditLogItem,
  AuthSessionResponse,
  AuthUserSummary,
  CurriculumComponentItem,
  CurriculumVersionItem,
  DemoPersonaItem,
  DemoPersonaKey,
  Locale,
  MembershipRequestItem,
  OrganizationMemberItem,
  OrganizationSummary,
  Perspective,
  SessionInfo,
} from '@ementaris/types';
import { AuthView } from './components/AuthView';
import { OnboardingWizard } from './components/OnboardingWizard';
import { AppShell } from './components/layout/AppShell';
import { evaluateRouteAccess } from './components/layout/navigation';
import { AccessDeniedState } from './components/ui/StateViews';
import { ToastProvider, useToast } from './components/ui/ToastProvider';
import { useAppRoute, type AppRoute } from './hooks/useAppRoute';
import { ThemeProvider } from './hooks/useTheme';
import { CommunityEnginesPage } from './pages/CommunityEnginesPage';
import { CurationQueuePage } from './pages/CurationQueuePage';
import { CurationWorkbenchPage } from './pages/CurationWorkbenchPage';
import { DraftsPage } from './pages/DraftsPage';
import { EditorialEngineDetailPage } from './pages/EditorialEngineDetailPage';
import { EditorialEngineWizardPage } from './pages/EditorialEngineWizardPage';
import { EditorialStudioPage } from './pages/EditorialStudioPage';
import { ExplorePage } from './pages/ExplorePage';
import { FeedPage } from './pages/FeedPage';
import { LandingPage } from './pages/LandingPage';
import { LegalPage } from './pages/LegalPage';
import { ManagementAuditPage } from './pages/ManagementAuditPage';
import { MyClassesPage } from './pages/MyClassesPage';
import { ProfilePage } from './pages/ProfilePage';
import { PublicInstitutionProfilePage } from './pages/PublicInstitutionProfilePage';
import { PublicPersonalProfilePage } from './pages/PublicPersonalProfilePage';
import { SettingsPage } from './pages/SettingsPage';
import { StudyUnitPage } from './pages/StudyUnitPage';
import {
  academicApi,
  authApi,
  demoApi,
  organizationsApi,
  setUnauthorizedHandler,
} from './services/api';

function getInitialLocale(): Locale {
  const stored = localStorage.getItem('ementaris.locale');
  return stored === 'en' ? 'en' : 'pt';
}

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AppContent />
      </ToastProvider>
    </ThemeProvider>
  );
}

function AppContent() {
  const { route, unitId, engineId, profileSlug, institutionSlug, search, isUnknown, navigate } = useAppRoute();
  const toast = useToast();
  const [locale, setLocale] = useState<Locale>(getInitialLocale);
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [authViewMode, setAuthViewMode] = useState<'login' | 'register' | 'forgot' | 'verify' | null>(
    () => {
      if (route === '/auth/login') return 'login';
      if (route === '/auth/register') return 'register';
      if (route === '/auth/forgot' || route === '/auth/redefinir-senha') return 'forgot';
      if (route === '/auth/verificar-email') return 'verify';
      return null;
    },
  );
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUserSummary | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [focusDraftId, setFocusDraftId] = useState<string | null>(null);
  const [pendingRedirect, setPendingRedirect] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return sessionStorage.getItem('ementaris.pendingRedirect');
  });

  // Organizations & Academic Structure (loaded when authenticated)
  const [myOrgs, setMyOrgs] = useState<OrganizationSummary[]>([]);
  const [directory, setDirectory] = useState<OrganizationSummary[]>([]);
  const [activeOrgId, setActiveOrgId] = useState<string>('');
  const [members, setMembers] = useState<OrganizationMemberItem[]>([]);
  const [requests, setRequests] = useState<MembershipRequestItem[]>([]);
  const [programs, setPrograms] = useState<AcademicProgramItem[]>([]);
  const [activeProgramId, setActiveProgramId] = useState<string>('');
  const [curricula, setCurricula] = useState<CurriculumVersionItem[]>([]);
  const [activeCurriculumId, setActiveCurriculumId] = useState<string>('');
  const [components, setComponents] = useState<CurriculumComponentItem[]>([]);
  const [orgAuditLogs, setOrgAuditLogs] = useState<AuditLogItem[]>([]);
  const [demoBusy, setDemoBusy] = useState(false);
  const [demoPersonas, setDemoPersonas] = useState<DemoPersonaItem[]>([]);
  const [feedSearch, setFeedSearch] = useState('');

  const isPt = locale === 'pt';
  const activeOrg = myOrgs.find((o) => o.id === activeOrgId) ?? null;
  const orgRole = activeOrg?.myRole ?? null;
  const isAdmin = orgRole === 'ADMIN';
  const isRealHubAdmin = Boolean(
    currentUser?.isHubAdmin && (!currentUser.isDemo || currentUser.demoPersonaKey === 'demo_admin_hub'),
  );
  const canCreateClass =
    orgRole === 'ADMIN' ||
    orgRole === 'FACULTY' ||
    myOrgs.some((o) => o.myRole === 'ADMIN' || o.myRole === 'FACULTY') ||
    currentUser?.perspective === 'FACULTY' ||
    currentUser?.perspective === 'ADMIN' ||
    isRealHubAdmin;
  const canModerateClass =
    orgRole === 'ADMIN' ||
    orgRole === 'FACULTY' ||
    myOrgs.some((o) => o.myRole === 'ADMIN' || o.myRole === 'FACULTY') ||
    isRealHubAdmin;

  useEffect(() => {
    document.documentElement.lang = locale === 'pt' ? 'pt-BR' : 'en';
    localStorage.setItem('ementaris.locale', locale);
  }, [locale]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAuthToken(null);
      setCurrentUser(null);
      setSessionNotice(
        locale === 'pt'
          ? 'Sua sessão expirou ou foi revogada. Faça login novamente.'
          : 'Your session expired or was revoked. Please sign in again.',
      );
      setAuthViewMode('login');
      navigate('/auth/login', { replace: true });
    });
    return () => setUnauthorizedHandler(null);
  }, [locale, navigate]);

  useEffect(() => {
    localStorage.removeItem('ementaris.token');
    let cancelled = false;
    void authApi
      .getMe('cookie', { silent: true })
      .then((user) => {
        if (!cancelled) {
          setAuthToken('cookie');
          setCurrentUser(user);
          if (user.locale === 'pt' || user.locale === 'en') {
            setLocale(user.locale);
          }
        }
      })
      .catch(() => {
        // Visitor mode (unauthenticated)
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadOrganizations = useCallback(async () => {
    if (!authToken) {
      setMyOrgs([]);
      setDirectory([]);
      setActiveOrgId('');
      return;
    }
    try {
      const [mine, dir] = await Promise.all([
        organizationsApi.listMine(authToken),
        organizationsApi.listDirectory(authToken),
      ]);
      setMyOrgs(mine);
      setDirectory(dir);
      if (mine.length > 0 && !mine.some((m) => m.id === activeOrgId)) {
        setActiveOrgId(mine[0]!.id);
      } else if (mine.length === 0) {
        setActiveOrgId('');
      }
    } catch {
      // ignore on visitor/transient error
    }
  }, [authToken, activeOrgId]);

  const loadActiveOrgDetails = useCallback(async () => {
    if (!authToken || !activeOrgId) {
      setMembers([]);
      setRequests([]);
      setPrograms([]);
      setOrgAuditLogs([]);
      return;
    }
    try {
      const [memList, progList] = await Promise.all([
        organizationsApi.listMembers(authToken, activeOrgId),
        academicApi.listPrograms(authToken, activeOrgId),
      ]);
      setMembers(memList);
      setPrograms(progList);
      if (progList.length > 0 && !progList.some((p) => p.id === activeProgramId)) {
        setActiveProgramId(progList[0]!.id);
      } else if (progList.length === 0) {
        setActiveProgramId('');
        setCurricula([]);
        setComponents([]);
      }
      if (isAdmin) {
        const [reqList, logs] = await Promise.all([
          organizationsApi.listRequests(authToken, activeOrgId),
          academicApi.listAuditLogs(authToken, activeOrgId),
        ]);
        setRequests(reqList);
        setOrgAuditLogs(logs);
      } else {
        setRequests([]);
        setOrgAuditLogs([]);
      }
    } catch {
      // ignore
    }
  }, [authToken, activeOrgId, activeProgramId, isAdmin]);

  const loadCurricula = useCallback(async () => {
    if (!authToken || !activeOrgId || !activeProgramId) {
      setCurricula([]);
      return;
    }
    try {
      const list = await academicApi.listCurricula(authToken, activeOrgId, activeProgramId);
      setCurricula(list);
      if (list.length > 0 && !list.some((c) => c.id === activeCurriculumId)) {
        setActiveCurriculumId(list[0]!.id);
      } else if (list.length === 0) {
        setActiveCurriculumId('');
        setComponents([]);
      }
    } catch {
      // ignore
    }
  }, [authToken, activeOrgId, activeProgramId, activeCurriculumId]);

  const loadComponents = useCallback(async () => {
    if (!authToken || !activeOrgId || !activeCurriculumId) {
      setComponents([]);
      return;
    }
    try {
      const list = await academicApi.listComponents(authToken, activeOrgId, activeCurriculumId);
      setComponents(list);
    } catch {
      // ignore
    }
  }, [authToken, activeOrgId, activeCurriculumId]);

  const loadSessions = useCallback(async () => {
    if (!authToken) {
      setSessions([]);
      return;
    }
    try {
      const list = await authApi.listSessions(authToken);
      setSessions(list);
    } catch {
      // ignore
    }
  }, [authToken]);

  useEffect(() => {
    void loadOrganizations();
  }, [loadOrganizations]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  useEffect(() => {
    void loadActiveOrgDetails();
  }, [loadActiveOrgDetails]);

  useEffect(() => {
    void loadCurricula();
  }, [loadCurricula]);

  useEffect(() => {
    void loadComponents();
  }, [loadComponents]);

  function openAuth(mode: 'login' | 'register' | 'forgot', returnTo?: string) {
    if (returnTo && returnTo !== '/' && !returnTo.startsWith('/auth')) {
      setPendingRedirect(returnTo);
      sessionStorage.setItem('ementaris.pendingRedirect', returnTo);
    }
    setAuthViewMode(mode);
    navigate(mode === 'register' ? '/auth/register' : mode === 'forgot' ? '/auth/forgot' : '/auth/login');
  }

  function consumePendingRedirect(): string | null {
    const target = pendingRedirect ?? sessionStorage.getItem('ementaris.pendingRedirect');
    if (target) {
      setPendingRedirect(null);
      sessionStorage.removeItem('ementaris.pendingRedirect');
    }
    return target;
  }

  function handleAuthenticated(session: AuthSessionResponse) {
    setAuthToken('cookie');
    setCurrentUser(session.user);
    setSessionNotice(null);
    if (session.user.locale === 'pt' || session.user.locale === 'en') {
      setLocale(session.user.locale);
    }
    setAuthViewMode(null);
    if (session.user.onboardingCompleted) {
      const target = consumePendingRedirect();
      if (target) {
        navigate(target, { replace: true });
        return;
      }
      if (route.startsWith('/auth') || route === '/') {
        if (session.user.isHubAdmin) {
          navigate('/gestao/visao-geral', { replace: true });
        } else if (session.user.perspective === 'ADMIN') {
          navigate('/gestao/instituicao', { replace: true });
        } else {
          navigate('/feed', { replace: true });
        }
      }
    }
  }

  // Handle /auth/verificar-email?token=... even when the user is ALREADY logged in!
  useEffect(() => {
    if (route !== '/auth/verificar-email' || !currentUser) return;
    const token = new URLSearchParams(search).get('token')?.trim();
    if (!token) return;
    let cancelled = false;
    void authApi
      .verifyEmail(token)
      .then(async () => {
        if (cancelled) return;
        const refreshed = await authApi.getMe('cookie', { silent: true }).catch(() => null);
        if (!cancelled && refreshed) setCurrentUser(refreshed);
        toast.success(
          locale === 'pt'
            ? 'E-mail confirmado com sucesso!'
            : 'Email verified successfully!',
        );
        navigate('/perfil', { replace: true });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        toast.error(err instanceof Error ? err.message : 'Token de verificação inválido ou expirado.');
        navigate('/feed', { replace: true });
      });
    return () => {
      cancelled = true;
    };
  }, [route, search, currentUser, locale, navigate, toast]);

  function handleLogout() {
    if (authToken) {
      void authApi.logout(authToken).catch(() => undefined);
    }
    setAuthToken(null);
    setCurrentUser(null);
    setMyOrgs([]);
    setActiveOrgId('');
    navigate('/', { replace: true });
  }

  function handleToggleLocale() {
    const next: Locale = locale === 'pt' ? 'en' : 'pt';
    setLocale(next);
    if (authToken && currentUser) {
      void authApi
        .updatePreferences(authToken, next)
        .then((updated) => setCurrentUser(updated))
        .catch(() => undefined);
    }
  }

  useEffect(() => {
    if (!currentUser?.isDemo) return;
    if (demoPersonas.length > 0) return;
    let cancelled = false;
    void demoApi
      .listPersonas()
      .then((list) => {
        if (!cancelled) setDemoPersonas(list);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [currentUser?.isDemo, demoPersonas.length]);

  async function handleEnterDemo(personaKey: DemoPersonaKey = 'demo_estudante') {
    setDemoBusy(true);
    try {
      const session = await demoApi.enterDemo(personaKey);
      setAuthToken(session.token || 'cookie');
      setCurrentUser(session.user);
      setAuthViewMode(null);
      setSessionNotice(null);
      const list = await demoApi.listPersonas().catch(() => []);
      if (list.length > 0) setDemoPersonas(list);
      const targetRoute = session.activePersona?.summary?.defaultRoute || '/feed';
      navigate(targetRoute, { replace: true });
      toast.success(
        isPt
          ? `Modo Demonstração ativo como ${session.user.fullName}.`
          : `Demo Mode active as ${session.user.fullName}.`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao iniciar demonstração');
    } finally {
      setDemoBusy(false);
    }
  }

  async function handleSwitchDemoPersona(personaKey: DemoPersonaKey) {
    setDemoBusy(true);
    try {
      const session = await demoApi.switchPersona(authToken, personaKey);
      setAuthToken(session.token || 'cookie');
      setCurrentUser(session.user);
      setActiveOrgId('');
      setActiveProgramId('');
      setActiveCurriculumId('');

      // Cada perfil abre diretamente na sua tela de destaque
      const targetRoute = session.activePersona?.summary?.defaultRoute || '/feed';
      navigate(targetRoute, { replace: true });
      toast.success(
        isPt
          ? `Perfil alternado para ${session.activePersona?.shortLabel ?? session.user.fullName}.`
          : `Switched profile to ${session.activePersona?.shortLabel ?? session.user.fullName}.`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao alternar perfil demo');
    } finally {
      setDemoBusy(false);
    }
  }

  async function handleExitDemoToRegister() {
    setDemoBusy(true);
    try {
      await demoApi.exitDemo(authToken).catch(() => undefined);
    } finally {
      setAuthToken(null);
      setCurrentUser(null);
      setMyOrgs([]);
      setActiveOrgId('');
      setSessionNotice(null);
      setAuthViewMode('register');
      navigate('/auth/register', { replace: true });
      setDemoBusy(false);
    }
  }

  async function handleDemoSwitchPerspective(perspective: Perspective) {
    if (!authToken) return;
    setDemoBusy(true);
    try {
      const res = await demoApi.switchPerspective(authToken, perspective);
      setCurrentUser(res.user);
      await loadOrganizations();
      toast.success(`Perspectiva alterada para ${perspective}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro');
    } finally {
      setDemoBusy(false);
    }
  }

  async function handleDemoReset() {
    if (!authToken) return;
    setDemoBusy(true);
    try {
      await demoApi.resetSession(authToken);
      await loadOrganizations();
      toast.success('Sessão demo reiniciada.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro');
    } finally {
      setDemoBusy(false);
    }
  }

  // Auth views
  if (authViewMode && !currentUser) {
    return (
      <>
        {sessionNotice && (
          <div className="em-banner em-banner--error" role="alert" style={{ borderRadius: 0, justifyContent: 'center' }}>
            {sessionNotice}
          </div>
        )}
        <AuthView
          locale={locale}
          initialMode={authViewMode}
          demoBusy={demoBusy}
          onEnterDemo={() => void handleEnterDemo('demo_estudante')}
          onAuthenticated={handleAuthenticated}
          onBack={() => {
            setSessionNotice(null);
            setAuthViewMode(null);
            navigate('/');
          }}
        />
      </>
    );
  }

  // Onboarding wizard for newly registered users
  if (authToken && currentUser && !currentUser.onboardingCompleted) {
    return (
      <OnboardingWizard
        locale={locale}
        authToken={authToken}
        user={currentUser}
        onCompleted={(updated) => {
          setCurrentUser(updated);
          void loadOrganizations();
          const target = consumePendingRedirect();
          if (target) {
            navigate(target, { replace: true });
          } else if (updated.isHubAdmin) {
            navigate('/gestao/visao-geral', { replace: true });
          } else if (updated.perspective === 'ADMIN') {
            navigate('/gestao/instituicao', { replace: true });
          } else {
            navigate('/feed', { replace: true });
          }
        }}
      />
    );
  }

  // Public legal pages (/termos, /privacidade, /cookies)
  if (route === '/termos' || route === '/privacidade' || route === '/cookies') {
    const doc = route === '/termos' ? 'terms' : route === '/privacidade' ? 'privacy' : 'cookies';
    return (
      <LegalPage
        doc={doc}
        locale={locale}
        onSelectDoc={(nextDoc) =>
          navigate(
            nextDoc === 'terms'
              ? '/termos'
              : nextDoc === 'privacy'
                ? '/privacidade'
                : '/cookies',
          )
        }
        onBack={() => navigate(currentUser ? '/feed' : '/')}
      />
    );
  }

  // Root '/' renders the institutional Landing Page
  if (route === '/' && !isUnknown) {
    return (
      <LandingPage
        locale={locale}
        user={currentUser}
        demoBusy={demoBusy}
        onToggleLocale={handleToggleLocale}
        onOpenFeed={() => navigate('/feed')}
        onEnterDemo={() => void handleEnterDemo('demo_estudante')}
        onOpenAuth={(mode) => openAuth(mode)}
        onOpenLegal={(doc) =>
          navigate(doc === 'terms' ? '/termos' : doc === 'privacy' ? '/privacidade' : '/cookies')
        }
      />
    );
  }

  const effectiveRoute: AppRoute = route.startsWith('/auth') ? '/feed' : route;
  const access = evaluateRouteAccess(effectiveRoute, { user: currentUser, activeOrg, orgRole });
  const searchParams = new URLSearchParams(search);
  const inviteCodeParam = searchParams.get('codigo') ?? '';
  const classIdParam = searchParams.get('turma') ?? undefined;

  function handleOpenUnit(unitCodeOrId: string, classId?: string) {
    const base = `/unidade/${encodeURIComponent(unitCodeOrId)}`;
    navigate(classId ? `${base}?turma=${encodeURIComponent(classId)}` : base);
  }

  function renderMainContent() {
    if (isUnknown) {
      return (
        <AccessDeniedState
          title={isPt ? 'Página não encontrada' : 'Page not found'}
          description={
            isPt
              ? 'O endereço solicitado não corresponde a uma das 7 páginas oficiais da Plataforma Ementaris.'
              : 'The requested URL does not match a valid page.'
          }
          actionLabel={isPt ? 'Ir para o Feed Editorial' : 'Go to Editorial Feed'}
          onAction={() => navigate('/feed', { replace: true })}
        />
      );
    }

    if (!access.allowed) {
      if (access.reason === 'auth_required') {
        return (
          <AccessDeniedState
            title={isPt ? 'Faça login para acessar esta área' : 'Sign in required'}
            description={
              isPt
                ? 'Visitantes podem navegar livremente pelo Feed Editorial, Rascunhos, Explorar Catálogo, Comunidade e Auditoria Pública. Para acessar Minhas Turmas ou o Estúdio Editorial, entre com sua conta.'
                : 'Sign in to access private areas like My Classes or the Editorial Studio.'
            }
            actionLabel={isPt ? 'Entrar na Conta' : 'Sign in'}
            onAction={() =>
              openAuth(
                'login',
                typeof window !== 'undefined'
                  ? `${window.location.pathname}${window.location.search}`
                  : undefined,
              )
            }
            secondaryLabel={isPt ? 'Voltar ao Feed' : 'Back to Feed'}
            onSecondary={() => navigate('/feed')}
          />
        );
      }

      return (
        <AccessDeniedState
          title={isPt ? 'Acesso restrito ao perfil' : 'Restricted to authorized roles'}
          description={
            isPt
              ? 'Minhas Turmas está disponível para perfis com jornada Estudante, Docente ou Administradores.'
              : 'My Classes is available for Student, Faculty, or Admin profiles.'
          }
          actionLabel={isPt ? 'Voltar ao Feed Editorial' : 'Back to Editorial Feed'}
          onAction={() => navigate('/feed')}
        />
      );
    }

    switch (effectiveRoute) {
      case '/feed':
        return (
          <FeedPage
            locale={locale}
            authToken={authToken}
            user={currentUser}
            programs={programs}
            components={components}
            searchQuery={feedSearch}
            onRequireAuth={() => openAuth('login')}
            onOpenUnit={(code) => handleOpenUnit(code)}
            onUserUpdated={(updated) => setCurrentUser(updated)}
            onNavigate={(path) => navigate(path)}
          />
        );

      case '/unidade':
        return unitId ? (
          <StudyUnitPage
            unitId={unitId}
            classId={classIdParam}
            canModerateClass={canModerateClass}
            locale={locale}
            authToken={authToken}
            user={currentUser}
            onBackToFeed={() => navigate('/feed')}
            onRequireAuth={() => openAuth('login')}
            onOpenCuration={(id) => {
              navigate(`/curadoria/${encodeURIComponent(id)}`);
            }}
            onNavigate={(path) => navigate(path)}
          />
        ) : null;

      case '/rascunhos':
        return (
          <DraftsPage
            locale={locale}
            authToken={authToken}
            user={currentUser}
            activeOrgRole={orgRole}
            onOpenUnit={(code) => handleOpenUnit(code)}
            onOpenCurationUnit={(id) => {
              navigate(`/curadoria/${encodeURIComponent(id)}`);
            }}
          />
        );

      case '/explorar':
        return (
          <ExplorePage
            locale={locale}
            onGoToClasses={() => navigate('/turmas')}
            onNavigate={(path) => navigate(path)}
          />
        );

      case '/comunidade':
        return (
          <CommunityEnginesPage
            locale={locale}
            authToken={authToken}
            user={currentUser}
            onRequireAuth={() => openAuth('login')}
            onImportedToStudio={() => navigate('/estudio-editorial')}
            onNavigate={(path) => navigate(path)}
          />
        );

      case '/turmas':
      case '/turmas/entrar':
        return authToken && currentUser ? (
          <MyClassesPage
            locale={locale}
            authToken={authToken}
            user={currentUser}
            activeOrgId={activeOrgId}
            myOrgs={myOrgs}
            canCreateClass={canCreateClass}
            components={components}
            initialInviteCode={inviteCodeParam}
            onOpenUnit={(code, clsId) => handleOpenUnit(code, clsId)}
            onRefreshOrganizations={loadOrganizations}
            onOpenOrganizations={() =>
              navigate(currentUser.perspective === 'ADMIN' ? '/gestao/instituicao' : '/gestao')
            }
          />
        ) : null;

      case '/estudio-editorial/curadoria':
        return authToken && currentUser ? (
          <CurationQueuePage
            locale={locale}
            authToken={authToken}
            user={currentUser}
            onOpenUnit={(code) => handleOpenUnit(code)}
            onOpenCurate={(id) => navigate(`/curadoria/${encodeURIComponent(id)}`)}
            onBackToStudio={() => navigate('/estudio-editorial')}
          />
        ) : null;

      case '/curadoria':
        return authToken && currentUser && unitId ? (
          <CurationWorkbenchPage
            unitId={unitId}
            locale={locale}
            authToken={authToken}
            user={currentUser}
            onBackToQueue={() => navigate('/estudio-editorial/curadoria')}
            onApproved={(code) => handleOpenUnit(code)}
          />
        ) : null;

      case '/estudio-editorial':
      case '/estudio-editorial/creditos':
      case '/estudio-editorial/candidatar':
        return authToken && currentUser ? (
          <EditorialStudioPage
            locale={locale}
            authToken={authToken}
            user={currentUser}
            activeOrgId={activeOrgId}
            activeOrgRole={orgRole}
            initialFocusDraftId={focusDraftId}
            initialTab={
              effectiveRoute === '/estudio-editorial/creditos'
                ? 'credits'
                : effectiveRoute === '/estudio-editorial/candidatar'
                  ? 'apply'
                  : 'engines'
            }
            onOpenNewEngineWizard={() => navigate('/estudio-editorial/motores/novo')}
            onOpenEngineDetail={(id) => navigate(`/estudio-editorial/motores/${encodeURIComponent(id)}`)}
          />
        ) : null;

      case '/estudio-editorial/motores/novo':
        return authToken && currentUser ? (
          <EditorialEngineWizardPage
            locale={locale}
            authToken={authToken}
            user={currentUser}
            activeOrgId={activeOrgId}
            activeOrgRole={orgRole}
            programs={programs}
            components={components}
            onCancel={() => navigate('/estudio-editorial')}
            onCreated={(id) => navigate(`/estudio-editorial/motores/${encodeURIComponent(id)}`)}
          />
        ) : null;

      case '/estudio-editorial/motores':
        return authToken && currentUser && engineId ? (
          <EditorialEngineDetailPage
            locale={locale}
            authToken={authToken}
            engineId={engineId}
            onBack={() => navigate('/estudio-editorial')}
            onOpenUnit={(id) => handleOpenUnit(id)}
            onOpenDrafts={() => navigate('/rascunhos')}
          />
        ) : null;

      case '/gestao':
      case '/gestao/visao-geral':
      case '/gestao/motores':
      case '/gestao/curadoria':
      case '/gestao/catalogo':
      case '/gestao/usuarios':
      case '/gestao/federacao':
      case '/gestao/infraestrutura':
      case '/gestao/instituicao':
      case '/gestao/cursos':
      case '/gestao/ppc':
      case '/gestao/governanca-academica':
        return (
          <ManagementAuditPage
            route={effectiveRoute}
            onNavigate={(next) => navigate(next)}
            locale={locale}
            authToken={authToken}
            user={currentUser}
            myOrgs={myOrgs}
            directory={directory}
            activeOrg={activeOrg}
            members={members}
            requests={requests}
            programs={programs}
            activeProgramId={activeProgramId}
            onSelectProgram={setActiveProgramId}
            curricula={curricula}
            activeCurriculumId={activeCurriculumId}
            onSelectCurriculum={setActiveCurriculumId}
            components={components}
            orgAuditLogs={orgAuditLogs}
            onSelectOrg={(id) => {
              setActiveOrgId(id);
              setActiveProgramId('');
              setActiveCurriculumId('');
              setComponents([]);
            }}
            onRefreshOrganizations={loadOrganizations}
            onRefreshOrgDetails={loadActiveOrgDetails}
            onRefreshCurricula={loadCurricula}
            onRefreshComponents={loadComponents}
          />
        );

      case '/perfil':
        return authToken && currentUser ? (
          <ProfilePage
            locale={locale}
            authToken={authToken}
            user={currentUser}
            myOrgs={myOrgs}
            onUserUpdated={(updated) => setCurrentUser(updated)}
            onOrganizationsChanged={loadOrganizations}
            onNavigate={(path) => navigate(path)}
          />
        ) : null;

      case '/perfil-publico':
        return profileSlug ? (
          <PublicPersonalProfilePage
            slug={profileSlug}
            locale={locale}
            authToken={authToken}
            initialPreviewAsVisitor={searchParams.get('preview') === 'visitor'}
            onNavigate={(path, opts) => navigate(path, opts)}
            onOpenUnit={(code) => handleOpenUnit(code)}
          />
        ) : null;

      case '/instituicao':
        return institutionSlug ? (
          <PublicInstitutionProfilePage
            slug={institutionSlug}
            locale={locale}
            authToken={authToken}
            onNavigate={(path, opts) => navigate(path, opts)}
            onOpenUnit={(code) => handleOpenUnit(code)}
          />
        ) : null;

      case '/configuracoes':
        return authToken && currentUser ? (
          <SettingsPage
            locale={locale}
            authToken={authToken}
            user={currentUser}
            sessions={sessions}
            isInstanceAdmin={Boolean(currentUser.isHubAdmin)}
            onLocaleChange={setLocale}
            onUserUpdated={(updated) => setCurrentUser(updated)}
            onRefreshSessions={loadSessions}
            onNavigate={(path) => navigate(path)}
          />
        ) : null;

      default:
        return null;
    }
  }

  return (
    <AppShell
      route={effectiveRoute}
      onNavigate={(next) => navigate(next)}
      locale={locale}
      onToggleLocale={handleToggleLocale}
      user={currentUser}
      myOrgs={myOrgs}
      activeOrgId={activeOrgId}
      onSelectOrg={(id) => {
        setActiveOrgId(id);
        setActiveProgramId('');
        setActiveCurriculumId('');
        setComponents([]);
      }}
      onLogout={handleLogout}
      onOpenAuth={(mode) => openAuth(mode)}
      demoBusy={demoBusy}
      demoPersonas={demoPersonas}
      onEnterDemo={() => void handleEnterDemo('demo_estudante')}
      onDemoSwitchPersona={(key) => void handleSwitchDemoPersona(key)}
      onDemoExitToRegister={() => void handleExitDemoToRegister()}
      onDemoSwitchPerspective={(p) => void handleDemoSwitchPerspective(p)}
      onDemoReset={() => void handleDemoReset()}
      feedSearch={feedSearch}
      onFeedSearchChange={setFeedSearch}
    >
      {renderMainContent()}
    </AppShell>
  );
}
