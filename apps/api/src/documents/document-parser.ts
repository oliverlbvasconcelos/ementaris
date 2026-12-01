import type {
  CurriculumDiffSummary,
  DiffModifiedField,
  DocumentFormat,
  ExtractedComponentCandidate,
} from '@ementaris/types';
import ExcelJS from 'exceljs';
import mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';

import { getMaxDocumentBytes } from '../common/runtime-config';

export const MAX_DOCUMENT_BYTES = getMaxDocumentBytes();

const ALLOWED_EXTENSIONS: Record<string, DocumentFormat> = {
  '.pdf': 'PDF',
  '.docx': 'DOCX',
  '.csv': 'CSV',
  '.xlsx': 'XLSX',
};

const ALLOWED_MIMES: Record<DocumentFormat, string[]> = {
  PDF: ['application/pdf'],
  DOCX: [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/octet-stream',
  ],
  CSV: ['text/csv', 'application/csv', 'text/plain', 'application/vnd.ms-excel'],
  XLSX: [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/octet-stream',
  ],
};

export function validateAndDetectFormat(
  fileName: string,
  mimeType: string,
  buffer: Buffer,
): DocumentFormat {
  if (!buffer || buffer.length === 0) {
    throw new Error('Uploaded file is empty');
  }
  if (buffer.length > MAX_DOCUMENT_BYTES) {
    throw new Error(`File exceeds maximum allowed size of ${MAX_DOCUMENT_BYTES} bytes`);
  }

  const lowerName = fileName.toLowerCase();
  const ext = Object.keys(ALLOWED_EXTENSIONS).find((e) => lowerName.endsWith(e));
  const format = ext ? ALLOWED_EXTENSIONS[ext] : undefined;
  if (!format) {
    throw new Error('Unsupported file extension. Allowed: .pdf, .docx, .csv, .xlsx');
  }

  const normalizedMime = (mimeType.toLowerCase().split(';')[0] ?? '').trim();
  if (!ALLOWED_MIMES[format].includes(normalizedMime)) {
    throw new Error(`Invalid MIME type "${mimeType}" for ${format} file`);
  }

  // Magic-byte verification
  if (format === 'PDF') {
    const header = buffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      throw new Error('Invalid PDF signature');
    }
  } else if (format === 'DOCX' || format === 'XLSX') {
    const isZip = buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b;
    if (!isZip) {
      throw new Error(`Invalid ${format} archive signature`);
    }
  } else if (format === 'CSV') {
    const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
    if (sample.includes(0x00)) {
      throw new Error('Invalid CSV: binary null bytes detected');
    }
  }

  return format;
}

export interface ParsedDocumentResult {
  rawText: string;
  detectedProgramName: string | null;
  detectedVersionCode: string | null;
  items: ExtractedComponentCandidate[];
  overallConfidence: number;
  warnings: string[];
}

export async function parseDocumentBuffer(
  format: DocumentFormat,
  buffer: Buffer,
): Promise<ParsedDocumentResult> {
  if (format === 'CSV') {
    const text = buffer.toString('utf8');
    return parseCsvText(text);
  }
  if (format === 'XLSX') {
    return parseXlsxBuffer(buffer);
  }
  if (format === 'DOCX') {
    const result = await mammoth.extractRawText({ buffer });
    return parseUnstructuredText(result.value ?? '');
  }
  const parser = new PDFParse({ data: buffer });
  try {
    const pdf = await parser.getText();
    return parseUnstructuredText(pdf.text ?? '');
  } finally {
    await parser.destroy().catch(() => undefined);
  }
}

