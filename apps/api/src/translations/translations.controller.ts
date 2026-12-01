import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard';
import { TranslateContentDto } from './translations.dto';
import { TranslationsService } from './translations.service';

@ApiTags('translations')
@Controller('translations')
@UseGuards(AuthGuard)
@ApiBearerAuth()
export class TranslationsController {
  constructor(
    @Inject(TranslationsService) private readonly translationsService: TranslationsService,
  ) {}

  @Post('translate')
  @ApiOperation({
    summary:
      'Gera tradução derivada sob demanda preservando integralmente o conteúdo original e registrando proveniência',
  })
  translate(@Req() req: AuthenticatedRequest, @Body() dto: TranslateContentDto) {
    return this.translationsService.translateContent(req.auth.user.id, dto);
  }

  @Get()
  @ApiOperation({
    summary: 'Lista traduções derivadas do usuário para uma entidade específica',
  })
  listForEntity(
    @Req() req: AuthenticatedRequest,
    @Query('entityType') entityType: string,
    @Query('entityId') entityId: string,
    @Query('targetLocale') targetLocale?: string,
  ) {
    return this.translationsService.listForEntity(
      req.auth.user.id,
      entityType,
      entityId,
      targetLocale,
    );
  }

  @Get('history')
  @ApiOperation({
    summary: 'Lista registro histórico de traduções solicitadas pelo usuário',
  })
  listHistory(@Req() req: AuthenticatedRequest) {
    return this.translationsService.listHistory(req.auth.user.id);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Remove apenas a tradução derivada, sem alterar o conteúdo original',
  })
  remove(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.translationsService.removeTranslation(req.auth.user.id, id);
  }
}
