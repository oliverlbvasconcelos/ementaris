import { Body, Controller, Get, Inject, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard';
import {
  CreateCommunityResourceDto,
  PublishResourceDto,
  RateResourceDto,
  SearchCommunityDto,
  UnpublishResourceDto,
} from './community.dto';
import { CommunityService } from './community.service';

@ApiTags('community')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('community')
export class CommunityController {
  constructor(@Inject(CommunityService) private readonly communityService: CommunityService) {}

  @Post('resources')
  @ApiOperation({ summary: 'Cria recurso privado (por padrão PRIVATE/DRAFT)' })
  createResource(@Req() req: AuthenticatedRequest, @Body() dto: CreateCommunityResourceDto) {
    return this.communityService.createResource(req.auth.user.id, dto);
  }

  @Get('my-resources')
  @ApiOperation({ summary: 'Lista recursos criados pelo usuário autenticado' })
  listMyResources(@Req() req: AuthenticatedRequest) {
    return this.communityService.listMyResources(req.auth.user.id);
  }

  @Get('discover')
  @ApiOperation({ summary: 'Busca recursos publicados voluntariamente na comunidade' })
  discoverPublicResources(@Req() req: AuthenticatedRequest, @Query() query: SearchCommunityDto) {
    return this.communityService.discoverPublicResources(req.auth.user.id, query);
  }

  @Post('resources/:resourceId/publish')
  @ApiOperation({ summary: 'Publica recurso voluntariamente com validação de privacidade' })
  publishResource(
    @Req() req: AuthenticatedRequest,
    @Param('resourceId') resourceId: string,
    @Body() dto: PublishResourceDto,
  ) {
    return this.communityService.publishResource(req.auth.user.id, resourceId, dto);
  }

  @Post('resources/:resourceId/unpublish')
  @ApiOperation({ summary: 'Retira publicação da comunidade preservando atribuição em cópias' })
  unpublishResource(
    @Req() req: AuthenticatedRequest,
    @Param('resourceId') resourceId: string,
    @Body() dto: UnpublishResourceDto,
  ) {
    return this.communityService.unpublishResource(req.auth.user.id, resourceId, dto);
  }

  @Post('resources/:resourceId/rate')
  @ApiOperation({ summary: 'Avalia recurso publicado na comunidade (1 a 5)' })
  rateResource(
    @Req() req: AuthenticatedRequest,
    @Param('resourceId') resourceId: string,
    @Body() dto: RateResourceDto,
  ) {
    return this.communityService.rateResource(req.auth.user.id, resourceId, dto);
  }

  @Post('resources/:resourceId/bookmark')
  @ApiOperation({ summary: 'Salva ou remove dos favoritos um recurso publicado' })
  toggleBookmark(@Req() req: AuthenticatedRequest, @Param('resourceId') resourceId: string) {
    return this.communityService.toggleBookmark(req.auth.user.id, resourceId);
  }

  @Post('resources/:resourceId/copy')
  @ApiOperation({ summary: 'Copia recurso publicado para o espaço pessoal preservando autoria' })
  copyToPersonalSpace(@Req() req: AuthenticatedRequest, @Param('resourceId') resourceId: string) {
    return this.communityService.copyToPersonalSpace(req.auth.user.id, resourceId);
  }

  @Get('my-copies')
  @ApiOperation({ summary: 'Lista cópias realizadas com atribuição ao autor original' })
  listMyCopies(@Req() req: AuthenticatedRequest) {
    return this.communityService.listMyCopies(req.auth.user.id);
  }
}
