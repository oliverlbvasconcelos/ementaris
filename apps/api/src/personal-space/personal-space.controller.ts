import { Body, Controller, Delete, Get, Inject, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard';
import { CreatePersonalResourceDto } from './personal-space.dto';
import { PersonalSpaceService } from './personal-space.service';

@ApiTags('personal-space')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('personal-space')
export class PersonalSpaceController {
  constructor(
    @Inject(PersonalSpaceService) private readonly personalSpaceService: PersonalSpaceService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Lista espaço pessoal e recursos privados do usuário autenticado' })
  getMySpace(@Req() req: AuthenticatedRequest) {
    return this.personalSpaceService.getMySpace(req.auth.user.id);
  }

  @Post('resources')
  @ApiOperation({ summary: 'Cria recurso privado no espaço pessoal do usuário' })
  createResource(@Req() req: AuthenticatedRequest, @Body() dto: CreatePersonalResourceDto) {
    return this.personalSpaceService.createResource(req.auth.user.id, dto);
  }

  @Delete('resources/:resourceId')
  @ApiOperation({ summary: 'Remove recurso privado do próprio espaço pessoal' })
  deleteResource(@Req() req: AuthenticatedRequest, @Param('resourceId') resourceId: string) {
    return this.personalSpaceService.deleteResource(req.auth.user.id, resourceId);
  }
}
