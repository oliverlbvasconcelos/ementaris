import type {
  CurriculumGapAnalysis,
  ProposalAiContent,
  ProposalExtractedData,
  ProposalSystemInferences,
} from '@ementaris/types';

const THEME_RULES: Array<{ theme: string; keywords: string[] }> = [
  {
    theme: 'Algoritmos e Estruturas de Dados',
    keywords: ['algoritmo', 'algorithm', 'estrutura de dados', 'data structure', 'grafo', 'graph', 'complexidade'],
  },
  {
    theme: 'Engenharia de Software',
    keywords: ['software', 'arquitetura', 'teste', 'testing', 'devops', 'agil', 'agile', 'requisitos'],
  },
  {
    theme: 'Ciência de Dados e IA',
    keywords: ['inteligencia artificial', 'machine learning', 'aprendizado', 'ia', 'dados', 'data science', 'neural'],
  },
  {
    theme: 'Banco de Dados',
    keywords: ['banco de dados', 'database', 'sql', 'nosql', 'modelagem', 'relacional', 'transacao'],
  },
  {
    theme: 'Redes e Sistemas Distribuídos',
    keywords: ['rede', 'network', 'distribuido', 'distributed', 'protocolo', 'cloud', 'seguranca', 'security'],
  },
  {
    theme: 'Legislação e Políticas Educacionais',
    keywords: ['lei', 'ldb', 'diretriz', 'mec', 'inep', 'educacao', 'curriculo', 'ppc', 'legislacao'],
  },
  {
    theme: 'Ciências da Saúde',
    keywords: ['saude', 'health', 'clinica', 'epidemiologia', 'biomedic', 'pubmed', 'paciente'],
  },
  {
    theme: 'Matemática e Estatística',
    keywords: ['calculo', 'algebra', 'estatistica', 'probabilidade', 'matematica', 'statistics'],
  },
];

function normalizeForMatch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function classifyThemes(text: string, extraKeywords: string[] = []): string[] {
  const haystack = normalizeForMatch([text, ...extraKeywords].join(' '));
  const matched: string[] = [];
  for (const rule of THEME_RULES) {
    if (rule.keywords.some((kw) => haystack.includes(kw))) {
      matched.push(rule.theme);
    }
  }
  if (matched.length === 0) {
    matched.push('Formação Geral e Interdisciplinar');
  }
  return matched;
}

import { getAiConfig } from '../common/runtime-config';

export interface ComponentForAnalysis {
  id: string;
  code: string;
  name: string;
  syllabus: string;
  objectives: string | null;
  bibliography: string | null;
}

export interface LinkedRecordForAnalysis {
  id: string;
  title: string;
  authors: string[];
  publishedAt: Date | null;
  doi: string | null;
  url: string;
  keywords: string[];
  attribution: string;
  sourceName: string;
}

export function analyzeComponentGaps(
  component: ComponentForAnalysis,
  linkedRecords: LinkedRecordForAnalysis[],
): CurriculumGapAnalysis {
  const combinedText = [
    component.name,
    component.syllabus,
    component.objectives ?? '',
    component.bibliography ?? '',
    ...linkedRecords.map((r) => `${r.title} ${r.keywords.join(' ')}`),
  ].join(' ');

  const themes = classifyThemes(
    combinedText,
    linkedRecords.flatMap((r) => r.keywords),
  );

  const gaps: CurriculumGapAnalysis['gaps'] = [];
  const recommendations: string[] = [];

  if (linkedRecords.length === 0) {
    gaps.push({
      code: 'NO_LINKED_SOURCES',
      severity: 'HIGH',
      message: 'Nenhuma referência verificável está associada a este componente.',
    });
    recommendations.push(
      'Pesquise e associe ao menos 2 fontes verificáveis (ex.: Crossref, OpenAlex, arXiv ou Dados Abertos).',
    );
  } else {
    const fiveYearsAgo = new Date();
    fiveYearsAgo.setFullYear(fiveYearsAgo.getFullYear() - 5);
    const hasRecent = linkedRecords.some((r) => r.publishedAt && r.publishedAt >= fiveYearsAgo);
    if (!hasRecent) {
      gaps.push({
        code: 'OUTDATED_REFERENCES',
        severity: 'MEDIUM',
        message: 'As referências associadas não possuem publicações recentes (últimos 5 anos).',
      });
      recommendations.push('Inclua referências recentes para atualizar o estado da arte da ementa.');
    }
  }

  if (!component.bibliography || component.bibliography.trim().length < 10) {
    gaps.push({
      code: 'MISSING_BIBLIOGRAPHY',
      severity: 'HIGH',
      message: 'Bibliografia do componente está ausente ou incompleta.',
    });
    recommendations.push('Gere uma proposta de atualização bibliográfica a partir das fontes vinculadas.');
  }

  if (!component.objectives || component.objectives.trim().length < 10) {
    gaps.push({
      code: 'MISSING_OBJECTIVES',
      severity: 'MEDIUM',
      message: 'Objetivos de aprendizagem não definidos.',
    });
    recommendations.push('Defina objetivos mensuráveis alinhados aos temas do componente.');
  }

  if (component.syllabus.trim().length < 60) {
    gaps.push({
      code: 'SHORT_SYLLABUS',
      severity: 'LOW',
      message: 'Ementa muito curta; pode dificultar a equivalência e revisão curricular.',
    });
    recommendations.push('Expanda a ementa detalhando tópicos centrais e competências.');
  }

  return {
    componentId: component.id,
    componentCode: component.code,
    componentName: component.name,
    themes,
    linkedSourcesCount: linkedRecords.length,
    gaps,
    recommendations,
  };
}

