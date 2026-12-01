import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  AuthGuard,
  OptionalAuthGuard,
  type AuthenticatedRequest,
  type OptionalAuthRequest,
} from '../auth/auth.guard';
import { ApprovedCuratorGuard } from '../auth/approved-curator.guard';
import { RequireRoles, RolesGuard } from '../auth/roles.guard';
import {
  ApplyCollaboratorDto,
  CreateAreaDto,
  CreateEngineDto,
  CreateSourceRequestDto,
  CreateUnitCommentDto,
  ImportEngineDto,
  ModerateCommentDto,
  ReviewCollaboratorAppDto,
  ReviewCommunityEngineDto,
  ReviewStudyUnitDto,
  RunEngineDto,
  ShareUnitToClassDto,
  TestEngineDto,
  ToggleCloudPlanDto,
  ToggleEngineStatusDto,
  TriggerCollectionDto,
  UpdateAreaDto,
  UpdateCollaboratorProfileDto,
  UpdateEngineDto,
  UpdateGovernanceDto,
  UpdateOrgMracDto,
} from './editorial.dto';
import { isTestRuntime } from '../common/runtime-config';
import { EditorialService } from './editorial.service';
import { EditorialWorkerService } from './editorial-worker.service';
import { ENGINE_WIZARD_PRESETS, getPresetForArea } from './engine-presets';
import { PautaPipelineService } from './pauta-pipeline.service';

@ApiTags('editorial')
@Controller('editorial')
export class EditorialController {
  constructor(
    @Inject(EditorialService) private readonly editorialService: EditorialService,
    @Inject(PautaPipelineService) private readonly pautaPipeline: PautaPipelineService,
    @Inject(EditorialWorkerService) private readonly editorialWorker: EditorialWorkerService,
  ) {}

  // ==========================================
  // ÁREAS DO CONHECIMENTO
  // ==========================================

  @Get('areas')
  @ApiOperation({ summary: 'Lista as áreas do conhecimento (público)' })
  listAreas() {
    return this.editorialService.ensureDefaultAreas();
  }

  @Post('areas')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @RequireRoles('HUB_ADMIN')
  @ApiOperation({ summary: 'Cria nova área do conhecimento (Admin do Hub Central)' })
  createArea(@Req() req: AuthenticatedRequest, @Body() dto: CreateAreaDto) {
    return this.editorialService.createArea(req.auth.user.id, dto);
  }

  @Patch('areas/:id')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @RequireRoles('HUB_ADMIN')
  @ApiOperation({ summary: 'Atualiza área do conhecimento (Admin do Hub Central)' })
  updateArea(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: UpdateAreaDto,
  ) {
    return this.editorialService.updateArea(req.auth.user.id, id, dto);
  }

  // ==========================================
  // 1. FEED EDITORIAL & 2. RASCUNHOS
  // ==========================================

  @Get('feed')
  @UseGuards(OptionalAuthGuard)
  @ApiOperation({ summary: 'Feed Editorial público de Unidades de Estudo aprovadas' })
  listFeed(
    @Req() req: OptionalAuthRequest,
    @Query('area') area?: string,
    @Query('programId') programId?: string,
    @Query('componentId') componentId?: string,
    @Query('sort') sort?: 'recent' | 'stars',
    @Query('q') q?: string,
  ) {
    return this.editorialService.listFeed(req.auth?.user.id ?? null, {
      area,
      programId,
      componentId,
      sort,
      q,
    });
  }

  @Get('drafts')
  @UseGuards(OptionalAuthGuard)
  @ApiOperation({ summary: 'Fila aberta pública de Rascunhos pendentes de curadoria humana' })
  listDrafts(
    @Req() req: OptionalAuthRequest,
    @Query('area') area?: string,
    @Query('q') q?: string,
  ) {
    return this.editorialService.listDrafts(req.auth?.user.id ?? null, { area, q });
  }

