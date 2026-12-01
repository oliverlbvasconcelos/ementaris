import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CatalogAdminController } from './catalog-admin.controller';
import { CatalogController } from './catalog.controller';
import { CatalogService } from './catalog.service';
import { CatalogSyncWorkerService } from './catalog-sync-worker.service';
import { MecSyncService } from './mec-sync.service';

@Module({
  imports: [AuthModule],
  controllers: [CatalogController, CatalogAdminController],
  providers: [CatalogService, MecSyncService, CatalogSyncWorkerService],
  exports: [CatalogService, MecSyncService, CatalogSyncWorkerService],
})
export class CatalogModule {}

