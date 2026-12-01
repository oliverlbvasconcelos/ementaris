import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { hashToken } from '../common/crypto.util';
import { PrismaService } from '../prisma/prisma.service';
import { parseSessionCookie } from './session-cookie.util';

export interface AuthenticatedContext {
  sessionId: string;
  user: {
    id: string;
    email: string;
    fullName: string;
    locale: string;
    emailVerifiedAt: Date | null;
    isDemo: boolean;
    demoSessionId: string | null;
    demoPersonaKey: string | null;
    isHubAdmin: boolean;
    isActive: boolean;
    cloudPlanActive: boolean;
    collaboratorStatus: string;
    collaboratorAreas: string[];
  };
}

export type AuthenticatedRequest = Request & { auth: AuthenticatedContext };
export type OptionalAuthRequest = Request & { auth?: AuthenticatedContext };

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { auth?: AuthenticatedContext }>();
    const authHeader = req.headers.authorization;
    let rawToken = '';
    if (authHeader && authHeader.startsWith('Bearer ')) {
      rawToken = authHeader.slice(7).trim();
    } else {
      rawToken = parseSessionCookie(req.headers.cookie) ?? '';
    }

    if (!rawToken) {
      throw new UnauthorizedException('Missing authentication credentials');
    }

    const tokenHash = hashToken(rawToken);
    const session = await this.prisma.userSession.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            locale: true,
            emailVerifiedAt: true,
            isDemo: true,
            demoSessionId: true,
            demoPersonaKey: true,
            isHubAdmin: true,
            isActive: true,
            cloudPlanActive: true,
            collaboratorStatus: true,
            collaboratorAreas: true,
          },
        },
      },
    });

    if (!session || session.revokedAt !== null || session.expiresAt <= new Date()) {
      throw new UnauthorizedException('Invalid, expired, or revoked session');
    }

    if (!session.user.isActive) {
      throw new UnauthorizedException('Account suspended by administration');
    }

    req.auth = {
      sessionId: session.id,
      user: session.user,
    };

    return true;
  }
}

@Injectable()
export class OptionalAuthGuard implements CanActivate {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<OptionalAuthRequest>();
    const authHeader = req.headers.authorization;
    let rawToken = '';
    if (authHeader && authHeader.startsWith('Bearer ')) {
      rawToken = authHeader.slice(7).trim();
    } else {
      rawToken = parseSessionCookie(req.headers.cookie) ?? '';
    }

    if (!rawToken) {
      return true;
    }

    const tokenHash = hashToken(rawToken);
    const session = await this.prisma.userSession.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            locale: true,
            emailVerifiedAt: true,
            isDemo: true,
            demoSessionId: true,
            demoPersonaKey: true,
            isHubAdmin: true,
            isActive: true,
            cloudPlanActive: true,
            collaboratorStatus: true,
            collaboratorAreas: true,
          },
        },
      },
    });

    if (
      session &&
      session.revokedAt === null &&
      session.expiresAt > new Date() &&
      session.user.isActive !== false
    ) {
      req.auth = {
        sessionId: session.id,
        user: session.user,
      };
    }

    return true;
  }
}
