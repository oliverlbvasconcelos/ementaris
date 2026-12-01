import type { INestApplication } from '@nestjs/common';
import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../app.module';
import { PrismaExceptionFilter } from '../common/prisma-exception.filter';
import { PrismaService } from '../prisma/prisma.service';
import { FederationClientService } from './federation-client.service';
import { scanFederationPayloadForLgpd } from './federation-lgpd.util';

describe('Federated Network E2E — All 8 Connections (Self-Hosted <-> Hub Central & LGPD Barrier)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let federationClient: FederationClientService;
  const suffix = Date.now().toString(36);
  const createdInstanceIds: string[] = [];
  const createdUnitIds: string[] = [];
  const createdEngineIds: string[] = [];
  let hubAdminToken = '';
  let hubAdminUserId = '';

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
    federationClient = app.get(FederationClientService);

    // Register Hub Admin for token revocation test
    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: `fed-hubadmin-${suffix}@example.edu`,
        password: 'Password123!',
        fullName: 'Hub Federation Admin',
        locale: 'pt',
       acceptedTerms: true,})
      .expect(201);

    hubAdminToken = reg.body.token as string;
    hubAdminUserId = reg.body.user.id as string;

    await prisma.user.update({
      where: { id: hubAdminUserId },
      data: { isHubAdmin: true, emailVerifiedAt: new Date() },
    });
  });

  afterAll(async () => {
    await prisma.governanceSettings.updateMany({
      where: { id: 'singleton' },
      data: {
        federationNodeId: null,
        encryptedFederationToken: null,
        lastFederationError: null,
      },
    });
    if (createdUnitIds.length > 0) {
      await prisma.studyUnit.deleteMany({ where: { id: { in: createdUnitIds } } });
    }
    if (createdEngineIds.length > 0) {
      await prisma.editorialEngine.deleteMany({ where: { id: { in: createdEngineIds } } });
    }
    if (createdInstanceIds.length > 0) {
      await prisma.federatedInstance.deleteMany({ where: { id: { in: createdInstanceIds } } });
    }
    if (hubAdminUserId) {
      await prisma.user.deleteMany({ where: { id: hubAdminUserId } });
    }
    await app.close();
  });

  it('validates Connections 1-8: Handshake, Heartbeat, Feed/Engines/MEC Pull, Unit/Engine Push, Cert Verify, LGPD Barrier, Revocation & Isolated Mode', async () => {
    const server = app.getHttpServer();

    // Connection 1 — Automatic Node Registration & Handshake
    const registerRes = await request(server)
      .post('/api/v1/federation/nodes/register')
      .send({
        nodeId: `ufc-node-${suffix}`,
        name: `Nó UFC Self-Hosted ${suffix}`,
        organizationName: 'Universidade Federal do Ceará',
        platformVersion: '0.1.0',
        baseUrl: 'https://ementaris.ufc.example.br',
      })
      .expect(201);

    expect(registerRes.body.ok).toBe(true);
    expect(typeof registerRes.body.federationNodeToken).toBe('string');
    const nodeToken = registerRes.body.federationNodeToken as string;
    const instanceId = registerRes.body.instanceId as string;
    createdInstanceIds.push(instanceId);

    // Connection 2 — Heartbeat
    const hbRes = await request(server)
      .post('/api/v1/federation/nodes/heartbeat')
      .set('X-Federation-Token', nodeToken)
      .send({ platformVersion: '0.1.0', sharedUnitsCount: 3 })
      .expect(201);

    expect(hbRes.body.ok).toBe(true);
    expect(hbRes.body.status).toBe('ACTIVE');

    // Connection 3 — Pull Public Study Units (Hub -> Self-Hosted)
    const feedRes = await request(server)
      .get('/api/v1/federation/public/study-units?page=1&limit=10')
      .set('X-Federation-Token', nodeToken)
      .expect(200);

    expect(feedRes.body.sourceBadge).toBe('Rede Hub Central');
    expect(Array.isArray(feedRes.body.items)).toBe(true);
    expect(JSON.stringify(feedRes.body)).not.toContain('passwordHash');

    // Connection 5a — Pull 5 Area Presets + Community Engines (Hub -> Self-Hosted)
    const enginesRes = await request(server)
      .get('/api/v1/federation/public/engines')
      .set('X-Federation-Token', nodeToken)
      .expect(200);

    expect(enginesRes.body.defaultAreas).toHaveLength(5);
    expect(enginesRes.body.areaPresets.length).toBeGreaterThanOrEqual(5);
    expect(Array.isArray(enginesRes.body.communityEngines)).toBe(true);

    // Connection 6 — Pull National e-MEC / INEP Catalog (Hub -> Self-Hosted)
    const mecRes = await request(server)
      .get('/api/v1/federation/public/catalog/mec?page=1&limit=10')
      .set('X-Federation-Token', nodeToken)
      .expect(200);

    expect(mecRes.body.source).toContain('e-MEC / INEP');
    expect(Array.isArray(mecRes.body.universities)).toBe(true);

    // Connection 4 — Publish Curated Public Study Unit (Self-Hosted -> Hub)
    const pubRes = await request(server)
      .post('/api/v1/federation/public/study-units')
      .set('X-Federation-Token', nodeToken)
      .send({
        title: `Auditoria Curricular Federada ${suffix}`,
        summary: 'Estudo aberto validado por curador humano sobre governança de IA no ensino superior.',
        areaSlug: 'tecnologia-da-informacao',
        verifiedFacts: [
          {
            statement: 'A revisão humana obrigatória reduz alucinações factuais.',
            sourceTitle: 'OpenAlex Study 2026',
            sourceUrl: 'https://doi.org/10.1234/ementaris.2026',
            excerpt: 'Human-in-the-loop verification achieved 100% citation grounding.',
          },
        ],
        interpretations: [
          {
            claim: 'Aplicável em Engenharia de Software.',
            rationale: 'Alinhamento direto com requisitos de qualidade.',
          },
        ],
        uncertainties: [
          {
            point: 'Amostra regional',
            note: 'Necessita replicação em outras áreas.',
          },
        ],
        citedSources: [
          {
            title: 'OpenAlex Study 2026',
            url: 'https://doi.org/10.1234/ementaris.2026',
            excerpt: 'Human-in-the-loop verification achieved 100% citation grounding.',
            sourceSlug: 'openalex',
          },
        ],
        practicalActivity: 'Auditar 3 referências primárias de um projeto da disciplina.',
        mracScore: 88.5,
        curatorName: 'Prof. Curador Federado',
        integrityHash: 'ABCDEF1234567890',
        isPrivate: false,
      })
      .expect(201);

    expect(pubRes.body.ok).toBe(true);
    expect(pubRes.body.status).toBe('APPROVED_PUBLISHED');
    createdUnitIds.push(pubRes.body.unitId as string);

    // Connection 5b — Submit Local Engine to Hub Community Queue
    const submitEngRes = await request(server)
      .post('/api/v1/federation/public/engines/submit')
      .set('X-Federation-Token', nodeToken)
      .send({
        name: `Motor Federado ${suffix}`,
        description: 'Motor editorial submetido por grupo de pesquisa self-hosted.',
        areaSlug: 'direito',
        sourceSlugs: ['lexml', 'scielo'],
        promptTemplate: 'Separe fatos verificados, interpretações, incertezas e atividade prática.',
      })
      .expect(201);

    expect(submitEngRes.body.ok).toBe(true);
    expect(submitEngRes.body.visibility).toBe('COMMUNITY_PENDING');
    createdEngineIds.push(submitEngRes.body.engineId as string);

    // Connection 7 — Cross-Instance Public Certificate Verification
    const certRes = await request(server)
      .get('/api/v1/federation/public/certificates/verify?hash=NONEXISTENTHASH12345')
      .expect(200);

    expect(certRes.body.valid).toBe(false);
    expect(certRes.body.verificationUrl).toContain('/verificar-certificado/NONEXISTENTHASH12345');

    // Connection 8 — Strict LGPD Barrier (Negative Leak Tests)
    expect(scanFederationPayloadForLgpd({ text: 'contato aluno@ufc.br' }).safe).toBe(false);
    expect(scanFederationPayloadForLgpd({ key: 'sk-1234567890abcdef12345678' }).safe).toBe(false);
    expect(scanFederationPayloadForLgpd({ secret: 're_1234567890abcdef12345678' }).safe).toBe(false);
    expect(scanFederationPayloadForLgpd({ inviteCode: 'TURMA-PRIVADA-99' }).safe).toBe(false);

    // Reject payload with personal email or private flag on Hub endpoint
    await request(server)
      .post('/api/v1/federation/public/study-units')
      .set('X-Federation-Token', nodeToken)
      .send({
        title: 'Tentativa Vazamento LGPD',
        summary: 'Contém e-mail privado aluno@universidade.edu.br no texto.',
        areaSlug: 'direito',
        verifiedFacts: [],
        citedSources: [{ title: 'Fonte', url: 'https://doi.org/10.1/test' }],
        mracScore: 80,
      })
      .expect(400);

    await request(server)
      .post('/api/v1/federation/public/study-units')
      .set('X-Federation-Token', nodeToken)
      .send({
        title: 'Unidade Privada Intranet',
        summary: 'Conteúdo exclusivo interno da turma sem autorização pública.',
        areaSlug: 'direito',
        verifiedFacts: [],
        citedSources: [{ title: 'Fonte', url: 'https://doi.org/10.1/test' }],
        mracScore: 80,
        isPrivate: true,
      })
      .expect(400);

    // Revoke Node Token via Hub Admin -> all federated calls must return 403
    await request(server)
      .post(`/api/v1/admin/global/federation/instances/${instanceId}/revoke`)
      .set('Authorization', `Bearer ${hubAdminToken}`)
      .send({ reason: 'Teste de revogação de segurança' })
      .expect(201);

    await request(server)
      .post('/api/v1/federation/nodes/heartbeat')
      .set('X-Federation-Token', nodeToken)
      .send({ platformVersion: '0.1.0' })
      .expect(403);

    // Isolated Mode (Opt-out LGPD) -> stops 100% of outbound traffic
    await prisma.governanceSettings.upsert({
      where: { id: 'singleton' },
      update: { syncEnabled: false },
      create: {
        id: 'singleton',
        syncEnabled: false,
        lgpdAnonymizeUsers: true,
        mracDefaultCriteria: {},
      },
    });

    const spyFetch = vi.fn();
    const isolatedSync = await federationClient.syncWithHub({
      fetchImpl: spyFetch as unknown as typeof fetch,
    });
    expect(isolatedSync.isolated).toBe(true);
    expect(spyFetch).not.toHaveBeenCalled();

    const isolatedPublish = await federationClient.publishCuratedUnitToHub(
      {
        title: 'Unidade Local',
        summary: 'Não deve sair em modo isolado.',
        areaSlug: 'direito',
        verifiedFacts: [],
        citedSources: [{ title: 'Fonte', url: 'https://doi.org/10.1/local' }],
        mracScore: 0.85,
      },
      { fetchImpl: spyFetch as unknown as typeof fetch },
    );
    expect(isolatedPublish.skipped).toBe(true);
    expect(spyFetch).not.toHaveBeenCalled();
  });
});