export async function buildProposalPayload(
  component: ComponentForAnalysis,
  linkedRecords: LinkedRecordForAnalysis[],
  focusNotes?: string,
): Promise<{
  extractedData: ProposalExtractedData;
  systemInferences: ProposalSystemInferences;
  aiContent: ProposalAiContent;
}> {
  const analysis = analyzeComponentGaps(component, linkedRecords);

  const extractedData: ProposalExtractedData = {
    componentCode: component.code,
    componentName: component.name,
    currentSyllabus: component.syllabus,
    currentBibliography: component.bibliography,
    linkedSources: linkedRecords.map((r) => ({
      recordId: r.id,
      title: r.title,
      authors: r.authors,
      publishedAt: r.publishedAt ? r.publishedAt.toISOString() : null,
      doi: r.doi,
      url: r.url,
      sourceName: r.sourceName,
      attribution: r.attribution,
    })),
  };

  const recentCount = linkedRecords.filter((r) => {
    if (!r.publishedAt) return false;
    return r.publishedAt.getFullYear() >= new Date().getFullYear() - 5;
  }).length;

  const coverageScore = Number(
    Math.min(1, 0.3 + linkedRecords.length * 0.15 + (component.objectives ? 0.15 : 0)).toFixed(2),
  );

  const systemInferences: ProposalSystemInferences = {
    themes: analysis.themes,
    gapsDetected: analysis.gaps,
    coverageScore,
    recencyAssessment:
      linkedRecords.length === 0
        ? 'Sem fontes vinculadas para avaliar atualidade.'
        : `${recentCount} de ${linkedRecords.length} fontes vinculadas publicadas nos últimos 5 anos.`,
  };

  const bibliographyLines = linkedRecords.map((r) => {
    const authorsStr = r.authors.length > 0 ? r.authors.slice(0, 3).join(', ') : r.sourceName;
    const yearStr = r.publishedAt ? String(r.publishedAt.getFullYear()) : 's.d.';
    const doiStr = r.doi ? ` DOI: ${r.doi}.` : '';
    return `${authorsStr} (${yearStr}). ${r.title}.${doiStr} Disponível em: ${r.url}`;
  });

  const mergedBibliography = [component.bibliography, ...bibliographyLines]
    .filter((s): s is string => Boolean(s && s.trim()))
    .join('\n');

  const deterministicAiContent: ProposalAiContent = {
    provider: 'ementaris-engine',
    model: 'deterministic-grounding-v1',
    isDeterministicFallback: true,
    proposedSyllabus: focusNotes
      ? `${component.syllabus.trim()} Ênfase adicional: ${focusNotes.trim()}.`
      : `${component.syllabus.trim()} Tópicos integrados em ${analysis.themes.join(', ')}.`,
    proposedObjectives:
      component.objectives?.trim() ||
      `Compreender e aplicar os fundamentos de ${component.name} com base em literatura verificável em ${analysis.themes.join(', ')}.`,
    proposedBibliography:
      mergedBibliography || 'Nenhuma referência vinculada até o momento; vincule fontes no Catálogo.',
    complementaryMaterials: linkedRecords.map(
      (r) => `[${r.sourceName}] ${r.title} (${r.url})`,
    ),
    justification:
      linkedRecords.length > 0
        ? `Proposta fundamentada em ${linkedRecords.length} fonte(s) verificável(is) vinculada(s) e ${analysis.gaps.length} lacuna(s) identificada(s) pelo motor.`
        : `Proposta preliminar gerada a partir das lacunas estruturais (${analysis.gaps.length}) do componente; recomenda-se vincular fontes reais antes de aplicar.`,
  };

  const aiConfig = getAiConfig();
  if (!aiConfig.apiKey || linkedRecords.length === 0) {
    return { extractedData, systemInferences, aiContent: deterministicAiContent };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), aiConfig.timeoutMs);
  try {
    const response = await fetch(aiConfig.apiUrl, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${aiConfig.apiKey}`,
      },
      body: JSON.stringify({
        model: aiConfig.model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'Você é um especialista em currículo acadêmico do Ementaris. Responda em JSON com as chaves: proposedSyllabus, proposedObjectives, proposedBibliography, complementaryMaterials (array de strings), justification. REGRA ESTRITA: nunca invente DOIs, autores ou URLs; cite exclusivamente as fontes fornecidas.',
          },
          {
            role: 'user',
            content: JSON.stringify({
              component,
              themes: analysis.themes,
              gaps: analysis.gaps,
              focusNotes: focusNotes ?? null,
              linkedSources: extractedData.linkedSources,
            }),
          },
        ],
      }),
    });

    if (!response.ok) {
      return { extractedData, systemInferences, aiContent: deterministicAiContent };
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content;
    if (!raw) {
      return { extractedData, systemInferences, aiContent: deterministicAiContent };
    }

    const parsed = JSON.parse(raw) as Partial<ProposalAiContent>;
    return {
      extractedData,
      systemInferences,
      aiContent: {
        provider: 'openai',
        model: aiConfig.model,
        isDeterministicFallback: false,
        proposedSyllabus: parsed.proposedSyllabus || deterministicAiContent.proposedSyllabus,
        proposedObjectives: parsed.proposedObjectives || deterministicAiContent.proposedObjectives,
        proposedBibliography:
          parsed.proposedBibliography || deterministicAiContent.proposedBibliography,
        complementaryMaterials: Array.isArray(parsed.complementaryMaterials)
          ? parsed.complementaryMaterials
          : deterministicAiContent.complementaryMaterials,
        justification: parsed.justification || deterministicAiContent.justification,
      },
    };
  } catch {
    return { extractedData, systemInferences, aiContent: deterministicAiContent };
  } finally {
    clearTimeout(timeout);
  }
}
