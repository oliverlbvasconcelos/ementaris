import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../../auth/auth.guard';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class InstanceAdminGuard implements CanActivate {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = req.auth?.user;

    if (!user) {
      throw new ForbiddenException('Authentication required for instance administration');
    }

    if (user.isDemo || user.demoSessionId) {
      throw new ForbiddenException(
        'Demo sessions are not allowed to view or modify instance mail settings',
      );
    }

    if (user.isHubAdmin) {
      return true;
    }

    const explicitAdmins = (process.env.INSTANCE_ADMIN_EMAILS || '')
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter((email) => email.length > 0);

    if (explicitAdmins.length > 0) {
      if (!explicitAdmins.includes(user.email.toLowerCase())) {
        throw new ForbiddenException('Only instance administrators can manage mail settings');
      }
      return true;
    }

    // In Hub Central (cloud) mode, never allow arbitrary org admins to modify instance-wide mail settings
    if ((process.env.DEPLOYMENT_MODE || 'self-hosted').toLowerCase() === 'cloud') {
      throw new ForbiddenException('Only Hub Central administrators can manage instance mail settings');
    }

    // In self-hosted mode, if a Hub/Instance Admin already exists, require Hub Admin or INSTANCE_ADMIN_EMAILS
    const existingHubAdmin = await this.prisma.user.findFirst({
      where: { isHubAdmin: true, isDemo: false, isActive: true },
      select: { id: true },
    });
    if (existingHubAdmin) {
      throw new ForbiddenException('Only instance administrators can manage mail settings');
    }

    const adminMembership = await this.prisma.organizationMembership.findFirst({
      where: {
        userId: user.id,
        role: 'ADMIN',
        status: 'ACTIVE',
        organization: { isDemo: false },
      },
      select: { id: true },
    });

    if (!adminMembership) {
      throw new ForbiddenException('Only instance administrators can manage mail settings');
    }

    return true;
  }
}
