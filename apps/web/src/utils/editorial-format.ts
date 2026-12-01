const PRESERVED_ACRONYMS: Record<string, string> = {
  ia: 'IA',
  ai: 'IA',
  llm: 'LLM',
  llms: 'LLMs',
  lgpd: 'LGPD',
  'e-mec': 'e-MEC',
  mec: 'MEC',
  inep: 'INEP',
  ufc: 'UFC',
  usp: 'USP',
  unb: 'UnB',
  unicamp: 'UNICAMP',
  mrac: 'MRAC',
  api: 'API',
  apis: 'APIs',
  doi: 'DOI',
  sus: 'SUS',
  stf: 'STF',
  stj: 'STJ',
  cnj: 'CNJ',
  oms: 'OMS',
  onu: 'ONU',
  ti: 'TI',
  arkts: 'ArkTS',
  multiverse: 'MultiVerse',
  malaria: 'MalarIA',
  covid: 'COVID',
  'covid-19': 'COVID-19',
  iot: 'IoT',
  nlp: 'NLP',
  rag: 'RAG',
  ue: 'UE',
  pib: 'PIB',
};

/**
 * Normaliza títulos editoriais:
 * - Remove quebras de linha (\r, \n) e espaços duplicados
 * - Converte títulos em CAPS LOCK para caixa de frase natural em pt-BR preservando siglas conhecidas
 */
export function normalizeEditorialTitle(raw: string | null | undefined): string {
  if (!raw) return '';
  const singleLine = raw.replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  if (!singleLine) return '';

  const letters = singleLine.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '');
  const upperLetters = letters.replace(/[^A-ZÀ-ÖØ-Þ]/g, '');
  const isAllCaps = letters.length >= 8 && upperLetters.length / letters.length >= 0.65;

  if (!isAllCaps) {
    return singleLine;
  }

  const lower = singleLine.toLowerCase();
  const words = lower.split(' ');
  let capitalizeNext = true;

  const formatted = words.map((word) => {
    const clean = word.replace(/^[^a-zà-öø-ÿ0-9-]+|[^a-zà-öø-ÿ0-9-]+$/gi, '');
    const acronym = PRESERVED_ACRONYMS[clean];
    let result = word;

    if (acronym) {
      result = word.replace(clean, acronym);
    } else if (capitalizeNext && word.length > 0) {
      result = word.charAt(0).toUpperCase() + word.slice(1);
    }

    capitalizeNext = /[:.?!—–-]$/.test(word);
    return result;
  });

  return formatted.join(' ');
}

/**
 * Pool curado de 30 fotos temáticas distintas por Área do Conhecimento.
 * Garante que nenhuma unidade ou rascunho na mesma visualização repita a mesma imagem.
 */
const AREA_COVER_POOLS: Record<string, string[]> = {
  'tecnologia-da-informacao': [
    'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1677442136019-21780ecad995?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1504639725590-34d0984388bd?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1531297484001-80022131f5a1?auto=format&fit=crop&w=900&q=80',
  ],
  administracao: [
    'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1542744173-8e7e53415bb0?auto=format&fit=crop&w=900&q=80',
  ],
  direito: [
    'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1505664194779-8beaceb93744?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1450101499163-c8848c66ca85?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1521791055366-0d553872125f?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1479142506502-19b3a3b7ff33?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1562564055-71e051d33c19?auto=format&fit=crop&w=900&q=80',
  ],
  medicina: [
    'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1532187863486-abf9dbad1b69?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1579154204601-01588f351e67?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1559757148-5c350d0d3c56?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1582719471384-894fbb16e074?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1584036561566-baf8f5f1b144?auto=format&fit=crop&w=900&q=80',
  ],
  jornalismo: [
    'https://images.unsplash.com/photo-1504711434969-e33886168f5c?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1495020689067-958852a7765e?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1523995462485-3d171b5c8fa9?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1457369804613-52c61a468e7d?auto=format&fit=crop&w=900&q=80',
  ],
};

const ALL_UNIQUE_COVERS: string[] = [
  ...Object.values(AREA_COVER_POOLS).flat(),
  'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1507842217343-583bb7270b66?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=900&q=80',
];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function resolveUniqueCoverUrl(
  unitKey: string,
  areaSlug: string,
  existingUrl?: string | null,
  usedUrls?: Set<string>,
): string {
  const normalizedExisting = existingUrl?.trim() || null;
  if (normalizedExisting && (!usedUrls || !usedUrls.has(normalizedExisting))) {
    usedUrls?.add(normalizedExisting);
    return normalizedExisting;
  }

  const areaPool = AREA_COVER_POOLS[areaSlug] ?? ALL_UNIQUE_COVERS;
  const seed = hashString(`${areaSlug}:${unitKey}`);

  // 1. Tenta uma imagem ainda não utilizada dentro da área temática
  for (let i = 0; i < areaPool.length; i++) {
    const candidate = areaPool[(seed + i) % areaPool.length]!;
    if (!usedUrls || !usedUrls.has(candidate)) {
      usedUrls?.add(candidate);
      return candidate;
    }
  }

  // 2. Fallback no pool global completo para garantir 0% de repetição na tela
  for (let i = 0; i < ALL_UNIQUE_COVERS.length; i++) {
    const candidate = ALL_UNIQUE_COVERS[(seed + i) % ALL_UNIQUE_COVERS.length]!;
    if (!usedUrls || !usedUrls.has(candidate)) {
      usedUrls?.add(candidate);
      return candidate;
    }
  }

  const fallback = ALL_UNIQUE_COVERS[seed % ALL_UNIQUE_COVERS.length]!;
  usedUrls?.add(fallback);
  return fallback;
}