  @Get('units/:id')
  @UseGuards(OptionalAuthGuard)
  @ApiOperation({ summary: 'Leitura completa da Unidade de Estudo + log de auditoria' })
  getUnitDetail(@Req() req: OptionalAuthRequest, @Param('id') id: string) {
    return this.editorialService.getUnitDetail(id, req.auth?.user.id ?? null);
  }

  @Post('units/:id/star')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Adiciona ou remove Estrela em uma Unidade de Estudo' })
  toggleStar(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.editorialService.toggleStar(id, req.auth.user.id);
  }

  // ==========================================
  // DEBATES & TURMAS
  // ==========================================

  @Get('units/:id/comments')
  @UseGuards(OptionalAuthGuard)
  @ApiOperation({ summary: 'Lista discussões e indicações de fontes na Unidade de Estudo' })
  listUnitComments(
    @Req() req: OptionalAuthRequest,
    @Param('id') id: string,
    @Query('classId') classId?: string,
  ) {
    return this.editorialService.listUnitComments(id, req.auth?.user.id ?? null, classId);
  }

  @Post('units/:id/comments')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Publica comentário/interpretação na página da Unidade' })
  createUnitComment(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: CreateUnitCommentDto,
  ) {
    return this.editorialService.createUnitComment(id, req.auth.user.id, dto);
  }

  @Patch('units/:id/comments/:commentId/moderate')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Modera comentário de debate (Docente da turma ou Admin)' })
  moderateComment(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('commentId') commentId: string,
    @Body() dto: ModerateCommentDto,
  ) {
    return this.editorialService.moderateUnitComment(id, commentId, req.auth.user.id, dto);
  }

  @Get('classes/:classId/units')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Lista Unidades de Estudo encaminhadas pelo docente à turma' })
  listClassUnits(@Req() req: AuthenticatedRequest, @Param('classId') classId: string) {
    return this.editorialService.listClassStudyUnits(classId, req.auth.user.id);
  }

  @Post('classes/:classId/units')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @RequireRoles('FACULTY_OR_ADMIN')
  @ApiOperation({ summary: 'Envia Unidade de Estudo do Feed oficial para a turma (Docente/Admin)' })
  shareUnitToClass(
    @Req() req: AuthenticatedRequest,
    @Param('classId') classId: string,
    @Body() dto: ShareUnitToClassDto,
  ) {
    return this.editorialService.shareUnitToClass(classId, req.auth.user.id, dto);
  }

  // ==========================================
  // 4. COMUNIDADE & 6. MOTORES EDITORIAIS
  // ==========================================

  @Get('community-engines')
  @UseGuards(OptionalAuthGuard)
  @ApiOperation({ summary: 'Catálogo público de Motores Editoriais homologados da Comunidade' })
  listCommunityEngines(
    @Req() req: OptionalAuthRequest,
    @Query('includePending') includePending?: string,
  ) {
    const allowPending = includePending === 'true' && Boolean(req.auth?.user.isHubAdmin);
    return this.editorialService.listCommunityEngines(allowPending);
  }

  @Get('engines')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Lista Motores Editoriais do usuário e da instituição' })
  listMyEngines(@Req() req: AuthenticatedRequest) {
    return this.editorialService.listMyEngines(req.auth.user.id);
  }

  @Get('engine-presets')
  @ApiOperation({ summary: 'Retorna presets pré-preenchidos por Área do Conhecimento para o Wizard' })
  getEnginePresets(@Query('area') area?: string) {
    if (area) return getPresetForArea(area);
    return ENGINE_WIZARD_PRESETS;
  }

  @Post('source-requests')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Solicita homologação de uma nova fonte/repositório (Etapa 2 do Wizard)' })
  createSourceRequest(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateSourceRequestDto,
  ) {
    return this.pautaPipeline.createSourceRequest(req.auth.user.id, dto);
  }

  @Get('source-requests/mine')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Lista solicitações de novas fontes enviadas pelo usuário' })
  listMySourceRequests(@Req() req: AuthenticatedRequest) {
    return this.pautaPipeline.listMySourceRequests(req.auth.user.id);
  }

