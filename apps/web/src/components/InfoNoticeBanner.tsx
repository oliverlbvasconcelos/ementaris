import { useState } from 'react';
import { ChevronDown, ChevronUp, Info } from 'lucide-react';

export type StrategicNoticeId =
  | 'economic-sustainability-engines'
  | 'human-in-the-loop-curation'
  | 'complementary-hours-certification'
  | 'opencore-lgpd-sovereignty'
  | 'legal-copyright-open-sources'
  | 'emec-alignment-pedagogical-autonomy';

export interface StrategicNoticePreset {
  id: StrategicNoticeId;
  title: string;
  body: string;
}

export const STRATEGIC_NOTICES: Record<StrategicNoticeId, StrategicNoticePreset> = {
  'economic-sustainability-engines': {
    id: 'economic-sustainability-engines',
    title: 'Sustentabilidade Econômica & Acesso Aberto à Infraestrutura',
    body: 'Para garantir a sustentabilidade econômica e computacional do projeto, a execução contínua de Motores Editoriais em nuvem é prevista prioritariamente para instâncias Self-Hosted (onde cada universidade, laboratório ou grupo de pesquisa utiliza suas próprias chaves de IA) ou planos institucionais. Para fins de demonstração e avaliação pública, o sistema libera agora o acesso online aos Motores Editoriais diretamente em nosso servidor.',
  },
  'human-in-the-loop-curation': {
    id: 'human-in-the-loop-curation',
    title: 'Curadoria Humana Obrigatória e Rastreabilidade de Fontes',
    body: 'Nenhum conteúdo gerado por Inteligência Artificial é publicado automaticamente no Feed Editorial. Todas as pautas passam por coleta em bases verificáveis, filtragem pela Matriz MRAC e revisão humana nominal (com registro público de edições e fontes primárias).',
  },
  'complementary-hours-certification': {
    id: 'complementary-hours-certification',
    title: 'Crédito Nominal e Certificação Auditável',
    body: 'Cada Unidade de Estudo revisada e aprovada por um colaborador habilitado registra seu crédito nominal (Lattes, ORCID ou GitHub) e contabiliza 30 minutos (0,5h) em extrato auditável com código hash verificável publicamente.',
  },
  'opencore-lgpd-sovereignty': {
    id: 'opencore-lgpd-sovereignty',
    title: 'Soberania Institucional e Conformidade LGPD (Apache 2.0)',
    body: 'Instâncias Self-Hosted mantêm 100% dos dados privados (estudantes, turmas, e-mails, debates internos e chaves de API) isolados em seu próprio servidor. Apenas Unidades de Estudo explicitamente marcadas como públicas e Motores homologados na Comunidade trafegam na rede federada com o Hub Central.',
  },
  'legal-copyright-open-sources': {
    id: 'legal-copyright-open-sources',
    title: 'Conformidade Legal e Uso Ético de Fontes Abertas',
    body: 'Os conectores operam exclusivamente sobre APIs públicas, feeds RSS/OAI-PMH e repositórios de acesso aberto, respeitando a Lei de Direitos Autorais (Lei nº 9.610/1998) e os termos de cada provedor, sem transpor paywalls ou coletar dados pessoais sensíveis.',
  },
  'emec-alignment-pedagogical-autonomy': {
    id: 'emec-alignment-pedagogical-autonomy',
    title: 'Alinhamento Curricular Oficial (e-MEC) e Liberdade Pedagógica',
    body: 'O vínculo com instituições e cursos oficiais do cadastro e-MEC/INEP permite recomendar Unidades de Estudo aderentes à ementa da disciplina, preservando a privacidade dos estudantes matriculados e a autonomia metodológica do docente.',
  },
};

function readCollapsedState(noticeId: string): boolean {
  try {
    return localStorage.getItem(`ementaris.notice.collapsed.${noticeId}`) === 'true';
  } catch {
    return false;
  }
}

interface InfoNoticeBannerProps {
  noticeId: StrategicNoticeId;
  title?: string;
  body?: string;
  compact?: boolean;
}

export function InfoNoticeBanner({
  noticeId,
  title,
  body,
  compact = false,
}: InfoNoticeBannerProps) {
  const preset = STRATEGIC_NOTICES[noticeId];
  const resolvedTitle = title ?? preset.title;
  const resolvedBody = body ?? preset.body;
  const [collapsed, setCollapsed] = useState<boolean>(() => readCollapsedState(noticeId));

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(`ementaris.notice.collapsed.${noticeId}`, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  return (
    <aside
      aria-label={resolvedTitle}
      style={{
        background: '#FAF5F2',
        border: '1px solid #E8D5CD',
        borderLeft: '3px solid #B95F42',
        borderRadius: '6px',
        padding: compact ? '0.65rem 0.9rem' : '0.85rem 1.05rem',
        marginBottom: '1rem',
        fontFamily: 'Inter, var(--font-sans, system-ui, -apple-system, sans-serif)',
        color: '#2B1F1B',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
          <Info size={16} style={{ color: '#B95F42', flexShrink: 0 }} aria-hidden="true" />
          <strong
            style={{
              fontSize: compact ? '0.84rem' : '0.88rem',
              fontWeight: 700,
              color: '#9A4B32',
              lineHeight: 1.35,
            }}
          >
            {resolvedTitle}
          </strong>
        </div>

        <button
          type="button"
          onClick={toggleCollapsed}
          aria-expanded={!collapsed}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.25rem',
            background: '#FFFFFF',
            border: '1px solid #DFC4B8',
            borderRadius: '4px',
            color: '#9A4B32',
            fontSize: '0.74rem',
            fontWeight: 600,
            padding: '0.2rem 0.5rem',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          {collapsed ? (
            <>
              <span>Expandir</span>
              <ChevronDown size={13} aria-hidden="true" />
            </>
          ) : (
            <>
              <span>Recolher</span>
              <ChevronUp size={13} aria-hidden="true" />
            </>
          )}
        </button>
      </div>

      {!collapsed && (
        <p
          style={{
            margin: '0.45rem 0 0 1.5rem',
            fontSize: compact ? '0.81rem' : '0.84rem',
            lineHeight: 1.55,
            color: '#2E3E52',
          }}
        >
          {resolvedBody}
        </p>
      )}
    </aside>
  );
}
