import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard';
import { MAX_DOCUMENT_BYTES } from './document-parser';
import {
  ApproveDocumentDto,
  RejectDocumentDto,
  UpdateExtractionItemsDto,
} from './documents.dto';
import { DocumentsService } from './documents.service';

@ApiTags('documents')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('organizations/:orgId/documents')
export class DocumentsController {
  constructor(@Inject(DocumentsService) private readonly documentsService: DocumentsService) {}

  @Post('import')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Importa PDF, DOCX, CSV ou XLSX de PPC, extrai e compara com PPC base' })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_DOCUMENT_BYTES },
    }),
  )
  uploadAndExtract(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Query('programId') programId?: string,
    @Query('baseCurriculumId') baseCurriculumId?: string,
    @Body('programId') bodyProgramId?: string,
    @Body('baseCurriculumId') bodyBaseCurriculumId?: string,
  ) {
    if (!file) {
      throw new BadRequestException('File field "file" is required');
    }
    return this.documentsService.uploadAndExtract(req.auth.user.id, orgId, file, {
      programId: programId || bodyProgramId,
      baseCurriculumId: baseCurriculumId || bodyBaseCurriculumId,
    });
  }

  @Get()
  @ApiOperation({ summary: 'Lista histórico de documentos importados da organização' })
  listDocuments(@Req() req: AuthenticatedRequest, @Param('orgId') orgId: string) {
    return this.documentsService.listDocuments(req.auth.user.id, orgId);
  }

  @Get(':documentId')
  @ApiOperation({ summary: 'Detalha documento importado, extração, comparação e revisões' })
  getDocument(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('documentId') documentId: string,
  ) {
    return this.documentsService.getDocument(req.auth.user.id, orgId, documentId);
  }

  @Patch(':documentId/items')
  @ApiOperation({ summary: 'Atualiza itens extraídos após revisão humana e recalcula diff' })
  updateExtractionItems(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('documentId') documentId: string,
    @Body() dto: UpdateExtractionItemsDto,
  ) {
    return this.documentsService.updateExtractionItems(
      req.auth.user.id,
      orgId,
      documentId,
      dto,
    );
  }

  @Post(':documentId/approve')
  @ApiOperation({ summary: 'Aprova documento revisado e gera nova versão de PPC (DRAFT)' })
  approveDocument(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('documentId') documentId: string,
    @Body() dto: ApproveDocumentDto,
  ) {
    return this.documentsService.approveDocument(req.auth.user.id, orgId, documentId, dto);
  }

  @Post(':documentId/reject')
  @ApiOperation({ summary: 'Rejeita importação documental' })
  rejectDocument(
    @Req() req: AuthenticatedRequest,
    @Param('orgId') orgId: string,
    @Param('documentId') documentId: string,
    @Body() dto: RejectDocumentDto,
  ) {
    return this.documentsService.rejectDocument(req.auth.user.id, orgId, documentId, dto);
  }
}