  @Get('engines/:id/observability')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Painel de Observabilidade do Motor Editorial + Kanban por Worker' })
  getEngineObservability(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.pautaPipeline.getEngineObservability(id, req.auth.user.id);
  }

  @Get('engines/:id/pautas')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @ApiOperation({
    summary: 'Pautas paginadas de uma coluna do Kanban (stage=collected|verified|mracScored|synthesizing|draftReady)',
  })
  @ApiQuery({ name: 'stage', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  listEnginePautas(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Query('stage') stage?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.pautaPipeline.listEnginePautas(id, req.auth.user.id, {
      stage,
      page: page ? Number.parseInt(page, 10) : undefined,
      limit: limit ? Number.parseInt(limit, 10) : undefined,
    });
  }

  @Get('engines/:id/pautas/:pautaId/xray')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Raio-X completo e linha do tempo auditável de uma Pauta' })
  getPautaXRay(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('pautaId') pautaId: string,
  ) {
    return this.pautaPipeline.getPautaXRay(id, pautaId, req.auth.user.id);
  }

  @Post('engines/:id/collect')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Dispara coleta manual ou teste piloto pelos 4 Workers do Motor (assíncrono via BackgroundJob)' })
  triggerEngineCollection(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: TriggerCollectionDto,
  ) {
    if (dto.sync || isTestRuntime()) {
      return this.pautaPipeline.runEnginePipeline(id, req.auth.user.id, {
        topic: dto.topic,
        isInitialTest: dto.isInitialTest,
        maxPautas: dto.maxPautas,
      });
    }
    return this.editorialWorker.enqueueEngineRun({
      engineId: id,
      actorUserId: req.auth.user.id,
      topic: dto.topic,
      isInitialTest: dto.isInitialTest,
      maxPautas: dto.maxPautas,
    });
  }

  @Patch('engines/:id/status')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Pausa ou reativa o agendamento do Motor Editorial' })
  toggleEngineStatus(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: ToggleEngineStatusDto,
  ) {
    return this.pautaPipeline.toggleEngineStatus(id, req.auth.user.id, dto.status);
  }

  @Post('engines')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Cria um novo Motor Editorial' })
  createEngine(@Req() req: AuthenticatedRequest, @Body() dto: CreateEngineDto) {
    return this.editorialService.createEngine(req.auth.user.id, dto);
  }

  @Patch('engines/:id')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Edita um Motor Editorial' })
  updateEngine(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: UpdateEngineDto,
  ) {
    return this.editorialService.updateEngine(req.auth.user.id, id, dto);
  }

  @Get('engines/:id/export')
  @UseGuards(OptionalAuthGuard)
  @ApiOperation({ summary: 'Exporta configuração do Motor Editorial em JSON' })
  exportEngine(@Req() req: OptionalAuthRequest, @Param('id') id: string) {
    return this.editorialService.exportEngine(id, req.auth?.user?.id ?? null);
  }

  @Post('engines/import')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Importa um Motor Editorial (JSON) para o Estúdio do usuário' })
  importEngine(@Req() req: AuthenticatedRequest, @Body() dto: ImportEngineDto) {
    return this.editorialService.importEngine(req.auth.user.id, dto);
  }

  @Post('engines/:id/test')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Testa (dry-run) o Motor Editorial sem salvar rascunho no banco' })
  testEngine(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: TestEngineDto,
  ) {
    return this.editorialService.testEngine(req.auth.user.id, id, dto);
  }

  @Post('engines/:id/run')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Executa o Motor Editorial e gera um Rascunho com MRAC e Auditoria' })
  runEngine(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: RunEngineDto,
  ) {
    return this.editorialService.runEngine(req.auth.user.id, id, dto);
  }

  @Post('engines/:id/submit-community')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Submete Motor Editorial para avaliação na aba Comunidade' })
  submitToCommunity(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.editorialService.submitEngineToCommunity(req.auth.user.id, id);
  }

  @Post('engines/:id/review-community')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @RequireRoles('HUB_ADMIN')
  @ApiOperation({ summary: 'Homologa ou rejeita motor submetido à Comunidade (Admin Hub)' })
  reviewCommunityEngine(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: ReviewCommunityEngineDto,
  ) {
    return this.editorialService.reviewCommunityEngine(req.auth.user.id, id, dto);
  }

  @Post('engines/:id/approve-institution')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @RequireRoles('UNIVERSITY_ADMIN')
  @ApiOperation({ summary: 'Aprova solicitação de Motor Editorial de docente (Admin Univ)' })
  approveInstitutionEngine(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.editorialService.approveInstitutionEngine(req.auth.user.id, id);
  }

  // ==========================================
  // 6. CURADORIA HUMAN-IN-THE-LOOP & COLABORADORES
  // ==========================================

  @Get('curation/queue')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, ApprovedCuratorGuard)
  @ApiOperation({ summary: 'Fila de curadoria das áreas atribuídas ao curador (paginada)' })
  listCurationQueue(
    @Req() req: AuthenticatedRequest,
    @Query('area') area?: string,
    @Query('q') q?: string,
    @Query('search') search?: string,
    @Query('programId') programId?: string,
    @Query('componentId') componentId?: string,
    @Query('band') band?: 'priority' | 'ordinary' | 'all',
    @Query('sort') sort?: 'recent' | 'oldest' | 'mrac_desc',
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.editorialService.listCurationQueue(req.auth.user.id, {
      area,
      q: search?.trim() || q?.trim() || undefined,
      programId,
      componentId,
      band,
      sort,
      page: page ? Number.parseInt(page, 10) : undefined,
      limit: limit ? Number.parseInt(limit, 10) : undefined,
    });
  }

  @Get('curation/:unitId')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, ApprovedCuratorGuard)
  @ApiOperation({ summary: 'Obtém rascunho com snapshot da IA e evidências para bancada de curadoria' })
  getCurationDraft(
    @Req() req: AuthenticatedRequest,
    @Param('unitId') unitId: string,
  ) {
    return this.editorialService.getCurationDraft(unitId, req.auth.user.id);
  }

