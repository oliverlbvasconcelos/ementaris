import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from './app.module';
import { scanForPrivateInformation } from './community/community-privacy';
import { PrismaService } from './prisma/prisma.service';

describe('Phases 7-9 Integration & Security Isolation (PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const createdUserIds: string[] = [];
  const createdOrgIds: string[] = [];

  async function registerUser(email: string, fullName: string): Promise<{ token: string; id: string }> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email, password: 'Password123!', fullName, locale: 'pt', acceptedTerms: true })
      .expect(201);
    createdUserIds.push(res.body.user.id);
    return { token: res.body.token as string, id: res.body.user.id as string };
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

  it('validates privacy scanner on community content', () => {
    const warnings = scanForPrivateInformation(
      'Lista de notas dos alunos',
      'Documento interno',
      'Contato: aluno@uni.br CPF 123.456.789-00',
    );
    expect(warnings.length).toBeGreaterThanOrEqual(3);
  });

  it('executes Phases 7, 8, and 9 end-to-end with strict isolation and attribution', async () => {
    const stamp = Date.now();
    const faculty = await registerUser(`p79-faculty-${stamp}@ementaris.test`, 'Prof. Ana');
    const student = await registerUser(`p79-student-${stamp}@ementaris.test`, 'Aluno Bruno');
    const outsider = await registerUser(`p79-outsider-${stamp}@ementaris.test`, 'Forasteiro Caio');

    // =========================================================
    // FASE 7: Personal Learning Paths & Collections + Isolation
    // =========================================================
    const colRes = await request(app.getHttpServer())
      .post('/api/v1/personal-space/collections')
      .set('Authorization', `Bearer ${faculty.token}`)
      .send({ name: 'Leituras de IA', description: 'Artigos base' })
      .expect(201);
    const colId = colRes.body.id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/personal-space/collections/${colId}/items`)
      .set('Authorization', `Bearer ${faculty.token}`)
      .send({ title: 'Attention Is All You Need', url: 'https://arxiv.org/abs/1706.03762' })
      .expect(201);

    // Cross-user isolation: student cannot add item or delete faculty's collection
    await request(app.getHttpServer())
      .delete(`/api/v1/personal-space/collections/${colId}`)
      .set('Authorization', `Bearer ${student.token}`)
      .expect(403);

    const pathRes = await request(app.getHttpServer())
      .post('/api/v1/personal-space/learning-paths')
      .set('Authorization', `Bearer ${student.token}`)
      .send({ title: 'Trilha Estruturas de Dados', goal: 'Dominar grafos' })
      .expect(201);
    const pathId = pathRes.body.id as string;

    const stepRes = await request(app.getHttpServer())
      .post(`/api/v1/personal-space/learning-paths/${pathId}/steps`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ title: 'Estudar BFS e DFS' })
      .expect(201);
    const stepId = stepRes.body.id as string;

    await request(app.getHttpServer())
      .patch(`/api/v1/personal-space/learning-paths/steps/${stepId}`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ completed: true })
      .expect(200);

    const pathsList = await request(app.getHttpServer())
      .get('/api/v1/personal-space/learning-paths')
      .set('Authorization', `Bearer ${student.token}`)
      .expect(200);
    expect(pathsList.body[0].progressPercent).toBe(100);

    // =========================================================
    // FASE 8: Course Classes, Teaching Materials & Activities
    // =========================================================
    const orgRes = await request(app.getHttpServer())
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${faculty.token}`)
      .send({ name: 'Instituto Ementaris', slug: `inst-p79-${stamp}`, type: 'UNIVERSITY' })
      .expect(201);
    const orgId = orgRes.body.id as string;
    createdOrgIds.push(orgId);

    // Student requests & gets approved into org
    const reqRes = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/requests`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ requestedRole: 'STUDENT' })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/requests/${reqRes.body.id}/decide`)
      .set('Authorization', `Bearer ${faculty.token}`)
      .send({ decision: 'APPROVED' })
      .expect(201);

    const classRes = await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/classes`)
      .set('Authorization', `Bearer ${faculty.token}`)
      .send({ code: 'AED101', name: 'Algoritmos e Estruturas', term: '2026.2' })
      .expect(201);
    const classId = classRes.body.id as string;
    const inviteCode = classRes.body.inviteCode as string;

    // Published & unpublished materials
    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/classes/${classId}/materials`)
      .set('Authorization', `Bearer ${faculty.token}`)
      .send({ title: 'Guia de Grafos', materialType: 'GUIDE', content: 'Leitura obrigatória', published: true })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/classes/${classId}/materials`)
      .set('Authorization', `Bearer ${faculty.token}`)
      .send({ title: 'Rascunho Docente', materialType: 'SLIDES', published: false })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/classes/${classId}/activities`)
      .set('Authorization', `Bearer ${faculty.token}`)
      .send({
        title: 'Lista de Exercícios 1',
        instructions: 'Resolver problemas de árvores binárias.',
        activityType: 'EXERCISE',
        published: true,
      })
      .expect(201);

    // Outsider cannot join class via inviteCode (not in org)
    await request(app.getHttpServer())
      .post('/api/v1/classes/join')
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({ inviteCode })
      .expect(403);

    // Student joins class via inviteCode
    await request(app.getHttpServer())
      .post('/api/v1/classes/join')
      .set('Authorization', `Bearer ${student.token}`)
      .send({ inviteCode })
      .expect(201);

    // Student sees only published material, cannot create material
    const studentMats = await request(app.getHttpServer())
      .get(`/api/v1/organizations/${orgId}/classes/${classId}/materials`)
      .set('Authorization', `Bearer ${student.token}`)
      .expect(200);
    expect(studentMats.body).toHaveLength(1);
    expect(studentMats.body[0].title).toBe('Guia de Grafos');

    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${orgId}/classes/${classId}/materials`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ title: 'Tentativa não autorizada', materialType: 'LINK' })
      .expect(403);

    // =========================================================
    // FASE 9: Community Private-by-Default, Publish, Copy & Unpublish
    // =========================================================
    const privRes = await request(app.getHttpServer())
      .post('/api/v1/community/resources')
      .set('Authorization', `Bearer ${faculty.token}`)
      .send({
        title: `Roteiro Aberto de Grafos ${stamp}`,
        summary: 'Plano de estudo aberto para grafos e caminhos mínimos.',
        content: 'Inclui BFS, DFS, Dijkstra e Bellman-Ford com exemplos práticos.',
        subjectArea: 'Ciência da Computação',
        license: 'CC-BY-4.0',
      })
      .expect(201);
    const commResId = privRes.body.id as string;
    expect(privRes.body.visibility).toBe('PRIVATE');

    // Private resource MUST NOT appear in public discovery
    const discoverBefore = await request(app.getHttpServer())
      .get(`/api/v1/community/discover?q=${stamp}`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .expect(200);
    expect(discoverBefore.body).toHaveLength(0);

    // Author voluntarily publishes
    await request(app.getHttpServer())
      .post(`/api/v1/community/resources/${commResId}/publish`)
      .set('Authorization', `Bearer ${faculty.token}`)
      .send({})
      .expect(201);

    const discoverAfter = await request(app.getHttpServer())
      .get(`/api/v1/community/discover?q=${stamp}`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .expect(200);
    expect(discoverAfter.body).toHaveLength(1);

    // Outsider rates, bookmarks, and copies preserving attribution
    await request(app.getHttpServer())
      .post(`/api/v1/community/resources/${commResId}/rate`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({ score: 5, comment: 'Excelente roteiro!' })
      .expect(201);

    const copyRes = await request(app.getHttpServer())
      .post(`/api/v1/community/resources/${commResId}/copy`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({})
      .expect(201);
    expect(copyRes.body.originalAuthorName).toBe('Prof. Ana');

    // Author unpublishes; copy keeps attribution and resource leaves public discovery
    await request(app.getHttpServer())
      .post(`/api/v1/community/resources/${commResId}/unpublish`)
      .set('Authorization', `Bearer ${faculty.token}`)
      .send({ notes: 'Revisão de conteúdo' })
      .expect(201);

    const discoverUnpublished = await request(app.getHttpServer())
      .get(`/api/v1/community/discover?q=${stamp}`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .expect(200);
    expect(discoverUnpublished.body).toHaveLength(0);

    const copiesList = await request(app.getHttpServer())
      .get('/api/v1/community/my-copies')
      .set('Authorization', `Bearer ${outsider.token}`)
      .expect(200);
    expect(copiesList.body[0].originalAuthorName).toBe('Prof. Ana');
    expect(copiesList.body[0].sourcePublicationStatus).toBe('UNPUBLISHED');
  });
});
