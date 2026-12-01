import { createHash } from 'node:crypto';

export const EMBEDDING_DIM = 128;

function tokenize(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

/**
 * Computes a normalized 128-dimensional dense semantic vector (word tokens + character trigrams)
 * compatible with PostgreSQL pgvector (vector(128)) and JSONB fallback for hybrid lexical + semantic search.
 */
export function computeTextEmbedding(text: string): number[] {
  const vec = new Float64Array(EMBEDDING_DIM);
  const tokens = tokenize(text);
  if (tokens.length === 0) {
    return Array.from(vec);
  }

  const addFeature = (feature: string, weight: number) => {
    const hash = createHash('sha256').update(feature).digest();
    const bucket = hash.readUInt16BE(0) % EMBEDDING_DIM;
    const sign = (hash[2]! & 1) === 0 ? 1 : -1;
    vec[bucket] = (vec[bucket] ?? 0) + sign * weight;
  };

  for (const token of tokens) {
    addFeature(`w:${token}`, 2.0);
    if (token.length >= 4) {
      addFeature(`s:${token.slice(0, 4)}`, 1.2);
    }
    for (let i = 0; i <= token.length - 3; i += 1) {
      addFeature(`g:${token.slice(i, i + 3)}`, 0.5);
    }
  }

  let normSq = 0;
  for (let i = 0; i < EMBEDDING_DIM; i += 1) {
    normSq += vec[i]! * vec[i]!;
  }
  const norm = Math.sqrt(normSq);
  if (norm === 0) return Array.from(vec);

  return Array.from(vec, (v) => Number((v / norm).toFixed(5)));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += (a[i] ?? 0) * (b[i] ?? 0);
  }
  return dot;
}

export function toPgVectorLiteral(vec: number[]): string {
  return `[${vec.map((v) => Number(v).toFixed(5)).join(',')}]`;
}