function normalizeHeader(h: string): string {
  return h
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function mapRowToCandidate(
  row: Record<string, string>,
  rowIndex: number,
): ExtractedComponentCandidate | null {
  const get = (...keys: string[]): string => {
    for (const k of keys) {
      if (row[k] !== undefined && row[k].trim() !== '') {
        return row[k].trim();
      }
    }
    return '';
  };

  const code = get('code', 'codigo', 'cod', 'sigla').toUpperCase();
  const name = get('name', 'nome', 'disciplina', 'componente', 'component', 'title');
  if (!code && !name) {
    return null;
  }

  const uncertainties: string[] = [];
  const rawSem = get('semester', 'semestre', 'periodo', 'period');
  const parsedSem = Number.parseInt(rawSem, 10);
  const semester = Number.isFinite(parsedSem) && parsedSem > 0 ? parsedSem : 1;
  if (!rawSem || !Number.isFinite(parsedSem)) {
    uncertainties.push('Semestre não informado; assumido 1º semestre.');
  }

  const rawHours = get('workload_hours', 'workloadhours', 'workload', 'carga_horaria', 'ch', 'hours');
  const parsedHours = Number.parseInt(rawHours.replace(/[^\d]/g, ''), 10);
  const workloadHours = Number.isFinite(parsedHours) && parsedHours > 0 ? parsedHours : 60;
  if (!rawHours || !Number.isFinite(parsedHours)) {
    uncertainties.push('Carga horária não informada; assumido 60h.');
  }

  const rawCredits = get('credits', 'creditos', 'cr');
  const parsedCredits = Number.parseInt(rawCredits, 10);
  const credits = Number.isFinite(parsedCredits) && parsedCredits >= 0 ? parsedCredits : Math.round(workloadHours / 15);

  const syllabus = get('syllabus', 'ementa', 'descricao', 'description');
  if (!syllabus) {
    uncertainties.push('Ementa ausente; revisão humana necessária.');
  }

  const objectives = get('objectives', 'objetivos') || null;
  const bibliography = get('bibliography', 'bibliografia', 'referencias') || null;
  const prereqRaw = get('prerequisites', 'pre_requisitos', 'prerequisitos', 'prereqs');
  const prerequisitesCodes = prereqRaw
    ? prereqRaw
        .split(/[;,|]/)
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean)
    : [];

  const finalCode = code || `COMP-${String(rowIndex + 1).padStart(3, '0')}`;
  if (!code) {
    uncertainties.push('Código da disciplina ausente; código provisório gerado.');
  }

  const confidence = Math.max(0.2, Number((1 - uncertainties.length * 0.18).toFixed(2)));

  return {
    code: finalCode,
    name: name || finalCode,
    semester,
    workloadHours,
    credits,
    syllabus: syllabus || 'Ementa pendente de revisão.',
    objectives,
    bibliography,
    prerequisitesCodes,
    confidence,
    evidence: `Linha ${rowIndex + 1}: ${finalCode} — ${name || '(sem nome)'}`,
    uncertainties,
  };
}

export function parseCsvText(rawText: string): ParsedDocumentResult {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return {
      rawText,
      detectedProgramName: null,
      detectedVersionCode: null,
      items: [],
      overallConfidence: 0,
      warnings: ['CSV não possui cabeçalho e linhas de dados suficientes.'],
    };
  }

  const firstLine = lines[0] ?? '';
  const delimiter = (firstLine.match(/;/g)?.length ?? 0) >= (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const headers = splitCsvLine(firstLine, delimiter).map(normalizeHeader);

  const items: ExtractedComponentCandidate[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const values = splitCsvLine(lines[i] ?? '', delimiter);
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = values[idx] ?? '';
    });
    const candidate = mapRowToCandidate(row, i);
    if (candidate) {
      items.push(candidate);
    }
  }

  const overallConfidence =
    items.length > 0
      ? Number((items.reduce((acc, item) => acc + item.confidence, 0) / items.length).toFixed(2))
      : 0;

  return {
    rawText,
    detectedProgramName: null,
    detectedVersionCode: null,
    items,
    overallConfidence,
    warnings: items.length === 0 ? ['Nenhuma disciplina reconhecida no CSV.'] : [],
  };
}

async function parseXlsxBuffer(buffer: Buffer): Promise<ParsedDocumentResult> {
  const workbook = new ExcelJS.Workbook();
  // @ts-expect-error ExcelJS accepts Node Buffer at runtime
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets.find((ws) => ws.rowCount > 1);
  if (!sheet) {
    return {
      rawText: '',
      detectedProgramName: null,
      detectedVersionCode: null,
      items: [],
      overallConfidence: 0,
      warnings: ['Planilha XLSX sem abas com dados.'],
    };
  }

  const rowsText: string[] = [];
  const headerRow = sheet.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell((cell, colNumber) => {
    headers[colNumber] = normalizeHeader(String(cell.value ?? ''));
  });
  rowsText.push(headers.filter(Boolean).join(' | '));

  const items: ExtractedComponentCandidate[] = [];
  for (let r = 2; r <= sheet.rowCount; r += 1) {
    const rowObj = sheet.getRow(r);
    const record: Record<string, string> = {};
    const lineCells: string[] = [];
    rowObj.eachCell((cell, colNumber) => {
      const key = headers[colNumber];
      const val = String(cell.value ?? '').trim();
      if (key) record[key] = val;
      if (val) lineCells.push(val);
    });
    if (lineCells.length > 0) {
      rowsText.push(lineCells.join(' | '));
    }
    const candidate = mapRowToCandidate(record, r - 1);
    if (candidate) {
      items.push(candidate);
    }
  }

  const overallConfidence =
    items.length > 0
      ? Number((items.reduce((acc, item) => acc + item.confidence, 0) / items.length).toFixed(2))
      : 0;

  return {
    rawText: rowsText.join('\n'),
    detectedProgramName: sheet.name || null,
    detectedVersionCode: null,
    items,
    overallConfidence,
    warnings: items.length === 0 ? ['Nenhuma disciplina reconhecida na planilha XLSX.'] : [],
  };
}

