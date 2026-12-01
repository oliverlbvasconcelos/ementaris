import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { PersonalResourceItem, PersonalSpaceResponse } from '@ementaris/types';
import { PrismaService } from '../prisma/prisma.service';
import type { CreatePersonalResourceDto } from './personal-space.dto';

@Injectable()
export class PersonalSpaceService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async getMySpace(userId: string): Promise<PersonalSpaceResponse> {
    const space = await this.prisma.personalSpace.findUnique({
      where: { userId },
      include: {
        resources: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!space) {
      throw new NotFoundException('Personal space not found');
    }

    return {
      id: space.id,
      name: space.name,
      userId: space.userId,
      resources: space.resources.map((r) => ({
        id: r.id,
        personalSpaceId: r.personalSpaceId,
        title: r.title,
        content: r.content,
        tags: r.tags,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
    };
  }

  async createResource(
    userId: string,
    dto: CreatePersonalResourceDto,
  ): Promise<PersonalResourceItem> {
    const space = await this.prisma.personalSpace.findUnique({ where: { userId } });
    if (!space) {
      throw new NotFoundException('Personal space not found');
    }

    const resource = await this.prisma.personalResource.create({
      data: {
        personalSpaceId: space.id,
        title: dto.title.trim(),
        content: dto.content.trim(),
        tags: dto.tags ?? [],
      },
    });

    return {
      id: resource.id,
      personalSpaceId: resource.personalSpaceId,
      title: resource.title,
      content: resource.content,
      tags: resource.tags,
      createdAt: resource.createdAt.toISOString(),
      updatedAt: resource.updatedAt.toISOString(),
    };
  }

  async deleteResource(userId: string, resourceId: string): Promise<{ deleted: boolean }> {
    const resource = await this.prisma.personalResource.findUnique({
      where: { id: resourceId },
      include: { personalSpace: { select: { userId: true } } },
    });

    if (!resource) {
      throw new NotFoundException('Personal resource not found');
    }

    if (resource.personalSpace.userId !== userId) {
      throw new ForbiddenException('Access denied to another user personal space');
    }

    await this.prisma.personalResource.delete({ where: { id: resource.id } });
    return { deleted: true };
  }
}
