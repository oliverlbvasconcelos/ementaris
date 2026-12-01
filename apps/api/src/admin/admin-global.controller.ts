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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard';
import { Roles, RolesGuard } from '../auth/roles.guard';
import type { AdminActionMeta } from './admin-global.service';
import { AdminGlobalService } from './admin-global.service';
import { HubOnlyGuard } from './hub-only.guard';
import {
  AdminAssignSponsoredQuotaDto,
  AdminCreateEngineDto,
  AdminCreateFederatedInstanceDto,
  AdminModerateUnitDto,
  AdminReviewCollaboratorAppDto,
  AdminReviewCommunityEngineDto,
  AdminReviewSourceRequestDto,
  AdminReviewUniversityClaimDto,
  AdminRevokeCertificateDto,
  AdminRevokeFederatedInstanceDto,
  AdminRunEngineDto,
  AdminUpdateAiLimitsDto,
  AdminUpdateBlockedDomainsDto,
  AdminUpdateCloudPlansDto,
  AdminUpdateEngineDto,
  AdminUpdateSourceDto,
  AdminUpdateUserRoleDto,
  AdminUpdateUserStatusDto,
  AdminVerifyCertificateDto,
} from './admin.dto';

function extractMeta(req: AuthenticatedRequest): AdminActionMeta {
  const forwarded = req.headers['x-forwarded-for'];
  const ip =
    (typeof forwarded === 'string' ? forwarded.split(',')[0]?.trim() : undefined) ||
    req.ip ||
    req.socket?.remoteAddress ||
    null;
  return {
    actorUserId: req.auth.user.id,
    ipAddress: ip,
    requestContext: {
      headers: req.headers,
      protocol: req.protocol,
    },
  };
}

@ApiTags('superadmin-global')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('superadmin')
@Controller('admin/global')
export class AdminGlobalController {
  constructor(@Inject(AdminGlobalService) private readonly adminService: AdminGlobalService) {}

  // ==========================================
  // PÁGINA 1 — VISÃO GERAL & OBSERVABILIDADE
  // ==========================================

  @Get('overview')
  @ApiOperation({ summary: 'Dashboard executivo e observabilidade global (Superadmin)' })
  getOverview(@Query('days') days?: string) {
    const parsed = days ? Number.parseInt(days, 10) : 30;
    return this.adminService.getOverview(Number.isNaN(parsed) ? 30 : parsed);
  }

  // ==========================================
  // PÁGINA 2 — ÁREAS & MOTORES EDITORIAIS
  // ==========================================

  @Get('engines')
  @ApiOperation({ summary: 'Lista áreas, motores oficiais do Hub e fila da Comunidade' })
  listEngines() {
    return this.adminService.listAdminEngines();
  }

  @Post('engines')
  @ApiOperation({ summary: 'Cria novo Motor Editorial Oficial do Hub Central' })
  createOfficialEngine(@Req() req: AuthenticatedRequest, @Body() dto: AdminCreateEngineDto) {
    return this.adminService.createOfficialEngine(extractMeta(req), dto);
  }

  @Patch('engines/:id')
  @ApiOperation({ summary: 'Atualiza pesos MRAC, prompt versionado ou CRON de um motor' })
  updateEngine(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: AdminUpdateEngineDto,
  ) {
    return this.adminService.updateEngine(extractMeta(req), id, dto);
  }

  @Post('engines/:id/run-now')
  @ApiOperation({ summary: 'Aciona coleta manual imediata de um Motor Editorial' })
  runEngineNow(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: AdminRunEngineDto,
  ) {
    return this.adminService.runEngineNow(extractMeta(req), id, dto);
  }

  @Post('engines/:id/review-community')
  @ApiOperation({ summary: 'Homologa ou recusa Motor Editorial submetido à Comunidade' })
  reviewCommunityEngine(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: AdminReviewCommunityEngineDto,
  ) {
    return this.adminService.reviewCommunityEngine(extractMeta(req), id, dto);
  }

  // ==========================================
  // PÁGINA 3 — CURADORIA, COLABORADORES & MODERAÇÃO
  // ==========================================

  @Get('curation')
  @ApiOperation({ summary: 'Fila de candidaturas, ranking de colaboradores e moderação global' })
  getCurationOverview(@Query('q') q?: string, @Query('status') status?: string) {
    return this.adminService.getCurationOverview({ q, status });
  }

  @Post('collaborators/applications/:id/review')
  @ApiOperation({
    summary: 'Aprova ou recusa candidatura a Colaborador com audit_logs e e-mail transacional',
  })
  reviewCollaboratorApplication(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: AdminReviewCollaboratorAppDto,
  ) {
    return this.adminService.reviewCollaboratorApplication(extractMeta(req), id, dto);
  }

