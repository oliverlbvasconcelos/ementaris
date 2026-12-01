import type { Locale } from '@ementaris/types';

export function PolarisMark({ size = 26 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 26 26"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <rect width="26" height="26" rx="6" fill="#203D35" />
      <path
        d="M13 4.5L15.1 10.9L21.5 13L15.1 15.1L13 21.5L10.9 15.1L4.5 13L10.9 10.9L13 4.5Z"
        fill="#F7F4EC"
      />
      <circle cx="13" cy="13" r="1.8" fill="#B95F42" />
    </svg>
  );
}

export function HybridArchitectureDiagram({
  locale,
  onDarkBand = false,
}: {
  locale: Locale;
  onDarkBand?: boolean;
}) {
  const isPt = locale === 'pt';
  const cardBg = onDarkBand ? '#172E28' : 'var(--em-bg-surface)';
  const borderStroke = onDarkBand ? 'rgba(255,255,255,0.14)' : 'var(--em-border-strong)';
  const textPrimary = onDarkBand ? '#f8fafc' : 'var(--em-text-primary)';
  const textSecondary = onDarkBand ? '#cbd5e1' : 'var(--em-text-secondary)';
  const textMuted = onDarkBand ? '#94a3b8' : 'var(--em-text-muted)';

  return (
    <div className="em-diagram-frame">
      {/* Desktop Horizontal SVG */}
      <svg
        viewBox="0 0 880 225"
        className="em-svg-diagram em-diagram-desktop"
        role="img"
        aria-label={
          isPt
            ? 'Diagrama da arquitetura híbrida Open-Core entre instância Self-Hosted e Hub Central'
            : 'Hybrid Open-Core architecture diagram between Self-Hosted instance and Central Hub'
        }
      >
        <defs>
          <linearGradient id="hub-border-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#B95F42" />
            <stop offset="100%" stopColor="#203D35" />
          </linearGradient>
          <marker
            id="arrow-blue"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#D47A5C" />
          </marker>
          <marker
            id="arrow-emerald"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#10B981" />
          </marker>
        </defs>

        {/* Left Node: Self-Hosted */}
        <rect
          x="16"
          y="18"
          width="310"
          height="112"
          rx="8"
          fill={cardBg}
          stroke={borderStroke}
          strokeWidth="1.25"
        />
        <circle cx="36" cy="40" r="4" fill="#10B981" className="em-pulse-dot" />
        <text x="48" y="44" className="em-svg-mono" fill="#E69B82">
          {isPt ? 'SELF-HOSTED (GRATUITO)' : 'SELF-HOSTED (FREE)'}
        </text>
        <text x="34" y="71" className="em-svg-title" fill={textPrimary}>
          {isPt ? 'Universidade / Docente / Indivíduo' : 'University / Faculty / Individual'}
        </text>
        <text x="34" y="94" className="em-svg-body" fill={textSecondary}>
          Docker Compose · PostgreSQL · API Local
        </text>
        <text x="34" y="113" className="em-svg-small" fill={textMuted}>
          {isPt ? 'Chaves de IA e dados internos locais' : 'Local AI keys & private internal data'}
        </text>

        {/* Right Node: Central Hub */}
        <rect
          x="554"
          y="18"
          width="310"
          height="112"
          rx="8"
          fill={cardBg}
          stroke="url(#hub-border-grad)"
          strokeWidth="1.75"
        />
        <circle cx="574" cy="40" r="4" fill="#D47A5C" className="em-pulse-dot" />
        <text x="586" y="44" className="em-svg-mono" fill="#E69B82">
          {isPt ? 'HUB CENTRAL EMENTARIS (CLOUD)' : 'EMENTARIS CENTRAL HUB (CLOUD)'}
        </text>
        <text x="572" y="71" className="em-svg-title" fill={textPrimary}>
          {isPt ? 'Feed Público · Pautas · Turmas' : 'Public Feed · Briefs · Classes'}
        </text>
        <text x="572" y="94" className="em-svg-body" fill={textSecondary}>
          {isPt ? '5 Áreas Padrão Ativas · Curadoria Aberta' : '5 Active Default Areas · Open Curation'}
        </text>
        <text x="572" y="113" className="em-svg-small" fill={textMuted}>
          {isPt ? 'Acesso web imediato sem instalação' : 'Instant web access without setup'}
        </text>

        {/* Top Flow: Opt-out Sharing */}
        <line
          x1="326"
          y1="54"
          x2="546"
          y2="54"
          stroke="#D47A5C"
          strokeWidth="2"
          strokeDasharray="6 6"
          className="em-flow-line"
          markerEnd="url(#arrow-blue)"
        />
        <text x="440" y="40" textAnchor="middle" className="em-svg-mono" fill={textPrimary}>
          {isPt ? 'Compartilhamento (Opt-out LGPD)' : 'Default Sharing (LGPD Opt-out)'}
        </text>
        <text x="440" y="72" textAnchor="middle" className="em-svg-small" fill={textMuted}>
          {isPt
            ? 'Motores · Pautas · Auditoria Pública'
            : 'Engines · Briefs · Public Audit Logs'}
        </text>

        {/* Bottom Flow: Optional Read Sync */}
        <line
          x1="554"
          y1="102"
          x2="334"
          y2="102"
          stroke="#10B981"
          strokeWidth="1.5"
          strokeDasharray="5 5"
          className="em-flow-line"
          markerEnd="url(#arrow-emerald)"
        />
        <text x="440" y="120" textAnchor="middle" className="em-svg-small" fill={textMuted}>
          {isPt ? 'Sincronização de leitura do Feed (opcional)' : 'Optional Feed read sync'}
        </text>

        {/* Subtle LGPD Privacy Detail (no card box) */}
        <line
          x1="16"
          y1="158"
          x2="864"
          y2="158"
          stroke={borderStroke}
          strokeDasharray="3 4"
          strokeWidth="1"
        />
        <text x="16" y="182" className="em-svg-mono" fill="#F87171">
          {isPt ? 'BLOQUEIO ESTRITO DE PRIVACIDADE (LGPD):' : 'STRICT PRIVACY BOUNDARY (LGPD):'}
        </text>
        <text x="16" y="204" className="em-svg-small" fill={textSecondary}>
          {isPt
            ? 'Dados de alunos, discussões de turmas, documentos privados e chaves de API nunca saem da instância. Modo rede fechada disponível.'
            : 'Student data, class discussions, private documents, and API keys never leave the instance. Air-gapped mode available.'}
        </text>
      </svg>

      {/* Mobile Vertical SVG */}
      <svg
        viewBox="0 0 340 340"
        className="em-svg-mobile em-diagram-mobile"
        role="img"
        aria-hidden="true"
      >
        <rect x="10" y="10" width="320" height="96" rx="8" fill={cardBg} stroke={borderStroke} strokeWidth="1.25" />
        <circle cx="28" cy="32" r="4" fill="#10B981" className="em-pulse-dot" />
        <text x="40" y="36" className="em-svg-mono" fill="#E69B82">
          {isPt ? 'SELF-HOSTED (GRATUITO)' : 'SELF-HOSTED (FREE)'}
        </text>
        <text x="26" y="60" className="em-svg-title" fill={textPrimary}>
          {isPt ? 'Universidade / Docente' : 'University / Faculty'}
        </text>
        <text x="26" y="82" className="em-svg-small" fill={textSecondary}>
          Docker · PostgreSQL · Chaves locais
        </text>

        <line x1="130" y1="106" x2="130" y2="152" stroke="#D47A5C" strokeWidth="2" strokeDasharray="5 5" className="em-flow-line" markerEnd="url(#arrow-blue)" />
        <line x1="210" y1="156" x2="210" y2="110" stroke="#10B981" strokeWidth="1.5" strokeDasharray="4 4" className="em-flow-line" markerEnd="url(#arrow-emerald)" />
        <text x="170" y="135" textAnchor="middle" className="em-svg-small" fill={textMuted}>
          {isPt ? 'Opt-out LGPD / Feed' : 'LGPD Opt-out / Feed'}
        </text>

        <rect x="10" y="158" width="320" height="96" rx="8" fill={cardBg} stroke="url(#hub-border-grad)" strokeWidth="1.75" />
        <circle cx="28" cy="180" r="4" fill="#D47A5C" className="em-pulse-dot" />
        <text x="40" y="184" className="em-svg-mono" fill="#E69B82">
          {isPt ? 'HUB CENTRAL (CLOUD)' : 'CENTRAL HUB (CLOUD)'}
        </text>
        <text x="26" y="208" className="em-svg-title" fill={textPrimary}>
          {isPt ? 'Feed Público · Pautas · Turmas' : 'Public Feed · Briefs · Classes'}
        </text>
        <text x="26" y="230" className="em-svg-small" fill={textSecondary}>
          {isPt ? '5 Áreas Ativas · Acesso Web' : '5 Active Areas · Web Access'}
        </text>

        <text x="10" y="284" className="em-svg-mono" fill="#F87171">
          {isPt ? 'PRIVACIDADE (LGPD):' : 'PRIVACY BOUNDARY (LGPD):'}
        </text>
        <text x="10" y="304" className="em-svg-small" fill={textSecondary}>
          {isPt ? 'Dados de alunos e chaves de API ficam locais.' : 'Student data and API keys stay local.'}
        </text>
      </svg>
    </div>
  );
}

