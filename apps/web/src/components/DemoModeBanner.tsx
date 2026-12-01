import { useEffect, useRef } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  FlaskConical,
  Info,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type {
  AuthUserSummary,
  DemoPersonaItem,
  DemoPersonaKey,
  Locale,
} from '@ementaris/types';

const DEMO_PERSONA_BUTTONS: Array<{
  personaKey: DemoPersonaKey;
  shortLabel: string;
  enShortLabel: string;
}> = [
  { personaKey: 'demo_estudante', shortLabel: 'Estudante', enShortLabel: 'Student' },
  {
    personaKey: 'demo_colaborador',
    shortLabel: 'Colaborador Voluntário',
    enShortLabel: 'Volunteer Collaborator',
  },
  { personaKey: 'demo_docente', shortLabel: 'Docente', enShortLabel: 'Faculty' },
  {
    personaKey: 'demo_admin_ies',
    shortLabel: 'Admin de Universidade',
    enShortLabel: 'University Admin',
  },
  {
    personaKey: 'demo_admin_hub',
    shortLabel: 'Admin do Hub Central',
    enShortLabel: 'Hub Central Admin',
  },
  { personaKey: 'demo_autodidata', shortLabel: 'Autodidata', enShortLabel: 'Self-Learner' },
];

export function resolveActiveDemoKey(user: AuthUserSummary): DemoPersonaKey {
  if (user.demoPersonaKey) return user.demoPersonaKey;
  if (user.isHubAdmin) return 'demo_admin_hub';
  if (user.perspective === 'ADMIN') return 'demo_admin_ies';
  if (user.perspective === 'FACULTY') return 'demo_docente';
  if (user.perspective === 'COLLABORATOR') return 'demo_colaborador';
  if (user.perspective === 'STUDENT') return 'demo_estudante';
  return 'demo_autodidata';
}

interface DemoModeBannerProps {
  user: AuthUserSummary;
  locale: Locale;
  personas: DemoPersonaItem[];
  busy?: boolean;
  showInfoCards: boolean;
  onToggleInfoCards: () => void;
  onSwitchPersona: (personaKey: DemoPersonaKey) => void;
  onExitToRegister: () => void;
}

/**
 * Barra Superior Global Full-Width do Modo Demonstração (#B95F42).
 * Mede dinamicamente sua altura em `--em-demo-bar-height` para empurrar sidebar e topbar
 * sem jamais sobrepor nenhum elemento da página.
 */
