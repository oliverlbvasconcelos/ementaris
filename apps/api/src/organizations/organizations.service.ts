import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  MembershipRequestItem,
  OrganizationMemberItem,
  OrganizationRole,
  OrganizationSummary,
  OrganizationType,
} from '@ementaris/types';
import { generateOpaqueToken, hashToken } from '../common/crypto.util';
import { getInvitationTtlMs, shouldExposeDevTokens } from '../common/runtime-config';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../modules/mail/mail.service';
import type { RequestUrlContext } from '../modules/mail/mail.types';
import type {
  AcceptInvitationDto,
  CreateInvitationDto,
  CreateOrganizationDto,
  CreateUniversityClaimDto,
  DecideMembershipRequestDto,
  RequestMembershipDto,
  UpdateMemberRoleDto,
} from './organizations.dto';

function formatRoleLabel(role: string, locale?: string | null): string {
  const isEn = locale?.toLowerCase().startsWith('en');
  switch (role) {
    case 'FACULTY':
      return isEn ? 'Faculty' : 'Docente';
    case 'STUDENT':
      return isEn ? 'Student' : 'Estudante';
    case 'CURATOR':
      return isEn ? 'Curator' : 'Curador';
    case 'ADMIN':
      return isEn ? 'Administrator' : 'Administrador';
    default:
      return role;
  }
}