/* 3 Dedicated Illustrations for Operation Modes (Dobra 4) */
export function ModeSelfHostedIllustration({ locale }: { locale: Locale }) {
  const isPt = locale === 'pt';
  return (
    <svg viewBox="0 0 320 110" className="em-mode-svg" fill="none" aria-hidden="true">
      <rect x="10" y="14" width="300" height="82" rx="8" fill="#F8FAFC" stroke="#E2E8F0" />
      <rect x="26" y="28" width="118" height="54" rx="6" fill="#FFFFFF" stroke="#CBD5E1" />
      <circle cx="40" cy="44" r="3.5" fill="#10B981" className="em-pulse-dot" />
      <text x="50" y="48" className="em-svg-mono" fill="#1A332C">
        POSTGRES
      </text>
      <text x="36" y="68" className="em-svg-small" fill="#64748B">
        Docker Local
      </text>
      <path
        d="M 144 55 H 176"
        stroke="#B95F42"
        strokeWidth="1.75"
        strokeDasharray="4 4"
        className="em-flow-line"
      />
      <rect x="176" y="28" width="118" height="54" rx="6" fill="#1A332C" />
      <text x="190" y="48" className="em-svg-mono" fill="#E69B82">
        {isPt ? 'API + CHAVES' : 'API + KEYS'}
      </text>
      <text x="190" y="68" className="em-svg-small" fill="#CBD5E1">
        {isPt ? '100% Autônomo' : '100% Autonomous'}
      </text>
    </svg>
  );
}

