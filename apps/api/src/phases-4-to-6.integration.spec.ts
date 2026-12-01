import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from './app.module';
import { PrismaService } from './prisma/prisma.service';

describe('Phases 4-6 Integration & Security Isolation (PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const createdUserIds: string[] = [];
  const createdOrgIds: string[] = [];

  async function registerUser(email: string, fullName: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email, password: 'Password123!', fullName, locale: 'pt', acceptedTerms: true })
      .expect(201);
    createdUserIds.push(res.body.user.id);
    return res.body.token as string;
  }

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
    if (createdOrgIds.length > 0) {
      await prisma.organization.deleteMany({ where: { id: { in: createdOrgIds } } });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await app.close();
  });

  it('executes Phases 4, 5, and 6 end-to-end and enforces strict cross-org & role isolation', async () => {
    const stamp = Date.now();
    const adminToken = await registerUser(`p46-admin-${stamp}@ementaris.test`, 'Admin P46');
    const outsiderToken = await registerUser(`p46-outsider-${stamp}@ementaris.test`, 'Outsider P46');

    // Create Org A (admin) and Org B (outsider)
    const orgARes = await request(app.getHttpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Org A P46', slug: `org-a-p46-${stamp}`, type: 'UNIVERSITY' })
      .expect(201);
    const orgAId = orgARes.body.id as string;
    createdOrgIds.push(orgAId);

    const orgBRes = await request(app.getHttpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ name: 'Org B P46', slug: `org-b-p46-${stamp}`, type: 'UNIVERSITY' })
      .expect(201);
    const orgBId = orgBRes.body.id as string;
    createdOrgIds.push(orgBId);

    // Setup Academic Program & Base PPC in Org A
    const progRes = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgAId}/programs`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: 'CC', name: 'Ciência da Computação', degreeLevel: 'Bacharelado' })
      .expect(201);
    const programId = progRes.body.id as string;

    const baseCvRes = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgAId}/programs/${programId}/curricula`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ versionCode: '2024.1', title: 'PPC Base', effectiveYear: 2024 })
      .expect(201);
    const baseCurriculumId = baseCvRes.body.id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgAId}/curricula/${baseCurriculumId}/components`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'CC01',
        name: 'Algoritmos',
        semester: 1,
        workloadHours: 60,
        credits: 4,
        syllabus: 'Introdução a algoritmos.',
      })
      .expect(201);

    // FASE 4: Import CSV PPC, review, compare, and approve into new version
    const csvContent = [
      'codigo;disciplina;semestre;carga_horaria;ementa',
      'CC01;Algoritmos;1;60;Introdução a algoritmos.',
      'CC02;Inteligência Artificial;5;60;Busca, representação e aprendizado de máquina.;',
    ].join('\n');

    const importRes = await request(app.getHttpServer())
      .post(
        `/api/v1/organizations/${orgAId}/documents/import?programId=${programId}&baseCurriculumId=${baseCurriculumId}`,
      )
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from(csvContent, 'utf8'), {
        filename: 'ppc-2026.csv',
        contentType: 'text/csv',
      })
      .expect(201);

    const docId = importRes.body.id as string;
    expect(importRes.body.extraction.items).toHaveLength(2);
    expect(importRes.body.extraction.diffSummary.added).toHaveLength(1);
    expect(importRes.body.extraction.diffSummary.unchangedCount).toBe(1);

    // Cross-org isolation: outsider cannot read or approve Org A's document
    await request(app.getHttpServer())
      .get(`/api/v1/organizations/${orgAId}/documents/${docId}`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(403);

    // Manual review edit
    const updatedItems = importRes.body.extraction.items;
    updatedItems[1].syllabus = 'Busca heurística, agentes e aprendizado de máquina supervisionado.';
    await request(app.getHttpServer())
      .patch(`/api/v1/organizations/${orgAId}/documents/${docId}/items`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ items: updatedItems, notes: 'Revisão de ementa de IA' })
      .expect(200);

    // Approve document into new CurriculumVersion
    const approveRes = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgAId}/documents/${docId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        programId,
        versionCode: '2026.1',
        title: 'PPC Atualizado 2026',
        effectiveYear: 2026,
      })
      .expect(201);

    expect(approveRes.body.document.status).toBe('APPROVED');
    const newCvId = approveRes.body.curriculum.id as string;

    const newCompsRes = await request(app.getHttpServer())
      .get(`/api/v1/organizations/${orgAId}/curricula/${newCvId}/components`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const aiComp = newCompsRes.body.find((c: { code: string }) => c.code === 'CC02');
    expect(aiComp).toBeTruthy();

    // FASE 5: List source catalog & import verifiable reference into Org A
    const catalogRes = await request(app.getHttpServer())
      .get('/api/v1/sources')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(catalogRes.body.some((s: { slug: string }) => s.slug === 'crossref')).toBe(true);
    expect(catalogRes.body.some((s: { slug: string }) => s.slug === 'camara-deputados')).toBe(true);

    const recordRes = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgAId}/sources/records`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sourceId: 'crossref',
        candidate: {
          externalId: `10.1000/ai-${stamp}`,
          title: 'Artificial Intelligence: A Modern Approach',
          authors: ['Stuart Russell', 'Peter Norvig'],
          publishedAt: '2023-01-01T00:00:00.000Z',
          url: `https://doi.org/10.1000/ai-${stamp}`,
          doi: `10.1000/ai-${stamp}`,
          abstract: 'Comprehensive AI textbook.',
          keywords: ['artificial intelligence', 'machine learning'],
          license: 'Metadata CC0',
          attribution: `Crossref (10.1000/ai-${stamp})`,
        },
      })
      .expect(201);
    const recordId = recordRes.body.id as string;

    // Cross-org isolation: Org B cannot see Org A's imported records
    const orgBRecordsRes = await request(app.getHttpServer())
      .get(`/api/v1/organizations/${orgBId}/sources/records`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(200);
    expect(orgBRecordsRes.body).toHaveLength(0);

    // FASE 6: Link reference, analyze gaps, generate proposal, edit, approve & apply
    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgAId}/knowledge/components/${aiComp.id}/links`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sourceRecordId: recordId,
        linkType: 'PRIMARY_BIBLIOGRAPHY',
        rationale: 'Referência fundamental de IA.',
      })
      .expect(201);

    const analysisRes = await request(app.getHttpServer())
      .get(`/api/v1/organizations/${orgAId}/knowledge/components/${aiComp.id}/analysis`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(analysisRes.body.linkedSourcesCount).toBe(1);
    expect(analysisRes.body.themes).toContain('Ciência de Dados e IA');

    const proposalRes = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgAId}/knowledge/components/${aiComp.id}/proposals`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ focusNotes: 'Incluir agentes baseados em LLM e ética.' })
      .expect(201);
    const proposalId = proposalRes.body.id as string;
    expect(proposalRes.body.citedRecordIds).toEqual([recordId]);
    expect(proposalRes.body.extractedData.linkedSources).toHaveLength(1);

    // Cross-org isolation: outsider cannot review Org A's proposal
    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgAId}/knowledge/proposals/${proposalId}/review`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ decision: 'APPROVED', applyToComponent: true })
      .expect(403);

    // Edit & Apply proposal in Org A
    await request(app.getHttpServer())
      .patch(`/api/v1/organizations/${orgAId}/knowledge/proposals/${proposalId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ editedSyllabus: 'Agentes inteligentes, busca, aprendizado de máquina e ética em IA.' })
      .expect(200);

    const reviewedRes = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgAId}/knowledge/proposals/${proposalId}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVED', applyToComponent: true, reviewNotes: 'Aprovado pelo NDE.' })
      .expect(201);
    expect(reviewedRes.body.status).toBe('APPLIED');

    // Verify component was updated
    const updatedCompsRes = await request(app.getHttpServer())
      .get(`/api/v1/organizations/${orgAId}/curricula/${newCvId}/components`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const updatedAi = updatedCompsRes.body.find((c: { id: string }) => c.id === aiComp.id);
    expect(updatedAi.syllabus).toBe('Agentes inteligentes, busca, aprendizado de máquina e ética em IA.');
  });
});
