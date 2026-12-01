import {
  Activity,
  Award,
  BookOpen,
  Building2,
  Compass,
  Cpu,
  Database,
  FileClock,
  Globe2,
  GraduationCap,
  Network,
  Newspaper,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  UserCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type {
  AuthUserSummary,
  Locale,
  OrganizationRole,
  OrganizationSummary,
} from '@ementaris/types';
import type { AppRoute } from '../../hooks/useAppRoute';

export interface NavContext {
  user: AuthUserSummary | null;
  activeOrg: OrganizationSummary | null;
  orgRole: OrganizationRole | null;
}

export interface NavItemDef {
  route: AppRoute;
  ptLabel: string;
  enLabel: string;
  icon: LucideIcon;
  isVisible: (ctx: NavContext) => boolean;
}

export interface NavGroupDef {
  id: string;
  ptTitle: string;
  enTitle: string;
  items: NavItemDef[];
}

export function canAccessClasses(ctx: NavContext): boolean {
  if (!ctx.user) return false;
  if (ctx.user.isHubAdmin) return true;
  if (
    ctx.user.perspective === 'STUDENT' ||
    ctx.user.perspective === 'FACULTY' ||
    ctx.user.perspective === 'ADMIN'
  ) {
    return true;
  }
  if (ctx.orgRole === 'STUDENT' || ctx.orgRole === 'FACULTY' || ctx.orgRole === 'ADMIN') {
    return true;
  }
  return false;
}

export function canAccessUniversityAdmin(ctx: NavContext): boolean {
  if (!ctx.user) return false;
  if (ctx.user.isHubAdmin) return false;
  if (ctx.user.perspective === 'ADMIN') return true;
  if (ctx.orgRole === 'ADMIN') return true;
  return false;
}

export const NAV_GROUPS: NavGroupDef[] = [
  {
    id: 'superadmin',
    ptTitle: 'Administração Hub Central',
    enTitle: 'Hub Central Administration',
    items: [
      {
        route: '/gestao/visao-geral',
        ptLabel: 'Painel Superadmin',
        enLabel: 'Superadmin Dashboard',
        icon: ShieldAlert,
        isVisible: ({ user }) => Boolean(user?.isHubAdmin),
      },
      {
        route: '/gestao/motores',
        ptLabel: 'Gestão de Motores',
        enLabel: 'Engines Management',
        icon: Cpu,
        isVisible: ({ user }) => Boolean(user?.isHubAdmin),
      },
      {
        route: '/gestao/curadoria',
        ptLabel: 'Curadoria & Homologação',
        enLabel: 'Curation & Approvals',
        icon: UserCheck,
        isVisible: ({ user }) => Boolean(user?.isHubAdmin),
      },
      {
        route: '/gestao/catalogo',
        ptLabel: 'Catálogo & MEC',
        enLabel: 'Catalog & e-MEC',
        icon: Database,
        isVisible: ({ user }) => Boolean(user?.isHubAdmin),
      },
      {
        route: '/gestao/usuarios',
        ptLabel: 'Usuários & Papéis',
        enLabel: 'Users & Roles',
        icon: Users,
        isVisible: ({ user }) => Boolean(user?.isHubAdmin),
      },
      {
        route: '/gestao/federacao',
        ptLabel: 'Rede & Federação',
        enLabel: 'Federation & Network',
        icon: Network,
        isVisible: ({ user }) => Boolean(user?.isHubAdmin),
      },
      {
        route: '/gestao/infraestrutura',
        ptLabel: 'Infraestrutura & IA',
        enLabel: 'Infrastructure & AI',
        icon: Server,
        isVisible: ({ user }) => Boolean(user?.isHubAdmin),
      },
    ],
  },
  {
    id: 'university_admin',
    ptTitle: 'Administração Universitária',
    enTitle: 'University Administration',
    items: [
      {
        route: '/gestao/instituicao',
        ptLabel: 'Perfil da Universidade',
        enLabel: 'University Profile',
        icon: Building2,
        isVisible: (ctx) => canAccessUniversityAdmin(ctx),
      },
      {
        route: '/gestao/cursos',
        ptLabel: 'Cursos & Matriz Curricular',
        enLabel: 'Courses & Curricula',
        icon: GraduationCap,
        isVisible: (ctx) => canAccessUniversityAdmin(ctx),
      },
      {
        route: '/gestao/ppc',
        ptLabel: 'Upload & Extração de PPCs',
        enLabel: 'PPC Upload & Extraction',
        icon: BookOpen,
        isVisible: (ctx) => canAccessUniversityAdmin(ctx),
      },
      {
        route: '/gestao/governanca-academica',
        ptLabel: 'Critérios MRAC, Motores & Unidades',
        enLabel: 'MRAC Criteria, Engines & Units',
        icon: Sliders,
        isVisible: (ctx) => canAccessUniversityAdmin(ctx),
      },
    ],
  },
  {
    id: 'editorial',
    ptTitle: 'Portal Editorial',
    enTitle: 'Editorial Portal',
    items: [
      {
        route: '/feed',
        ptLabel: 'Feed Editorial',
        enLabel: 'Editorial Feed',
        icon: Newspaper,
        isVisible: () => true,
      },
      {
        route: '/rascunhos',
        ptLabel: 'Rascunhos',
        enLabel: 'Drafts Queue',
        icon: FileClock,
        isVisible: () => true,
      },
      {
        route: '/explorar',
        ptLabel: 'Explorar Catálogo',
        enLabel: 'Explore Catalog',
        icon: Compass,
        isVisible: () => true,
      },
      {
        route: '/comunidade',
        ptLabel: 'Comunidade',
        enLabel: 'Community',
        icon: Globe2,
        isVisible: () => true,
      },
    ],
  },
  {
    id: 'workspace',
    ptTitle: 'Atuação & Governança',
    enTitle: 'Teaching & Governance',
    items: [
      {
        route: '/turmas',
        ptLabel: 'Minhas Turmas',
        enLabel: 'My Classes',
        icon: GraduationCap,
        isVisible: (ctx) => canAccessClasses(ctx),
      },
      {
        route: '/estudio-editorial',
        ptLabel: 'Estúdio Editorial',
        enLabel: 'Editorial Studio',
        icon: Sparkles,
        isVisible: ({ user }) => user !== null,
      },
      {
        route: '/estudio-editorial/curadoria',
        ptLabel: 'Fila de Curadoria',
        enLabel: 'Curation Queue',
        icon: UserCheck,
        isVisible: ({ user }) =>
          user !== null &&
          (Boolean(user.isHubAdmin) ||
            user.perspective === 'COLLABORATOR' ||
            user.demoPersonaKey === 'demo_colaborador'),
      },
      {
        route: '/estudio-editorial/creditos',
        ptLabel: 'Créditos & Horas',
        enLabel: 'Credits & Hours',
        icon: Award,
        isVisible: ({ user }) =>
          user !== null &&
          (Boolean(user.isHubAdmin) ||
            user.perspective === 'COLLABORATOR' ||
            user.demoPersonaKey === 'demo_colaborador'),
      },
    ],
  },
];

export interface RouteAccessResult {
  allowed: boolean;
  reason?: 'auth_required' | 'insufficient_role';
}

export function evaluateRouteAccess(route: AppRoute, ctx: NavContext): RouteAccessResult {
  if (
    route === '/' ||
    route === '/termos' ||
    route === '/privacidade' ||
    route === '/cookies'
  ) {
    return { allowed: true };
  }

  if (!ctx.user) {
    return { allowed: false, reason: 'auth_required' };
  }

  if (
    route === '/feed' ||
    route === '/unidade' ||
    route === '/rascunhos' ||
    route === '/explorar' ||
    route === '/comunidade' ||
    route === '/perfil-publico' ||
    route === '/instituicao'
  ) {
    return { allowed: true };
  }

  if (route === '/gestao') {
    if (canAccessUniversityAdmin(ctx) || (ctx.user.isHubAdmin && (!ctx.user.isDemo || ctx.user.demoPersonaKey === 'demo_admin_hub'))) {
      return { allowed: true };
    }
    return { allowed: false, reason: 'insufficient_role' };
  }

  if (
    route === '/gestao/instituicao' ||
    route === '/gestao/cursos' ||
    route === '/gestao/ppc' ||
    route === '/gestao/governanca-academica'
  ) {
    if (!ctx.user) {
      return { allowed: false, reason: 'auth_required' };
    }
    if (
      canAccessUniversityAdmin(ctx) ||
      (ctx.user.isHubAdmin && (!ctx.user.isDemo || ctx.user.demoPersonaKey === 'demo_admin_hub'))
    ) {
      return { allowed: true };
    }
    return { allowed: false, reason: 'insufficient_role' };
  }

  if (route.startsWith('/gestao/')) {
    if (!ctx.user) {
      return { allowed: false, reason: 'auth_required' };
    }
    if (ctx.user.isHubAdmin && (!ctx.user.isDemo || ctx.user.demoPersonaKey === 'demo_admin_hub')) {
      return { allowed: true };
    }
    return { allowed: false, reason: 'insufficient_role' };
  }

  if (!ctx.user) {
    return { allowed: false, reason: 'auth_required' };
  }

  if (route === '/turmas' || route === '/turmas/entrar') {
    if (canAccessClasses(ctx)) return { allowed: true };
    return { allowed: false, reason: 'insufficient_role' };
  }

  if (
    route === '/estudio-editorial/curadoria' ||
    route === '/estudio-editorial/creditos' ||
    route === '/curadoria'
  ) {
    if (!ctx.user) return { allowed: false, reason: 'auth_required' };
    if (ctx.user.isHubAdmin || ctx.user.collaboratorStatus === 'APPROVED') {
      return { allowed: true };
    }
    return { allowed: false, reason: 'insufficient_role' };
  }

  if (
    route === '/estudio-editorial' ||
    route === '/estudio-editorial/candidatar' ||
    route === '/estudio-editorial/motores/novo' ||
    route === '/estudio-editorial/motores' ||
    route === '/perfil' ||
    route === '/configuracoes'
  ) {
    return { allowed: true };
  }

  return { allowed: true };
}

export function getRouteTitle(route: AppRoute, locale: Locale): string {
  const isPt = locale === 'pt';
  if (route === '/unidade') return isPt ? 'Unidade de Estudo' : 'Study Unit';
  if (route === '/estudio-editorial/motores/novo')
    return isPt ? 'Novo Motor Editorial' : 'New Editorial Engine';
  if (route === '/estudio-editorial/motores')
    return isPt ? 'Observabilidade do Motor' : 'Engine Observability';
  if (route === '/estudio-editorial/curadoria')
    return isPt ? 'Fila de Curadoria' : 'Curation Queue';
  if (route === '/estudio-editorial/creditos')
    return isPt ? 'Créditos & Horas Complementares' : 'Credits & Hours';
  if (route === '/estudio-editorial/candidatar')
    return isPt ? 'Candidatar-se a Colaborador' : 'Apply as Collaborator';
  if (route === '/curadoria')
    return isPt ? 'Bancada de Curadoria' : 'Curation Workbench';
  if (route === '/perfil') return isPt ? 'Editar Perfil' : 'Edit Profile';
  if (route === '/perfil-publico') return isPt ? 'Perfil Público' : 'Public Profile';
  if (route === '/instituicao') return isPt ? 'Perfil Institucional' : 'Institutional Profile';
  if (route === '/configuracoes') return isPt ? 'Configurações' : 'Settings';
  if (route === '/termos') return isPt ? 'Termos de Uso' : 'Terms of Use';
  if (route === '/privacidade') return isPt ? 'Política de Privacidade' : 'Privacy Policy';
  if (route === '/cookies') return isPt ? 'Política de Cookies' : 'Cookie Policy';
  if (route === '/turmas/entrar') return isPt ? 'Entrar em Turma' : 'Join Class';
  if (route === '/gestao/visao-geral') return isPt ? 'Painel Superadmin — Visão Geral' : 'Superadmin — Overview';
  if (route === '/gestao/motores') return isPt ? 'Painel Superadmin — Gestão de Motores' : 'Superadmin — Engines';
  if (route === '/gestao/curadoria') return isPt ? 'Painel Superadmin — Curadoria & Homologação' : 'Superadmin — Curation';
  if (route === '/gestao/catalogo') return isPt ? 'Painel Superadmin — Catálogo e-MEC' : 'Superadmin — Catalog';
  if (route === '/gestao/usuarios') return isPt ? 'Painel Superadmin — Usuários & Permissões' : 'Superadmin — Users';
  if (route === '/gestao/federacao') return isPt ? 'Painel Superadmin — Rede & Federação' : 'Superadmin — Federation';
  if (route === '/gestao/infraestrutura') return isPt ? 'Painel Superadmin — Infraestrutura & IA' : 'Superadmin — Infrastructure';
  if (route.startsWith('/gestao/')) return isPt ? 'Painel Superadmin Hub Central' : 'Hub Central Superadmin Panel';

  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (item.route === route) {
        return isPt ? item.ptLabel : item.enLabel;
      }
    }
  }
  return isPt ? 'Feed Editorial' : 'Editorial Feed';
}

