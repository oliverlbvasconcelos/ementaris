import { useCallback, useEffect, useState } from 'react';

export type AppRoute =
  | '/'
  | '/feed'
  | '/unidade'
  | '/rascunhos'
  | '/explorar'
  | '/comunidade'
  | '/turmas'
  | '/turmas/entrar'
  | '/estudio-editorial'
  | '/estudio-editorial/motores/novo'
  | '/estudio-editorial/motores'
  | '/estudio-editorial/curadoria'
  | '/estudio-editorial/creditos'
  | '/estudio-editorial/candidatar'
  | '/curadoria'
  | '/gestao'
  | '/gestao/visao-geral'
  | '/gestao/motores'
  | '/gestao/curadoria'
  | '/gestao/catalogo'
  | '/gestao/usuarios'
  | '/gestao/federacao'
  | '/gestao/infraestrutura'
  | '/gestao/instituicao'
  | '/gestao/cursos'
  | '/gestao/ppc'
  | '/gestao/governanca-academica'
  | '/perfil'
  | '/perfil-publico'
  | '/instituicao'
  | '/configuracoes'
  | '/termos'
  | '/privacidade'
  | '/cookies'
  | '/auth/login'
  | '/auth/register'
  | '/auth/forgot'
  | '/auth/redefinir-senha'
  | '/auth/verificar-email';

const KNOWN_ROUTES = new Set<string>([
  '/',
  '/feed',
  '/rascunhos',
  '/explorar',
  '/comunidade',
  '/turmas',
  '/turmas/entrar',
  '/estudio-editorial',
  '/estudio-editorial/motores/novo',
  '/estudio-editorial/curadoria',
  '/estudio-editorial/creditos',
  '/estudio-editorial/candidatar',
  '/gestao',
  '/gestao/visao-geral',
  '/gestao/motores',
  '/gestao/curadoria',
  '/gestao/catalogo',
  '/gestao/usuarios',
  '/gestao/federacao',
  '/gestao/infraestrutura',
  '/gestao/instituicao',
  '/gestao/cursos',
  '/gestao/ppc',
  '/gestao/governanca-academica',
  '/perfil',
  '/configuracoes',
  '/termos',
  '/privacidade',
  '/cookies',
  '/auth/login',
  '/auth/register',
  '/auth/forgot',
  '/auth/redefinir-senha',
  '/auth/verificar-email',
]);

const LEGACY_REDIRECTS: Record<string, AppRoute> = {
  '/app': '/feed',
  '/app/community': '/comunidade',
  '/app/classes': '/turmas',
  '/app/sources': '/explorar',
  '/app/organizations': '/gestao',
  '/app/academic': '/gestao',
  '/app/documents': '/gestao',
  '/app/knowledge': '/estudio-editorial',
  '/app/profile': '/perfil',
  '/app/settings': '/configuracoes',
  '/app/personal': '/feed',
  '/app/learning': '/feed',
  '/app/translations': '/feed',
  '/admin': '/gestao/visao-geral',
  '/login': '/auth/login',
  '/cadastro': '/auth/register',
};

const NONE = { unitId: null, engineId: null, profileSlug: null, institutionSlug: null } as const;