export function DemoModeBanner({
  user,
  locale,
  personas,
  busy = false,
  showInfoCards,
  onToggleInfoCards,
  onSwitchPersona,
  onExitToRegister,
}: DemoModeBannerProps) {
  const isPt = locale === 'pt';
  const activeKey = resolveActiveDemoKey(user);
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = barRef.current;
    if (!el) return;

    const syncHeight = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      document.documentElement.style.setProperty('--em-demo-bar-height', `${h}px`);
    };

    syncHeight();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncHeight) : null;
    ro?.observe(el);
    window.addEventListener('resize', syncHeight);

    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncHeight);
      document.documentElement.style.setProperty('--em-demo-bar-height', '0px');
    };
  }, []);

  return (
    <div
      ref={barRef}
      role="region"
      aria-label={isPt ? 'Barra Global do Modo Demonstração' : 'Global Demonstration Mode Bar'}
      style={{
        width: '100%',
        background: '#B95F42',
        borderBottom: '2px solid #8F442C',
        color: '#FFFFFF',
        position: 'sticky',
        top: 0,
        zIndex: 80,
        boxShadow: '0 2px 12px rgba(90, 36, 18, 0.22)',
      }}
    >
      <div
        className="em-demo-bar-grid"
        style={{
          width: '100%',
          maxWidth: '1680px',
          margin: '0 auto',
          padding: '0.52rem 1.25rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              background: '#FFFFFF',
              color: '#8F442C',
              fontSize: '0.7rem',
              fontWeight: 800,
              letterSpacing: '0.05em',
              padding: '0.26rem 0.6rem',
              borderRadius: '4px',
              fontFamily: 'var(--font-mono, ui-monospace, monospace)',
              whiteSpace: 'nowrap',
            }}
          >
            <FlaskConical size={12} aria-hidden="true" />
            {isPt ? 'MODO DEMONSTRAÇÃO' : 'DEMO MODE'}
          </span>
        </div>

        {/* Seletor Interativo Centralizado com os 6 Perfis na ordem oficial */}
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minWidth: 0 }}>
          <div
            role="group"
            aria-label={isPt ? 'Seletor de 6 perfis de demonstração' : '6-profile demo switcher'}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.22rem',
              background: 'rgba(255, 255, 255, 0.16)',
              border: '1px solid rgba(255, 255, 255, 0.28)',
              borderRadius: '6px',
              padding: '0.18rem',
              flexWrap: 'wrap',
            }}
          >
            {DEMO_PERSONA_BUTTONS.map((item) => {
              const isActive = activeKey === item.personaKey;
              const personaFromApi = personas.find((p) => p.personaKey === item.personaKey);
              const label = isPt ? item.shortLabel : item.enShortLabel;
              return (
                <button
                  key={item.personaKey}
                  type="button"
                  disabled={busy}
                  aria-pressed={isActive}
                  title={
                    personaFromApi
                      ? `${personaFromApi.fullName} — ${personaFromApi.roleLabel}`
                      : label
                  }
                  onClick={() => {
                    if (!isActive) {
                      onSwitchPersona(item.personaKey);
                    }
                  }}
                  style={{
                    cursor: busy ? 'wait' : isActive ? 'default' : 'pointer',
                    border: isActive ? '1px solid #FFFFFF' : '1px solid transparent',
                    background: isActive ? '#FFFFFF' : 'transparent',
                    color: isActive ? '#8F442C' : '#FFFFFF',
                    fontWeight: isActive ? 700 : 500,
                    fontSize: '0.78rem',
                    padding: '0.26rem 0.62rem',
                    borderRadius: '4px',
                    transition: 'all 140ms ease',
                    opacity: busy && !isActive ? 0.65 : 1,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.5rem', flexWrap: 'wrap' }}>
          {!showInfoCards && (
            <button
              type="button"
              onClick={onToggleInfoCards}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                background: 'rgba(255, 255, 255, 0.16)',
                color: '#FFFFFF',
                border: '1px solid rgba(255, 255, 255, 0.5)',
                borderRadius: '5px',
                padding: '0.33rem 0.72rem',
                fontSize: '0.77rem',
                fontWeight: 600,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              <Eye size={13} aria-hidden="true" />
              {isPt ? 'Exibir cards informativos' : 'Show info cards'}
            </button>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={onExitToRegister}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              background: '#FFFFFF',
              color: '#8F442C',
              border: '1px solid #FFFFFF',
              borderRadius: '5px',
              padding: '0.34rem 0.8rem',
              fontSize: '0.78rem',
              fontWeight: 700,
              cursor: busy ? 'wait' : 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            <UserPlus size={13} aria-hidden="true" />
            {isPt
              ? 'Sair e Criar Conta Real'
              : 'Exit & Create Real Account'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface DemoWorkspaceInfoBlockProps {
  user: AuthUserSummary;
  locale: Locale;
  personas: DemoPersonaItem[];
  visible: boolean;
  onHide: () => void;
}

/**
 * Grade de 4 Cards Quadrados Informativos no topo do Workspace (destaque #B95F42),
 * na ordem oficial:
 * 1. Ambiente de Demonstração Real
 * 2. Infraestrutura & Sustentabilidade
 * 3. Papel e Objetivo
 * 4. Permissões e Configurações
 * + botão "Ocultar cards informativos" centralizado abaixo dos cards.
 */
export function DemoWorkspaceInfoBlock({
  user,
  locale,
  personas,
  visible,
  onHide,
}: DemoWorkspaceInfoBlockProps) {
  if (!visible) return null;

  const isPt = locale === 'pt';
  const activeKey = resolveActiveDemoKey(user);
  const activePersona = personas.find((p) => p.personaKey === activeKey) ?? null;
  const summary = activePersona?.summary ?? user.demoPersonaSummary ?? null;

  return (
    <section
      aria-label={isPt ? 'Cards Informativos do Modo Demonstração' : 'Demo Mode Information Cards'}
      style={{ marginBottom: '1.25rem' }}
    >
      <p
        style={{
          margin: '0 0 0.65rem',
          textAlign: 'center',
          fontSize: '0.77rem',
          color: '#64748B',
          letterSpacing: '0.01em',
        }}
      >
        {isPt
          ? 'Nota: Todos os dados exibidos neste ambiente são exclusivamente de demonstração e não representam registros reais.'
          : 'Note: All data displayed in this environment is strictly for demonstration and does not represent real records.'}
      </p>

      <div className="em-demo-quad-grid">
        {/* Card 1: Ambiente de Demonstração Real */}
        <article
          style={{
            background: '#FAF9F6',
            border: '1px solid #E5E3DC',
            borderTop: '3px solid #B95F42',
            borderRadius: '8px',
            padding: '1rem',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            minHeight: '215px',
            color: '#1C2B3D',
          }}
        >
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.3rem',
                fontSize: '0.68rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: '#B95F42',
                marginBottom: '0.35rem',
              }}
            >
              <Info size={13} />
              Ambiente de Demonstração Real
            </div>
            <h3 style={{ margin: '0 0 0.45rem', fontSize: '0.92rem', color: '#1C2B3D', lineHeight: 1.3 }}>
              Sistema 100% Funcional em Produção
            </h3>
            <p style={{ margin: 0, fontSize: '0.79rem', lineHeight: 1.5, color: '#334457' }}>
              Os dados exibidos neste ambiente são de demonstração para permitir a avaliação prática da plataforma com volume real de informações. Ao sair do Modo Demonstração e criar uma conta própria, todos os recursos de coleta, curadoria, turmas e certificação operam normalmente.
            </p>
          </div>
          <div style={{ fontSize: '0.72rem', color: '#B95F42', fontWeight: 600, marginTop: '0.6rem' }}>
            Fontes científicas verificáveis · e-MEC
          </div>
        </article>

        {/* Card 2: Infraestrutura & Sustentabilidade */}
        <article
          style={{
            background: '#FAF9F6',
            border: '1px solid #E5E3DC',
            borderTop: '3px solid #B95F42',
            borderRadius: '8px',
            padding: '1rem',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            minHeight: '215px',
            color: '#1C2B3D',
          }}
        >
          <div>
            <div
              style={{
                fontSize: '0.68rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: '#B95F42',
                marginBottom: '0.35rem',
              }}
            >
              Infraestrutura &amp; Sustentabilidade
            </div>
            <h3 style={{ margin: '0 0 0.45rem', fontSize: '0.92rem', color: '#1C2B3D', lineHeight: 1.3 }}>
              Sustentabilidade Econômica &amp; Acesso Aberto
            </h3>
            <p style={{ margin: 0, fontSize: '0.79rem', lineHeight: 1.5, color: '#334457' }}>
              Para sustentabilidade econômica, a execução contínua de Motores Editoriais em nuvem é prevista para instâncias <strong>Self-Hosted</strong> (com chaves próprias de IA). Para avaliação pública, o acesso online está liberado agora em nosso servidor.
            </p>
          </div>
          <div style={{ fontSize: '0.72rem', color: '#B95F42', fontWeight: 600, marginTop: '0.6rem' }}>
            Licença Apache 2.0 · Hub + Self-Hosted
          </div>
        </article>

        {/* Card 3: Papel e Objetivo */}
        <article
          style={{
            background: '#FAF9F6',
            border: '1px solid #E5E3DC',
            borderTop: '3px solid #B95F42',
            borderRadius: '8px',
            padding: '1rem',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            minHeight: '215px',
            color: '#1C2B3D',
          }}
        >
          <div>
            <div
              style={{
                fontSize: '0.68rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: '#B95F42',
                marginBottom: '0.35rem',
              }}
            >
              Papel e Objetivo
            </div>
            <h3 style={{ margin: '0 0 0.35rem', fontSize: '0.92rem', color: '#1C2B3D', lineHeight: 1.3 }}>
              {summary?.shortLabel ?? activePersona?.shortLabel ?? user.fullName}
            </h3>
            <p style={{ margin: '0 0 0.4rem', fontSize: '0.75rem', fontWeight: 600, color: '#4A5B6E' }}>
              {user.fullName}
              {activePersona?.institutionName ? ` · ${activePersona.institutionName}` : ''}
            </p>
            <p style={{ margin: 0, fontSize: '0.79rem', lineHeight: 1.5, color: '#334457' }}>
              {summary?.description ??
                'Perfil ilustrativo configurado para avaliação prática das permissões e fluxos reais da plataforma.'}
            </p>
          </div>
        </article>

        {/* Card 4: Permissões e Configurações */}
        <article
          style={{
            background: '#FAF9F6',
            border: '1px solid #E5E3DC',
            borderTop: '3px solid #B95F42',
            borderRadius: '8px',
            padding: '1rem',
            display: 'flex',
            flexDirection: 'column',
            minHeight: '215px',
            color: '#1C2B3D',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              fontSize: '0.68rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              color: '#B95F42',
              marginBottom: '0.45rem',
            }}
          >
            <ShieldCheck size={13} />
            Permissões e Configurações
          </div>
          <ul
            style={{
              margin: 0,
              padding: 0,
              listStyle: 'none',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.35rem',
            }}
          >
            {(summary?.activePermissions ?? []).slice(0, 4).map((perm) => (
              <li
                key={perm}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.35rem',
                  fontSize: '0.77rem',
                  lineHeight: 1.4,
                  color: '#2B3B4E',
                }}
              >
                <CheckCircle2 size={12} style={{ color: '#B95F42', flexShrink: 0, marginTop: '2px' }} />
                <span>{perm}</span>
              </li>
            ))}
          </ul>
        </article>
      </div>

      {/* Botão Ocultar cards informativos centralizado abaixo dos cards */}
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: '0.65rem' }}>
        <button
          type="button"
          onClick={onHide}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            background: '#FAF5F2',
            color: '#9A4B32',
            border: '1px solid #DFC4B8',
            borderRadius: '5px',
            padding: '0.34rem 0.85rem',
            fontSize: '0.77rem',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <EyeOff size={13} aria-hidden="true" />
          {isPt ? 'Ocultar cards informativos' : 'Hide info cards'}
        </button>
      </div>
    </section>
  );
}
