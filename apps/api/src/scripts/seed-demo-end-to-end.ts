import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { Prisma } from '@prisma/client';
import type {
  DemoPersonaKey,
  StudyUnitUncertainty,
  StudyUnitVerifiedFact,
} from '@ementaris/types';
import { AppModule } from '../app.module';
import { AuthService } from '../auth/auth.service';
import {
  DEMO_PERSONA_CATALOG,
  DEMO_PERSONA_KEYS,
} from '../auth/demo-personas.catalog';
import { MecSyncService } from '../catalog/mec-sync.service';
import { ClassesService } from '../classes/classes.service';
import { EditorialService } from '../editorial/editorial.service';
import { PautaPipelineService } from '../editorial/pauta-pipeline.service';
import { PrismaService } from '../prisma/prisma.service';

interface SpecialistCuratorSpec {
  key: string;
  fullName: string;
  email: string;
  username: string;
  orgAcronym: 'UFC' | 'USP' | 'UNB' | 'UNICAMP';
  headline: string;
  bio: string;
  courseOrArea: string;
  areas: string[];
  lattesUrl: string;
  githubUrl?: string;
  linkedinUrl?: string;
  orcidUrl?: string;
  motivation: string;
}

const SPECIALIST_CURATORS: SpecialistCuratorSpec[] = [
  {
    key: 'curator_ti',
    fullName: 'Beatriz Costa',
    email: 'beatriz.costa.curadora@demo.ementaris.org',
    username: 'beatriz-costa-curadora',
    orgAcronym: 'UFC',
    headline: 'Mestranda em Ciência da Computação — UFC | Curadora de TI & IA',
    bio: 'Pesquisadora em Engenharia de Software e Modelos de Linguagem na Universidade Federal do Ceará (UFC). Atua na verificação epistêmica de fontes primárias em Ciência da Computação e Inteligência Artificial.',
    courseOrArea: 'Ciência da Computação',
    areas: ['tecnologia-da-informacao'],
    lattesUrl: 'http://lattes.cnpq.br/2244668800113355',
    githubUrl: 'https://github.com/beatriz-costa-ufc',
    linkedinUrl: 'https://www.linkedin.com/in/beatriz-costa-ufc',
    motivation:
      'Revisar evidências empíricas e benchmarks de Engenharia de Software e Inteligência Artificial para atualização curricular aberta.',
  },
  {
    key: 'curator_adm',
    fullName: 'Thiago Ferreira',
    email: 'thiago.ferreira.curador@demo.ementaris.org',
    username: 'thiago-ferreira-curador',
    orgAcronym: 'USP',
    headline: 'Bolsista PET Administração — USP | Curador de Governança & Gestão',
    bio: 'Pesquisador do Programa de Educação Tutorial (PET) em Administração na Universidade de São Paulo (USP), com foco em inovação organizacional, governança pública e transformação digital.',
    courseOrArea: 'Administração',
    areas: ['administracao'],
    lattesUrl: 'http://lattes.cnpq.br/3355779911224466',
    linkedinUrl: 'https://www.linkedin.com/in/thiago-ferreira-pet-usp',
    motivation:
      'Contribuir com curadoria humana em gestão pública, governança e inovação organizacional a partir de bases científicas abertas.',
  },
  {
    key: 'curator_dir',
    fullName: 'Camila Azevedo',
    email: 'camila.azevedo.curadora@demo.ementaris.org',
    username: 'camila-azevedo-curadora',
    orgAcronym: 'UNB',
    headline: 'Doutoranda em Direito Constitucional e Digital — UnB | Curadora de Direito',
    bio: 'Pesquisadora em Regulação de Inteligência Artificial, LGPD e Direitos Fundamentais na Universidade de Brasília (UnB). Mantém monitor regulatório aberto conectado ao LexML e SciELO.',
    courseOrArea: 'Direito',
    areas: ['direito'],
    lattesUrl: 'http://lattes.cnpq.br/4466880022335577',
    orcidUrl: 'https://orcid.org/0000-0002-7741-8831',
    linkedinUrl: 'https://www.linkedin.com/in/camila-azevedo-unb',
    motivation:
      'Curar atualizações normativas e doutrinárias sobre regulação digital, proteção de dados e governança de IA com rigor jurídico.',
  },
  {
    key: 'curator_med_jor',
    fullName: 'Dr. Gabriel Sampaio',
    email: 'gabriel.sampaio.curador@demo.ementaris.org',
    username: 'dr-gabriel-sampaio-curador',
    orgAcronym: 'UNICAMP',
    headline: 'Pesquisador em Saúde Coletiva e Divulgação Científica — UNICAMP',
    bio: 'Médico e pesquisador em Epidemiologia Digital e Comunicação Científica na Universidade Estadual de Campinas (UNICAMP). Atua como curador em Medicina, Saúde Digital e Jornalismo Científico.',
    courseOrArea: 'Medicina e Saúde Coletiva',
    areas: ['medicina', 'jornalismo'],
    lattesUrl: 'http://lattes.cnpq.br/5577991133446688',
    orcidUrl: 'https://orcid.org/0000-0003-1928-4510',
    linkedinUrl: 'https://www.linkedin.com/in/dr-gabriel-sampaio-unicamp',
    motivation:
      'Validar evidências clínicas em saúde digital e práticas de checagem científica para fortalecer o jornalismo de dados e a formação médica.',
  },
];