export function normalizePathname(rawPath: string): {
  route: AppRoute;
  unitId: string | null;
  engineId: string | null;
  profileSlug: string | null;
  institutionSlug: string | null;
  isUnknown: boolean;
} {
  const cleaned = rawPath.replace(/\/+$/, '') || '/';
  if (cleaned === '/verificar-certificado' || cleaned.startsWith('/verificar-certificado/')) {
    return { route: '/gestao', ...NONE, isUnknown: false };
  }
  if (cleaned === '/estudio-editorial/motores/novo') {
    return { route: '/estudio-editorial/motores/novo', ...NONE, isUnknown: false };
  }
  if (cleaned.startsWith('/estudio-editorial/motores/')) {
    const id = decodeURIComponent(cleaned.slice('/estudio-editorial/motores/'.length)).trim();
    if (id.length > 0 && !id.includes('/')) {
      return { route: '/estudio-editorial/motores', ...NONE, engineId: id, isUnknown: false };
    }
  }
  if (cleaned.startsWith('/curadoria/')) {
    const id = decodeURIComponent(cleaned.slice('/curadoria/'.length)).trim();
    if (id.length > 0 && !id.includes('/')) {
      return { route: '/curadoria', ...NONE, unitId: id, isUnknown: false };
    }
  }
  if (cleaned.startsWith('/rascunhos/') && cleaned.endsWith('/curar')) {
    const id = decodeURIComponent(cleaned.slice('/rascunhos/'.length, cleaned.length - '/curar'.length)).trim();
    if (id.length > 0 && !id.includes('/')) {
      return { route: '/curadoria', ...NONE, unitId: id, isUnknown: false };
    }
  }
  if (cleaned.startsWith('/unidade/')) {
    const slug = decodeURIComponent(cleaned.slice('/unidade/'.length)).trim();
    if (slug.length > 0 && !slug.includes('/')) {
      return { route: '/unidade', ...NONE, unitId: slug, isUnknown: false };
    }
  }
  if (cleaned.startsWith('/perfil/')) {
    const slug = decodeURIComponent(cleaned.slice('/perfil/'.length)).trim();
    if (slug.length > 0 && !slug.includes('/')) {
      return { route: '/perfil-publico', unitId: null, engineId: null, profileSlug: slug, institutionSlug: null, isUnknown: false };
    }
  }
  if (cleaned.startsWith('/instituicao/')) {
    const slug = decodeURIComponent(cleaned.slice('/instituicao/'.length)).trim();
    if (slug.length > 0 && !slug.includes('/')) {
      return { route: '/instituicao', unitId: null, engineId: null, profileSlug: null, institutionSlug: slug, isUnknown: false };
    }
  }
  if (KNOWN_ROUTES.has(cleaned)) {
    return { route: cleaned as AppRoute, ...NONE, isUnknown: false };
  }
  if (cleaned in LEGACY_REDIRECTS) {
    return { route: LEGACY_REDIRECTS[cleaned]!, ...NONE, isUnknown: false };
  }
  return { route: '/', ...NONE, isUnknown: cleaned !== '/' };
}

export function useAppRoute() {
  const [state, setState] = useState<{
    route: AppRoute;
    unitId: string | null;
    engineId: string | null;
    profileSlug: string | null;
    institutionSlug: string | null;
    rawPath: string;
    search: string;
    isUnknown: boolean;
  }>(() => {
    const path = typeof window !== 'undefined' ? window.location.pathname : '/';
    const search = typeof window !== 'undefined' ? window.location.search : '';
    const parsed = normalizePathname(path);
    return { ...parsed, rawPath: path, search };
  });

  useEffect(() => {
    const onPopState = () => {
      const path = window.location.pathname;
      const search = window.location.search;
      const parsed = normalizePathname(path);
      setState({ ...parsed, rawPath: path, search });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((next: AppRoute | string, options?: { replace?: boolean }) => {
    const [pathnamePart, queryPart] = next.split('?');
    const parsed = normalizePathname(pathnamePart || '/');
    const canonicalPath =
      parsed.route === '/unidade' && parsed.unitId
        ? `/unidade/${encodeURIComponent(parsed.unitId)}`
        : parsed.route === '/estudio-editorial/motores' && parsed.engineId
          ? `/estudio-editorial/motores/${encodeURIComponent(parsed.engineId)}`
          : parsed.route === '/perfil-publico' && parsed.profileSlug
            ? `/perfil/${encodeURIComponent(parsed.profileSlug)}`
            : parsed.route === '/instituicao' && parsed.institutionSlug
              ? `/instituicao/${encodeURIComponent(parsed.institutionSlug)}`
              : parsed.route;
    const fullUrl = queryPart ? `${canonicalPath}?${queryPart}` : canonicalPath;
    const search = queryPart ? `?${queryPart}` : '';

    if (typeof window !== 'undefined') {
      if (window.location.pathname + window.location.search !== fullUrl) {
        if (options?.replace) {
          window.history.replaceState({}, '', fullUrl);
        } else {
          window.history.pushState({}, '', fullUrl);
        }
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    setState({
      route: parsed.route,
      unitId: parsed.unitId,
      engineId: parsed.engineId,
      profileSlug: parsed.profileSlug,
      institutionSlug: parsed.institutionSlug,
      rawPath: canonicalPath,
      search,
      isUnknown: false,
    });
  }, []);

  return {
    route: state.route,
    unitId: state.unitId,
    engineId: state.engineId,
    profileSlug: state.profileSlug,
    institutionSlug: state.institutionSlug,
    rawPath: state.rawPath,
    search: state.search,
    isUnknown: state.isUnknown,
    navigate,
  };
}
