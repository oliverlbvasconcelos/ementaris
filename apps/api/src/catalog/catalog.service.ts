import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CatalogCourseItem,
  CatalogUniversitiesResponse,
  CatalogUniversityCoursesResponse,
  CatalogUniversityItem,
  PaginatedCatalogResponse,
} from '@ementaris/types';
import { PrismaService } from '../prisma/prisma.service';

export interface ListUniversitiesParams {
  q?: string;
  uf?: string;
  category?: string;
  organizationType?: string;
  status?: string;
  page?: number;
  limit?: number;
}

export interface ListCoursesParams {
  q?: string;
  uf?: string;
  category?: string;
  modality?: string;
  degree?: string;
  area?: string;
  universityId?: string;
  status?: string;
  page?: number;
  limit?: number;
}

interface RawUniversityRow {
  id: string;
  name: string;
  slug: string;
  acronym: string | null;
  mec_ies_code: number | null;
  category: string | null;
  organization_type: string | null;
  uf: string | null;
  municipality: string | null;
  municipality_ibge_code: string | null;
  status: string;
  source: string | null;
  description: string | null;
  courses_count: bigint | number;
  curricula_count: bigint | number;
  has_admin: boolean;
}

interface RawCourseRow {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  degree_level: string;
  mec_course_code: number | null;
  degree: string | null;
  modality: string | null;
  cine_area_code: string | null;
  cine_area_name: string | null;
  ementaris_area_slug: string | null;
  uf: string | null;
  municipality: string | null;
  status: string;
  source: string | null;
  curricula_count: bigint | number;
  uni_id?: string;
  uni_name?: string;
  uni_acronym?: string | null;
  uni_mec_ies_code?: number | null;
  uni_category?: string | null;
  uni_uf?: string | null;
  uni_municipality?: string | null;
}

function clampPagination(pageRaw?: number, limitRaw?: number): { page: number; limit: number; offset: number } {
  const page = Number.isFinite(pageRaw) && (pageRaw ?? 0) >= 1 ? Math.floor(pageRaw!) : 1;
  const limit = Number.isFinite(limitRaw) && (limitRaw ?? 0) >= 1 ? Math.min(Math.floor(limitRaw!), 100) : 24;
  return { page, limit, offset: (page - 1) * limit };
}

function mapUniversityRow(r: RawUniversityRow): CatalogUniversityItem {
  return {
    id: r.id,
    name: r.name,
    slug: r.slug,
    acronym: r.acronym,
    mecIesCode: r.mec_ies_code,
    category: r.category,
    organizationType: r.organization_type,
    uf: r.uf ? r.uf.trim() : null,
    municipality: r.municipality,
    municipalityIbgeCode: r.municipality_ibge_code,
    status: r.status,
    source: r.source,
    description: r.description,
    coursesCount: Number(r.courses_count || 0),
    curriculaCount: Number(r.curricula_count || 0),
    hasInstitutionalAdmin: Boolean(r.has_admin),
  };
}

function mapCourseRow(r: RawCourseRow, includeUniversity: boolean): CatalogCourseItem {
  const item: CatalogCourseItem = {
    id: r.id,
    organizationId: r.organization_id,
    code: r.code,
    name: r.name,
    degreeLevel: r.degree_level,
    mecCourseCode: r.mec_course_code,
    degree: r.degree,
    modality: r.modality,
    cineAreaCode: r.cine_area_code,
    cineAreaName: r.cine_area_name,
    ementarisAreaSlug: r.ementaris_area_slug,
    uf: r.uf ? r.uf.trim() : null,
    municipality: r.municipality,
    status: r.status,
    source: r.source,
    curriculaCount: Number(r.curricula_count || 0),
  };

  if (includeUniversity && r.uni_id && r.uni_name) {
    item.university = {
      id: r.uni_id,
      name: r.uni_name,
      acronym: r.uni_acronym ?? null,
      mecIesCode: r.uni_mec_ies_code ?? null,
      category: r.uni_category ?? null,
      uf: r.uni_uf ? r.uni_uf.trim() : null,
      municipality: r.uni_municipality ?? null,
    };
  }

  return item;
}

@Injectable()
export class CatalogService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async listUniversities(params: ListUniversitiesParams): Promise<CatalogUniversitiesResponse> {
    const { page, limit, offset } = clampPagination(params.page, params.limit);
    const whereClauses: string[] = [`o."is_demo" = false`];
    const queryValues: unknown[] = [];

    const statusFilter = (params.status || 'active').trim().toLowerCase();
    if (statusFilter && statusFilter !== 'all') {
      queryValues.push(statusFilter);
      whereClauses.push(`o."status" = $${queryValues.length}`);
    }

    if (params.uf && params.uf.trim()) {
      queryValues.push(params.uf.trim().toUpperCase().slice(0, 2));
      whereClauses.push(`o."uf" = $${queryValues.length}`);
    }

