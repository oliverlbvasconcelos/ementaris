import { Global, Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthGuard, OptionalAuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { DemoAuthController } from './demo-auth.controller';
import { DemoAuthService } from './demo-auth.service';
import { DemoRestrictionGuard } from './demo-restriction.guard';
import { RolesGuard } from './roles.guard';
import { SuperadminBootstrapService } from './superadmin-bootstrap.service';

@Global()
@Module({
  controllers: [AuthController, DemoAuthController],
  providers: [
    AuthService,
    AuthGuard,
    OptionalAuthGuard,
    RolesGuard,
    DemoRestrictionGuard,
    DemoAuthService,
    SuperadminBootstrapService,
  ],
  exports: [
    AuthService,
    AuthGuard,
    OptionalAuthGuard,
    RolesGuard,
    DemoRestrictionGuard,
    DemoAuthService,
    SuperadminBootstrapService,
  ],
})
export class AuthModule {}
