import { createHash, randomUUID } from 'node:crypto';
import * as path from 'node:path';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CurriculumDiffSummary,
  CurriculumVersionItem,
  DocumentImportItem,
  ExtractedComponentCandidate,
} from '@ementaris/types';
import { Prisma } from '@prisma/client';
import { OrganizationsService } from '../organizations/organizations.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  computeCurriculumDiff,
  parseDocumentBuffer,
  validateAndDetectFormat,
} from './document-parser';
import { resolveStorageDriver } from './storage.driver';
import type {
  ApproveDocumentDto,
  RejectDocumentDto,
  UpdateExtractionItemsDto,
} from './documents.dto';

@Injectable()
export class DocumentsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(OrganizationsService) private readonly orgs: OrganizationsService,
  ) {}

  private async persistPrivateFile(
    organizationId: string,
    fileName: string,
    mimeType: string,
    buffer: Buffer,
  ): Promise<string> {
    const safeName = path.basename(fileName).replace(/[^a-zA-Z0-9._-]/g, '_');
    const storageKey = `${organizationId}/${randomUUID()}-${safeName}`;
    const driver = resolveStorageDriver();
    await driver.putObject(storageKey, buffer, mimeType || 'application/octet-stream');
    return storageKey;
  }

  private async buildDiffForCurriculum(
    organizationId: string,
    baseCurriculumId: string | null | undefined,
    items: ExtractedComponentCandidate[],
  ): Promise<CurriculumDiffSummary | null> {
    if (!baseCurriculumId) {
      return null;
    }
    const baseCurriculum = await this.prisma.curriculumVersion.findFirst({
      where: { id: baseCurriculumId, organizationId },
      include: {
        components: {
          include: {
            prerequisites: {
              include: { prerequisite: { select: { code: true } } },
            },
          },
        },
      },
    });
    if (!baseCurriculum) {
      throw new NotFoundException('Base curriculum version not found in this organization');
    }
    return computeCurriculumDiff(items, baseCurriculum.components, {
      id: baseCurriculum.id,
      title: `${baseCurriculum.versionCode} — ${baseCurriculum.title}`,
    });
  }

  private mapDocument(doc: {
    id: string;
    organizationId: string;
    uploadedById: string;
    programId: string | null;
    baseCurriculumId: string | null;
    approvedCurriculumId: string | null;
    fileName: string;
    mimeType: string;
    format: DocumentImportItem['format'];
    sizeBytes: number;
    sha256: string;
    status: DocumentImportItem['status'];
    duplicateOfId: string | null;
    errorMessage: string | null;
    createdAt: Date;
    updatedAt: Date;
    extraction?: {
      id: string;
      detectedProgramName: string | null;
      detectedVersionCode: string | null;
      overallConfidence: number;
      items: unknown;
      diffSummary: unknown;
      warnings: unknown;
    } | null;
    reviews?: Array<{
      id: string;
      reviewerId: string;
      decision: 'IN_REVIEW' | 'APPROVED' | 'REJECTED';
      notes: string | null;
      createdAt: Date;
      reviewer?: { email: string } | null;
    }>;
  }): DocumentImportItem {
    return {
      id: doc.id,
      organizationId: doc.organizationId,
      uploadedById: doc.uploadedById,
      programId: doc.programId,
      baseCurriculumId: doc.baseCurriculumId,
      approvedCurriculumId: doc.approvedCurriculumId,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      format: doc.format,
      sizeBytes: doc.sizeBytes,
      sha256: doc.sha256,
      status: doc.status,
      duplicateOfId: doc.duplicateOfId,
      errorMessage: doc.errorMessage,
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
      extraction: doc.extraction
        ? {
            id: doc.extraction.id,
            detectedProgramName: doc.extraction.detectedProgramName,
            detectedVersionCode: doc.extraction.detectedVersionCode,
            overallConfidence: doc.extraction.overallConfidence,
            items: (doc.extraction.items as ExtractedComponentCandidate[]) ?? [],
            diffSummary: (doc.extraction.diffSummary as CurriculumDiffSummary | null) ?? null,
            warnings: (doc.extraction.warnings as string[]) ?? [],
          }
        : null,
      reviews: doc.reviews?.map((r) => ({
        id: r.id,
        reviewerId: r.reviewerId,
        reviewerEmail: r.reviewer?.email ?? null,
        decision: r.decision,
        notes: r.notes,
        createdAt: r.createdAt.toISOString(),
      })),
    };
  }

  async uploadAndExtract(
    userId: string,
    organizationId: string,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
    options: { programId?: string; baseCurriculumId?: string },
  ): Promise<DocumentImportItem> {
    await this.orgs.requireMembership(userId, organizationId, ['ADMIN', 'FACULTY']);

    if (!file) {
      throw new BadRequestException('File is required');
    }

    let format: DocumentImportItem['format'];
    try {
      format = validateAndDetectFormat(file.originalname, file.mimetype, file.buffer);
    } catch (err) {
      throw new BadRequestException(err instanceof Error ? err.message : 'Invalid file');
    }

    if (options.programId) {
      const program = await this.prisma.academicProgram.findFirst({
        where: { id: options.programId, organizationId },
      });
      if (!program) {
        throw new NotFoundException('Academic program not found in this organization');
      }
    }

    const sha256 = createHash('sha256').update(file.buffer).digest('hex');
    const duplicate = await this.prisma.document.findFirst({
      where: { organizationId, sha256 },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });

    const storageKey = await this.persistPrivateFile(
      organizationId,
      file.originalname,
      file.mimetype,
      file.buffer,
    );

    try {
      const parsed = await parseDocumentBuffer(format, file.buffer);
      const diffSummary = await this.buildDiffForCurriculum(
        organizationId,
        options.baseCurriculumId,
        parsed.items,
      );

      const created = await this.prisma.$transaction(async (tx) => {
        const doc = await tx.document.create({
          data: {
            organizationId,
            uploadedById: userId,
            programId: options.programId || null,
            baseCurriculumId: options.baseCurriculumId || null,
            fileName: file.originalname,
            mimeType: file.mimetype,
            format,
            sizeBytes: file.buffer.length,
            sha256,
            storageKey,
            status: 'EXTRACTED',
            duplicateOfId: duplicate?.id ?? null,
          },
        });

        await tx.documentExtraction.create({
          data: {
            documentId: doc.id,
            rawText: parsed.rawText.slice(0, 200_000),
            detectedProgramName: parsed.detectedProgramName,
            detectedVersionCode: parsed.detectedVersionCode,
            items: parsed.items as unknown as Prisma.InputJsonValue,
            diffSummary: diffSummary
              ? (diffSummary as unknown as Prisma.InputJsonValue)
              : Prisma.JsonNull,
            overallConfidence: parsed.overallConfidence,
            warnings: parsed.warnings as unknown as Prisma.InputJsonValue,
          },
        });

        await tx.auditLog.create({
          data: {
            actorUserId: userId,
            organizationId,
            action: 'DOCUMENT_IMPORTED',
            targetType: 'Document',
            targetId: doc.id,
            metadata: {
              fileName: doc.fileName,
              format: doc.format,
              itemsExtracted: parsed.items.length,
              duplicateOfId: duplicate?.id ?? null,
            },
          },
        });

        return tx.document.findUniqueOrThrow({
          where: { id: doc.id },
          include: {
            extraction: true,
            reviews: { include: { reviewer: { select: { email: true } } } },
          },
        });
      });

      return this.mapDocument(created);
    } catch (err) {
      await resolveStorageDriver().deleteObject(storageKey).catch(() => undefined);
      throw err;
    }
  }

  async listDocuments(userId: string, organizationId: string): Promise<DocumentImportItem[]> {
    await this.orgs.requireMembership(userId, organizationId);

    const docs = await this.prisma.document.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      include: {
        extraction: true,
        reviews: {
          orderBy: { createdAt: 'desc' },
          include: { reviewer: { select: { email: true } } },
        },
      },
    });

    return docs.map((d) => this.mapDocument(d));
  }

  async getDocument(
    userId: string,
    organizationId: string,
    documentId: string,
  ): Promise<DocumentImportItem> {
    await this.orgs.requireMembership(userId, organizationId);

    const doc = await this.prisma.document.findFirst({
      where: { id: documentId, organizationId },
      include: {
        extraction: true,
        reviews: {
          orderBy: { createdAt: 'desc' },
          include: { reviewer: { select: { email: true } } },
        },
      },
    });

    if (!doc) {
      throw new NotFoundException('Document not found in this organization');
    }

    return this.mapDocument(doc);
  }

  async updateExtractionItems(
    userId: string,
    organizationId: string,
    documentId: string,
    dto: UpdateExtractionItemsDto,
  ): Promise<DocumentImportItem> {
    await this.orgs.requireMembership(userId, organizationId, ['ADMIN', 'FACULTY']);

    const doc = await this.prisma.document.findFirst({
      where: { id: documentId, organizationId },
      include: { extraction: true },
    });
    if (!doc || !doc.extraction) {
      throw new NotFoundException('Document extraction not found in this organization');
    }
    if (doc.status === 'APPROVED') {
      throw new ConflictException('Approved documents cannot be edited');
    }

    const baseCurriculumId = dto.baseCurriculumId ?? doc.baseCurriculumId;
    const diffSummary = await this.buildDiffForCurriculum(
      organizationId,
      baseCurriculumId,
      dto.items,
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.documentExtraction.update({
        where: { documentId: doc.id },
        data: {
          items: dto.items as unknown as Prisma.InputJsonValue,
          diffSummary: diffSummary
            ? (diffSummary as unknown as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        },
      });

      await tx.document.update({
        where: { id: doc.id },
        data: {
          baseCurriculumId: baseCurriculumId ?? null,
          status: 'IN_REVIEW',
        },
      });

      await tx.documentReview.create({
        data: {
          documentId: doc.id,
          reviewerId: userId,
          decision: 'IN_REVIEW',
          notes: dto.notes?.trim() ?? 'Revisão manual dos componentes extraídos.',
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          organizationId,
          action: 'DOCUMENT_EXTRACTION_REVIEWED',
          targetType: 'Document',
          targetId: doc.id,
          metadata: { itemsCount: dto.items.length },
        },
      });

      return tx.document.findUniqueOrThrow({
        where: { id: doc.id },
        include: {
          extraction: true,
          reviews: {
            orderBy: { createdAt: 'desc' },
            include: { reviewer: { select: { email: true } } },
          },
        },
      });
    });

    return this.mapDocument(updated);
  }

  async approveDocument(
    userId: string,
    organizationId: string,
    documentId: string,
    dto: ApproveDocumentDto,
  ): Promise<{ document: DocumentImportItem; curriculum: CurriculumVersionItem }> {
    await this.orgs.requireMembership(userId, organizationId, ['ADMIN', 'FACULTY']);

    const doc = await this.prisma.document.findFirst({
      where: { id: documentId, organizationId },
      include: { extraction: true },
    });
    if (!doc || !doc.extraction) {
      throw new NotFoundException('Document not found in this organization');
    }
    if (doc.status === 'APPROVED') {
      throw new ConflictException('Document has already been approved');
    }

    const program = await this.prisma.academicProgram.findFirst({
      where: { id: dto.programId, organizationId },
    });
    if (!program) {
      throw new NotFoundException('Academic program not found in this organization');
    }

    const existingVersion = await this.prisma.curriculumVersion.findUnique({
      where: { programId_versionCode: { programId: program.id, versionCode: dto.versionCode.trim() } },
    });
    if (existingVersion) {
      throw new ConflictException('Curriculum version code already exists for this program');
    }

    const items = (doc.extraction.items as unknown as ExtractedComponentCandidate[]) ?? [];
    if (items.length === 0) {
      throw new BadRequestException('Cannot approve a document without curriculum components');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const curriculum = await tx.curriculumVersion.create({
        data: {
          programId: program.id,
          organizationId,
          versionCode: dto.versionCode.trim(),
          title: dto.title.trim(),
          effectiveYear: dto.effectiveYear,
          status: 'DRAFT',
        },
      });

      const codeToId = new Map<string, string>();
      for (const item of items) {
        const code = item.code.trim().toUpperCase();
        if (codeToId.has(code)) {
          throw new BadRequestException(`Duplicate component code in extraction items: ${code}`);
        }
        const comp = await tx.curriculumComponent.create({
          data: {
            curriculumVersionId: curriculum.id,
            organizationId,
            code,
            name: item.name.trim(),
            semester: item.semester,
            workloadHours: item.workloadHours,
            credits: item.credits,
            syllabus: item.syllabus.trim(),
            objectives: item.objectives?.trim() ?? null,
            bibliography: item.bibliography?.trim() ?? null,
          },
        });
        codeToId.set(code, comp.id);
      }

      const seenPrereqPairs = new Set<string>();
      for (const item of items) {
        const targetId = codeToId.get(item.code.trim().toUpperCase());
        if (!targetId) continue;
        for (const preCode of item.prerequisitesCodes ?? []) {
          const preId = codeToId.get(preCode.trim().toUpperCase());
          const pairKey = `${targetId}::${preId}`;
          if (preId && preId !== targetId && !seenPrereqPairs.has(pairKey)) {
            seenPrereqPairs.add(pairKey);
            await tx.componentPrerequisite.create({
              data: {
                organizationId,
                componentId: targetId,
                prerequisiteId: preId,
              },
            });
          }
        }
      }

      await tx.document.update({
        where: { id: doc.id },
        data: {
          programId: program.id,
          approvedCurriculumId: curriculum.id,
          status: 'APPROVED',
        },
      });

      await tx.documentReview.create({
        data: {
          documentId: doc.id,
          reviewerId: userId,
          decision: 'APPROVED',
          notes: dto.notes?.trim() ?? `Aprovado como PPC ${curriculum.versionCode}`,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          organizationId,
          action: 'DOCUMENT_APPROVED_TO_CURRICULUM',
          targetType: 'CurriculumVersion',
          targetId: curriculum.id,
          metadata: {
            documentId: doc.id,
            programId: program.id,
            versionCode: curriculum.versionCode,
            componentsCreated: items.length,
          },
        },
      });

      const updatedDoc = await tx.document.findUniqueOrThrow({
        where: { id: doc.id },
        include: {
          extraction: true,
          reviews: {
            orderBy: { createdAt: 'desc' },
            include: { reviewer: { select: { email: true } } },
          },
        },
      });

      return { updatedDoc, curriculum };
    });

    return {
      document: this.mapDocument(result.updatedDoc),
      curriculum: {
        id: result.curriculum.id,
        programId: result.curriculum.programId,
        organizationId: result.curriculum.organizationId,
        versionCode: result.curriculum.versionCode,
        title: result.curriculum.title,
        effectiveYear: result.curriculum.effectiveYear,
        status: result.curriculum.status,
        createdAt: result.curriculum.createdAt.toISOString(),
      },
    };
  }

  async rejectDocument(
    userId: string,
    organizationId: string,
    documentId: string,
    dto: RejectDocumentDto,
  ): Promise<DocumentImportItem> {
    await this.orgs.requireMembership(userId, organizationId, ['ADMIN', 'FACULTY']);

    const doc = await this.prisma.document.findFirst({
      where: { id: documentId, organizationId },
    });
    if (!doc) {
      throw new NotFoundException('Document not found in this organization');
    }
    if (doc.status === 'APPROVED') {
      throw new ConflictException('Approved documents cannot be rejected');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.document.update({
        where: { id: doc.id },
        data: { status: 'REJECTED' },
      });

      await tx.documentReview.create({
        data: {
          documentId: doc.id,
          reviewerId: userId,
          decision: 'REJECTED',
          notes: dto.notes?.trim() ?? 'Importação rejeitada na revisão.',
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          organizationId,
          action: 'DOCUMENT_REJECTED',
          targetType: 'Document',
          targetId: doc.id,
          metadata: { notes: dto.notes ?? null },
        },
      });

      return tx.document.findUniqueOrThrow({
        where: { id: doc.id },
        include: {
          extraction: true,
          reviews: {
            orderBy: { createdAt: 'desc' },
            include: { reviewer: { select: { email: true } } },
          },
        },
      });
    });

    return this.mapDocument(updated);
  }
}
