import { describe, expect, it } from 'vitest';
import type { AuthUserSummary } from '@ementaris/types';
import {
  canAccessClasses,
  evaluateRouteAccess,
  NAV_GROUPS,
} from './navigation';

function makeUser(overrides: Partial<AuthUserSummary> = {}): AuthUserSummary {
  return {
    id: 'u1',
    email: 'user@ementaris.edu.br',
    fullName: 'Usuário Teste',
    locale: 'pt',
    emailVerified: true,
    perspective: 'SELF_LEARNER',
    interests: [],
    onboardingCompleted: true,
    personalSpaceId: null,
    isHubAdmin: false,
    collaboratorStatus: 'NONE',
    ...overrides,
  };
}

describe('Official 7-page navigation & 7-profile access rules', () => {
  it('exposes exactly the 7 official pages in the sidebar for Hub Admin', () => {
    const hubAdmin = makeUser({ isHubAdmin: true, perspective: 'HUB_ADMIN' });
    const ctx = { user: hubAdmin, activeOrg: null, orgRole: null };
    const routes = NAV_GROUPS.flatMap((g) => g.items)
      .filter((item) => item.isVisible(ctx))
      .map((item) => item.route);

    expect(routes).toEqual([
      '/gestao/visao-geral',
      '/gestao/motores',
      '/gestao/curadoria',
      '/gestao/catalogo',
      '/gestao/usuarios',
      '/gestao/federacao',
      '/gestao/infraestrutura',
      '/feed',
      '/rascunhos',
      '/explorar',
      '/comunidade',
      '/turmas',
      '/estudio-editorial',
      '/estudio-editorial/curadoria',
      '/estudio-editorial/creditos',
    ]);
  });

  it('requires authentication on internal routes (no anonymous access) while keeping Landing and legal pages public', () => {
    const visitorCtx = { user: null, activeOrg: null, orgRole: null };
    expect(evaluateRouteAccess('/', visitorCtx).allowed).toBe(true);
    expect(evaluateRouteAccess('/termos', visitorCtx).allowed).toBe(true);
    expect(evaluateRouteAccess('/privacidade', visitorCtx).allowed).toBe(true);

    expect(evaluateRouteAccess('/feed', visitorCtx)).toEqual({
      allowed: false,
      reason: 'auth_required',
    });
    expect(evaluateRouteAccess('/rascunhos', visitorCtx)).toEqual({
      allowed: false,
      reason: 'auth_required',
    });
    expect(evaluateRouteAccess('/explorar', visitorCtx)).toEqual({
      allowed: false,
      reason: 'auth_required',
    });
    expect(evaluateRouteAccess('/comunidade', visitorCtx)).toEqual({
      allowed: false,
      reason: 'auth_required',
    });
    expect(evaluateRouteAccess('/gestao', visitorCtx)).toEqual({
      allowed: false,
      reason: 'auth_required',
    });
    expect(evaluateRouteAccess('/turmas', visitorCtx)).toEqual({
      allowed: false,
      reason: 'auth_required',
    });
    expect(evaluateRouteAccess('/estudio-editorial', visitorCtx)).toEqual({
      allowed: false,
      reason: 'auth_required',
    });
  });

  it('hides Minhas Turmas from Self-Learner without org role, and shows it to Student/Faculty', () => {
    const selfLearner = makeUser({ perspective: 'SELF_LEARNER' });
    expect(canAccessClasses({ user: selfLearner, activeOrg: null, orgRole: null })).toBe(false);
    expect(
      evaluateRouteAccess('/turmas', { user: selfLearner, activeOrg: null, orgRole: null }),
    ).toEqual({ allowed: false, reason: 'insufficient_role' });

    const student = makeUser({ perspective: 'STUDENT' });
    expect(canAccessClasses({ user: student, activeOrg: null, orgRole: null })).toBe(true);

    const faculty = makeUser({ perspective: 'FACULTY' });
    expect(canAccessClasses({ user: faculty, activeOrg: null, orgRole: null })).toBe(true);
  });
});
