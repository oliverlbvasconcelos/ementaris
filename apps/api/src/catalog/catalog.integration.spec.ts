import type { INestApplication } from '@nestjs/common';
import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module';
import { PrismaExceptionFilter } from '../common/prisma-exception.filter';

describe('Catalog MEC/INEP Public Endpoints (regression)', () => {
  let app: INestApplication;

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
  });

  afterAll(async () => {
    await app?.close();
  });

  it('GET /api/v1/catalog/universities succeeds without search query (no ORDER BY 0 error)', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/catalog/universities?limit=5')
      .expect(200);

    expect(Array.isArray(res.body.items)).toBe(true);
    expect(typeof res.body.total).toBe('number');
    expect(res.body.limit).toBe(5);
    expect(res.body.page).toBe(1);
  });

  it('GET /api/v1/catalog/universities succeeds with search query and accent folding', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/catalog/universities?q=ceara&limit=5')
      .expect(200);

    expect(Array.isArray(res.body.items)).toBe(true);
    expect(typeof res.body.total).toBe('number');
  });

  it('GET /api/v1/catalog/courses succeeds with and without search query', async () => {
    const resAll = await request(app.getHttpServer())
      .get('/api/v1/catalog/courses?limit=5')
      .expect(200);
    expect(Array.isArray(resAll.body.items)).toBe(true);
    expect(typeof resAll.body.total).toBe('number');

    const resFiltered = await request(app.getHttpServer())
      .get('/api/v1/catalog/courses?q=computacao&limit=5')
      .expect(200);
    expect(Array.isArray(resFiltered.body.items)).toBe(true);
    expect(typeof resFiltered.body.total).toBe('number');
  });
});
