import type {
  CurationEditsPayload,
  HumanEditDiffItem,
  HumanEditField,
  StudyUnitInterpretation,
  StudyUnitUncertainty,
  StudyUnitVerifiedFact,
} from '@ementaris/types';

export interface UnitContentSnapshot {
  title: string;
  summary: string;
  argumentation: string;
  verifiedFacts: StudyUnitVerifiedFact[];
  interpretations: StudyUnitInterpretation[];
  uncertainties: StudyUnitUncertainty[];
  practicalActivity: string | null;
}

const s = (v: unknown, max = 4000): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function sanitizeVerifiedFacts(list: unknown[]): StudyUnitVerifiedFact[] {
  return list
    .map((raw) => {
      const o = (raw ?? {}) as Record<string, unknown>;
      return {
        statement: s(o.statement, 1500),
        sourceTitle: s(o.sourceTitle, 500),
        sourceUrl: s(o.sourceUrl, 1000),
        citationExcerpt: s(o.citationExcerpt, 1500),
        verified: o.verified !== false,
      };
    })
    .filter((f) => f.statement.length > 0);
}

export function sanitizeInterpretations(list: unknown[]): StudyUnitInterpretation[] {
  return list
    .map((raw) => {
      const o = (raw ?? {}) as Record<string, unknown>;
      return { claim: s(o.claim, 1500), rationale: s(o.rationale, 2000) };
    })
    .filter((i) => i.claim.length > 0);
}

export function sanitizeUncertainties(list: unknown[]): StudyUnitUncertainty[] {
  return list
    .map((raw) => {
      const o = (raw ?? {}) as Record<string, unknown>;
      return { point: s(o.point, 1000), note: s(o.note, 2000) };
    })
    .filter((u) => u.point.length > 0);
}

/** Aplica as edições do curador sobre o conteúdo atual e devolve o novo conteúdo (campos omitidos permanecem). */
export function applyCurationEdits(
  current: UnitContentSnapshot,
  edits: CurationEditsPayload | undefined,
): UnitContentSnapshot {
  if (!edits) return current;
  return {
    title: edits.title !== undefined ? s(edits.title, 300) || current.title : current.title,
    summary: edits.summary !== undefined ? s(edits.summary, 6000) || current.summary : current.summary,
    argumentation:
      edits.argumentation !== undefined ? s(edits.argumentation, 12000) || current.argumentation : current.argumentation,
    practicalActivity:
      edits.practicalActivity !== undefined ? s(edits.practicalActivity, 4000) || null : current.practicalActivity,
    verifiedFacts: edits.verifiedFacts ? sanitizeVerifiedFacts(edits.verifiedFacts) : current.verifiedFacts,
    interpretations: edits.interpretations
      ? sanitizeInterpretations(edits.interpretations)
      : current.interpretations,
    uncertainties: edits.uncertainties ? sanitizeUncertainties(edits.uncertainties) : current.uncertainties,
  };
}

interface Editor {
  id: string;
  name: string;
  affiliation: string | null;
}

/**
 * Calcula o diff humano × IA. Campos de texto: modified/added. Listas: comparação por índice
 * (modified / added / removed). `notes` aceita chave 'campo' ou 'campo:índice'.
 */
export function computeHumanEditsDiff(
  original: UnitContentSnapshot,
  revised: UnitContentSnapshot,
  editor: Editor,
  notes: Record<string, string> | undefined,
  now: Date,
): HumanEditDiffItem[] {
  const out: HumanEditDiffItem[] = [];
  const noteFor = (field: HumanEditField, idx: number | null): string | null => {
    const key = idx === null ? field : `${field}:${idx}`;
    const v = notes?.[key] ?? (idx !== null ? undefined : undefined);
    return v && v.trim() ? v.trim().slice(0, 1000) : null;
  };
  const push = (
    field: HumanEditField,
    itemIndex: number | null,
    kind: HumanEditDiffItem['kind'],
    originalText: string,
    revisedText: string,
  ) =>
    out.push({
      field,
      itemIndex,
      kind,
      original: originalText,
      revised: revisedText,
      note: noteFor(field, itemIndex),
      editedAt: now.toISOString(),
      editedById: editor.id,
      editedByName: editor.name,
      editedByAffiliation: editor.affiliation,
    });

  const text = (field: HumanEditField, a: string | null, b: string | null) => {
    const oa = (a ?? '').trim();
    const rb = (b ?? '').trim();
    if (oa === rb) return;
    push(field, null, oa.length === 0 ? 'added' : 'modified', oa, rb);
  };
  text('title', original.title, revised.title);
  text('summary', original.summary, revised.summary);
  text('argumentation', original.argumentation, revised.argumentation);
  text('practicalActivity', original.practicalActivity, revised.practicalActivity);

  const list = <T>(field: HumanEditField, a: T[], b: T[], toText: (item: T) => string) => {
    const max = Math.max(a.length, b.length);
    for (let i = 0; i < max; i += 1) {
      const oa = i < a.length ? toText(a[i]!) : null;
      const rb = i < b.length ? toText(b[i]!) : null;
      if (oa === rb) continue;
      if (oa === null) push(field, i, 'added', '', rb ?? '');
      else if (rb === null) push(field, i, 'removed', oa, '');
      else push(field, i, 'modified', oa, rb);
    }
  };
  list(field('verifiedFacts'), original.verifiedFacts, revised.verifiedFacts, (f) => f.statement);
  list(field('interpretations'), original.interpretations, revised.interpretations, (i) =>
    i.rationale ? `${i.claim}\n${i.rationale}` : i.claim,
  );
  list(field('uncertainties'), original.uncertainties, revised.uncertainties, (u) =>
    u.note ? `${u.point}\n${u.note}` : u.point,
  );
  return out;
}

function field(f: HumanEditField): HumanEditField {
  return f;
}
