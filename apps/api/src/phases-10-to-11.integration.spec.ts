import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from './app.module';
import { PrismaService } from './prisma/prisma.service';

describe('Phases 10-11 Integration & Isolation (PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const suffix = Date.now();
  const createdUserIds: string[] = [];
  const createdOrgIds: string[] = [];
  const createdDemoSessionIds: string[] = [];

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
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    if (createdDemoSessionIds.length > 0) {
      await prisma.organization.deleteMany({
        where: { demoSessionId: { in: createdDemoSessionIds } },
      });
      await prisma.demoSession.deleteMany({
        where: { id: { in: createdDemoSessionIds } },
      });
    }
    if (createdOrgIds.length > 0) {
      await prisma.organization.deleteMany({
        where: { id: { in: createdOrgIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    await app.close();
  });

  it('Phase 10: persists locale preferences, translates on demand without overwriting original, and isolates translations', async () => {
    const regA = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: `p10-a-${suffix}@ementaris.test`,
        password: 'StrongPassword123!',
        fullName: 'Prof. Translation A',
        locale: 'pt',
       acceptedTerms: true,})
      .expect(201);
    createdUserIds.push(regA.body.user.id);
    const tokenA = regA.body.token as string;

    const regB = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: `p10-b-${suffix}@ementaris.test`,
        password: 'StrongPassword123!',
        fullName: 'User B',
        locale: 'pt',
       acceptedTerms: true,})
      .expect(201);
    createdUserIds.push(regB.body.user.id);
    const tokenB = regB.body.token as string;

    // 1. Update language preference
    const prefRes = await request(app.getHttpServer())
      .patch('/api/v1/me/preferences')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ locale: 'en' })
      .expect(200);
    expect(prefRes.body.locale).toBe('en');

    // 2. Create org, program, curriculum, component
    const orgRes = await request(app.getHttpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        name: `Org Translation ${suffix}`,
        slug: `org-trans-${suffix}`,
        type: 'UNIVERSITY',
      })
      .expect(201);
    createdOrgIds.push(orgRes.body.id);

    const progRes = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgRes.body.id}/programs`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        code: 'CC-T',
        name: 'Ciência da Computação',
        degreeLevel: 'UNDERGRADUATE',
      })
      .expect(201);

    const ppcRes = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgRes.body.id}/programs/${progRes.body.id}/curricula`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ versionCode: '2026.1', title: 'PPC 2026.1', effectiveYear: 2026 })
      .expect(201);

    const originalSyllabus =
      'Ementa: Engenharia de Software, Inteligência Artificial e Governança de Dados para estudantes de graduação.';

    const compRes = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgRes.body.id}/curricula/${ppcRes.body.id}/components`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        code: 'CC-204',
        name: 'Engenharia de Software e IA',
        semester: 4,
        workloadHours: 64,
        syllabus: originalSyllabus,
      })
      .expect(201);

    // 3. Translate component syllabus PT -> EN
    const transRes = await request(app.getHttpServer())
      .post('/api/v1/translations/translate')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        entityType: 'CURRICULUM_COMPONENT',
        entityId: compRes.body.id,
        fieldName: 'syllabus',
        sourceLocale: 'pt',
        targetLocale: 'en',
      })
      .expect(201);

    expect(transRes.body.originalText).toBe(originalSyllabus);
    expect(transRes.body.translatedText).toContain('Software Engineering');
    expect(transRes.body.isMachineTranslated).toBe(true);
    expect(transRes.body.isHumanReviewed).toBe(false);
    expect(transRes.body.mechanism).toBe('EMENTARIS_ACADEMIC_GLOSSARY_V1');

    // 4. Verify original component in PostgreSQL was NOT overwritten
    const dbComp = await prisma.curriculumComponent.findUniqueOrThrow({
      where: { id: compRes.body.id },
    });
    expect(dbComp.syllabus).toBe(originalSyllabus);

    // 5. Cross-user isolation: User B cannot translate User A's private component or delete User A's translation
    await request(app.getHttpServer())
      .post('/api/v1/translations/translate')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        entityType: 'CURRICULUM_COMPONENT',
        entityId: compRes.body.id,
        fieldName: 'syllabus',
        sourceLocale: 'pt',
        targetLocale: 'en',
      })
      .expect(403);

    await request(app.getHttpServer())
      .delete(`/api/v1/translations/${transRes.body.id}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(403);

    const historyRes = await request(app.getHttpServer())
      .get('/api/v1/translations/history')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(historyRes.body.length).toBe(1);
  });

  it('Phase 11: creates isolated PostgreSQL demo sessions, switches all 4 perspectives, resets cleanly, and blocks cross-session access', async () => {
    // 1. Start Demo Session A as STUDENT
    const demoA = await request(app.getHttpServer())
      .post('/api/v1/demo/sessions')
      .send({ perspective: 'STUDENT', locale: 'pt' })
      .expect(201);
    createdDemoSessionIds.push(demoA.body.demoSession.id);
    const tokenA = demoA.body.token as string;
    expect(demoA.body.user.isDemo).toBe(true);
    expect(demoA.body.user.perspective).toBe('STUDENT');

    // 2. Start Demo Session B as ADMIN
    const demoB = await request(app.getHttpServer())
      .post('/api/v1/demo/sessions')
      .send({ perspective: 'ADMIN', locale: 'en' })
      .expect(201);
    createdDemoSessionIds.push(demoB.body.demoSession.id);
    const tokenB = demoB.body.token as string;

    const orgsA = await request(app.getHttpServer())
      .get('/api/v1/organizations/mine')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(orgsA.body.length).toBe(1);
    expect(orgsA.body[0].myRole).toBe('STUDENT');

    const orgsB = await request(app.getHttpServer())
      .get('/api/v1/organizations/mine')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);
    expect(orgsB.body.length).toBe(1);
    expect(orgsB.body[0].id).not.toBe(orgsA.body[0].id);

    // 3. Cross-session isolation: Demo A cannot read Demo B's organization
    await request(app.getHttpServer())
      .get(`/api/v1/organizations/${orgsB.body[0].id}/programs`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(403);

    // 4. STUDENT in Demo A cannot create an academic program (403)
    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgsA.body[0].id}/programs`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ code: 'FAIL', name: 'Unauthorized', degreeLevel: 'UNDERGRADUATE' })
      .expect(403);

    // 5. Switch Demo A to SELF_LEARNER -> 0 org memberships
    const switchSelf = await request(app.getHttpServer())
      .post('/api/v1/demo/sessions/current/perspective')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ perspective: 'SELF_LEARNER' })
      .expect(201);
    expect(switchSelf.body.user.perspective).toBe('SELF_LEARNER');

    const orgsSelf = await request(app.getHttpServer())
      .get('/api/v1/organizations/mine')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(orgsSelf.body.length).toBe(0);

    // 6. Switch Demo A to ADMIN -> can create program
    await request(app.getHttpServer())
      .post('/api/v1/demo/sessions/current/perspective')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ perspective: 'ADMIN' })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgsA.body[0].id}/programs`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ code: 'NEW-PROG', name: 'New Demo Program', degreeLevel: 'UNDERGRADUATE' })
      .expect(201);

    // 7. Reset Demo A -> restores initial seeded state and increments resetCount
    const resetRes = await request(app.getHttpServer())
      .post('/api/v1/demo/sessions/current/reset')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({})
      .expect(201);
    expect(resetRes.body.reset).toBe(true);
    expect(resetRes.body.resetCount).toBe(1);

    const orgsAfterReset = await request(app.getHttpServer())
      .get('/api/v1/organizations/mine')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    const progsAfterReset = await request(app.getHttpServer())
      .get(`/api/v1/organizations/${orgsAfterReset.body[0].id}/programs`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(progsAfterReset.body.some((p: { code: string }) => p.code === 'NEW-PROG')).toBe(false);
    expect(progsAfterReset.body.some((p: { code: string }) => p.code === 'CS-BSC-DEMO')).toBe(true);
  });
});
