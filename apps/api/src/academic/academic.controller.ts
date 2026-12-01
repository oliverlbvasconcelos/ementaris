import { Body, Controller, Get, Inject, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard';
import {
  AddPrerequisiteDto,
  CreateComponentDto,
  CreateCurriculumVersionDto,
  CreateProgramDto,
  UpdateCurriculumStatusDto,
} from './academic.dto';
import { AcademicService } from './academic.service';

@ApiTags('academic')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('organizations/:orgId')
export class AcademicController {
  constructor(@Inject(AcademicService) private readonly academicService: AcademicService) {}

  @Get('programs')
  @ApiOperation({ summary: 'Lista cursos da organização' })
  listPrograms(@Req() req: AuthenticatedRequest, @Param('orgId') orgId: string) {
    return this.academicService.listPrograms(req.auth.user.id, orgId);
  }

  @Post('programs')
  @ApiOperation({ summary: 'Cria curso na organização (ADMIN ou FACULTY)' })
  createProgram(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Body() dto: CreateProgramDto,
  ) {
    return this.academicService.createProgram(req.auth.user.id, orgId, dto);
  }

  @Get('programs/:programId/curricula')
  @ApiOperation({ summary: 'Lista versões de PPC de um curso' })
  listCurricula(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('programId') programId: string,
  ) {
    return this.academicService.listCurricula(req.auth.user.id, orgId, programId);
  }

  @Post('programs/:programId/curricula')
  @ApiOperation({ summary: 'Cria versão de PPC (ADMIN ou FACULTY)' })
  createCurriculum(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('programId') programId: string,
    @Body() dto: CreateCurriculumVersionDto,
  ) {
    return this.academicService.createCurriculum(req.auth.user.id, orgId, programId, dto);
  }

  @Patch('curricula/:curriculumId/status')
  @ApiOperation({ summary: 'Altera status da versão de PPC (ADMIN apenas)' })
  updateCurriculumStatus(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('curriculumId') curriculumId: string,
    @Body() dto: UpdateCurriculumStatusDto,
  ) {
    return this.academicService.updateCurriculumStatus(
      req.auth.user.id,
      orgId,
      curriculumId,
      dto,
    );
  }

  @Get('curricula/:curriculumId/components')
  @ApiOperation({ summary: 'Lista componentes curriculares, ementas e pré-requisitos' })
  listComponents(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('curriculumId') curriculumId: string,
  ) {
    return this.academicService.listComponents(req.auth.user.id, orgId, curriculumId);
  }

  @Post('curricula/:curriculumId/components')
  @ApiOperation({ summary: 'Adiciona componente curricular e ementa (ADMIN ou FACULTY)' })
  createComponent(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('curriculumId') curriculumId: string,
    @Body() dto: CreateComponentDto,
  ) {
    return this.academicService.createComponent(req.auth.user.id, orgId, curriculumId, dto);
  }

  @Post('components/:componentId/prerequisites')
  @ApiOperation({ summary: 'Associa pré-requisito entre componentes da mesma versão de PPC' })
  addPrerequisite(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('componentId') componentId: string,
    @Body() dto: AddPrerequisiteDto,
  ) {
    return this.academicService.addPrerequisite(req.auth.user.id, orgId, componentId, dto);
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'Consulta trilha de auditoria da organização (ADMIN apenas)' })
  listAuditLogs(@Req() req: AuthenticatedRequest, @Param('orgId') orgId: string) {
    return this.academicService.listAuditLogs(req.auth.user.id, orgId);
  }
}
