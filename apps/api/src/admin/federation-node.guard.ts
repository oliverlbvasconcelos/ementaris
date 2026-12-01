import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { hashToken } from '../common/crypto.util';
import { PrismaService } from '../prisma/prisma.service';

export interface FederatedNodeRequest extends Request {
  federatedInstance: {
    id: string;
    name: string;
    organizationName: string;
    baseUrl: string;
    platformVersion: string;
    syncMode: string;
    status: string;
  };
}

@Injectable()
export class FederationNodeGuard implements CanActivate {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<FederatedNodeRequest>();
    const rawHeader = req.headers['x-federation-token'];
    const token = (Array.isArray(rawHeader) ? rawHeader[0] : rawHeader)?.trim();

    if (!token) {
      throw new UnauthorizedException('Cabeçalho X-Federation-Token obrigatório.');
    }

    const tokenHash = hashToken(token);
    const instance = await this.prisma.federatedInstance.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        name: true,
        organizationName: true,
        baseUrl: true,
        platformVersion: true,
        syncMode: true,
        status: true,
        revokedReason: true,
      },
    });

    if (!instance) {
      throw new UnauthorizedException('Token de federação inválido.');
    }

    if (instance.status !== 'ACTIVE') {
      throw new ForbiddenException(
        `Instância federada suspensa/revogada (${instance.revokedReason ?? instance.status}).`,
      );
    }

    req.federatedInstance = instance;
    return true;
  }
}