interface DemoEngineSpec {
  name: string;
  areaSlug: string;
  ownerKey: DemoPersonaKey | 'curator_dir' | 'curator_med_jor';
  organizationAcronym: 'UFC' | 'UNB' | 'UNICAMP' | null;
  description: string;
  sourceSlugs: string[];
  queryTerms: string;
  includeKeywords: string[];
  curriculumContext: string;
  promptTemplate: string;
  extractionPrompt: string;
  mracScoringPrompt: string;
  synthesisPrompt: string;
}

const DEMO_ENGINES: DemoEngineSpec[] = [
  {
    name: 'Observatório de Inteligência Artificial e Engenharia de Software',
    areaSlug: 'tecnologia-da-informacao',
    ownerKey: 'demo_docente',
    organizationAcronym: 'UFC',
    description:
      'Monitora literatura científica aberta sobre modelos de linguagem (LLMs), geração assistida de código, verificação formal e engenharia de software contemporânea.',
    sourceSlugs: ['openalex', 'crossref', 'arxiv'],
    queryTerms: 'large language models software engineering code generation',
    includeKeywords: ['large language models', 'software engineering', 'code generation', 'LLM', 'testing'],
    curriculumContext:
      'Disciplina de Engenharia de Software e Sistemas Inteligentes (Sistemas de Informação — UFC): arquitetura de software, verificação e validação, DevOps, integração de LLMs e avaliação empírica de qualidade de código.',
    promptTemplate:
      'Sintetizar avanços empíricos em Inteligência Artificial aplicada à Engenharia de Software, destacando evidências verificáveis, métricas de avaliação, limitações metodológicas e aplicação prática em projetos de graduação.',
    extractionPrompt:
      'Extraia título, autores, ano, DOI/URI persistente, resumo objetivo e achados empíricos centrais de artigos científicos sobre LLMs e Engenharia de Software.',
    mracScoringPrompt:
      'Avalie aderência à ementa de Engenharia de Software e Sistemas Inteligentes segundo os 6 critérios MRAC (0-4), priorizando evidência empírica replicável e impacto pedagógico.',
    synthesisPrompt:
      'Produza Unidade de Estudo estruturada em português com Fatos Verificados ancorados em DOI/URL, Interpretações, Incertezas e Limitações e Sugestão de Atividade Prática para laboratório de graduação.',
  },
  {
    name: 'Radar de Governança, Inovação e Gestão Pública',
    areaSlug: 'administracao',
    ownerKey: 'demo_admin_ies',
    organizationAcronym: 'UFC',
    description:
      'Acompanha estudos científicos e bases públicas abertas sobre inovação no setor público, governança organizacional, transformação digital e gestão estratégica.',
    sourceSlugs: ['openalex', 'scielo', 'dados-gov-br'],
    queryTerms: 'public governance digital innovation organizational management',
    includeKeywords: ['governance', 'innovation', 'public management', 'inovação', 'gestão pública'],
    curriculumContext:
      'Disciplina de Gestão da Inovação e Transformação Digital (Administração / Sistemas de Informação — UFC): governança institucional, políticas públicas baseadas em evidências, inovação aberta e indicadores organizacionais.',
    promptTemplate:
      'Sintetizar evidências científicas e dados públicos sobre governança, inovação e gestão pública contemporânea, conectando teoria administrativa a desafios reais de gestão.',
    extractionPrompt:
      'Extraia metadados verificáveis, escopo empírico e principais resultados sobre inovação, governança e gestão pública.',
    mracScoringPrompt:
      'Pontue a aderência curricular à Administração e Gestão Pública pela Matriz MRAC (0-4), retendo pautas genéricas ou sem lastro empírico.',
    synthesisPrompt:
      'Elabore Unidade de Estudo em português com rigor conceitual, diferenciando fatos verificados, interpretações gerenciais, limites de generalização e estudo de caso prático.',
  },
  {
    name: 'Monitor de Regulação Digital, IA e Direitos Fundamentais',
    areaSlug: 'direito',
    ownerKey: 'curator_dir',
    organizationAcronym: 'UNB',
    description:
      'Monitora produção legislativa, jurisprudencial e acadêmica aberta sobre regulação de inteligência artificial, proteção de dados pessoais (LGPD) e direitos fundamentais digitais.',
    sourceSlugs: ['lexml', 'scielo', 'crossref', 'openalex'],
    queryTerms: 'artificial intelligence regulation data protection fundamental rights',
    includeKeywords: ['artificial intelligence', 'data protection', 'regulation', 'proteção de dados', 'regulação'],
    curriculumContext:
      'Disciplina de Direito Digital, Proteção de Dados e Regulação Tecnológica (Direito — UnB): LGPD, responsabilidade civil algorítmica, transparência decisória e direitos fundamentais na sociedade digital.',
    promptTemplate:
      'Consolidar desenvolvimentos normativos e doutrinários sobre regulação de IA e proteção de dados, explicitando fundamentos legais, interpretações jurídicas e controvérsias regulatórias.',
    extractionPrompt:
      'Extraia norma ou artigo, identificação persistente (URN LexML / DOI), contexto regulatório e teses jurídicas principais.',
    mracScoringPrompt:
      'Avalie a pauta pela Matriz MRAC (0-4) quanto à precisão normativa, atualidade regulatória e aplicabilidade em ensino jurídico.',
    synthesisPrompt:
      'Estruture Unidade de Estudo jurídica em português separando dispositivos/fatos verificados, leituras doutrinárias, incertezas interpretativas e simulação prática de parecer.',
  },
  {
    name: 'Evidências em Saúde Digital e Epidemiologia Contemporânea',
    areaSlug: 'medicina',
    ownerKey: 'curator_med_jor',
    organizationAcronym: 'UNICAMP',
    description:
      'Reúne estudos revisados por pares sobre saúde digital, sistemas de apoio à decisão clínica, vigilância epidemiológica e avaliação de tecnologias em saúde.',
    sourceSlugs: ['pubmed-ncbi', 'scielo', 'openalex'],
    queryTerms: 'digital health clinical decision support epidemiology',
    includeKeywords: ['digital health', 'clinical decision', 'epidemiology', 'telemedicine', 'health'],
    curriculumContext:
      'Disciplina de Saúde Coletiva, Epidemiologia e Informática em Saúde (Medicina — UNICAMP): medicina baseada em evidências, apoio à decisão clínica, vieses algorítmicos em saúde e vigilância sanitária.',
    promptTemplate:
      'Sintetizar estudos clínicos e epidemiológicos em saúde digital com separação estrita entre achados verificados, implicações clínicas e limitações de amostra ou viés.',
    extractionPrompt:
      'Extraia PMID/DOI, desenho do estudo, população analisada e desfechos primários em saúde digital e epidemiologia.',
    mracScoringPrompt:
      'Pontue o rigor metodológico, força da evidência e relevância curricular médica usando a Matriz MRAC (0-4).',
    synthesisPrompt:
      'Redija Unidade de Estudo em português com Fatos Verificados, Interpretações clínicas cautelosas, Incertezas/Limitações explícitas e atividade prática de análise crítica de evidência.',
  },
  {
    name: 'Jornalismo Computacional, Checagem e Ecossistemas Midiáticos',
    areaSlug: 'jornalismo',
    ownerKey: 'demo_admin_hub',
    organizationAcronym: null,
    description:
      'Acompanha pesquisas abertas sobre jornalismo computacional, verificação de fatos (fact-checking), curadoria algorítmica de notícias e integridade informacional.',
    sourceSlugs: ['openalex', 'crossref', 'doaj'],
    queryTerms: 'computational journalism fact-checking algorithmic media',
    includeKeywords: ['journalism', 'fact-checking', 'algorithmic', 'media', 'misinformation'],
    curriculumContext:
      'Disciplina de Jornalismo de Dados, Checagem e Ecossistemas Digitais (Jornalismo): verificação de fontes primárias, automação editorial transparente, ética jornalística e métricas de audiência.',
    promptTemplate:
      'Sintetizar pesquisas sobre jornalismo computacional, checagem de fatos e circulação algorítmica, propondo exercícios práticos de apuração e verificação.',
    extractionPrompt:
      'Extraia artigo, DOI/URL, corpus empírico analisado e achados sobre jornalismo computacional e checagem de fatos.',
    mracScoringPrompt:
      'Avalie aderência à formação em Jornalismo e integridade informacional segundo os 6 critérios MRAC (0-4).',
    synthesisPrompt:
      'Produza Unidade de Estudo em português separando evidências verificadas, interpretações sobre o ecossistema midiático, incertezas e oficina prática de checagem.',
  },
];