  @Post('certificates/verify')
  @ApiOperation({ summary: 'Verifica autenticidade de código hash de certificado' })
  verifyCertificate(@Body() dto: AdminVerifyCertificateDto) {
    return this.adminService.verifyCertificateHash(dto.certificateHash);
  }

  @Post('certificates/revoke')
  @ApiOperation({ summary: 'Invalida código hash de certificado emitido' })
  revokeCertificate(@Req() req: AuthenticatedRequest, @Body() dto: AdminRevokeCertificateDto) {
    return this.adminService.revokeCertificateHash(extractMeta(req), dto);
  }

  @Post('units/:id/moderate')
  @ApiOperation({ summary: 'Suspende Unidade publicada ou reabre para nova curadoria' })
  moderateUnit(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: AdminModerateUnitDto,
  ) {
    return this.adminService.moderateStudyUnit(extractMeta(req), id, dto);
  }

  // ==========================================
  // PÁGINA 4 — CATÁLOGO ACADÊMICO, UNIVERSIDADES & MEC
  // ==========================================

  @Get('catalog')
  @ApiOperation({ summary: 'Status MEC/INEP, vínculos institucionais, PPCs e fontes globais' })
  getCatalogOverview() {
    return this.adminService.getCatalogOverview();
  }

  @Post('catalog/sync-mec')
  @ApiOperation({ summary: 'Sincroniza base oficial e-MEC / INEP de IES e cursos' })
  syncMecCatalog(@Req() req: AuthenticatedRequest) {
    return this.adminService.syncMecCatalog(extractMeta(req));
  }

  @Post('catalog/requests/:kind/:id/review')
  @ApiOperation({ summary: 'Aprova ou recusa solicitação de vínculo institucional' })
  reviewInstitutionalRequest(
    @Req() req: AuthenticatedRequest,
    @Param('kind') kind: 'claim' | 'membership',
    @Param('id') id: string,
    @Body() dto: AdminReviewUniversityClaimDto,
  ) {
    return this.adminService.reviewInstitutionalRequest(extractMeta(req), kind, id, dto);
  }

  @Patch('catalog/sources/:id')
  @ApiOperation({ summary: 'Atualiza status operacional de repositório/API global' })
  updateSourceStatus(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: AdminUpdateSourceDto,
  ) {
    return this.adminService.updateSourceStatus(extractMeta(req), id, dto);
  }

  @Patch('catalog/blocked-domains')
  @ApiOperation({ summary: 'Atualiza lista global de domínios bloqueados anti-spam' })
  updateBlockedDomains(
    @Req() req: AuthenticatedRequest,
    @Body() dto: AdminUpdateBlockedDomainsDto,
  ) {
    return this.adminService.updateBlockedDomains(extractMeta(req), dto);
  }

  @Get('catalog/source-requests')
  @ApiOperation({ summary: 'Lista solicitações de novas fontes primárias enviadas no Wizard' })
  listSourceRequests(@Query('status') status?: string) {
    return this.adminService.listSourceRequests(status);
  }

  @Post('catalog/source-requests/:id/test')
  @ApiOperation({ summary: 'Testa conectividade e formato da URL/feed solicitada' })
  testSourceRequestUrl(@Param('id') id: string) {
    return this.adminService.testSourceRequestUrl(id);
  }

  @Post('catalog/source-requests/:id/review')
  @ApiOperation({
    summary: 'Homologa (adiciona ao catálogo oficial) ou recusa solicitação de nova fonte com notificação por e-mail',
  })
  reviewSourceRequest(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: AdminReviewSourceRequestDto,
  ) {
    return this.adminService.reviewSourceRequest(extractMeta(req), id, dto);
  }

  // ==========================================
  // PÁGINA 5 — USUÁRIOS, PERFIS & RBAC
  // ==========================================

  @Get('users')
  @ApiOperation({ summary: 'Tabela paginada e filtrável de usuários e perfis RBAC' })
  listUsers(
    @Query('q') q?: string,
    @Query('role') role?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.adminService.listUsers({
      q,
      role,
      status,
      page: page ? Number.parseInt(page, 10) : 1,
      pageSize: pageSize ? Number.parseInt(pageSize, 10) : 20,
    });
  }

  @Get('users/:id')
  @ApiOperation({ summary: 'Detalhes completos do usuário para Drawer administrativo' })
  getUserDetail(@Param('id') id: string) {
    return this.adminService.getUserDetail(id);
  }

  @Patch('users/:id/role')
  @ApiOperation({ summary: 'Altera papéis/permissões RBAC (protege último Superadmin ativo)' })
  updateUserRole(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: AdminUpdateUserRoleDto,
  ) {
    return this.adminService.updateUserRole(extractMeta(req), id, dto);
  }

