import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Compass,
  FileCode2,
  FlaskConical,
  Globe,
  Lock,
  Menu,
  Newspaper,
  ShieldCheck,
  X,
} from 'lucide-react';
import { getDictionary } from '@ementaris/i18n';
import type { AuthUserSummary, Locale } from '@ementaris/types';
import { Badge, Button } from '@ementaris/ui';
import {
  HybridArchitectureDiagram,
  ModeCloudHubIllustration,
  ModeEngineIllustration,
  ModeSelfHostedIllustration,
  PipelineDiagram,
  PolarisMark,
  VolunteerCycleDiagram,
} from '../components/EditorialDiagrams';
import { HeroIllustration } from '../components/HeroIllustration';
import { PipelineShowcase } from '../components/PipelineShowcase';
import { GITHUB_REPO_URL } from '../config/links';

const API_DOCS_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3001/api/v1').replace(
  /\/api\/v1\/?$/,
  '/api/docs',
);

const MRAC_COLORS = ['#B95F42', '#2A594B', '#C98A4B', '#3E6E78', '#52806A', '#7E8F88'];

const SAMPLE_AUDIT_LOG = `{
  "unit_id": "EU-2026-0418",
  "status": "published_after_human_review",
  "area": "Direito Administrativo",
  "mrac_score": 0.93,
  "link_type": "explicita",
  "model": "editorial-engine-v2",
  "prompt_version": "mrac-prompt@1.4.0",
  "sources": [
    { "type": "legislation", "id": "lei-14133-2021", "verified": true }
  ],
  "human_review": {
    "checklist_passed": true,
    "decision": "approved",
    "complementary_credit_minutes": 30,
    "reviewed_at": "2026-11-28T19:42:10Z"
  }
}`;

interface LandingPageProps {
  locale: Locale;
  user: AuthUserSummary | null;
  demoBusy?: boolean;
  onToggleLocale: () => void;
  onOpenFeed: () => void;
  onEnterDemo?: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onOpenLegal?: (doc: 'terms' | 'privacy' | 'cookies') => void;
}