export function formatPerspectiveLabel(perspective: string, locale: Locale): string {
  const isPt = locale === 'pt';
  switch (perspective) {
    case 'SELF_LEARNER':
      return isPt ? 'Autodidata' : 'Self-Learner';
    case 'STUDENT':
      return isPt ? 'Estudante' : 'Student';
    case 'FACULTY':
      return isPt ? 'Docente' : 'Faculty';
    case 'COLLABORATOR':
      return isPt ? 'Colaborador' : 'Collaborator';
    case 'ADMIN':
      return isPt ? 'Admin de Universidade' : 'University Admin';
    case 'HUB_ADMIN':
      return isPt ? 'Admin do Hub Central' : 'Hub Central Admin';
    default:
      return perspective;
  }
}

export function formatOrgRoleLabel(role: OrganizationRole | null | undefined, locale: Locale): string {
  const isPt = locale === 'pt';
  switch (role) {
    case 'ADMIN':
      return isPt ? 'Admin Univ.' : 'Univ. Admin';
    case 'FACULTY':
      return isPt ? 'Docente' : 'Faculty';
    case 'STUDENT':
      return isPt ? 'Estudante' : 'Student';
    case 'CURATOR':
      return isPt ? 'Curador' : 'Curator';
    default:
      return isPt ? 'Sem vínculo' : 'No affiliation';
  }
}

export function getUserInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}
