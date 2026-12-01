import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AcademicProgramItem,
  AuditLogItem,
  CurriculumComponentItem,
  CurriculumStatus,
  CurriculumVersionItem,
} from '@ementaris/types';
import { OrganizationsService } from '../organizations/organizations.service';
import { PrismaService } from '../prisma/prisma.service';
import type {
  AddPrerequisiteDto,
  CreateComponentDto,
  CreateCurriculumVersionDto,
  CreateProgramDto,
  UpdateCurriculumStatusDto,
} from './academic.dto';

@Injectable()
export class AcademicService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(OrganizationsService) private readonly orgs: OrganizationsService,
  ) {}

  async listPrograms(userId: string, organizationId: string): Promise<AcademicProgramItem[]> {
    await this.orgs.requireMembership(userId, organizationId);

    const programs = await this.prisma.academicProgram.findMany({
      where: { organizationId },
      orderBy: { name: 'asc' },
    });

    return programs.map((p) => ({
      id: p.id,
      organizationId: p.organizationId,
      code: p.code,
      name: p.name,
      degreeLevel: p.degreeLevel,
      description: p.description,
      createdAt: p.createdAt.toISOString(),
    }));
  }

  async createProgram(
    userId: string,
    organizationId: string,
    dto: CreateProgramDto,
  ): Promise<AcademicProgramItem> {
    await this.orgs.requireMembership(userId, organizationId, ['ADMIN', 'FACULTY']);

    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.academicProgram.findUnique({
      where: { organizationId_code: { organizationId, code } },
    });
    if (existing) {
      throw new ConflictException('Program code already exists in this organization');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const program = await tx.academicProgram.create({
        data: {
          organizationId,
          code,
          name: dto.name.trim(),
          degreeLevel: dto.degreeLevel.trim(),
          description: dto.description?.trim() ?? null,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          organizationId,
          action: 'ACADEMIC_PROGRAM_CREATED',
          targetType: 'AcademicProgram',
          targetId: program.id,
          metadata: { code, name: program.name },
        },
      });

      return program;
    });

    return {
      id: created.id,
      organizationId: created.organizationId,
      code: created.code,
      name: created.name,
      degreeLevel: created.degreeLevel,
      description: created.description,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async listCurricula(
    userId: string,
    organizationId: string,
    programId: string,
  ): Promise<CurriculumVersionItem[]> {
    await this.orgs.requireMembership(userId, organizationId);

    const program = await this.prisma.academicProgram.findFirst({
      where: { id: programId, organizationId },
    });
    if (!program) {
      throw new NotFoundException('Academic program not found in this organization');
    }

    const versions = await this.prisma.curriculumVersion.findMany({
      where: { programId, organizationId },
      orderBy: [{ effectiveYear: 'desc' }, { createdAt: 'desc' }],
    });

    return versions.map((v) => ({
      id: v.id,
      programId: v.programId,
      organizationId: v.organizationId,
      versionCode: v.versionCode,
      title: v.title,
      effectiveYear: v.effectiveYear,
      status: v.status as CurriculumStatus,
      createdAt: v.createdAt.toISOString(),
    }));
  }

  async createCurriculum(
    userId: string,
    organizationId: string,
    programId: string,
    dto: CreateCurriculumVersionDto,
  ): Promise<CurriculumVersionItem> {
    await this.orgs.requireMembership(userId, organizationId, ['ADMIN', 'FACULTY']);

    const program = await this.prisma.academicProgram.findFirst({
      where: { id: programId, organizationId },
    });
    if (!program) {
      throw new NotFoundException('Academic program not found in this organization');
    }

    const versionCode = dto.versionCode.trim();
    const existing = await this.prisma.curriculumVersion.findUnique({
      where: { programId_versionCode: { programId, versionCode } },
    });
    if (existing) {
      throw new ConflictException('Curriculum version code already exists for this program');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const cv = await tx.curriculumVersion.create({
        data: {
          programId,
          organizationId,
          versionCode,
          title: dto.title.trim(),
          effectiveYear: dto.effectiveYear,
          status: 'DRAFT',
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          organizationId,
          action: 'CURRICULUM_VERSION_CREATED',
          targetType: 'CurriculumVersion',
          targetId: cv.id,
          metadata: { programId, versionCode },
        },
      });

      return cv;
    });

    return {
      id: created.id,
      programId: created.programId,
      organizationId: created.organizationId,
      versionCode: created.versionCode,
      title: created.title,
      effectiveYear: created.effectiveYear,
      status: created.status as CurriculumStatus,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async updateCurriculumStatus(
    userId: string,
    organizationId: string,
    curriculumId: string,
    dto: UpdateCurriculumStatusDto,
  ): Promise<CurriculumVersionItem> {
    await this.orgs.requireMembership(userId, organizationId, ['ADMIN']);

    const cv = await this.prisma.curriculumVersion.findFirst({
      where: { id: curriculumId, organizationId },
    });
    if (!cv) {
      throw new NotFoundException('Curriculum version not found in this organization');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.curriculumVersion.update({
        where: { id: cv.id },
        data: { status: dto.status },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          organizationId,
          action: 'CURRICULUM_STATUS_UPDATED',
          targetType: 'CurriculumVersion',
          targetId: cv.id,
          metadata: { previousStatus: cv.status, newStatus: dto.status },
        },
      });

      return next;
    });

    return {
      id: updated.id,
      programId: updated.programId,
      organizationId: updated.organizationId,
      versionCode: updated.versionCode,
      title: updated.title,
      effectiveYear: updated.effectiveYear,
      status: updated.status as CurriculumStatus,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async listComponents(
    userId: string,
    organizationId: string,
    curriculumId: string,
  ): Promise<CurriculumComponentItem[]> {
    await this.orgs.requireMembership(userId, organizationId);

    const cv = await this.prisma.curriculumVersion.findFirst({
      where: { id: curriculumId, organizationId },
    });
    if (!cv) {
      throw new NotFoundException('Curriculum version not found in this organization');
    }

    const components = await this.prisma.curriculumComponent.findMany({
      where: { curriculumVersionId: curriculumId, organizationId },
      include: {
        prerequisites: {
          include: {
            prerequisite: {
              select: { id: true, code: true, name: true },
            },
          },
        },
      },
      orderBy: [{ semester: 'asc' }, { code: 'asc' }],
    });

    return components.map((c) => ({
      id: c.id,
      curriculumVersionId: c.curriculumVersionId,
      organizationId: c.organizationId,
      code: c.code,
      name: c.name,
      semester: c.semester,
      workloadHours: c.workloadHours,
      credits: c.credits,
      syllabus: c.syllabus,
      objectives: c.objectives,
      bibliography: c.bibliography,
      prerequisites: c.prerequisites.map((p) => p.prerequisite),
      createdAt: c.createdAt.toISOString(),
    }));
  }

  async createComponent(
    userId: string,
    organizationId: string,
    curriculumId: string,
    dto: CreateComponentDto,
  ): Promise<CurriculumComponentItem> {
    await this.orgs.requireMembership(userId, organizationId, ['ADMIN', 'FACULTY']);

    const cv = await this.prisma.curriculumVersion.findFirst({
      where: { id: curriculumId, organizationId },
    });
    if (!cv) {
      throw new NotFoundException('Curriculum version not found in this organization');
    }

    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.curriculumComponent.findUnique({
      where: { curriculumVersionId_code: { curriculumVersionId: curriculumId, code } },
    });
    if (existing) {
      throw new ConflictException('Component code already exists in this curriculum version');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const comp = await tx.curriculumComponent.create({
        data: {
          curriculumVersionId: curriculumId,
          organizationId,
          code,
          name: dto.name.trim(),
          semester: dto.semester,
          workloadHours: dto.workloadHours,
          credits: dto.credits ?? 0,
          syllabus: dto.syllabus.trim(),
          objectives: dto.objectives?.trim() ?? null,
          bibliography: dto.bibliography?.trim() ?? null,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          organizationId,
          action: 'CURRICULUM_COMPONENT_CREATED',
          targetType: 'CurriculumComponent',
          targetId: comp.id,
          metadata: { code, name: comp.name, curriculumId },
        },
      });

      return comp;
    });

    return {
      id: created.id,
      curriculumVersionId: created.curriculumVersionId,
      organizationId: created.organizationId,
      code: created.code,
      name: created.name,
      semester: created.semester,
      workloadHours: created.workloadHours,
      credits: created.credits,
      syllabus: created.syllabus,
      objectives: created.objectives,
      bibliography: created.bibliography,
      prerequisites: [],
      createdAt: created.createdAt.toISOString(),
    };
  }

  async addPrerequisite(
    userId: string,
    organizationId: string,
    componentId: string,
    dto: AddPrerequisiteDto,
  ): Promise<{ linked: boolean }> {
    await this.orgs.requireMembership(userId, organizationId, ['ADMIN', 'FACULTY']);

    if (componentId === dto.prerequisiteId) {
      throw new BadRequestException('A component cannot be a prerequisite of itself');
    }

    const [component, prerequisite] = await Promise.all([
      this.prisma.curriculumComponent.findFirst({
        where: { id: componentId, organizationId },
      }),
      this.prisma.curriculumComponent.findFirst({
        where: { id: dto.prerequisiteId, organizationId },
      }),
    ]);

    if (!component || !prerequisite) {
      throw new NotFoundException('Component or prerequisite not found in this organization');
    }

    if (component.curriculumVersionId !== prerequisite.curriculumVersionId) {
      throw new BadRequestException('Prerequisite must belong to the same curriculum version');
    }

    const existing = await this.prisma.componentPrerequisite.findUnique({
      where: {
        componentId_prerequisiteId: {
          componentId: component.id,
          prerequisiteId: prerequisite.id,
        },
      },
    });
    if (existing) {
      return { linked: true };
    }

    await this.prisma.componentPrerequisite.create({
      data: {
        organizationId,
        componentId: component.id,
        prerequisiteId: prerequisite.id,
      },
    });

    return { linked: true };
  }

  async listAuditLogs(userId: string, organizationId: string): Promise<AuditLogItem[]> {
    await this.orgs.requireMembership(userId, organizationId, ['ADMIN']);

    const logs = await this.prisma.auditLog.findMany({
      where: { organizationId },
      include: { actor: { select: { email: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return logs.map((l) => ({
      id: l.id,
      actorUserId: l.actorUserId,
      actorEmail: l.actor?.email ?? null,
      organizationId: l.organizationId,
      action: l.action,
      targetType: l.targetType,
      targetId: l.targetId,
      metadata: l.metadata,
      createdAt: l.createdAt.toISOString(),
    }));
  }
}
