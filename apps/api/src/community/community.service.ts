import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CommunityResourceItem, ResourceCopyItem } from '@ementaris/types';
import { OrganizationsService } from '../organizations/organizations.service';
import { PrismaService } from '../prisma/prisma.service';
import { scanForPrivateInformation } from './community-privacy';
import type {
  CreateCommunityResourceDto,
  PublishResourceDto,
  RateResourceDto,
  SearchCommunityDto,
  UnpublishResourceDto,
} from './community.dto';

@Injectable()
export class CommunityService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(OrganizationsService) private readonly orgs: OrganizationsService,
  ) {}

  private mapResource(
    r: {
      id: string;
      authorUserId: string;
      organizationId: string | null;
      title: string;
      summary: string;
      content: string;
      subjectArea: string;
      license: string;
      tags: string[];
      visibility: CommunityResourceItem['visibility'];
      publicationStatus: CommunityResourceItem['publicationStatus'];
      currentVersion: number;
      publishedAt: Date | null;
      unpublishedAt: Date | null;
      createdAt: Date;
      updatedAt: Date;
      author: { fullName: string };
      ratings: Array<{ score: number }>;
      bookmarks: Array<{ userId: string }>;
      _count: { copies: number };
    },
    viewerUserId?: string,
  ): CommunityResourceItem {
    const ratingCount = r.ratings.length;
    const averageRating =
      ratingCount > 0
        ? Number((r.ratings.reduce((acc, item) => acc + item.score, 0) / ratingCount).toFixed(2))
        : null;

    return {
      id: r.id,
      authorUserId: r.authorUserId,
      authorName: r.author.fullName,
      organizationId: r.organizationId,
      title: r.title,
      summary: r.summary,
      content: r.content,
      subjectArea: r.subjectArea,
      license: r.license,
      tags: r.tags,
      visibility: r.visibility,
      publicationStatus: r.publicationStatus,
      currentVersion: r.currentVersion,
      averageRating,
      ratingCount,
      bookmarkCount: r.bookmarks.length,
      copyCount: r._count.copies,
      isBookmarkedByMe: viewerUserId ? r.bookmarks.some((b) => b.userId === viewerUserId) : false,
      publishedAt: r.publishedAt ? r.publishedAt.toISOString() : null,
      unpublishedAt: r.unpublishedAt ? r.unpublishedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  }

  private readonly resourceInclude = {
    author: { select: { fullName: true } },
    ratings: { select: { score: true } },
    bookmarks: { select: { userId: true } },
    _count: { select: { copies: true } },
  } as const;

  async createResource(
    userId: string,
    dto: CreateCommunityResourceDto,
  ): Promise<CommunityResourceItem> {
    if (dto.organizationId) {
      await this.orgs.requireMembership(userId, dto.organizationId);
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const resource = await tx.communityResource.create({
        data: {
          authorUserId: userId,
          organizationId: dto.organizationId || null,
          title: dto.title.trim(),
          summary: dto.summary.trim(),
          content: dto.content.trim(),
          subjectArea: dto.subjectArea.trim(),
          license: dto.license?.trim() || 'CC-BY-4.0',
          tags: (dto.tags ?? []).map((t) => t.trim()).filter(Boolean),
          visibility: 'PRIVATE',
          publicationStatus: 'DRAFT',
          currentVersion: 1,
        },
        include: this.resourceInclude,
      });

      await tx.resourceVersion.create({
        data: {
          resourceId: resource.id,
          versionNumber: 1,
          title: resource.title,
          summary: resource.summary,
          content: resource.content,
          changelog: 'Versão inicial privada',
        },
      });

      return resource;
    });

    return this.mapResource(created, userId);
  }

  async listMyResources(userId: string): Promise<CommunityResourceItem[]> {
    const list = await this.prisma.communityResource.findMany({
      where: { authorUserId: userId },
      orderBy: { updatedAt: 'desc' },
      include: this.resourceInclude,
    });
    return list.map((r) => this.mapResource(r, userId));
  }

  private async getAuthorScopeFilter(userId: string) {
    const viewer = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isDemo: true, demoSessionId: true },
    });
    if (viewer?.isDemo && viewer.demoSessionId) {
      return { author: { isDemo: true, demoSessionId: viewer.demoSessionId } };
    }
    return { author: { isDemo: false } };
  }

  private async ensureVisibleToViewer(
    userId: string,
    resource: { visibility: string; publicationStatus: string; authorUserId: string },
  ) {
    if (resource.visibility !== 'PUBLIC' || resource.publicationStatus !== 'PUBLISHED') {
      throw new NotFoundException('Published community resource not found');
    }
    const [viewer, author] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { isDemo: true, demoSessionId: true },
      }),
      this.prisma.user.findUnique({
        where: { id: resource.authorUserId },
        select: { isDemo: true, demoSessionId: true },
      }),
    ]);
    if (viewer?.isDemo) {
      if (!author?.isDemo || author.demoSessionId !== viewer.demoSessionId) {
        throw new NotFoundException('Published community resource not found');
      }
    } else if (author?.isDemo) {
      throw new NotFoundException('Published community resource not found');
    }
  }

  async discoverPublicResources(
    userId: string,
    query: SearchCommunityDto,
  ): Promise<CommunityResourceItem[]> {
    const q = query.q?.trim();
    const subjectArea = query.subjectArea?.trim();
    const authorScope = await this.getAuthorScopeFilter(userId);

    const list = await this.prisma.communityResource.findMany({
      where: {
        visibility: 'PUBLIC',
        publicationStatus: 'PUBLISHED',
        ...authorScope,
        ...(subjectArea ? { subjectArea: { contains: subjectArea, mode: 'insensitive' } } : {}),
        ...(q
          ? {
              OR: [
                { title: { contains: q, mode: 'insensitive' } },
                { summary: { contains: q, mode: 'insensitive' } },
                { subjectArea: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { publishedAt: 'desc' },
      include: this.resourceInclude,
    });

    return list.map((r) => this.mapResource(r, userId));
  }

  async publishResource(
    userId: string,
    resourceId: string,
    dto: PublishResourceDto,
  ): Promise<{ resource: CommunityResourceItem; privacyWarnings: string[] }> {
    const resource = await this.prisma.communityResource.findUnique({
      where: { id: resourceId },
    });
    if (!resource) {
      throw new NotFoundException('Resource not found');
    }
    if (resource.authorUserId !== userId) {
      throw new ForbiddenException('Only the author can publish this resource');
    }

    const warnings = scanForPrivateInformation(resource.title, resource.summary, resource.content);
    if (warnings.length > 0 && !dto.acknowledgePrivacyWarnings) {
      throw new BadRequestException(
        `Privacy check warnings: ${warnings.join(' ')} (confirm acknowledgePrivacyWarnings=true after removing private info)`,
      );
    }

    const nextVersion =
      resource.publicationStatus === 'DRAFT' ? resource.currentVersion : resource.currentVersion + 1;

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.communityResource.update({
        where: { id: resource.id },
        data: {
          visibility: 'PUBLIC',
          publicationStatus: 'PUBLISHED',
          currentVersion: nextVersion,
          publishedAt: new Date(),
        },
        include: this.resourceInclude,
      });

      if (nextVersion > resource.currentVersion) {
        await tx.resourceVersion.create({
          data: {
            resourceId: resource.id,
            versionNumber: nextVersion,
            title: resource.title,
            summary: resource.summary,
            content: resource.content,
            changelog: dto.changelog?.trim() ?? `Publicação v${nextVersion}`,
          },
        });
      }

      await tx.resourcePublication.create({
        data: {
          resourceId: resource.id,
          action: 'PUBLISHED',
          privacyWarnings: warnings,
          notes: dto.notes?.trim() ?? null,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          organizationId: resource.organizationId,
          action: 'COMMUNITY_RESOURCE_PUBLISHED',
          targetType: 'CommunityResource',
          targetId: resource.id,
          metadata: { version: nextVersion, warningsCount: warnings.length },
        },
      });

      return saved;
    });

    return {
      resource: this.mapResource(updated, userId),
      privacyWarnings: warnings,
    };
  }

  async unpublishResource(
    userId: string,
    resourceId: string,
    dto: UnpublishResourceDto,
  ): Promise<CommunityResourceItem> {
    const resource = await this.prisma.communityResource.findUnique({
      where: { id: resourceId },
    });
    if (!resource) {
      throw new NotFoundException('Resource not found');
    }
    if (resource.authorUserId !== userId) {
      throw new ForbiddenException('Only the author can unpublish this resource');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.communityResource.update({
        where: { id: resource.id },
        data: {
          visibility: 'PRIVATE',
          publicationStatus: 'UNPUBLISHED',
          unpublishedAt: new Date(),
        },
        include: this.resourceInclude,
      });

      await tx.resourcePublication.create({
        data: {
          resourceId: resource.id,
          action: 'UNPUBLISHED',
          notes: dto.notes?.trim() ?? 'Retirado pelo autor; cópias existentes mantêm atribuição.',
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          organizationId: resource.organizationId,
          action: 'COMMUNITY_RESOURCE_UNPUBLISHED',
          targetType: 'CommunityResource',
          targetId: resource.id,
          metadata: { notes: dto.notes ?? null },
        },
      });

      return saved;
    });

    return this.mapResource(updated, userId);
  }

  async rateResource(
    userId: string,
    resourceId: string,
    dto: RateResourceDto,
  ): Promise<CommunityResourceItem> {
    const resource = await this.prisma.communityResource.findUnique({
      where: { id: resourceId },
    });
    if (!resource) {
      throw new NotFoundException('Published community resource not found');
    }
    await this.ensureVisibleToViewer(userId, resource);

    await this.prisma.resourceRating.upsert({
      where: { resourceId_userId: { resourceId, userId } },
      update: { score: dto.score, comment: dto.comment?.trim() ?? null },
      create: { resourceId, userId, score: dto.score, comment: dto.comment?.trim() ?? null },
    });

    const refreshed = await this.prisma.communityResource.findUniqueOrThrow({
      where: { id: resourceId },
      include: this.resourceInclude,
    });
    return this.mapResource(refreshed, userId);
  }

  async toggleBookmark(
    userId: string,
    resourceId: string,
  ): Promise<{ bookmarked: boolean; bookmarkCount: number }> {
    const resource = await this.prisma.communityResource.findUnique({
      where: { id: resourceId },
    });
    if (!resource) {
      throw new NotFoundException('Published community resource not found');
    }
    await this.ensureVisibleToViewer(userId, resource);

    const existing = await this.prisma.resourceBookmark.findUnique({
      where: { resourceId_userId: { resourceId, userId } },
    });

    if (existing) {
      await this.prisma.resourceBookmark.delete({ where: { id: existing.id } });
    } else {
      await this.prisma.resourceBookmark.create({ data: { resourceId, userId } });
    }

    const count = await this.prisma.resourceBookmark.count({ where: { resourceId } });
    return { bookmarked: !existing, bookmarkCount: count };
  }

  async copyToPersonalSpace(userId: string, resourceId: string): Promise<ResourceCopyItem> {
    const resource = await this.prisma.communityResource.findUnique({
      where: { id: resourceId },
      include: { author: { select: { fullName: true } } },
    });
    if (!resource) {
      throw new NotFoundException('Published community resource not found');
    }
    await this.ensureVisibleToViewer(userId, resource);

    const space = await this.prisma.personalSpace.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!space) {
      throw new NotFoundException('Personal space not found');
    }

    const copy = await this.prisma.$transaction(async (tx) => {
      const personalRes = await tx.personalResource.create({
        data: {
          personalSpaceId: space.id,
          title: `${resource.title} (Cópia)`,
          content: `[Atribuição: ${resource.author.fullName} · v${resource.currentVersion} · Licença ${resource.license}]\n\n${resource.summary}\n\n${resource.content}`,
          tags: [...resource.tags, 'community-copy'],
        },
      });

      return tx.resourceCopy.create({
        data: {
          sourceResourceId: resource.id,
          copiedByUserId: userId,
          targetPersonalResId: personalRes.id,
          originalAuthorName: resource.author.fullName,
          originalTitle: resource.title,
          originalVersion: resource.currentVersion,
        },
      });
    });

    return {
      id: copy.id,
      sourceResourceId: copy.sourceResourceId,
      targetPersonalResId: copy.targetPersonalResId,
      originalAuthorName: copy.originalAuthorName,
      originalTitle: copy.originalTitle,
      originalVersion: copy.originalVersion,
      sourcePublicationStatus: resource.publicationStatus,
      createdAt: copy.createdAt.toISOString(),
    };
  }

  async listMyCopies(userId: string): Promise<ResourceCopyItem[]> {
    const copies = await this.prisma.resourceCopy.findMany({
      where: { copiedByUserId: userId },
      orderBy: { createdAt: 'desc' },
      include: { sourceResource: { select: { publicationStatus: true } } },
    });

    return copies.map((c) => ({
      id: c.id,
      sourceResourceId: c.sourceResourceId,
      targetPersonalResId: c.targetPersonalResId,
      originalAuthorName: c.originalAuthorName,
      originalTitle: c.originalTitle,
      originalVersion: c.originalVersion,
      sourcePublicationStatus: c.sourceResource.publicationStatus,
      createdAt: c.createdAt.toISOString(),
    }));
  }
}
