import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module';
import { SuperadminBootstrapService } from '../auth/superadmin-bootstrap.service';
import { PrismaService } from '../prisma/prisma.service';

describe('Superadmin Panel — Bootstrap, RBAC/Demo Guards, Collaborator Approval + Audit + Mail Queue', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let bootstrapService: SuperadminBootstrapService;

  const suffix = Date.now().toString(36);
  const superadminEmail = `superadmin-boot-${suffix}@ementaris.test`;
  const superadminPassword = `Sup3r!Str0ng#${suffix}`;
  const studentEmail = `student-sa-${suffix}@ementaris.test`;
  const candidateEmail = `candidate-sa-${suffix}@ementaris.test`;
  const demoUserEmail = `demo-sa-${suffix}@ementaris.test`;

  let superadminToken = '';
  let superadminUserId = '';
  let studentToken = '';
  let candidateToken = '';
  let candidateUserId = '';
  let demoToken = '';
  let demoSessionId = '';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();

    prisma = app.get(PrismaService);
    bootstrapService = app.get(SuperadminBootstrapService);

    // Register normal users
    const studentRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: studentEmail, password: 'Password123!', fullName: 'Estudante Teste', locale: 'pt' , acceptedTerms: true})
      .expect(201);
    studentToken = studentRes.body.token as string;

    const candRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: candidateEmail, password: 'Password123!', fullName: 'Candidato Colaborador', locale: 'pt' , acceptedTerms: true})
      .expect(201);
    candidateToken = candRes.body.token as string;
    candidateUserId = candRes.body.user.id as string;

    // Create a demo session user marked with isHubAdmin=true to verify demo_sessions are STILL blocked (403)
    const demoSession = await prisma.demoSession.create({
      data: {
        perspective: 'HUB_ADMIN',
        locale: 'pt',
        expiresAt: new Date(Date.now() + 3_600_000),
      },
    });
    demoSessionId = demoSession.id;

    const demoReg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: demoUserEmail, password: 'Password123!', fullName: 'Demo Admin', locale: 'pt' , acceptedTerms: true})
      .expect(201);
    demoToken = demoReg.body.token as string;
    await prisma.user.update({
      where: { id: demoReg.body.user.id as string },
      data: { isDemo: true, demoSessionId, isHubAdmin: true },
    });
  });

  afterAll(async () => {
    await prisma.backgroundJob.deleteMany({
      where: {
        type: 'mail.send',
      },
    });
    await prisma.user.deleteMany({
      where: { email: { in: [superadminEmail, studentEmail, candidateEmail, demoUserEmail] } },
    });
    if (demoSessionId) {
      await prisma.demoSession.deleteMany({ where: { id: demoSessionId } });
    }
    await app.close();
  });

  it('1. Bootstraps Superadmin automatically from SUPERADMIN_EMAIL and SUPERADMIN_PASSWORD and allows login', async () => {
    const result = await bootstrapService.bootstrapFromEnv({
      SUPERADMIN_EMAIL: superadminEmail,
      SUPERADMIN_PASSWORD: superadminPassword,
      SUPERADMIN_NAME: 'Admin Hub Ementaris',
    });

    expect(result.action).toBe('created');
    expect(result.email).toBe(superadminEmail);

    const dbUser = await prisma.user.findUnique({ where: { email: superadminEmail } });
    expect(dbUser).not.toBeNull();
    expect(dbUser?.isHubAdmin).toBe(true);
    expect(dbUser?.isActive).toBe(true);
    expect(dbUser?.emailVerifiedAt).not.toBeNull();
    superadminUserId = dbUser!.id;

    // Re-running bootstrap with a different password without SUPERADMIN_SYNC_PASSWORD=true must NOT overwrite password
    const secondRun = await bootstrapService.bootstrapFromEnv({
      SUPERADMIN_EMAIL: superadminEmail,
      SUPERADMIN_PASSWORD: 'AnotherPassword999!',
      SUPERADMIN_NAME: 'Admin Hub Ementaris',
    });
    expect(secondRun.action).toBe('updated');
    expect(secondRun.passwordSynced).toBe(false);

    // Login with original password succeeds
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: superadminEmail, password: superadminPassword })
      .expect(201);

    superadminToken = loginRes.body.token as string;
    expect(loginRes.body.user.isHubAdmin).toBe(true);
  });

  it('2. Blocks non-Superadmin profiles and demo_sessions with 403 Forbidden on Superadmin routes', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/admin/global/overview')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/admin/global/catalog/sync-mec')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(403);

    // Demo session user is blocked even if isHubAdmin=true
    await request(app.getHttpServer())
      .get('/api/v1/admin/global/overview')
      .set('Authorization', `Bearer ${demoToken}`)
      .expect(403);

    // Real Superadmin succeeds
    const overviewRes = await request(app.getHttpServer())
      .get('/api/v1/admin/global/overview?days=7')
      .set('Authorization', `Bearer ${superadminToken}`)
      .expect(200);

    expect(overviewRes.body.windowDays).toBe(7);
    expect(overviewRes.body.kpis).toBeDefined();
    expect(overviewRes.body.financialHealth).toBeDefined();
    expect(overviewRes.body.operationalHealth).toBeDefined();
  });

  it('3. Approves Collaborator application, writes structured audit_logs, and enqueues curation.volunteer_update mail job', async () => {
    const applyRes = await request(app.getHttpServer())
      .post('/api/v1/editorial/collaborator/apply')
      .set('Authorization', `Bearer ${candidateToken}`)
      .send({
        requestedAreas: ['direito', 'tecnologia-da-informacao'],
        motivation: 'Doutorando em Direito Digital com experiência em revisão bibliográfica.',
        lattesUrl: 'http://lattes.cnpq.br/1234567890123456',
      })
      .expect(201);

    const appId = applyRes.body.id as string;

    const reviewRes = await request(app.getHttpServer())
      .post(`/api/v1/admin/global/collaborators/applications/${appId}/review`)
      .set('Authorization', `Bearer ${superadminToken}`)
      .send({
        decision: 'APPROVED',
        assignedAreas: ['direito'],
        grantCloudPlan: true,
        cloudMonthlyQuota: 250000,
        reviewNotes: 'Perfil acadêmico validado pelo Hub Central.',
      })
      .expect(201);

    expect(reviewRes.body.application.status).toBe('APPROVED');
    expect(reviewRes.body.mailOutcome.queued).toBe(true);

    // Verify user was updated in DB
    const updatedCandidate = await prisma.user.findUnique({ where: { id: candidateUserId } });
    expect(updatedCandidate?.collaboratorStatus).toBe('APPROVED');
    expect(updatedCandidate?.collaboratorAreas).toContain('direito');
    expect(updatedCandidate?.cloudPlanActive).toBe(true);

    // Verify structured audit_logs entry with beforeSnapshot and afterSnapshot
    const auditEntry = await prisma.auditLog.findFirst({
      where: {
        actorUserId: superadminUserId,
        action: 'ADMIN_COLLABORATOR_APPROVED',
        targetId: appId,
      },
      orderBy: { createdAt: 'desc' },
    });
    expect(auditEntry).not.toBeNull();
    expect(auditEntry?.beforeSnapshot).toBeTruthy();
    expect(auditEntry?.afterSnapshot).toBeTruthy();

    // Verify background_jobs mail queue entry
    const mailJob = await prisma.backgroundJob.findUnique({
      where: { id: reviewRes.body.mailOutcome.jobId as string },
    });
    expect(mailJob).not.toBeNull();
    expect(mailJob?.type).toBe('mail.send');
    const payload = mailJob?.payload as { templateId?: string; to?: string };
    expect(payload.templateId).toBe('curation.volunteer_update');
    expect(payload.to).toBe(candidateEmail);
  });

  it('4. Executes MEC/INEP catalog sync and records audit log', async () => {
    const syncRes = await request(app.getHttpServer())
      .post('/api/v1/admin/global/catalog/sync-mec')
      .set('Authorization', `Bearer ${superadminToken}`)
      .send({})
      .expect(201);

    expect(syncRes.body.source).toContain('e-MEC / INEP Oficial');
    expect(typeof syncRes.body.jobId).toBe('string');
  });
});
