import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CurriculumGapAnalysis,
  CurriculumSourceLinkItem,
  GeneratedProposalItem,
  ProposalAiContent,
  ProposalExtractedData,
  ProposalSystemInferences,
} from '@ementaris/types';
import { Prisma } from '@prisma/client';
import { OrganizationsService } from '../organizations/organizations.service';
import { PrismaService } from '../prisma/prisma.service';
import { analyzeComponentGaps, buildProposalPayload } from './knowledge-analyzer';
import type {
  GenerateProposalDto,
  LinkSourceDto,
  ReviewProposalDto,
  UpdateProposalDto,
} from './knowledge.dto';

@Injectable()
export class KnowledgeService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(OrganizationsService) private readonly orgs: OrganizationsService,
  ) {}

  private mapProposal(p: {
    id: string;
    organizationId: string;
    componentId: string;
    createdById: string;
    reviewedById: string | null;
    title: string;
    status: GeneratedProposalItem['status'];
    extractedData: unknown;
    systemInferences: unknown;
    aiContent: unknown;
    citedRecordIds: string[];
    editedSyllabus: string | null;
    editedBibliography: string | null;
    reviewNotes: string | null;
    reviewedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }): GeneratedProposalItem {
    return {
      id: p.id,
      organizationId: p.organizationId,
      componentId: p.componentId,
      createdById: p.createdById,
      reviewedById: p.reviewedById,
      title: p.title,
      status: p.status,
      extractedData: p.extractedData as ProposalExtractedData,
      systemInferences: p.systemInferences as ProposalSystemInferences,
      aiContent: p.aiContent as ProposalAiContent,
      citedRecordIds: p.citedRecordIds,
      editedSyllabus: p.editedSyllabus,
      editedBibliography: p.editedBibliography,
      reviewNotes: p.reviewNotes,
      reviewedAt: p.reviewedAt ? p.reviewedAt.toISOString() : null,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    };
  }

  async linkSourceToComponent(
    userId: string,
    organizationId: string,
    componentId: string,
    dto: LinkSourceDto,
  ): Promise<CurriculumSourceLinkItem> {
    await this.orgs.requireMembership(userId, organizationId, ['ADMIN', 'FACULTY']);

    const component = await this.prisma.curriculumComponent.findFirst({
      where: { id: componentId, organizationId },
    });
    if (!component) {
      throw new NotFoundException('Curriculum component not found in this organization');
    }

    const record = await this.prisma.sourceRecord.findFirst({
      where: { id: dto.sourceRecordId, organizationId },
      include: { source: { select: { slug: true, name: true } } },
    });
    if (!record) {
      throw new NotFoundException('Source record not found in this organization');
    }

    const existing = await this.prisma.curriculumSourceLink.findUnique({
      where: { componentId_sourceRecordId: { componentId, sourceRecordId: record.id } },
    });
    if (existing) {
      throw new ConflictException('Source record is already linked to this component');
    }

    const link = await this.prisma.$transaction(async (tx) => {
      const created = await tx.curriculumSourceLink.create({
        data: {
          organizationId,
          componentId,
          sourceRecordId: record.id,
          linkedById: userId,
          linkType: dto.linkType,
          relevanceScore: dto.relevanceScore ?? 0.85,
          rationale: dto.rationale?.trim() ?? null,
        },
        include: {
          sourceRecord: {
            include: { source: { select: { slug: true, name: true } } },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          organizationId,
          action: 'CURRICULUM_SOURCE_LINKED',
          targetType: 'CurriculumSourceLink',
          targetId: created.id,
          metadata: { componentId, sourceRecordId: record.id, linkType: dto.linkType },
        },
      });

      return created;
    });

    return {
      id: link.id,
      organizationId: link.organizationId,
      componentId: link.componentId,
      sourceRecordId: link.sourceRecordId,
      linkType: link.linkType,
      relevanceScore: link.relevanceScore,
      rationale: link.rationale,
      createdAt: link.createdAt.toISOString(),
      sourceRecord: {
        id: link.sourceRecord.id,
        sourceId: link.sourceRecord.sourceId,
        sourceSlug: link.sourceRecord.source.slug,
        sourceName: link.sourceRecord.source.name,
        organizationId: link.sourceRecord.organizationId,
        externalId: link.sourceRecord.externalId,
        title: link.sourceRecord.title,
        authors: link.sourceRecord.authors,
        publishedAt: link.sourceRecord.publishedAt
          ? link.sourceRecord.publishedAt.toISOString()
          : null,
        collectedAt: link.sourceRecord.collectedAt.toISOString(),
        url: link.sourceRecord.url,
        doi: link.sourceRecord.doi,
        abstract: link.sourceRecord.abstract,
        keywords: link.sourceRecord.keywords,
        license: link.sourceRecord.license,
        attribution: link.sourceRecord.attribution,
        validationStatus: link.sourceRecord.validationStatus,
        createdAt: link.sourceRecord.createdAt.toISOString(),
      },
    };
  }

  async unlinkSource(
    userId: string,
    organizationId: string,
    linkId: string,
  ): Promise<{ deleted: true }> {
    await this.orgs.requireMembership(userId, organizationId, ['ADMIN', 'FACULTY']);

    const link = await this.prisma.curriculumSourceLink.findFirst({
      where: { id: linkId, organizationId },
    });
    if (!link) {
      throw new NotFoundException('Link not found in this organization');
    }

    await this.prisma.curriculumSourceLink.delete({ where: { id: link.id } });
    return { deleted: true };
  }

  async listComponentLinks(
    userId: string,
    organizationId: string,
    componentId: string,
  ): Promise<CurriculumSourceLinkItem[]> {
    await this.orgs.requireMembership(userId, organizationId);

    const component = await this.prisma.curriculumComponent.findFirst({
      where: { id: componentId, organizationId },
    });
    if (!component) {
      throw new NotFoundException('Curriculum component not found in this organization');
    }

    const links = await this.prisma.curriculumSourceLink.findMany({
      where: { componentId, organizationId },
      orderBy: { createdAt: 'desc' },
      include: {
        sourceRecord: {
          include: { source: { select: { slug: true, name: true } } },
        },
      },
    });

    return links.map((link) => ({
      id: link.id,
      organizationId: link.organizationId,
      componentId: link.componentId,
      sourceRecordId: link.sourceRecordId,
      linkType: link.linkType,
      relevanceScore: link.relevanceScore,
      rationale: link.rationale,
      createdAt: link.createdAt.toISOString(),
      sourceRecord: {
        id: link.sourceRecord.id,
        sourceId: link.sourceRecord.sourceId,
        sourceSlug: link.sourceRecord.source.slug,
        sourceName: link.sourceRecord.source.name,
        organizationId: link.sourceRecord.organizationId,
        externalId: link.sourceRecord.externalId,
        title: link.sourceRecord.title,
        authors: link.sourceRecord.authors,
        publishedAt: link.sourceRecord.publishedAt
          ? link.sourceRecord.publishedAt.toISOString()
          : null,
        collectedAt: link.sourceRecord.collectedAt.toISOString(),
        url: link.sourceRecord.url,
        doi: link.sourceRecord.doi,
        abstract: link.sourceRecord.abstract,
        keywords: link.sourceRecord.keywords,
        license: link.sourceRecord.license,
        attribution: link.sourceRecord.attribution,
        validationStatus: link.sourceRecord.validationStatus,
        createdAt: link.sourceRecord.createdAt.toISOString(),
      },
    }));
  }

  async analyzeComponent(
    userId: string,
    organizationId: string,
    componentId: string,
  ): Promise<CurriculumGapAnalysis> {
    await this.orgs.requireMembership(userId, organizationId);

    const component = await this.prisma.curriculumComponent.findFirst({
      where: { id: componentId, organizationId },
      include: {
        sourceLinks: {
          include: {
            sourceRecord: {
              include: { source: { select: { name: true } } },
            },
          },
        },
      },
    });
    if (!component) {
      throw new NotFoundException('Curriculum component not found in this organization');
    }

    const linkedRecords = component.sourceLinks.map((l) => ({
      id: l.sourceRecord.id,
      title: l.sourceRecord.title,
      authors: l.sourceRecord.authors,
      publishedAt: l.sourceRecord.publishedAt,
      doi: l.sourceRecord.doi,
      url: l.sourceRecord.url,
      keywords: l.sourceRecord.keywords,
      attribution: l.sourceRecord.attribution,
      sourceName: l.sourceRecord.source.name,
    }));

    return analyzeComponentGaps(component, linkedRecords);
  }

  async generateProposal(
    userId: string,
    organizationId: string,
    componentId: string,
    dto: GenerateProposalDto,
  ): Promise<GeneratedProposalItem> {
    await this.orgs.requireMembership(userId, organizationId, ['ADMIN', 'FACULTY']);

    const component = await this.prisma.curriculumComponent.findFirst({
      where: { id: componentId, organizationId },
      include: {
        sourceLinks: {
          include: {
            sourceRecord: {
              include: { source: { select: { name: true } } },
            },
          },
        },
      },
    });
    if (!component) {
      throw new NotFoundException('Curriculum component not found in this organization');
    }

    const linkedRecords = component.sourceLinks.map((l) => ({
      id: l.sourceRecord.id,
      title: l.sourceRecord.title,
      authors: l.sourceRecord.authors,
      publishedAt: l.sourceRecord.publishedAt,
      doi: l.sourceRecord.doi,
      url: l.sourceRecord.url,
      keywords: l.sourceRecord.keywords,
      attribution: l.sourceRecord.attribution,
      sourceName: l.sourceRecord.source.name,
    }));

    const { extractedData, systemInferences, aiContent } = await buildProposalPayload(
      component,
      linkedRecords,
      dto.focusNotes,
    );

    const title =
      dto.title?.trim() || `Atualização curricular — ${component.code} (${component.name})`;

    const created = await this.prisma.$transaction(async (tx) => {
      const proposal = await tx.generatedProposal.create({
        data: {
          organizationId,
          componentId,
          createdById: userId,
          title,
          status: 'PENDING_REVIEW',
          extractedData: extractedData as unknown as Prisma.InputJsonValue,
          systemInferences: systemInferences as unknown as Prisma.InputJsonValue,
          aiContent: aiContent as unknown as Prisma.InputJsonValue,
          citedRecordIds: linkedRecords.map((r) => r.id),
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          organizationId,
          action: 'PROPOSAL_GENERATED',
          targetType: 'GeneratedProposal',
          targetId: proposal.id,
          metadata: {
            componentId,
            citedRecordsCount: linkedRecords.length,
            provider: aiContent.provider,
          },
        },
      });

      return proposal;
    });

    return this.mapProposal(created);
  }

  async listProposals(
    userId: string,
    organizationId: string,
    componentId?: string,
  ): Promise<GeneratedProposalItem[]> {
    await this.orgs.requireMembership(userId, organizationId);

    const proposals = await this.prisma.generatedProposal.findMany({
      where: {
        organizationId,
        ...(componentId ? { componentId } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });

    return proposals.map((p) => this.mapProposal(p));
  }

  async updateProposal(
    userId: string,
    organizationId: string,
    proposalId: string,
    dto: UpdateProposalDto,
  ): Promise<GeneratedProposalItem> {
    await this.orgs.requireMembership(userId, organizationId, ['ADMIN', 'FACULTY']);

    const proposal = await this.prisma.generatedProposal.findFirst({
      where: { id: proposalId, organizationId },
    });
    if (!proposal) {
      throw new NotFoundException('Proposal not found in this organization');
    }
    if (proposal.status === 'APPLIED') {
      throw new ConflictException('Applied proposals cannot be edited');
    }

    const updated = await this.prisma.generatedProposal.update({
      where: { id: proposal.id },
      data: {
        editedSyllabus:
          dto.editedSyllabus !== undefined ? dto.editedSyllabus.trim() : proposal.editedSyllabus,
        editedBibliography:
          dto.editedBibliography !== undefined
            ? dto.editedBibliography.trim()
            : proposal.editedBibliography,
        reviewNotes:
          dto.reviewNotes !== undefined ? dto.reviewNotes.trim() : proposal.reviewNotes,
      },
    });

    return this.mapProposal(updated);
  }

  async reviewProposal(
    userId: string,
    organizationId: string,
    proposalId: string,
    dto: ReviewProposalDto,
  ): Promise<GeneratedProposalItem> {
    await this.orgs.requireMembership(userId, organizationId, ['ADMIN', 'FACULTY']);

    const proposal = await this.prisma.generatedProposal.findFirst({
      where: { id: proposalId, organizationId },
    });
    if (!proposal) {
      throw new NotFoundException('Proposal not found in this organization');
    }
    if (proposal.status === 'APPLIED') {
      throw new ConflictException('Proposal has already been applied');
    }

    const aiContent = proposal.aiContent as unknown as ProposalAiContent;
    const applyNow = dto.decision === 'APPROVED' && dto.applyToComponent === true;
    const nextStatus = applyNow ? 'APPLIED' : dto.decision;

    const updated = await this.prisma.$transaction(async (tx) => {
      if (applyNow) {
        const finalSyllabus = proposal.editedSyllabus?.trim() || aiContent.proposedSyllabus;
        const finalBibliography =
          proposal.editedBibliography?.trim() || aiContent.proposedBibliography;
        await tx.curriculumComponent.update({
          where: { id: proposal.componentId },
          data: {
            syllabus: finalSyllabus,
            bibliography: finalBibliography,
          },
        });
      }

      const saved = await tx.generatedProposal.update({
        where: { id: proposal.id },
        data: {
          status: nextStatus,
          reviewedById: userId,
          reviewedAt: new Date(),
          reviewNotes: dto.reviewNotes?.trim() ?? proposal.reviewNotes,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          organizationId,
          action: applyNow ? 'PROPOSAL_APPLIED_TO_COMPONENT' : `PROPOSAL_${dto.decision}`,
          targetType: 'GeneratedProposal',
          targetId: proposal.id,
          metadata: {
            componentId: proposal.componentId,
            applyNow,
          },
        },
      });

      return saved;
    });

    return this.mapProposal(updated);
  }
}
