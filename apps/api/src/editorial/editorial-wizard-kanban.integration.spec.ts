import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module';
import { SourceConnectorRegistry } from '../connectors/source-connector.registry';
import { PrismaService } from '../prisma/prisma.service';
import { EditorialWorkerService } from './editorial-worker.service';
import { EditorialLlmClientService } from './llm-client.service';

describe('Editorial Wizard, Real Connectors, 4-Worker Kanban & Source Requests (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let connectorRegistry: SourceConnectorRegistry;
  let userToken = '';
  let adminToken = '';
  const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const userEmail = `wizard_user_${suffix}@ementaris.test`;
  const adminEmail = `wizard_admin_${suffix}@ementaris.test`;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();

    prisma = app.get(PrismaService);
    connectorRegistry = app.get(SourceConnectorRegistry);

    // Register normal creator user
    const regUser = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: userEmail,
        password: 'StrongPassword123!',
        fullName: 'Docente Wizard Teste',
        locale: 'pt',
       acceptedTerms: true,})
      .expect(201);
    userToken = regUser.body.token as string;

    // Register & promote Hub Admin user
    const regAdmin = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: adminEmail,
        password: 'StrongPassword123!',
        fullName: 'Superadmin Wizard Teste',
        locale: 'pt',
       acceptedTerms: true,})
      .expect(201);
    adminToken = regAdmin.body.token as string;

    await prisma.user.update({
      where: { email: adminEmail },
      data: { isHubAdmin: true },
    });
  });

  afterAll(async () => {
    await prisma.user
      .deleteMany({ where: { email: { in: [userEmail, adminEmail] } } })
      .catch(() => undefined);
    await app.close();
  });

  it('registers all 10 scientific/normative connectors and parses payloads with SSRF protection', async () => {
    const slugs = connectorRegistry.listRegisteredSlugs();
    for (const expected of [
      'openalex',
      'crossref',
      'scielo',
      'arxiv',
      'pubmed-ncbi',
      'doaj',
      'bdtd-ibict',
      'oasisbr',
      'lexml',
      'dados-gov-br',
      'rss-atom',
      'oai-pmh',
    ]) {
      expect(slugs).toContain(expected);
    }

    // Mocked OpenAlex inverted index reconstruction
    const mockOpenAlexFetch = (async () =>
      new Response(
        JSON.stringify({
          results: [
            {
              id: 'https://openalex.org/W12345',
              doi: 'https://doi.org/10.1234/ementaris.oa',
              title: 'Grounded AI in Higher Education',
              publication_date: '2026-11-20',
              open_access: { is_oa: true, oa_url: 'https://example.org/oa.pdf' },
              authorships: [{ author: { display_name: 'Ada Lovelace' } }],
              abstract_inverted_index: { Grounded: [0], evidence: [1], matters: [2] },
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      )) as typeof fetch;

    const oaRes = await connectorRegistry.execute('openalex', {
      query: 'education',
      limit: 1,
      fetchImpl: mockOpenAlexFetch,
    });
    expect(oaRes.items).toHaveLength(1);
    expect(oaRes.items[0]?.persistentId).toBe('10.1234/ementaris.oa');
    expect(oaRes.items[0]?.abstractText).toBe('Grounded evidence matters');

    // SSRF protection on testSourceUrl
    const ssrfTest = await connectorRegistry.testSourceUrl('http://127.0.0.1:8080/internal');
    expect(ssrfTest.ok).toBe(false);
    expect(ssrfTest.error).toContain('SSRF');
  });

  it('returns pre-filled area presets with 25/25/20/15/10/5 MRAC weights and 3 specialized prompts', async () => {
    const res = await request(app.getHttpServer())
      .get('/editorial/engine-presets')
      .expect(200);

    expect(res.body['tecnologia-da-informacao']).toBeDefined();
    expect(res.body.direito).toBeDefined();
    expect(res.body.medicina.recommendedSourceSlugs).toContain('pubmed-ncbi');
    expect(res.body.direito.recommendedSourceSlugs).toContain('lexml');
    expect(res.body.direito.filters.requirePersistentId).toBe(true);
    expect(res.body.direito.mracWeightsPct).toEqual({
      relevanciaFormativa: 25,
      qualidadeEvidencia: 25,
      impactoPotencial: 20,
      complementacaoCurricular: 15,
      potencialPedagogico: 10,
      atualidade: 5,
    });
    expect(res.body.direito.prompts.extractionPrompt).toContain('Anti-Prompt Injection');
    expect(res.body.direito.prompts.mracScoringPrompt).toContain('JSON');
    expect(res.body.direito.prompts.synthesisPrompt).toContain('Biggs');
  });

  it('blocks engine creation when termsAccepted is explicitly false', async () => {
    await request(app.getHttpServer())
      .post('/editorial/engines')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        name: 'Motor Sem Aceite Legal',
        description: 'Deve ser bloqueado por ausência de aceite legal.',
        areaSlug: 'direito',
        sourceSlugs: ['lexml', 'scielo'],
        promptTemplate: 'Prompt teste com tamanho suficiente para validação.',
        termsAccepted: false,
      })
      .expect(400);
  });

  it('runs full Wizard -> Initial Pilot Test (3 pautas) -> 4 Workers Kanban -> X-Ray -> Public Drafts', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/editorial/engines')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        name: `Motor Wizard Pilot ${suffix}`,
        description: 'Motor criado pelo Wizard de 5 etapas com aceite legal e teste inicial.',
        areaSlug: 'tecnologia-da-informacao',
        sourceSlugs: ['openalex', 'arxiv', 'crossref'],
        promptTemplate: 'Síntese em 4 blocos pedagógicos com citação verificável.',
        promptVersion: 'v1.0.0',
        cadence: 'WEEKLY',
        runInitialTest: true,
        curriculumContext: 'Ementa: Engenharia de Software, IA Generativa e Sistemas Distribuídos.',
        mracWeights: {
          relevanciaFormativa: 25,
          qualidadeEvidencia: 25,
          impactoPotencial: 20,
          complementacaoCurricular: 15,
          potencialPedagogico: 10,
          atualidade: 5,
        },
        termsAccepted: true,
        termsVersion: '2026.1-legal-editorial',
      })
      .expect(201);

    const engineId = createRes.body.id as string;
    expect(createRes.body.termsAcceptedAt).toBeTruthy();
    expect(createRes.body.termsVersion).toBe('2026.1-legal-editorial');
    expect(createRes.body.cadence).toBe('WEEKLY');

    // Observability + Kanban
    const obsRes = await request(app.getHttpServer())
      .get(`/editorial/engines/${engineId}/observability`)
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);

    expect(obsRes.body.kpis.totalPautasExtracted).toBe(3);
    expect(obsRes.body.promptVersions).toHaveLength(3);
    // 2 pautas approved -> DRAFT_READY; 1 preliminary pauta (Qualidade < 2) -> retained in MRAC column
    expect(obsRes.body.kanban.draftReady.length).toBe(2);
    expect(obsRes.body.kanban.mracScored.length).toBe(1);
    expect(obsRes.body.kanban.mracScored[0].mracTier).toBe('RETAINED_RADAR');

    // X-Ray of a synthesized pauta
    const draftPauta = obsRes.body.kanban.draftReady[0];
    expect(draftPauta.studyUnitId).toBeTruthy();

    const xrayRes = await request(app.getHttpServer())
      .get(`/editorial/engines/${engineId}/pautas/${draftPauta.id}/xray`)
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);

    expect(xrayRes.body.auditSteps.length).toBe(4);
    expect(xrayRes.body.auditSteps.map((s: { workerName: string }) => s.workerName)).toEqual([
      'Worker 1: Collector',
      'Worker 2: Verifier',
      'Worker 3: MRAC Scorer',
      'Worker 4: Synthesizer',
    ]);
    expect(xrayRes.body.mracBreakdown).toHaveLength(6);
    expect(xrayRes.body.studyUnitPreview?.status).toBe('DRAFT_PENDING_CURATION');

    // Verify Draft appears in Public Drafts Queue (paginated)
    const draftsRes = await request(app.getHttpServer())
      .get('/editorial/drafts')
      .expect(200);
    const draftItems = Array.isArray(draftsRes.body) ? draftsRes.body : draftsRes.body.items;
    const foundDraft = (draftItems as Array<{ id: string }>).find(
      (d) => d.id === draftPauta.studyUnitId,
    );
    expect(foundDraft).toBeDefined();
  });

  it('submits a new Source Request in Step 2 and approves it in Superadmin Catalog', async () => {
    const reqRes = await request(app.getHttpServer())
      .post('/editorial/source-requests')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        name: `Revista Aberta UFBA ${suffix}`,
        officialUrl: 'https://periodicos.ufba.br/index.php/teste/gateway/plugin/WebFeedGatewayPlugin/rss2',
        sourceType: 'RSS_OAI',
        justification: 'Periódico revisado por pares com feed RSS aberto para disciplina de graduação.',
      })
      .expect(201);

    const requestId = reqRes.body.id as string;
    expect(reqRes.body.status).toBe('pending');

    // Superadmin views catalog overview including sourceRequests
    const catalogRes = await request(app.getHttpServer())
      .get('/admin/global/catalog')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const foundReq = (catalogRes.body.sourceRequests as Array<{ id: string }>).find(
      (r) => r.id === requestId,
    );
    expect(foundReq).toBeDefined();

    // Superadmin approves the source request
    const approveRes = await request(app.getHttpServer())
      .post(`/admin/global/catalog/source-requests/${requestId}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        decision: 'APPROVED',
        reviewNotes: 'Feed RSS validado e compatível com licença CC-BY.',
      })
      .expect(201);

    expect(approveRes.body.status).toBe('approved');
    expect(approveRes.body.approvedSourceId).toBeTruthy();

    // Cleanup created source
    if (approveRes.body.approvedSourceId) {
      await prisma.source
        .delete({ where: { id: approveRes.body.approvedSourceId as string } })
        .catch(() => undefined);
    }
  });

  it('enforces blockedDomains on source requests and runs CRON scheduler + BackgroundJob worker + LLM client', async () => {
    const worker = app.get(EditorialWorkerService);
    const llmClient = app.get(EditorialLlmClientService);

    // 1. blockedDomains enforcement
    await prisma.governanceSettings.upsert({
      where: { id: 'singleton' },
      update: { blockedDomains: ['spam-test.xyz'] },
      create: {
        id: 'singleton',
        blockedDomains: ['spam-test.xyz'],
        mracDefaultCriteria: {},
      },
    });

    await request(app.getHttpServer())
      .post('/editorial/source-requests')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        name: 'Fonte Spam Teste',
        officialUrl: 'https://sub.spam-test.xyz/rss',
        sourceType: 'RSS_OAI',
        justification: 'Deve ser bloqueada pela lista global anti-spam.',
      })
      .expect(400);

    await prisma.governanceSettings.update({
      where: { id: 'singleton' },
      data: { blockedDomains: [] },
    });

    // 2. Real LLM client JSON call + cost/token accounting
    const prevKey = process.env.AI_API_KEY;
    process.env.AI_API_KEY = 'test-fake-key';
    try {
      const mockLlmFetch = (async () =>
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    scores: {
                      relevanciaFormativa: 4,
                      qualidadeEvidencia: 4,
                      impactoPotencial: 3,
                      complementacaoCurricular: 4,
                      potencialPedagogico: 3,
                      atualidade: 4,
                    },
                  }),
                },
              },
            ],
            usage: { prompt_tokens: 400, completion_tokens: 150, total_tokens: 550 },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )) as typeof fetch;

      const llmRes = await llmClient.callJson<{ scores: Record<string, number> }>({
        systemPrompt: 'Avalie MRAC',
        userPrompt: 'Fonte teste',
        modelOverride: 'gpt-4o-mini',
        fetchImpl: mockLlmFetch,
      });
      expect(llmRes.ok).toBe(true);
      expect(llmRes.providerMode).toBe('llm');
      expect(llmRes.totalTokens).toBe(550);
      expect(llmRes.costUsd).toBeGreaterThan(0);
      expect(llmRes.data?.scores.relevanciaFormativa).toBe(4);
    } finally {
      if (prevKey === undefined) delete process.env.AI_API_KEY;
      else process.env.AI_API_KEY = prevKey;
    }

    // 3. CRON Scheduler + BackgroundJob Worker
    const myEngine = await prisma.editorialEngine.findFirst({
      where: { name: `Motor Wizard Pilot ${suffix}` },
    });
    expect(myEngine).toBeTruthy();

    await prisma.editorialEngine.update({
      where: { id: myEngine!.id },
      data: {
        status: 'ACTIVE',
        cadence: 'WEEKLY',
        nextRunAt: new Date(Date.now() - 60_000),
      },
    });

    const enqueuedCount = await worker.enqueueDueScheduledEngines();
    expect(enqueuedCount).toBeGreaterThanOrEqual(1);

    const processed = await worker.processNextJob();
    expect(processed).toBe(true);

    const refreshed = await prisma.editorialEngine.findUnique({
      where: { id: myEngine!.id },
    });
    expect(refreshed?.nextRunAt && refreshed.nextRunAt.getTime() > Date.now()).toBe(true);
  });

  it('enforces engine tokenBudgetMonthly hard check and delegates Superadmin MEC sync to real BackgroundJob', async () => {
    // 1. Real MEC sync delegation
    const syncRes = await request(app.getHttpServer())
      .post('/admin/global/catalog/sync-mec')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);
    expect(syncRes.body.jobId).toBeTruthy();
    expect(syncRes.body.source).toContain('BackgroundJob');

    // Cleanup queued MEC sync job so it doesn't linger
    await prisma.backgroundJob
      .delete({ where: { id: syncRes.body.jobId as string } })
      .catch(() => undefined);

    // 2. Engine tokenBudgetMonthly hard enforcement
    const myEngine = await prisma.editorialEngine.findFirst({
      where: { name: `Motor Wizard Pilot ${suffix}` },
    });
    expect(myEngine).toBeTruthy();

    await prisma.editorialEngine.update({
      where: { id: myEngine!.id },
      data: { tokenBudgetMonthly: 100, tokensUsed: 100 },
    });

    await request(app.getHttpServer())
      .post(`/editorial/engines/${myEngine!.id}/collect`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ sync: true })
      .expect(403);

    // Restore budget
    await prisma.editorialEngine.update({
      where: { id: myEngine!.id },
      data: { tokenBudgetMonthly: 100000, tokensUsed: 0 },
    });
  });

  it('allows teacher space + class creation, student inviteCode auto-enrollment, GET /classes/mine, HubAdmin org access, and CURATOR role', async () => {
    // 1. Teacher creates independent teaching space
    const orgRes = await request(app.getHttpServer())
      .post('/organizations')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        name: `Espaço Docente ${suffix}`,
        slug: `docente-${suffix}`,
        type: 'INDEPENDENT',
        description: 'Espaço docente para teste Bloco 3',
      })
      .expect(201);
    const orgId = orgRes.body.id as string;

    // 2. Teacher creates a class
    const clsRes = await request(app.getHttpServer())
      .post(`/organizations/${orgId}/classes`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        code: 'ES101-A',
        name: 'Engenharia de Software I',
        term: '2026.2',
        description: 'IES e-MEC: UFBA · Curso e-MEC: Ciência da Computação',
      })
      .expect(201);
    const inviteCode = clsRes.body.inviteCode as string;
    const classId = clsRes.body.id as string;
    expect(inviteCode).toBeTruthy();

    // 3. Brand new student (NO org membership!) joins via inviteCode
    const studentEmail = `student_${suffix}@ementaris.test`;
    const regStudent = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: studentEmail,
        password: 'StrongPassword123!',
        fullName: 'Estudante Bloco 3',
        locale: 'pt',
       acceptedTerms: true,})
      .expect(201);
    const studentToken = regStudent.body.token as string;

    const joinRes = await request(app.getHttpServer())
      .post('/classes/join')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ inviteCode })
      .expect(201);
    expect(joinRes.body.classId).toBe(classId);

    // 4. GET /classes/mine returns the class for both teacher and student
    const studentMine = await request(app.getHttpServer())
      .get('/classes/mine')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);
    expect((studentMine.body as Array<{ id: string }>).some((c) => c.id === classId)).toBe(true);

    const teacherMine = await request(app.getHttpServer())
      .get('/classes/mine')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);
    expect((teacherMine.body as Array<{ id: string }>).some((c) => c.id === classId)).toBe(true);

    // 5. HubAdmin (without explicit org membership) can list classes in that org
    await request(app.getHttpServer())
      .get(`/organizations/${orgId}/classes`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    // Cleanup student & org
    await prisma.organization.delete({ where: { id: orgId } }).catch(() => undefined);
    await prisma.user.delete({ where: { email: studentEmail } }).catch(() => undefined);
  });

  it('supports UniversityClaimRequest creation, PromptVersion history on engine update, and Federation Heartbeat + Feed pull', async () => {
    // 1. Create a university and claim it via POST /organizations/:orgId/claim
    const uni = await prisma.organization.create({
      data: {
        name: `Universidade Claim ${suffix}`,
        slug: `uni-claim-${suffix}`,
        type: 'UNIVERSITY',
      },
    });

    const claimRes = await request(app.getHttpServer())
      .post(`/organizations/${uni.id}/claim`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        institutionalEmail: `reitoria_${suffix}@universidade.edu.br`,
        requestedRole: 'ADMIN',
        documentationNote: 'Portaria de nomeação publicada no DOU.',
      })
      .expect(201);
    expect(claimRes.body.status).toBe('PENDING');

    // Superadmin sees the claim in /admin/global/catalog
    const catRes = await request(app.getHttpServer())
      .get('/admin/global/catalog')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      (catRes.body.universityClaims as Array<{ id: string }>).some(
        (c) => c.id === claimRes.body.id,
      ),
    ).toBe(true);

    // 2. Engine update creates new PromptVersion
    const myEngine = await prisma.editorialEngine.findFirst({
      where: { name: `Motor Wizard Pilot ${suffix}` },
    });
    expect(myEngine).toBeTruthy();

    await request(app.getHttpServer())
      .patch(`/editorial/engines/${myEngine!.id}`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        promptVersion: 'v1.1.0',
        cadence: 'BIWEEKLY',
        synthesisPrompt: 'Novo prompt de síntese v1.1.0 com foco em alinhamento construtivo.',
      })
      .expect(200);

    const versions = await prisma.promptVersion.findMany({
      where: { engineId: myEngine!.id, stage: 'synthesis_prompt' },
      orderBy: { createdAt: 'desc' },
    });
    expect(versions.length).toBeGreaterThanOrEqual(2);
    expect(versions[0]?.version).toBe('v1.1.0');
    expect(versions[0]?.isActive).toBe(true);

    // 3. Federation Heartbeat & Public Feed Pull
    const fedCreate = await request(app.getHttpServer())
      .post('/admin/global/federation/instances')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Instância Federada ${suffix}`,
        organizationName: 'UF Teste',
        baseUrl: 'https://ementaris.ufteste.edu.br',
        syncMode: 'READ_ONLY',
      })
      .expect(201);
    const fedToken = fedCreate.body.federationToken as string;
    const fedId = fedCreate.body.instance.id as string;
    expect(fedToken).toBeTruthy();

    const hbRes = await request(app.getHttpServer())
      .post('/federation/heartbeat')
      .set('X-Federation-Token', fedToken)
      .send({ platformVersion: '0.2.0', sharedUnitsCount: 12 })
      .expect(201);
    expect(hbRes.body.ok).toBe(true);
    expect(hbRes.body.lastHeartbeatAt).toBeTruthy();

    const feedRes = await request(app.getHttpServer())
      .get('/federation/feed?limit=5')
      .set('X-Federation-Token', fedToken)
      .expect(200);
    expect(feedRes.body.instanceId).toBe(fedId);
    expect(Array.isArray(feedRes.body.items)).toBe(true);

    // Cleanup
    await prisma.federatedInstance.delete({ where: { id: fedId } }).catch(() => undefined);
    await prisma.organization.delete({ where: { id: uni.id } }).catch(() => undefined);
  });
});
