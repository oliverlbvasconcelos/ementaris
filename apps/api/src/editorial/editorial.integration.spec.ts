import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module';
import { PrismaService } from '../prisma/prisma.service';

describe('Editorial Platform — 7 Profiles RBAC & Full Human-in-the-Loop Flow', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const uniqueSuffix = Date.now().toString(36);
  const emails = {
    hubAdmin: `hubadmin-${uniqueSuffix}@ementaris.test`,
    univAdmin: `univadmin-${uniqueSuffix}@ementaris.test`,
    faculty: `faculty-${uniqueSuffix}@ementaris.test`,
    student: `student-${uniqueSuffix}@ementaris.test`,
    selfLearner: `self-${uniqueSuffix}@ementaris.test`,
    collaborator: `collab-${uniqueSuffix}@ementaris.test`,
  };

  const tokens: Record<string, string> = {};
  const userIds: Record<string, string> = {};

  async function registerAndLogin(email: string, fullName: string) {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email, password: 'Password123!', fullName, locale: 'pt', acceptedTerms: true })
      .expect(201);
    return { token: res.body.token as string, userId: res.body.user.id as string };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();

    prisma = app.get(PrismaService);

    for (const [key, email] of Object.entries(emails)) {
      const auth = await registerAndLogin(email, `User ${key}`);
      tokens[key] = auth.token;
      userIds[key] = auth.userId;
    }

    // Elevate hubAdmin in DB (cannot be self-assigned via API)
    await prisma.user.update({
      where: { id: userIds.hubAdmin },
      data: { isHubAdmin: true, cloudPlanActive: true },
    });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { email: { in: Object.values(emails) } },
    });
    await app.close();
  });

  it('1. Visitor (unauthenticated) accesses Feed, Drafts, Explore, Community, and Public Audit read-only, and is blocked on mutations', async () => {
    await request(app.getHttpServer()).get('/api/v1/editorial/feed').expect(200);
    await request(app.getHttpServer()).get('/api/v1/editorial/drafts').expect(200);
    const explore = await request(app.getHttpServer()).get('/api/v1/editorial/explore').expect(200);
    expect(explore.body.sources.some((s: { slug: string }) => s.slug === 'scielo')).toBe(true);
    expect(explore.body.sources.some((s: { slug: string }) => s.slug === 'lexml')).toBe(true);
    await request(app.getHttpServer()).get('/api/v1/editorial/community-engines').expect(200);
    await request(app.getHttpServer()).get('/api/v1/editorial/audit/public').expect(200);

    // Mutations must require auth (401)
    await request(app.getHttpServer())
      .post('/api/v1/editorial/engines')
      .send({ name: 'Anon Engine' })
      .expect(401);
  });

  it('2. Blocks non-HubAdmin from Global Governance and non-Collaborator from Curation Approval', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/editorial/governance')
      .set('Authorization', `Bearer ${tokens.student}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/editorial/governance')
      .set('Authorization', `Bearer ${tokens.hubAdmin}`)
      .expect(200);
  });

  it('3. Full E2E Pipeline: Collaborator Approval -> Engine -> Draft -> Incomplete Checklist Rejected -> Approved (+30 min) -> Feed + Star + Public Audit CSV/JSON', async () => {
    // 3a. Collaborator applies
    const applyRes = await request(app.getHttpServer())
      .post('/api/v1/editorial/collaborator/apply')
      .set('Authorization', `Bearer ${tokens.collaborator}`)
      .send({
        requestedAreas: ['direito', 'tecnologia-da-informacao'],
        motivation: 'Pesquisador acadêmico com experiência em Direito Digital e curadoria de fontes.',
        lattesUrl: 'http://lattes.cnpq.br/9999999999999999',
        githubUrl: 'https://github.com/curador-teste',
      })
      .expect(201);

    // 3b. Hub Admin approves collaborator
    await request(app.getHttpServer())
      .post(`/api/v1/editorial/collaborator/applications/${applyRes.body.id}/review`)
      .set('Authorization', `Bearer ${tokens.hubAdmin}`)
      .send({ decision: 'APPROVED', assignedAreas: ['direito'] })
      .expect(201);

    // 3c. Approved Collaborator creates an Editorial Engine
    const engineRes = await request(app.getHttpServer())
      .post('/api/v1/editorial/engines')
      .set('Authorization', `Bearer ${tokens.collaborator}`)
      .send({
        name: `Motor Teste E2E ${uniqueSuffix}`,
        description: 'Motor criado durante teste de integração completo.',
        areaSlug: 'direito',
        sourceSlugs: ['lexml', 'scielo'],
        promptTemplate: 'Gere uma Unidade de Estudo verificada separando fatos, interpretações e incertezas.',
        termsAccepted: true,
      })
      .expect(201);

    const engineId = engineRes.body.id as string;

    // 3d. Run Engine -> produces DRAFT_PENDING_CURATION
    const draftRes = await request(app.getHttpServer())
      .post(`/api/v1/editorial/engines/${engineId}/run`)
      .set('Authorization', `Bearer ${tokens.collaborator}`)
      .send({
        topic: 'Marco Legal da Inteligência Artificial e Administração Pública',
        focusContext: 'Impacto em disciplinas de Direito Administrativo',
      })
      .expect(201);

    const unitId = draftRes.body.id as string;
    expect(draftRes.body.status).toBe('DRAFT_PENDING_CURATION');
    expect(draftRes.body.mracScore).toBeGreaterThan(0);

    // 3e. Student CANNOT approve draft (403)
    await request(app.getHttpServer())
      .post(`/api/v1/editorial/curation/${unitId}/review`)
      .set('Authorization', `Bearer ${tokens.student}`)
      .send({
        decision: 'APPROVE',
        checklist: {
          sourceExists: true,
          metadataChecked: true,
          excerptSupportsClaim: true,
          curriculumAdherence: true,
        },
      })
      .expect(403);

    // 3f. Incomplete Anti-Abuse Checklist MUST be rejected (400)
    await request(app.getHttpServer())
      .post(`/api/v1/editorial/curation/${unitId}/review`)
      .set('Authorization', `Bearer ${tokens.collaborator}`)
      .send({
        decision: 'APPROVE',
        checklist: {
          sourceExists: true,
          metadataChecked: true,
          excerptSupportsClaim: false,
          curriculumAdherence: true,
        },
      })
      .expect(400);

    // 3g. Complete Checklist -> Approved & Published + 30 min Credit!
    const approveRes = await request(app.getHttpServer())
      .post(`/api/v1/editorial/curation/${unitId}/review`)
      .set('Authorization', `Bearer ${tokens.collaborator}`)
      .send({
        decision: 'APPROVE',
        checklist: {
          sourceExists: true,
          metadataChecked: true,
          excerptSupportsClaim: true,
          curriculumAdherence: true,
        },
        note: 'Verificação humana concluída com sucesso.',
      })
      .expect(201);

    expect(approveRes.body.status).toBe('APPROVED_PUBLISHED');
    expect(approveRes.body.creditMinutesAwarded).toBe(30);

    // 3h. Verify Collaborator Credits Statement = 30 min (0.5h)
    const creditsRes = await request(app.getHttpServer())
      .get('/api/v1/editorial/collaborator/credits')
      .set('Authorization', `Bearer ${tokens.collaborator}`)
      .expect(200);

    expect(creditsRes.body.approvedUnitsCount).toBe(1);
    expect(creditsRes.body.totalCreditMinutes).toBe(30);
    expect(creditsRes.body.statement[0].unitId).toBe(unitId);

    // 3i. Self-Learner stars the published unit in the Feed
    const starRes = await request(app.getHttpServer())
      .post(`/api/v1/editorial/units/${unitId}/star`)
      .set('Authorization', `Bearer ${tokens.selfLearner}`)
      .expect(201);

    expect(starRes.body).toEqual({ starred: true, starCount: 1 });

    // 3j. Public Audit Log contains the approval event (JSON & CSV)
    const auditJson = await request(app.getHttpServer())
      .get('/api/v1/editorial/audit/public?targetType=StudyUnit')
      .expect(200);
    expect(
      auditJson.body.some(
        (l: { targetId: string; action: string }) =>
          l.targetId === unitId && l.action === 'editorial.unit.approved_published',
      ),
    ).toBe(true);

    const auditCsv = await request(app.getHttpServer())
      .get('/api/v1/editorial/audit/public?format=csv')
      .expect(200);
    expect(auditCsv.text).toContain('editorial.unit.approved_published');
  });
});
