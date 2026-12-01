import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard';
import {
  AddCollectionItemDto,
  AddPathStepDto,
  CreateCollectionDto,
  CreateLearningPathDto,
  TogglePathStepDto,
  UpdateLearningPathDto,
} from './learning.dto';
import { LearningService } from './learning.service';

@ApiTags('learning')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('personal-space')
export class LearningController {
  constructor(@Inject(LearningService) private readonly learningService: LearningService) {}

  @Get('collections')
  @ApiOperation({ summary: 'Lista coleções de estudo do espaço pessoal' })
  listCollections(@Req() req: AuthenticatedRequest) {
    return this.learningService.listCollections(req.auth.user.id);
  }

  @Post('collections')
  @ApiOperation({ summary: 'Cria coleção no espaço pessoal' })
  createCollection(@Req() req: AuthenticatedRequest, @Body() dto: CreateCollectionDto) {
    return this.learningService.createCollection(req.auth.user.id, dto);
  }

  @Post('collections/:collectionId/items')
  @ApiOperation({ summary: 'Adiciona item salvo a uma coleção pessoal' })
  addCollectionItem(
    @Req() req: AuthenticatedRequest,
    @Param('collectionId') collectionId: string,
    @Body() dto: AddCollectionItemDto,
  ) {
    return this.learningService.addCollectionItem(req.auth.user.id, collectionId, dto);
  }

  @Delete('collections/:collectionId')
  @ApiOperation({ summary: 'Remove coleção do espaço pessoal' })
  deleteCollection(
    @Req() req: AuthenticatedRequest,
    @Param('collectionId') collectionId: string,
  ) {
    return this.learningService.deleteCollection(req.auth.user.id, collectionId);
  }

  @Get('learning-paths')
  @ApiOperation({ summary: 'Lista trilhas de aprendizagem do espaço pessoal' })
  listPaths(@Req() req: AuthenticatedRequest) {
    return this.learningService.listPaths(req.auth.user.id);
  }

  @Post('learning-paths')
  @ApiOperation({ summary: 'Cria trilha de aprendizagem pessoal (opcionalmente ligada a componente)' })
  createPath(@Req() req: AuthenticatedRequest, @Body() dto: CreateLearningPathDto) {
    return this.learningService.createPath(req.auth.user.id, dto);
  }

  @Patch('learning-paths/:pathId')
  @ApiOperation({ summary: 'Atualiza trilha de aprendizagem pessoal' })
  updatePath(
    @Req() req: AuthenticatedRequest,
    @Param('pathId') pathId: string,
    @Body() dto: UpdateLearningPathDto,
  ) {
    return this.learningService.updatePath(req.auth.user.id, pathId, dto);
  }

  @Post('learning-paths/:pathId/steps')
  @ApiOperation({ summary: 'Adiciona etapa a uma trilha de aprendizagem pessoal' })
  addPathStep(
    @Req() req: AuthenticatedRequest,
    @Param('pathId') pathId: string,
    @Body() dto: AddPathStepDto,
  ) {
    return this.learningService.addPathStep(req.auth.user.id, pathId, dto);
  }

  @Patch('learning-paths/steps/:stepId')
  @ApiOperation({ summary: 'Marca etapa da trilha como concluída ou pendente' })
  togglePathStep(
    @Req() req: AuthenticatedRequest,
    @Param('stepId') stepId: string,
    @Body() dto: TogglePathStepDto,
  ) {
    return this.learningService.togglePathStep(req.auth.user.id, stepId, dto);
  }
}
