import { execFile } from 'node:child_process';
import { createReadStream, createWriteStream, existsSync, readFileSync } from 'node:fs';
import { mkdir, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { gunzipSync } from 'node:zlib';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { PrismaClient } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { mapCineToEmentarisArea } from './cine-area-mapper';

const execFileAsync = promisify(execFile);

const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const BATCH_SIZE = 1000;
const PROGRESS_INTERVAL = 5000;

const MEC_CKAN_BASE = 'https://dadosabertos.mec.gov.br/api/3/action';
const INEP_MICRODADOS_YEARS = ['2024', '2023'] as const;

export interface MecSyncOptions {
  forceDownload?: boolean;
  cacheDir?: string;
  inepYear?: string;
  onProgress?: (message: string) => void;
}

export interface MecSyncSummary {
  datasetSource: 'mec_ckan' | 'inep_microdados';
  datasetUrl: string;
  iesFile: { path: string; sizeBytes: number; encoding: string; delimiter: string };
  coursesFile: { path: string; sizeBytes: number; encoding: string; delimiter: string };
  iesProcessed: number;
  iesInserted: number;
  iesUpdated: number;
  coursesProcessed: number;
  coursesInserted: number;
  coursesUpdated: number;
  coursesSkippedNoIes: number;
  coursesDeduplicated: number;
  durationMs: number;
}

interface ParsedIesRow {
  mecIesCode: number;
  name: string;
  slug: string;
  acronym: string | null;
  category: string | null;
  organizationType: string | null;
  uf: string | null;
  municipality: string | null;
  municipalityIbgeCode: string | null;
  status: 'active' | 'inactive';
  source: string;
}

interface ParsedCourseRow {
  mecCourseCode: number;
  mecIesCode: number;
  name: string;
  degree: string | null;
  degreeLevel: string;
  modality: string | null;
  cineAreaCode: string | null;
  cineAreaName: string | null;
  ementarisAreaSlug: string;
  uf: string | null;
  municipality: string | null;
  status: 'active' | 'inactive';
  source: string;
}

interface ResolvedDatasetFiles {
  datasetSource: 'mec_ckan' | 'inep_microdados';
  datasetUrl: string;
  iesCsvPath: string;
  coursesCsvPath: string;
}

interface CkanResource {
  name?: string;
  format?: string;
  url?: string;
  last_modified?: string;
  created?: string;
}

interface CkanPackage {
  name?: string;
  title?: string;
  resources?: CkanResource[];
}

interface CkanSearchResponse {
  success?: boolean;
  result?: {
    count?: number;
    results?: CkanPackage[];
  };
}

function resolveDefaultCacheDir(): string {
  if (process.env.MEC_CACHE_DIR) {
    return path.resolve(process.env.MEC_CACHE_DIR);
  }
  // Find monorepo root (.cache/mec)
  const cwd = process.cwd();
  if (cwd.endsWith(path.join('apps', 'api'))) {
    return path.resolve(cwd, '..', '..', '.cache', 'mec');
  }
  return path.resolve(cwd, '.cache', 'mec');
}

async function isCacheFresh(filePath: string, forceDownload?: boolean): Promise<boolean> {
  if (forceDownload || !existsSync(filePath)) return false;
  try {
    const info = await stat(filePath);
    if (info.size < 1024) return false;
    return Date.now() - info.mtimeMs < CACHE_TTL_MS;
  } catch {
    return false;
  }
}

function slugify(value: string, suffix: number): string {
  const base = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
  return `${base || 'ies'}-mec-${suffix}`;
}

function parseIntSafe(value: string | undefined): number | null {
  if (!value) return null;
  const cleaned = value.trim().replace(/[^0-9-]/g, '');
  if (!cleaned) return null;
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function cleanStr(value: string | undefined, maxLen?: number): string | null {
  if (!value) return null;
  const trimmed = value.replace(/\s+/g, ' ').trim();
  if (!trimmed || trimmed === '-' || trimmed === 'N/A' || trimmed === 'NULL') return null;
  return maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

function normalizeHeader(h: string): string {
  return h
    .replace(/^\uFEFF/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

async function detectFileEncodingAndDelimiter(
  filePath: string,
): Promise<{ encoding: 'utf8' | 'latin1'; delimiter: ';' | ',' }> {
  const chunks: Buffer[] = [];
  let total = 0;
  const stream = createReadStream(filePath, { start: 0, end: 65535 });
  for await (const chunk of stream) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    chunks.push(buf);
    total += buf.length;
    if (total >= 65536) break;
  }
  const sample = Buffer.concat(chunks);

  let encoding: 'utf8' | 'latin1' = 'utf8';
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(sample);
  } catch {
    encoding = 'latin1';
  }

  const firstLine = sample.toString(encoding).split(/\r?\n/, 1)[0] ?? '';
  const semiCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const delimiter: ';' | ',' = semiCount >= commaCount ? ';' : ',';

  return { encoding, delimiter };
}

function mapAdminCategory(raw: string | undefined): string | null {
  const cleaned = cleanStr(raw, 120);
  if (!cleaned) return null;
  switch (cleaned) {
    case '1':
      return 'Pública Federal';
    case '2':
      return 'Pública Estadual';
    case '3':
      return 'Pública Municipal';
    case '4':
      return 'Privada com fins lucrativos';
    case '5':
      return 'Privada sem fins lucrativos';
    case '6':
      return 'Privada sem fins lucrativos';
    case '7':
      return 'Especial';
    case '8':
    case '9':
      return 'Privada sem fins lucrativos';
    default: {
      const lower = cleaned.toLowerCase();
      if (lower.includes('federal')) return 'Pública Federal';
      if (lower.includes('estadual')) return 'Pública Estadual';
      if (lower.includes('municipal')) return 'Pública Municipal';
      if (lower.includes('com fins')) return 'Privada com fins lucrativos';
      if (lower.includes('sem fins') || lower.includes('comunit') || lower.includes('confessional') || lower.includes('filantr')) {
        return 'Privada sem fins lucrativos';
      }
      if (lower.includes('especial')) return 'Especial';
      return cleaned;
    }
  }
}

function mapOrganizationType(raw: string | undefined): string | null {
  const cleaned = cleanStr(raw, 120);
  if (!cleaned) return null;
  switch (cleaned) {
    case '1':
      return 'Universidade';
    case '2':
      return 'Centro Universitário';
    case '3':
      return 'Faculdade';
    case '4':
    case '5':
      return 'Instituto Federal / CEFET';
    default: {
      const lower = cleaned.toLowerCase();
      if (lower.includes('instituto federal') || lower.includes('cefet') || lower.includes('centro federal')) {
        return 'Instituto Federal / CEFET';
      }
      if (lower.includes('centro universit')) return 'Centro Universitário';
      if (lower.includes('universidade')) return 'Universidade';
      if (lower.includes('faculdade') || lower.includes('escola') || lower.includes('instituto')) {
        return 'Faculdade';
      }
      return cleaned;
    }
  }
}

function mapDegree(raw: string | undefined): string | null {
  const cleaned = cleanStr(raw, 64);
  if (!cleaned) return null;
  switch (cleaned) {
    case '1':
      return 'Bacharelado';
    case '2':
      return 'Licenciatura';
    case '3':
      return 'Tecnológico';
    case '4':
      return 'Bacharelado e Licenciatura';
    default: {
      const lower = cleaned.toLowerCase();
      if (lower.includes('bacharel')) return 'Bacharelado';
      if (lower.includes('licenciat')) return 'Licenciatura';
      if (lower.includes('tecnol')) return 'Tecnológico';
      return cleaned;
    }
  }
}

function mapModality(raw: string | undefined): string | null {
  const cleaned = cleanStr(raw, 64);
  if (!cleaned) return null;
  switch (cleaned) {
    case '1':
      return 'Presencial';
    case '2':
      return 'A Distância';
    default: {
      const lower = cleaned.toLowerCase();
      if (lower.includes('dist') || lower === 'ead') return 'A Distância';
      if (lower.includes('presencial')) return 'Presencial';
      return cleaned;
    }
  }
}

function mapStatus(raw: string | undefined): 'active' | 'inactive' {
  const cleaned = cleanStr(raw)?.toLowerCase();
  if (!cleaned) return 'active';
  if (
    cleaned.includes('extint') ||
    cleaned.includes('inativ') ||
    cleaned.includes('descredenc') ||
    cleaned === '0'
  ) {
    return 'inactive';
  }
  return 'active';
}

function getColumn(row: string[], headerIndex: Map<string, number>, ...candidates: string[]): string | undefined {
  for (const name of candidates) {
    const idx = headerIndex.get(name);
    if (idx !== undefined && idx < row.length) {
      return row[idx];
    }
  }
  return undefined;
}

@Injectable()
export class MecSyncService {
  private readonly logger = new Logger(MecSyncService.name);

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async syncCatalog(options: MecSyncOptions = {}): Promise<MecSyncSummary> {
    const startedAt = Date.now();
    const cacheDir = options.cacheDir || resolveDefaultCacheDir();
    await mkdir(cacheDir, { recursive: true });

    const log = (msg: string) => {
      this.logger.log(msg);
      options.onProgress?.(msg);
    };

    log(`[MEC Sync] Diretório de cache: ${cacheDir}`);
    const dataset = await this.resolveDatasetFiles(cacheDir, options, log);

    const [iesStat, coursesStat] = await Promise.all([
      stat(dataset.iesCsvPath),
      stat(dataset.coursesCsvPath),
    ]);
    const [iesMeta, coursesMeta] = await Promise.all([
      detectFileEncodingAndDelimiter(dataset.iesCsvPath),
      detectFileEncodingAndDelimiter(dataset.coursesCsvPath),
    ]);

    log(
      `[MEC Sync] Fonte selecionada: ${dataset.datasetSource} (${dataset.datasetUrl})\n` +
        `  - IES CSV: ${path.basename(dataset.iesCsvPath)} (${(iesStat.size / 1024 / 1024).toFixed(2)} MB, ${iesMeta.encoding}, sep="${iesMeta.delimiter}")\n` +
        `  - Cursos CSV: ${path.basename(dataset.coursesCsvPath)} (${(coursesStat.size / 1024 / 1024).toFixed(2)} MB, ${coursesMeta.encoding}, sep="${coursesMeta.delimiter}")`,
    );

    // Phase 1: Stream & Batch Upsert IES (Organizations)
    const iesResult = await this.ingestIesCsv(
      dataset.iesCsvPath,
      iesMeta.encoding,
      iesMeta.delimiter,
      log,
    );

    // Phase 2: Build lightweight lookup map of mec_ies_code -> { id, uf, municipality }
    const iesRows = await this.prisma.organization.findMany({
      where: { mecIesCode: { not: null } },
      select: { id: true, mecIesCode: true, uf: true, municipality: true },
    });
    const iesLookup = new Map<number, { id: string; uf: string | null; municipality: string | null }>();
    for (const row of iesRows) {
      if (row.mecIesCode !== null) {
        iesLookup.set(row.mecIesCode, {
          id: row.id,
          uf: row.uf ? row.uf.trim() : null,
          municipality: row.municipality,
        });
      }
    }
    log(`[MEC Sync] Lookup em memória carregado com ${iesLookup.size} IES oficiais.`);

    // Phase 3: Stream & Batch Upsert Courses (AcademicPrograms)
    const coursesResult = await this.ingestCoursesCsv(
      dataset.coursesCsvPath,
      coursesMeta.encoding,
      coursesMeta.delimiter,
      iesLookup,
      log,
    );

    const durationMs = Date.now() - startedAt;
    const summary: MecSyncSummary = {
      datasetSource: dataset.datasetSource,
      datasetUrl: dataset.datasetUrl,
      iesFile: {
        path: dataset.iesCsvPath,
        sizeBytes: iesStat.size,
        encoding: iesMeta.encoding,
        delimiter: iesMeta.delimiter,
      },
      coursesFile: {
        path: dataset.coursesCsvPath,
        sizeBytes: coursesStat.size,
        encoding: coursesMeta.encoding,
        delimiter: coursesMeta.delimiter,
      },
      iesProcessed: iesResult.processed,
      iesInserted: iesResult.inserted,
      iesUpdated: iesResult.updated,
      coursesProcessed: coursesResult.processed,
      coursesInserted: coursesResult.inserted,
      coursesUpdated: coursesResult.updated,
      coursesSkippedNoIes: coursesResult.skippedNoIes,
      coursesDeduplicated: coursesResult.deduplicated,
      durationMs,
    };

    log(
      `[MEC Sync] Concluído em ${(durationMs / 1000).toFixed(2)}s | ` +
        `IES: ${summary.iesInserted} inseridas, ${summary.iesUpdated} atualizadas (${summary.iesProcessed} processadas) | ` +
        `Cursos: ${summary.coursesInserted} inseridos, ${summary.coursesUpdated} atualizados (${summary.coursesProcessed} únicos processados)`,
    );

    return summary;
  }

  private async resolveDatasetFiles(
    cacheDir: string,
    options: MecSyncOptions,
    log: (msg: string) => void,
  ): Promise<ResolvedDatasetFiles> {
    // 1. Check fresh cached CKAN CSVs first (unless forceDownload)
    const ckanIesPath = path.join(cacheDir, 'emec_ies.csv');
    const ckanCoursesPath = path.join(cacheDir, 'emec_cursos.csv');
    if (
      (await isCacheFresh(ckanIesPath, options.forceDownload)) &&
      (await isCacheFresh(ckanCoursesPath, options.forceDownload))
    ) {
      log('[MEC Sync] Usando cache local válido (< 7 dias) do Portal de Dados Abertos do MEC.');
      return {
        datasetSource: 'mec_ckan',
        datasetUrl: `${MEC_CKAN_BASE}/package_search`,
        iesCsvPath: ckanIesPath,
        coursesCsvPath: ckanCoursesPath,
      };
    }

    // 2. Check fresh cached INEP CSVs (unless forceDownload)
    const cachedInep = await this.findCachedInepCsvs(cacheDir, options.forceDownload);
    if (cachedInep) {
      log(
        `[MEC Sync] Usando cache local válido (< 7 dias) dos Microdados INEP: ${path.basename(cachedInep.iesCsvPath)} e ${path.basename(cachedInep.coursesCsvPath)}`,
      );
      return cachedInep;
    }

    // 3. Primary Source: MEC Open Data CKAN API
    try {
      log('[MEC Sync] Consultando Fonte Primária (CKAN API dadosabertos.mec.gov.br)...');
      const [iesUrl, coursesUrl] = await Promise.all([
        this.discoverCkanCsvUrl('instituicoes+ensino+superior', ['ies', 'instituic']),
        this.discoverCkanCsvUrl('cursos+graduacao', ['curso', 'graduac']),
      ]);

      if (iesUrl && coursesUrl) {
        log(`[MEC Sync] Recursos CKAN localizados:\n  - IES: ${iesUrl}\n  - Cursos: ${coursesUrl}`);
        await this.downloadStream(iesUrl, ckanIesPath, log);
        await this.downloadStream(coursesUrl, ckanCoursesPath, log);
        return {
          datasetSource: 'mec_ckan',
          datasetUrl: `${iesUrl} | ${coursesUrl}`,
          iesCsvPath: ckanIesPath,
          coursesCsvPath: ckanCoursesPath,
        };
      }
      log('[MEC Sync] CKAN não retornou pares CSV diretos de IES e Cursos; acionando fallback INEP.');
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      log(`[MEC Sync] Fonte Primária CKAN indisponível (${message}). Acionando Fallback Automático INEP...`);
    }

    // 4. Secondary Source / Automatic Fallback: INEP Censo da Educação Superior Microdata
    const candidateYears = options.inepYear
      ? [options.inepYear]
      : process.env.MEC_INEP_YEAR
        ? [process.env.MEC_INEP_YEAR]
        : [...INEP_MICRODADOS_YEARS];

    let lastError: unknown = null;
    for (const year of candidateYears) {
      const zipUrl = `https://download.inep.gov.br/microdados/microdados_censo_da_educacao_superior_${year}.zip`;
      const zipPath = path.join(cacheDir, `microdados_censo_da_educacao_superior_${year}.zip`);

      try {
        if (!(await isCacheFresh(zipPath, options.forceDownload))) {
          log(`[MEC Sync] Baixando Microdados INEP ${year} via stream: ${zipUrl}`);
          await this.downloadStream(zipUrl, zipPath, log);
        } else {
          log(`[MEC Sync] Reutilizando ZIP INEP ${year} em cache: ${path.basename(zipPath)}`);
        }

        const extracted = await this.extractInepCsvsFromZip(zipPath, cacheDir, year, zipUrl, log);
        return extracted;
      } catch (err) {
        lastError = err;
        log(
          `[MEC Sync] Falha ao processar Microdados INEP ${year}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    throw new Error(
      `Não foi possível obter os dados oficiais do MEC/INEP: ${lastError instanceof Error ? lastError.message : 'todas as fontes falharam'}`,
    );
  }

  private async findCachedInepCsvs(
    cacheDir: string,
    forceDownload?: boolean,
  ): Promise<ResolvedDatasetFiles | null> {
    if (forceDownload) return null;
    try {
      const entries = await readdir(cacheDir);
      const iesFiles = entries
        .filter((f) => /^MICRODADOS_(?:CADASTRO|ED_SUP)_IES_\d{4}\.CSV$/i.test(f))
        .sort()
        .reverse();
      const courseFiles = entries
        .filter((f) => /^MICRODADOS_CADASTRO_CURSOS_\d{4}\.CSV$/i.test(f))
        .sort()
        .reverse();

      if (iesFiles.length === 0 || courseFiles.length === 0) return null;

      const iesCsvPath = path.join(cacheDir, iesFiles[0]!);
      const coursesCsvPath = path.join(cacheDir, courseFiles[0]!);
      if (
        (await isCacheFresh(iesCsvPath, false)) &&
        (await isCacheFresh(coursesCsvPath, false))
      ) {
        const yearMatch = iesFiles[0]!.match(/(\d{4})/);
        const year = yearMatch ? yearMatch[1] : '2023';
        return {
          datasetSource: 'inep_microdados',
          datasetUrl: `https://download.inep.gov.br/microdados/microdados_censo_da_educacao_superior_${year}.zip`,
          iesCsvPath,
          coursesCsvPath,
        };
      }
      return null;
    } catch {
      return null;
    }
  }

  private async discoverCkanCsvUrl(query: string, keywords: string[]): Promise<string | null> {
    const url = `${MEC_CKAN_BASE}/package_search?q=${query}&rows=10`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'EmentarisCatalogSync/1.0 (+https://ementaris.org)',
        },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(`Resposta não-JSON (${contentType || 'desconhecido'})`);
      }
      const payload = (await res.json()) as CkanSearchResponse;
      if (!payload.success || !payload.result?.results?.length) {
        return null;
      }

      const candidates: Array<{ url: string; score: number }> = [];
      for (const pkg of payload.result.results) {
        for (const resource of pkg.resources || []) {
          const fmt = (resource.format || '').toUpperCase();
          const resUrl = resource.url || '';
          if (!resUrl) continue;
          if (fmt !== 'CSV' && !resUrl.toLowerCase().endsWith('.csv')) continue;

          const haystack = `${pkg.name || ''} ${pkg.title || ''} ${resource.name || ''} ${resUrl}`.toLowerCase();
          let score = 0;
          for (const kw of keywords) {
            if (haystack.includes(kw)) score += 2;
          }
          if (haystack.includes('emec') || haystack.includes('e-mec')) score += 3;
          candidates.push({ url: resUrl, score });
        }
      }

      candidates.sort((a, b) => b.score - a.score);
      return candidates[0]?.url ?? null;
    } finally {
      clearTimeout(timer);
    }
  }

  private async downloadStream(
    url: string,
    destPath: string,
    log: (msg: string) => void,
  ): Promise<void> {
    const tempPath = `${destPath}.part`;
    const { rename } = await import('node:fs/promises');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5 * 60 * 1000);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'EmentarisCatalogSync/1.0 (+https://ementaris.org)',
        },
      });
      if (!res.ok || !res.body) {
        throw new Error(`Download falhou com HTTP ${res.status} em ${url}`);
      }

      const contentLength = Number(res.headers.get('content-length') || 0);
      if (contentLength > 0) {
        log(`[MEC Sync] Tamanho remoto: ${(contentLength / 1024 / 1024).toFixed(2)} MB`);
      }

      const nodeReadable = Readable.fromWeb(res.body as unknown as import('node:stream/web').ReadableStream);
      await pipeline(nodeReadable, createWriteStream(tempPath));
      await rename(tempPath, destPath);
      return;
    } catch (err) {
      const causeCode =
        err && typeof err === 'object' && 'cause' in err && err.cause && typeof err.cause === 'object' && 'code' in err.cause
          ? String((err.cause as { code?: unknown }).code)
          : '';
      if (causeCode !== 'UNABLE_TO_VERIFY_LEAF_SIGNATURE') {
        throw err;
      }
      log(
        `[MEC Sync] Cadeia TLS intermediária incompleta no Node OpenSSL (${causeCode}); usando curl com trust store do sistema...`,
      );
      await execFileAsync(
        'curl',
        ['-fSL', '--retry', '3', '--connect-timeout', '20', '--max-time', '300', '-o', tempPath, url],
        { maxBuffer: 5 * 1024 * 1024 },
      );
      await rename(tempPath, destPath);
    } finally {
      clearTimeout(timer);
    }
  }

  private async extractInepCsvsFromZip(
    zipPath: string,
    cacheDir: string,
    year: string,
    zipUrl: string,
    log: (msg: string) => void,
  ): Promise<ResolvedDatasetFiles> {
    log(`[MEC Sync] Inspecionando conteúdo do ZIP INEP ${year}...`);
    const { stdout } = await execFileAsync('unzip', ['-Z1', zipPath], {
      maxBuffer: 10 * 1024 * 1024,
    });
    const entries = stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    const iesEntry = entries.find((e) => /MICRODADOS_(?:CADASTRO|ED_SUP)_IES_\d{4}\.CSV$/i.test(e));
    const coursesEntry = entries.find((e) => /MICRODADOS_CADASTRO_CURSOS_\d{4}\.CSV$/i.test(e));

    if (!iesEntry || !coursesEntry) {
      throw new Error(
        `Arquivos MICRODADOS_CADASTRO_IES/CURSOS não encontrados no ZIP ${path.basename(zipPath)}`,
      );
    }

    log(`[MEC Sync] Extraindo ${path.basename(iesEntry)} e ${path.basename(coursesEntry)}...`);
    await execFileAsync('unzip', ['-o', '-j', zipPath, iesEntry, coursesEntry, '-d', cacheDir], {
      maxBuffer: 10 * 1024 * 1024,
    });

    const iesCsvPath = path.join(cacheDir, path.basename(iesEntry));
    const coursesCsvPath = path.join(cacheDir, path.basename(coursesEntry));

    // Refresh mtime so 7-day cache check uses extraction time rather than ZIP archive mtime
    const { utimes } = await import('node:fs/promises');
    const now = new Date();
    await Promise.all([utimes(iesCsvPath, now, now), utimes(coursesCsvPath, now, now)]);

    return {
      datasetSource: 'inep_microdados',
      datasetUrl: zipUrl,
      iesCsvPath,
      coursesCsvPath,
    };
  }

  private async ingestIesCsv(
    filePath: string,
    encoding: 'utf8' | 'latin1',
    delimiter: ';' | ',',
    log: (msg: string) => void,
  ): Promise<{ processed: number; inserted: number; updated: number }> {
    const rl = readline.createInterface({
      input: createReadStream(filePath, { encoding }),
      crlfDelay: Infinity,
    });

    let headerIndex: Map<string, number> | null = null;
    const seenCodes = new Set<number>();
    let batch: ParsedIesRow[] = [];
    let lineCount = 0;
    let processed = 0;
    let inserted = 0;
    let updated = 0;

    for await (const rawLine of rl) {
      if (!rawLine || !rawLine.trim()) continue;
      if (!headerIndex) {
        const headers = parseCsvLine(rawLine, delimiter).map(normalizeHeader);
        headerIndex = new Map<string, number>();
        headers.forEach((h, idx) => {
          if (!headerIndex!.has(h)) headerIndex!.set(h, idx);
        });
        continue;
      }

      lineCount += 1;
      const cols = parseCsvLine(rawLine, delimiter);
      const mecIesCode = parseIntSafe(
        getColumn(cols, headerIndex, 'CO_IES', 'CODIGO_DA_IES', 'COD_IES', 'CODIGO_IES'),
      );
      const name = cleanStr(
        getColumn(cols, headerIndex, 'NO_IES', 'NOME_DA_IES', 'NOME_IES'),
        255,
      );
      if (!mecIesCode || !name || seenCodes.has(mecIesCode)) {
        continue;
      }
      seenCodes.add(mecIesCode);

      const acronym = cleanStr(
        getColumn(cols, headerIndex, 'SG_IES', 'SIGLA', 'SIGLA_DA_IES', 'SIGLA_IES'),
        64,
      );
      const category = mapAdminCategory(
        getColumn(
          cols,
          headerIndex,
          'TP_CATEGORIA_ADMINISTRATIVA',
          'CATEGORIA_ADMINISTRATIVA',
          'CATEGORIA_DA_IES',
        ),
      );
      const organizationType = mapOrganizationType(
        getColumn(
          cols,
          headerIndex,
          'TP_ORGANIZACAO_ACADEMICA',
          'ORGANIZACAO_ACADEMICA',
        ),
      );
      const uf = cleanStr(
        getColumn(cols, headerIndex, 'SG_UF_IES', 'SG_UF', 'UF', 'SIGLA_UF'),
        2,
      )?.toUpperCase() ?? null;
      const municipality = cleanStr(
        getColumn(cols, headerIndex, 'NO_MUNICIPIO_IES', 'NO_MUNICIPIO', 'MUNICIPIO'),
        200,
      );
      const municipalityIbgeCode = cleanStr(
        getColumn(cols, headerIndex, 'CO_MUNICIPIO_IES', 'CO_MUNICIPIO', 'CODIGO_MUNICIPIO'),
        20,
      );
      const status = mapStatus(
        getColumn(cols, headerIndex, 'SITUACAO_IES', 'IN_SITUACAO_IES', 'SITUACAO'),
      );

      batch.push({
        mecIesCode,
        name,
        slug: slugify(acronym ? `${acronym}-${name}` : name, mecIesCode),
        acronym,
        category,
        organizationType,
        uf,
        municipality,
        municipalityIbgeCode,
        status,
        source: 'mec_open_data',
      });

      if (batch.length >= BATCH_SIZE) {
        const res = await this.flushIesBatch(batch);
        processed += batch.length;
        inserted += res.inserted;
        updated += res.updated;
        batch = [];
      }

      if (lineCount % PROGRESS_INTERVAL === 0) {
        log(`[MEC Sync][IES] ${lineCount} linhas lidas (${inserted} inseridas, ${updated} atualizadas)...`);
      }
    }

    if (batch.length > 0) {
      const res = await this.flushIesBatch(batch);
      processed += batch.length;
      inserted += res.inserted;
      updated += res.updated;
    }

    log(`[MEC Sync][IES] Finalizado: ${processed} IES (${inserted} inseridas, ${updated} atualizadas).`);
    return { processed, inserted, updated };
  }

  private async flushIesBatch(
    rows: ParsedIesRow[],
  ): Promise<{ inserted: number; updated: number }> {
    const ids = rows.map((r) => `mec_ies_${r.mecIesCode}`);
    const names = rows.map((r) => r.name);
    const slugs = rows.map((r) => r.slug);
    const codes = rows.map((r) => r.mecIesCode);
    const acronyms = rows.map((r) => r.acronym);
    const categories = rows.map((r) => r.category);
    const orgTypes = rows.map((r) => r.organizationType);
    const ufs = rows.map((r) => r.uf);
    const municipalities = rows.map((r) => r.municipality);
    const ibgeCodes = rows.map((r) => r.municipalityIbgeCode);
    const statuses = rows.map((r) => r.status);
    const sources = rows.map((r) => r.source);

    const results = await this.prisma.$transaction(async (tx) => {
      return (tx as PrismaClient).$queryRawUnsafe<Array<{ inserted: boolean }>>(
        `
        INSERT INTO "organizations" (
          "id", "name", "slug", "type", "mec_ies_code", "acronym", "category",
          "organization_type", "uf", "municipality", "municipality_ibge_code",
          "status", "source", "is_demo", "created_at", "updated_at"
        )
        SELECT
          t.id, t.name, t.slug, 'UNIVERSITY'::"OrganizationType", t.mec_ies_code,
          t.acronym, t.category, t.organization_type, t.uf, t.municipality,
          t.municipality_ibge_code, t.status, t.source, false, NOW(), NOW()
        FROM UNNEST(
          $1::text[], $2::text[], $3::text[], $4::int[], $5::text[],
          $6::text[], $7::text[], $8::char(2)[], $9::text[], $10::text[],
          $11::text[], $12::text[]
        ) AS t(
          id, name, slug, mec_ies_code, acronym, category,
          organization_type, uf, municipality, municipality_ibge_code,
          status, source
        )
        ON CONFLICT ("mec_ies_code") DO UPDATE SET
          "name" = EXCLUDED."name",
          "acronym" = EXCLUDED."acronym",
          "category" = EXCLUDED."category",
          "organization_type" = EXCLUDED."organization_type",
          "uf" = EXCLUDED."uf",
          "municipality" = EXCLUDED."municipality",
          "municipality_ibge_code" = EXCLUDED."municipality_ibge_code",
          "status" = EXCLUDED."status",
          "source" = EXCLUDED."source",
          "updated_at" = NOW()
        RETURNING (xmax = 0) AS inserted;
        `,
        ids,
        names,
        slugs,
        codes,
        acronyms,
        categories,
        orgTypes,
        ufs,
        municipalities,
        ibgeCodes,
        statuses,
        sources,
      );
    });

    let inserted = 0;
    let updated = 0;
    for (const r of results) {
      if (r.inserted) inserted += 1;
      else updated += 1;
    }
    return { inserted, updated };
  }

  private async ingestCoursesCsv(
    filePath: string,
    encoding: 'utf8' | 'latin1',
    delimiter: ';' | ',',
    iesLookup: Map<number, { id: string; uf: string | null; municipality: string | null }>,
    log: (msg: string) => void,
  ): Promise<{
    processed: number;
    inserted: number;
    updated: number;
    skippedNoIes: number;
    deduplicated: number;
  }> {
    const rl = readline.createInterface({
      input: createReadStream(filePath, { encoding }),
      crlfDelay: Infinity,
    });

    let headerIndex: Map<string, number> | null = null;
    const seenCourseCodes = new Set<number>();
    let batch: Array<ParsedCourseRow & { organizationId: string }> = [];
    let lineCount = 0;
    let processed = 0;
    let inserted = 0;
    let updated = 0;
    let skippedNoIes = 0;
    let deduplicated = 0;

    for await (const rawLine of rl) {
      if (!rawLine || !rawLine.trim()) continue;
      if (!headerIndex) {
        const headers = parseCsvLine(rawLine, delimiter).map(normalizeHeader);
        headerIndex = new Map<string, number>();
        headers.forEach((h, idx) => {
          if (!headerIndex!.has(h)) headerIndex!.set(h, idx);
        });
        continue;
      }

      lineCount += 1;
      const cols = parseCsvLine(rawLine, delimiter);
      const mecCourseCode = parseIntSafe(
        getColumn(cols, headerIndex, 'CO_CURSO', 'CODIGO_DO_CURSO', 'COD_CURSO', 'CODIGO_CURSO'),
      );
      const mecIesCode = parseIntSafe(
        getColumn(cols, headerIndex, 'CO_IES', 'CODIGO_DA_IES', 'COD_IES', 'CODIGO_IES'),
      );
      const name = cleanStr(
        getColumn(cols, headerIndex, 'NO_CURSO', 'NOME_DO_CURSO', 'NOME_CURSO'),
        255,
      );

      if (!mecCourseCode || !mecIesCode || !name) {
        continue;
      }

      if (seenCourseCodes.has(mecCourseCode)) {
        deduplicated += 1;
        if (lineCount % PROGRESS_INTERVAL === 0) {
          log(
            `[MEC Sync][Cursos] ${lineCount} linhas lidas (${inserted} inseridos, ${updated} atualizados, ${deduplicated} polos deduplicados)...`,
          );
        }
        continue;
      }

      const ies = iesLookup.get(mecIesCode);
      if (!ies) {
        skippedNoIes += 1;
        continue;
      }

      seenCourseCodes.add(mecCourseCode);

      const degree = mapDegree(
        getColumn(cols, headerIndex, 'TP_GRAU_ACADEMICO', 'GRAU', 'GRAU_ACADEMICO'),
      );
      const modality = mapModality(
        getColumn(cols, headerIndex, 'TP_MODALIDADE_ENSINO', 'MODALIDADE', 'MODALIDADE_ENSINO'),
      );

      const cineResolution = mapCineToEmentarisArea({
        cineGeneralCode: getColumn(cols, headerIndex, 'CO_CINE_AREA_GERAL'),
        cineGeneralName: getColumn(cols, headerIndex, 'NO_CINE_AREA_GERAL', 'AREA_GERAL'),
        cineSpecificCode: getColumn(cols, headerIndex, 'CO_CINE_AREA_ESPECIFICA'),
        cineSpecificName: getColumn(cols, headerIndex, 'NO_CINE_AREA_ESPECIFICA', 'AREA_ESPECIFICA'),
        cineDetailedCode: getColumn(cols, headerIndex, 'CO_CINE_AREA_DETALHADA'),
        cineDetailedName: getColumn(cols, headerIndex, 'NO_CINE_AREA_DETALHADA', 'AREA_DETALHADA'),
        cineLabelCode: getColumn(cols, headerIndex, 'CO_CINE_ROTULO'),
        cineLabelName: getColumn(cols, headerIndex, 'NO_CINE_ROTULO', 'AREA_CINE'),
        courseName: name,
      });

      const uf =
        cleanStr(getColumn(cols, headerIndex, 'SG_UF', 'UF', 'SG_UF_CURSO'), 2)?.toUpperCase() ??
        ies.uf;
      const municipality =
        cleanStr(
          getColumn(cols, headerIndex, 'NO_MUNICIPIO', 'MUNICIPIO', 'NO_MUNICIPIO_CURSO'),
          200,
        ) ?? ies.municipality;
      const status = mapStatus(
        getColumn(cols, headerIndex, 'SITUACAO_CURSO', 'SITUACAO', 'TP_SITUACAO'),
      );

      batch.push({
        organizationId: ies.id,
        mecCourseCode,
        mecIesCode,
        name,
        degree,
        degreeLevel: degree || 'Graduação',
        modality,
        cineAreaCode: cineResolution.cineAreaCode?.slice(0, 32) ?? null,
        cineAreaName: cineResolution.cineAreaName?.slice(0, 255) ?? null,
        ementarisAreaSlug: cineResolution.ementarisAreaSlug,
        uf,
        municipality,
        status,
        source: 'mec_open_data',
      });

      if (batch.length >= BATCH_SIZE) {
        const res = await this.flushCoursesBatch(batch);
        processed += batch.length;
        inserted += res.inserted;
        updated += res.updated;
        batch = [];
      }

      if (lineCount % PROGRESS_INTERVAL === 0) {
        log(
          `[MEC Sync][Cursos] ${lineCount} linhas lidas (${inserted} inseridos, ${updated} atualizados, ${deduplicated} polos deduplicados)...`,
        );
      }
    }

    if (batch.length > 0) {
      const res = await this.flushCoursesBatch(batch);
      processed += batch.length;
      inserted += res.inserted;
      updated += res.updated;
    }

    log(
      `[MEC Sync][Cursos] Finalizado: ${processed} cursos únicos (${inserted} inseridos, ${updated} atualizados, ${deduplicated} linhas de polos EAD deduplicadas, ${skippedNoIes} sem IES).`,
    );

    return { processed, inserted, updated, skippedNoIes, deduplicated };
  }

  private async flushCoursesBatch(
    rows: Array<ParsedCourseRow & { organizationId: string }>,
  ): Promise<{ inserted: number; updated: number }> {
    const ids = rows.map((r) => `mec_course_${r.mecCourseCode}`);
    const orgIds = rows.map((r) => r.organizationId);
    const codes = rows.map((r) => `MEC-${r.mecCourseCode}`);
    const names = rows.map((r) => r.name);
    const degreeLevels = rows.map((r) => r.degreeLevel);
    const mecCourseCodes = rows.map((r) => r.mecCourseCode);
    const degrees = rows.map((r) => r.degree);
    const modalities = rows.map((r) => r.modality);
    const cineCodes = rows.map((r) => r.cineAreaCode);
    const cineNames = rows.map((r) => r.cineAreaName);
    const areaSlugs = rows.map((r) => r.ementarisAreaSlug);
    const ufs = rows.map((r) => r.uf);
    const municipalities = rows.map((r) => r.municipality);
    const statuses = rows.map((r) => r.status);
    const sources = rows.map((r) => r.source);

    const results = await this.prisma.$transaction(async (tx) => {
      return (tx as PrismaClient).$queryRawUnsafe<Array<{ inserted: boolean }>>(
        `
        INSERT INTO "academic_programs" (
          "id", "organization_id", "code", "name", "degree_level",
          "mec_course_code", "degree", "modality", "cine_area_code",
          "cine_area_name", "ementaris_area_slug", "uf", "municipality",
          "status", "source", "created_at", "updated_at"
        )
        SELECT
          t.id, t.organization_id, t.code, t.name, t.degree_level,
          t.mec_course_code, t.degree, t.modality, t.cine_area_code,
          t.cine_area_name, t.ementaris_area_slug, t.uf, t.municipality,
          t.status, t.source, NOW(), NOW()
        FROM UNNEST(
          $1::text[], $2::text[], $3::text[], $4::text[], $5::text[],
          $6::int[], $7::text[], $8::text[], $9::text[], $10::text[],
          $11::text[], $12::char(2)[], $13::text[], $14::text[], $15::text[]
        ) AS t(
          id, organization_id, code, name, degree_level,
          mec_course_code, degree, modality, cine_area_code,
          cine_area_name, ementaris_area_slug, uf, municipality,
          status, source
        )
        ON CONFLICT ("mec_course_code") DO UPDATE SET
          "organization_id" = EXCLUDED."organization_id",
          "name" = EXCLUDED."name",
          "degree_level" = EXCLUDED."degree_level",
          "degree" = EXCLUDED."degree",
          "modality" = EXCLUDED."modality",
          "cine_area_code" = EXCLUDED."cine_area_code",
          "cine_area_name" = EXCLUDED."cine_area_name",
          "ementaris_area_slug" = EXCLUDED."ementaris_area_slug",
          "uf" = EXCLUDED."uf",
          "municipality" = EXCLUDED."municipality",
          "status" = EXCLUDED."status",
          "source" = EXCLUDED."source",
          "updated_at" = NOW()
        RETURNING (xmax = 0) AS inserted;
        `,
        ids,
        orgIds,
        codes,
        names,
        degreeLevels,
        mecCourseCodes,
        degrees,
        modalities,
        cineCodes,
        cineNames,
        areaSlugs,
        ufs,
        municipalities,
        statuses,
        sources,
      );
    });

    let inserted = 0;
    let updated = 0;
    for (const r of results) {
      if (r.inserted) inserted += 1;
      else updated += 1;
    }
    return { inserted, updated };
  }

  async bootstrapFromBundledSnapshot(): Promise<{
    bootstrapped: boolean;
    iesCount: number;
    coursesCount: number;
    durationMs: number;
  }> {
    const startTime = Date.now();
    const existingCount = await this.prisma.organization.count({
      where: { mecIesCode: { not: null } },
    });

    if (existingCount > 0) {
      return {
        bootstrapped: false,
        iesCount: existingCount,
        coursesCount: await this.prisma.academicProgram.count({ where: { mecCourseCode: { not: null } } }),
        durationMs: Date.now() - startTime,
      };
    }

    const findFile = (filename: string): string | null => {
      const candidates = [
        path.join(__dirname, 'data', filename),
        path.join(__dirname, '../catalog/data', filename),
        path.join(process.cwd(), 'apps/api/dist/catalog/data', filename),
        path.join(process.cwd(), 'apps/api/src/catalog/data', filename),
        path.join(process.cwd(), 'dist/catalog/data', filename),
        path.join(process.cwd(), 'src/catalog/data', filename),
      ];
      for (const c of candidates) {
        if (existsSync(c)) return c;
      }
      return null;
    };

    const iesPath = findFile('mec-ies.json.gz');
    const coursesPath = findFile('mec-courses.json.gz');

    if (!iesPath || !coursesPath) {
      this.logger.warn(
        `Arquivos de snapshot e-MEC comprimidos não encontrados (iesPath=${iesPath}, coursesPath=${coursesPath}). Pulando bootstrap inicial.`,
      );
      return { bootstrapped: false, iesCount: 0, coursesCount: 0, durationMs: Date.now() - startTime };
    }

    this.logger.log(`Carregando snapshot de IES de ${iesPath}...`);
    const iesRaw = gunzipSync(readFileSync(iesPath)).toString('utf-8');
    const iesList = JSON.parse(iesRaw) as Array<ParsedIesRow>;

    this.logger.log(`Inserindo ${iesList.length} IES e-MEC no banco...`);
    for (let i = 0; i < iesList.length; i += 500) {
      const batch = iesList.slice(i, i + 500);
      await this.flushIesBatch(batch);
    }

    this.logger.log(`Carregando snapshot de Cursos de ${coursesPath}...`);
    const coursesRaw = gunzipSync(readFileSync(coursesPath)).toString('utf-8');
    const coursesList = JSON.parse(coursesRaw) as Array<ParsedCourseRow & { organizationId: string }>;

    this.logger.log(`Inserindo ${coursesList.length} Cursos de Graduação e-MEC no banco...`);
    for (let i = 0; i < coursesList.length; i += 1000) {
      const batch = coursesList.slice(i, i + 1000);
      await this.flushCoursesBatch(batch);
    }

    const durationMs = Date.now() - startTime;
    this.logger.log(
      `✅ Catálogo oficial e-MEC inicializado com sucesso: ${iesList.length} IES e ${coursesList.length} Cursos em ${(durationMs / 1000).toFixed(2)}s!`,
    );

    return {
      bootstrapped: true,
      iesCount: iesList.length,
      coursesCount: coursesList.length,
      durationMs,
    };
  }
}
