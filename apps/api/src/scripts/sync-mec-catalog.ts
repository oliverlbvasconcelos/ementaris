import { PrismaService } from '../prisma/prisma.service';
import { MecSyncService } from '../catalog/mec-sync.service';

async function main(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  const forceDownload = args.has('--force') || args.has('--force-download');
  const yearArg = process.argv.find((a) => a.startsWith('--year='));
  const inepYear = yearArg ? yearArg.split('=')[1] : undefined;

  console.log('==================================================================');
  console.log('  EMENTARIS — SINCRONIZAÇÃO OFICIAL DE IES E CURSOS (MEC / INEP)');
  console.log('==================================================================');

  const prisma = new PrismaService();
  await prisma.$connect();

  try {
    const syncService = new MecSyncService(prisma);
    const summary = await syncService.syncCatalog({
      forceDownload,
      inepYear,
      onProgress: (msg) => {
        console.log(msg);
      },
    });

    console.log('\n--------------------- RESUMO DA SINCRONIZAÇÃO --------------------');
    console.log(`Fonte:              ${summary.datasetSource}`);
    console.log(`URL:                ${summary.datasetUrl}`);
    console.log(
      `Arquivo IES:        ${summary.iesFile.path} (${(summary.iesFile.sizeBytes / 1024 / 1024).toFixed(2)} MB)`,
    );
    console.log(
      `Arquivo Cursos:     ${summary.coursesFile.path} (${(summary.coursesFile.sizeBytes / 1024 / 1024).toFixed(2)} MB)`,
    );
    console.log(
      `IES:                ${summary.iesProcessed} processadas | ${summary.iesInserted} inseridas | ${summary.iesUpdated} atualizadas`,
    );
    console.log(
      `Cursos:             ${summary.coursesProcessed} únicos | ${summary.coursesInserted} inseridos | ${summary.coursesUpdated} atualizados`,
    );
    if (summary.coursesDeduplicated > 0) {
      console.log(`Polos deduplicados: ${summary.coursesDeduplicated}`);
    }
    if (summary.coursesSkippedNoIes > 0) {
      console.log(`Sem IES vinculada:  ${summary.coursesSkippedNoIes}`);
    }
    console.log(`Tempo total:        ${(summary.durationMs / 1000).toFixed(2)}s`);
    console.log('------------------------------------------------------------------');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('❌ Erro na sincronização MEC/INEP:', err);
  process.exit(1);
});