export function ModeCloudHubIllustration({ locale }: { locale: Locale }) {
  const isPt = locale === 'pt';
  return (
    <svg viewBox="0 0 320 110" className="em-mode-svg" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="mode-cloud-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#B95F42" />
          <stop offset="100%" stopColor="#203D35" />
        </linearGradient>
      </defs>
      <rect x="10" y="14" width="300" height="82" rx="8" fill="#EFF6FF" stroke="#BFDBFE" />
      <circle cx="64" cy="55" r="22" fill="url(#mode-cloud-grad)" />
      <path
        d="M64 43L67 52L76 55L67 58L64 67L61 58L52 55L61 52L64 43Z"
        fill="#FFFFFF"
      />
      <rect x="104" y="28" width="190" height="22" rx="4" fill="#FFFFFF" stroke="#DBEAFE" />
      <text x="114" y="43" className="em-svg-mono" fill="#9D4B31">
        {isPt ? 'FEED · PAUTAS · TURMAS' : 'FEED · BRIEFS · CLASSES'}
      </text>
      <rect x="104" y="58" width="190" height="22" rx="4" fill="#FFFFFF" stroke="#DBEAFE" />
      <text x="114" y="73" className="em-svg-small" fill="#475569">
        {isPt ? '5 Áreas · Acesso Web Direto' : '5 Areas · Direct Web Access'}
      </text>
    </svg>
  );
}

