import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../app.module';
import { PrismaExceptionFilter } from '../../common/prisma-exception.filter';
import { PrismaService } from '../../prisma/prisma.service';
import { MailQueueService } from './mail-queue.service';
import { MailService } from './mail.service';
import { MailPermanentError, MailTransientError, type MailAdapter } from './mail.types';

describe('Transactional Mail — Integration Tests', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mailService: MailService;
  let mailQueue: MailQueueService;
  const originalEnv = { ...process.env };
  const suffix = Date.now().toString(36);

  beforeAll(async () => {
    process.env.MAIL_DRIVER = 'console';
    process.env.MAIL_LOCK_ENV = 'false';
    process.env.APP_WEB_URL = 'https://ementaris.vercel.app';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new PrismaExceptionFilter());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    prisma = app.get(PrismaService);
    mailService = app.get(MailService);
    mailQueue = app.get(MailQueueService);
  });

  afterEach(async () => {
    process.env.MAIL_DRIVER = 'console';
    process.env.MAIL_LOCK_ENV = 'false';
    process.env.APP_WEB_URL = 'https://ementaris.vercel.app';
    await prisma.instanceMailSettings.deleteMany();
  });

  afterAll(async () => {
    process.env = { ...originalEnv };
    await app.close();
  });

  it('enqueues auth.verify_email on register, auto-verifies when MAIL_DRIVER=disabled, and protects demo sessions', async () => {
    // 1. Real user registration with console driver -> enqueues verify email job
    const regEmail = `mail-real-${suffix}@example.edu`;
    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: regEmail,
        password: 'Password123!',
        fullName: 'Docente Real',
        locale: 'pt', acceptedTerms: true,
      })
      .expect(201);

    expect(regRes.body.user.emailVerified).toBe(false);

    const jobs = await prisma.backgroundJob.findMany({
      where: { type: 'mail.send', status: 'pending' },
      orderBy: { createdAt: 'desc' },
      take: 5,
    });
    const verifyJob = jobs.find(
      (j) => (j.payload as { to?: string; templateId?: string }).to === regEmail,
    );
    expect(verifyJob).toBeDefined();
    expect((verifyJob!.payload as { templateId: string }).templateId).toBe('auth.verify_email');

    await mailQueue.processJobById(verifyJob!.id);
    const completed = await prisma.backgroundJob.findUnique({ where: { id: verifyJob!.id } });
    expect(completed?.status).toBe('completed');

    // 2. Closed intranet mode (MAIL_DRIVER=disabled) -> auto-verifies user without email
    process.env.MAIL_DRIVER = 'disabled';
    const disabledEmail = `mail-disabled-${suffix}@intranet.local`;
    const disabledRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: disabledEmail,
        password: 'Password123!',
        fullName: 'Usuario Intranet',
        locale: 'pt', acceptedTerms: true,
      })
      .expect(201);

    expect(disabledRes.body.user.emailVerified).toBe(true);

    // 3. Demo session protection -> never enqueues, logs simulated_demo
    process.env.MAIL_DRIVER = 'resend';
    const demoOutcome = await mailService.sendVerifyEmail({
      to: `demo-${suffix}@example.edu`,
      userName: 'Visitante Demo',
      token: 'demo-tok',
      context: { isDemo: true, demoSessionId: 'demo-sess-1' },
    });
    expect(demoOutcome).toEqual({ queued: false, simulatedDemo: true });

    const simLog = await prisma.integrationLog.findFirst({
      where: { query: `mail:auth.verify_email:demo-${suffix}@example.edu` },
      orderBy: { createdAt: 'desc' },
    });
    expect(simLog?.status).toBe('simulated_demo');
    expect(simLog?.errorMessage).toContain('demo_links=');
  });

  it('enforces admin RBAC, AES-256-GCM secret masking, MAIL_LOCK_ENV lock, and 5/min test rate limit', async () => {
    // Create non-admin user (self-learner without org)
    const studentRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: `mail-student-${suffix}@example.edu`,
        password: 'Password123!',
        fullName: 'Estudante Comum',
        locale: 'pt',
       acceptedTerms: true,})
      .expect(201);

    await request(app.getHttpServer())
      .get('/api/v1/admin/instance/mail-settings')
      .set('Authorization', `Bearer ${studentRes.body.token}`)
      .expect(403);

    // Create admin user (creator of an org becomes ADMIN)
    const adminRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: `mail-admin-${suffix}@example.edu`,
        password: 'Password123!',
        fullName: 'Admin Instância',
        locale: 'pt',
       acceptedTerms: true,})
      .expect(201);
    const adminToken = adminRes.body.token as string;

    await request(app.getHttpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Universidade Mail ${suffix}`,
        slug: `uni-mail-${suffix}`,
        type: 'UNIVERSITY',
      })
      .expect(201);

    // Promote to instance/hub administrator (random org creators cannot alter instance-wide mail settings)
    await prisma.user.update({
      where: { id: adminRes.body.user.id as string },
      data: { isHubAdmin: true },
    });

    // PUT settings with Resend secret
    const putRes = await request(app.getHttpServer())
      .put('/api/v1/admin/instance/mail-settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        driver: 'resend',
        appWebUrl: 'https://ementaris.uni.edu.br/',
        fromName: 'UF Mail',
        fromEmail: 'noreply@uni.edu.br',
        replyTo: 'suporte@uni.edu.br',
        secret: 're_secret_value_9876',
      })
      .expect(200);

    expect(putRes.body.driver).toBe('resend');
    expect(putRes.body.origin).toBe('database');
    expect(putRes.body.resolvedBaseUrl).toBe('https://ementaris.uni.edu.br');
    expect(putRes.body.hasSecret).toBe(true);
    expect(putRes.body.secretHint).toBe('••••9876');
    expect(JSON.stringify(putRes.body)).not.toContain('re_secret_value_9876');

    // Verify encrypted in DB
    const dbRow = await prisma.instanceMailSettings.findFirst();
    expect(dbRow?.encryptedSecret).toBeTruthy();
    expect(dbRow?.encryptedSecret).not.toContain('re_secret_value_9876');
    expect(dbRow?.encryptedSecret?.split(':')).toHaveLength(3);

    // Update without sending secret -> preserves existing encrypted secret
    const keepSecretRes = await request(app.getHttpServer())
      .put('/api/v1/admin/instance/mail-settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        driver: 'console',
        appWebUrl: 'https://ementaris.uni.edu.br',
        fromName: 'UF Mail Atualizado',
        fromEmail: 'noreply@uni.edu.br',
      })
      .expect(200);

    expect(keepSecretRes.body.driver).toBe('console');
    expect(keepSecretRes.body.hasSecret).toBe(true);
    expect(keepSecretRes.body.secretHint).toBe('••••9876');

    // Test endpoint succeeds & enforces 5 req/min limit
    for (let i = 0; i < 5; i++) {
      const testRes = await request(app.getHttpServer())
        .post('/api/v1/admin/instance/mail-settings/test')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({})
        .expect(201);
      expect(testRes.body.success).toBe(true);
      expect(testRes.body.driver).toBe('console');
      expect(testRes.body.resolvedBaseUrl).toBe('https://ementaris.uni.edu.br');
      expect(testRes.body.messageId).toBeTruthy();
    }

    // 6th call within 1 minute -> 429
    await request(app.getHttpServer())
      .post('/api/v1/admin/instance/mail-settings/test')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({})
      .expect(429);

    // MAIL_LOCK_ENV=true blocks PUT with 403 and returns origin='env'
    process.env.MAIL_LOCK_ENV = 'true';
    const lockedGet = await request(app.getHttpServer())
      .get('/api/v1/admin/instance/mail-settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(lockedGet.body.isLockedByEnv).toBe(true);
    expect(lockedGet.body.origin).toBe('env');

    await request(app.getHttpServer())
      .put('/api/v1/admin/instance/mail-settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        driver: 'console',
        fromName: 'Blocked',
        fromEmail: 'noreply@uni.edu.br',
      })
      .expect(403);
  });

  it('handles transient backoff retries vs permanent dead_letter in background_jobs', async () => {
    // Transient error -> schedules retry with 10s backoff
    const { jobId: transientJobId } = await mailQueue.enqueueMailJob({
      templateId: 'auth.verify_email',
      to: `retry-${suffix}@example.edu`,
      subject: 'Retry test',
      html: '<p>Retry</p>',
      text: 'Retry',
    });

    const transientAdapter: MailAdapter = {
      driver: 'resend',
      send: async () => {
        throw new MailTransientError('Rate limited 429', 429, 'RESEND_RATE_LIMITED');
      },
    };

    await mailQueue.processJobById(transientJobId, transientAdapter);
    const retried = await prisma.backgroundJob.findUnique({ where: { id: transientJobId } });
    expect(retried?.status).toBe('pending');
    expect(retried?.attempts).toBe(1);
    expect(retried!.nextRunAt.getTime()).toBeGreaterThan(Date.now() + 5_000);

    // Permanent error -> dead_letter immediately, no retry
    const { jobId: permanentJobId } = await mailQueue.enqueueMailJob({
      templateId: 'auth.verify_email',
      to: `perm-${suffix}@example.edu`,
      subject: 'Permanent test',
      html: '<p>Perm</p>',
      text: 'Perm',
    });

    const permanentAdapter: MailAdapter = {
      driver: 'resend',
      send: async () => {
        throw new MailPermanentError('Invalid API key', 401, 'RESEND_401');
      },
    };

    await mailQueue.processJobById(permanentJobId, permanentAdapter);
    const dead = await prisma.backgroundJob.findUnique({ where: { id: permanentJobId } });
    expect(dead?.status).toBe('dead_letter');
    expect(dead?.attempts).toBe(1);
  });
});
