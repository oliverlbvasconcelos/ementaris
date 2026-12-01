import 'reflect-metadata';
import { PrismaClient, type Prisma } from '@prisma/client';
import type {
  StudyUnitInterpretation,
  StudyUnitUncertainty,
  StudyUnitVerifiedFact,
} from '@ementaris/types';
import { hashPassword } from '../common/crypto.util';

const OFFICIAL_SUPERADMIN_EMAIL =
  process.env.SUPERADMIN_EMAIL?.trim().toLowerCase() || 'superadmin.ementaris@gmail.com';

const ALLOWED_EMAILS = new Set<string>([
  OFFICIAL_SUPERADMIN_EMAIL,
  // 6 Personas do Modo Demonstração
  'mariana.autodidata@demo.ementaris.org',
  'lucas.estudante@demo.ementaris.org',
  'colaborador@demo.ementaris.org',
  'carlos.docente@demo.ementaris.org',
  'helena.adminies@demo.ementaris.org',
  'rafael.adminhub@demo.ementaris.org',
  // 4 Curadores Especialistas do Seed Oficial (demo:populate)
  'beatriz.costa.curadora@demo.ementaris.org',
  'thiago.ferreira.curador@demo.ementaris.org',
  'camila.azevedo.curadora@demo.ementaris.org',
  'gabriel.sampaio.curador@demo.ementaris.org',
  // 5 Contas de Teste Padrão do Seed (prisma/seed.ts — sem superadmin legado)
  'admin.univ@ufb.edu.br',
  'curadora@ementaris.org',
  'docente@ufb.edu.br',
  'estudante@ufb.edu.br',
  'autodidata@ementaris.org',
]);

const STANDARD_SEED_TEST_ACCOUNTS: Array<{
  email: string;
  fullName: string;
  perspective: 'ADMIN' | 'COLLABORATOR' | 'FACULTY' | 'STUDENT' | 'SELF_LEARNER';
  cloudPlanActive?: boolean;
  collaboratorStatus?: 'NONE' | 'APPROVED';
  collaboratorAreas?: string[];
  lattesUrl?: string;
  githubUrl?: string;
  linkedinUrl?: string;
}> = [
  {
    email: 'admin.univ@ufb.edu.br',
    fullName: 'Prof. Dr. Carlos Mendes (Admin UFB)',
    perspective: 'ADMIN',
    cloudPlanActive: true,
  },
  {
    email: 'curadora@ementaris.org',
    fullName: 'Dra. Beatriz Nogueira (Curadora)',
    perspective: 'COLLABORATOR',
    collaboratorStatus: 'APPROVED',
    collaboratorAreas: [
      'direito',
      'tecnologia-da-informacao',
      'medicina',
      'administracao',
      'jornalismo',
    ],
    lattesUrl: 'http://lattes.cnpq.br/1234567890123456',
    githubUrl: 'https://github.com/beatriz-curadora',
    linkedinUrl: 'https://linkedin.com/in/beatriz-nogueira',
  },
  {
    email: 'docente@ufb.edu.br',
    fullName: 'Prof. Ricardo Almeida (Docente)',
    perspective: 'FACULTY',
  },
  {
    email: 'estudante@ufb.edu.br',
    fullName: 'Lucas Ferreira (Estudante)',
    perspective: 'STUDENT',
  },
  {
    email: 'autodidata@ementaris.org',
    fullName: 'Ana Clara Souza (Autodidata)',
    perspective: 'SELF_LEARNER',
  },
];

function looksEnglish(text: string | null | undefined): boolean {
  if (!text || text.trim().length < 8) return false;
  const lower = ` ${text.toLowerCase()} `;
  const enMarkers = [
    ' the ',
    ' and ',
    ' for ',
    ' with ',
    ' from ',
    ' in ',
    ' of ',
    ' to ',
    ' that ',
    ' this ',
    ' are ',
    ' is ',
    ' using ',
    ' based ',
    ' review',
    ' challenges ',
    ' research ',
    ' software ',
    ' governance',
    ' digital ',
    ' health ',
    ' artificial intelligence',
    ' large language',
    ' fact-checking',
    ' epidemiology',
    ' data protection',
    ' clinical ',
    ' benchmark',
    ' quantum ',
    ' sensors',
    ' trustworthy ',
    ' tool-use ',
    ' effects ',
    ' real-world ',
    ' delegation ',
  ];
  const ptMarkers = [
    ' são ',
    ' para ',
    ' com ',
    ' sobre ',
    ' uma ',
    ' das ',
    ' dos ',
    ' pelo ',
    ' pela ',
    ' evidências ',
    ' curadoria ',
    ' inteligência artificial',
    ' proteção de dados',
    ' saúde digital',
    ' engenharia de software',
    ' revisão ',
    ' estudo ',
  ];

  let enHits = 0;
  for (const m of enMarkers) if (lower.includes(m)) enHits++;
  let ptHits = 0;
  for (const m of ptMarkers) if (lower.includes(m)) ptHits++;

  return enHits >= 2 && enHits > ptHits;
}

