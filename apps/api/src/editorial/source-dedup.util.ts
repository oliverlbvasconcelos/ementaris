import { createHash } from 'node:crypto';

/** Remove prefixos doi.org / "doi:" e normaliza caixa. Retorna null se não parecer um DOI (10.xxxx/...). */
export function normalizeDoi(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i, '')
    .trim()
    .toLowerCase();
  return /^10\.\d{4,9}\//.test(cleaned) ? cleaned : null;
}

/** Normaliza URL: sem esquema, sem www, sem fragmento/query, sem barra final. */
export function normalizeUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, '')
    .replace(/[#?].*$/, '')
    .replace(/\/+$/, '');
  return cleaned.length > 0 ? cleaned : null;
}

export function normalizeTitle(raw: string | null | undefined): string {
  return (raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * source_canonical_hash = sha256(normalized_doi || normalized_persistent_id || normalized_url || normalized_title)
 * (primeiro identificador disponível, do mais forte para o mais fraco).
 */
export function computeSourceCanonicalHash(item: {
  persistentId?: string | null;
  url?: string | null;
  title: string;
}): string {
  const doi = normalizeDoi(item.persistentId);
  const canonicalKey =
    doi ??
    (item.persistentId && item.persistentId.trim() ? `pid:${item.persistentId.trim().toLowerCase()}` : null) ??
    normalizeUrl(item.url) ??
    normalizeTitle(item.title);
  return createHash('sha256').update(canonicalKey).digest('hex');
}

const STOPWORDS = new Set([
  'para', 'com', 'uma', 'dos', 'das', 'que', 'sobre', 'the', 'and', 'for', 'with', 'from', 'como', 'pela', 'pelo',
  'entre', 'into', 'this', 'that', 'por', 'nos', 'nas',
]);

export function tokenizeForOverlap(text: string): string[] {
  return normalizeTitle(text)
    .split(' ')
    .filter((w) => w.length > 3 && !STOPWORDS.has(w));
}

export interface HeuristicScoringInput {
  query: string;
  curriculumContext?: string | null;
  includeKeywords?: string[];
  title: string;
  abstractText: string;
  hasPersistentId: boolean;
  isOpenAccess: boolean;
  authorsCount: number;
  publishedAt: string | null;
  windowDays: number;
  preliminaryOnly: boolean;
  peerReviewedSource: boolean;
}

/**
 * Pontuação heurística HONESTA (0–4 por critério) usada SOMENTE quando não há LLM configurado.
 * Baseia-se em sinais reais do item (sobreposição lexical com o tema/ementa, completude de metadados,
 * recência) — não em constantes — de modo que itens fracos sejam retidos no Radar (< 55 ou evidência < 2).
 */
export function heuristicMracScores(input: HeuristicScoringInput): {
  relevanciaFormativa: number;
  qualidadeEvidencia: number;
  impactoPotencial: number;
  complementacaoCurricular: number;
  potencialPedagogico: number;
  atualidade: number;
} {
  const haystack = new Set(tokenizeForOverlap(`${input.title} ${input.abstractText}`));
  const topicTokens = [
    ...new Set(tokenizeForOverlap(`${input.query} ${(input.includeKeywords ?? []).join(' ')}`)),
  ];
  const topicHits = topicTokens.filter((t) => haystack.has(t)).length;
  const topicRatio = topicTokens.length > 0 ? topicHits / topicTokens.length : 0;
  const relevanciaFormativa = topicRatio >= 0.75 ? 4 : topicRatio >= 0.5 ? 3 : topicRatio >= 0.25 ? 2 : topicHits > 0 ? 1 : 0;

  const abstractLen = input.abstractText.trim().length;
  let evidence = 0;
  if (input.hasPersistentId) evidence += 1;
  if (abstractLen >= 60) evidence += 1;
  if (input.authorsCount > 0 && input.peerReviewedSource) evidence += 1;
  if (abstractLen >= 400 || input.isOpenAccess) evidence += 1;
  const qualidadeEvidencia = input.preliminaryOnly ? Math.min(1, evidence) : Math.min(4, evidence);

  const lengthScore = abstractLen >= 800 ? 4 : abstractLen >= 400 ? 3 : abstractLen >= 150 ? 2 : abstractLen >= 60 ? 1 : 0;
  const impactoPotencial = Math.min(4, Math.round((relevanciaFormativa + lengthScore) / 2));

  let complementacaoCurricular = 2;
  if (input.curriculumContext && input.curriculumContext.trim().length > 0) {
    const ctxTokens = [...new Set(tokenizeForOverlap(input.curriculumContext))];
    const ctxHits = ctxTokens.filter((t) => haystack.has(t)).length;
    const ratio = ctxTokens.length > 0 ? ctxHits / Math.min(ctxTokens.length, 12) : 0;
    complementacaoCurricular = ratio >= 0.5 ? 4 : ratio >= 0.3 ? 3 : ratio >= 0.12 ? 2 : ctxHits > 0 ? 1 : 0;
  }

  const potencialPedagogico = Math.min(
    4,
    (abstractLen >= 200 ? 3 : abstractLen >= 60 ? 2 : 1) + (input.isOpenAccess ? 1 : 0),
  );

  let atualidade = 1;
  if (input.publishedAt) {
    const ageDays = (Date.now() - new Date(input.publishedAt).getTime()) / 86_400_000;
    atualidade =
      ageDays <= Math.max(30, input.windowDays)
        ? 4
        : ageDays <= 365
          ? 3
          : ageDays <= 3 * 365
            ? 2
            : 1;
  }

  return {
    relevanciaFormativa,
    qualidadeEvidencia,
    impactoPotencial,
    complementacaoCurricular,
    potencialPedagogico,
    atualidade,
  };
}
