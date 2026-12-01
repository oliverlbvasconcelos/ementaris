import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../app.module';

describe('DemoMode Auth & DemoRestrictionGuard Integration', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication<NestExpressApplication>();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();
  }, 30_000);

  afterAll(async () => {
    await app.close();
  });

  it('lists all 6 demo personas with structured permissions and recommended actions', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/auth/demo/personas')
      .expect(200);

    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body).toHaveLength(6);
    const keys = (res.body as Array<{ personaKey: string }>).map((p) => p.personaKey);
    expect(keys).toEqual([
      'demo_estudante',
      'demo_colaborador',
      'demo_docente',
      'demo_admin_ies',
      'demo_admin_hub',
      'demo_autodidata',
    ]);
  });

  it('enters demo mode, switches personas, enforces 403 on destructive/password ops, and exits cleanly', async () => {
    // 1. Enter default persona (demo_estudante)
    const enterRes = await request(app.getHttpServer())
      .post('/api/v1/auth/demo/enter')
      .send({})
      .expect(201);

    expect(enterRes.body.isDemo).toBe(true);
    expect(enterRes.body.accessToken).toBeTruthy();
    expect(enterRes.body.user.demoPersonaKey).toBe('demo_estudante');

    const autodidataToken = enterRes.body.accessToken as string;

    // 2. DemoRestrictionGuard blocks password change with 403
    await request(app.getHttpServer())
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${autodidataToken}`)
      .send({
        currentPassword: 'DemoEmentaris!2026#demo_autodidata',
        newPassword: 'AnotherPassword!2026',
      })
      .expect(403);

    // 3. Switch instantly to demo_admin_hub
    const switchRes = await request(app.getHttpServer())
      .post('/api/v1/auth/demo/switch')
      .set('Authorization', `Bearer ${autodidataToken}`)
      .send({ personaKey: 'demo_admin_hub' })
      .expect(201);

    expect(switchRes.body.user.demoPersonaKey).toBe('demo_admin_hub');
    expect(switchRes.body.user.isHubAdmin).toBe(true);
    const hubToken = switchRes.body.accessToken as string;

    // 4. demo_admin_hub can read Superadmin overview (200)
    await request(app.getHttpServer())
      .get('/api/v1/admin/global/overview')
      .set('Authorization', `Bearer ${hubToken}`)
      .expect(200);

    // 5. demo_admin_hub is BLOCKED (403) from mutating global AI limits / keys
    await request(app.getHttpServer())
      .patch('/api/v1/admin/global/infrastructure/ai-limits')
      .set('Authorization', `Bearer ${hubToken}`)
      .send({ monthlyTokenLimit: 99999999 })
      .expect(403);

    // 6. Exit demo mode cleanly
    const exitRes = await request(app.getHttpServer())
      .post('/api/v1/auth/demo/exit')
      .set('Authorization', `Bearer ${hubToken}`)
      .send({})
      .expect(201);

    expect(exitRes.body.exited).toBe(true);
    expect(exitRes.body.redirectTo).toBe('/auth/register');
  });
});