  @Post('curation/:unitId/review')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, ApprovedCuratorGuard)
  @ApiOperation({
    summary: 'Aprova (com checklist obrigatório de 4 itens + 30 min), Rejeita ou Suspende Unidade',
  })
  reviewStudyUnit(
    @Req() req: AuthenticatedRequest,
    @Param('unitId') unitId: string,
    @Body() dto: ReviewStudyUnitDto,
  ) {
    return this.editorialService.reviewStudyUnit(unitId, req.auth.user.id, dto);
  }

  @Get('collaborator/credits')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Extrato auditável de créditos e horas complementares (30 min/unidade)' })
  getCollaboratorCredits(@Req() req: AuthenticatedRequest) {
    return this.editorialService.getCollaboratorCredits(req.auth.user.id);
  }

  @Patch('collaborator/profile')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Atualiza links de crédito nominal (Lattes, GitHub, LinkedIn)' })
  updateCollaboratorProfile(
    @Req() req: AuthenticatedRequest,
    @Body() dto: UpdateCollaboratorProfileDto,
  ) {
    return this.editorialService.updateCollaboratorProfile(req.auth.user.id, dto);
  }

  @Post('collaborator/apply')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Candidatura para Colaborador Voluntário' })
  applyCollaborator(@Req() req: AuthenticatedRequest, @Body() dto: ApplyCollaboratorDto) {
    return this.editorialService.applyCollaborator(req.auth.user.id, dto);
  }

  @Get('collaborator/applications')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Lista candidaturas a Colaborador (próprias ou todas para Admin Hub)' })
  listCollaboratorApplications(@Req() req: AuthenticatedRequest) {
    return this.editorialService.listCollaboratorApplications(req.auth.user.id);
  }

  @Post('collaborator/applications/:id/review')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @RequireRoles('HUB_ADMIN')
  @ApiOperation({ summary: 'Aprova ou rejeita candidatura de Colaborador (Admin Hub)' })
  reviewCollaboratorApplication(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: ReviewCollaboratorAppDto,
  ) {
    return this.editorialService.reviewCollaboratorApplication(id, req.auth.user.id, dto);
  }

  @Get('certificates/verify')
  @ApiOperation({ summary: 'Verificação pública de autenticidade de certificado de horas complementares via hash' })
  verifyCertificatePublic(@Query('hash') hash?: string) {
    return this.editorialService.verifyCertificatePublic(hash ?? '');
  }

  // ==========================================
  // 3. EXPLORAR CATÁLOGO UNIFICADO
  // ==========================================

  @Get('explore')
  @ApiOperation({ summary: 'Diretório público unificado (Universidades, Turmas, Colaboradores, Fontes)' })
  getExploreCatalog() {
    return this.editorialService.getExploreCatalog();
  }

  // ==========================================
  // 7. AUDITORIA PÚBLICA & GOVERNANÇA GLOBAL
  // ==========================================

  @Get('audit/public')
  @ApiOperation({ summary: 'Logs públicos de rastreabilidade (somente leitura, export JSON/CSV)' })
  async listPublicAudit(
    @Query('action') action?: string,
    @Query('targetType') targetType?: string,
    @Query('q') q?: string,
    @Query('limit') limit?: string,
    @Query('format') format?: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const parsedLimit = limit ? Number.parseInt(limit, 10) : 100;
    const logs = await this.editorialService.listPublicAuditLogs({
      action,
      targetType,
      q,
      limit: Number.isNaN(parsedLimit) ? 100 : parsedLimit,
    });

    if (format === 'csv' && res) {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="ementaris-auditoria-publica.csv"');
      return this.editorialService.toAuditCsv(logs);
    }

    return logs;
  }

  @Get('governance')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @RequireRoles('HUB_ADMIN')
  @ApiOperation({ summary: 'Painel de Governança Global, tokens e sync Self-Hosted (Admin Hub)' })
  getGovernanceOverview() {
    return this.editorialService.getGovernanceOverview();
  }

  @Patch('governance')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @RequireRoles('HUB_ADMIN')
  @ApiOperation({ summary: 'Atualiza configurações globais e sincronização LGPD (Admin Hub)' })
  updateGovernance(@Req() req: AuthenticatedRequest, @Body() dto: UpdateGovernanceDto) {
    return this.editorialService.updateGovernanceSettings(req.auth.user.id, dto);
  }

  @Patch('governance/users/:userId/cloud-plan')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @RequireRoles('HUB_ADMIN')
  @ApiOperation({ summary: 'Ativa ou desativa plano Cloud de um usuário (Admin Hub)' })
  toggleCloudPlan(
    @Req() req: AuthenticatedRequest,
    @Param('userId') userId: string,
    @Body() dto: ToggleCloudPlanDto,
  ) {
    return this.editorialService.toggleUserCloudPlan(req.auth.user.id, userId, dto);
  }

  @Get('organizations/:orgId/institution-summary')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @RequireRoles('UNIVERSITY_ADMIN')
  @ApiOperation({ summary: 'Resumo editorial da universidade: MRAC, motores docentes e unidades' })
  getInstitutionSummary(@Req() req: AuthenticatedRequest, @Param('orgId') orgId: string) {
    return this.editorialService.getInstitutionEditorialSummary(req.auth.user.id, orgId);
  }

  @Patch('organizations/:orgId/mrac')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, RolesGuard)
  @RequireRoles('UNIVERSITY_ADMIN')
  @ApiOperation({ summary: 'Configura critérios MRAC da universidade (Admin Univ)' })
  updateOrgMrac(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Body() dto: UpdateOrgMracDto,
  ) {
    return this.editorialService.updateOrganizationMrac(req.auth.user.id, orgId, dto);
  }
}
