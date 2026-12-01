import type { Locale } from '@ementaris/types';

export function HeroIllustration({ locale }: { locale: Locale }) {
  const isPt = locale === 'pt';

  return (
    <div className="em-hero-visual" aria-hidden="true">
      <svg viewBox="0 0 540 460" className="em-hero-svg" fill="none">
        <defs>
          <radialGradient id="hero-orb-glow" cx="50%" cy="46%" r="52%">
            <stop offset="0%" stopColor="rgba(185, 95, 66, 0.14)" />
            <stop offset="55%" stopColor="rgba(32, 61, 53, 0.08)" />
            <stop offset="100%" stopColor="rgba(185, 95, 66, 0)" />
          </radialGradient>
          <linearGradient id="hero-blue-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#B95F42" />
            <stop offset="100%" stopColor="#203D35" />
          </linearGradient>
          <linearGradient id="hero-dark-panel" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1A332C" />
            <stop offset="100%" stopColor="#203D35" />
          </linearGradient>
        </defs>

        {/* Ambient radial glow */}
        <circle cx="270" cy="225" r="215" fill="url(#hero-orb-glow)" />

        {/* Subtle technical grid lines */}
        <path
          d="M 40 225 H 500 M 270 30 V 430"
          stroke="rgba(32, 61, 53, 0.12)"
          strokeWidth="1"
          strokeDasharray="3 5"
        />

        {/* Top Source Ingestion Chips */}
        <g className="em-float-slow">
          <rect
            x="24"
            y="24"
            width="224"
            height="76"
            rx="8"
            fill="#FFFFFF"
            stroke="rgba(15, 23, 42, 0.12)"
            strokeWidth="1.25"
          />
          <circle cx="44" cy="48" r="4.5" fill="#B95F42" className="em-pulse-dot" />
          <text x="58" y="52" className="em-svg-mono" fill="#9D4B31">
            {isPt ? 'COLETA AUTOMATIZADA' : 'AUTOMATED INGESTION'}
          </text>
          <text x="40" y="74" className="em-svg-small" fill="#334155" fontWeight="600">
            OpenAlex · Crossref · Planalto
          </text>
          <text x="40" y="90" className="em-svg-small" fill="#64748B">
            {isPt ? 'DOI & URL verificados' : 'Verified DOI & URL'}
          </text>
        </g>

        <g className="em-float-delayed">
          <rect
            x="292"
            y="24"
            width="224"
            height="76"
            rx="8"
            fill="#FFFFFF"
            stroke="rgba(15, 23, 42, 0.12)"
            strokeWidth="1.25"
          />
          <circle cx="312" cy="48" r="4.5" fill="#203D35" className="em-pulse-dot" />
          <text x="326" y="52" className="em-svg-mono" fill="#203D35">
            {isPt ? 'ADERÊNCIA MRAC' : 'MRAC SCORING'}
          </text>
          <rect x="308" y="64" width="190" height="7" rx="3" fill="#E2E8F0" />
          <rect x="308" y="64" width="166" height="7" rx="3" fill="url(#hero-blue-grad)" />
          <text x="308" y="88" className="em-svg-mono" fill="#1A332C">
            R = 0.91 · {isPt ? 'Vínculo Explícito' : 'Explicit Link'}
          </text>
        </g>

        {/* Animated connectors to Central Polaris Hub */}
        <path
          d="M 136 100 C 136 146, 230 140, 248 176"
          stroke="#B95F42"
          strokeWidth="2"
          strokeDasharray="5 5"
          className="em-flow-line"
        />
        <path
          d="M 404 100 C 404 146, 310 140, 292 176"
          stroke="#203D35"
          strokeWidth="2"
          strokeDasharray="5 5"
          className="em-flow-line"
        />

        {/* Central Polaris Core */}
        <circle cx="270" cy="202" r="34" fill="url(#hero-blue-grad)" />
        <path
          d="M270 180L274.5 197.5L292 202L274.5 206.5L270 224L265.5 206.5L248 202L265.5 197.5L270 180Z"
          fill="#FFFFFF"
        />
        <circle cx="270" cy="202" r="3" fill="#B95F42" />

        {/* Flow down to Study Unit Card */}
        <line
          x1="270"
          y1="236"
          x2="270"
          y2="274"
          stroke="#10B981"
          strokeWidth="2.25"
          strokeDasharray="4 4"
          className="em-flow-line"
        />

        {/* Main Output Preview Panel (High-contrast Obsidian UI Card) */}
        <rect
          x="40"
          y="278"
          width="460"
          height="156"
          rx="10"
          fill="url(#hero-dark-panel)"
          stroke="rgba(185, 95, 66, 0.45)"
          strokeWidth="1.5"
        />
        <circle cx="62" cy="304" r="4.5" fill="#10B981" className="em-pulse-dot" />
        <text x="76" y="308" className="em-svg-mono" fill="#34D399">
          {isPt ? 'UNIDADE DE ESTUDO · REVISÃO HUMANA' : 'STUDY UNIT · HUMAN REVIEWED'}
        </text>
        <rect x="386" y="293" width="96" height="22" rx="4" fill="rgba(185, 95, 66, 0.24)" />
        <text x="434" y="308" textAnchor="middle" className="em-svg-mono" fill="#93C5FD">
          {isPt ? '+30 min Ext.' : '+30 min Credit'}
        </text>

        <text x="58" y="338" className="em-svg-title" fill="#FFFFFF">
          {isPt
            ? 'Direito Administrativo & Governança de Dados'
            : 'Administrative Law & Data Governance'}
        </text>

        {/* 3 epistemic mini-pills inside output */}
        <rect x="58" y="356" width="132" height="32" rx="5" fill="rgba(255,255,255,0.06)" />
        <text x="70" y="376" className="em-svg-small" fill="#E2E8F0">
          {isPt ? 'Fatos Verificados' : 'Verified Facts'}
        </text>

        <rect x="200" y="356" width="132" height="32" rx="5" fill="rgba(255,255,255,0.06)" />
        <text x="212" y="376" className="em-svg-small" fill="#E2E8F0">
          {isPt ? 'Interpretações' : 'Interpretations'}
        </text>

        <rect x="342" y="356" width="140" height="32" rx="5" fill="rgba(255,255,255,0.06)" />
        <text x="354" y="376" className="em-svg-small" fill="#E2E8F0">
          {isPt ? 'Incertezas & Fontes' : 'Gaps & Sources'}
        </text>

        <text x="58" y="414" className="em-svg-mono" fill="#94A3B8">
          {isPt
            ? 'PPC: Direito Público · Auditoria Pública Exportável (JSON/MD)'
            : 'Syllabus: Public Law · Exportable Public Audit (JSON/MD)'}
        </text>
      </svg>
    </div>
  );
}
