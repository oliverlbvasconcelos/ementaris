import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { LearningPathItem, PersonalCollectionItem } from '@ementaris/types';
import { assertSafeHttpUrl } from '../common/url.util';
import { PrismaService } from '../prisma/prisma.service';
import type {
  AddCollectionItemDto,
  AddPathStepDto,
  CreateCollectionDto,
  CreateLearningPathDto,
  TogglePathStepDto,
  UpdateLearningPathDto,
} from './learning.dto';

@Injectable()
export class LearningService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  private async requirePersonalSpaceId(userId: string): Promise<string> {
    const space = await this.prisma.personalSpace.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!space) {
      throw new NotFoundException('Personal space not found');
    }
    return space.id;
  }

  private mapPath(p: {
    id: string;
    personalSpaceId: string;
    componentId: string | null;
    component?: { code: string; name: string } | null;
    title: string;
    description: string | null;
    goal: string | null;
    status: LearningPathItem['status'];
    createdAt: Date;
    updatedAt: Date;
    steps: Array<{
      id: string;
      learningPathId: string;
      orderIndex: number;
      title: string;
      notes: string | null;
      resourceUrl: string | null;
      completed: boolean;
      completedAt: Date | null;
      createdAt: Date;
    }>;
  }): LearningPathItem {
    const total = p.steps.length;
    const done = p.steps.filter((s) => s.completed).length;
    const progressPercent = total > 0 ? Math.round((done / total) * 100) : 0;

    return {
      id: p.id,
      personalSpaceId: p.personalSpaceId,
      componentId: p.componentId,
      componentCode: p.component?.code ?? null,
      componentName: p.component?.name ?? null,
      title: p.title,
      description: p.description,
      goal: p.goal,
      status: p.status,
      progressPercent,
      steps: p.steps.map((s) => ({
        id: s.id,
        learningPathId: s.learningPathId,
        orderIndex: s.orderIndex,
        title: s.title,
        notes: s.notes,
        resourceUrl: s.resourceUrl,
        completed: s.completed,
        completedAt: s.completedAt ? s.completedAt.toISOString() : null,
        createdAt: s.createdAt.toISOString(),
      })),
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    };
  }

  async listCollections(userId: string): Promise<PersonalCollectionItem[]> {
    const personalSpaceId = await this.requirePersonalSpaceId(userId);
    const collections = await this.prisma.personalCollection.findMany({
      where: { personalSpaceId },
      orderBy: { createdAt: 'desc' },
      include: { items: { orderBy: { createdAt: 'desc' } } },
    });

    return collections.map((c) => ({
      id: c.id,
      personalSpaceId: c.personalSpaceId,
      name: c.name,
      description: c.description,
      items: c.items.map((i) => ({
        id: i.id,
        collectionId: i.collectionId,
        title: i.title,
        url: i.url,
        notes: i.notes,
        tags: i.tags,
        createdAt: i.createdAt.toISOString(),
      })),
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    }));
  }

  async createCollection(userId: string, dto: CreateCollectionDto): Promise<PersonalCollectionItem> {
    const personalSpaceId = await this.requirePersonalSpaceId(userId);
    const created = await this.prisma.personalCollection.create({
      data: {
        personalSpaceId,
        name: dto.name.trim(),
        description: dto.description?.trim() ?? null,
      },
      include: { items: true },
    });

    return {
      id: created.id,
      personalSpaceId: created.personalSpaceId,
      name: created.name,
      description: created.description,
      items: [],
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  async addCollectionItem(userId: string, collectionId: string, dto: AddCollectionItemDto) {
    const personalSpaceId = await this.requirePersonalSpaceId(userId);
    const col = await this.prisma.personalCollection.findUnique({
      where: { id: collectionId },
    });
    if (!col || col.personalSpaceId !== personalSpaceId) {
      throw new ForbiddenException('Collection does not belong to your personal space');
    }

    const safeUrl = assertSafeHttpUrl(dto.url, 'url');
    const item = await this.prisma.collectionItem.create({
      data: {
        collectionId: col.id,
        title: dto.title.trim(),
        url: safeUrl,
        notes: dto.notes?.trim() ?? null,
        tags: (dto.tags ?? []).map((t) => t.trim()).filter(Boolean),
      },
    });

    return {
      id: item.id,
      collectionId: item.collectionId,
      title: item.title,
      url: item.url,
      notes: item.notes,
      tags: item.tags,
      createdAt: item.createdAt.toISOString(),
    };
  }

  async deleteCollection(userId: string, collectionId: string): Promise<{ deleted: true }> {
    const personalSpaceId = await this.requirePersonalSpaceId(userId);
    const col = await this.prisma.personalCollection.findUnique({
      where: { id: collectionId },
    });
    if (!col || col.personalSpaceId !== personalSpaceId) {
      throw new ForbiddenException('Collection does not belong to your personal space');
    }
    await this.prisma.personalCollection.delete({ where: { id: col.id } });
    return { deleted: true };
  }

  async listPaths(userId: string): Promise<LearningPathItem[]> {
    const personalSpaceId = await this.requirePersonalSpaceId(userId);
    const paths = await this.prisma.learningPath.findMany({
      where: { personalSpaceId },
      orderBy: { createdAt: 'desc' },
      include: {
        component: { select: { code: true, name: true } },
        steps: { orderBy: { orderIndex: 'asc' } },
      },
    });
    return paths.map((p) => this.mapPath(p));
  }

  async createPath(userId: string, dto: CreateLearningPathDto): Promise<LearningPathItem> {
    const personalSpaceId = await this.requirePersonalSpaceId(userId);

    if (dto.componentId) {
      const comp = await this.prisma.curriculumComponent.findUnique({
        where: { id: dto.componentId },
        select: { id: true, organizationId: true },
      });
      if (!comp) {
        throw new NotFoundException('Curriculum component not found');
      }
      const member = await this.prisma.organizationMembership.findUnique({
        where: { organizationId_userId: { organizationId: comp.organizationId, userId } },
      });
      if (!member || member.status !== 'ACTIVE') {
        throw new ForbiddenException('You do not have access to link this organization component');
      }
    }

    const created = await this.prisma.learningPath.create({
      data: {
        personalSpaceId,
        componentId: dto.componentId || null,
        title: dto.title.trim(),
        description: dto.description?.trim() ?? null,
        goal: dto.goal?.trim() ?? null,
      },
      include: {
        component: { select: { code: true, name: true } },
        steps: { orderBy: { orderIndex: 'asc' } },
      },
    });

    return this.mapPath(created);
  }

  async updatePath(
    userId: string,
    pathId: string,
    dto: UpdateLearningPathDto,
  ): Promise<LearningPathItem> {
    const personalSpaceId = await this.requirePersonalSpaceId(userId);
    const path = await this.prisma.learningPath.findUnique({ where: { id: pathId } });
    if (!path || path.personalSpaceId !== personalSpaceId) {
      throw new ForbiddenException('Learning path does not belong to your personal space');
    }

    const updated = await this.prisma.learningPath.update({
      where: { id: path.id },
      data: {
        title: dto.title !== undefined ? dto.title.trim() : path.title,
        goal: dto.goal !== undefined ? dto.goal.trim() : path.goal,
        status: dto.status ?? path.status,
      },
      include: {
        component: { select: { code: true, name: true } },
        steps: { orderBy: { orderIndex: 'asc' } },
      },
    });
    return this.mapPath(updated);
  }

  async addPathStep(userId: string, pathId: string, dto: AddPathStepDto) {
    const personalSpaceId = await this.requirePersonalSpaceId(userId);
    const path = await this.prisma.learningPath.findUnique({
      where: { id: pathId },
      include: { steps: true },
    });
    if (!path || path.personalSpaceId !== personalSpaceId) {
      throw new ForbiddenException('Learning path does not belong to your personal space');
    }

    const safeResourceUrl = assertSafeHttpUrl(dto.resourceUrl, 'resourceUrl');
    const nextOrder = path.steps.length + 1;
    const step = await this.prisma.learningPathStep.create({
      data: {
        learningPathId: path.id,
        orderIndex: nextOrder,
        title: dto.title.trim(),
        notes: dto.notes?.trim() ?? null,
        resourceUrl: safeResourceUrl,
      },
    });

    return {
      id: step.id,
      learningPathId: step.learningPathId,
      orderIndex: step.orderIndex,
      title: step.title,
      notes: step.notes,
      resourceUrl: step.resourceUrl,
      completed: step.completed,
      completedAt: step.completedAt ? step.completedAt.toISOString() : null,
      createdAt: step.createdAt.toISOString(),
    };
  }

  async togglePathStep(userId: string, stepId: string, dto: TogglePathStepDto) {
    const personalSpaceId = await this.requirePersonalSpaceId(userId);
    const step = await this.prisma.learningPathStep.findUnique({
      where: { id: stepId },
      include: { learningPath: { select: { personalSpaceId: true } } },
    });
    if (!step || step.learningPath.personalSpaceId !== personalSpaceId) {
      throw new ForbiddenException('Step does not belong to your personal space');
    }

    const updated = await this.prisma.learningPathStep.update({
      where: { id: step.id },
      data: {
        completed: dto.completed,
        completedAt: dto.completed ? new Date() : null,
      },
    });

    return {
      id: updated.id,
      learningPathId: updated.learningPathId,
      orderIndex: updated.orderIndex,
      title: updated.title,
      notes: updated.notes,
      resourceUrl: updated.resourceUrl,
      completed: updated.completed,
      completedAt: updated.completedAt ? updated.completedAt.toISOString() : null,
      createdAt: updated.createdAt.toISOString(),
    };
  }
}