  @Patch('users/:id/status')
  @ApiOperation({ summary: 'Suspende ou reativa conta de usuário' })
  updateUserStatus(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: AdminUpdateUserStatusDto,
  ) {
    return this.adminService.updateUserStatus(extractMeta(req), id, dto);
  }

  @Post('users/:id/verify-email')
  @ApiOperation({ summary: 'Força verificação de e-mail da conta' })
  forceVerifyEmail(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.adminService.forceVerifyUserEmail(extractMeta(req), id);
  }

  @Post('users/:id/reset-password-link')
  @ApiOperation({ summary: 'Dispara link de redefinição de senha para o usuário' })
  sendPasswordResetLink(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.adminService.triggerUserPasswordReset(extractMeta(req), id);
  }

  // ==========================================
  // PÁGINA 6 — REDE FEDERADA SELF-HOSTED & PLANOS CLOUD
  // ==========================================

  @Get('federation')
  @UseGuards(HubOnlyGuard)
  @ApiOperation({ summary: 'Instâncias Self-Hosted opt-in e configuração de Planos Cloud (exclusivo Hub Central)' })
  getFederationOverview() {
    return this.adminService.getFederationOverview();
  }

  @Post('federation/instances')
  @UseGuards(HubOnlyGuard)
  @ApiOperation({ summary: 'Registra instância Self-Hosted opt-in e emite token de federação (exclusivo Hub Central)' })
  createFederatedInstance(
    @Req() req: AuthenticatedRequest,
    @Body() dto: AdminCreateFederatedInstanceDto,
  ) {
    return this.adminService.createFederatedInstance(extractMeta(req), dto);
  }

  @Post('federation/instances/:id/revoke')
  @UseGuards(HubOnlyGuard)
  @ApiOperation({ summary: 'Revoga token e suspende sincronização de instância federada (exclusivo Hub Central)' })
  revokeFederatedInstance(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: AdminRevokeFederatedInstanceDto,
  ) {
    return this.adminService.revokeFederatedInstance(extractMeta(req), id, dto);
  }

  @Patch('federation/plans')
  @UseGuards(HubOnlyGuard)
  @ApiOperation({ summary: 'Configura limites globais Free vs. Cloud e sincronização LGPD (exclusivo Hub Central)' })
  updateCloudPlans(@Req() req: AuthenticatedRequest, @Body() dto: AdminUpdateCloudPlansDto) {
    return this.adminService.updateCloudPlans(extractMeta(req), dto);
  }

  @Post('federation/sponsored-quota')
  @UseGuards(HubOnlyGuard)
  @ApiOperation({ summary: 'Atribui cota patrocinada Cloud a grupo de pesquisa / PET (exclusivo Hub Central)' })
  assignSponsoredQuota(
    @Req() req: AuthenticatedRequest,
    @Body() dto: AdminAssignSponsoredQuotaDto,
  ) {
    return this.adminService.assignSponsoredQuota(extractMeta(req), dto);
  }

  // ==========================================
  // PÁGINA 7 — INFRAESTRUTURA, IA & AUDITORIA IMUTÁVEL
  // ==========================================

  @Get('infrastructure')
  @ApiOperation({ summary: 'Limites de IA, audit_logs completos e integration_logs' })
  getInfrastructureOverview(
    @Query('actor') actor?: string,
    @Query('action') action?: string,
    @Query('targetType') targetType?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('limit') limit?: string,
  ) {
    return this.adminService.getInfrastructureOverview({
      actor,
      action,
      targetType,
      fromDate,
      toDate,
      limit: limit ? Number.parseInt(limit, 10) : 100,
    });
  }

  @Patch('infrastructure/ai-limits')
  @ApiOperation({ summary: 'Atualiza teto diário em USD (circuit breaker) e modelos padrão de IA' })
  updateAiLimits(@Req() req: AuthenticatedRequest, @Body() dto: AdminUpdateAiLimitsDto) {
    return this.adminService.updateAiLimits(extractMeta(req), dto);
  }

  @Get('audit/export')
  @ApiOperation({ summary: 'Exportação aberta da trilha completa de auditoria em JSON ou CSV' })
  async exportAudit(
    @Query('format') format?: string,
    @Query('actor') actor?: string,
    @Query('action') action?: string,
    @Query('targetType') targetType?: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const data = await this.adminService.getInfrastructureOverview({
      actor,
      action,
      targetType,
      limit: 250,
    });
    if (format === 'csv' && res) {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="ementaris-superadmin-audit.csv"');
      return this.adminService.toFullAuditCsv(data.auditLogs);
    }
    return data.auditLogs;
  }
}
