import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from './app.module';
import { PrismaExceptionFilter } from './common/prisma-exception.filter';
import { createRateLimitMiddleware } from './common/rate-limit.middleware';
import { S3CompatibleStorageDriver } from './documents/storage.driver';
import { PrismaService } from './prisma/prisma.service';
import { isBlockedHost, searchRssAtom } from './sources/source-connectors';

describe('Phase 13 — Security Hardening & Regression Suite', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const suffix = `p13-${Date.now()}`;

  beforeAll(async () => {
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
  });

  afterAll(async () => {
    await prisma.organization.deleteMany({
      where: { slug: { contains: suffix } },
    });
    await prisma.user.deleteMany({
      where: { email: { contains: suffix } },
    });
    await app.close();
  });

  it('blocks IPv6 loopback/private, IPv4-mapped IPv6, CGNAT, and HTTP redirects in SSRF protection', async () => {
    expect(isBlockedHost('[::1]')).toBe(true);
    expect(isBlockedHost('::1')).toBe(true);
    expect(isBlockedHost('[::ffff:127.0.0.1]')).toBe(true);
    expect(isBlockedHost('[fc00::1]')).toBe(true);
    expect(isBlockedHost('[fe80::1]')).toBe(true);
    expect(isBlockedHost('100.64.0.1')).toBe(true);
    expect(isBlockedHost('169.254.169.254')).toBe(true);
    expect(isBlockedHost('arxiv.org')).toBe(false);

    await expect(
      searchRssAtom({
        query: 'https://[::1]/feed.xml',
        limit: 5,
        fetchImpl: async () => new Response('<rss></rss>'),
      }),
    ).rejects.toThrow(/public HTTPS/i);

    await expect(
      searchRssAtom({
        query: 'https://example.org/redirect-feed',
        limit: 5,
        fetchImpl: async () =>
          new Response(null, {
            status: 302,
            headers: { location: 'http://127.0.0.1:8080/internal' },
          }),
      }),
    ).rejects.toThrow(/redirect/i);
  });

  it('enforces rate-limit middleware when enabled', () => {
    const prevEnabled = process.env.RATE_LIMIT_ENABLED;
    const prevAuthMax = process.env.AUTH_THROTTLE_LIMIT;
    process.env.RATE_LIMIT_ENABLED = 'true';
    process.env.AUTH_THROTTLE_LIMIT = '3';

    try {
      const mw = createRateLimitMiddleware();
      const statuses: number[] = [];
      let passed = 0;

      for (let i = 0; i < 4; i += 1) {
        const req = { path: '/api/v1/auth/login', method: 'POST', ip: '198.51.100.42' } as never;
        const headers: Record<string, string> = {};
        const res = {
          setHeader: (k: string, v: string) => {
            headers[k] = v;
          },
          status: (code: number) => {
            statuses.push(code);
            return { json: () => undefined };
          },
        } as never;
        mw(req, res, () => {
          passed += 1;
        });
      }

      expect(passed).toBe(3);
      expect(statuses).toEqual([429]);
    } finally {
      if (prevEnabled === undefined) delete process.env.RATE_LIMIT_ENABLED;
      else process.env.RATE_LIMIT_ENABLED = prevEnabled;
      if (prevAuthMax === undefined) delete process.env.AUTH_THROTTLE_LIMIT;
      else process.env.AUTH_THROTTLE_LIMIT = prevAuthMax;
    }
  });

  it('enforces Demo↔Real org isolation, Sources RBAC, Classes inviteCode hiding, URL sanitization, and Translations authorization', async () => {
    const http = app.getHttpServer();

    // 1. Register real admin and real student
    const adminReg = await request(http)
      .post('/api/v1/auth/register')
      .send({
        email: `admin-${suffix}@example.org`,
        password: 'Password123!',
        fullName: 'Real Admin',
        locale: 'pt',
       acceptedTerms: true,})
      .expect(201);
    const adminToken = adminReg.body.token as string;

    const studentReg = await request(http)
      .post('/api/v1/auth/register')
      .send({
        email: `student-${suffix}@example.org`,
        password: 'Password123!',
        fullName: 'Real Student',
        locale: 'pt',
       acceptedTerms: true,})
      .expect(201);
    const studentToken = studentReg.body.token as string;

    // 2. Real admin creates a real organization
    const orgRes = await request(http)
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Real University ${suffix}`,
        slug: `real-uni-${suffix}`,
        type: 'UNIVERSITY',
      })
      .expect(201);
    const realOrgId = orgRes.body.id as string;

    // 3. Create an isolated Demo session
    const demoRes = await request(http)
      .post('/api/v1/demo/sessions')
      .send({ perspective: 'ADMIN', locale: 'pt' })
      .expect(201);
    const demoToken = demoRes.body.token as string;
    const demoSessionId = demoRes.body.demoSession.id as string;

    try {
      // P0-3: Demo user must NOT see real org in directory and must NOT request membership in real org
      const demoDir = await request(http)
        .get('/api/v1/organizations')
        .set('Authorization', `Bearer ${demoToken}`)
        .expect(200);
      expect(
        (demoDir.body as Array<{ id: string }>).some((o) => o.id === realOrgId),
      ).toBe(false);

      await request(http)
        .post(`/api/v1/organizations/${realOrgId}/requests`)
        .set('Authorization', `Bearer ${demoToken}`)
        .send({ requestedRole: 'STUDENT' })
        .expect(403);

      // P0-4: Demo user and non-admin real student must NOT register global catalog sources
      const customSourcePayload = {
        slug: `custom-src-${suffix}`,
        name: 'Custom Test Source',
        category: 'CUSTOM',
        description: 'Unauthorized source attempt',
        officialUrl: 'https://example.org',
        license: 'MIT',
        authType: 'NONE',
        rateLimitPerMinute: 10,
        updateFrequency: 'daily',
        attributionPolicy: 'Example attribution',
      };

      await request(http)
        .post('/api/v1/sources')
        .set('Authorization', `Bearer ${demoToken}`)
        .send(customSourcePayload)
        .expect(403);

      await request(http)
        .post('/api/v1/sources')
        .set('Authorization', `Bearer ${studentToken}`)
        .send(customSourcePayload)
        .expect(403);

      // Add real student to real org (as STUDENT)
      const reqJoin = await request(http)
        .post(`/api/v1/organizations/${realOrgId}/requests`)
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ requestedRole: 'STUDENT' })
        .expect(201);

      await request(http)
        .post(`/api/v1/organizations/${realOrgId}/requests/${reqJoin.body.id}/decide`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ decision: 'APPROVED' })
        .expect(201);

      // Admin creates a class and a CLASS_ONLY unpublished material
      const clsRes = await request(http)
        .post(`/api/v1/organizations/${realOrgId}/classes`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'SEC-101',
          name: 'Segurança de Sistemas',
          term: '2026.2',
        })
        .expect(201);
      const classId = clsRes.body.id as string;
      expect(clsRes.body.inviteCode).toBeTruthy();

      // P1-10: Reject javascript: URL in material creation
      await request(http)
        .post(`/api/v1/organizations/${realOrgId}/classes/${classId}/materials`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Malicious Link',
          materialType: 'LINK',
          url: 'javascript:alert(1)',
        })
        .expect(400);

      // Create CLASS_ONLY draft material
      const matRes = await request(http)
        .post(`/api/v1/organizations/${realOrgId}/classes/${classId}/materials`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Private Draft Material',
          materialType: 'READING',
          content: 'Confidential class draft content',
          visibility: 'CLASS_ONLY',
          published: false,
        })
        .expect(201);

      // P1-6: Student (not in class) must NOT see inviteCode in listClasses, nor listClassMembers
      const studentClasses = await request(http)
        .get(`/api/v1/organizations/${realOrgId}/classes`)
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(200);
      const foundCls = (studentClasses.body as Array<{ id: string; inviteCode: string | null }>).find(
        (c) => c.id === classId,
      );
      expect(foundCls?.inviteCode).toBeNull();

      await request(http)
        .get(`/api/v1/organizations/${realOrgId}/classes/${classId}/members`)
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(403);

      // P0-2: Student (not in class) must NOT translate unpublished/CLASS_ONLY material
      await request(http)
        .post('/api/v1/translations/translate')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          entityType: 'TEACHING_MATERIAL',
          entityId: matRes.body.id,
          fieldName: 'content',
          sourceLocale: 'en',
          targetLocale: 'pt',
        })
        .expect(403);

      // P0-2: Real user publishes a community resource; demo user must NOT translate it
      const commRes = await request(http)
        .post('/api/v1/community/resources')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Real Public OER',
          summary: 'Open educational resource summary',
          content: 'Open educational resource body content for testing isolation',
          subjectArea: 'Computer Science',
        })
        .expect(201);

      await request(http)
        .post(`/api/v1/community/resources/${commRes.body.id}/publish`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ acknowledgePrivacyWarnings: true })
        .expect(201);

      await request(http)
        .post('/api/v1/translations/translate')
        .set('Authorization', `Bearer ${demoToken}`)
        .send({
          entityType: 'COMMUNITY_RESOURCE',
          entityId: commRes.body.id,
          fieldName: 'content',
          sourceLocale: 'en',
          targetLocale: 'pt',
        })
        .expect(403);
    } finally {
      await prisma.organization.deleteMany({ where: { demoSessionId } });
      await prisma.demoSession.deleteMany({ where: { id: demoSessionId } });
    }
  });

  it('authenticates browser sessions via HttpOnly cookie and clears cookie on logout', async () => {
    const http = app.getHttpServer();
    const email = `cookie-${suffix}@example.org`;
    const reg = await request(http)
      .post('/api/v1/auth/register')
      .send({
        email,
        password: 'Password123!',
        fullName: 'Cookie User',
        locale: 'pt', acceptedTerms: true,
      })
      .expect(201);

    const setCookies = reg.headers['set-cookie'] as unknown as string[] | undefined;
    expect(Array.isArray(setCookies)).toBe(true);
    const sessionCookieHeader = setCookies!.find((c) => c.startsWith('ementaris_session='));
    expect(sessionCookieHeader).toBeTruthy();
    expect(sessionCookieHeader).toContain('HttpOnly');

    const cookiePair = sessionCookieHeader!.split(';')[0]!;
    const me = await request(http)
      .get('/api/v1/me')
      .set('Cookie', cookiePair)
      .expect(200);
    expect(me.body.email).toBe(email);

    const logoutRes = await request(http)
      .post('/api/v1/auth/logout')
      .set('Cookie', cookiePair)
      .expect(201);
    expect(logoutRes.body.loggedOut).toBe(true);

    await request(http).get('/api/v1/me').set('Cookie', cookiePair).expect(401);
  });

  it('signs and uploads/deletes objects via S3CompatibleStorageDriver (SigV4)', async () => {
    const calls: Array<{ url: string; method: string; headers: Record<string, string> }> = [];
    const mockFetch = (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({
        url: String(url),
        method: init?.method ?? 'GET',
        headers: (init?.headers as Record<string, string>) ?? {},
      });
      return new Response(null, { status: 200 });
    }) as typeof fetch;

    const driver = new S3CompatibleStorageDriver(
      {
        endpoint: 'https://s3.example.org',
        region: 'us-east-1',
        bucket: 'ementaris-docs',
        accessKeyId: 'AKIAEXAMPLE',
        secretAccessKey: 'SECRETEXAMPLE',
        forcePathStyle: true,
      },
      mockFetch,
    );

    await driver.putObject('org-1/test.pdf', Buffer.from('%PDF-1.4 test'), 'application/pdf');
    await driver.deleteObject('org-1/test.pdf');

    expect(calls).toHaveLength(2);
    expect(calls[0]!.method).toBe('PUT');
    expect(calls[0]!.url).toBe('https://s3.example.org/ementaris-docs/org-1/test.pdf');
    expect(calls[0]!.headers.Authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=AKIAEXAMPLE\//);
    expect(calls[0]!.headers['x-amz-content-sha256']).toHaveLength(64);
    expect(calls[1]!.method).toBe('DELETE');
  });
});
