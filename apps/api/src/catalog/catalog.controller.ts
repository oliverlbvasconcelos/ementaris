import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CatalogService } from './catalog.service';

@ApiTags('catalog')
@Controller('catalog')
export class CatalogController {
  constructor(@Inject(CatalogService) private readonly catalogService: CatalogService) {}

  @Get('universities')
  @ApiOperation({
    summary: 'Lista paginada de IES oficiais (e-MEC / INEP) com busca instantânea sem acentos',
  })
  @ApiQuery({ name: 'q', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'uf', required: false })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'organizationType', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  listUniversities(
    @Query('q') q?: string,
    @Query('search') search?: string,
    @Query('uf') uf?: string,
    @Query('category') category?: string,
    @Query('organizationType') organizationType?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const effectiveQ = search?.trim() || q?.trim() || undefined;
    return this.catalogService.listUniversities({
      q: effectiveQ,
      uf,
      category,
      organizationType,
      status,
      page: page ? Number.parseInt(page, 10) : undefined,
      limit: limit ? Number.parseInt(limit, 10) : undefined,
    });
  }

  @Get('universities/:id/courses')
  @ApiOperation({
    summary: 'Lista paginada de cursos de graduação de uma IES específica (por ID ou código e-MEC)',
  })
  listUniversityCourses(
    @Param('id') id: string,
    @Query('q') q?: string,
    @Query('search') search?: string,
    @Query('modality') modality?: string,
    @Query('degree') degree?: string,
    @Query('area') area?: string,
    @Query('uf') uf?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const effectiveQ = search?.trim() || q?.trim() || undefined;
    return this.catalogService.listUniversityCourses(id, {
      q: effectiveQ,
      modality,
      degree,
      area,
      uf,
      status,
      page: page ? Number.parseInt(page, 10) : undefined,
      limit: limit ? Number.parseInt(limit, 10) : undefined,
    });
  }

  @Get('courses')
  @ApiOperation({
    summary: 'Busca paginada global de cursos de graduação do Brasil (e-MEC / INEP)',
  })
  listCourses(
    @Query('q') q?: string,
    @Query('search') search?: string,
    @Query('uf') uf?: string,
    @Query('category') category?: string,
    @Query('modality') modality?: string,
    @Query('degree') degree?: string,
    @Query('area') area?: string,
    @Query('universityId') universityId?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const effectiveQ = search?.trim() || q?.trim() || undefined;
    return this.catalogService.listCourses({
      q: effectiveQ,
      uf,
      category,
      modality,
      degree,
      area,
      universityId,
      status,
      page: page ? Number.parseInt(page, 10) : undefined,
      limit: limit ? Number.parseInt(limit, 10) : undefined,
    });
  }
}

