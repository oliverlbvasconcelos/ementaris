import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { getAiConfig, getTranslationTimeoutMs } from '../common/runtime-config';
import { PrismaService } from '../prisma/prisma.service';
import type { TranslateContentDto, TranslatableEntityType } from './translations.dto';

const PT_TO_EN_PHRASES: Array<[RegExp, string]> = [
  [/\bciência da computação\b/gi, 'Computer Science'],
  [/\bengenharia de software\b/gi, 'Software Engineering'],
  [/\binteligência artificial\b/gi, 'Artificial Intelligence'],
  [/\baprendizado de máquina\b/gi, 'Machine Learning'],
  [/\bbanco de dados\b/gi, 'Databases'],
  [/\bestruturas de dados\b/gi, 'Data Structures'],
  [/\balgoritmos e programação\b/gi, 'Algorithms and Programming'],
  [/\bprojeto pedagógico de curso\b/gi, 'Curriculum Pedagogical Project'],
  [/\bcomponente curricular\b/gi, 'Curriculum Component'],
  [/\bementa\b/gi, 'Syllabus'],
  [/\bobjetivos de aprendizagem\b/gi, 'Learning Objectives'],
  [/\bcompetências e habilidades\b/gi, 'Competencies and Skills'],
  [/\breferências bibliográficas\b/gi, 'Bibliographic References'],
  [/\bmetodologia de ensino\b/gi, 'Teaching Methodology'],
  [/\bavaliação formativa\b/gi, 'Formative Assessment'],
  [/\btrilha de aprendizagem\b/gi, 'Learning Path'],
  [/\bmaterial didático\b/gi, 'Teaching Material'],
  [/\batividade prática\b/gi, 'Hands-on Activity'],
  [/\brecurso educacional aberto\b/gi, 'Open Educational Resource'],
  [/\bética em inteligência artificial\b/gi, 'AI Ethics'],
  [/\bgovernança de dados\b/gi, 'Data Governance'],
  [/\bcomputação em nuvem\b/gi, 'Cloud Computing'],
  [/\bsegurança da informação\b/gi, 'Information Security'],
  [/\bsistemas distribuídos\b/gi, 'Distributed Systems'],
  [/\bintrodução a\b/gi, 'Introduction to'],
  [/\bfundamentos de\b/gi, 'Fundamentals of'],
  [/\baplicações práticas\b/gi, 'Practical Applications'],
  [/\bcom foco em\b/gi, 'with focus on'],
  [/\bpara estudantes de graduação\b/gi, 'for undergraduate students'],
  [/\bcarga horária\b/gi, 'Workload'],
  [/\bpré-requisito\b/gi, 'Prerequisite'],
  [/\bsemestre\b/gi, 'Semester'],
  [/\bturma\b/gi, 'Class'],
  [/\bestudante\b/gi, 'Student'],
  [/\bprofessor\b/gi, 'Professor'],
];

