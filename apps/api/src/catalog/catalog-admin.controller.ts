import { Body, Controller, Get, Inject, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString } from 'class-validator';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard';
import { RequireRoles, RolesGuard } from '../auth/roles.guard';
import { CatalogSyncWorkerService } from './catalog-sync-worker.service';

export class TriggerMecSyncDto {
  @IsOptional()
  @IsBoolean()
  forceDownload?: boolean;

  @IsOptional()
  @IsString()
  inepYear?: string;
}

@ApiTags('admin-catalog')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@RequireRoles('HUB_ADMIN')
@Controller('admin/catalog')
export class CatalogAdminController {
  constructor(
    @Inject(CatalogSyncWorkerService)
    private readonly syncWorker: CatalogSyncWorkerService,
  ) {}

  @Post('sync-mec')
  @ApiOperation({
    summary:
      'Dispara sincronização oficial de IES e Cursos do MEC/INEP em segundo plano via background_jobs (Admin Hub)',
  })
  triggerMecSync(@Req() req: AuthenticatedRequest, @Body() dto: TriggerMecSyncDto) {
    return this.syncWorker.enqueueSyncJob(req.auth.user.id, {
      forceDownload: dto?.forceDownload,
      inepYear: dto?.inepYear,
    });
  }

  @Get('sync-mec/status')
  @ApiOperation({
    summary: 'Retorna status dos últimos jobs de sincronização MEC/INEP e totais gravados',
  })
  getMecSyncStatus() {
    return this.syncWorker.getSyncStatus();
  }
}

