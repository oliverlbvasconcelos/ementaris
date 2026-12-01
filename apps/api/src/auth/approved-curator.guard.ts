import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import type { AuthenticatedRequest } from './auth.guard';

/**
 * Libera rotas de curadoria SOMENTE para Colaborador com selo aprovado (collaboratorStatus = APPROVED)
 * ou Admin do Hub. Docentes/administradores institucionais sem selo recebem 403.
 * Deve ser usado depois de AuthGuard.
 */
@Injectable()
export class ApprovedCuratorGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = req.auth?.user;
    if (!user) throw new ForbiddenException('Autenticação obrigatória para esta operação.');
    if (!user.isActive) {
      throw new ForbiddenException('Sua conta está suspensa e não pode executar esta operação.');
    }
    if (user.isHubAdmin && !user.isDemo && !user.demoSessionId) return true;
    if (user.collaboratorStatus === 'APPROVED') return true;
    throw new ForbiddenException(
      'A curadoria é exclusiva de Colaboradores aprovados. Candidate-se a Colaborador para atuar como curador(a).',
    );
  }
}
