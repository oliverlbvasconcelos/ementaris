import {
  Body,
  Controller,
  Delete,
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
  GenerateProposalDto,
  LinkSourceDto,
  ReviewProposalDto,
  UpdateProposalDto,
} from './knowledge.dto';
import { KnowledgeService } from './knowledge.service';

@ApiTags('knowledge')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('organizations/:orgId/knowledge')
export class KnowledgeController {
  constructor(@Inject(KnowledgeService) private readonly knowledgeService: KnowledgeService) {}

  @Post('components/:componentId/links')
  @ApiOperation({ summary: 'Associa referência verificável a um componente curricular' })
  linkSourceToComponent(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('componentId') componentId: string,
    @Body() dto: LinkSourceDto,
  ) {
    return this.knowledgeService.linkSourceToComponent(req.auth.user.id, orgId, componentId, dto);
  }

  @Get('components/:componentId/links')
  @ApiOperation({ summary: 'Lista referências associadas a um componente curricular' })
  listComponentLinks(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('componentId') componentId: string,
  ) {
    return this.knowledgeService.listComponentLinks(req.auth.user.id, orgId, componentId);
  }

  @Delete('links/:linkId')
  @ApiOperation({ summary: 'Remove associação entre fonte e componente' })
  unlinkSource(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('linkId') linkId: string,
  ) {
    return this.knowledgeService.unlinkSource(req.auth.user.id, orgId, linkId);
  }

  @Get('components/:componentId/analysis')
  @ApiOperation({ summary: 'Executa classificação temática e detecção de lacunas do componente' })
  analyzeComponent(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('componentId') componentId: string,
  ) {
    return this.knowledgeService.analyzeComponent(req.auth.user.id, orgId, componentId);
  }

  @Post('components/:componentId/proposals')
  @ApiOperation({
    summary: 'Gera proposta rastreável de atualização curricular distinguindo fonte, inferência e IA',
  })
  generateProposal(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('componentId') componentId: string,
    @Body() dto: GenerateProposalDto,
  ) {
    return this.knowledgeService.generateProposal(req.auth.user.id, orgId, componentId, dto);
  }

  @Get('proposals')
  @ApiOperation({ summary: 'Lista propostas geradas na organização' })
  listProposals(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Query('componentId') componentId?: string,
  ) {
    return this.knowledgeService.listProposals(req.auth.user.id, orgId, componentId);
  }

  @Patch('proposals/:proposalId')
  @ApiOperation({ summary: 'Edita proposta curricular antes da aprovação docente' })
  updateProposal(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('proposalId') proposalId: string,
    @Body() dto: UpdateProposalDto,
  ) {
    return this.knowledgeService.updateProposal(req.auth.user.id, orgId, proposalId, dto);
  }

  @Post('proposals/:proposalId/review')
  @ApiOperation({ summary: 'Aprova (e opcionalmente aplica) ou rejeita proposta curricular' })
  reviewProposal(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('proposalId') proposalId: string,
    @Body() dto: ReviewProposalDto,
  ) {
    return this.knowledgeService.reviewProposal(req.auth.user.id, orgId, proposalId, dto);
  }
}
