import 'reflect-metadata';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from './app.module';
import { PrismaService } from './prisma/prisma.service';

const runIntegration = Boolean(process.env.DATABASE_URL);

describe.skipIf(!runIntegration)('Phases 1-3 Integration & Security Isolation (PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const uniqueSuffix = Date.now().toString();
  const emailA = `usera-${uniqueSuffix}@ementaris.test`;
  const emailB = `userb-${uniqueSuffix}@ementaris.test`;
  const password = 'StrongPassword123!';

  let tokenA = '';
  let tokenB = '';
  let org1Id = '';
  let org2Id = '';
  let program1Id = '';
  let curriculum1Id = '';
  let comp1Id = '';
  let comp2Id = '';
  let compOrg2Id = '';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    prisma = moduleRef.get(PrismaService);
  });

  afterAll(async () => {
    if (prisma) {
      const orgIds = [org1Id, org2Id].filter(Boolean);
      if (orgIds.length > 0) {
        await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
      }
      await prisma.user.deleteMany({
        where: { email: { in: [emailA, emailB] } },
      });
    }
    if (app) {
      await app.close();
    }
  });

  it('Fase 1: registers users with automatic personal spaces and enforces cross-user isolation', async () => {
    const regA = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: emailA, password, fullName: 'Docente A', locale: 'pt', acceptedTerms: true })
      .expect(201);

    tokenA = regA.body.token;
    expect(regA.body.user.personalSpaceId).toBeTruthy();

    const regB = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: emailB, password, fullName: 'Estudante B', locale: 'pt', acceptedTerms: true })
      .expect(201);

    tokenB = regB.body.token;
    expect(regB.body.user.personalSpaceId).not.toBe(regA.body.user.personalSpaceId);

    // User A creates a private resource
    const resA = await request(app.getHttpServer())
      .post('/api/v1/personal-space/resources')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'Nota Privada A', content: 'Conteúdo restrito ao usuário A' })
      .expect(201);

    // User B cannot see A's resource
    const spaceB = await request(app.getHttpServer())
      .get('/api/v1/personal-space')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);
    expect(spaceB.body.resources).toHaveLength(0);

    // User B cannot delete A's resource (IDOR protection)
    await request(app.getHttpServer())
      .delete(`/api/v1/personal-space/resources/${resA.body.id}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(403);

    // Perspective change to ADMIN does NOT grant institutional permissions
    await request(app.getHttpServer())
      .patch('/api/v1/me/perspective')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ perspective: 'ADMIN', onboardingCompleted: true })
      .expect(200);
  });

  it('Fase 2: creates organizations, enforces membership approval, and isolates roles across orgs', async () => {
    // User A creates Org 1 (ADMIN)
    const org1 = await request(app.getHttpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'Universidade Alfa', slug: `uni-alfa-${uniqueSuffix}`, type: 'UNIVERSITY' })
      .expect(201);
    org1Id = org1.body.id;

    // User B creates Org 2 (ADMIN in Org 2)
    const org2 = await request(app.getHttpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ name: 'Instituto Beta', slug: `inst-beta-${uniqueSuffix}`, type: 'RESEARCH_GROUP' })
      .expect(201);
    org2Id = org2.body.id;

    // User B cannot list members of Org 1 before joining
    await request(app.getHttpServer())
      .get(`/api/v1/organizations/${org1Id}/members`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(403);

    // User B requests STUDENT role in Org 1
    const reqB = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${org1Id}/requests`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ requestedRole: 'STUDENT', justification: 'Aluno matriculado' })
      .expect(201);

    // User B cannot approve their own request
    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${org1Id}/requests/${reqB.body.id}/decide`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ decision: 'APPROVED' })
      .expect(403);

    // User A (ADMIN of Org 1) approves User B
    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${org1Id}/requests/${reqB.body.id}/decide`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ decision: 'APPROVED' })
      .expect(201);
  });

  it('Fase 3: builds academic structure and prevents cross-org and low-privilege writes', async () => {
    // User B is ADMIN in Org 2, but only STUDENT in Org 1 -> cannot create program in Org 1
    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${org1Id}/programs`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ code: 'ENG01', name: 'Engenharia', degreeLevel: 'Bacharelado' })
      .expect(403);

    // User A (ADMIN in Org 1) creates program, PPC version, and 2 components
    const prog1 = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${org1Id}/programs`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ code: 'CC01', name: 'Ciência da Computação', degreeLevel: 'Bacharelado' })
      .expect(201);
    program1Id = prog1.body.id;

    const cv1 = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${org1Id}/programs/${program1Id}/curricula`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ versionCode: '2026.1', title: 'PPC 2026', effectiveYear: 2026 })
      .expect(201);
    curriculum1Id = cv1.body.id;

    const c1 = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${org1Id}/curricula/${curriculum1Id}/components`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        code: 'ALG1',
        name: 'Algoritmos I',
        semester: 1,
        workloadHours: 60,
        credits: 4,
        syllabus: 'Introdução à programação estruturada e lógica.',
      })
      .expect(201);
    comp1Id = c1.body.id;

    const c2 = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${org1Id}/curricula/${curriculum1Id}/components`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        code: 'ED1',
        name: 'Estruturas de Dados',
        semester: 2,
        workloadHours: 60,
        credits: 4,
        syllabus: 'Listas, pilhas, filas, árvores e grafos.',
      })
      .expect(201);
    comp2Id = c2.body.id;

    // Link prerequisite inside same org/curriculum
    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${org1Id}/components/${comp2Id}/prerequisites`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ prerequisiteId: comp1Id })
      .expect(201);

    // User B (STUDENT in Org 1) CAN read components in Org 1
    const list1 = await request(app.getHttpServer())
      .get(`/api/v1/organizations/${org1Id}/curricula/${curriculum1Id}/components`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);
    expect(list1.body).toHaveLength(2);
    expect(list1.body[1].prerequisites[0].code).toBe('ALG1');

    // User B (STUDENT in Org 1) CANNOT read audit logs of Org 1
    await request(app.getHttpServer())
      .get(`/api/v1/organizations/${org1Id}/audit-logs`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(403);

    // Create a component in Org 2 and verify cross-org prerequisite linking fails
    const prog2 = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${org2Id}/programs`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ code: 'DIR01', name: 'Direito', degreeLevel: 'Bacharelado' })
      .expect(201);
    const cv2 = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${org2Id}/programs/${prog2.body.id}/curricula`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ versionCode: '2026.1', title: 'PPC Direito', effectiveYear: 2026 })
      .expect(201);
    const cOrg2 = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${org2Id}/curricula/${cv2.body.id}/components`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        code: 'CONST1',
        name: 'Direito Constitucional',
        semester: 1,
        workloadHours: 60,
        credits: 4,
        syllabus: 'Teoria da Constituição e direitos fundamentais.',
      })
      .expect(201);
    compOrg2Id = cOrg2.body.id;

    // Linking Org 2 component into Org 1 must fail
    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${org1Id}/components/${comp2Id}/prerequisites`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ prerequisiteId: compOrg2Id })
      .expect(404);

    // Revoke User A's session via logout -> token immediately rejected
    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(201);

    await request(app.getHttpServer())
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(401);
  });
});
