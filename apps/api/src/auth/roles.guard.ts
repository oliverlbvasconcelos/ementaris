import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedRequest } from './auth.guard';

export type RequiredPlatformRole =
  | 'superadmin'
  | 'HUB_ADMIN'
  | 'UNIVERSITY_ADMIN'
  | 'APPROVED_COLLABORATOR'
  | 'FACULTY_OR_ADMIN'
  | 'STUDENT_OR_FACULTY';

export const REQUIRED_ROLES_KEY = 'ementaris_required_roles';

export const RequireRoles = (...roles: RequiredPlatformRole[]) =>
  SetMetadata(REQUIRED_ROLES_KEY, roles);

export const Roles = (...roles: RequiredPlatformRole[]) =>
  SetMetadata(REQUIRED_ROLES_KEY, roles);

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(PrismaService) private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<RequiredPlatformRole[]>(
      REQUIRED_ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = req.auth?.user;
    if (!user) {
      throw new ForbiddenException('Autenticação obrigatória para esta operação.');
    }

    if (!user.isActive) {
      throw new ForbiddenException('Sua conta está suspensa e não pode executar esta operação.');
    }

    const requiresSuperadmin =
      requiredRoles.length === 1 &&
      (requiredRoles[0] === 'superadmin' || requiredRoles[0] === 'HUB_ADMIN');

    const isDemoHubViewer =
      user.isDemo &&
      !user.demoSessionId &&
      user.demoPersonaKey === 'demo_admin_hub' &&
      user.isHubAdmin &&
      req.method.toUpperCase() === 'GET';

    if (requiresSuperadmin && (user.isDemo || user.demoSessionId)) {
      if (isDemoHubViewer) {
        return true;
      }
      throw new ForbiddenException(
        'Ações administrativas mutáveis do Superadmin são bloqueadas no Modo Demonstração para proteger a infraestrutura real. Crie uma conta real ou use sua instância Self-Hosted.',
      );
    }

    // Admin do Hub Central tem acesso global irrestrito (exceto em demo_sessions)
    if (user.isHubAdmin && !user.isDemo && !user.demoSessionId) {
      return true;
    }

    if (isDemoHubViewer) {
      return true;
    }

    for (const role of requiredRoles) {
      if (role === 'HUB_ADMIN' || role === 'superadmin') {
        // Já verificado acima
        continue;
      }

      if (role === 'APPROVED_COLLABORATOR') {
        if (user.collaboratorStatus === 'APPROVED') {
          return true;
        }
        continue;
      }

      if (role === 'UNIVERSITY_ADMIN') {
        const membership = await this.prisma.organizationMembership.findFirst({
          where: { userId: user.id, role: 'ADMIN', status: 'ACTIVE' },
          select: { id: true },
        });
        if (membership) return true;
        continue;
      }

      if (role === 'FACULTY_OR_ADMIN') {
        const membership = await this.prisma.organizationMembership.findFirst({
          where: {
            userId: user.id,
            role: { in: ['FACULTY', 'ADMIN', 'CURATOR'] },
            status: 'ACTIVE',
          },
          select: { id: true },
        });
        if (membership) return true;
        continue;
      }

      if (role === 'STUDENT_OR_FACULTY') {
        const profile = await this.prisma.userProfile.findUnique({
          where: { userId: user.id },
          select: { perspective: true },
        });
        if (
          profile?.perspective === 'STUDENT' ||
          profile?.perspective === 'FACULTY' ||
          profile?.perspective === 'ADMIN'
        ) {
          return true;
        }
        const membership = await this.prisma.organizationMembership.findFirst({
          where: {
            userId: user.id,
            role: { in: ['STUDENT', 'FACULTY', 'ADMIN'] },
            status: 'ACTIVE',
          },
          select: { id: true },
        });
        if (membership) return true;
      }
    }

    throw new ForbiddenException(
      'Seu perfil atual não possui permissão no backend para executar esta ação.',
    );
  }
}
