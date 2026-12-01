import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CatalogModule } from '../catalog/catalog.module';
import { EditorialModule } from '../editorial/editorial.module';
import { MailModule } from '../modules/mail/mail.module';
import { AdminGlobalController } from './admin-global.controller';
import { AdminGlobalService } from './admin-global.service';
import { FederationClientService } from './federation-client.service';
import { FederationNodeGuard } from './federation-node.guard';
import { FederationPublicController } from './federation-public.controller';
import { HubOnlyGuard } from './hub-only.guard';

@Module({
  imports: [AuthModule, CatalogModule, EditorialModule, MailModule],
  controllers: [AdminGlobalController, FederationPublicController],
  providers: [AdminGlobalService, FederationNodeGuard, HubOnlyGuard, FederationClientService],
  exports: [AdminGlobalService, FederationClientService],
})
export class AdminModule {}