export function parseUnstructuredText(rawText: string): ParsedDocumentResult {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n').map((l) => l.trim()).filter(Boolean);

  let detectedProgramName: string | null = null;
  let detectedVersionCode: string | null = null;

  for (const line of lines.slice(0, 20)) {
    const progMatch = line.match(/^(?:curso|programa|program)\s*:\s*(.+)$/i);
    if (progMatch?.[1] && !detectedProgramName) {
      detectedProgramName = progMatch[1].trim();
    }
    const verMatch = line.match(/^(?:vers[aã]o|ppc|version)\s*:\s*(.+)$/i);
    if (verMatch?.[1] && !detectedVersionCode) {
      detectedVersionCode = verMatch[1].trim();
    }
  }

  // Pattern 1: Structured line "CODE - Name (60h, 1º semestre)" or "CODE | Name | 60h | ..."
  const items: ExtractedComponentCandidate[] = [];
  const warnings: string[] = [];

  const headerRegex = /^([A-Z]{2,8}\d{2,5})\s*[-–|:]\s*(.+?)(?:\s*\((\d+)\s*h(?:oras)?(?:,\s*(\d+)[º°]?\s*sem(?:estre)?)?\))?$/i;

  let current: ExtractedComponentCandidate | null = null;

  const flushCurrent = () => {
    if (!current) return;
    if (!current.syllabus || current.syllabus === 'Ementa pendente de revisão.') {
      current.uncertainties.push('Ementa não encontrada explicitamente no bloco.');
      current.confidence = Math.max(0.25, Number((current.confidence - 0.15).toFixed(2)));
    }
    items.push(current);
    current = null;
  };

  for (const line of lines) {
    const match = line.match(headerRegex);
    if (match?.[1] && match[2]) {
      flushCurrent();
      const code = match[1].toUpperCase();
      const name = match[2].trim();
      const hours = match[3] ? Number.parseInt(match[3], 10) : 60;
      const sem = match[4] ? Number.parseInt(match[4], 10) : 1;
      const uncertainties: string[] = [];
      if (!match[3]) uncertainties.push('Carga horária inferida (60h).');
      if (!match[4]) uncertainties.push('Semestre inferido (1º).');

      current = {
        code,
        name,
        semester: sem,
        workloadHours: hours,
        credits: Math.round(hours / 15),
        syllabus: 'Ementa pendente de revisão.',
        objectives: null,
        bibliography: null,
        prerequisitesCodes: [],
        confidence: Number((0.9 - uncertainties.length * 0.12).toFixed(2)),
        evidence: line,
        uncertainties,
      };
      continue;
    }

    if (current) {
      const ementaMatch = line.match(/^(?:ementa|syllabus)\s*:\s*(.+)$/i);
      if (ementaMatch?.[1]) {
        current.syllabus = ementaMatch[1].trim();
        continue;
      }
      const objMatch = line.match(/^(?:objetivos?|objectives?)\s*:\s*(.+)$/i);
      if (objMatch?.[1]) {
        current.objectives = objMatch[1].trim();
        continue;
      }
      const bibMatch = line.match(/^(?:bibliografia|refer[eê]ncias|bibliography)\s*:\s*(.+)$/i);
      if (bibMatch?.[1]) {
        current.bibliography = bibMatch[1].trim();
        continue;
      }
      const preMatch = line.match(/^(?:pr[eé]-?requisitos?|prerequisites?)\s*:\s*(.+)$/i);
      if (preMatch?.[1]) {
        current.prerequisitesCodes = preMatch[1]
          .split(/[;,|]/)
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean);
        continue;
      }
    }
  }
  flushCurrent();

  if (items.length === 0) {
    warnings.push(
      'Nenhuma disciplina estruturada foi detectada automaticamente; revise e adicione os componentes manualmente.',
    );
  }

  const overallConfidence =
    items.length > 0
      ? Number((items.reduce((acc, item) => acc + item.confidence, 0) / items.length).toFixed(2))
      : 0;

  return {
    rawText: normalized,
    detectedProgramName,
    detectedVersionCode,
    items,
    overallConfidence,
    warnings,
  };
}

