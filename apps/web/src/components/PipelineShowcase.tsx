import { useState } from 'react';
import { ArrowRight, CheckCircle2, FileSearch, GitCommitHorizontal, ShieldAlert } from 'lucide-react';
import type { Locale } from '@ementaris/types';
import { Badge, Button } from '@ementaris/ui';

interface PipelineShowcaseProps {
  locale: Locale;
  onExploreDemo: () => void;
}

export function PipelineShowcase({ locale, onExploreDemo }: PipelineShowcaseProps) {
  const [activeStep, setActiveStep] = useState<number>(0);
  const isPt = locale === 'pt';

  const steps = isPt
    ? [
        {
          num: '01',
          title: 'Coleta fontes primárias',
          desc: 'Monitora OpenAlex, Crossref, PubMed, arXiv, Planalto e portais universitários em busca de evidências verificáveis.',
        },
        {
          num: '02',
          title: 'Verifica e calcula MRAC',
          desc: 'Valida DOI, URL, anti-injection e cruza com o PPC pela fórmula R = Σ(wᵢ × sᵢ / 4). Evidência < 2 fica retida.',
        },
        {
          num: '03',
          title: 'Expõe na Fila de Pautas',
          desc: 'Toda pauta nasce pública com selo "Pendente de Curadoria Humana" — nunca entra direto no feed oficial.',
        },
        {
          num: '04',
          title: 'Publica após revisão',
          desc: 'Colaborador preenche checklist, separa Fatos / Interpretações / Incertezas e libera a Unidade de Estudo auditável.',
        },
      ]
    : [
        {
          num: '01',
          title: 'Ingests primary sources',
          desc: 'Monitors OpenAlex, Crossref, PubMed, arXiv, official legislation, and university feeds for verifiable evidence.',
        },
        {
          num: '02',
          title: 'Verifies & scores MRAC',
          desc: 'Checks DOI, URL, prompt-injection guards, and maps to syllabi via R = Σ(wᵢ × sᵢ / 4). Evidence < 2 is held.',
        },
        {
          num: '03',
          title: 'Opens in Briefs Queue',
          desc: 'Every AI brief enters the public queue with a "Pending Human Curation" badge — zero direct auto-publishing.',
        },
        {
          num: '04',
          title: 'Publishes after review',
          desc: 'Curator completes checklist, separates Facts / Interpretations / Uncertainties, and releases an auditable Study Unit.',
        },
      ];

  const sampleSources = [
    {
      title: 'Lei nº 14.133/2021 — Licitações e Contratos Digitais',
      meta: isPt ? 'Direito Administrativo · Planalto' : 'Administrative Law · Official Gazette',
      badge: 'MRAC 0.91 · Explícita',
    },
    {
      title: 'OpenAlex: Retrieval-Augmented Generation in Medical Triage',
      meta: isPt ? 'Medicina / TI · Peer-Reviewed' : 'Medicine / IT · Peer-Reviewed',
      badge: 'MRAC 0.87 · Parcial',
    },
    {
      title: 'IBGE PNAD Contínua — Mercado de Trabalho e Automação',
      meta: isPt ? 'Administração · Dados Abertos' : 'Management · Open Data',
      badge: 'MRAC 0.84 · Explícita',
    },
    {
      title: 'Crossref DOI 10.1145/3613904 — Jornalismo Algorítmico',
      meta: isPt ? 'Jornalismo · Ética de Dados' : 'Journalism · Data Ethics',
      badge: 'MRAC 0.79 · Implícita',
    },
  ];

  const mracBreakdown = isPt
    ? [
        { k: 'Relevância formativa (25%)', v: '4 / 4' },
        { k: 'Qualidade da evidência (25%)', v: '4 / 4' },
        { k: 'Impacto potencial (20%)', v: '3 / 4' },
        { k: 'Complementação curricular (15%)', v: '4 / 4' },
        { k: 'Potencial pedagógico (10%)', v: '3 / 4' },
        { k: 'Atualidade (5%)', v: '4 / 4' },
      ]
    : [
        { k: 'Formative relevance (25%)', v: '4 / 4' },
        { k: 'Evidence quality (25%)', v: '4 / 4' },
        { k: 'Potential impact (20%)', v: '3 / 4' },
        { k: 'Curriculum complementation (15%)', v: '4 / 4' },
        { k: 'Pedagogical potential (10%)', v: '3 / 4' },
        { k: 'Timeliness (5%)', v: '4 / 4' },
      ];

  return (
    <div className="em-showcase-card">
      <div className="em-showcase-tabs" role="tablist" aria-label="Pipeline steps">
        {steps.map((step, idx) => {
          const isActive = activeStep === idx;
          return (
            <button
              key={step.num}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`em-showcase-tab ${isActive ? 'em-showcase-tab--active' : ''}`}
              onClick={() => setActiveStep(idx)}
            >
              <div className="em-showcase-tab-head">
                <span className={`em-step-pill ${isActive ? 'em-step-pill--active' : ''}`}>
                  {step.num}
                </span>
                <span className="em-showcase-tab-title">{step.title}</span>
              </div>
              <p className="em-showcase-tab-desc">{step.desc}</p>
            </button>
          );
        })}
      </div>

      <div className="em-showcase-body">
        <div className="em-showcase-preview">
          <div className="em-preview-topbar">
            <span className="em-preview-source">
              {activeStep === 0 && (
                <>
                  <FileSearch size={14} color="var(--em-accent-primary)" />
                  {isPt ? 'Conectores Ativos · 5 Áreas Padrão' : 'Active Connectors · 5 Default Areas'}
                </>
              )}
              {activeStep === 1 && (
                <>
                  <GitCommitHorizontal size={14} color="var(--em-accent-primary)" />
                  {isPt
                    ? 'Cálculo MRAC · R = 0.875 (Aprovado ≥ 2)'
                    : 'MRAC Score · R = 0.875 (Passed ≥ 2)'}
                </>
              )}
              {activeStep === 2 && (
                <>
                  <ShieldAlert size={14} color="var(--em-status-warn)" />
                  {isPt
                    ? 'Fila de Curadoria · Pauta — Pendente de Curadoria Humana'
                    : 'Curation Queue · Brief — Pending Human Curation'}
                </>
              )}
              {activeStep === 3 && (
                <>
                  <CheckCircle2 size={14} color="var(--em-status-ok)" />
                  {isPt
                    ? 'Unidade de Estudo Publicada · Auditoria Aberta + 30 min'
                    : 'Published Study Unit · Open Audit + 30 min Credit'}
                </>
              )}
            </span>
            <span className="em-preview-counter">
              {isPt ? `Etapa ${activeStep + 1} / 4` : `Stage ${activeStep + 1} / 4`}
            </span>
          </div>

          {activeStep === 0 && (
            <div className="em-preview-grid-2">
              {sampleSources.map((src) => (
                <div key={src.title} className="em-preview-row">
                  <div>
                    <div className="em-preview-row-title">{src.title}</div>
                    <div className="em-preview-row-meta">{src.meta}</div>
                  </div>
                  <span className="em-domain-chip">{src.badge}</span>
                </div>
              ))}
            </div>
          )}

          {activeStep === 1 && (
            <div className="em-preview-grid-2">
              {mracBreakdown.map((item) => (
                <div key={item.k} className="em-preview-row">
                  <span className="em-preview-row-title">{item.k}</span>
                  <span className="em-domain-chip">{item.v}</span>
                </div>
              ))}
            </div>
          )}

          {activeStep === 2 && (
            <div className="em-preview-split">
              <div
                className="em-preview-row"
                style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.5rem' }}
              >
                <Badge tone="warn" mono>
                  {isPt ? 'PAUTA — PENDENTE DE CURADORIA HUMANA' : 'BRIEF — PENDING HUMAN CURATION'}
                </Badge>
                <div className="em-preview-row-title">
                  {isPt
                    ? 'Fato Verificado vs. Interpretação vs. Incerteza separados antes da revisão'
                    : 'Verified Facts vs. Interpretations vs. Uncertainties separated pre-review'}
                </div>
                <div className="em-preview-row-meta">
                  {isPt
                    ? 'Qualquer visitante pode inspecionar a origem, o prompt e os trechos citados na fila aberta.'
                    : 'Any visitor can inspect the source, prompt version, and cited excerpts in the open queue.'}
                </div>
              </div>
            </div>
          )}

          {activeStep === 3 && (
            <div className="em-preview-grid-2">
              <div className="em-preview-row">
                <div>
                  <div className="em-preview-row-title">
                    {isPt ? 'Checklist de Curadoria 3/3' : 'Curation Checklist 3/3'}
                  </div>
                  <div className="em-preview-row-meta">
                    {isPt
                      ? 'Fonte verificada · Trecho sustentado · Vínculo PPC real'
                      : 'Source verified · Excerpt supported · Valid syllabus link'}
                  </div>
                </div>
                <Badge tone="ok" mono>
                  +30 min
                </Badge>
              </div>
              <div className="em-preview-row">
                <div>
                  <div className="em-preview-row-title">
                    {isPt ? 'Auditoria Pública Exportável' : 'Exportable Public Audit'}
                  </div>
                  <div className="em-preview-row-meta">
                    {isPt
                      ? 'JSON / Markdown pronto para arquivamento no GitHub'
                      : 'JSON / Markdown ready for GitHub archival'}
                  </div>
                </div>
                <span className="em-domain-chip">Apache 2.0 · Open</span>
              </div>
            </div>
          )}
        </div>

        <div className="em-showcase-footer">
          <span className="em-showcase-footer-text">
            {isPt
              ? 'Zero publicação automática. Cada Unidade de Estudo passa por curadoria humana registrada.'
              : 'Zero auto-publishing. Every Study Unit passes through logged human curation.'}
          </span>
          <Button variant="primary" onClick={onExploreDemo}>
            {isPt ? 'Explorar fluxo completo' : 'Explore full workflow'}
            <ArrowRight size={15} />
          </Button>
        </div>
      </div>
    </div>
  );
}