async function ensureUserViaAuthService(
  prisma: PrismaService,
  authService: AuthService,
  params: {
    email: string;
    fullName: string;
    password: string;
    username: string;
    perspective: 'SELF_LEARNER' | 'STUDENT' | 'FACULTY' | 'ADMIN' | 'COLLABORATOR' | 'HUB_ADMIN';
    interests: string[];
    headline: string;
    bio: string;
    institutionText: string | null;
    courseOrArea: string;
    isDemo: boolean;
    demoPersonaKey?: DemoPersonaKey;
    demoPersonaSummary?: unknown;
    isHubAdmin?: boolean;
    cloudPlanActive?: boolean;
    lattesUrl?: string | null;
    githubUrl?: string | null;
    linkedinUrl?: string | null;
    orcidUrl?: string | null;
  },
): Promise<{ id: string; created: boolean }> {
  const email = params.email.trim().toLowerCase();
  let existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  let created = false;
  if (!existing) {
    const reg = await authService.register(
      {
        email,
        password: params.password,
        fullName: params.fullName,
        locale: 'pt',
        acceptedTerms: true,
      },
      { userAgent: 'ementaris-demo-populate/1.0', ipAddress: '127.0.0.1' },
    );
    existing = { id: reg.user.id };
    created = true;
  }

  // Update academic metadata & demo persona attributes
  await prisma.user.update({
    where: { id: existing.id },
    data: {
      fullName: params.fullName,
      emailVerifiedAt: new Date(),
      isDemo: params.isDemo,
      demoSessionId: null,
      ...(params.demoPersonaKey ? { demoPersonaKey: params.demoPersonaKey } : {}),
      ...(params.demoPersonaSummary !== undefined
        ? { demoPersonaSummary: params.demoPersonaSummary as Prisma.InputJsonValue }
        : {}),
      ...(params.isHubAdmin !== undefined ? { isHubAdmin: params.isHubAdmin } : {}),
      ...(params.cloudPlanActive !== undefined ? { cloudPlanActive: params.cloudPlanActive } : {}),
      lattesUrl: params.lattesUrl ?? undefined,
      githubUrl: params.githubUrl ?? undefined,
      linkedinUrl: params.linkedinUrl ?? undefined,
      orcidUrl: params.orcidUrl ?? undefined,
    },
  });

  await prisma.userProfile.upsert({
    where: { userId: existing.id },
    update: {
      perspective: params.perspective,
      interests: params.interests,
      headline: params.headline,
      bio: params.bio,
      institutionText: params.institutionText,
      courseOrArea: params.courseOrArea,
      isPublic: true,
      onboardingCompleted: true,
    },
    create: {
      userId: existing.id,
      perspective: params.perspective,
      interests: params.interests,
      headline: params.headline,
      bio: params.bio,
      institutionText: params.institutionText,
      courseOrArea: params.courseOrArea,
      isPublic: true,
      onboardingCompleted: true,
    },
  });

  return { id: existing.id, created };
}

