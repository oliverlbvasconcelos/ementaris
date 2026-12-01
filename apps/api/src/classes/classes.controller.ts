import { Body, Controller, Get, Inject, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard';
import {
  AddClassMemberDto,
  CreateActivityDto,
  CreateClassDto,
  CreateMaterialDto,
  InviteClassStudentsDto,
  JoinClassByInviteDto,
} from './classes.dto';
import { ClassesService } from './classes.service';

@ApiTags('classes')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller()
export class ClassesController {
  constructor(@Inject(ClassesService) private readonly classesService: ClassesService) {}

  @Get('classes/mine')
  @ApiOperation({ summary: 'Lista todas as turmas do usuário em todas as organizações vinculadas' })
  listMyClasses(@Req() req: AuthenticatedRequest) {
    return this.classesService.listMyClasses(req.auth.user.id);
  }

  @Get('organizations/:orgId/classes')
  @ApiOperation({ summary: 'Lista turmas da organização' })
  listClasses(@Req() req: AuthenticatedRequest, @Param('orgId') orgId: string) {
    return this.classesService.listClasses(req.auth.user.id, orgId);
  }

  @Post('organizations/:orgId/classes')
  @ApiOperation({ summary: 'Cria turma na organização (ADMIN ou FACULTY)' })
  createClass(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Body() dto: CreateClassDto,
  ) {
    return this.classesService.createClass(req.auth.user.id, orgId, dto);
  }

  @Post('classes/join')
  @ApiOperation({ summary: 'Ingressa em turma via código de convite (membro da mesma org)' })
  joinByInviteCode(@Req() req: AuthenticatedRequest, @Body() dto: JoinClassByInviteDto) {
    return this.classesService.joinByInviteCode(req.auth.user.id, dto);
  }

  @Get('organizations/:orgId/classes/:classId/members')
  @ApiOperation({ summary: 'Lista membros da turma' })
  listClassMembers(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('classId') classId: string,
  ) {
    return this.classesService.listClassMembers(req.auth.user.id, orgId, classId);
  }

  @Post('organizations/:orgId/classes/:classId/members')
  @ApiOperation({ summary: 'Adiciona membro da organização à turma (docente ou admin)' })
  addClassMember(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('classId') classId: string,
    @Body() dto: AddClassMemberDto,
  ) {
    return this.classesService.addClassMember(req.auth.user.id, orgId, classId, dto);
  }

  @Post('organizations/:orgId/classes/:classId/invitations')
  @ApiOperation({ summary: 'Envia convite por e-mail para estudantes ingressarem na turma' })
  inviteStudents(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('classId') classId: string,
    @Body() dto: InviteClassStudentsDto,
  ) {
    return this.classesService.inviteStudentsByEmail(
      req.auth.user.id,
      orgId,
      classId,
      dto,
      { headers: req.headers, protocol: req.protocol },
    );
  }

  @Get('organizations/:orgId/classes/:classId/materials')
  @ApiOperation({ summary: 'Consulta materiais didáticos autorizados da turma' })
  listMaterials(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('classId') classId: string,
  ) {
    return this.classesService.listMaterials(req.auth.user.id, orgId, classId);
  }

  @Post('organizations/:orgId/classes/:classId/materials')
  @ApiOperation({ summary: 'Disponibiliza material didático na turma (docente ou admin)' })
  createMaterial(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('classId') classId: string,
    @Body() dto: CreateMaterialDto,
  ) {
    return this.classesService.createMaterial(req.auth.user.id, orgId, classId, dto);
  }

  @Get('organizations/:orgId/classes/:classId/activities')
  @ApiOperation({ summary: 'Consulta atividades orientadoras autorizadas da turma (sem notas/entrega)' })
  listActivities(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('classId') classId: string,
  ) {
    return this.classesService.listActivities(req.auth.user.id, orgId, classId);
  }

  @Post('organizations/:orgId/classes/:classId/activities')
  @ApiOperation({ summary: 'Disponibiliza atividade orientadora na turma (docente ou admin)' })
  createActivity(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('classId') classId: string,
    @Body() dto: CreateActivityDto,
  ) {
    return this.classesService.createActivity(req.auth.user.id, orgId, classId, dto);
  }
}