    if (params.category && params.category.trim()) {
      queryValues.push(params.category.trim());
      whereClauses.push(`o."category" = $${queryValues.length}`);
    }

    if (params.organizationType && params.organizationType.trim()) {
      queryValues.push(params.organizationType.trim());
      whereClauses.push(`o."organization_type" = $${queryValues.length}`);
    }

    let orderByRankClause = '';
    if (params.q && params.q.trim()) {
      const qTrim = params.q.trim();
      const pattern = `%${qTrim}%`;
      queryValues.push(pattern);
      const pIdx = queryValues.length;
      queryValues.push(qTrim);
      const exactIdx = queryValues.length;

      whereClauses.push(`(
        lower(public.f_unaccent(o."name")) LIKE lower(public.f_unaccent($${pIdx}))
        OR lower(public.f_unaccent(COALESCE(o."acronym", ''))) LIKE lower(public.f_unaccent($${pIdx}))
        OR lower(public.f_unaccent(COALESCE(o."municipality", ''))) LIKE lower(public.f_unaccent($${pIdx}))
        OR CAST(o."mec_ies_code" AS TEXT) = $${exactIdx}
      )`);

      orderByRankClause = `CASE
        WHEN lower(public.f_unaccent(COALESCE(o."acronym", ''))) = lower(public.f_unaccent($${exactIdx})) THEN 1
        WHEN lower(public.f_unaccent(o."name")) LIKE lower(public.f_unaccent($${exactIdx})) || '%' THEN 2
        ELSE 3
      END ASC,`;
    }

    const whereSql = whereClauses.join(' AND ');

    const countRows = await this.prisma.$queryRawUnsafe<Array<{ total: bigint }>>(
      `SELECT COUNT(*)::bigint AS total FROM "organizations" o WHERE ${whereSql}`,
      ...queryValues,
    );
    const total = Number(countRows[0]?.total ?? 0);

    const limitParamIdx = queryValues.length + 1;
    const offsetParamIdx = queryValues.length + 2;

    const rows = await this.prisma.$queryRawUnsafe<RawUniversityRow[]>(
      `
      SELECT
        o."id",
        o."name",
        o."slug",
        o."acronym",
        o."mec_ies_code",
        o."category",
        o."organization_type",
        o."uf",
        o."municipality",
        o."municipality_ibge_code",
        o."status",
        o."source",
        o."description",
        (SELECT COUNT(*) FROM "academic_programs" ap WHERE ap."organization_id" = o."id" AND ap."status" = 'active') AS courses_count,
        (SELECT COUNT(*) FROM "curriculum_versions" cv WHERE cv."organization_id" = o."id") AS curricula_count,
        EXISTS(
          SELECT 1 FROM "organization_memberships" om
          WHERE om."organization_id" = o."id" AND om."role" = 'ADMIN' AND om."status" = 'ACTIVE'
        ) AS has_admin
      FROM "organizations" o
      WHERE ${whereSql}
      ORDER BY
        ${orderByRankClause}
        (CASE WHEN o."mec_ies_code" IS NOT NULL THEN 0 ELSE 1 END) ASC,
        courses_count DESC,
        o."name" ASC
      LIMIT $${limitParamIdx}
      OFFSET $${offsetParamIdx}
      `,
      ...queryValues,
      limit,
      offset,
    );

