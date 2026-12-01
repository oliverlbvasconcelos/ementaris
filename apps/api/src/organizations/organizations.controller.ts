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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard';
import {
  AcceptInvitationDto,
  CreateInvitationDto,
  CreateOrganizationDto,
  CreateUniversityClaimDto,
  DecideMembershipRequestDto,
  RequestMembershipDto,
  UpdateMemberRoleDto,
} from './organizations.dto';
import { OrganizationsService } from './organizations.service';

@ApiTags('organizations')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('organizations')
export class OrganizationsController {
  constructor(
    @Inject(OrganizationsService) private readonly organizationsService: OrganizationsService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Cria organização e atribui papel ADMIN ao criador' })
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateOrganizationDto) {
    return this.organizationsService.createOrganization(req.auth.user.id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Busca diretório de organizações' })
  listDirectory(@Req() req: AuthenticatedRequest, @Query('q') q?: string) {
    return this.organizationsService.listDirectory(req.auth.user.id, q);
  }

  @Get('mine')
  @ApiOperation({ summary: 'Lista organizações em que o usuário possui vínculo ativo' })
  listMine(@Req() req: AuthenticatedRequest) {
    return this.organizationsService.listMine(req.auth.user.id);
  }

  @Post(':orgId/requests')
  @ApiOperation({ summary: 'Solicita vínculo em uma organização (STUDENT/FACULTY/CURATOR)' })
  requestMembership(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Body() dto: RequestMembershipDto,
  ) {
    return this.organizationsService.requestMembership(req.auth.user.id, orgId, dto, {
      headers: req.headers,
      protocol: req.protocol,
    });
  }

  @Get(':orgId/requests')
  @ApiOperation({ summary: 'Lista solicitações de vínculo (apenas ADMIN da organização)' })
  listRequests(@Req() req: AuthenticatedRequest, @Param('orgId') orgId: string) {
    return this.organizationsService.listRequests(req.auth.user.id, orgId);
  }

  @Post(':orgId/requests/:requestId/decide')
  @ApiOperation({ summary: 'Aprova ou recusa solicitação de vínculo (apenas ADMIN)' })
  decideRequest(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('requestId') requestId: string,
    @Body() dto: DecideMembershipRequestDto,
  ) {
    return this.organizationsService.decideRequest(req.auth.user.id, orgId, requestId, dto, {
      headers: req.headers,
      protocol: req.protocol,
    });
  }

  @Post(':orgId/invitations')
  @ApiOperation({ summary: 'Gera convite de ingresso na organização (apenas ADMIN)' })
  createInvitation(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Body() dto: CreateInvitationDto,
  ) {
    return this.organizationsService.createInvitation(req.auth.user.id, orgId, dto);
  }

  @Post('invitations/accept')
  @ApiOperation({ summary: 'Aceita convite de organização por token' })
  acceptInvitation(@Req() req: AuthenticatedRequest, @Body() dto: AcceptInvitationDto) {
    return this.organizationsService.acceptInvitation(
      req.auth.user.id,
      req.auth.user.email,
      dto,
    );
  }

  @Get(':orgId/members')
  @ApiOperation({ summary: 'Lista membros da organização (apenas membros ativos)' })
  listMembers(@Req() req: AuthenticatedRequest, @Param('orgId') orgId: string) {
    return this.organizationsService.listMembers(req.auth.user.id, orgId);
  }

  @Post(':orgId/claim')
  @ApiOperation({
    summary: 'Reivindica gestão institucional (ADMIN/FACULTY) de uma universidade do catálogo e-MEC',
  })
  claimUniversity(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Body() dto: CreateUniversityClaimDto,
  ) {
    return this.organizationsService.createUniversityClaim(req.auth.user.id, orgId, dto);
  }

  @Patch(':orgId/members/:memberId/role')
  @ApiOperation({ summary: 'Altera papel de um membro da organização (apenas ADMIN)' })
  updateMemberRole(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('memberId') memberId: string,
    @Body() dto: UpdateMemberRoleDto,
  ) {
    return this.organizationsService.updateMemberRole(req.auth.user.id, orgId, memberId, dto);
  }
}