export function ModeEngineIllustration({ locale }: { locale: Locale }) {
  const isPt = locale === 'pt';
  return (
    <svg viewBox="0 0 320 110" className="em-mode-svg" fill="none" aria-hidden="true">
      <rect x="10" y="14" width="300" height="82" rx="8" fill="#F8FAFC" stroke="#E2E8F0" />
      <rect x="26" y="28" width="82" height="54" rx="6" fill="#FFFFFF" stroke="#CBD5E1" />
      <text x="36" y="50" className="em-svg-mono" fill="#B95F42">
        {isPt ? 'MOTOR' : 'ENGINE'}
      </text>
      <text x="36" y="68" className="em-svg-small" fill="#64748B">
        Prompts
      </text>
      <path
        d="M 108 55 H 126"
        stroke="#B95F42"
        strokeWidth="1.75"
        strokeDasharray="3 3"
        className="em-flow-line"
      />
      <rect x="126" y="28" width="80" height="54" rx="6" fill="#FFFFFF" stroke="#CBD5E1" />
      <text x="136" y="50" className="em-svg-mono" fill="#D97706">
        {isPt ? 'PAUTA' : 'BRIEF'}
      </text>
      <text x="136" y="68" className="em-svg-small" fill="#64748B">
        {isPt ? 'Curadoria' : 'Curation'}
      </text>
      <path
        d="M 206 55 H 224"
        stroke="#10B981"
        strokeWidth="1.75"
        strokeDasharray="3 3"
        className="em-flow-line"
      />
      <rect x="224" y="28" width="70" height="54" rx="6" fill="#ECFDF5" stroke="#A7F3D0" />
      <text x="234" y="50" className="em-svg-mono" fill="#059669">
        FEED
      </text>
      <text x="234" y="68" className="em-svg-small" fill="#065F46">
        Hub
      </text>
    </svg>
  );
}

