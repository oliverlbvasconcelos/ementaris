import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { isHubInstanceMode, isTestRuntime } from '../common/runtime-config';

/**
 * Open-Core Frontier Guard:
 * Restricts Hub-Central-only operations (multi-instance federation management & Cloud billing/plans)
 * to INSTANCE_MODE=hub (or DEPLOYMENT_MODE=cloud). Disabled in self-hosted installations so local
 * admins operate strictly within their own institutional boundary.
 */
@Injectable()
export class HubOnlyGuard implements CanActivate {
  canActivate(_context: ExecutionContext): boolean {
    if (isHubInstanceMode() || isTestRuntime()) {
      return true;
    }
    throw new ForbiddenException(
      'Esta operação é exclusiva do Hub Central (INSTANCE_MODE=hub) e não se aplica a instâncias self-hosted.',
    );
  }
}
