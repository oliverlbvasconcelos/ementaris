import { randomBytes } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  ClassMemberItem,
  CourseClassItem,
  LearningActivityItem,
  TeachingMaterialItem,
} from '@ementaris/types';
import { assertSafeHttpUrl } from '../common/url.util';
import { OrganizationsService } from '../organizations/organizations.service';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../modules/mail/mail.service';
import type { RequestUrlContext } from '../modules/mail/mail.types';
import type {
  AddClassMemberDto,
  CreateActivityDto,
  CreateClassDto,
  CreateMaterialDto,
  InviteClassStudentsDto,
  JoinClassByInviteDto,
} from './classes.dto';

@Injectable()
export class ClassesService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(OrganizationsService) private readonly orgs: OrganizationsService,
    @Inject(MailService) private readonly mailService: MailService,
  ) {}

  private async assertCanManageClass(
    userId: string,
    organizationId: string,
    classId: string,
  ): Promise<void> {
    const orgMember = await this.orgs.requireMembership(userId, organizationId);
    if (orgMember.role === 'ADMIN') return;

    const classMember = await this.prisma.classMembership.findUnique({
      where: { classId_userId: { classId, userId } },
    });
    if (!classMember || classMember.role !== 'TEACHER') {
      throw new ForbiddenException('Only class teachers or organization admins can manage this class');
    }
  }

  async listMyClasses(userId: string): Promise<CourseClassItem[]> {
    const [orgMemberships, classMemberships] = await Promise.all([
      this.prisma.organizationMembership.findMany({
        where: { userId, status: 'ACTIVE' },
        select: { organizationId: true, role: true },
      }),
      this.prisma.classMembership.findMany({
        where: { userId },
        select: { classId: true, role: true },
      }),
    ]);

    const adminOrFacultyOrgIds = orgMemberships
      .filter((m) => m.role === 'ADMIN' || m.role === 'FACULTY')
      .map((m) => m.organizationId);
    const orgRoleMap = new Map(orgMemberships.map((m) => [m.organizationId, m.role]));
    const myClassIds = classMemberships.map((m) => m.classId);

    if (adminOrFacultyOrgIds.length === 0 && myClassIds.length === 0) {
      return [];
    }

    const classes = await this.prisma.courseClass.findMany({
      where: {
        OR: [
          ...(myClassIds.length > 0 ? [{ id: { in: myClassIds } }] : []),
          ...(adminOrFacultyOrgIds.length > 0
            ? [{ organizationId: { in: adminOrFacultyOrgIds } }]
            : []),
        ],
      },
      orderBy: [{ term: 'desc' }, { code: 'asc' }],
      take: 200,
      include: {
        component: { select: { code: true, name: true } },
        memberships: { select: { userId: true, role: true } },
      },
    });

    return classes.map((c) => {
      const mine = c.memberships.find((m) => m.userId === userId);
      const myOrgRole = orgRoleMap.get(c.organizationId);
      const canSeeInviteCode = myOrgRole === 'ADMIN' || mine?.role === 'TEACHER';
      return {
        id: c.id,
        organizationId: c.organizationId,
        componentId: c.componentId,
        componentCode: c.component?.code ?? null,
        componentName: c.component?.name ?? null,
        code: c.code,
        name: c.name,
        term: c.term,
        description: c.description,
        inviteCode: canSeeInviteCode ? c.inviteCode : null,
        isActive: c.isActive,
        myClassRole: mine?.role ?? null,
        memberCount: c.memberships.length,
        createdAt: c.createdAt.toISOString(),
      };
    });
  }

  async listClasses(userId: string, organizationId: string): Promise<CourseClassItem[]> {
    const orgMember = await this.orgs.requireMembership(userId, organizationId);

    const classes = await this.prisma.courseClass.findMany({
      where: { organizationId },
      orderBy: [{ term: 'desc' }, { code: 'asc' }],
      take: 200,
      include: {
        component: { select: { code: true, name: true } },
        memberships: { select: { userId: true, role: true } },
      },
    });

    return classes.map((c) => {
      const mine = c.memberships.find((m) => m.userId === userId);
      const canSeeInviteCode = orgMember.role === 'ADMIN' || mine?.role === 'TEACHER';
      return {
        id: c.id,
        organizationId: c.organizationId,
        componentId: c.componentId,
        componentCode: c.component?.code ?? null,
        componentName: c.component?.name ?? null,
        code: c.code,
        name: c.name,
        term: c.term,
        description: c.description,
        inviteCode: canSeeInviteCode ? c.inviteCode : null,
        isActive: c.isActive,
        myClassRole: mine?.role ?? null,
        memberCount: c.memberships.length,
        createdAt: c.createdAt.toISOString(),
      };
    });
  }

  async createClass(
    userId: string,
    organizationId: string,
    dto: CreateClassDto,
  ): Promise<CourseClassItem> {
    await this.orgs.requireMembership(userId, organizationId, ['ADMIN', 'FACULTY']);

    if (dto.componentId) {
      const comp = await this.prisma.curriculumComponent.findFirst({
        where: { id: dto.componentId, organizationId },
      });
      if (!comp) {
        throw new NotFoundException('Curriculum component not found in this organization');
      }
    }

    const code = dto.code.trim().toUpperCase();
    const term = dto.term.trim();
    const existing = await this.prisma.courseClass.findUnique({
      where: { organizationId_code_term: { organizationId, code, term } },
    });
    if (existing) {
      throw new ConflictException('Class code already exists for this term in this organization');
    }

    const inviteCode = `EM-${randomBytes(5).toString('hex').toUpperCase()}`;

    const created = await this.prisma.$transaction(async (tx) => {
      const courseClass = await tx.courseClass.create({
        data: {
          organizationId,
          componentId: dto.componentId || null,
          createdById: userId,
          code,
          name: dto.name.trim(),
          term,
          description: dto.description?.trim() ?? null,
          inviteCode,
        },
        include: { component: { select: { code: true, name: true } } },
      });

      await tx.classMembership.create({
        data: {
          classId: courseClass.id,
          userId,
          role: 'TEACHER',
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          organizationId,
          action: 'COURSE_CLASS_CREATED',
          targetType: 'CourseClass',
          targetId: courseClass.id,
          metadata: { code, term },
        },
      });

      return courseClass;
    });

    return {
      id: created.id,
      organizationId: created.organizationId,
      componentId: created.componentId,
      componentCode: created.component?.code ?? null,
      componentName: created.component?.name ?? null,
      code: created.code,
      name: created.name,
      term: created.term,
      description: created.description,
      inviteCode: created.inviteCode,
      isActive: created.isActive,
      myClassRole: 'TEACHER',
      memberCount: 1,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async addClassMember(
    userId: string,
    organizationId: string,
    classId: string,
    dto: AddClassMemberDto,
  ): Promise<ClassMemberItem> {
    await this.assertCanManageClass(userId, organizationId, classId);

    const courseClass = await this.prisma.courseClass.findFirst({
      where: { id: classId, organizationId },
    });
    if (!courseClass) {
      throw new NotFoundException('Class not found in this organization');
    }

    // Target user MUST be an active member of the same organization
    const targetOrgMember = await this.prisma.organizationMembership.findUnique({
      where: { organizationId_userId: { organizationId, userId: dto.userId } },
    });
    if (!targetOrgMember || targetOrgMember.status !== 'ACTIVE') {
      throw new ForbiddenException('Target user is not an active member of this organization');
    }

    const membership = await this.prisma.classMembership.upsert({
      where: { classId_userId: { classId, userId: dto.userId } },
      update: { role: dto.role },
      create: { classId, userId: dto.userId, role: dto.role },
      include: { user: { select: { fullName: true, email: true } } },
    });

    return {
      id: membership.id,
      userId: membership.userId,
      fullName: membership.user.fullName,
      email: membership.user.email,
      role: membership.role,
      createdAt: membership.createdAt.toISOString(),
    };
  }

  async joinByInviteCode(
    userId: string,
    dto: JoinClassByInviteDto,
  ): Promise<{ classId: string; organizationId: string; role: 'STUDENT' }> {
    const courseClass = await this.prisma.courseClass.findUnique({
      where: { inviteCode: dto.inviteCode.trim().toUpperCase() },
      include: {
        organization: { select: { id: true, type: true, isDemo: true, demoSessionId: true } },
      },
    });
    if (!courseClass || !courseClass.isActive) {
      throw new NotFoundException('Invalid or inactive class invite code');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, isDemo: true, demoSessionId: true },
    });
    if (!user) {
      throw new ForbiddenException('Usuário não encontrado.');
    }

    // Strict Demo <-> Real isolation
    if (
      user.isDemo !== courseClass.organization.isDemo ||
      (user.isDemo && user.demoSessionId !== courseClass.organization.demoSessionId)
    ) {
      throw new ForbiddenException('Isolamento de ambiente impede ingressar nesta turma.');
    }

    // Independent teaching spaces auto-enroll students via invite code; formal universities enforce org membership
    if (courseClass.organization.type === 'INDEPENDENT') {
      const existingOrgMember = await this.prisma.organizationMembership.findUnique({
        where: {
          organizationId_userId: { organizationId: courseClass.organizationId, userId },
        },
      });
      if (!existingOrgMember) {
        await this.prisma.organizationMembership.create({
          data: {
            organizationId: courseClass.organizationId,
            userId,
            role: 'STUDENT',
            status: 'ACTIVE',
          },
        });
      } else if (existingOrgMember.status !== 'ACTIVE') {
        throw new ForbiddenException('Seu vínculo nesta organização está suspenso.');
      }
    } else {
      await this.orgs.requireMembership(userId, courseClass.organizationId);
    }

    await this.prisma.classMembership.upsert({
      where: { classId_userId: { classId: courseClass.id, userId } },
      update: {},
      create: { classId: courseClass.id, userId, role: 'STUDENT' },
    });

    return {
      classId: courseClass.id,
      organizationId: courseClass.organizationId,
      role: 'STUDENT',
    };
  }

  async listClassMembers(
    userId: string,
    organizationId: string,
    classId: string,
  ): Promise<ClassMemberItem[]> {
    const orgMember = await this.orgs.requireMembership(userId, organizationId);

    const courseClass = await this.prisma.courseClass.findFirst({
      where: { id: classId, organizationId },
    });
    if (!courseClass) {
      throw new NotFoundException('Class not found in this organization');
    }

    if (orgMember.role !== 'ADMIN') {
      const classMember = await this.prisma.classMembership.findUnique({
        where: { classId_userId: { classId, userId } },
      });
      if (!classMember) {
        throw new ForbiddenException('Only class members or organization admins can view the class roster');
      }
    }

    const members = await this.prisma.classMembership.findMany({
      where: { classId },
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
      take: 200,
      include: { user: { select: { fullName: true, email: true } } },
    });

    return members.map((m) => ({
      id: m.id,
      userId: m.userId,
      fullName: m.user.fullName,
      email: m.user.email,
      role: m.role,
      createdAt: m.createdAt.toISOString(),
    }));
  }

  async createMaterial(
    userId: string,
    organizationId: string,
    classId: string,
    dto: CreateMaterialDto,
  ): Promise<TeachingMaterialItem> {
    await this.assertCanManageClass(userId, organizationId, classId);

    const courseClass = await this.prisma.courseClass.findFirst({
      where: { id: classId, organizationId },
    });
    if (!courseClass) {
      throw new NotFoundException('Class not found in this organization');
    }

    if (dto.componentId) {
      const comp = await this.prisma.curriculumComponent.findFirst({
        where: { id: dto.componentId, organizationId },
      });
      if (!comp) {
        throw new NotFoundException('Curriculum component not found in this organization');
      }
    }

    const safeUrl = assertSafeHttpUrl(dto.url, 'url');

    const created = await this.prisma.teachingMaterial.create({
      data: {
        organizationId,
        classId,
        componentId: dto.componentId || courseClass.componentId || null,
        title: dto.title.trim(),
        description: dto.description?.trim() ?? null,
        materialType: dto.materialType,
        url: safeUrl,
        content: dto.content?.trim() ?? null,
        visibility: dto.visibility ?? 'CLASS_ONLY',
        published: dto.published ?? true,
      },
    });

    return {
      id: created.id,
      organizationId: created.organizationId,
      classId: created.classId,
      componentId: created.componentId,
      title: created.title,
      description: created.description,
      materialType: created.materialType,
      url: created.url,
      content: created.content,
      visibility: created.visibility,
      published: created.published,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async listMaterials(
    userId: string,
    organizationId: string,
    classId: string,
  ): Promise<TeachingMaterialItem[]> {
    const orgMember = await this.orgs.requireMembership(userId, organizationId);
    const courseClass = await this.prisma.courseClass.findFirst({
      where: { id: classId, organizationId },
    });
    if (!courseClass) {
      throw new NotFoundException('Class not found in this organization');
    }

    const classMember = await this.prisma.classMembership.findUnique({
      where: { classId_userId: { classId, userId } },
    });

    const isManager = orgMember.role === 'ADMIN' || classMember?.role === 'TEACHER';

    const materials = await this.prisma.teachingMaterial.findMany({
      where: {
        classId,
        organizationId,
        ...(isManager
          ? {}
          : classMember
            ? { published: true }
            : { published: true, visibility: 'ORG_MEMBERS' }),
      },
      orderBy: { createdAt: 'desc' },
    });

    return materials.map((m) => ({
      id: m.id,
      organizationId: m.organizationId,
      classId: m.classId,
      componentId: m.componentId,
      title: m.title,
      description: m.description,
      materialType: m.materialType,
      url: m.url,
      content: m.content,
      visibility: m.visibility,
      published: m.published,
      createdAt: m.createdAt.toISOString(),
    }));
  }

  async createActivity(
    userId: string,
    organizationId: string,
    classId: string,
    dto: CreateActivityDto,
  ): Promise<LearningActivityItem> {
    await this.assertCanManageClass(userId, organizationId, classId);

    const courseClass = await this.prisma.courseClass.findFirst({
      where: { id: classId, organizationId },
    });
    if (!courseClass) {
      throw new NotFoundException('Class not found in this organization');
    }

    if (dto.componentId) {
      const comp = await this.prisma.curriculumComponent.findFirst({
        where: { id: dto.componentId, organizationId },
      });
      if (!comp) {
        throw new NotFoundException('Curriculum component not found in this organization');
      }
    }

    const created = await this.prisma.learningActivity.create({
      data: {
        organizationId,
        classId,
        componentId: dto.componentId || courseClass.componentId || null,
        title: dto.title.trim(),
        instructions: dto.instructions.trim(),
        activityType: dto.activityType,
        estimatedMinutes: dto.estimatedMinutes ?? null,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
        visibility: dto.visibility ?? 'CLASS_ONLY',
        published: dto.published ?? true,
      },
    });

    return {
      id: created.id,
      organizationId: created.organizationId,
      classId: created.classId,
      componentId: created.componentId,
      title: created.title,
      instructions: created.instructions,
      activityType: created.activityType,
      estimatedMinutes: created.estimatedMinutes,
      dueDate: created.dueDate ? created.dueDate.toISOString() : null,
      visibility: created.visibility,
      published: created.published,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async listActivities(
    userId: string,
    organizationId: string,
    classId: string,
  ): Promise<LearningActivityItem[]> {
    const orgMember = await this.orgs.requireMembership(userId, organizationId);
    const courseClass = await this.prisma.courseClass.findFirst({
      where: { id: classId, organizationId },
    });
    if (!courseClass) {
      throw new NotFoundException('Class not found in this organization');
    }

    const classMember = await this.prisma.classMembership.findUnique({
      where: { classId_userId: { classId, userId } },
    });
    const isManager = orgMember.role === 'ADMIN' || classMember?.role === 'TEACHER';

    const activities = await this.prisma.learningActivity.findMany({
      where: {
        classId,
        organizationId,
        ...(isManager
          ? {}
          : classMember
            ? { published: true }
            : { published: true, visibility: 'ORG_MEMBERS' }),
      },
      orderBy: { createdAt: 'desc' },
    });

    return activities.map((a) => ({
      id: a.id,
      organizationId: a.organizationId,
      classId: a.classId,
      componentId: a.componentId,
      title: a.title,
      instructions: a.instructions,
      activityType: a.activityType,
      estimatedMinutes: a.estimatedMinutes,
      dueDate: a.dueDate ? a.dueDate.toISOString() : null,
      visibility: a.visibility,
      published: a.published,
      createdAt: a.createdAt.toISOString(),
    }));
  }

  async inviteStudentsByEmail(
    userId: string,
    organizationId: string,
    classId: string,
    dto: InviteClassStudentsDto,
    requestContext?: RequestUrlContext,
  ): Promise<{ invitedCount: number; inviteCode: string }> {
    await this.assertCanManageClass(userId, organizationId, classId);

    const [courseClass, teacher] = await Promise.all([
      this.prisma.courseClass.findFirst({
        where: { id: classId, organizationId },
        include: {
          component: { select: { name: true, code: true } },
          organization: { select: { name: true, isDemo: true, demoSessionId: true } },
        },
      }),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { fullName: true, locale: true, isDemo: true, demoSessionId: true },
      }),
    ]);

    if (!courseClass) {
      throw new NotFoundException('Class not found in this organization');
    }

    const uniqueEmails = Array.from(
      new Set(dto.emails.map((e) => e.trim().toLowerCase()).filter(Boolean)),
    );

    const courseName = courseClass.component
      ? `${courseClass.component.code} — ${courseClass.component.name}`
      : `${courseClass.code} (${courseClass.term})`;

    await Promise.all(
      uniqueEmails.map((email) =>
        this.mailService.sendClassStudentInvited({
          to: email,
          teacherName: teacher?.fullName ?? 'Docente',
          className: courseClass.name,
          courseName,
          organizationName: courseClass.organization.name,
          inviteCode: courseClass.inviteCode,
          locale: teacher?.locale ?? 'pt',
          context: {
            isDemo: courseClass.organization.isDemo || Boolean(teacher?.isDemo),
            demoSessionId:
              courseClass.organization.demoSessionId ?? teacher?.demoSessionId ?? null,
            organizationId,
            requestContext,
          },
        }),
      ),
    );

    await this.prisma.auditLog.create({
      data: {
        actorUserId: userId,
        organizationId,
        action: 'COURSE_CLASS_STUDENTS_INVITED',
        targetType: 'CourseClass',
        targetId: classId,
        metadata: { invitedCount: uniqueEmails.length },
      },
    });

    return {
      invitedCount: uniqueEmails.length,
      inviteCode: courseClass.inviteCode,
    };
  }
}
