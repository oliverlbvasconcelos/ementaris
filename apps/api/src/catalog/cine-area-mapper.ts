/**
 * Deterministically maps official Cine Brasil / CAPES course classifications
 * to Ementaris KnowledgeArea slugs.
 *
 * Flagship Ementaris areas (seeded by default):
 * - tecnologia-da-informacao
 * - administracao
 * - direito
 * - medicina
 * - jornalismo
 *
 * Additional broad Cine Brasil areas are mapped to stable, normalized slugs so
 * every Brazilian undergraduate course is categorized deterministically.
 */

export interface CineAreaInput {
  cineGeneralCode?: string | null;
  cineGeneralName?: string | null;
  cineSpecificCode?: string | null;
  cineSpecificName?: string | null;
  cineDetailedCode?: string | null;
  cineDetailedName?: string | null;
  cineLabelCode?: string | null;
  cineLabelName?: string | null;
  courseName?: string | null;
}

export interface CineAreaResolution {
  cineAreaCode: string | null;
  cineAreaName: string | null;
  ementarisAreaSlug: string;
}

function normalizeText(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function normalizeCode(value: string | null | undefined): string {
  if (!value) return '';
  return value.replace(/[^0-9A-Za-z]/g, '').trim();
}

export function mapCineToEmentarisArea(input: CineAreaInput): CineAreaResolution {
  const detailedCode = normalizeCode(input.cineDetailedCode);
  const specificCode = normalizeCode(input.cineSpecificCode);
  const generalCode = normalizeCode(input.cineGeneralCode);
  const labelCode = normalizeCode(input.cineLabelCode);

  const cineAreaCode =
    detailedCode || specificCode || generalCode || labelCode || null;
  const cineAreaName =
    (input.cineDetailedName ||
      input.cineSpecificName ||
      input.cineGeneralName ||
      input.cineLabelName ||
      '')
      .trim() || null;

  const specificText = normalizeText(
    [
      input.cineDetailedName,
      input.cineSpecificName,
      input.cineLabelName,
      input.courseName,
    ]
      .filter(Boolean)
      .join(' '),
  );

  const combinedText = normalizeText(
    [
      input.cineDetailedName,
      input.cineSpecificName,
      input.cineGeneralName,
      input.cineLabelName,
      input.courseName,
    ]
      .filter(Boolean)
      .join(' '),
  );

  // 1. Exact Cine Brasil sub-area code matching (most deterministic)
  const codePrefix4 = (detailedCode || labelCode).slice(0, 4);
  const codePrefix3 = (specificCode || detailedCode || labelCode).slice(0, 3);
  const codePrefix2 = (
    generalCode.padStart(generalCode.length === 1 ? 2 : generalCode.length, '0') ||
    specificCode.slice(0, 2) ||
    detailedCode.slice(0, 2) ||
    labelCode.slice(0, 2)
  ).slice(0, 2);

  // Direito (Cine 042 / 0421) — match specific/detailed/course name only (exclude broad "Negócios, administração e direito")
  if (codePrefix3 === '042' || codePrefix4 === '0421' || /\bdireito\b/.test(specificText)) {
    return { cineAreaCode, cineAreaName, ementarisAreaSlug: 'direito' };
  }

  // Tecnologia da Informação & Computação (Cine 06*)
  if (
    codePrefix2 === '06' ||
    /\b(computacao|informatica|sistemas de informacao|engenharia de software|ciencia da computacao|analise e desenvolvimento de sistemas|redes de computadores|inteligencia artificial|seguranca da informacao|banco de dados|jogos digitais|ciencia de dados)\b/.test(
      combinedText,
    )
  ) {
    return { cineAreaCode, cineAreaName, ementarisAreaSlug: 'tecnologia-da-informacao' };
  }

  // Jornalismo & Comunicação (Cine 032 / 0321 / 0322)
  if (
    codePrefix3 === '032' ||
    codePrefix4 === '0321' ||
    codePrefix4 === '0322' ||
    /\b(jornalismo|comunicacao social|radio|tv|audiovisual|relacoes publicas|publicidade e propaganda|midias digitais|editorial|biblioteconomia|arquivologia)\b/.test(
      combinedText,
    )
  ) {
    return { cineAreaCode, cineAreaName, ementarisAreaSlug: 'jornalismo' };
  }

  // Medicina & Saúde (Cine 09*)
  if (
    codePrefix2 === '09' ||
    /\b(medicina|enfermagem|farmacia|odontologia|fisioterapia|nutricao|biomedicina|fonoaudiologia|terapia ocupacional|saude coletiva|saude publica|educacao fisica|psicologia)\b/.test(
      combinedText,
    )
  ) {
    return { cineAreaCode, cineAreaName, ementarisAreaSlug: 'medicina' };
  }

  // Administração & Negócios (Cine 04* except 042)
  if (
    codePrefix2 === '04' ||
    codePrefix3 === '041' ||
    /\b(administracao|ciencias contabeis|contabilidade|gestao|negocios|marketing|financas|comercio exterior|logistica|recursos humanos|secretariado executivo|economia|ciencias economicas|processos gerenciais)\b/.test(
      combinedText,
    )
  ) {
    return { cineAreaCode, cineAreaName, ementarisAreaSlug: 'administracao' };
  }

  // Remaining official Cine Brasil broad areas
  switch (codePrefix2) {
    case '01':
      return { cineAreaCode, cineAreaName, ementarisAreaSlug: 'educacao' };
    case '02':
      return { cineAreaCode, cineAreaName, ementarisAreaSlug: 'artes-e-humanidades' };
    case '03':
      return { cineAreaCode, cineAreaName, ementarisAreaSlug: 'ciencias-sociais' };
    case '05':
      return { cineAreaCode, cineAreaName, ementarisAreaSlug: 'ciencias-naturais-e-exatas' };
    case '07':
      return { cineAreaCode, cineAreaName, ementarisAreaSlug: 'engenharia-e-producao' };
    case '08':
      return { cineAreaCode, cineAreaName, ementarisAreaSlug: 'ciencias-agrarias' };
    case '10':
      return { cineAreaCode, cineAreaName, ementarisAreaSlug: 'servicos' };
    default:
      break;
  }

  // Keyword fallbacks when Cine code is absent
  if (/\b(pedagogia|licenciatura|educacao|letras|magisterio)\b/.test(combinedText)) {
    return { cineAreaCode, cineAreaName, ementarisAreaSlug: 'educacao' };
  }
  if (/\b(engenharia|arquitetura|urbanismo|construcao|producao)\b/.test(combinedText)) {
    return { cineAreaCode, cineAreaName, ementarisAreaSlug: 'engenharia-e-producao' };
  }
  if (/\b(agronomia|veterinaria|zootecnia|florestal|pesca|agricultura)\b/.test(combinedText)) {
    return { cineAreaCode, cineAreaName, ementarisAreaSlug: 'ciencias-agrarias' };
  }
  if (/\b(matematica|fisica|quimica|biologia|estatistica|geologia|astronomia)\b/.test(combinedText)) {
    return { cineAreaCode, cineAreaName, ementarisAreaSlug: 'ciencias-naturais-e-exatas' };
  }

  return { cineAreaCode, cineAreaName, ementarisAreaSlug: 'interdisciplinar' };
}