export function LandingPage({
  locale,
  user,
  demoBusy = false,
  onToggleLocale,
  onOpenFeed,
  onEnterDemo,
  onOpenAuth,
  onOpenLegal,
}: LandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedProfileIdx, setSelectedProfileIdx] = useState<number>(0);

  const t = getDictionary(locale);

  const navLinks = [
    { href: '#arquitetura', label: t.nav.hybrid },
    { href: '#pipeline', label: t.nav.pipeline },
    { href: '#curadoria', label: t.nav.curation },
    { href: '#perfis', label: t.nav.profiles },
    { href: '#auditoria', label: t.nav.scope },
  ];

  const activeProfile = t.profiles.items[selectedProfileIdx] ?? t.profiles.items[0]!;
  const modeIllustrations = [
    <ModeSelfHostedIllustration key="sh" locale={locale} />,
    <ModeCloudHubIllustration key="ch" locale={locale} />,
    <ModeEngineIllustration key="en" locale={locale} />,
  ];

  return (
    <div className="em-page">
      <header className="em-header">
        {onEnterDemo && (
          <div className="em-eval-strip">
            <div className="em-container em-eval-strip-inner">
              <span className="em-eval-strip-text">
                {locale === 'pt'
                  ? 'Modo demonstração disponível para avaliadores (opcional). Você pode criar contas.'
                  : 'Demonstration mode available for evaluators (optional). You can also create accounts.'}
              </span>
              <button
                type="button"
                className="em-eval-demo-btn"
                disabled={demoBusy}
                onClick={onEnterDemo}
              >
                <FlaskConical size={13} aria-hidden="true" />
                {demoBusy
                  ? locale === 'pt'
                    ? 'Abrindo Demonstração...'
                    : 'Opening Demo...'
                  : locale === 'pt'
                    ? 'Explorar Demonstração (Avaliadores)'
                    : 'Explore Demo (Evaluators)'}
                <ArrowRight size={13} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
        <div className="em-container em-header-inner">
          <a href="#top" className="em-brand-link">
            <PolarisMark />
            <span className="em-brand-name">{t.brand.name}</span>
          </a>

          <nav className="em-header-nav" aria-label="Main navigation">
            {navLinks.map((link) => (
              <a key={link.href} href={link.href}>
                {link.label}
              </a>
            ))}
          </nav>

          <div className="em-header-actions">
            <button
              type="button"
              className="em-dark-btn"
              onClick={onToggleLocale}
              aria-label={t.controls.language}
            >
              <Globe size={14} />
              {locale === 'pt' ? 'PT' : 'EN'}
            </button>

            {user ? (
              <Button
                variant="primary"
                size="sm"
                className="em-desktop-only"
                onClick={onOpenFeed}
                style={{ borderRadius: '6px', padding: '0.45rem 1rem' }}
              >
                <Newspaper size={14} />
                {locale === 'pt' ? 'Abrir Feed Editorial' : 'Open Editorial Feed'}
                <ArrowRight size={14} />
              </Button>
            ) : (
              <>
                <button
                  type="button"
                  className="em-dark-ghost em-desktop-only"
                  onClick={() => onOpenAuth('login')}
                >
                  {t.nav.login}
                </button>
                <Button
                  variant="primary"
                  size="sm"
                  className="em-desktop-only"
                  onClick={() => onOpenAuth('register')}
                  style={{ borderRadius: '6px', padding: '0.45rem 1rem' }}
                >
                  {locale === 'pt' ? 'Criar Conta' : 'Sign Up'}
                  <ArrowRight size={14} />
                </Button>
              </>
            )}

            <button
              type="button"
              className="em-dark-btn em-mobile-only"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? t.controls.closeMenu : t.controls.openMenu}
            >
              {mobileMenuOpen ? <X size={16} /> : <Menu size={16} />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="em-mobile-drawer">
            {navLinks.map((link) => (
              <a key={link.href} href={link.href} onClick={() => setMobileMenuOpen(false)}>
                {link.label}
              </a>
            ))}
            <div className="em-cta-row" style={{ marginTop: '0.5rem' }}>
              {!user && (
                <button
                  type="button"
                  className="em-dark-btn"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth('login');
                  }}
                >
                  {t.nav.login}
                </button>
              )}
              <Button
                variant="primary"
                size="sm"
                style={{ borderRadius: '6px' }}
                onClick={() => {
                  setMobileMenuOpen(false);
                  if (user) {
                    onOpenFeed();
                  } else {
                    onOpenAuth('register');
                  }
                }}
              >
                {user
                  ? locale === 'pt'
                    ? 'Abrir Feed Editorial'
                    : 'Open Editorial Feed'
                  : locale === 'pt'
                    ? 'Criar Conta'
                    : 'Sign Up'}
                <ArrowRight size={14} />
              </Button>
            </div>
          </div>
        )}
      </header>

      <main id="top">
        {/* Dobra 1: Hero Split */}
        <section className="em-hero-band">
          <div className="em-container">
            <div className="em-hero-grid">
              <div>
                <p className="em-eyebrow">{t.hero.eyebrow}</p>
                <h1 className="em-hero-title">{t.hero.title}</h1>
                <p className="em-hero-subtitle">{t.hero.subtitle}</p>

                <div className="em-cta-row">
                  <Button
                    variant="primary"
                    onClick={() => (user ? onOpenFeed() : onOpenAuth('login'))}
                    style={{ borderRadius: '6px', padding: '0.7rem 1.35rem' }}
                  >
                    <Compass size={16} />
                    {user
                      ? locale === 'pt'
                        ? 'Abrir Feed Editorial'
                        : 'Open Editorial Feed'
                      : locale === 'pt'
                        ? 'Entrar na Plataforma'
                        : 'Sign In to Platform'}
                    <ArrowRight size={15} />
                  </Button>

                  <a
                    href={GITHUB_REPO_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="em-btn-link"
                  >
                    <Button
                      variant="secondary"
                      type="button"
                      style={{ borderRadius: '6px', padding: '0.7rem 1.35rem' }}
                    >
                      {t.hero.ctaSecondary}
                      <ArrowUpRight size={15} />
                    </Button>
                  </a>
                </div>
              </div>

              <HeroIllustration locale={locale} />
            </div>

            <div className="em-impact-bar">
              {t.hero.metrics.map((metric) => (
                <div key={metric.label} className="em-impact-cell">
                  <p className="em-impact-value">{metric.value}</p>
                  <p className="em-impact-label">{metric.label}</p>
                  <p className="em-impact-detail">{metric.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Dobra 2: Interactive 4-Step Showcase */}
        <section className="em-band-subtle">
          <div className="em-container">
            <PipelineShowcase locale={locale} onExploreDemo={onOpenFeed} />
          </div>
        </section>

        {/* Dobra 3: Open-Core Hybrid Diagram */}
        <section id="arquitetura" className="em-band-dark">
          <div className="em-container">
            <div className="em-split-head">
              <div>
                <p className="em-eyebrow">{t.hybrid.eyebrow}</p>
                <h2 className="em-section-title" style={{ marginBottom: 0 }}>
                  {t.hybrid.title}
                </h2>
              </div>
              <p className="em-section-subtitle">{t.hybrid.subtitle}</p>
            </div>

            <HybridArchitectureDiagram locale={locale} onDarkBand />
          </div>
        </section>

        {/* Dobra 4: 3 Illustrated Operation Modes */}
        <section className="em-band-light">
          <div className="em-container">
            <div className="em-modes-grid">
              {t.hybrid.cards.map((card, idx) => (
                <div key={card.code} className="em-mode-card">
                  {modeIllustrations[idx]}
                  <div>
                    <p
                      style={{
                        fontFamily: 'var(--em-font-mono)',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        color: 'var(--em-accent-text)',
                        margin: '0 0 0.4rem',
                      }}
                    >
                      {card.code}
                    </p>
                    <h3
                      style={{
                        fontFamily: 'var(--em-font-display)',
                        fontSize: '1.25rem',
                        fontWeight: 700,
                        margin: '0 0 0.5rem',
                        color: 'var(--em-text-primary)',
                      }}
                    >
                      {card.heading}
                    </h3>
                    <p
                      style={{
                        fontSize: '0.9375rem',
                        lineHeight: 1.6,
                        color: 'var(--em-text-secondary)',
                        margin: 0,
                      }}
                    >
                      {card.body}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Dobra 5: Pipeline 7 Stages + MRAC Proportional Bar */}
        <section id="pipeline" className="em-band-dark">
          <div className="em-container">
            <div className="em-split-head">
              <div>
                <p className="em-eyebrow">{t.pipeline.eyebrow}</p>
                <h2 className="em-section-title" style={{ marginBottom: 0 }}>
                  {t.pipeline.title}
                </h2>
              </div>
              <p className="em-section-subtitle">{t.pipeline.subtitle}</p>
            </div>

            <PipelineDiagram locale={locale} />

            <div
              style={{
                backgroundColor: 'var(--em-dark-surface)',
                border: '1px solid var(--em-dark-border)',
                borderRadius: '8px',
                padding: '1.25rem 1.5rem',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '0.5rem',
                }}
              >
                <span style={{ fontWeight: 600, color: '#FFFFFF', fontSize: '0.9375rem' }}>
                  {t.pipeline.mracCriteriaTitle}
                </span>
                <Badge tone="accent" mono>
                  {t.pipeline.mracFormulaLabel}
                </Badge>
              </div>
              <div className="em-mrac-bar">
                {t.pipeline.mracCriteria.map((c, idx) => (
                  <div
                    key={c.label}
                    style={{
                      width: c.weight,
                      backgroundColor: MRAC_COLORS[idx % MRAC_COLORS.length],
                    }}
                    title={`${c.label}: ${c.weight}`}
                  />
                ))}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
                {t.pipeline.mracCriteria.map((c, idx) => (
                  <span
                    key={c.label}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.375rem',
                      fontSize: '0.78rem',
                      fontFamily: 'var(--em-font-mono)',
                      color: '#CBD5E1',
                    }}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 2,
                        backgroundColor: MRAC_COLORS[idx % MRAC_COLORS.length],
                      }}
                    />
                    {c.label} {c.weight}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Dobra 5B: Pilares Metodológicos (MRAC · Rigor Epistêmico · Fila Aberta) */}
        <section id="pilares" className="em-band-pillars">
          <div className="em-container">
            <div className="em-editorial-cols em-editorial-cols--standalone">
              {t.pipeline.concepts.map((item) => (
                <div key={item.code} className="em-editorial-col em-editorial-col--surface">
                  <p className="em-eyebrow" style={{ marginBottom: '0.5rem' }}>
                    {item.code}
                  </p>
                  <h3 className="em-editorial-col-title">{item.heading}</h3>
                  <p className="em-editorial-col-body">{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Dobra 6: Volunteer Curators Program */}
        <section id="curadoria" className="em-band-light">
          <div className="em-container">
            <div className="em-split-head">
              <div>
                <p className="em-eyebrow">{t.curation.eyebrow}</p>
                <h2 className="em-section-title" style={{ marginBottom: 0 }}>
                  {t.curation.title}
                </h2>
              </div>
              <p className="em-section-subtitle">{t.curation.subtitle}</p>
            </div>

            <VolunteerCycleDiagram locale={locale} />

            <div className="em-highlight-banner">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', marginBottom: '0.5rem' }}>
                <ShieldCheck size={20} color="var(--em-accent-primary)" />
                <h3
                  style={{
                    fontFamily: 'var(--em-font-display)',
                    fontSize: '1.1875rem',
                    fontWeight: 700,
                    margin: 0,
                  }}
                >
                  {t.curation.antiAbuseTitle}
                </h3>
              </div>
              <p style={{ fontSize: '0.95rem', lineHeight: 1.65, color: 'var(--em-text-secondary)', margin: 0 }}>
                {t.curation.antiAbuseBody}
              </p>
            </div>
          </div>
        </section>

        {/* Dobra 7: Profiles Switcher */}
        <section id="perfis" className="em-band-dark">
          <div className="em-container">
            <div className="em-split-head">
              <div>
                <p className="em-eyebrow">{t.profiles.eyebrow}</p>
                <h2 className="em-section-title" style={{ marginBottom: 0 }}>
                  {t.profiles.title}
                </h2>
              </div>
              <p className="em-section-subtitle">{t.profiles.subtitle}</p>
            </div>

            <div className="em-profile-pills" role="tablist" aria-label="User profiles">
              {t.profiles.items.map((item, idx) => (
                <button
                  key={item.name}
                  type="button"
                  role="tab"
                  aria-selected={selectedProfileIdx === idx}
                  className={`em-profile-pill ${
                    selectedProfileIdx === idx ? 'em-profile-pill--active' : ''
                  }`}
                  onClick={() => setSelectedProfileIdx(idx)}
                >
                  {item.name}
                </button>
              ))}
            </div>

            <div className="em-profile-spotlight">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '0.75rem',
                  marginBottom: '0.875rem',
                }}
              >
                <h3
                  style={{
                    fontFamily: 'var(--em-font-display)',
                    fontSize: '1.625rem',
                    fontWeight: 700,
                    color: '#FFFFFF',
                    margin: 0,
                  }}
                >
                  {activeProfile.name}
                </h3>
                <span className="em-domain-chip">{activeProfile.tag}</span>
              </div>
              <p style={{ fontSize: '1.0625rem', lineHeight: 1.65, color: '#CBD5E1', margin: 0 }}>
                {activeProfile.description}
              </p>
              <div className="em-profile-rule">
                <Lock size={14} color="var(--em-accent-text)" />
                <span>{activeProfile.backendRule}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Dobra 8: Traceability & Final CTA */}
        <section id="auditoria" className="em-band-light">
          <div className="em-container" style={{ display: 'flex', flexDirection: 'column', gap: '3rem' }}>
            <div>
              <div className="em-split-head">
                <div>
                  <p className="em-eyebrow">{t.audit.eyebrow}</p>
                  <h2 className="em-section-title" style={{ marginBottom: 0 }}>
                    {t.audit.title}
                  </h2>
                </div>
                <p className="em-section-subtitle">{t.audit.subtitle}</p>
              </div>

              <div className="em-audit-grid">
                <div className="em-audit-pillars">
                  {t.audit.pillars.map((pillar) => (
                    <div key={pillar.code} className="em-audit-pillar">
                      <p
                        style={{
                          fontFamily: 'var(--em-font-mono)',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          color: 'var(--em-accent-text)',
                          margin: '0 0 0.35rem',
                        }}
                      >
                        {pillar.code}
                      </p>
                      <h3
                        style={{
                          fontFamily: 'var(--em-font-display)',
                          fontSize: '1.125rem',
                          fontWeight: 700,
                          margin: '0 0 0.35rem',
                        }}
                      >
                        {pillar.heading}
                      </h3>
                      <p
                        style={{
                          fontSize: '0.9375rem',
                          lineHeight: 1.55,
                          color: 'var(--em-text-secondary)',
                          margin: 0,
                        }}
                      >
                        {pillar.body}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="em-audit-log-box">
                  <div className="em-audit-log-head">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                      <FileCode2 size={15} />
                      {t.audit.logTitle}
                    </span>
                    <span>audit-log.json</span>
                  </div>
                  <pre className="em-audit-log-pre">{SAMPLE_AUDIT_LOG}</pre>
                </div>
              </div>

              <p
                style={{
                  marginTop: '1.5rem',
                  fontSize: '0.875rem',
                  color: 'var(--em-text-muted)',
                  borderTop: '1px solid var(--em-border-hairline)',
                  paddingTop: '1rem',
                }}
              >
                {t.audit.scopeFooterNote}
              </p>
            </div>

            <div style={{ textAlign: 'center', padding: '1rem 0' }}>
              <h2 className="em-section-title" style={{ marginBottom: '1.5rem' }}>
                {t.ctaFinal.title}
              </h2>
              <div className="em-cta-row" style={{ justifyContent: 'center' }}>
                <Button
                  variant="primary"
                  onClick={onOpenFeed}
                  style={{ borderRadius: '6px', padding: '0.7rem 1.5rem' }}
                >
                  {locale === 'pt' ? 'Abrir Feed Editorial' : 'Open Editorial Feed'}
                  <ArrowRight size={15} />
                </Button>
                <a
                  href={GITHUB_REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="em-btn-link"
                >
                  <Button
                    variant="secondary"
                    type="button"
                    style={{ borderRadius: '6px', padding: '0.7rem 1.35rem' }}
                  >
                    {t.ctaFinal.btnGithub}
                    <ArrowUpRight size={15} />
                  </Button>
                </a>
                <a href={API_DOCS_URL} target="_blank" rel="noopener noreferrer" className="em-btn-link">
                  <Button variant="ghost" type="button" style={{ borderRadius: '6px' }}>
                    {t.ctaFinal.btnSpec}
                    <ArrowUpRight size={14} />
                  </Button>
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="em-footer">
        <div className="em-container">
          <div className="em-footer-grid">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', marginBottom: '0.875rem' }}>
                <PolarisMark />
                <span
                  style={{
                    fontFamily: 'var(--em-font-display)',
                    fontSize: '1.2rem',
                    fontWeight: 700,
                    color: '#FFFFFF',
                  }}
                >
                  {t.brand.name}
                </span>
              </div>
              <p style={{ fontSize: '0.9rem', lineHeight: 1.6, margin: '0 0 0.75rem', maxWidth: '42ch' }}>
                {t.footer.brandLine}
              </p>
              <p style={{ fontSize: '0.8125rem', margin: 0 }}>{t.footer.lgpdLine}</p>
            </div>

            <div>
              <h3 className="em-footer-heading">{locale === 'pt' ? 'Plataforma' : 'Platform'}</h3>
              <ul className="em-footer-links">
                {navLinks.map((link) => (
                  <li key={link.href}>
                    <a href={link.href}>{link.label}</a>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="em-footer-heading">
                {locale === 'pt' ? 'Recursos Abertos' : 'Open Resources'}
              </h3>
              <ul className="em-footer-links">
                <li>
                  <a href={GITHUB_REPO_URL} target="_blank" rel="noopener noreferrer">
                    GitHub (Self-Hosted)
                  </a>
                </li>
                <li>
                  <a href={API_DOCS_URL} target="_blank" rel="noopener noreferrer">
                    API &amp; OpenAPI
                  </a>
                </li>
                <li>
                  <a href="#auditoria">{locale === 'pt' ? 'Logs & Auditoria' : 'Logs & Audit'}</a>
                </li>
                <li>
                  <a
                    href="/termos"
                    onClick={(e) => {
                      if (onOpenLegal) {
                        e.preventDefault();
                        onOpenLegal('terms');
                      }
                    }}
                  >
                    {locale === 'pt' ? 'Termos de Uso' : 'Terms of Use'}
                  </a>
                </li>
                <li>
                  <a
                    href="/privacidade"
                    onClick={(e) => {
                      if (onOpenLegal) {
                        e.preventDefault();
                        onOpenLegal('privacy');
                      }
                    }}
                  >
                    {locale === 'pt' ? 'Política de Privacidade' : 'Privacy Policy'}
                  </a>
                </li>
                <li>
                  <a
                    href="/cookies"
                    onClick={(e) => {
                      if (onOpenLegal) {
                        e.preventDefault();
                        onOpenLegal('cookies');
                      }
                    }}
                  >
                    {locale === 'pt' ? 'Política de Cookies' : 'Cookie Policy'}
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="em-footer-bottom">
            <span>© 2026 Ementaris · Apache-2.0 License</span>
            <span>
              {locale === 'pt'
                ? '5 Áreas Ativas: Administração · TI · Jornalismo · Medicina · Direito'
                : '5 Active Areas: Administration · IT · Journalism · Medicine · Law'}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
