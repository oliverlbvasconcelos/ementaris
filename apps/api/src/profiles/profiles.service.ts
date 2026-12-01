import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  CollaboratorStatus,
  EngineVisibility,
  ExploreInstitutionProfileItem,
  ExplorePersonProfileItem,
  ExploreProfilesResponse,
  InstitutionSocialLinks,
  InstitutionVerificationStatus,
  MyEditableProfileResponse,
  OrganizationRole,
  OrganizationType,
  Perspective,
  ProfileEngineSummary,
  ProfileMembershipSummary,
  ProfileUnitSummary,
  PublicInstitutionProfileResponse,
  PublicPersonalProfileResponse,
} from '@ementaris/types';
import { PrismaService } from '../prisma/prisma.service';
import { validateAndSanitizeImageUpload } from './image-validation.util';
import { MediaStorageService } from './media-storage.service';
import type {
  UpdateInstitutionProfileDto,
  UpdateMyMembershipDto,
  UpdateMyProfileDto,
} from './profiles.dto';
import {
  normalizeSlugCandidate,
  validateExplicitSlug,
  validateOptionalSafeUrl,
} from './slug.util';

@Injectable()
export class ProfilesService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(MediaStorageService) private readonly mediaStorage: MediaStorageService,
  ) {}

  async generateUniqueUsername(fullName: string, excludeUserId?: string): Promise<string> {
    const base = normalizeSlugCandidate(fullName, 'usuario');
    let candidate = base;
    let suffix = 2;

    while (suffix < 1000) {
      const existing = await this.prisma.user.findFirst({
        where: {
          username: candidate,
          ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
        },
        select: { id: true },
      });
      if (!existing) {
        return candidate;
      }
      candidate = `${base.slice(0, 34)}-${suffix}`;
      suffix++;
    }

    return `${base.slice(0, 28)}-${Date.now().toString(36).slice(-6)}`;
  }

  async ensureUsername(userId: string): Promise<string> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, fullName: true, username: true },
    });
    if (!user) throw new NotFoundException('Usuário não encontrado.');
    if (user.username) return user.username;

    const generated = await this.generateUniqueUsername(user.fullName, user.id);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { username: generated },
    });
    return generated;
  }

  async getMyEditableProfile(userId: string): Promise<MyEditableProfileResponse> {
    const username = await this.ensureUsername(userId);
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        profile: true,
        memberships: {
          where: { status: 'ACTIVE' },
          include: {
            organization: {
              select: {
                id: true,
                slug: true,
                name: true,
                type: true,
                logoStorageKey: true,
                isPublic: true,
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!user) throw new NotFoundException('Usuário não encontrado.');

    const profile = user.profile;
    return {
      userId: user.id,
      email: user.email,
      emailVerified: user.emailVerifiedAt !== null,
      username,
      fullName: user.fullName,
      avatarUrl: this.mediaStorage.buildPublicUrl(user.avatarStorageKey),
      perspective: (profile?.perspective as Perspective) ?? 'SELF_LEARNER',
      headline: profile?.headline ?? null,
      bio: profile?.bio ?? null,
      institutionText: profile?.institutionText ?? null,
      courseOrArea: profile?.courseOrArea ?? null,
      interests: profile?.interests ?? [],
      websiteUrl: profile?.websiteUrl ?? null,
      lattesUrl: user.lattesUrl ?? null,
      githubUrl: user.githubUrl ?? null,
      linkedinUrl: user.linkedinUrl ?? null,
      visibility: {
        isPublic: profile?.isPublic ?? true,
        showBio: profile?.showBio ?? true,
        showInstitution: profile?.showInstitution ?? true,
        showInterests: profile?.showInterests ?? true,
        showSocialLinks: profile?.showSocialLinks ?? true,
        showMemberships: profile?.showMemberships ?? true,
        showContributions: profile?.showContributions ?? true,
      },
      memberships: user.memberships.map((m) => ({
        organizationId: m.organization.id,
        organizationSlug: m.organization.slug,
        organizationName: m.organization.name,
        organizationType: m.organization.type as OrganizationType,
        organizationLogoUrl: this.mediaStorage.buildPublicUrl(m.organization.logoStorageKey),
        organizationIsPublic: m.organization.isPublic,
        role: m.role as OrganizationRole,
        title: m.title ?? null,
        isPublic: m.isPublic,
      })),
      termsAcceptedAt: user.termsAcceptedAt ? user.termsAcceptedAt.toISOString() : null,
      termsVersion: user.termsVersion ?? null,
    };
  }

  async updateMyProfile(userId: string, dto: UpdateMyProfileDto): Promise<MyEditableProfileResponse> {
    const current = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    });
    if (!current) throw new NotFoundException('Usuário não encontrado.');

    const nextFullName = dto.fullName !== undefined ? dto.fullName.trim() : current.fullName;
    if (nextFullName.length < 2) {
      throw new BadRequestException('O nome público deve ter pelo menos 2 caracteres.');
    }

    let nextUsername = current.username ?? (await this.ensureUsername(userId));
    const previousSlugs = new Set(current.profile?.previousSlugs ?? []);

    if (dto.username !== undefined) {
      const validatedSlug = validateExplicitSlug(dto.username);
      if (validatedSlug !== nextUsername) {
        const conflict = await this.prisma.user.findFirst({
          where: {
            username: validatedSlug,
            id: { not: userId },
          },
          select: { id: true },
        });
        if (conflict) {
          throw new ConflictException('Este identificador já está em uso por outro perfil.');
        }
        if (nextUsername) {
          previousSlugs.add(nextUsername);
        }
        previousSlugs.delete(validatedSlug);
        nextUsername = validatedSlug;
      }
    }

    const websiteUrl =
      dto.websiteUrl !== undefined
        ? validateOptionalSafeUrl(dto.websiteUrl, 'Site pessoal')
        : undefined;
    const lattesUrl =
      dto.lattesUrl !== undefined
        ? validateOptionalSafeUrl(dto.lattesUrl, 'Currículo Lattes')
        : undefined;
    const githubUrl =
      dto.githubUrl !== undefined
        ? validateOptionalSafeUrl(dto.githubUrl, 'GitHub')
        : undefined;
    const linkedinUrl =
      dto.linkedinUrl !== undefined
        ? validateOptionalSafeUrl(dto.linkedinUrl, 'LinkedIn')
        : undefined;

    const cleanedInterests =
      dto.interests !== undefined
        ? Array.from(
            new Set(
              dto.interests
                .map((item) => item.trim())
                .filter((item) => item.length > 0)
                .slice(0, 20),
            ),
          )
        : undefined;

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          fullName: nextFullName,
          username: nextUsername,
          ...(lattesUrl !== undefined ? { lattesUrl } : {}),
          ...(githubUrl !== undefined ? { githubUrl } : {}),
          ...(linkedinUrl !== undefined ? { linkedinUrl } : {}),
        },
      });

      const profileUpdate: Prisma.UserProfileUpdateInput = {
        ...(dto.perspective !== undefined ? { perspective: dto.perspective } : {}),
        ...(dto.headline !== undefined ? { headline: dto.headline?.trim() || null } : {}),
        ...(dto.bio !== undefined ? { bio: dto.bio?.trim() || null } : {}),
        ...(dto.institutionText !== undefined
          ? { institutionText: dto.institutionText?.trim() || null }
          : {}),
        ...(dto.courseOrArea !== undefined
          ? { courseOrArea: dto.courseOrArea?.trim() || null }
          : {}),
        ...(cleanedInterests !== undefined ? { interests: cleanedInterests } : {}),
        ...(websiteUrl !== undefined ? { websiteUrl } : {}),
        ...(dto.isPublic !== undefined ? { isPublic: dto.isPublic } : {}),
        ...(dto.showBio !== undefined ? { showBio: dto.showBio } : {}),
        ...(dto.showInstitution !== undefined ? { showInstitution: dto.showInstitution } : {}),
        ...(dto.showInterests !== undefined ? { showInterests: dto.showInterests } : {}),
        ...(dto.showSocialLinks !== undefined ? { showSocialLinks: dto.showSocialLinks } : {}),
        ...(dto.showMemberships !== undefined ? { showMemberships: dto.showMemberships } : {}),
        ...(dto.showContributions !== undefined
          ? { showContributions: dto.showContributions }
          : {}),
        previousSlugs: Array.from(previousSlugs).slice(-10),
      };

      await tx.userProfile.upsert({
        where: { userId },
        update: profileUpdate,
        create: {
          userId,
          perspective: dto.perspective ?? 'SELF_LEARNER',
          headline: dto.headline?.trim() || null,
          bio: dto.bio?.trim() || null,
          institutionText: dto.institutionText?.trim() || null,
          courseOrArea: dto.courseOrArea?.trim() || null,
          interests: cleanedInterests ?? [],
          websiteUrl: websiteUrl ?? null,
          isPublic: dto.isPublic ?? true,
          showBio: dto.showBio ?? true,
          showInstitution: dto.showInstitution ?? true,
          showInterests: dto.showInterests ?? true,
          showSocialLinks: dto.showSocialLinks ?? true,
          showMemberships: dto.showMemberships ?? true,
          showContributions: dto.showContributions ?? true,
          previousSlugs: Array.from(previousSlugs).slice(-10),
          onboardingCompleted: true,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          action: 'profile.personal.updated',
          targetType: 'UserProfile',
          targetId: userId,
          metadata: {
            username: nextUsername,
            isPublic: dto.isPublic ?? current.profile?.isPublic ?? true,
          },
        },
      });
    });

    return this.getMyEditableProfile(userId);
  }

  async uploadMyAvatar(
    userId: string,
    file: { buffer?: Buffer; size?: number; mimetype?: string } | undefined,
  ): Promise<{ avatarUrl: string }> {
    const validated = validateAndSanitizeImageUpload(file);
    const current = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, avatarStorageKey: true },
    });
    if (!current) throw new NotFoundException('Usuário não encontrado.');

    const newKey = this.mediaStorage.generateSafeKey('avatars', userId, validated.extension);
    // 1. Write new object first — if storage fails, DB and previous avatar remain intact
    await this.mediaStorage.putObject(newKey, validated.buffer, validated.mimeType);

    try {
      // 2. Update DB
      await this.prisma.user.update({
        where: { id: userId },
        data: {
          avatarStorageKey: newKey,
          avatarMimeType: validated.mimeType,
        },
      });

      await this.prisma.auditLog.create({
        data: {
          actorUserId: userId,
          action: 'profile.avatar.uploaded',
          targetType: 'User',
          targetId: userId,
          metadata: { mimeType: validated.mimeType, sizeBytes: validated.buffer.length },
        },
      });
    } catch (err) {
      // Rollback uploaded object if DB update failed
      await this.mediaStorage.deleteObject(newKey).catch(() => undefined);
      throw err;
    }

    // 3. Delete previous avatar after DB succeeded
    if (current.avatarStorageKey && current.avatarStorageKey !== newKey) {
      await this.mediaStorage.deleteObject(current.avatarStorageKey).catch(() => undefined);
    }

    return { avatarUrl: this.mediaStorage.buildPublicUrl(newKey)! };
  }

  async deleteMyAvatar(userId: string): Promise<{ removed: boolean }> {
    const current = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, avatarStorageKey: true },
    });
    if (!current) throw new NotFoundException('Usuário não encontrado.');

    await this.prisma.user.update({
      where: { id: userId },
      data: { avatarStorageKey: null, avatarMimeType: null },
    });

    if (current.avatarStorageKey) {
      await this.mediaStorage.deleteObject(current.avatarStorageKey).catch(() => undefined);
    }

    await this.prisma.auditLog.create({
      data: {
        actorUserId: userId,
        action: 'profile.avatar.removed',
        targetType: 'User',
        targetId: userId,
      },
    });

    return { removed: true };
  }

  async updateMyMembership(
    userId: string,
    organizationId: string,
    dto: UpdateMyMembershipDto,
  ): Promise<ProfileMembershipSummary> {
    const membership = await this.prisma.organizationMembership.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
      include: {
        organization: {
          select: {
            id: true,
            slug: true,
            name: true,
            type: true,
            logoStorageKey: true,
            isPublic: true,
          },
        },
      },
    });

    if (!membership || membership.status !== 'ACTIVE') {
      throw new NotFoundException('Vínculo institucional ativo não encontrado.');
    }

    const updated = await this.prisma.organizationMembership.update({
      where: { id: membership.id },
      data: {
        ...(dto.isPublic !== undefined ? { isPublic: dto.isPublic } : {}),
        ...(dto.title !== undefined ? { title: dto.title?.trim() || null } : {}),
      },
      include: {
        organization: {
          select: {
            id: true,
            slug: true,
            name: true,
            type: true,
            logoStorageKey: true,
            isPublic: true,
          },
        },
      },
    });

    return {
      organizationId: updated.organization.id,
      organizationSlug: updated.organization.slug,
      organizationName: updated.organization.name,
      organizationType: updated.organization.type as OrganizationType,
      organizationLogoUrl: this.mediaStorage.buildPublicUrl(updated.organization.logoStorageKey),
      organizationIsPublic: updated.organization.isPublic,
      role: updated.role as OrganizationRole,
      title: updated.title ?? null,
      isPublic: updated.isPublic,
    };
  }

  async leaveOrganization(userId: string, organizationId: string): Promise<{ left: boolean }> {
    const membership = await this.prisma.organizationMembership.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });
    if (!membership || membership.status !== 'ACTIVE') {
      throw new NotFoundException('Vínculo institucional ativo não encontrado.');
    }

    if (membership.role === 'ADMIN') {
      const adminCount = await this.prisma.organizationMembership.count({
        where: { organizationId, role: 'ADMIN', status: 'ACTIVE' },
      });
      if (adminCount <= 1) {
        throw new BadRequestException(
          'Você é o último administrador ativo desta instituição. Promova outro administrador antes de encerrar seu vínculo.',
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.organizationMembership.delete({ where: { id: membership.id } });
      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          organizationId,
          action: 'organization.membership.left',
          targetType: 'OrganizationMembership',
          targetId: membership.id,
        },
      });
    });

    return { left: true };
  }

  async getPublicPersonalProfile(
    rawSlug: string,
    viewerUserId?: string | null,
    previewAsVisitor = false,
  ): Promise<PublicPersonalProfileResponse> {
    const slug = rawSlug.trim().toLowerCase();
    if (!slug) throw new NotFoundException('Perfil não encontrado.');

    let user = await this.prisma.user.findUnique({
      where: { username: slug },
      include: { profile: true },
    });

    let redirectSlug: string | null = null;
    if (!user) {
      const byHistory = await this.prisma.userProfile.findFirst({
        where: { previousSlugs: { has: slug } },
        include: { user: { include: { profile: true } } },
      });
      if (byHistory?.user) {
        user = byHistory.user;
        redirectSlug = user.username ?? null;
      }
    }

    if (!user) {
      throw new NotFoundException('Perfil não encontrado.');
    }

    const isOwnProfile = Boolean(viewerUserId && viewerUserId === user.id);
    const profile = user.profile;
    const isPublic = profile?.isPublic ?? true;

    // Never leak private profile data to visitors (or when owner previews as visitor)
    if (!isPublic && (!isOwnProfile || previewAsVisitor)) {
      return {
        status: 'private',
        redirectSlug,
        isOwnProfile,
        profile: null,
      };
    }

    const showBio = profile?.showBio ?? true;
    const showInstitution = profile?.showInstitution ?? true;
    const showInterests = profile?.showInterests ?? true;
    const showSocialLinks = profile?.showSocialLinks ?? true;
    const showMemberships = profile?.showMemberships ?? true;
    const showContributions = profile?.showContributions ?? true;

    const [memberships, engines, authoredUnits, curatedUnits] = await Promise.all([
      showMemberships
        ? this.prisma.organizationMembership.findMany({
            where: {
              userId: user.id,
              status: 'ACTIVE',
              isPublic: true,
              organization: { isPublic: true, isDemo: false },
            },
            include: {
              organization: {
                select: {
                  id: true,
                  slug: true,
                  name: true,
                  type: true,
                  logoStorageKey: true,
                  isPublic: true,
                },
              },
            },
            orderBy: { createdAt: 'asc' },
          })
        : Promise.resolve([]),
      showContributions
        ? this.prisma.editorialEngine.findMany({
            where: {
              ownerUserId: user.id,
              visibility: 'COMMUNITY_APPROVED',
            },
            include: {
              organization: { select: { slug: true, name: true, isPublic: true } },
              _count: { select: { studyUnits: true } },
            },
            orderBy: { updatedAt: 'desc' },
            take: 24,
          })
        : Promise.resolve([]),
      showContributions
        ? this.prisma.studyUnit.findMany({
            where: {
              authorUserId: user.id,
              status: 'APPROVED_PUBLISHED',
            },
            include: {
              organization: { select: { slug: true, name: true, isPublic: true } },
            },
            orderBy: { publishedAt: 'desc' },
            take: 24,
          })
        : Promise.resolve([]),
      showContributions
        ? this.prisma.studyUnit.findMany({
            where: {
              curatedById: user.id,
              status: 'APPROVED_PUBLISHED',
            },
            include: {
              organization: { select: { slug: true, name: true, isPublic: true } },
            },
            orderBy: { curatedAt: 'desc' },
            take: 24,
          })
        : Promise.resolve([]),
    ]);

    const mappedMemberships: ProfileMembershipSummary[] = memberships.map((m) => ({
      organizationId: m.organization.id,
      organizationSlug: m.organization.slug,
      organizationName: m.organization.name,
      organizationType: m.organization.type as OrganizationType,
      organizationLogoUrl: this.mediaStorage.buildPublicUrl(m.organization.logoStorageKey),
      organizationIsPublic: m.organization.isPublic,
      role: m.role as OrganizationRole,
      title: m.title ?? null,
      isPublic: m.isPublic,
    }));

    const mappedEngines: ProfileEngineSummary[] = engines.map((e) => ({
      id: e.id,
      slug: e.slug,
      name: e.name,
      description: e.description,
      areaSlug: e.areaSlug,
      visibility: e.visibility as EngineVisibility,
      unitsGeneratedCount: e._count.studyUnits,
      organizationSlug: e.organization?.isPublic ? e.organization.slug : null,
      organizationName: e.organization?.isPublic ? e.organization.name : null,
    }));

    const mapUnit = (u: {
      id: string;
      code: string;
      title: string;
      areaSlug: string;
      mracScore: number;
      publishedAt: Date | null;
      curatedAt: Date | null;
      organization: { slug: string; name: string; isPublic: boolean } | null;
    }): ProfileUnitSummary => ({
      id: u.id,
      code: u.code,
      title: u.title,
      areaSlug: u.areaSlug,
      mracScore: u.mracScore,
      publishedAt: u.publishedAt ? u.publishedAt.toISOString() : null,
      curatedAt: u.curatedAt ? u.curatedAt.toISOString() : null,
      organizationSlug: u.organization?.isPublic ? u.organization.slug : null,
      organizationName: u.organization?.isPublic ? u.organization.name : null,
    });

    return {
      status: isPublic ? 'public' : 'private',
      redirectSlug,
      isOwnProfile,
      profile: {
        slug: user.username ?? slug,
        fullName: user.fullName,
        avatarUrl: this.mediaStorage.buildPublicUrl(user.avatarStorageKey),
        perspective: (profile?.perspective as Perspective) ?? 'SELF_LEARNER',
        collaboratorStatus: user.collaboratorStatus as CollaboratorStatus,
        headline: showBio ? (profile?.headline ?? null) : null,
        bio: showBio ? (profile?.bio ?? null) : null,
        institutionText: showInstitution ? (profile?.institutionText ?? null) : null,
        courseOrArea: showInstitution ? (profile?.courseOrArea ?? null) : null,
        interests: showInterests ? (profile?.interests ?? []) : [],
        websiteUrl: showSocialLinks ? (profile?.websiteUrl ?? null) : null,
        lattesUrl: showSocialLinks ? (user.lattesUrl ?? null) : null,
        githubUrl: showSocialLinks ? (user.githubUrl ?? null) : null,
        linkedinUrl: showSocialLinks ? (user.linkedinUrl ?? null) : null,
        memberships: mappedMemberships,
        editorialEngines: mappedEngines,
        authoredUnits: authoredUnits.map(mapUnit),
        curatedUnits: curatedUnits.map(mapUnit),
      },
    };
  }

  // ==========================================
  // PERFIL INSTITUCIONAL PÚBLICO E EDIÇÃO
  // ==========================================

  private async requireInstitutionAdmin(userId: string, organizationId: string): Promise<void> {
    const [user, membership] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { isHubAdmin: true } }),
      this.prisma.organizationMembership.findUnique({
        where: { organizationId_userId: { organizationId, userId } },
      }),
    ]);

    const isOrgAdmin = membership?.status === 'ACTIVE' && membership.role === 'ADMIN';
    if (!isOrgAdmin && !user?.isHubAdmin) {
      throw new ForbiddenException(
        'Apenas administradores autorizados desta instituição podem editar o perfil institucional.',
      );
    }
  }

  async getPublicInstitutionProfile(
    rawSlug: string,
    viewerUserId?: string | null,
  ): Promise<PublicInstitutionProfileResponse> {
    const slug = rawSlug.trim().toLowerCase();
    if (!slug) throw new NotFoundException('Instituição não encontrada.');

    let org = await this.prisma.organization.findUnique({
      where: { slug },
      include: {
        programs: {
          select: { id: true, code: true, name: true, degreeLevel: true },
          orderBy: { name: 'asc' },
        },
      },
    });

    let redirectSlug: string | null = null;
    if (!org) {
      org = await this.prisma.organization.findFirst({
        where: { previousSlugs: { has: slug } },
        include: {
          programs: {
            select: { id: true, code: true, name: true, degreeLevel: true },
            orderBy: { name: 'asc' },
          },
        },
      });
      if (org) {
        redirectSlug = org.slug;
      }
    }

    if (!org) {
      throw new NotFoundException('Instituição não encontrada.');
    }

    let myRole: OrganizationRole | null = null;
    let canEdit = false;

    if (viewerUserId) {
      const [viewer, membership] = await Promise.all([
        this.prisma.user.findUnique({
          where: { id: viewerUserId },
          select: { isHubAdmin: true },
        }),
        this.prisma.organizationMembership.findUnique({
          where: { organizationId_userId: { organizationId: org.id, userId: viewerUserId } },
        }),
      ]);
      if (membership?.status === 'ACTIVE') {
        myRole = membership.role as OrganizationRole;
        if (membership.role === 'ADMIN') canEdit = true;
      }
      if (viewer?.isHubAdmin) {
        canEdit = true;
      }
    }

    if (!org.isPublic && !canEdit) {
      return {
        status: 'private',
        redirectSlug,
        canEdit: false,
        myRole,
        institution: null,
      };
    }

    const [engines, studyUnits, members] = await Promise.all([
      this.prisma.editorialEngine.findMany({
        where: {
          organizationId: org.id,
          visibility: 'COMMUNITY_APPROVED',
        },
        include: {
          _count: { select: { studyUnits: true } },
        },
        orderBy: { updatedAt: 'desc' },
        take: 24,
      }),
      this.prisma.studyUnit.findMany({
        where: {
          organizationId: org.id,
          status: 'APPROVED_PUBLISHED',
        },
        orderBy: { publishedAt: 'desc' },
        take: 24,
      }),
      org.showMembers
        ? this.prisma.organizationMembership.findMany({
            where: {
              organizationId: org.id,
              status: 'ACTIVE',
              isPublic: true,
              role: { in: ['ADMIN', 'FACULTY', 'CURATOR'] },
            },
            include: {
              user: {
                select: {
                  id: true,
                  username: true,
                  fullName: true,
                  avatarStorageKey: true,
                  profile: { select: { isPublic: true } },
                },
              },
            },
            orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
            take: 30,
          })
        : Promise.resolve([]),
    ]);

    const socialLinks = (
      org.socialLinks && typeof org.socialLinks === 'object' ? org.socialLinks : {}
    ) as InstitutionSocialLinks;

    return {
      status: org.isPublic ? 'public' : 'private',
      redirectSlug,
      canEdit,
      myRole,
      institution: {
        id: org.id,
        slug: org.slug,
        name: org.name,
        type: org.type as OrganizationType,
        description: org.description,
        logoUrl: this.mediaStorage.buildPublicUrl(org.logoStorageKey),
        websiteUrl: org.websiteUrl,
        socialLinks,
        knowledgeAreas: org.knowledgeAreas,
        isPublic: org.isPublic,
        showMembers: org.showMembers,
        verificationStatus: (org.verificationStatus as InstitutionVerificationStatus) || 'UNVERIFIED',
        programsCount: org.programs.length,
        programs: org.programs,
        editorialEngines: engines.map((e) => ({
          id: e.id,
          slug: e.slug,
          name: e.name,
          description: e.description,
          areaSlug: e.areaSlug,
          visibility: e.visibility as EngineVisibility,
          unitsGeneratedCount: e._count.studyUnits,
          organizationSlug: org.slug,
          organizationName: org.name,
        })),
        studyUnits: studyUnits.map((u) => ({
          id: u.id,
          code: u.code,
          title: u.title,
          areaSlug: u.areaSlug,
          mracScore: u.mracScore,
          publishedAt: u.publishedAt ? u.publishedAt.toISOString() : null,
          curatedAt: u.curatedAt ? u.curatedAt.toISOString() : null,
          organizationSlug: org.slug,
          organizationName: org.name,
        })),
        representatives: members.map((m) => {
          const isProfilePublic = m.user.profile?.isPublic ?? true;
          return {
            userId: m.user.id,
            slug: isProfilePublic ? m.user.username : null,
            fullName: m.user.fullName,
            avatarUrl: isProfilePublic
              ? this.mediaStorage.buildPublicUrl(m.user.avatarStorageKey)
              : null,
            role: m.role as OrganizationRole,
            title: m.title ?? null,
            isProfilePublic,
          };
        }),
      },
    };
  }

  async updateInstitutionProfile(
    userId: string,
    organizationId: string,
    dto: UpdateInstitutionProfileDto,
  ): Promise<PublicInstitutionProfileResponse> {
    await this.requireInstitutionAdmin(userId, organizationId);

    const org = await this.prisma.organization.findUnique({ where: { id: organizationId } });
    if (!org) throw new NotFoundException('Instituição não encontrada.');

    let nextSlug = org.slug;
    const previousSlugs = new Set(org.previousSlugs);

    if (dto.slug !== undefined) {
      const validatedSlug = validateExplicitSlug(dto.slug);
      if (validatedSlug !== org.slug) {
        const conflict = await this.prisma.organization.findFirst({
          where: { slug: validatedSlug, id: { not: organizationId } },
          select: { id: true },
        });
        if (conflict) {
          throw new ConflictException('Este identificador institucional já está em uso.');
        }
        previousSlugs.add(org.slug);
        previousSlugs.delete(validatedSlug);
        nextSlug = validatedSlug;
      }
    }

    const websiteUrl =
      dto.websiteUrl !== undefined
        ? validateOptionalSafeUrl(dto.websiteUrl, 'Site institucional')
        : undefined;

    let validatedSocialLinks: InstitutionSocialLinks | undefined;
    if (dto.socialLinks !== undefined) {
      validatedSocialLinks = {
        lattes: validateOptionalSafeUrl(dto.socialLinks.lattes, 'Lattes'),
        github: validateOptionalSafeUrl(dto.socialLinks.github, 'GitHub'),
        linkedin: validateOptionalSafeUrl(dto.socialLinks.linkedin, 'LinkedIn'),
        instagram: validateOptionalSafeUrl(dto.socialLinks.instagram, 'Instagram'),
        youtube: validateOptionalSafeUrl(dto.socialLinks.youtube, 'YouTube'),
      };
    }

    const cleanedAreas =
      dto.knowledgeAreas !== undefined
        ? Array.from(
            new Set(
              dto.knowledgeAreas
                .map((a) => a.trim())
                .filter((a) => a.length > 0)
                .slice(0, 20),
            ),
          )
        : undefined;

    await this.prisma.$transaction(async (tx) => {
      await tx.organization.update({
        where: { id: organizationId },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          slug: nextSlug,
          ...(dto.type !== undefined ? { type: dto.type } : {}),
          ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
          ...(websiteUrl !== undefined ? { websiteUrl } : {}),
          ...(validatedSocialLinks !== undefined
            ? { socialLinks: validatedSocialLinks as Prisma.InputJsonValue }
            : {}),
          ...(cleanedAreas !== undefined ? { knowledgeAreas: cleanedAreas } : {}),
          ...(dto.isPublic !== undefined ? { isPublic: dto.isPublic } : {}),
          ...(dto.showMembers !== undefined ? { showMembers: dto.showMembers } : {}),
          previousSlugs: Array.from(previousSlugs).slice(-10),
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          organizationId,
          action: 'profile.institution.updated',
          targetType: 'Organization',
          targetId: organizationId,
          metadata: { slug: nextSlug, isPublic: dto.isPublic ?? org.isPublic },
        },
      });
    });

    return this.getPublicInstitutionProfile(nextSlug, userId);
  }

  async uploadInstitutionLogo(
    userId: string,
    organizationId: string,
    file: { buffer?: Buffer; size?: number; mimetype?: string } | undefined,
  ): Promise<{ logoUrl: string }> {
    await this.requireInstitutionAdmin(userId, organizationId);
    const validated = validateAndSanitizeImageUpload(file);

    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true, logoStorageKey: true },
    });
    if (!org) throw new NotFoundException('Instituição não encontrada.');

    const newKey = this.mediaStorage.generateSafeKey('logos', organizationId, validated.extension);
    await this.mediaStorage.putObject(newKey, validated.buffer, validated.mimeType);

    try {
      await this.prisma.organization.update({
        where: { id: organizationId },
        data: {
          logoStorageKey: newKey,
          logoMimeType: validated.mimeType,
        },
      });

      await this.prisma.auditLog.create({
        data: {
          actorUserId: userId,
          organizationId,
          action: 'profile.institution_logo.uploaded',
          targetType: 'Organization',
          targetId: organizationId,
          metadata: { mimeType: validated.mimeType, sizeBytes: validated.buffer.length },
        },
      });
    } catch (err) {
      await this.mediaStorage.deleteObject(newKey).catch(() => undefined);
      throw err;
    }

    if (org.logoStorageKey && org.logoStorageKey !== newKey) {
      await this.mediaStorage.deleteObject(org.logoStorageKey).catch(() => undefined);
    }

    return { logoUrl: this.mediaStorage.buildPublicUrl(newKey)! };
  }

  async deleteInstitutionLogo(
    userId: string,
    organizationId: string,
  ): Promise<{ removed: boolean }> {
    await this.requireInstitutionAdmin(userId, organizationId);

    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true, logoStorageKey: true },
    });
    if (!org) throw new NotFoundException('Instituição não encontrada.');

    await this.prisma.organization.update({
      where: { id: organizationId },
      data: { logoStorageKey: null, logoMimeType: null },
    });

    if (org.logoStorageKey) {
      await this.mediaStorage.deleteObject(org.logoStorageKey).catch(() => undefined);
    }

    await this.prisma.auditLog.create({
      data: {
        actorUserId: userId,
        organizationId,
        action: 'profile.institution_logo.removed',
        targetType: 'Organization',
        targetId: organizationId,
      },
    });

    return { removed: true };
  }

  // ==========================================
  // EXPLORAR: DESCOBERTA DE PESSOAS E INSTITUIÇÕES
  // ==========================================

  async exploreProfiles(filters: {
    q?: string;
    type?: 'all' | 'people' | 'institutions';
    area?: string;
  }): Promise<ExploreProfilesResponse> {
    const q = filters.q?.trim() || '';
    const area = filters.area?.trim().toLowerCase() || '';
    const type = filters.type || 'all';

    const includePeople = type === 'all' || type === 'people';
    const includeInstitutions = type === 'all' || type === 'institutions';

    const [users, orgs] = await Promise.all([
      includePeople
        ? this.prisma.user.findMany({
            where: {
              isDemo: false,
              username: { not: null },
              profile: { is: { isPublic: true } },
              ...(q
                ? {
                    OR: [
                      { fullName: { contains: q, mode: 'insensitive' } },
                      { username: { contains: q, mode: 'insensitive' } },
                      {
                        profile: {
                          is: {
                            isPublic: true,
                            showInstitution: true,
                            OR: [
                              { institutionText: { contains: q, mode: 'insensitive' } },
                              { courseOrArea: { contains: q, mode: 'insensitive' } },
                            ],
                          },
                        },
                      },
                      {
                        profile: {
                          is: {
                            isPublic: true,
                            showBio: true,
                            headline: { contains: q, mode: 'insensitive' },
                          },
                        },
                      },
                    ],
                  }
                : {}),
            },
            select: {
              id: true,
              username: true,
              fullName: true,
              avatarStorageKey: true,
              collaboratorStatus: true,
              profile: {
                select: {
                  perspective: true,
                  headline: true,
                  bio: true,
                  institutionText: true,
                  courseOrArea: true,
                  interests: true,
                  showBio: true,
                  showInstitution: true,
                  showInterests: true,
                  showMemberships: true,
                  showContributions: true,
                },
              },
              memberships: {
                where: { status: 'ACTIVE', isPublic: true, organization: { isPublic: true } },
                select: { organization: { select: { name: true } } },
                take: 1,
              },
              _count: {
                select: {
                  editorialEngines: { where: { visibility: 'COMMUNITY_APPROVED' } },
                  authoredStudyUnits: { where: { status: 'APPROVED_PUBLISHED' } },
                  curatedStudyUnits: { where: { status: 'APPROVED_PUBLISHED' } },
                },
              },
            },
            orderBy: { fullName: 'asc' },
            take: 60,
          })
        : Promise.resolve([]),
      includeInstitutions
        ? this.prisma.organization.findMany({
            where: {
              isDemo: false,
              isPublic: true,
              ...(q
                ? {
                    OR: [
                      { name: { contains: q, mode: 'insensitive' } },
                      { slug: { contains: q, mode: 'insensitive' } },
                      { description: { contains: q, mode: 'insensitive' } },
                    ],
                  }
                : {}),
            },
            select: {
              id: true,
              slug: true,
              name: true,
              type: true,
              description: true,
              logoStorageKey: true,
              websiteUrl: true,
              knowledgeAreas: true,
              verificationStatus: true,
              _count: {
                select: {
                  programs: true,
                  editorialEngines: { where: { visibility: 'COMMUNITY_APPROVED' } },
                  studyUnits: { where: { status: 'APPROVED_PUBLISHED' } },
                },
              },
            },
            orderBy: { name: 'asc' },
            take: 60,
          })
        : Promise.resolve([]),
    ]);

    const people: ExplorePersonProfileItem[] = users
      .map((u) => {
        const p = u.profile;
        const showBio = p?.showBio ?? true;
        const showInstitution = p?.showInstitution ?? true;
        const showInterests = p?.showInterests ?? true;
        const showMemberships = p?.showMemberships ?? true;
        const showContributions = p?.showContributions ?? true;

        const institutionLabel = showMemberships && u.memberships[0]
          ? u.memberships[0].organization.name
          : showInstitution
            ? (p?.institutionText ?? null)
            : null;

        return {
          slug: u.username!,
          fullName: u.fullName,
          avatarUrl: this.mediaStorage.buildPublicUrl(u.avatarStorageKey),
          perspective: (p?.perspective as Perspective) ?? 'SELF_LEARNER',
          collaboratorStatus: u.collaboratorStatus as CollaboratorStatus,
          headline: showBio ? (p?.headline ?? null) : null,
          bio: showBio ? (p?.bio ?? null) : null,
          institutionLabel,
          courseOrArea: showInstitution ? (p?.courseOrArea ?? null) : null,
          interests: showInterests ? (p?.interests ?? []) : [],
          enginesCount: showContributions ? u._count.editorialEngines : 0,
          authoredUnitsCount: showContributions ? u._count.authoredStudyUnits : 0,
          curatedUnitsCount: showContributions ? u._count.curatedStudyUnits : 0,
        };
      })
      .filter((person) => {
        if (!area) return true;
        const haystack = [
          ...person.interests,
          person.courseOrArea ?? '',
          person.headline ?? '',
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(area);
      });

    const institutions: ExploreInstitutionProfileItem[] = orgs
      .map((o) => ({
        id: o.id,
        slug: o.slug,
        name: o.name,
        type: o.type as OrganizationType,
        description: o.description,
        logoUrl: this.mediaStorage.buildPublicUrl(o.logoStorageKey),
        websiteUrl: o.websiteUrl,
        knowledgeAreas: o.knowledgeAreas,
        verificationStatus: (o.verificationStatus as InstitutionVerificationStatus) || 'UNVERIFIED',
        programsCount: o._count.programs,
        enginesCount: o._count.editorialEngines,
        unitsCount: o._count.studyUnits,
      }))
      .filter((inst) => {
        if (!area) return true;
        const haystack = [...inst.knowledgeAreas, inst.description ?? ''].join(' ').toLowerCase();
        return haystack.includes(area);
      });

    return { people, institutions };
  }
}
