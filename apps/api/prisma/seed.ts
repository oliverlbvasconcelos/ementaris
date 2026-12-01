import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/common/crypto.util';
import { DEFAULT_KNOWLEDGE_AREAS, DEFAULT_MRAC_WEIGHTS } from '../src/editorial/editorial.service';
import { BUILT_IN_SOURCES } from '../src/sources/source-catalog.seed';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding Plataforma Ementaris...');

  // 1. 5 Áreas do Conhecimento padrão
  for (const area of DEFAULT_KNOWLEDGE_AREAS) {
    await prisma.knowledgeArea.upsert({
      where: { slug: area.slug },
      update: { name: area.name, description: area.description, color: area.color, isActive: true },
      create: { ...area, isDefault: true, isActive: true },
    });
  }

  // 2. Fontes Verificadas (SciELO, BDTD/IBICT, Oasisbr, OpenAlex, Crossref, DOAJ, arXiv, PubMed, LexML, dados.gov.br...)
  for (const src of BUILT_IN_SOURCES) {
    await prisma.source.upsert({
      where: { slug: src.slug },
      update: {},
      create: { ...src, isBuiltIn: true },
    });
  }

  // 3. Contas de teste para os 6 perfis autenticados (7º perfil = Visitante sem login)
  const passwordHash = hashPassword('Ementaris2026!');

  const upsertUser = async (data: {
    email: string;
    fullName: string;
    perspective: 'SELF_LEARNER' | 'STUDENT' | 'FACULTY' | 'ADMIN' | 'COLLABORATOR' | 'HUB_ADMIN';
    isHubAdmin?: boolean;
    cloudPlanActive?: boolean;
    collaboratorStatus?: 'NONE' | 'PENDING' | 'APPROVED';
    collaboratorAreas?: string[];
    lattesUrl?: string;
    githubUrl?: string;
    linkedinUrl?: string;
  }) => {
    const existing = await prisma.user.findUnique({ where: { email: data.email } });
    if (existing) {
      return prisma.user.update({
        where: { id: existing.id },
        data: {
          fullName: data.fullName,
          isHubAdmin: data.isHubAdmin ?? false,
          cloudPlanActive: data.cloudPlanActive ?? false,
          collaboratorStatus: data.collaboratorStatus ?? 'NONE',
          collaboratorAreas: data.collaboratorAreas ?? [],
          lattesUrl: data.lattesUrl ?? null,
          githubUrl: data.githubUrl ?? null,
          linkedinUrl: data.linkedinUrl ?? null,
        },
      });
    }

    return prisma.user.create({
      data: {
        email: data.email,
        passwordHash,
        fullName: data.fullName,
        locale: 'pt',
        emailVerifiedAt: new Date(),
        isHubAdmin: data.isHubAdmin ?? false,
        cloudPlanActive: data.cloudPlanActive ?? false,
        collaboratorStatus: data.collaboratorStatus ?? 'NONE',
        collaboratorAreas: data.collaboratorAreas ?? [],
        lattesUrl: data.lattesUrl ?? null,
        githubUrl: data.githubUrl ?? null,
        linkedinUrl: data.linkedinUrl ?? null,
        profile: {
          create: {
            perspective: data.perspective,
            interests: ['direito', 'tecnologia-da-informacao'],
            onboardingCompleted: true,
          },
        },
        personalSpace: {
          create: { name: 'Espaço Pessoal' },
        },
      },
    });
  };

  const hubAdmin = await upsertUser({
    email: 'hubadmin@ementaris.org',
    fullName: 'Marina Vasconcelos (Admin Hub)',
    perspective: 'HUB_ADMIN',
    isHubAdmin: true,
    cloudPlanActive: true,
    collaboratorStatus: 'APPROVED',
    collaboratorAreas: DEFAULT_KNOWLEDGE_AREAS.map((a) => a.slug),
    githubUrl: 'https://github.com/ementaris',
  });

  const univAdmin = await upsertUser({
    email: 'admin.univ@ufb.edu.br',
    fullName: 'Prof. Dr. Carlos Mendes (Admin UFB)',
    perspective: 'ADMIN',
    cloudPlanActive: true,
  });

  const curator = await upsertUser({
    email: 'curadora@ementaris.org',
    fullName: 'Dra. Beatriz Nogueira (Curadora)',
    perspective: 'COLLABORATOR',
    collaboratorStatus: 'APPROVED',
    collaboratorAreas: ['direito', 'tecnologia-da-informacao', 'medicina', 'administracao', 'jornalismo'],
    lattesUrl: 'http://lattes.cnpq.br/1234567890123456',
    githubUrl: 'https://github.com/beatriz-curadora',
    linkedinUrl: 'https://linkedin.com/in/beatriz-nogueira',
  });

  const faculty = await upsertUser({
    email: 'docente@ufb.edu.br',
    fullName: 'Prof. Ricardo Almeida (Docente)',
    perspective: 'FACULTY',
  });

  const student = await upsertUser({
    email: 'estudante@ufb.edu.br',
    fullName: 'Lucas Ferreira (Estudante)',
    perspective: 'STUDENT',
  });

  const selfLearner = await upsertUser({
    email: 'autodidata@ementaris.org',
    fullName: 'Ana Clara Souza (Autodidata)',
    perspective: 'SELF_LEARNER',
    cloudPlanActive: true,
  });

  // 4. Universidade, Curso, PPC, Componente e Turma Aberta
  const org = await prisma.organization.upsert({
    where: { slug: 'ufb-universidade-federal-brasil' },
    update: {},
    create: {
      name: 'Universidade Federal do Brasil (UFB)',
      slug: 'ufb-universidade-federal-brasil',
      type: 'UNIVERSITY',
      description: 'Instituição pública de ensino superior com PPCs abertos e atualização curricular auditável.',
      createdById: univAdmin.id,
      mracCriteria: DEFAULT_MRAC_WEIGHTS,
    },
  });

  for (const [userId, role] of [
    [univAdmin.id, 'ADMIN'],
    [faculty.id, 'FACULTY'],
    [student.id, 'STUDENT'],
    [curator.id, 'CURATOR'],
  ] as const) {
    await prisma.organizationMembership.upsert({
      where: { organizationId_userId: { organizationId: org.id, userId } },
      update: { role, status: 'ACTIVE' },
      create: { organizationId: org.id, userId, role, status: 'ACTIVE' },
    });
  }

  const program = await prisma.academicProgram.upsert({
    where: { organizationId_code: { organizationId: org.id, code: 'DIR-BACH' } },
    update: {},
    create: {
      organizationId: org.id,
      code: 'DIR-BACH',
      name: 'Bacharelado em Direito',
      degreeLevel: 'Graduação',
      description: 'Curso de Direito com foco em governança pública, legislação digital e pesquisa empírica.',
    },
  });

  const curriculum = await prisma.curriculumVersion.upsert({
    where: { programId_versionCode: { programId: program.id, versionCode: 'PPC-2026.1' } },
    update: {},
    create: {
      programId: program.id,
      organizationId: org.id,
      versionCode: 'PPC-2026.1',
      title: 'Projeto Pedagógico de Direito 2026',
      effectiveYear: 2026,
      status: 'ACTIVE',
    },
  });

  const component = await prisma.curriculumComponent.upsert({
    where: { curriculumVersionId_code: { curriculumVersionId: curriculum.id, code: 'DIR301' } },
    update: {},
    create: {
      curriculumVersionId: curriculum.id,
      organizationId: org.id,
      code: 'DIR301',
      name: 'Direito Administrativo e Licitações',
      semester: 5,
      workloadHours: 60,
      credits: 4,
      syllabus: 'Regime jurídico administrativo, Lei 14.133/2021, governança de contratações e controle externo.',
    },
  });

  const courseClass = await prisma.courseClass.upsert({
    where: { inviteCode: 'UFB-DIR-2026' },
    update: {},
    create: {
      organizationId: org.id,
      componentId: component.id,
      createdById: faculty.id,
      code: 'DIR301-A',
      name: 'Direito Administrativo — Turma A',
      term: '2026.2',
      description: 'Turma aberta com debate semanal de Unidades de Estudo verificadas.',
      inviteCode: 'UFB-DIR-2026',
      isPublic: true,
    },
  });

  await prisma.classMembership.upsert({
    where: { classId_userId: { classId: courseClass.id, userId: faculty.id } },
    update: {},
    create: { classId: courseClass.id, userId: faculty.id, role: 'TEACHER' },
  });
  await prisma.classMembership.upsert({
    where: { classId_userId: { classId: courseClass.id, userId: student.id } },
    update: {},
    create: { classId: courseClass.id, userId: student.id, role: 'STUDENT' },
  });

  // 5. Motores Editoriais (Comunidade homologada + Institucional)
  const communityEngine = await prisma.editorialEngine.upsert({
    where: { slug: 'radar-juridico-lexml' },
    update: {},
    create: {
      slug: 'radar-juridico-lexml',
      name: 'Radar Jurídico & Contratações Públicas',
      description: 'Cruza LexML, SciELO e dados.gov.br para gerar Unidades de Estudo sobre normas administrativas brasileiras.',
      areaSlug: 'direito',
      ownerUserId: curator.id,
      sourceSlugs: ['lexml', 'scielo', 'dados-gov-br'],
      promptTemplate: 'Extraia fatos normativos verificáveis com citação direta da norma e separe interpretações doutrinárias de incertezas jurisprudenciais.',
      promptVersion: 'mrac-prompt@1.4.0',
      modelName: 'editorial-engine-v2',
      mracWeights: DEFAULT_MRAC_WEIGHTS,
      rules: { requirePrimaryLawCitation: true, minMracScore: 0.8 },
      visibility: 'COMMUNITY_APPROVED',
      institutionApproved: true,
      tokensUsed: 4350,
    },
  });

  const tiEngine = await prisma.editorialEngine.upsert({
    where: { slug: 'monitor-ia-sistemas-abertos' },
    update: {},
    create: {
      slug: 'monitor-ia-sistemas-abertos',
      name: 'Monitor de IA & Engenharia de Software',
      description: 'Acompanha arXiv, OpenAlex e DOAJ para atualização de ementas em Computação e Governança de IA.',
      areaSlug: 'tecnologia-da-informacao',
      ownerUserId: hubAdmin.id,
      sourceSlugs: ['arxiv', 'openalex', 'doaj'],
      promptTemplate: 'Sintetize achados empíricos recentes com separação estrita entre benchmarks verificados e projeções.',
      promptVersion: 'mrac-prompt@1.4.0',
      modelName: 'editorial-engine-v2',
      mracWeights: DEFAULT_MRAC_WEIGHTS,
      rules: { peerReviewedPreferred: true },
      visibility: 'COMMUNITY_APPROVED',
      institutionApproved: true,
      tokensUsed: 2900,
    },
  });

  // 6. Unidades de Estudo Aprovadas (Feed Editorial)
  const unit1 = await prisma.studyUnit.upsert({
    where: { code: 'EU-2026-0418' },
    update: {},
    create: {
      code: 'EU-2026-0418',
      title: 'Governança de Contratações Públicas na Lei nº 14.133/2021 e Transparência no PNCP',
      subtitle: 'Atualização curricular obrigatória para Direito Administrativo',
      coverImageUrl: 'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?auto=format&fit=crop&w=1400&q=85',
      summary: 'A Nova Lei de Licitações institui o Portal Nacional de Contratações Públicas (PNCP) como repositório central obrigatório e reforça o planejamento prévio via Estudo Técnico Preliminar (ETP).',
      argumentation: 'A substituição definitiva da Lei nº 8.666/1993 exige revisão imediata das ementas de Direito Administrativo. O foco desloca-se do controle meramente formal para a governança de resultados, gestão de riscos e transparência ativa de dados abertos no PNCP.',
      areaSlug: 'direito',
      organizationId: org.id,
      programId: program.id,
      componentId: component.id,
      engineId: communityEngine.id,
      authorUserId: curator.id,
      status: 'APPROVED_PUBLISHED',
      verifiedFacts: [
        {
          statement: 'A Lei nº 14.133/2021 criou o Portal Nacional de Contratações Públicas (PNCP) no art. 174 como sítio eletrônico oficial destinado à divulgação centralizada de atos licitatórios.',
          sourceTitle: 'LexML Brasil — Lei nº 14.133/2021',
          sourceUrl: 'https://www.lexml.gov.br',
          citationExcerpt: 'Art. 174. É criado o Portal Nacional de Contratações Públicas (PNCP), sítio eletrônico oficial destinado à divulgação centralizada e obrigatória dos atos exigidos por esta Lei.',
          verified: true,
        },
      ],
      interpretations: [
        {
          claim: 'A exigência de Estudo Técnico Preliminar aproxima o Direito Administrativo da análise econômica e da gestão de projetos.',
          rationale: 'Doutrina administrativa recente aponta redução de aditivos contratuais quando a fase preparatória é auditada.',
        },
      ],
      uncertainties: [
        {
          point: 'Capacidade técnica de municípios de pequeno porte na adoção integral do PNCP',
          note: 'Ainda há assimetria de infraestrutura digital entre entes federativos, com prazos diferenciados de adaptação.',
        },
      ],
      citedSources: [
        {
          title: 'Lei nº 14.133, de 1º de abril de 2021 — Lei de Licitações e Contratos Administrativos',
          url: 'https://www.lexml.gov.br',
          excerpt: 'Texto integral consolidado e normas regulamentares do PNCP.',
          sourceSlug: 'lexml',
        },
        {
          title: 'Transparência e Dados Abertos nas Compras Públicas Brasileiras (SciELO)',
          url: 'https://scielo.org',
          excerpt: 'Estudo empírico sobre impacto da publicação em formato aberto no controle social.',
          sourceSlug: 'scielo',
        },
      ],
      practicalActivity: 'Consulte uma contratação real no PNCP ou dados.gov.br, identifique o Estudo Técnico Preliminar e elabore um parecer crítico de 1 página avaliando aderência ao art. 18 da Lei 14.133/2021.',
      mracScore: 0.91,
      mracBreakdown: {
        relevance: 0.94,
        recency: 0.9,
        sourceAuthority: 0.95,
        curriculumFit: 0.92,
        epistemicClarity: 0.89,
        practicalApplicability: 0.86,
      },
      linkType: 'explicita',
      promptVersion: 'mrac-prompt@1.4.0',
      modelUsed: 'editorial-engine-v2',
      tokensConsumed: 1450,
      curatedById: curator.id,
      curatedAt: new Date(),
      publishedAt: new Date(),
      curationChecklist: {
        sourceExists: true,
        metadataChecked: true,
        excerptSupportsClaim: true,
        curriculumAdherence: true,
      },
      curationDecisionNote: 'Fontes primárias conferidas no LexML e SciELO; aderência total ao componente DIR301.',
      creditMinutesAwarded: 30,
    },
  });

  await prisma.studyUnit.upsert({
    where: { code: 'EU-2026-0419' },
    update: {},
    create: {
      code: 'EU-2026-0419',
      title: 'Avaliação de Alucinações e Grounding em Sistemas de IA Generativa na Educação',
      subtitle: 'Evidências recentes sobre Retrieval-Augmented Generation (RAG) auditável',
      coverImageUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1400&q=85',
      summary: 'Pesquisas recentes em OpenAlex e arXiv demonstram que arquiteturas RAG com citação explícita de trechos reduzem drasticamente erros factuais, mas não eliminam a necessidade de revisão humana.',
      argumentation: 'Para cursos de TI & Computação, ensinar LLMs sem abordar verificação epistêmica, rastreabilidade de fontes e Human-in-the-Loop cria lacuna crítica de engenharia responsável.',
      areaSlug: 'tecnologia-da-informacao',
      engineId: tiEngine.id,
      authorUserId: hubAdmin.id,
      status: 'APPROVED_PUBLISHED',
      verifiedFacts: [
        {
          statement: 'Sistemas baseados em recuperação documental com citação obrigatória de trechos apresentam maior auditabilidade em benchmarks acadêmicos abertos.',
          sourceTitle: 'OpenAlex Works API',
          sourceUrl: 'https://openalex.org',
          citationExcerpt: 'Grounded generation paired with explicit citation verification measurably lowers unsupported claims.',
          verified: true,
        },
      ],
      interpretations: [
        {
          claim: 'Checklists humanos estruturados devem compor o pipeline padrão de sistemas de IA educacionais.',
          rationale: 'Combina escala de síntese automatizada com responsabilidade acadêmica verificável.',
        },
      ],
      uncertainties: [
        {
          point: 'Variabilidade entre modelos open-weights e proprietários em língua portuguesa',
          note: 'Benchmarks em português jurídico e biomédico ainda são menos numerosos que em inglês.',
        },
      ],
      citedSources: [
        {
          title: 'OpenAlex — Retrieval-Augmented Generation in Educational Contexts',
          url: 'https://openalex.org',
          excerpt: 'Revisão sistemática de arquiteturas RAG com verificação de citações.',
          sourceSlug: 'openalex',
        },
      ],
      practicalActivity: 'Implemente um avaliador simples que compara afirmações geradas com os trechos citados de 3 artigos do arXiv.',
      mracScore: 0.89,
      mracBreakdown: {
        relevance: 0.91,
        recency: 0.92,
        sourceAuthority: 0.88,
        curriculumFit: 0.87,
        epistemicClarity: 0.9,
        practicalApplicability: 0.86,
      },
      linkType: 'explicita',
      promptVersion: 'mrac-prompt@1.4.0',
      modelUsed: 'editorial-engine-v2',
      tokensConsumed: 1520,
      curatedById: curator.id,
      curatedAt: new Date(),
      publishedAt: new Date(),
      curationChecklist: {
        sourceExists: true,
        metadataChecked: true,
        excerptSupportsClaim: true,
        curriculumAdherence: true,
      },
      creditMinutesAwarded: 30,
    },
  });

  // 7. Rascunho Pendente na Fila Aberta (/rascunhos)
  await prisma.studyUnit.upsert({
    where: { code: 'EU-2026-0501' },
    update: {},
    create: {
      code: 'EU-2026-0501',
      title: 'Diretrizes Clínicas Abertas e Medicina Baseada em Evidências na Atenção Primária',
      subtitle: 'Rascunho gerado pelo Motor Editorial — aguardando revisão humana',
      coverImageUrl: 'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=1400&q=85',
      summary: 'Síntese preliminar sobre uso de revisões sistemáticas indexadas no PubMed e SciELO para atualização de protocolos clínicos na graduação em Medicina.',
      argumentation: 'A integração de protocolos atualizados do SUS com evidências internacionais requer validação cuidadosa de aplicabilidade epidemiológica local antes da adoção em sala.',
      areaSlug: 'medicina',
      engineId: tiEngine.id,
      authorUserId: selfLearner.id,
      status: 'DRAFT_PENDING_CURATION',
      verifiedFacts: [
        {
          statement: 'PubMed/NCBI e SciELO disponibilizam metadados abertos de ensaios clínicos e revisões sistemáticas relevantes para saúde coletiva.',
          sourceTitle: 'PubMed / NCBI',
          sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov',
          citationExcerpt: 'Indexação diária de literatura biomédica revisada por pares.',
          verified: true,
        },
      ],
      interpretations: [
        {
          claim: 'A leitura crítica de evidências deve ser introduzida desde os semestres iniciais.',
          rationale: 'Fortalece autonomia clínica e reduz dependência de materiais desatualizados.',
        },
      ],
      uncertainties: [
        {
          point: 'Aguardando verificação humana dos descritores DeCS/MeSH e protocolos vigentes do Ministério da Saúde',
          note: 'Rascunho automático pendente de curadoria.',
        },
      ],
      citedSources: [
        {
          title: 'PubMed / NCBI — Evidence-Based Primary Care Guidelines',
          url: 'https://pubmed.ncbi.nlm.nih.gov',
          excerpt: 'Revisão de diretrizes clínicas de atenção primária.',
          sourceSlug: 'pubmed-ncbi',
        },
      ],
      mracScore: 0.85,
      mracBreakdown: {
        relevance: 0.88,
        recency: 0.84,
        sourceAuthority: 0.9,
        curriculumFit: 0.82,
        epistemicClarity: 0.85,
        practicalApplicability: 0.81,
      },
      linkType: 'explicita',
      promptVersion: 'mrac-prompt@1.4.0',
      modelUsed: 'editorial-engine-v2',
      tokensConsumed: 1380,
    },
  });

  // Compartilhar Unidade 1 na turma DIR301-A + 1 Estrela + Log de Auditoria
  await prisma.classStudyUnit.upsert({
    where: { classId_unitId: { classId: courseClass.id, unitId: unit1.id } },
    update: {},
    create: {
      classId: courseClass.id,
      unitId: unit1.id,
      sharedByUserId: faculty.id,
      note: 'Leitura obrigatória para o seminário da Semana 4 sobre transparência no PNCP.',
    },
  });

  await prisma.studyUnitStar.upsert({
    where: { unitId_userId: { unitId: unit1.id, userId: student.id } },
    update: {},
    create: { unitId: unit1.id, userId: student.id },
  });

  await prisma.auditLog.create({
    data: {
      actorUserId: curator.id,
      organizationId: org.id,
      action: 'editorial.unit.approved_published',
      targetType: 'StudyUnit',
      targetId: unit1.id,
      metadata: {
        unit_code: unit1.code,
        mrac_score: unit1.mracScore,
        prompt_version: unit1.promptVersion,
        model_used: unit1.modelUsed,
        human_review: {
          decision: 'APPROVED',
          reviewer_name: curator.fullName,
          complementary_credit_minutes: 30,
        },
      },
    },
  });

  console.log('✅ Seed concluído com sucesso! Contas de teste (senha: Ementaris2026!):');
  console.log('   - hubadmin@ementaris.org (Admin do Hub Central)');
  console.log('   - admin.univ@ufb.edu.br (Admin de Universidade)');
  console.log('   - curadora@ementaris.org (Colaborador Voluntário aprovado)');
  console.log('   - docente@ufb.edu.br (Docente)');
  console.log('   - estudante@ufb.edu.br (Estudante)');
  console.log('   - autodidata@ementaris.org (Autodidata)');
}

main()
  .catch((err) => {
    console.error('❌ Erro no seed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
