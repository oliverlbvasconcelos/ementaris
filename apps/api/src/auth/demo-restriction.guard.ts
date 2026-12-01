import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { AuthenticatedRequest } from './auth.guard';

export const DEMO_RESTRICTION_MESSAGE =
  'Operação protegida no Modo Demonstração para preservar a segurança e a infraestrutura real da plataforma (chaves de API, credenciais, SMTP/Resend e federação). Saia do Modo Demonstração e crie uma conta real gratuita para usar este recurso.';

@Injectable()
export class DemoRestrictionGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = req.auth?.user;
    if (user?.isDemo) {
      throw new ForbiddenException(DEMO_RESTRICTION_MESSAGE);
    }
    return true;
  }
}