const EN_TO_PT_PHRASES: Array<[RegExp, string]> = [
  [/\bcomputer science\b/gi, 'Ciência da Computação'],
  [/\bsoftware engineering\b/gi, 'Engenharia de Software'],
  [/\bartificial intelligence\b/gi, 'Inteligência Artificial'],
  [/\bmachine learning\b/gi, 'Aprendizado de Máquina'],
  [/\bdatabases\b/gi, 'Banco de Dados'],
  [/\bdata structures\b/gi, 'Estruturas de Dados'],
  [/\balgorithms and programming\b/gi, 'Algoritmos e Programação'],
  [/\bcurriculum pedagogical project\b/gi, 'Projeto Pedagógico de Curso'],
  [/\bcurriculum component\b/gi, 'Componente Curricular'],
  [/\bsyllabus\b/gi, 'Ementa'],
  [/\blearning objectives\b/gi, 'Objetivos de Aprendizagem'],
  [/\bcompetencies and skills\b/gi, 'Competências e Habilidades'],
  [/\bbibliographic references\b/gi, 'Referências Bibliográficas'],
  [/\bteaching methodology\b/gi, 'Metodologia de Ensino'],
  [/\bformative assessment\b/gi, 'Avaliação Formativa'],
  [/\blearning path\b/gi, 'Trilha de Aprendizagem'],
  [/\bteaching material\b/gi, 'Material Didático'],
  [/\bhands-on activity\b/gi, 'Atividade Prática'],
  [/\bopen educational resource\b/gi, 'Recurso Educacional Aberto'],
  [/\bai ethics\b/gi, 'Ética em Inteligência Artificial'],
  [/\bdata governance\b/gi, 'Governança de Dados'],
  [/\bcloud computing\b/gi, 'Computação em Nuvem'],
  [/\binformation security\b/gi, 'Segurança da Informação'],
  [/\bdistributed systems\b/gi, 'Sistemas Distribuídos'],
  [/\bintroduction to\b/gi, 'Introdução a'],
  [/\bfundamentals of\b/gi, 'Fundamentos de'],
  [/\bpractical applications\b/gi, 'Aplicações Práticas'],
  [/\bwith focus on\b/gi, 'com foco em'],
  [/\bfor undergraduate students\b/gi, 'para estudantes de graduação'],
  [/\bworkload\b/gi, 'Carga horária'],
  [/\bprerequisite\b/gi, 'Pré-requisito'],
  [/\bsemester\b/gi, 'Semestre'],
  [/\bclass\b/gi, 'Turma'],
  [/\bstudent\b/gi, 'Estudante'],
  [/\bprofessor\b/gi, 'Professor'],
];

@Injectable()
export class TranslationsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async translateContent(userId: string, dto: TranslateContentDto) {
    if (dto.sourceLocale === dto.targetLocale) {
      throw new BadRequestException('Source and target locales must be different');
    }

    const originalText = await this.resolveAuthoritativeText(
      userId,
      dto.entityType,
      dto.entityId,
      dto.fieldName,
      dto.text,
    );

    const { translatedText, mechanism } = await this.performTranslation(
      originalText,
      dto.sourceLocale,
      dto.targetLocale,
    );

    const record = await this.prisma.contentTranslation.upsert({
      where: {
        entityType_entityId_fieldName_targetLocale_requestedByUserId: {
          entityType: dto.entityType,
          entityId: dto.entityId,
          fieldName: dto.fieldName,
          targetLocale: dto.targetLocale,
          requestedByUserId: userId,
        },
      },
      update: {
        sourceLocale: dto.sourceLocale,
        originalText,
        translatedText,
        mechanism,
        isMachineTranslated: true,
        isHumanReviewed: false,
      },
      create: {
        entityType: dto.entityType,
        entityId: dto.entityId,
        fieldName: dto.fieldName,
        sourceLocale: dto.sourceLocale,
        targetLocale: dto.targetLocale,
        originalText,
        translatedText,
        mechanism,
        isMachineTranslated: true,
        isHumanReviewed: false,
        requestedByUserId: userId,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorUserId: userId,
        action: 'translation.generated',
        targetType: dto.entityType,
        targetId: dto.entityId,
        metadata: {
          fieldName: dto.fieldName,
          sourceLocale: dto.sourceLocale,
          targetLocale: dto.targetLocale,
          mechanism,
          isMachineTranslated: true,
          isHumanReviewed: false,
        },
      },
    });