export interface BaseComponentForDiff {
  id: string;
  code: string;
  name: string;
  semester: number;
  workloadHours: number;
  credits: number;
  syllabus: string;
  objectives: string | null;
  bibliography: string | null;
  prerequisites: Array<{ prerequisite: { code: string } }>;
}

function normalizeNameForComparison(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeCurriculumDiff(
  candidates: ExtractedComponentCandidate[],
  baseComponents: BaseComponentForDiff[],
  baseCurriculum: { id: string; title: string } | null,
): CurriculumDiffSummary {
  if (!baseCurriculum) {
    return {
      baseCurriculumId: null,
      baseCurriculumTitle: null,
      similarityScore: 0,
      added: candidates,
      removed: [],
      modified: [],
      unchangedCount: 0,
      ambiguous: [],
    };
  }

  const baseByCode = new Map<string, BaseComponentForDiff>();
  const baseByName = new Map<string, BaseComponentForDiff>();
  for (const bc of baseComponents) {
    baseByCode.set(bc.code.toUpperCase(), bc);
    baseByName.set(normalizeNameForComparison(bc.name), bc);
  }

  const matchedBaseCodes = new Set<string>();
  const added: ExtractedComponentCandidate[] = [];
  const modified: CurriculumDiffSummary['modified'] = [];
  const ambiguous: CurriculumDiffSummary['ambiguous'] = [];
  let unchangedCount = 0;

  for (const candidate of candidates) {
    const codeKey = candidate.code.toUpperCase();
    const exact = baseByCode.get(codeKey);
    if (!exact) {
      const byName = baseByName.get(normalizeNameForComparison(candidate.name));
      if (byName && !matchedBaseCodes.has(byName.code.toUpperCase())) {
        ambiguous.push({
          code: candidate.code,
          name: candidate.name,
          reason: `Nome semelhante ao componente existente "${byName.code} — ${byName.name}", porém com código diferente.`,
          candidate,
        });
        continue;
      }
      added.push(candidate);
      continue;
    }

    matchedBaseCodes.add(codeKey);
    const changes: DiffModifiedField[] = [];
    if (exact.name.trim() !== candidate.name.trim()) {
      changes.push({ field: 'name', before: exact.name, after: candidate.name });
    }
    if (exact.semester !== candidate.semester) {
      changes.push({ field: 'semester', before: exact.semester, after: candidate.semester });
    }
    if (exact.workloadHours !== candidate.workloadHours) {
      changes.push({
        field: 'workloadHours',
        before: exact.workloadHours,
        after: candidate.workloadHours,
      });
    }
    if (exact.credits !== candidate.credits) {
      changes.push({ field: 'credits', before: exact.credits, after: candidate.credits });
    }
    if (exact.syllabus.trim() !== candidate.syllabus.trim()) {
      changes.push({ field: 'syllabus', before: exact.syllabus, after: candidate.syllabus });
    }
    if ((exact.objectives ?? '') !== (candidate.objectives ?? '')) {
      changes.push({ field: 'objectives', before: exact.objectives, after: candidate.objectives });
    }
    if ((exact.bibliography ?? '') !== (candidate.bibliography ?? '')) {
      changes.push({
        field: 'bibliography',
        before: exact.bibliography,
        after: candidate.bibliography,
      });
    }
    const basePrereqs = exact.prerequisites.map((p) => p.prerequisite.code.toUpperCase()).sort().join(', ');
    const candPrereqs = [...candidate.prerequisitesCodes].map((c) => c.toUpperCase()).sort().join(', ');
    if (basePrereqs !== candPrereqs) {
      changes.push({
        field: 'prerequisites',
        before: basePrereqs || null,
        after: candPrereqs || null,
      });
    }

    if (changes.length > 0) {
      modified.push({ code: candidate.code, name: candidate.name, changes, candidate });
    } else {
      unchangedCount += 1;
    }
  }

  const removed = baseComponents
    .filter((bc) => !matchedBaseCodes.has(bc.code.toUpperCase()))
    .map((bc) => ({
      id: bc.id,
      code: bc.code,
      name: bc.name,
      semester: bc.semester,
      workloadHours: bc.workloadHours,
    }));

  const totalUnion = Math.max(1, baseComponents.length + added.length + ambiguous.length);
  const similarityScore = Number(((unchangedCount + modified.length * 0.6) / totalUnion).toFixed(2));

  return {
    baseCurriculumId: baseCurriculum.id,
    baseCurriculumTitle: baseCurriculum.title,
    similarityScore,
    added,
    removed,
    modified,
    unchangedCount,
    ambiguous,
  };
}