export function PipelineDiagram({ locale }: { locale: Locale }) {
  const isPt = locale === 'pt';
  const topSteps = isPt
    ? [
        { num: '01', title: 'Coleta de Fontes', sub: 'OpenAlex, Crossref, Leis, GitHub' },
        { num: '02', title: 'Verificação', sub: 'Metadados, DOI e anti-injection' },
        { num: '03', title: 'Análise MRAC', sub: 'R = Σ(wᵢ × sᵢ/4) · Trava < 2' },
        { num: '04', title: 'Pauta IA', sub: 'Fatos, Interpretações, Incertezas' },
      ]
    : [
        { num: '01', title: 'Source Ingestion', sub: 'OpenAlex, Crossref, Laws, GitHub' },
        { num: '02', title: 'Verification', sub: 'Metadata, DOI & anti-injection' },
        { num: '03', title: 'MRAC Scoring', sub: 'R = Σ(wᵢ × sᵢ/4) · Gate < 2' },
        { num: '04', title: 'AI Brief', sub: 'Facts, Interpretations, Gaps' },
      ];

  const bottomSteps = isPt
    ? [
        { num: '05', title: 'Fila de Pautas', sub: 'Pública c/ selo "Pendente"', accent: false },
        {
          num: '06',
          title: 'Revisão Humana',
          sub: 'Checklist: Aprovar / Editar / Reter',
          accent: true,
        },
        {
          num: '07',
          title: 'Unidade de Estudo',
          sub: 'Feed Oficial + Estrelas + Auditoria',
          accent: true,
        },
      ]
    : [
        { num: '05', title: 'Briefs Queue', sub: 'Public w/ "Pending" badge', accent: false },
        {
          num: '06',
          title: 'Human Review',
          sub: 'Checklist: Approve / Edit / Hold',
          accent: true,
        },
        {
          num: '07',
          title: 'Study Unit',
          sub: 'Official Feed + Stars + Audit Log',
          accent: true,
        },
      ];

  return (
    <div className="em-diagram-frame">
      <svg
        viewBox="0 0 880 268"
        className="em-svg-diagram em-diagram-desktop"
        role="img"
        aria-label={
          isPt
            ? 'Pipeline de 7 etapas Human-in-the-Loop da coleta à Unidade de Estudo'
            : '7-stage Human-in-the-Loop pipeline from source collection to Study Unit'
        }
      >
        <defs>
          <linearGradient id="pipe-card-accent-dark" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(185, 95, 66, 0.20)" />
            <stop offset="100%" stopColor="rgba(32, 61, 53, 0.14)" />
          </linearGradient>
        </defs>

        {topSteps.map((step, idx) => {
          const x = 16 + idx * 216;
          return (
            <g key={step.num}>
              <rect
                x={x}
                y="18"
                width="192"
                height="86"
                rx="8"
                fill="#172E28"
                stroke="rgba(255,255,255,0.14)"
                strokeWidth="1.25"
              />
              <text x={x + 14} y="42" className="em-svg-mono" fill="#E69B82">
                {step.num}
              </text>
              <text x={x + 14} y="64" className="em-svg-title" fill="#F8FAFC">
                {step.title}
              </text>
              <text x={x + 14} y="86" className="em-svg-small" fill="#94A3B8">
                {step.sub}
              </text>
              {idx < 3 && (
                <line
                  x1={x + 192}
                  y1="61"
                  x2={x + 210}
                  y2="61"
                  stroke="#D47A5C"
                  strokeWidth="1.75"
                  strokeDasharray="4 4"
                  className="em-flow-line"
                  markerEnd="url(#arrow-blue)"
                />
              )}
            </g>
          );
        })}

        <path
          d="M 760 104 L 760 126 L 130 126 L 130 144"
          fill="none"
          stroke="#D47A5C"
          strokeWidth="1.75"
          strokeDasharray="6 5"
          className="em-flow-line"
          markerEnd="url(#arrow-blue)"
        />

        {bottomSteps.map((step, idx) => {
          const x = 16 + idx * 288;
          return (
            <g key={step.num}>
              <rect
                x={x}
                y="152"
                width="260"
                height="94"
                rx="8"
                fill={step.accent ? 'url(#pipe-card-accent-dark)' : '#172E28'}
                stroke={step.accent ? '#D47A5C' : 'rgba(255,255,255,0.14)'}
                strokeWidth={step.accent ? '1.5' : '1.25'}
              />
              <text x={x + 16} y="178" className="em-svg-mono" fill="#E69B82">
                {step.num}
              </text>
              <text x={x + 16} y="202" className="em-svg-title" fill="#F8FAFC">
                {step.title}
              </text>
              <text x={x + 16} y="224" className="em-svg-small" fill="#CBD5E1">
                {step.sub}
              </text>
              {idx < 2 && (
                <line
                  x1={x + 260}
                  y1="199"
                  x2={x + 282}
                  y2="199"
                  stroke="#D47A5C"
                  strokeWidth="1.75"
                  strokeDasharray="4 4"
                  className="em-flow-line"
                  markerEnd="url(#arrow-blue)"
                />
              )}
            </g>
          );
        })}
      </svg>

      {/* Mobile Vertical 7-Step Pipeline SVG */}
      <svg viewBox="0 0 340 530" className="em-svg-mobile em-diagram-mobile" aria-hidden="true">
        {[...topSteps, ...bottomSteps].map((step, idx) => {
          const y = 10 + idx * 74;
          const isAccent = 'accent' in step && step.accent;
          return (
            <g key={step.num}>
              <rect
                x="10"
                y={y}
                width="320"
                height="58"
                rx="8"
                fill={isAccent ? 'url(#pipe-card-accent-dark)' : '#172E28'}
                stroke={isAccent ? '#D47A5C' : 'rgba(255,255,255,0.14)'}
                strokeWidth="1.25"
              />
              <text x="24" y={y + 23} className="em-svg-mono" fill="#E69B82">
                {step.num}
              </text>
              <text x="52" y={y + 24} className="em-svg-title" fill="#F8FAFC">
                {step.title}
              </text>
              <text x="24" y={y + 44} className="em-svg-small" fill="#CBD5E1">
                {step.sub}
              </text>
              {idx < 6 && (
                <line
                  x1="170"
                  y1={y + 58}
                  x2="170"
                  y2={y + 72}
                  stroke="#D47A5C"
                  strokeWidth="1.5"
                  strokeDasharray="3 3"
                />
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function VolunteerCycleDiagram({ locale }: { locale: Locale }) {
  const isPt = locale === 'pt';
  return (
    <div className="em-diagram-frame">
      <svg
        viewBox="0 0 880 158"
        className="em-svg-diagram em-diagram-desktop"
        role="img"
        aria-label={
          isPt
            ? 'Ciclo de revisão de colaboradores voluntários e emissão de horas complementares'
            : 'Volunteer curator review cycle and complementary credit issuance'
        }
      >
        <defs>
          <linearGradient id="vol-card-accent" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(185, 95, 66, 0.09)" />
            <stop offset="100%" stopColor="rgba(32, 61, 53, 0.05)" />
          </linearGradient>
        </defs>

        {/* Box 1 */}
        <rect
          x="16"
          y="16"
          width="264"
          height="124"
          rx="8"
          fill="#FFFFFF"
          stroke="var(--em-border-strong)"
          strokeWidth="1.25"
        />
        <text x="32" y="40" className="em-svg-mono" fill="var(--em-accent-text)">
          {isPt ? '1. CHECKLIST DE REVISÃO' : '1. REVIEW CHECKLIST'}
        </text>
        <path
          d="M32 62 l3 3 l6 -6"
          stroke="#10B981"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <text x="47" y="66" className="em-svg-body" fill="var(--em-text-primary)">
          {isPt ? 'Fonte primária existe e abre' : 'Primary source verified'}
        </text>
        <path
          d="M32 86 l3 3 l6 -6"
          stroke="#10B981"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <text x="47" y="90" className="em-svg-body" fill="var(--em-text-primary)">
          {isPt ? 'Trecho citado sustenta o texto' : 'Quoted excerpt supports claim'}
        </text>
        <path
          d="M32 110 l3 3 l6 -6"
          stroke="#10B981"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <text x="47" y="114" className="em-svg-body" fill="var(--em-text-primary)">
          {isPt ? 'Vínculo curricular válido' : 'Valid syllabus link'}
        </text>

        <line
          x1="280"
          y1="78"
          x2="302"
          y2="78"
          stroke="#D47A5C"
          strokeWidth="1.75"
          strokeDasharray="4 4"
          className="em-flow-line"
          markerEnd="url(#arrow-blue)"
        />

        {/* Box 2 */}
        <rect
          x="308"
          y="16"
          width="264"
          height="124"
          rx="8"
          fill="#FFFFFF"
          stroke="var(--em-border-strong)"
          strokeWidth="1.25"
        />
        <text x="324" y="40" className="em-svg-mono" fill="var(--em-accent-text)">
          {isPt ? '2. DECISÃO REGISTRADA' : '2. LOGGED DECISION'}
        </text>
        <text x="324" y="66" className="em-svg-body" fill="var(--em-text-primary)">
          {isPt ? 'Aprovar para o Feed Oficial' : 'Approve to Official Feed'}
        </text>
        <text x="324" y="90" className="em-svg-body" fill="var(--em-text-primary)">
          {isPt ? 'Editar síntese e Aprovar' : 'Edit synthesis & Approve'}
        </text>
        <text x="324" y="114" className="em-svg-body" fill="var(--em-text-primary)">
          {isPt ? 'Rejeitar ou Suspender com log' : 'Reject or Suspend with log'}
        </text>

        <line
          x1="572"
          y1="78"
          x2="594"
          y2="78"
          stroke="#D47A5C"
          strokeWidth="1.75"
          strokeDasharray="4 4"
          className="em-flow-line"
          markerEnd="url(#arrow-blue)"
        />

        {/* Box 3 */}
        <rect
          x="600"
          y="16"
          width="264"
          height="124"
          rx="8"
          fill="url(#vol-card-accent)"
          stroke="#B95F42"
          strokeWidth="1.5"
        />
        <text x="616" y="40" className="em-svg-mono" fill="var(--em-accent-text)">
          {isPt ? '3. RECONHECIMENTO' : '3. RECOGNITION'}
        </text>
        <text x="616" y="66" className="em-svg-body" fill="var(--em-text-primary)">
          {isPt ? 'Crédito público (Lattes/GitHub)' : 'Public credit (Lattes/GitHub)'}
        </text>
        <text x="616" y="90" className="em-svg-body" fill="var(--em-text-primary)">
          {isPt ? 'Certificado: 30 min / Unidade' : 'Certificate: 30 min / Unit'}
        </text>
        <text x="616" y="114" className="em-svg-body" fill="var(--em-text-primary)">
          {isPt ? 'Cota Cloud para revisores ativos' : 'Cloud quota for active curators'}
        </text>
      </svg>

      {/* Mobile Vertical Volunteer Cycle SVG */}
      <svg viewBox="0 0 340 360" className="em-svg-mobile em-diagram-mobile" aria-hidden="true">
        <rect x="10" y="10" width="320" height="96" rx="8" fill="#FFFFFF" stroke="var(--em-border-strong)" />
        <text x="24" y="34" className="em-svg-mono" fill="var(--em-accent-text)">
          {isPt ? '1. CHECKLIST DE REVISÃO' : '1. REVIEW CHECKLIST'}
        </text>
        <text x="24" y="58" className="em-svg-small" fill="var(--em-text-primary)">
          {isPt ? 'Fonte existe · Trecho sustenta · Vínculo PPC' : 'Source exists · Excerpt verified · Syllabus link'}
        </text>
        <text x="24" y="80" className="em-svg-small" fill="var(--em-text-muted)">
          {isPt ? 'Preenchimento obrigatório anti-abuso' : 'Mandatory anti-abuse check'}
        </text>

        <line x1="170" y1="106" x2="170" y2="128" stroke="#D47A5C" strokeWidth="1.75" strokeDasharray="4 4" />

        <rect x="10" y="130" width="320" height="96" rx="8" fill="#FFFFFF" stroke="var(--em-border-strong)" />
        <text x="24" y="154" className="em-svg-mono" fill="var(--em-accent-text)">
          {isPt ? '2. DECISÃO REGISTRADA' : '2. LOGGED DECISION'}
        </text>
        <text x="24" y="178" className="em-svg-small" fill="var(--em-text-primary)">
          {isPt ? 'Aprovar, Editar ou Suspender com log' : 'Approve, Edit, or Suspend with log'}
        </text>
        <text x="24" y="200" className="em-svg-small" fill="var(--em-text-muted)">
          {isPt ? 'Rastreabilidade pública por revisão' : 'Public traceability per review'}
        </text>

        <line x1="170" y1="226" x2="170" y2="248" stroke="#D47A5C" strokeWidth="1.75" strokeDasharray="4 4" />

        <rect x="10" y="250" width="320" height="96" rx="8" fill="url(#vol-card-accent)" stroke="#B95F42" strokeWidth="1.5" />
        <text x="24" y="274" className="em-svg-mono" fill="var(--em-accent-text)">
          {isPt ? '3. RECONHECIMENTO' : '3. RECOGNITION'}
        </text>
        <text x="24" y="298" className="em-svg-small" fill="var(--em-text-primary)">
          {isPt ? 'Crédito público + Certificado 30 min/Unidade' : 'Public credit + 30 min/Unit certificate'}
        </text>
        <text x="24" y="320" className="em-svg-small" fill="var(--em-text-secondary)">
          {isPt ? 'Cota Cloud para revisores ativos' : 'Cloud quota for active curators'}
        </text>
      </svg>
    </div>
  );
}
