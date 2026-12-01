import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthSessionResponse, Locale, Perspective } from '@ementaris/types';
import { AuthService } from '../auth/auth.service';
import { generateOpaqueToken, hashPassword, hashToken } from '../common/crypto.util';
import { getDemoTtlMs, isDemoModeEnabled } from '../common/runtime-config';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateDemoSessionDto } from './demo.dto';

@Injectable()
export class DemoService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuthService) private readonly authService: AuthService,
  ) {}

  private async purgeExpiredSessions(): Promise<void> {
    const expired = await this.prisma.demoSession.findMany({
      where: { expiresAt: { lt: new Date() } },
      select: { id: true },
      take: 25,
    });
    if (expired.length === 0) return;
    const ids = expired.map((s) => s.id);
    await this.prisma.organization.deleteMany({ where: { demoSessionId: { in: ids } } });
    await this.prisma.demoSession.deleteMany({ where: { id: { in: ids } } });
  }

  async createSession(
    dto: CreateDemoSessionDto,
    meta: { userAgent?: string; ipAddress?: string },
  ): Promise<AuthSessionResponse & { demoSession: { id: string; perspective: Perspective; locale: Locale; resetCount: number; expiresAt: string } }> {
    if (!isDemoModeEnabled()) {
      throw new ForbiddenException('Demo mode is disabled on this instance');
    }

    // Opportunistically purge expired demo sessions so storage does not grow unbounded
    await this.purgeExpiredSessions().catch(() => undefined);

    const perspective: Perspective = (dto.perspective as Perspective) ?? 'SELF_LEARNER';
    const locale: Locale = dto.locale === 'en' ? 'en' : 'pt';
    const interests = dto.interests?.length ? dto.interests : ['Computer Science', 'AI Ethics'];
    const expiresAt = new Date(Date.now() + getDemoTtlMs());

    const demoSession = await this.prisma.demoSession.create({
      data: {
        perspective,
        locale,
        interests,
        expiresAt,
      },
    });

    const passwordHash = await hashPassword(generateOpaqueToken(16));
    const slugSuffix = demoSession.id.slice(-8).toLowerCase();

    const demoUser = await this.prisma.user.create({
      data: {
        email: `demo-${slugSuffix}@demo.ementaris.local`,
        passwordHash,
        fullName:
          locale === 'en'
            ? 'Evaluator (Demo Session)'
            : 'Avaliador (Sessão Demo)',
        locale,
        isDemo: true,
        demoSessionId: demoSession.id,
        emailVerifiedAt: new Date(),
        profile: {
          create: {
            perspective,
            interests,
            onboardingCompleted: true,
          },
        },
        personalSpace: {
          create: {
            name: locale === 'en' ? 'Personal Space [DEMO]' : 'Espaço Pessoal [DEMO]',
          },
        },
      },
      include: { personalSpace: true },
    });

    await this.seedDemoEnvironment(
      demoSession.id,
      demoUser.id,
      demoUser.personalSpace!.id,
      perspective,
      locale,
    );

    const rawToken = generateOpaqueToken(32);
    await this.prisma.userSession.create({
      data: {
        userId: demoUser.id,
        tokenHash: hashToken(rawToken),
        userAgent: meta.userAgent ?? 'demo-wizard',
        ipAddress: meta.ipAddress,
        expiresAt,
      },
    });

    const userSummary = await this.authService.getMe(demoUser.id);

    return {
      token: rawToken,
      expiresAt: expiresAt.toISOString(),
      user: userSummary,
      demoSession: {
        id: demoSession.id,
        perspective,
        locale,
        resetCount: demoSession.resetCount,
        expiresAt: expiresAt.toISOString(),
      },
    };
  }

  async getCurrentSession(userId: string) {
    const user = await this.requireDemoUser(userId);
    const session = await this.prisma.demoSession.findUnique({
      where: { id: user.demoSessionId },
    });
    if (!session) {
      throw new NotFoundException('Demo session not found');
    }

    return {
      id: session.id,
      perspective: session.perspective as Perspective,
      locale: (session.locale === 'en' ? 'en' : 'pt') as Locale,
      interests: session.interests,
      demoOrganizationId: session.demoOrganizationId,
      resetCount: session.resetCount,
      lastResetAt: session.lastResetAt ? session.lastResetAt.toISOString() : null,
      expiresAt: session.expiresAt.toISOString(),
    };
  }

  async switchPerspective(userId: string, perspective: Perspective) {
    const user = await this.requireDemoUser(userId);
    const session = await this.prisma.demoSession.findUnique({
      where: { id: user.demoSessionId },
    });
    if (!session) {
      throw new NotFoundException('Demo session not found');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.demoSession.update({
        where: { id: session.id },
        data: { perspective },
      });

      await tx.userProfile.upsert({
        where: { userId },
        update: { perspective },
        create: { userId, perspective, interests: session.interests, onboardingCompleted: true },
      });

      if (session.demoOrganizationId) {
        await tx.organizationMembership.deleteMany({
          where: { organizationId: session.demoOrganizationId, userId },
        });
        await tx.classMembership.deleteMany({
          where: { userId },
        });

        const orgRole = this.mapPerspectiveToOrgRole(perspective);
        if (orgRole) {
          await tx.organizationMembership.create({
            data: {
              organizationId: session.demoOrganizationId,
              userId,
              role: orgRole,
              status: 'ACTIVE',
            },
          });

          if (perspective === 'STUDENT' || perspective === 'FACULTY') {
            const firstClass = await tx.courseClass.findFirst({
              where: { organizationId: session.demoOrganizationId },
            });
            if (firstClass) {
              await tx.classMembership.create({
                data: {
                  classId: firstClass.id,
                  userId,
                  role: perspective === 'FACULTY' ? 'TEACHER' : 'STUDENT',
                },
              });
            }
          }
        }
      }

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          organizationId: session.demoOrganizationId,
          action: 'demo.perspective.switched',
          targetType: 'DemoSession',
          targetId: session.id,
          metadata: { perspective },
        },
      });
    });

    const [updatedUser, updatedSession] = await Promise.all([
      this.authService.getMe(userId),
      this.getCurrentSession(userId),
    ]);

    return { user: updatedUser, demoSession: updatedSession };
  }

  async resetCurrentSession(userId: string) {
    const user = await this.requireDemoUser(userId);
    const session = await this.prisma.demoSession.findUnique({
      where: { id: user.demoSessionId },
    });
    if (!session) {
      throw new NotFoundException('Demo session not found');
    }

    const personalSpace = await this.prisma.personalSpace.findUnique({
      where: { userId },
    });
    if (!personalSpace) {
      throw new NotFoundException('Demo personal space not found');
    }

    // Clear all mutable data created inside this demo session
    await this.prisma.organization.deleteMany({
      where: { demoSessionId: session.id },
    });
    await this.prisma.user.deleteMany({
      where: { demoSessionId: session.id, id: { not: userId } },
    });
    await this.prisma.personalCollection.deleteMany({
      where: { personalSpaceId: personalSpace.id },
    });
    await this.prisma.learningPath.deleteMany({
      where: { personalSpaceId: personalSpace.id },
    });
    await this.prisma.personalResource.deleteMany({
      where: { personalSpaceId: personalSpace.id },
    });
    await this.prisma.communityResource.deleteMany({
      where: { authorUserId: userId },
    });
    await this.prisma.contentTranslation.deleteMany({
      where: { requestedByUserId: userId },
    });

    const locale: Locale = session.locale === 'en' ? 'en' : 'pt';
    await this.seedDemoEnvironment(
      session.id,
      userId,
      personalSpace.id,
      session.perspective as Perspective,
      locale,
    );

    const updatedSession = await this.prisma.demoSession.update({
      where: { id: session.id },
      data: {
        resetCount: { increment: 1 },
        lastResetAt: new Date(),
      },
    });

    return {
      reset: true,
      resetCount: updatedSession.resetCount,
      lastResetAt: updatedSession.lastResetAt?.toISOString() ?? null,
    };
  }

  private async requireDemoUser(userId: string): Promise<{ id: string; demoSessionId: string }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, isDemo: true, demoSessionId: true },
    });
    if (!user || !user.isDemo || !user.demoSessionId) {
      throw new ForbiddenException('Only active demo sessions can access this endpoint');
    }
    return { id: user.id, demoSessionId: user.demoSessionId };
  }

  private mapPerspectiveToOrgRole(
    perspective: Perspective,
  ): 'ADMIN' | 'FACULTY' | 'STUDENT' | null {
    switch (perspective) {
      case 'ADMIN':
        return 'ADMIN';
      case 'FACULTY':
        return 'FACULTY';
      case 'STUDENT':
        return 'STUDENT';
      case 'SELF_LEARNER':
      default:
        return null;
    }
  }

  private async seedDemoEnvironment(
    demoSessionId: string,
    demoUserId: string,
    personalSpaceId: string,
    perspective: Perspective,
    locale: Locale,
  ) {
    const isEn = locale === 'en';
    const suffix = demoSessionId.slice(-8).toLowerCase();

    // Fictional peer user inside the same demo session for realistic community/org interactions
    const peerPasswordHash = await hashPassword(generateOpaqueToken(12));
    const peerUser = await this.prisma.user.create({
      data: {
        email: `docente-demo-${suffix}@demo.ementaris.local`,
        passwordHash: peerPasswordHash,
        fullName: isEn ? 'Prof. Helena Vasconcelos [DEMO]' : 'Prof.ª Helena Vasconcelos [DEMO]',
        locale,
        isDemo: true,
        demoSessionId,
        emailVerifiedAt: new Date(),
      },
    });

    const studentApplicant = await this.prisma.user.create({
      data: {
        email: `candidato-demo-${suffix}@demo.ementaris.local`,
        passwordHash: peerPasswordHash,
        fullName: isEn ? 'Lucas Andrade [DEMO]' : 'Lucas Andrade [DEMO]',
        locale,
        isDemo: true,
        demoSessionId,
        emailVerifiedAt: new Date(),
      },
    });

    const org = await this.prisma.organization.create({
      data: {
        name: isEn
          ? 'Open Horizon University [DEMO]'
          : 'Universidade Aberta do Horizonte [DEMO]',
        slug: `demo-horizon-${suffix}`,
        type: 'UNIVERSITY',
        description: isEn
          ? 'Isolated PostgreSQL demonstration institution with fictional academic records.'
          : 'Instituição fictícia de demonstração isolada e persistida no PostgreSQL.',
        isDemo: true,
        demoSessionId,
        createdById: peerUser.id,
      },
    });

    await this.prisma.demoSession.update({
      where: { id: demoSessionId },
      data: { demoOrganizationId: org.id },
    });

    await this.prisma.organizationMembership.create({
      data: {
        organizationId: org.id,
        userId: peerUser.id,
        role: 'FACULTY',
        status: 'ACTIVE',
      },
    });

    const evaluatorRole = this.mapPerspectiveToOrgRole(perspective);
    if (evaluatorRole) {
      await this.prisma.organizationMembership.create({
        data: {
          organizationId: org.id,
          userId: demoUserId,
          role: evaluatorRole,
          status: 'ACTIVE',
        },
      });
    }

    await this.prisma.membershipRequest.create({
      data: {
        organizationId: org.id,
        userId: studentApplicant.id,
        requestedRole: 'STUDENT',
        justification: isEn
          ? 'Enrolled in Computer Science — Semester 2026.1 (Demo request)'
          : 'Matriculado em Ciência da Computação — Semestre 2026.1 (Solicitação demo)',
        status: 'PENDING',
      },
    });

    const program = await this.prisma.academicProgram.create({
      data: {
        organizationId: org.id,
        code: 'CS-BSC-DEMO',
        name: isEn
          ? 'Computer Science (B.Sc.) [DEMO]'
          : 'Ciência da Computação (Bacharelado) [DEMO]',
        degreeLevel: 'UNDERGRADUATE',
        description: isEn
          ? 'Undergraduate curriculum updated with grounded references.'
          : 'Matriz curricular de graduação com atualização apoiada por fontes verificáveis.',
      },
    });

    const ppcActive = await this.prisma.curriculumVersion.create({
      data: {
        organizationId: org.id,
        programId: program.id,
        versionCode: 'PPC-2026.1',
        title: isEn ? 'PPC 2026.1 — Active Curriculum' : 'PPC 2026.1 — Matriz Ativa',
        status: 'ACTIVE',
        effectiveYear: 2026,
      },
    });

    const comp1 = await this.prisma.curriculumComponent.create({
      data: {
        organizationId: org.id,
        curriculumVersionId: ppcActive.id,
        code: 'CC-101',
        name: isEn
          ? 'Algorithms and Data Structures'
          : 'Algoritmos e Estruturas de Dados',
        semester: 2,
        workloadHours: 64,
        syllabus: isEn
          ? 'Asymptotic analysis, trees, graphs, hashing, and foundational algorithmic problem solving.'
          : 'Análise assintótica, árvores, grafos, tabelas hash e resolução algorítmica de problemas.',
        objectives: isEn
          ? 'Design and evaluate efficient data structures for real-world software.'
          : 'Projetar e avaliar estruturas de dados eficientes para software real.',
      },
    });

    const comp2 = await this.prisma.curriculumComponent.create({
      data: {
        organizationId: org.id,
        curriculumVersionId: ppcActive.id,
        code: 'CC-204',
        name: isEn
          ? 'Software Engineering & AI Governance'
          : 'Engenharia de Software e Governança de IA',
        semester: 4,
        workloadHours: 64,
        syllabus: isEn
          ? 'Modular architecture, automated testing, verifiable AI provenance, and data governance.'
          : 'Arquitetura modular, testes automatizados, rastreabilidade de IA e governança de dados.',
        objectives: isEn
          ? 'Build auditable software systems with explicit source provenance.'
          : 'Construir sistemas auditáveis com proveniência explícita de fontes.',
      },
    });

    await this.prisma.componentPrerequisite.create({
      data: {
        organizationId: org.id,
        componentId: comp2.id,
        prerequisiteId: comp1.id,
      },
    });

    // Ensure a grounded Source exists in catalog and create a SourceRecord + Proposal
    let demoSource = await this.prisma.source.findUnique({
      where: { slug: 'openalex' },
    });
    if (!demoSource) {
      demoSource = await this.prisma.source.create({
        data: {
          slug: 'openalex',
          name: 'OpenAlex',
          category: 'INTERNATIONAL_ACADEMIC',
          officialUrl: 'https://api.openalex.org',
          license: 'CC0-1.0',
          updateFrequency: 'Daily',
          attributionPolicy: 'Cite OpenAlex work ID and original DOI.',
          description: 'Open catalog of scholarly papers, authors, and institutions.',
        },
      });
    }

    const sourceRecord = await this.prisma.sourceRecord.create({
      data: {
        sourceId: demoSource.id,
        organizationId: org.id,
        importedById: peerUser.id,
        externalId: `demo-oa-${suffix}`,
        title: 'ACM/IEEE-CS/AAAI Computer Science Curricula 2023 (CS2023)',
        authors: ['ACM Joint Task Force on Computing Curricula'],
        publishedAt: new Date('2024-01-15T00:00:00.000Z'),
        doi: '10.1145/3664191',
        url: 'https://dl.acm.org/doi/10.1145/3664191',
        attribution: 'ACM/IEEE-CS/AAAI CS2023 via OpenAlex',
        abstract:
          'Global curricular guidelines integrating AI ethics, software engineering, and verifiable computing foundations.',
        rawMetadata: { demo: true, source: 'OpenAlex' },
      },
    });

    await this.prisma.curriculumSourceLink.create({
      data: {
        organizationId: org.id,
        componentId: comp2.id,
        sourceRecordId: sourceRecord.id,
        linkedById: peerUser.id,
        rationale: isEn
          ? 'Primary curricular benchmark for AI governance and software engineering.'
          : 'Referencial curricular primário para governança de IA e engenharia de software.',
      },
    });

    await this.prisma.generatedProposal.create({
      data: {
        organizationId: org.id,
        componentId: comp2.id,
        createdById: peerUser.id,
        title: isEn
          ? 'Include CS2023 AI Provenance & Auditability module [DEMO]'
          : 'Incluir módulo de Proveniência e Auditabilidade em IA (CS2023) [DEMO]',
        extractedData: {
          currentSyllabus: comp2.syllabus,
          sourceTitle: sourceRecord.title,
          doi: sourceRecord.doi,
        },
        systemInferences: {
          gapDetected: isEn
            ? 'Missing explicit AI provenance & auditability unit'
            : 'Lacuna identificada em proveniência e auditabilidade de IA',
        },
        aiContent: {
          proposedSyllabus: isEn
            ? 'Modern software architecture, automated testing, verifiable source provenance, and human-in-the-loop AI governance.'
            : 'Arquitetura moderna de software, testes automatizados, proveniência verificável de fontes e governança de IA com revisão humana.',
          proposedBibliography: isEn
            ? 'Open Curriculum Governance and Verifiable AI Provenance (DOI: 10.1145/3664191).'
            : 'Open Curriculum Governance and Verifiable AI Provenance (DOI: 10.1145/3664191).',
          summary: isEn
            ? 'Grounded proposal citing DOI 10.1145/3664191 to add auditable AI evaluation to CC-204.'
            : 'Proposta fundamentada no DOI 10.1145/3664191 para adicionar avaliação auditável de IA em CC-204.',
          addTopic: isEn
            ? 'Verifiable source provenance and human-in-the-loop review'
            : 'Proveniência verificável de fontes e revisão humana',
        },
        citedRecordIds: [sourceRecord.id],
        status: 'PENDING_REVIEW',
      },
    });

    // Course class + materials + activities
    const courseClass = await this.prisma.courseClass.create({
      data: {
        organizationId: org.id,
        componentId: comp2.id,
        createdById: peerUser.id,
        code: 'CC-204-T1',
        name: isEn
          ? 'Software Engineering & AI Governance — 2026.1 [DEMO]'
          : 'Engenharia de Software e Governança de IA — 2026.1 [DEMO]',
        term: '2026.1',
        inviteCode: `DEMO-${suffix.toUpperCase().slice(0, 4)}`,
        description: isEn
          ? 'Demo class for testing teaching materials and formative activities.'
          : 'Turma de demonstração para explorar materiais didáticos e atividades formativas.',
      },
    });

    if (perspective === 'STUDENT') {
      await this.prisma.classMembership.create({
        data: {
          classId: courseClass.id,
          userId: demoUserId,
          role: 'STUDENT',
        },
      });
    }

    await this.prisma.teachingMaterial.create({
      data: {
        organizationId: org.id,
        classId: courseClass.id,
        title: isEn
          ? 'Reading Guide: Verifiable Citations in Curricula [DEMO]'
          : 'Guia de Leitura: Citações Verificáveis em Ementas [DEMO]',
        content: isEn
          ? 'Compare primary bibliographic sources with AI-assisted curricular proposals before approval.'
          : 'Compare fontes bibliográficas primárias com propostas curriculares assistidas por IA antes da aprovação.',
        materialType: 'READING',
        url: 'https://dl.acm.org/doi/10.1145/3664191',
      },
    });

    await this.prisma.learningActivity.create({
      data: {
        organizationId: org.id,
        classId: courseClass.id,
        title: isEn
          ? 'Workshop: Detecting Curricular Gaps [DEMO]'
          : 'Oficina: Detecção de Lacunas Curriculares [DEMO]',
        instructions: isEn
          ? 'Identify two emerging topics in CS2023 not yet covered in CC-204 and justify with DOIs.'
          : 'Identifique dois tópicos emergentes do CS2023 ainda não cobertos em CC-204 e justifique com DOIs.',
        activityType: 'EXERCISE',
      },
    });

    // Personal Space collections & learning paths for the evaluator
    const collection = await this.prisma.personalCollection.create({
      data: {
        personalSpaceId,
        name: isEn ? 'AI & Curriculum Studies [DEMO]' : 'Estudos em IA e Currículos [DEMO]',
        description: isEn
          ? 'Private collection isolated inside your demo personal space.'
          : 'Coleção privada isolada no seu espaço pessoal de demonstração.',
      },
    });

    await this.prisma.collectionItem.create({
      data: {
        collectionId: collection.id,
        title: 'CS2023 Curricular Guidelines',
        url: 'https://dl.acm.org/doi/10.1145/3664191',
        notes: isEn ? 'Reference benchmark for computing curricula.' : 'Referência base para currículos de computação.',
      },
    });

    await this.prisma.learningPath.create({
      data: {
        personalSpaceId,
        title: isEn ? 'Track: Open Academic Curation [DEMO]' : 'Trilha: Curadoria Acadêmica Aberta [DEMO]',
        description: isEn
          ? 'Self-paced study plan demonstrating personal progress tracking.'
          : 'Plano de estudos autodidata demonstrando acompanhamento de progresso.',
        steps: {
          create: [
            {
              orderIndex: 1,
              title: isEn ? 'Review foundational data structures' : 'Revisar estruturas de dados fundamentais',
              completed: true,
            },
            {
              orderIndex: 2,
              title: isEn ? 'Explore grounded OpenAlex references' : 'Explorar referências verificáveis no OpenAlex',
              completed: false,
            },
          ],
        },
      },
    });

    // Community resource authored by the demo peer user (visible only inside this demoSessionId)
    await this.prisma.communityResource.create({
      data: {
        authorUserId: peerUser.id,
        organizationId: org.id,
        title: isEn
          ? 'Open Syllabus Template: Data Governance [DEMO]'
          : 'Modelo Aberto de Ementa: Governança de Dados [DEMO]',
        summary: isEn
          ? 'Reusable open syllabus template with CC-BY-4.0 attribution.'
          : 'Modelo reutilizável de ementa aberta com atribuição CC-BY-4.0.',
        content: isEn
          ? 'Module 1: Provenance & Consent. Module 2: Reproducible Curricular Audits.'
          : 'Módulo 1: Proveniência e Consentimento. Módulo 2: Auditorias Curriculares Reprodutíveis.',
        subjectArea: isEn ? 'Computer Science' : 'Ciência da Computação',
        license: 'CC-BY-4.0',
        tags: ['demo', 'governance', 'open-curriculum'],
        visibility: 'PUBLIC',
        publicationStatus: 'PUBLISHED',
        currentVersion: 1,
        publishedAt: new Date(),
      },
    });
  }
}