    return record;
  }

  async listForEntity(userId: string, entityType: string, entityId: string, targetLocale?: string) {
    return this.prisma.contentTranslation.findMany({
      where: {
        requestedByUserId: userId,
        entityType,
        entityId,
        ...(targetLocale ? { targetLocale } : {}),
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async listHistory(userId: string) {
    return this.prisma.contentTranslation.findMany({
      where: { requestedByUserId: userId },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    });
  }

  async removeTranslation(userId: string, id: string) {
    const existing = await this.prisma.contentTranslation.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Translation record not found');
    }
    if (existing.requestedByUserId !== userId) {
      throw new ForbiddenException('Cannot delete another user translation record');
    }

    await this.prisma.contentTranslation.delete({ where: { id } });
    return { deleted: true, id };
  }

  private async resolveAuthoritativeText(
    userId: string,
    entityType: TranslatableEntityType,
    entityId: string,
    fieldName: string,
    fallbackText?: string,
  ): Promise<string> {
    if (entityType === 'CUSTOM') {
      const text = fallbackText?.trim();
      if (!text) {
        throw new BadRequestException('text is required for CUSTOM translation');
      }
      return text;
    }

    if (entityType === 'CURRICULUM_COMPONENT') {
      const comp = await this.prisma.curriculumComponent.findUnique({
        where: { id: entityId },
        include: {
          organization: {
            include: {
              memberships: { where: { userId, status: 'ACTIVE' } },
            },
          },
        },
      });
      if (!comp) throw new NotFoundException('Curriculum component not found');
      if (comp.organization.memberships.length === 0) {
        throw new ForbiddenException('Access denied to curriculum component');
      }
      const value = fieldName === 'title' ? comp.name : comp.syllabus;
      if (!value) throw new BadRequestException(`Field ${fieldName} has no text to translate`);
      return value;
    }

    if (entityType === 'COMMUNITY_RESOURCE') {
      const [viewer, res] = await Promise.all([
        this.prisma.user.findUnique({
          where: { id: userId },
          select: { isDemo: true, demoSessionId: true },
        }),
        this.prisma.communityResource.findUnique({
          where: { id: entityId },
          include: {
            author: { select: { isDemo: true, demoSessionId: true } },
          },
        }),
      ]);
      if (!res) throw new NotFoundException('Community resource not found');
      const isAuthor = res.authorUserId === userId;
      const isPublishedPublic =
        res.visibility === 'PUBLIC' && res.publicationStatus === 'PUBLISHED';
      const sameEnvironment =
        (viewer?.isDemo ?? false) === res.author.isDemo &&
        (!(viewer?.isDemo ?? false) || viewer?.demoSessionId === res.author.demoSessionId);

      if (!isAuthor && (!isPublishedPublic || !sameEnvironment)) {
        throw new ForbiddenException('Access denied to private or out-of-scope community resource');
      }
      const value =
        fieldName === 'title'
          ? res.title
          : fieldName === 'description'
            ? res.summary
            : res.content;
      if (!value) throw new BadRequestException(`Field ${fieldName} has no text to translate`);
      return value;
    }

    if (entityType === 'LEARNING_PATH') {
      const path = await this.prisma.learningPath.findUnique({
        where: { id: entityId },
        include: { personalSpace: true },
      });
      if (!path) throw new NotFoundException('Learning path not found');
      if (path.personalSpace.userId !== userId) {
        throw new ForbiddenException('Access denied to learning path');
      }
      const value = fieldName === 'title' ? path.title : path.description;
      if (!value) throw new BadRequestException(`Field ${fieldName} has no text to translate`);
      return value;
    }

    if (entityType === 'COURSE_CLASS') {
      const cls = await this.prisma.courseClass.findUnique({
        where: { id: entityId },
        include: {
          organization: {
            include: { memberships: { where: { userId, status: 'ACTIVE' } } },
          },
        },
      });
      if (!cls) throw new NotFoundException('Course class not found');
      if (cls.organization.memberships.length === 0) {
        throw new ForbiddenException('Access denied to course class');
      }
      const value = fieldName === 'title' ? cls.name : cls.description;
      if (!value) throw new BadRequestException(`Field ${fieldName} has no text to translate`);
      return value;
    }

    if (entityType === 'TEACHING_MATERIAL') {
      const mat = await this.prisma.teachingMaterial.findUnique({
        where: { id: entityId },
        include: {
          organization: {
            include: { memberships: { where: { userId, status: 'ACTIVE' } } },
          },
          courseClass: {
            include: { memberships: { where: { userId } } },
          },
        },
      });
      if (!mat) throw new NotFoundException('Teaching material not found');
      const orgMember = mat.organization.memberships[0];
      if (!orgMember) {
        throw new ForbiddenException('Access denied to teaching material');
      }
      const classMember = mat.courseClass.memberships[0];
      const isManager = orgMember.role === 'ADMIN' || classMember?.role === 'TEACHER';
      const canRead =
        isManager ||
        (mat.published && (mat.visibility === 'ORG_MEMBERS' || Boolean(classMember)));
      if (!canRead) {
        throw new ForbiddenException('Access denied to restricted or unpublished teaching material');
      }
      const value = fieldName === 'title' ? mat.title : mat.content;
      if (!value) throw new BadRequestException(`Field ${fieldName} has no text to translate`);
      return value;
    }

    if (entityType === 'PROPOSAL') {
      const prop = await this.prisma.generatedProposal.findUnique({
        where: { id: entityId },
        include: {
          organization: {
            include: { memberships: { where: { userId, status: 'ACTIVE' } } },
          },
        },
      });
      if (!prop) throw new NotFoundException('Proposal not found');
      if (prop.organization.memberships.length === 0) {
        throw new ForbiddenException('Access denied to proposal');
      }
      const value =
        fieldName === 'title'
          ? prop.title
          : (prop.editedSyllabus ?? JSON.stringify(prop.aiContent));
      if (!value) throw new BadRequestException(`Field ${fieldName} has no text to translate`);
      return value;
    }

    throw new BadRequestException('Unsupported entityType');
  }

  private async performTranslation(
    text: string,
    sourceLocale: 'pt' | 'en',
    targetLocale: 'pt' | 'en',
  ): Promise<{ translatedText: string; mechanism: string }> {
    const externalUrl = process.env.TRANSLATION_API_URL?.trim();
    const externalKey = process.env.TRANSLATION_API_KEY?.trim();

    if (externalUrl && externalKey) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), getTranslationTimeoutMs());
      try {
        const res = await fetch(externalUrl, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${externalKey}`,
          },
          body: JSON.stringify({ text, sourceLocale, targetLocale }),
        });
        if (res.ok) {
          const data = (await res.json()) as { translatedText?: string };
          if (data.translatedText) {
            return {
              translatedText: data.translatedText,
              mechanism: 'EXTERNAL_TRANSLATION_API',
            };
          }
        }
      } catch {
        // Fallback determinístico preserva disponibilidade sem falhar
      } finally {
        clearTimeout(timeout);
      }
    }

    // Fallback 1: Use configured LLM (AI_API_KEY) for real academic translation when dedicated translation API is unset
    const aiConfig = getAiConfig();
    if (aiConfig.apiKey) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), Math.max(12_000, aiConfig.timeoutMs));
      try {
        const targetName = targetLocale === 'en' ? 'English' : 'Brazilian Portuguese';
        const res = await fetch(aiConfig.apiUrl, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${aiConfig.apiKey}`,
          },
          body: JSON.stringify({
            model: aiConfig.model,
            temperature: 0.1,
            messages: [
              {
                role: 'system',
                content: `You are an academic translator. Translate the user text faithfully into ${targetName}, preserving technical terminology, legal citations, and structure. Return ONLY the translated text.`,
              },
              { role: 'user', content: text },
            ],
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            choices?: Array<{ message?: { content?: string | null } }>;
          };
          const content = data.choices?.[0]?.message?.content?.trim();
          if (content) {
            return {
              translatedText: content,
              mechanism: `LLM_TRANSLATION:${aiConfig.model}`,
            };
          }
        }
      } catch {
        // Fallback to local academic glossary
      } finally {
        clearTimeout(timeout);
      }
    }

    const rules = sourceLocale === 'pt' && targetLocale === 'en' ? PT_TO_EN_PHRASES : EN_TO_PT_PHRASES;
    let translated = text;
    for (const [pattern, replacement] of rules) {
      translated = translated.replace(pattern, replacement);
    }

    if (translated === text) {
      const prefix = targetLocale === 'en' ? '[EN draft]' : '[Rascunho PT]';
      translated = `${prefix} ${text}`;
    }

    return {
      translatedText: translated,
      mechanism: 'EMENTARIS_ACADEMIC_GLOSSARY_V1',
    };
  }
}
