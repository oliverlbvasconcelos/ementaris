import { Body, Controller, Get, Inject, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard';
import { CreateSourceDto, ImportSourceRecordDto, SearchSourceDto } from './sources.dto';
import { SourcesService } from './sources.service';

@ApiTags('sources')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller()
export class SourcesController {
  constructor(@Inject(SourcesService) private readonly sourcesService: SourcesService) {}

  @Get('sources')
  @ApiOperation({ summary: 'Lista catálogo de fontes de conhecimento (brasileiras e internacionais)' })
  listSources() {
    return this.sourcesService.listSources();
  }

  @Post('sources')
  @ApiOperation({ summary: 'Registra nova fonte customizada ou feed RSS/Atom no catálogo' })
  createCustomSource(@Req() req: AuthenticatedRequest, @Body() dto: CreateSourceDto) {
    return this.sourcesService.createCustomSource(req.auth.user.id, dto);
  }

  @Get('sources/:sourceId/search')
  @ApiOperation({ summary: 'Pesquisa referências reais via conector da fonte (com cache e rate limit)' })
  searchSource(
    @Req() req: AuthenticatedRequest,
    @Param('sourceId') sourceId: string,
    @Query() dto: SearchSourceDto,
  ) {
    return this.sourcesService.searchSource(req.auth.user.id, sourceId, dto);
  }

  @Post('organizations/:orgId/sources/records')
  @ApiOperation({ summary: 'Importa referência verificável para o acervo da organização' })
  importRecord(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Body() dto: ImportSourceRecordDto,
  ) {
    return this.sourcesService.importRecord(req.auth.user.id, orgId, dto);
  }

  @Get('organizations/:orgId/sources/records')
  @ApiOperation({ summary: 'Lista referências importadas na organização' })
  listOrganizationRecords(@Req() req: AuthenticatedRequest, @Param('orgId') orgId: string) {
    return this.sourcesService.listOrganizationRecords(req.auth.user.id, orgId);
  }

  @Get('organizations/:orgId/sources/logs')
  @ApiOperation({ summary: 'Lista logs de integração de conectores da organização' })
  listIntegrationLogs(@Req() req: AuthenticatedRequest, @Param('orgId') orgId: string) {
    return this.sourcesService.listIntegrationLogs(req.auth.user.id, orgId);
  }
}