    return {
      items: rows.map(mapUniversityRow),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async listUniversityCourses(
    idOrMecCode: string,
    params: ListCoursesParams,
  ): Promise<CatalogUniversityCoursesResponse> {
    const numericCode = /^\d+$/.test(idOrMecCode) ? Number.parseInt(idOrMecCode, 10) : null;

    const uniRows = await this.prisma.$queryRawUnsafe<RawUniversityRow[]>(
      `
      SELECT
        o."id",
        o."name",
        o."slug",
        o."acronym",
        o."mec_ies_code",
        o."category",
        o."organization_type",
        o."uf",
        o."municipality",
        o."municipality_ibge_code",
        o."status",
        o."source",
        o."description",
        (SELECT COUNT(*) FROM "academic_programs" ap WHERE ap."organization_id" = o."id" AND ap."status" = 'active') AS courses_count,
        (SELECT COUNT(*) FROM "curriculum_versions" cv WHERE cv."organization_id" = o."id") AS curricula_count,
        EXISTS(
          SELECT 1 FROM "organization_memberships" om
          WHERE om."organization_id" = o."id" AND om."role" = 'ADMIN' AND om."status" = 'ACTIVE'
        ) AS has_admin
      FROM "organizations" o
      WHERE o."is_demo" = false AND (o."id" = $1 ${numericCode !== null ? 'OR o."mec_ies_code" = $2' : ''})
      LIMIT 1
      `,
      ...(numericCode !== null ? [idOrMecCode, numericCode] : [idOrMecCode]),
    );

    const universityRow = uniRows[0];
    if (!universityRow) {
      throw new NotFoundException(`Instituição não encontrada: ${idOrMecCode}`);
    }

    const coursesPage = await this.listCourses({
      ...params,
      universityId: universityRow.id,
    });

    return {
      university: mapUniversityRow(universityRow),
      ...coursesPage,
    };
  }

  async listCourses(params: ListCoursesParams): Promise<PaginatedCatalogResponse<CatalogCourseItem>> {
    const { page, limit, offset } = clampPagination(params.page, params.limit);
    const whereClauses: string[] = [`o."is_demo" = false`];
    const queryValues: unknown[] = [];

    const statusFilter = (params.status || 'active').trim().toLowerCase();
    if (statusFilter && statusFilter !== 'all') {
      queryValues.push(statusFilter);
      whereClauses.push(`ap."status" = $${queryValues.length}`);
    }

    if (params.universityId && params.universityId.trim()) {
      queryValues.push(params.universityId.trim());
      whereClauses.push(`ap."organization_id" = $${queryValues.length}`);
    }

    if (params.uf && params.uf.trim()) {
      queryValues.push(params.uf.trim().toUpperCase().slice(0, 2));
      whereClauses.push(`COALESCE(ap."uf", o."uf") = $${queryValues.length}`);
    }

    if (params.category && params.category.trim()) {
      queryValues.push(params.category.trim());
      whereClauses.push(`o."category" = $${queryValues.length}`);
    }

    if (params.modality && params.modality.trim()) {
      queryValues.push(params.modality.trim());
      whereClauses.push(`ap."modality" = $${queryValues.length}`);
    }

    if (params.degree && params.degree.trim()) {
      queryValues.push(params.degree.trim());
      whereClauses.push(`ap."degree" = $${queryValues.length}`);
    }

    if (params.area && params.area.trim()) {
      queryValues.push(params.area.trim());
      whereClauses.push(`ap."ementaris_area_slug" = $${queryValues.length}`);
    }

    if (params.q && params.q.trim()) {
      const qTrim = params.q.trim();
      const pattern = `%${qTrim}%`;
      queryValues.push(pattern);
      const pIdx = queryValues.length;
      queryValues.push(qTrim);
      const exactIdx = queryValues.length;

      whereClauses.push(`(
        lower(public.f_unaccent(ap."name")) LIKE lower(public.f_unaccent($${pIdx}))
        OR lower(public.f_unaccent(COALESCE(ap."municipality", ''))) LIKE lower(public.f_unaccent($${pIdx}))
        OR lower(public.f_unaccent(COALESCE(ap."cine_area_name", ''))) LIKE lower(public.f_unaccent($${pIdx}))
        OR lower(public.f_unaccent(o."name")) LIKE lower(public.f_unaccent($${pIdx}))
        OR lower(public.f_unaccent(COALESCE(o."acronym", ''))) LIKE lower(public.f_unaccent($${pIdx}))
        OR CAST(ap."mec_course_code" AS TEXT) = $${exactIdx}
      )`);
    }

    const whereSql = whereClauses.join(' AND ');

    const countRows = await this.prisma.$queryRawUnsafe<Array<{ total: bigint }>>(
      `
      SELECT COUNT(*)::bigint AS total
      FROM "academic_programs" ap
      INNER JOIN "organizations" o ON o."id" = ap."organization_id"
      WHERE ${whereSql}
      `,
      ...queryValues,
    );
    const total = Number(countRows[0]?.total ?? 0);

    const limitParamIdx = queryValues.length + 1;
    const offsetParamIdx = queryValues.length + 2;

    const rows = await this.prisma.$queryRawUnsafe<RawCourseRow[]>(
      `
      SELECT
        ap."id",
        ap."organization_id",
        ap."code",
        ap."name",
        ap."degree_level",
        ap."mec_course_code",
        ap."degree",
        ap."modality",
        ap."cine_area_code",
        ap."cine_area_name",
        ap."ementaris_area_slug",
        COALESCE(ap."uf", o."uf") AS uf,
        COALESCE(ap."municipality", o."municipality") AS municipality,
        ap."status",
        ap."source",
        (SELECT COUNT(*) FROM "curriculum_versions" cv WHERE cv."program_id" = ap."id") AS curricula_count,
        o."id" AS uni_id,
        o."name" AS uni_name,
        o."acronym" AS uni_acronym,
        o."mec_ies_code" AS uni_mec_ies_code,
        o."category" AS uni_category,
        o."uf" AS uni_uf,
        o."municipality" AS uni_municipality
      FROM "academic_programs" ap
      INNER JOIN "organizations" o ON o."id" = ap."organization_id"
      WHERE ${whereSql}
      ORDER BY ap."name" ASC, ap."modality" ASC, ap."id" ASC
      LIMIT $${limitParamIdx}
      OFFSET $${offsetParamIdx}
      `,
      ...queryValues,
      limit,
      offset,
    );

    const includeUniversity = !params.universityId;
    return {
      items: rows.map((r) => mapCourseRow(r, includeUniversity)),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }
}

