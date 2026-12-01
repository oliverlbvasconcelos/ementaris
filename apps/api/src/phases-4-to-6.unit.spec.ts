import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import {
  computeCurriculumDiff,
  parseCsvText,
  parseDocumentBuffer,
  validateAndDetectFormat,
} from './documents/document-parser';
import { analyzeComponentGaps, buildProposalPayload, classifyThemes } from './knowledge/knowledge-analyzer';
import {
  searchArxiv,
  searchCamaraDeputados,
  searchCrossref,
  searchOpenAlex,
  searchRssAtom,
} from './sources/source-connectors';

describe('Phases 4-6 Pure Unit Tests', () => {
  it('validates file magic bytes and rejects spoofed PDF/XLSX files', () => {
    expect(() =>
      validateAndDetectFormat('fake.pdf', 'application/pdf', Buffer.from('not-a-pdf')),
    ).toThrow(/Invalid PDF signature/);

    expect(() =>
      validateAndDetectFormat(
        'fake.xlsx',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        Buffer.from('plain text'),
      ),
    ).toThrow(/Invalid XLSX archive signature/);

    expect(validateAndDetectFormat('ppc.csv', 'text/csv', Buffer.from('code;name\nCS101;Intro'))).toBe(
      'CSV',
    );
  });

  it('parses CSV and XLSX documents and computes detailed PPC diff', async () => {
    const csv = [
      'codigo;disciplina;semestre;carga_horaria;ementa;pre_requisitos',
      'COMP01;Algoritmos I;1;60;Lógica de programação e estruturas básicas.;',
      'COMP02;Estruturas de Dados;2;80;Listas, árvores e grafos.;COMP01',
      'COMP03;Banco de Dados;3;60;Modelagem relacional e SQL.;COMP02',
    ].join('\n');

    const parsedCsv = parseCsvText(csv);
    expect(parsedCsv.items).toHaveLength(3);
    expect(parsedCsv.items[1]?.prerequisitesCodes).toEqual(['COMP01']);

    const diff = computeCurriculumDiff(
      parsedCsv.items,
      [
        {
          id: 'base-1',
          code: 'COMP01',
          name: 'Algoritmos I',
          semester: 1,
          workloadHours: 60,
          credits: 4,
          syllabus: 'Lógica de programação e estruturas básicas.',
          objectives: null,
          bibliography: null,
          prerequisites: [],
        },
        {
          id: 'base-2',
          code: 'COMP02',
          name: 'Estruturas de Dados',
          semester: 2,
          workloadHours: 60,
          credits: 4,
          syllabus: 'Listas e árvores.',
          objectives: null,
          bibliography: null,
          prerequisites: [],
        },
        {
          id: 'base-old',
          code: 'COMP99',
          name: 'Tópicos Legados',
          semester: 4,
          workloadHours: 40,
          credits: 2,
          syllabus: 'Tópicos antigos.',
          objectives: null,
          bibliography: null,
          prerequisites: [],
        },
      ],
      { id: 'cv-base', title: '2024.1 — PPC Anterior' },
    );

    expect(diff.unchangedCount).toBe(1);
    expect(diff.added.map((a) => a.code)).toEqual(['COMP03']);
    expect(diff.removed.map((r) => r.code)).toEqual(['COMP99']);
    expect(diff.modified).toHaveLength(1);
    expect(diff.modified[0]?.changes.map((c) => c.field)).toContain('workloadHours');

    // XLSX parsing via ExcelJS
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('PPC');
    ws.addRow(['code', 'name', 'semester', 'workloadHours', 'syllabus']);
    ws.addRow(['ENG01', 'Engenharia de Software', 4, 60, 'Ciclo de vida e testes.']);
    const xlsxBuf = Buffer.from(await wb.xlsx.writeBuffer());
    const parsedXlsx = await parseDocumentBuffer('XLSX', xlsxBuf);
    expect(parsedXlsx.items).toHaveLength(1);
    expect(parsedXlsx.items[0]?.code).toBe('ENG01');
  });

  it('parses Crossref, OpenAlex, arXiv, Câmara connectors and enforces SSRF block on RSS', async () => {
    const crossrefRes = await searchCrossref({
      query: 'algorithms',
      limit: 1,
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            message: {
              items: [
                {
                  DOI: '10.1000/test',
                  title: ['Algorithmic Foundations'],
                  author: [{ given: 'Ada', family: 'Lovelace' }],
                  URL: 'https://doi.org/10.1000/test',
                },
              ],
            },
          }),
          { status: 200 },
        ),
    });
    expect(crossrefRes.candidates[0]?.doi).toBe('10.1000/test');

    const openAlexRes = await searchOpenAlex({
      query: 'curricula',
      limit: 1,
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            results: [
              {
                id: 'https://openalex.org/W1',
                doi: 'https://doi.org/10.1000/oa',
                title: 'Open Curriculum',
                publication_date: '2025-01-10',
                authorships: [{ author: { display_name: 'Paulo Freire' } }],
                abstract_inverted_index: { Curriculum: [0], studies: [1] },
              },
            ],
          }),
          { status: 200 },
        ),
    });
    expect(openAlexRes.candidates[0]?.abstract).toBe('Curriculum studies');

    const arxivRes = await searchArxiv({
      query: 'graphs',
      limit: 1,
      fetchImpl: async () =>
        new Response(
          `<feed><entry><id>http://arxiv.org/abs/2501.0001</id><title>Graph Learning</title><summary>Survey</summary><author><name>Euler</name></author><category term="cs.DS"/></entry></feed>`,
          { status: 200 },
        ),
    });
    expect(arxivRes.candidates[0]?.authors).toEqual(['Euler']);

    const camaraRes = await searchCamaraDeputados({
      query: 'educacao',
      limit: 1,
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            dados: [{ id: 42, siglaTipo: 'PL', numero: 100, ano: 2025, ementa: 'Diretrizes' }],
          }),
          { status: 200 },
        ),
    });
    expect(camaraRes.candidates[0]?.externalId).toBe('CAMARA-42');

    await expect(
      searchRssAtom({ query: 'https://127.0.0.1/feed.xml', limit: 5 }),
    ).rejects.toThrow(/public HTTPS/);
  });

  it('classifies themes, detects gaps, and builds grounded proposals without inventing DOIs', async () => {
    const component = {
      id: 'comp-1',
      code: 'IA101',
      name: 'Introdução à Inteligência Artificial',
      syllabus: 'Busca e aprendizado de máquina.',
      objectives: null,
      bibliography: null,
    };

    const themes = classifyThemes(component.name, ['machine learning']);
    expect(themes).toContain('Ciência de Dados e IA');

    const gapsWithoutSources = analyzeComponentGaps(component, []);
    expect(gapsWithoutSources.gaps.some((g) => g.code === 'NO_LINKED_SOURCES')).toBe(true);
    expect(gapsWithoutSources.gaps.some((g) => g.code === 'MISSING_BIBLIOGRAPHY')).toBe(true);

    const prevKey = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    const payload = await buildProposalPayload(component, [
      {
        id: 'rec-1',
        title: 'Foundations of Machine Learning',
        authors: ['M. Mohri'],
        publishedAt: new Date('2024-05-01T00:00:00Z'),
        doi: '10.1000/ml-2024',
        url: 'https://doi.org/10.1000/ml-2024',
        keywords: ['machine learning'],
        attribution: 'Crossref (10.1000/ml-2024)',
        sourceName: 'Crossref REST API',
      },
    ]);
    if (prevKey !== undefined) process.env.OPENAI_API_KEY = prevKey;

    expect(payload.extractedData.linkedSources).toHaveLength(1);
    expect(payload.systemInferences.themes).toContain('Ciência de Dados e IA');
    expect(payload.aiContent.isDeterministicFallback).toBe(true);
    expect(payload.aiContent.proposedBibliography).toContain('10.1000/ml-2024');
  });
});