async function translateToPtBr(text: string): Promise<string> {
  if (!text || !looksEnglish(text)) return text;

  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=pt&dt=t&q=${encodeURIComponent(text.slice(0, 4500))}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Ementaris-Editorial/1.0' },
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) {
      const json = (await res.json()) as unknown[];
      if (Array.isArray(json[0])) {
        const translated = (json[0] as unknown[])
          .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
          .join('')
          .trim();
        if (translated.length > 0) {
          return translated;
        }
      }
    }
  } catch {
    // Fallback below if network translation is unavailable
  }

  return text;
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  await prisma.$connect();

  try {
    console.log('========================================================================');
    console.log('  EMENTARIS — LIMPEZA DE CONTAS DE TESTE, TRAVA SUPERADMIN E PT-BR');
    console.log('========================================================================\n');

    // 1. Garantir conta oficial do Superadmin (superadmin.ementaris@gmail.com)
    const superadminPassword =
      process.env.SUPERADMIN_PASSWORD?.trim() || 'EmentarisSuperadmin!2026';
    const existingSuperadmin = await prisma.user.findUnique({
      where: { email: OFFICIAL_SUPERADMIN_EMAIL },
      include: { profile: true, personalSpace: true },
    });

    if (!existingSuperadmin) {
      await prisma.user.create({
        data: {
          email: OFFICIAL_SUPERADMIN_EMAIL,
          username: 'superadmin-ementaris',
          passwordHash: hashPassword(superadminPassword),
          fullName: process.env.SUPERADMIN_NAME?.trim() || 'Superadmin Hub Ementaris',
          locale: 'pt',
          termsAcceptedAt: new Date(),
          termsVersion: '2026.11',
          emailVerifiedAt: new Date(),
          isDemo: false,
          isHubAdmin: true,
          isActive: true,
          cloudPlanActive: true,
          collaboratorStatus: 'APPROVED',
          collaboratorAreas: [
            'direito',
            'tecnologia-da-informacao',
            'medicina',
            'administracao',
            'jornalismo',
          ],
          profile: {
            create: {
              perspective: 'HUB_ADMIN',
              interests: ['tecnologia-da-informacao', 'administracao', 'direito'],
              headline: 'Administrador Global do Hub Central Ementaris',
              isPublic: false,
              onboardingCompleted: true,
            },
          },
          personalSpace: {
            create: { name: 'Espaço Pessoal' },
          },
        },
      });
      console.log(`[Superadmin] Conta oficial criada: ${OFFICIAL_SUPERADMIN_EMAIL}`);
    } else {
      await prisma.user.update({
        where: { id: existingSuperadmin.id },
        data: {
          isHubAdmin: true,
          isDemo: false,
          isActive: true,
          cloudPlanActive: true,
          collaboratorStatus: 'APPROVED',
          emailVerifiedAt: existingSuperadmin.emailVerifiedAt ?? new Date(),
        },
      });
      console.log(`[Superadmin] Conta oficial verificada: ${OFFICIAL_SUPERADMIN_EMAIL}`);
    }

    // 2. Garantir preservação das 5 contas de teste padrão do seed (sem superadmin legado)
    const defaultSeedPasswordHash = hashPassword('Ementaris2026!');
    for (const acc of STANDARD_SEED_TEST_ACCOUNTS) {
      const exists = await prisma.user.findUnique({ where: { email: acc.email } });
      if (!exists) {
        await prisma.user.create({
          data: {
            email: acc.email,
            passwordHash: defaultSeedPasswordHash,
            fullName: acc.fullName,
            locale: 'pt',
            termsAcceptedAt: new Date(),
            termsVersion: '2026.11',
            emailVerifiedAt: new Date(),
            isDemo: false,
            isHubAdmin: false,
            isActive: true,
            cloudPlanActive: acc.cloudPlanActive ?? false,
            collaboratorStatus: acc.collaboratorStatus ?? 'NONE',
            collaboratorAreas: acc.collaboratorAreas ?? [],
            lattesUrl: acc.lattesUrl ?? null,
            githubUrl: acc.githubUrl ?? null,
            linkedinUrl: acc.linkedinUrl ?? null,
            profile: {
              create: {
                perspective: acc.perspective,
                interests: ['direito', 'tecnologia-da-informacao'],
                onboardingCompleted: true,
              },
            },
            personalSpace: {
              create: { name: 'Espaço Pessoal' },
            },
          },
        });
      }
    }

    // 3. Revogar isHubAdmin de qualquer conta real diferente de OFFICIAL_SUPERADMIN_EMAIL
    const revoked = await prisma.user.updateMany({
      where: {
        isDemo: false,
        isHubAdmin: true,
        email: { not: OFFICIAL_SUPERADMIN_EMAIL },
      },
      data: { isHubAdmin: false },
    });
    console.log(`[Superadmin] Privilégios isHubAdmin revogados de contas não autorizadas: ${revoked.count}`);

    // 3. Remover todas as contas manuais/antigas de teste fora da allowlist oficial
    const usersToDelete = await prisma.user.findMany({
      where: {
        email: { notIn: [...ALLOWED_EMAILS] },
      },
      select: { id: true, email: true },
    });

    if (usersToDelete.length > 0) {
      const ids = usersToDelete.map((u) => u.id);

      // Remover unidades, motores, turmas e registros vinculados às contas de teste
      const testEngines = await prisma.editorialEngine.findMany({
        where: { ownerUserId: { in: ids } },
        select: { id: true },
      });
      const testEngineIds = testEngines.map((e) => e.id);

      await prisma.studyUnitComment.deleteMany({ where: { authorUserId: { in: ids } } });
      await prisma.studyUnitStar.deleteMany({ where: { userId: { in: ids } } });
      await prisma.classStudyUnit.deleteMany({ where: { sharedByUserId: { in: ids } } });
      await prisma.studyUnit.deleteMany({
        where: {
          OR: [
            { authorUserId: { in: ids } },
            ...(testEngineIds.length > 0 ? [{ engineId: { in: testEngineIds } }] : []),
          ],
        },
      });
      await prisma.studyUnit.updateMany({
        where: { curatedById: { in: ids } },
        data: { curatedById: null },
      });
      if (testEngineIds.length > 0) {
        await prisma.pauta.deleteMany({ where: { engineId: { in: testEngineIds } } });
        await prisma.engineRun.deleteMany({ where: { engineId: { in: testEngineIds } } });
        await prisma.editorialEngine.deleteMany({ where: { id: { in: testEngineIds } } });
      }
      await prisma.courseClass.deleteMany({ where: { createdById: { in: ids } } });
      await prisma.organization.deleteMany({
        where: { createdById: { in: ids }, mecIesCode: null },
      });
      await prisma.auditLog.deleteMany({ where: { actorUserId: { in: ids } } });
      await prisma.collaboratorApplication.deleteMany({
        where: { OR: [{ userId: { in: ids } }, { reviewedById: { in: ids } }] },
      });
      await prisma.userSession.deleteMany({ where: { userId: { in: ids } } });
      await prisma.user.deleteMany({ where: { id: { in: ids } } });

      console.log(`[Limpeza] ${usersToDelete.length} conta(s) de teste removida(s) com sucesso.`);
    } else {
      console.log('[Limpeza] Nenhuma conta de teste excedente encontrada.');
    }

    // Remover também qualquer unidade legada de teste ("Motor Wizard Pilot" etc.)
    const deletedLegacyUnits = await prisma.studyUnit.deleteMany({
      where: {
        OR: [
          { title: { contains: 'Motor Wizard Pilot', mode: 'insensitive' } },
          { title: { contains: 'mx2', mode: 'insensitive' } },
          { title: { contains: 'mx3', mode: 'insensitive' } },
        ],
      },
    });
    if (deletedLegacyUnits.count > 0) {
      console.log(`[Limpeza] ${deletedLegacyUnits.count} unidade(s) legada(s) de teste removida(s).`);
    }

    // 4. Traduzir para Português (pt-BR) todas as Unidades de Estudo e Rascunhos em inglês
    console.log('\n[Tradução pt-BR] Verificando Unidades de Estudo e Rascunhos...');
    const allUnits = await prisma.studyUnit.findMany({
      orderBy: { createdAt: 'asc' },
    });

    let translatedCount = 0;
    for (const unit of allUnits) {
      const needsTitle = looksEnglish(unit.title);
      const needsSubtitle = looksEnglish(unit.subtitle);
      const needsSummary = looksEnglish(unit.summary);
      const needsArg = looksEnglish(unit.argumentation);
      const needsActivity = looksEnglish(unit.practicalActivity);

      const facts = Array.isArray(unit.verifiedFacts)
        ? (unit.verifiedFacts as unknown as StudyUnitVerifiedFact[])
        : [];
      const interps = Array.isArray(unit.interpretations)
        ? (unit.interpretations as unknown as StudyUnitInterpretation[])
        : [];
      const uncerts = Array.isArray(unit.uncertainties)
        ? (unit.uncertainties as unknown as StudyUnitUncertainty[])
        : [];

      const needsFacts = facts.some((f) => looksEnglish(f.statement));
      const needsInterps = interps.some((i) => looksEnglish(i.claim) || looksEnglish(i.rationale));
      const needsUncerts = uncerts.some((u) => looksEnglish(u.point) || looksEnglish(u.note));

      if (
        !needsTitle &&
        !needsSubtitle &&
        !needsSummary &&
        !needsArg &&
        !needsActivity &&
        !needsFacts &&
        !needsInterps &&
        !needsUncerts
      ) {
        continue;
      }

      const newTitle = needsTitle ? await translateToPtBr(unit.title) : unit.title;
      const newSubtitle =
        needsSubtitle && unit.subtitle ? await translateToPtBr(unit.subtitle) : unit.subtitle;
      const newSummary = needsSummary ? await translateToPtBr(unit.summary) : unit.summary;
      const newArg = needsArg ? await translateToPtBr(unit.argumentation) : unit.argumentation;
      const newActivity =
        needsActivity && unit.practicalActivity
          ? await translateToPtBr(unit.practicalActivity)
          : unit.practicalActivity;

      const newFacts: StudyUnitVerifiedFact[] = [];
      for (const f of facts) {
        newFacts.push({
          ...f,
          statement: looksEnglish(f.statement) ? await translateToPtBr(f.statement) : f.statement,
          citationExcerpt: looksEnglish(f.citationExcerpt)
            ? await translateToPtBr(f.citationExcerpt)
            : f.citationExcerpt,
        });
      }

      const newInterps: StudyUnitInterpretation[] = [];
      for (const i of interps) {
        newInterps.push({
          claim: looksEnglish(i.claim) ? await translateToPtBr(i.claim) : i.claim,
          rationale: looksEnglish(i.rationale) ? await translateToPtBr(i.rationale) : i.rationale,
        });
      }

      const newUncerts: StudyUnitUncertainty[] = [];
      for (const u of uncerts) {
        newUncerts.push({
          point: looksEnglish(u.point) ? await translateToPtBr(u.point) : u.point,
          note: looksEnglish(u.note) ? await translateToPtBr(u.note) : u.note,
        });
      }

      await prisma.studyUnit.update({
        where: { id: unit.id },
        data: {
          title: newTitle,
          subtitle: newSubtitle,
          summary: newSummary,
          argumentation: newArg,
          practicalActivity: newActivity,
          verifiedFacts: newFacts as unknown as Prisma.InputJsonValue,
          interpretations: newInterps as unknown as Prisma.InputJsonValue,
          uncertainties: newUncerts as unknown as Prisma.InputJsonValue,
        },
      });
      translatedCount++;
      console.log(`  -> [PT-BR] ${unit.code}: "${newTitle.slice(0, 72)}"`);
    }

    console.log(`\n[Tradução pt-BR] Total de unidades traduzidas: ${translatedCount} / ${allUnits.length}`);

    // 5. Listar usuários restantes no banco
    const remaining = await prisma.user.findMany({
      select: {
        email: true,
        fullName: true,
        isDemo: true,
        demoPersonaKey: true,
        isHubAdmin: true,
        collaboratorStatus: true,
      },
      orderBy: [{ isHubAdmin: 'desc' }, { isDemo: 'desc' }, { email: 'asc' }],
    });

    console.log('\n========================================================================');
    console.log(`  USUÁRIOS RESTANTES NO BANCO (${remaining.length})`);
    console.log('========================================================================');
    for (const u of remaining) {
      console.log(
        `  - ${u.email.padEnd(45)} | ${u.fullName.padEnd(36)} | demo=${String(u.isDemo).padEnd(5)} | key=${String(u.demoPersonaKey ?? '-').padEnd(16)} | superadmin=${u.isHubAdmin} | collab=${u.collaboratorStatus}`,
      );
    }
    console.log('========================================================================\n');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('❌ Erro na limpeza/tradução:', err);
  process.exit(1);
});