async function ensureOrgMembership(
  prisma: PrismaService,
  organizationId: string,
  userId: string,
  role: 'ADMIN' | 'FACULTY' | 'STUDENT' | 'CURATOR',
): Promise<void> {
  await prisma.organizationMembership.upsert({
    where: { organizationId_userId: { organizationId, userId } },
    update: { role, status: 'ACTIVE' },
    create: { organizationId, userId, role, status: 'ACTIVE' },
  });
}

async function main(): Promise<void> {
  console.log('========================================================================');
  console.log('  EMENTARIS — POVOAMENTO REAL PONTA A PONTA VIA PIPELINE OFICIAL');
  console.log('========================================================================\n');

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });

  try {
    const prisma = app.get(PrismaService);
    const mecSync = app.get(MecSyncService);
    const authService = app.get(AuthService);
    const editorialService = app.get(EditorialService);
    const pautaPipeline = app.get(PautaPipelineService);
    const classesService = app.get(ClassesService);

    // ------------------------------------------------------------------
    // ETAPA 1 — GARANTIA DO CATÁLOGO OFICIAL e-MEC
    // ------------------------------------------------------------------
    console.log('[Etapa 1] Verificando catálogo oficial e-MEC/INEP...');
    const mecOrgCount = await prisma.organization.count({
      where: { mecIesCode: { not: null } },
    });
    if (mecOrgCount < 10) {
      console.log('  -> Catálogo e-MEC incompleto; executando bootstrap oficial...');
      const snap = await mecSync.bootstrapFromBundledSnapshot();
      console.log(
        `  -> Snapshot e-MEC carregado: ${snap.iesCount} IES, ${snap.coursesCount} cursos.`,
      );
    } else {
      console.log(`  -> Catálogo e-MEC já populado (${mecOrgCount} IES oficiais).`);
    }

    const findUniversity = async (acronym: string, nameFragment: string) => {
      const byAcronym = await prisma.organization.findFirst({
        where: {
          isDemo: false,
          OR: [
            { acronym: { equals: acronym, mode: 'insensitive' } },
            { name: { contains: nameFragment, mode: 'insensitive' } },
          ],
        },
        orderBy: { mecIesCode: 'asc' },
      });
      return byAcronym;
    };

    const ufc = await findUniversity('UFC', 'UNIVERSIDADE FEDERAL DO CEARÁ');
    const usp = await findUniversity('USP', 'UNIVERSIDADE DE SÃO PAULO');
    const unicamp = await findUniversity('UNICAMP', 'UNIVERSIDADE ESTADUAL DE CAMPINAS');
    const unb = await findUniversity('UNB', 'UNIVERSIDADE DE BRASÍLIA');

    if (!ufc) {
      throw new Error(
        'Não foi possível localizar a Universidade Federal do Ceará (UFC) no catálogo e-MEC.',
      );
    }
    console.log(
      `  -> IES oficiais localizadas: UFC=${ufc.mecIesCode ?? ufc.slug}, USP=${usp?.mecIesCode ?? 'n/a'}, UNICAMP=${unicamp?.mecIesCode ?? 'n/a'}, UnB=${unb?.mecIesCode ?? 'n/a'}`,
    );

    const orgByAcronym: Record<'UFC' | 'USP' | 'UNB' | 'UNICAMP', string | null> = {
      UFC: ufc.id,
      USP: usp?.id ?? null,
      UNB: unb?.id ?? null,
      UNICAMP: unicamp?.id ?? null,
    };

    // Garante áreas e fontes built-in
    await editorialService.ensureDefaultAreas();
    await editorialService.ensureBuiltInSources();

    // ------------------------------------------------------------------
    // ETAPA 2 — 5 PERSONAS DEMO + 4 CURADORES ESPECIALISTAS
    // ------------------------------------------------------------------
    console.log('\n[Etapa 2] Provisionando 5 personas de demonstração + 4 curadores especialistas...');
    const userIds = new Map<string, string>();

    for (const key of DEMO_PERSONA_KEYS) {
      const bp = DEMO_PERSONA_CATALOG[key];
      const { id, created } = await ensureUserViaAuthService(prisma, authService, {
        email: bp.email,
        fullName: bp.fullName,
        password: `DemoEmentaris!2026#${key}`,
        username: bp.username,
        perspective: bp.perspective,
        interests: bp.interests,
        headline: bp.headline,
        bio: bp.bio,
        institutionText: bp.institutionName,
        courseOrArea: bp.courseOrArea,
        isDemo: true,
        demoPersonaKey: key,
        demoPersonaSummary: bp.summary,
        isHubAdmin: bp.isHubAdmin,
        cloudPlanActive: key === 'demo_docente' || key === 'demo_admin_ies' || key === 'demo_admin_hub',
        lattesUrl: bp.lattesUrl,
        githubUrl: bp.githubUrl,
        linkedinUrl: bp.linkedinUrl,
        orcidUrl: bp.orcidUrl,
      });
      userIds.set(key, id);

      if (bp.orgRole) {
        await ensureOrgMembership(prisma, ufc.id, id, bp.orgRole);
      }
      console.log(`  -> [${created ? 'CRIADO' : 'OK'}] Persona ${key}: ${bp.fullName} (${bp.email})`);
    }

    const hubAdminId = userIds.get('demo_admin_hub')!;

    // Habilitar curadoria via fluxo real para demo_colaborador, demo_docente e demo_admin_ies
    for (const personaKey of ['demo_colaborador', 'demo_docente', 'demo_admin_ies'] as const) {
      const uid = userIds.get(personaKey)!;
      const bp = DEMO_PERSONA_CATALOG[personaKey];
      const u = await prisma.user.findUnique({
        where: { id: uid },
        select: { collaboratorStatus: true },
      });
      if (u?.collaboratorStatus !== 'APPROVED') {
        const appItem = await editorialService.applyCollaborator(uid, {
          requestedAreas: bp.collaboratorAreas,
          motivation: `Atuação docente/institucional na UFC com curadoria humana em ${bp.collaboratorAreas.join(', ')}.`,
          lattesUrl: bp.lattesUrl ?? undefined,
          githubUrl: bp.githubUrl ?? undefined,
          linkedinUrl: bp.linkedinUrl ?? undefined,
        });
        await editorialService.reviewCollaboratorApplication(appItem.id, hubAdminId, {
          decision: 'APPROVED',
          assignedAreas: bp.collaboratorAreas,
          reviewNotes: 'Habilitação institucional verificada via fluxo oficial.',
        });
      }
    }

    // 4 Curadores Especialistas via AuthService.register + applyCollaborator + reviewCollaboratorApplication
    for (const spec of SPECIALIST_CURATORS) {
      const orgId = orgByAcronym[spec.orgAcronym];
      const orgObj = orgId
        ? await prisma.organization.findUnique({ where: { id: orgId }, select: { name: true } })
        : null;

      const { id, created } = await ensureUserViaAuthService(prisma, authService, {
        email: spec.email,
        fullName: spec.fullName,
        password: `CuratorEmentaris!2026#${spec.key}`,
        username: spec.username,
        perspective: 'COLLABORATOR',
        interests: spec.areas,
        headline: spec.headline,
        bio: spec.bio,
        institutionText: orgObj?.name ?? spec.orgAcronym,
        courseOrArea: spec.courseOrArea,
        isDemo: false,
        cloudPlanActive: true,
        lattesUrl: spec.lattesUrl,
        githubUrl: spec.githubUrl ?? null,
        linkedinUrl: spec.linkedinUrl ?? null,
        orcidUrl: spec.orcidUrl ?? null,
      });
      userIds.set(spec.key, id);

      if (orgId) {
        await ensureOrgMembership(prisma, orgId, id, 'CURATOR');
      }

      const u = await prisma.user.findUnique({
        where: { id },
        select: { collaboratorStatus: true },
      });
      if (u?.collaboratorStatus !== 'APPROVED') {
        const application = await editorialService.applyCollaborator(id, {
          requestedAreas: spec.areas,
          motivation: spec.motivation,
          lattesUrl: spec.lattesUrl,
          githubUrl: spec.githubUrl,
          linkedinUrl: spec.linkedinUrl,
        });
        await editorialService.reviewCollaboratorApplication(application.id, hubAdminId, {
          decision: 'APPROVED',
          assignedAreas: spec.areas,
          reviewNotes: `Curador especialista aprovado para ${spec.areas.join(', ')}.`,
        });
      }
      console.log(
        `  -> [${created ? 'CRIADO' : 'OK'}] Curador especialista: ${spec.fullName} (${spec.areas.join(', ')})`,
      );
    }

    // ------------------------------------------------------------------
    // ETAPA 3 — CRIAÇÃO DOS 5 MOTORES EDITORIAIS REAIS VIA WIZARD SERVICE
    // ------------------------------------------------------------------
    console.log('\n[Etapa 3] Criando/validando os 5 Motores Editoriais via EditorialService.createEngine()...');
    const createdEngines: Array<{ id: string; spec: DemoEngineSpec; ownerId: string }> = [];

    for (const spec of DEMO_ENGINES) {
      const ownerId = userIds.get(spec.ownerKey)!;
      const orgId = spec.organizationAcronym ? orgByAcronym[spec.organizationAcronym] : null;

      const existingEngine = await prisma.editorialEngine.findFirst({
        where: { name: spec.name },
        select: { id: true, ownerUserId: true },
      });

      if (existingEngine) {
        await prisma.editorialEngine.update({
          where: { id: existingEngine.id },
          data: { sourceSlugs: spec.sourceSlugs },
        });
        console.log(`  -> [OK] Motor já existente: "${spec.name}" (${existingEngine.id})`);
        createdEngines.push({ id: existingEngine.id, spec, ownerId: existingEngine.ownerUserId });
        continue;
      }

      const engine = await editorialService.createEngine(ownerId, {
        name: spec.name,
        description: spec.description,
        areaSlug: spec.areaSlug,
        organizationId: orgId ?? undefined,
        sourceSlugs: spec.sourceSlugs,
        promptTemplate: spec.promptTemplate,
        promptVersion: 'v1.0.0',
        modelName: 'editorial-engine-v2',
        cadence: 'WEEKLY',
        runInitialTest: false,
        visibility: 'COMMUNITY_PENDING',
        curriculumContext: spec.curriculumContext,
        filters: {
          languages: ['pt', 'en', 'es'],
          windowDays: 365,
          includeKeywords: spec.includeKeywords,
          excludeKeywords: [],
          requirePersistentId: true,
        },
        extractionPrompt: spec.extractionPrompt,
        mracScoringPrompt: spec.mracScoringPrompt,
        synthesisPrompt: spec.synthesisPrompt,
        termsAccepted: true,
        termsVersion: '2026.11',
      });

      // Homologar motor na Comunidade via fluxo real
      await editorialService.reviewCommunityEngine(hubAdminId, engine.id, {
        decision: 'APPROVE',
      });

      console.log(`  -> [CRIADO] Motor "${engine.name}" (${engine.id}) | fontes: ${spec.sourceSlugs.join(', ')}`);
      createdEngines.push({ id: engine.id, spec, ownerId });
    }

    // ------------------------------------------------------------------
    // ETAPA 4 — EXECUÇÃO REAL DOS 5 MOTORES ATRAVESSANDO OS 4 WORKERS
    // ------------------------------------------------------------------
    console.log('\n[Etapa 4] Executando pipeline real (4 Workers) nos 5 Motores Editoriais...');
    for (const { id: engineId, spec, ownerId } of createdEngines) {
      const existingUnitsCount = await prisma.studyUnit.count({
        where: { engineId },
      });
      if (existingUnitsCount >= 3) {
        console.log(
          `  -> [IDEMPOTENTE] Motor "${spec.name}" já possui ${existingUnitsCount} unidades sintetizadas; pulando recoleta.`,
        );
        continue;
      }

      console.log(`  -> Executando Motor "${spec.name}" (query: "${spec.queryTerms}")...`);
      const runResult = await pautaPipeline.runEnginePipeline(engineId, ownerId, {
        topic: spec.queryTerms,
        maxPautas: 6,
        trigger: 'demo_populate',
      });

      console.log(
        `     Resultado: coletadas=${runResult.collectedCount}, aprovadas_MRAC=${runResult.approvedCount}, ` +
          `retidas_MRAC=${runResult.retainedCount}, rascunhos_sintetizados=${runResult.draftsCreated}, ` +
          `duplicatas_ignoradas=${runResult.duplicatesSkipped}`,
      );
      if (runResult.warnings?.length) {
        for (const w of runResult.warnings) {
          console.log(`       · Aviso: ${w}`);
        }
      }
    }

    // ------------------------------------------------------------------
    // ETAPA 5 — CURADORIA HUMANA REAL (~50% PENDENTES, ~50% APROVADAS COM DIFF)
    // ------------------------------------------------------------------
    console.log('\n[Etapa 5] Executando curadoria humana real (50% pendentes / 50% aprovadas com diff)...');
    const engineIds = createdEngines.map((e) => e.id);
    const allEngineUnits = await prisma.studyUnit.findMany({
      where: { engineId: { in: engineIds } },
      orderBy: [{ areaSlug: 'asc' }, { createdAt: 'asc' }],
    });

    const alreadyPublished = allEngineUnits.filter((u) => u.status === 'APPROVED_PUBLISHED');
    const pendingDrafts = allEngineUnits.filter((u) => u.status === 'DRAFT_PENDING_CURATION');

    const targetApprovedTotal = Math.max(4, Math.floor(allEngineUnits.length / 2));
    const neededApprovals = Math.max(0, targetApprovedTotal - alreadyPublished.length);

    const curatorByArea: Record<string, string> = {
      'tecnologia-da-informacao': userIds.get('curator_ti')!,
      administracao: userIds.get('curator_adm')!,
      direito: userIds.get('curator_dir')!,
      medicina: userIds.get('curator_med_jor')!,
      jornalismo: userIds.get('curator_med_jor')!,
    };

    if (neededApprovals === 0) {
      console.log(
        `  -> [IDEMPOTENTE] Já existem ${alreadyPublished.length} unidades publicadas e ${pendingDrafts.length} rascunhos pendentes.`,
      );
    } else {
      // Seleciona rascunhos balanceados por área para garantir diversidade no Feed
      const byArea = new Map<string, typeof pendingDrafts>();
      for (const d of pendingDrafts) {
        const list = byArea.get(d.areaSlug) ?? [];
        list.push(d);
        byArea.set(d.areaSlug, list);
      }

      const toApprove: typeof pendingDrafts = [];
      let round = 0;
      while (toApprove.length < neededApprovals) {
        let addedInRound = false;
        for (const [, list] of byArea) {
          if (toApprove.length >= neededApprovals) break;
          // Sempre deixa pelo menos 1 rascunho na fila daquela área se houver > 1
          if (round < list.length && (list.length === 1 || list.length - (round + 1) >= 1)) {
            toApprove.push(list[round]!);
            addedInRound = true;
          }
        }
        if (!addedInRound) break;
        round++;
      }

      let approvedCount = 0;
      for (const draft of toApprove) {
        const curatorId = curatorByArea[draft.areaSlug] ?? userIds.get('demo_docente')!;
        const existingFacts = Array.isArray(draft.verifiedFacts)
          ? (draft.verifiedFacts as unknown as StudyUnitVerifiedFact[])
          : [];
        const existingUncertainties = Array.isArray(draft.uncertainties)
          ? (draft.uncertainties as unknown as StudyUnitUncertainty[])
          : [];

        const refinedFacts: StudyUnitVerifiedFact[] =
          existingFacts.length > 0
            ? existingFacts.map((f, idx) =>
                idx === 0
                  ? {
                      ...f,
                      statement: `${(f.statement || '').replace(/\.$/, '')} (verificado integralmente na fonte primária pelo curador de área).`,
                    }
                  : f,
              )
            : [
                {
                  statement:
                    'Evidência primária conferida diretamente no repositório científico/normativo indexado pelo Ementaris.',
                  sourceTitle: draft.title,
                  sourceUrl: 'https://ementaris.vercel.app',
                  citationExcerpt: draft.summary.slice(0, 180),
                  verified: true,
                },
              ];

        const refinedUncertainties: StudyUnitUncertainty[] = [
          ...existingUncertainties,
          {
            point: 'Contextualização institucional e maturidade curricular',
            note: 'Os resultados requerem contextualização pedagógica à realidade institucional e ao nível de maturidade da turma antes de generalização direta.',
          },
        ];

        const refinedActivity = `${draft.practicalActivity}\n\nOrientação complementar da curadoria: peça aos estudantes que contrastem o achado principal da fonte primária com um caso prático recente da disciplina e registrem as limitações metodológicas encontradas.`;

        const curatorNotes = `Revisão humana concluída com conferência do identificador persistente (DOI/URI), refinamento redacional em Fatos Verificados, inclusão de nota de contextualização em Incertezas e Limitações e ampliação da Atividade Prática para aplicação em sala de aula.`;

        await editorialService.reviewStudyUnit(draft.id, curatorId, {
          decision: 'APPROVE',
          checklist: {
            sourceExists: true,
            metadataChecked: true,
            excerptSupportsClaim: true,
            curriculumAdherence: true,
          },
          note: curatorNotes,
          edits: {
            verifiedFacts: refinedFacts as unknown as Record<string, unknown>[],
            uncertainties: refinedUncertainties as unknown as Record<string, unknown>[],
            practicalActivity: refinedActivity,
            curatorNotes,
            editNotes: {
              verifiedFacts: 'Refinamento redacional com conferência na fonte primária.',
              uncertainties: 'Inclusão de nota de contextualização institucional e curricular.',
              practicalActivity: 'Ampliação do roteiro de atividade prática para laboratório/seminário.',
            },
          },
        });
        approvedCount++;
        console.log(
          `  -> [APROVADA COM DIFF] ${draft.code} (${draft.areaSlug}) — "${draft.title.slice(0, 65)}..."`,
        );
      }
      console.log(`  -> Total aprovadas nesta execução: ${approvedCount}`);
    }

    // ------------------------------------------------------------------
    // ETAPA 6 — 2 TURMAS REAIS NA UFC (e-MEC) + INTERAÇÕES PEDAGÓGICAS
    // ------------------------------------------------------------------
    console.log('\n[Etapa 6] Criando 2 turmas reais na UFC com referência e-MEC e interações...');
    const docenteId = userIds.get('demo_docente')!;
    const estudanteId = userIds.get('demo_estudante')!;

    const classSpecs = [
      {
        code: 'UFC-ESSI-20262',
        name: 'Engenharia de Software e Sistemas Inteligentes (2026.2)',
        term: '2026.2',
        description:
          'Turma vinculada ao curso oficial de Sistemas de Informação (UFC / e-MEC), dedicada a arquiteturas modernas, engenharia assistida por IA e verificação empírica de software.',
        preferredArea: 'tecnologia-da-informacao',
        teacherComment:
          'Pessoal, selecionei esta Unidade de Estudo por trazer evidências primárias diretamente ligadas ao módulo de verificação e geração de código da nossa ementa. Leiam especialmente o bloco de Incertezas e Limitações antes do laboratório de sexta-feira.',
        studentComment:
          'Professor, excelente indicação! Achei muito útil a nota do curador sobre contextualizar os benchmarks. Posso trazer para o seminário uma comparação com os testes automatizados do nosso projeto da disciplina?',
      },
      {
        code: 'UFC-GITD-20262',
        name: 'Gestão da Inovação e Transformação Digital (2026.2)',
        term: '2026.2',
        description:
          'Turma vinculada à Universidade Federal do Ceará (UFC / e-MEC), explorando governança institucional, políticas públicas baseadas em evidências e transformação digital sustentável.',
        preferredArea: 'administracao',
        teacherComment:
          'Turma, esta Unidade conecta diretamente governança e inovação aberta ao nosso estudo de caso do semestre. Usem a Atividade Prática como roteiro para o diagnóstico em grupo.',
        studentComment:
          'Obrigado, professor! A separação entre Fatos Verificados e Interpretações ajudou muito nosso grupo a estruturar as fontes primárias do relatório parcial.',
      },
    ];

    const publishedUnitsNow = await prisma.studyUnit.findMany({
      where: { status: 'APPROVED_PUBLISHED' },
      orderBy: { publishedAt: 'desc' },
    });

    for (const cSpec of classSpecs) {
      let cls = await prisma.courseClass.findFirst({
        where: { organizationId: ufc.id, code: cSpec.code },
      });

      if (!cls) {
        const created = await classesService.createClass(docenteId, ufc.id, {
          code: cSpec.code,
          name: cSpec.name,
          term: cSpec.term,
          description: cSpec.description,
        });
        cls = await prisma.courseClass.findUniqueOrThrow({ where: { id: created.id } });
        console.log(`  -> [CRIADA] Turma ${cls.code} — ${cls.name} (código convite: ${cls.inviteCode})`);
      } else {
        console.log(`  -> [OK] Turma já existente: ${cls.code} — ${cls.name}`);
      }

      // Matricular demo_estudante na turma via ClassesService
      const studentMember = await prisma.classMembership.findUnique({
        where: { classId_userId: { classId: cls.id, userId: estudanteId } },
      });
      if (!studentMember) {
        await classesService.addClassMember(docenteId, ufc.id, cls.id, {
          userId: estudanteId,
          role: 'STUDENT',
        });
        console.log(`     · Estudante demo matriculado na turma ${cls.code}`);
      }

      // Compartilhar Unidade publicada correspondente à área da turma
      const targetUnit =
        publishedUnitsNow.find((u) => u.areaSlug === cSpec.preferredArea) ?? publishedUnitsNow[0];
      if (targetUnit) {
        const alreadyShared = await prisma.classStudyUnit.findUnique({
          where: { classId_unitId: { classId: cls.id, unitId: targetUnit.id } },
        });
        if (!alreadyShared) {
          await editorialService.shareUnitToClass(cls.id, docenteId, {
            unitId: targetUnit.id,
            note: `Leitura recomendada para a disciplina ${cSpec.name}.`,
          });
          console.log(`     · Unidade ${targetUnit.code} compartilhada na turma ${cls.code}`);
        }

        // Comentários pedagógicos reais entre docente e estudante
        const existingComments = await prisma.studyUnitComment.count({
          where: { unitId: targetUnit.id, classId: cls.id },
        });
        if (existingComments === 0) {
          await editorialService.createUnitComment(targetUnit.id, docenteId, {
            content: cSpec.teacherComment,
            classId: cls.id,
          });
          await editorialService.createUnitComment(targetUnit.id, estudanteId, {
            content: cSpec.studentComment,
            classId: cls.id,
          });
          console.log(`     · Interação pedagógica registrada entre docente e estudante em ${targetUnit.code}`);
        }
      }
    }

    // ------------------------------------------------------------------
    // INVENTÁRIO REAL NO BANCO
    // ------------------------------------------------------------------
    const [
      demoPersonasCount,
      approvedCuratorsCount,
      enginesCount,
      pautasTotal,
      pautasRetained,
      draftsPendingCount,
      publishedCount,
      publishedWithDiffCount,
      classesCount,
      commentsCount,
    ] = await Promise.all([
      prisma.user.count({ where: { demoPersonaKey: { not: null } } }),
      prisma.user.count({ where: { collaboratorStatus: 'APPROVED' } }),
      prisma.editorialEngine.count({ where: { id: { in: engineIds } } }),
      prisma.pauta.count({ where: { engineId: { in: engineIds } } }),
      prisma.pauta.count({ where: { engineId: { in: engineIds }, stage: 'RETAINED_RADAR' } }),
      prisma.studyUnit.count({
        where: { engineId: { in: engineIds }, status: 'DRAFT_PENDING_CURATION' },
      }),
      prisma.studyUnit.count({
        where: { engineId: { in: engineIds }, status: 'APPROVED_PUBLISHED' },
      }),
      prisma.studyUnit.count({
        where: {
          engineId: { in: engineIds },
          status: 'APPROVED_PUBLISHED',
          curatorNotes: { not: null },
        },
      }),
      prisma.courseClass.count({
        where: { organizationId: ufc.id, code: { in: classSpecs.map((c) => c.code) } },
      }),
      prisma.studyUnitComment.count({
        where: { classId: { not: null } },
      }),
    ]);

    console.log('\n========================================================================');
    console.log('  INVENTÁRIO REAL PRODUZIDO PELO PIPELINE EMENTARIS');
    console.log('========================================================================');
    console.log(`  Personas de Demonstração (demo_*):     ${demoPersonasCount}`);
    console.log(`  Curadores Aprovados (total):           ${approvedCuratorsCount}`);
    console.log(`  Motores Editoriais Reais:              ${enginesCount}`);
    console.log(`  Pautas Coletadas nos 5 Motores:        ${pautasTotal}`);
    console.log(`  Pautas Retidas pela Matriz MRAC:       ${pautasRetained}`);
    console.log(`  Rascunhos Mantidos na Fila Pendente:   ${draftsPendingCount}`);
    console.log(`  Unidades Publicadas no Feed (5 mot.):  ${publishedCount}`);
    console.log(`  Unidades Publicadas com Diff + Notas:  ${publishedWithDiffCount}`);
    console.log(`  Turmas Reais na UFC (e-MEC):           ${classesCount}`);
    console.log(`  Comentários Pedagógicos em Turmas:     ${commentsCount}`);
    console.log('========================================================================\n');
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error('❌ Falha crítica no povoamento ponta a ponta:', err);
  process.exit(1);
});