@Injectable()
export class OrganizationsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(MailService) private readonly mailService: MailService,
  ) {}

  async requireMembership(
    userId: string,
    organizationId: string,
    allowedRoles?: OrganizationRole[],
  ) {
    const actor = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isHubAdmin: true, isDemo: true, demoSessionId: true },
    });

    if (actor?.isHubAdmin && !actor.isDemo && !actor.demoSessionId) {
      const org = await this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { id: true, isDemo: true },
      });
      if (!org) {
        throw new NotFoundException('Organization not found');
      }
      if (!org.isDemo) {
        return {
          id: `hubadmin_${organizationId}_${userId}`,
          organizationId,
          userId,
          role: 'ADMIN' as OrganizationRole,
          status: 'ACTIVE' as const,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
      }
    }

    const membership = await this.prisma.organizationMembership.findUnique({
      where: {
        organizationId_userId: { organizationId, userId },
      },
    });

    if (!membership || membership.status !== 'ACTIVE') {
      throw new ForbiddenException('Active organization membership required');
    }

    if (allowedRoles && !allowedRoles.includes(membership.role as OrganizationRole)) {
      throw new ForbiddenException('Insufficient organization role for this operation');
    }

    return membership;
  }

  private async getActorScope(userId: string): Promise<{ isDemo: boolean; demoSessionId: string | null }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isDemo: true, demoSessionId: true },
    });
    return {
      isDemo: user?.isDemo ?? false,
      demoSessionId: user?.demoSessionId ?? null,
    };
  }

  async createOrganization(userId: string, dto: CreateOrganizationDto): Promise<OrganizationSummary> {
    const actor = await this.getActorScope(userId);
    const slug = dto.slug.trim().toLowerCase();
    const existing = await this.prisma.organization.findUnique({ where: { slug } });
    if (existing) {
      throw new ConflictException('Organization slug already exists');
    }

    const org = await this.prisma.$transaction(async (tx) => {
      const created = await tx.organization.create({
        data: {
          name: dto.name.trim(),
          slug,
          type: dto.type,
          description: dto.description?.trim() ?? null,
          isDemo: actor.isDemo,
          demoSessionId: actor.isDemo ? actor.demoSessionId : null,
          createdById: userId,
        },
      });

      await tx.organizationMembership.create({
        data: {
          organizationId: created.id,
          userId,
          role: 'ADMIN',
          status: 'ACTIVE',
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          organizationId: created.id,
          action: 'ORGANIZATION_CREATED',
          targetType: 'Organization',
          targetId: created.id,
          metadata: { slug, type: dto.type },
        },
      });

      return created;
    });

    return {
      id: org.id,
      name: org.name,
      slug: org.slug,
      type: org.type as OrganizationType,
      description: org.description,
      myRole: 'ADMIN',
      myStatus: 'ACTIVE',
      createdAt: org.createdAt.toISOString(),
    };
  }

  async listDirectory(userId: string, query?: string): Promise<OrganizationSummary[]> {
    const actor = await this.getActorScope(userId);
    const q = query?.trim();
    const scopeFilter =
      actor.isDemo && actor.demoSessionId
        ? { isDemo: true, demoSessionId: actor.demoSessionId }
        : { isDemo: false };

    const orgs = await this.prisma.organization.findMany({
      where: q
        ? {
            ...scopeFilter,
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { slug: { contains: q, mode: 'insensitive' } },
            ],
          }
        : scopeFilter,
      include: {
        memberships: {
          where: { userId },
          select: { role: true, status: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return orgs.map((org) => ({
      id: org.id,
      name: org.name,
      slug: org.slug,
      type: org.type as OrganizationType,
      description: org.description,
      myRole: (org.memberships[0]?.role as OrganizationRole) ?? null,
      myStatus: org.memberships[0]?.status ?? null,
      createdAt: org.createdAt.toISOString(),
    }));
  }

  async listMine(userId: string): Promise<OrganizationSummary[]> {
    // Auto-heal / activate pending claims where no other admin exists
    const pendingClaims = await this.prisma.universityClaimRequest.findMany({
      where: { userId, status: 'PENDING' },
    });
    for (const pending of pendingClaims) {
      const existingAdmin = await this.prisma.organizationMembership.findFirst({
        where: { organizationId: pending.organizationId, role: 'ADMIN', status: 'ACTIVE' },
      });
      if (!existingAdmin) {
        await this.prisma.organizationMembership.upsert({
          where: { organizationId_userId: { organizationId: pending.organizationId, userId } },
          create: {
            organizationId: pending.organizationId,
            userId,
            role: 'ADMIN',
            status: 'ACTIVE',
          },
          update: {
            role: 'ADMIN',
            status: 'ACTIVE',
          },
        });
        await this.prisma.universityClaimRequest.update({
          where: { id: pending.id },
          data: {
            status: 'APPROVED',
            reviewedAt: new Date(),
            reviewNotes: 'Primeiro administrador institucional autoconcedido para IES oficial e-MEC.',
          },
        });
      }
    }

    const memberships = await this.prisma.organizationMembership.findMany({
      where: { userId, status: 'ACTIVE' },
      include: { organization: true },
      orderBy: { createdAt: 'desc' },
    });

    return memberships.map((m) => ({
      id: m.organization.id,
      name: m.organization.name,
      slug: m.organization.slug,
      type: m.organization.type as OrganizationType,
      description: m.organization.description,
      myRole: m.role as OrganizationRole,
      myStatus: m.status,
      createdAt: m.organization.createdAt.toISOString(),
    }));
  }

  async requestMembership(
    userId: string,
    organizationId: string,
    dto: RequestMembershipDto,
    requestContext?: RequestUrlContext,
  ): Promise<MembershipRequestItem> {
    const actor = await this.getActorScope(userId);
    const org = await this.prisma.organization.findUnique({ where: { id: organizationId } });
    if (!org) {
      throw new NotFoundException('Organization not found');
    }

    if (actor.isDemo !== org.isDemo || (actor.isDemo && actor.demoSessionId !== org.demoSessionId)) {
      throw new ForbiddenException('Cross-environment organization access is not allowed');
    }

    const existingMember = await this.prisma.organizationMembership.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });
    if (existingMember && existingMember.status === 'ACTIVE') {
      throw new ConflictException('User is already an active member');
    }

    const pending = await this.prisma.membershipRequest.findFirst({
      where: { organizationId, userId, status: 'PENDING' },
    });
    if (pending) {
      throw new ConflictException('A pending membership request already exists');
    }

    const created = await this.prisma.membershipRequest.create({
      data: {
        organizationId,
        userId,
        requestedRole: dto.requestedRole,
        justification: dto.justification?.trim() ?? null,
      },
      include: {
        user: { select: { fullName: true, email: true } },
      },
    });

    const admins = await this.prisma.organizationMembership.findMany({
      where: { organizationId, role: 'ADMIN', status: 'ACTIVE' },
      include: { user: { select: { email: true, fullName: true, locale: true } } },
    });

    await Promise.all(
      admins.map((admin) =>
        this.mailService.sendOrgMembershipRequested({
          to: admin.user.email,
          adminName: admin.user.fullName,
          requesterName: created.user.fullName,
          requesterEmail: created.user.email,
          requestedRole: formatRoleLabel(created.requestedRole, admin.user.locale),
          organizationName: org.name,
          organizationSlug: org.slug,
          locale: admin.user.locale,
          context: {
            isDemo: org.isDemo || actor.isDemo,
            demoSessionId: org.demoSessionId ?? actor.demoSessionId,
            organizationId: org.id,
            requestContext,
          },
        }),
      ),
    );

    return {
      id: created.id,
      organizationId: created.organizationId,
      userId: created.userId,
      userFullName: created.user.fullName,
      userEmail: created.user.email,
      requestedRole: created.requestedRole as OrganizationRole,
      justification: created.justification,
      status: created.status,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async listRequests(userId: string, organizationId: string): Promise<MembershipRequestItem[]> {
    await this.requireMembership(userId, organizationId, ['ADMIN']);

    const requests = await this.prisma.membershipRequest.findMany({
      where: { organizationId },
      include: { user: { select: { fullName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
    });

    return requests.map((r) => ({
      id: r.id,
      organizationId: r.organizationId,
      userId: r.userId,
      userFullName: r.user.fullName,
      userEmail: r.user.email,
      requestedRole: r.requestedRole as OrganizationRole,
      justification: r.justification,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async decideRequest(
    adminUserId: string,
    organizationId: string,
    requestId: string,
    dto: DecideMembershipRequestDto,
    requestContext?: RequestUrlContext,
  ): Promise<MembershipRequestItem> {
    await this.requireMembership(adminUserId, organizationId, ['ADMIN']);

    const req = await this.prisma.membershipRequest.findFirst({
      where: { id: requestId, organizationId },
      include: {
        user: { select: { fullName: true, email: true, locale: true, isDemo: true, demoSessionId: true } },
        organization: { select: { name: true, slug: true, isDemo: true, demoSessionId: true } },
      },
    });

    if (!req) {
      throw new NotFoundException('Membership request not found');
    }

    if (req.status !== 'PENDING') {
      throw new BadRequestException('Membership request was already decided');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const decided = await tx.membershipRequest.update({
        where: { id: req.id },
        data: {
          status: dto.decision,
          reviewedById: adminUserId,
          reviewedAt: new Date(),
        },
        include: { user: { select: { fullName: true, email: true } } },
      });

      if (dto.decision === 'APPROVED') {
        await tx.organizationMembership.upsert({
          where: {
            organizationId_userId: { organizationId, userId: req.userId },
          },
          update: { role: req.requestedRole, status: 'ACTIVE' },
          create: {
            organizationId,
            userId: req.userId,
            role: req.requestedRole,
            status: 'ACTIVE',
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorUserId: adminUserId,
          organizationId,
          action:
            dto.decision === 'APPROVED'
              ? 'MEMBERSHIP_REQUEST_APPROVED'
              : 'MEMBERSHIP_REQUEST_REJECTED',
          targetType: 'MembershipRequest',
          targetId: req.id,
          metadata: { applicantUserId: req.userId, role: req.requestedRole },
        },
      });

      return decided;
    });

    await this.mailService.sendOrgMembershipDecided({
      to: req.user.email,
      userName: req.user.fullName,
      organizationName: req.organization.name,
      organizationSlug: req.organization.slug,
      roleName: formatRoleLabel(req.requestedRole, req.user.locale),
      decision: dto.decision === 'APPROVED' ? 'approved' : 'rejected',
      locale: req.user.locale,
      context: {
        isDemo: req.organization.isDemo || req.user.isDemo,
        demoSessionId: req.organization.demoSessionId ?? req.user.demoSessionId,
        organizationId,
        requestContext,
      },
    });

    return {
      id: updated.id,
      organizationId: updated.organizationId,
      userId: updated.userId,
      userFullName: updated.user.fullName,
      userEmail: updated.user.email,
      requestedRole: updated.requestedRole as OrganizationRole,
      justification: updated.justification,
      status: updated.status,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async createInvitation(
    adminUserId: string,
    organizationId: string,
    dto: CreateInvitationDto,
  ): Promise<{ id: string; email: string; role: OrganizationRole; devInviteToken?: string }> {
    await this.requireMembership(adminUserId, organizationId, ['ADMIN']);

    const token = generateOpaqueToken(24);
    const tokenHash = hashToken(token);
    const email = dto.email.trim().toLowerCase();

    const invitation = await this.prisma.organizationInvitation.create({
      data: {
        organizationId,
        email,
        role: dto.role,
        tokenHash,
        invitedById: adminUserId,
        expiresAt: new Date(Date.now() + getInvitationTtlMs()),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorUserId: adminUserId,
        organizationId,
        action: 'ORGANIZATION_INVITATION_CREATED',
        targetType: 'OrganizationInvitation',
        targetId: invitation.id,
        metadata: { email, role: dto.role },
      },
    });

    return {
      id: invitation.id,
      email: invitation.email,
      role: invitation.role as OrganizationRole,
      ...(shouldExposeDevTokens() ? { devInviteToken: token } : {}),
    };
  }

  async acceptInvitation(
    userId: string,
    userEmail: string,
    dto: AcceptInvitationDto,
  ): Promise<{ accepted: boolean; organizationId: string }> {
    const actor = await this.getActorScope(userId);
    const tokenHash = hashToken(dto.token.trim());
    const invitation = await this.prisma.organizationInvitation.findUnique({
      where: { tokenHash },
      include: { organization: { select: { isDemo: true, demoSessionId: true } } },
    });

    if (
      !invitation ||
      invitation.acceptedAt !== null ||
      invitation.expiresAt <= new Date()
    ) {
      throw new BadRequestException('Invalid or expired invitation token');
    }

    if (
      actor.isDemo !== invitation.organization.isDemo ||
      (actor.isDemo && actor.demoSessionId !== invitation.organization.demoSessionId)
    ) {
      throw new ForbiddenException('Cross-environment invitation acceptance is not allowed');
    }

    if (invitation.email.toLowerCase() !== userEmail.toLowerCase()) {
      throw new ForbiddenException('Invitation belongs to a different email address');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.organizationInvitation.update({
        where: { id: invitation.id },
        data: { acceptedAt: new Date() },
      });

      await tx.organizationMembership.upsert({
        where: {
          organizationId_userId: { organizationId: invitation.organizationId, userId },
        },
        update: { role: invitation.role, status: 'ACTIVE' },
        create: {
          organizationId: invitation.organizationId,
          userId,
          role: invitation.role,
          status: 'ACTIVE',
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          organizationId: invitation.organizationId,
          action: 'ORGANIZATION_INVITATION_ACCEPTED',
          targetType: 'OrganizationInvitation',
          targetId: invitation.id,
          metadata: { role: invitation.role },
        },
      });
    });

    return { accepted: true, organizationId: invitation.organizationId };
  }

  async listMembers(userId: string, organizationId: string): Promise<OrganizationMemberItem[]> {
    await this.requireMembership(userId, organizationId);

    const members = await this.prisma.organizationMembership.findMany({
      where: { organizationId },
      include: { user: { select: { fullName: true, email: true } } },
      orderBy: { createdAt: 'asc' },
    });

    return members.map((m) => ({
      id: m.id,
      userId: m.userId,
      fullName: m.user.fullName,
      email: m.user.email,
      role: m.role as OrganizationRole,
      status: m.status,
      createdAt: m.createdAt.toISOString(),
    }));
  }

  async updateMemberRole(
    adminUserId: string,
    organizationId: string,
    memberId: string,
    dto: UpdateMemberRoleDto,
  ): Promise<OrganizationMemberItem> {
    await this.requireMembership(adminUserId, organizationId, ['ADMIN']);

    const target = await this.prisma.organizationMembership.findFirst({
      where: { id: memberId, organizationId },
      include: { user: { select: { fullName: true, email: true } } },
    });

    if (!target) {
      throw new NotFoundException('Organization member not found');
    }

    if (target.role === 'ADMIN' && dto.role !== 'ADMIN') {
      const adminCount = await this.prisma.organizationMembership.count({
        where: { organizationId, role: 'ADMIN', status: 'ACTIVE' },
      });
      if (adminCount <= 1) {
        throw new BadRequestException('Cannot demote the last active organization admin');
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const m = await tx.organizationMembership.update({
        where: { id: target.id },
        data: { role: dto.role },
        include: { user: { select: { fullName: true, email: true } } },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: adminUserId,
          organizationId,
          action: 'ORGANIZATION_MEMBER_ROLE_UPDATED',
          targetType: 'OrganizationMembership',
          targetId: m.id,
          metadata: { targetUserId: m.userId, previousRole: target.role, newRole: dto.role },
        },
      });

      return m;
    });

    return {
      id: updated.id,
      userId: updated.userId,
      fullName: updated.user.fullName,
      email: updated.user.email,
      role: updated.role as OrganizationRole,
      status: updated.status,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async createUniversityClaim(
    userId: string,
    organizationId: string,
    dto: CreateUniversityClaimDto,
  ) {
    const actor = await this.getActorScope(userId);
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true, name: true, isDemo: true, demoSessionId: true },
    });
    if (!org) {
      throw new NotFoundException('Instituição não encontrada.');
    }
    if (org.isDemo !== actor.isDemo || (actor.isDemo && org.demoSessionId !== actor.demoSessionId)) {
      throw new ForbiddenException('Isolamento de ambiente impede reivindicar esta instituição.');
    }

    const existingPending = await this.prisma.universityClaimRequest.findFirst({
      where: { userId, organizationId, status: 'PENDING' },
    });
    if (existingPending) {
      throw new ConflictException(
        'Você já possui uma solicitação de reivindicação pendente para esta instituição.',
      );
    }

    const existingAdmin = await this.prisma.organizationMembership.findFirst({
      where: { organizationId, role: 'ADMIN', status: 'ACTIVE' },
    });
    const isFirstAdmin = !existingAdmin;
    const initialStatus = isFirstAdmin ? 'APPROVED' : 'PENDING';

    const claim = await this.prisma.universityClaimRequest.create({
      data: {
        userId,
        organizationId,
        institutionalEmail: dto.institutionalEmail.trim().toLowerCase(),
        requestedRole: dto.requestedRole ?? 'ADMIN',
        documentationNote: dto.documentationNote?.trim() || null,
        status: initialStatus,
        reviewedAt: isFirstAdmin ? new Date() : null,
        reviewNotes: isFirstAdmin
          ? 'Primeiro administrador institucional autoconcedido para IES oficial e-MEC.'
          : null,
      },
    });

    if (isFirstAdmin) {
      await this.prisma.organizationMembership.upsert({
        where: { organizationId_userId: { organizationId, userId } },
        create: {
          organizationId,
          userId,
          role: 'ADMIN',
          status: 'ACTIVE',
        },
        update: {
          role: 'ADMIN',
          status: 'ACTIVE',
        },
      });
    }

    await this.prisma.auditLog.create({
      data: {
        actorUserId: userId,
        organizationId,
        action: isFirstAdmin ? 'ORGANIZATION_CLAIM_AUTO_APPROVED' : 'ORGANIZATION_CLAIM_REQUESTED',
        targetType: 'UniversityClaimRequest',
        targetId: claim.id,
        metadata: {
          organizationName: org.name,
          institutionalEmail: claim.institutionalEmail,
          requestedRole: claim.requestedRole,
          autoApproved: isFirstAdmin,
        },
      },
    });

    return {
      id: claim.id,
      organizationId: claim.organizationId,
      organizationName: org.name,
      institutionalEmail: claim.institutionalEmail,
      requestedRole: claim.requestedRole,
      documentationNote: claim.documentationNote,
      status: claim.status,
      createdAt: claim.createdAt.toISOString(),
    };
  }
}
