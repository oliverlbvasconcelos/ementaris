import type { CSSProperties, ReactNode } from 'react';

export type BadgeTone =
  | 'neutral'
  | 'accent'
  | 'green'
  | 'ok'
  | 'warn'
  | 'warning'
  | 'error'
  | 'info';

export interface BadgeProps {
  tone?: BadgeTone;
  mono?: boolean;
  style?: CSSProperties;
  children: ReactNode;
}

export function Badge({ tone = 'neutral', mono = false, style, children }: BadgeProps) {
  const toneStyles: Record<BadgeTone, CSSProperties> = {
    neutral: {
      backgroundColor: 'var(--em-bg-subtle)',
      color: 'var(--em-text-secondary)',
      borderColor: 'var(--em-border-hairline)',
    },
    accent: {
      backgroundColor: 'var(--em-accent-subtle)',
      color: 'var(--em-accent-text)',
      borderColor: 'var(--em-accent-border)',
    },
    green: {
      backgroundColor: 'var(--em-brand-green-subtle)',
      color: 'var(--em-brand-green-text)',
      borderColor: 'var(--em-border-hairline)',
    },
    ok: {
      backgroundColor: 'var(--em-status-ok-bg)',
      color: 'var(--em-status-ok)',
      borderColor: 'var(--em-status-ok-border)',
    },
    warn: {
      backgroundColor: 'var(--em-status-warn-bg)',
      color: 'var(--em-status-warn)',
      borderColor: 'var(--em-status-warn-border)',
    },
    warning: {
      backgroundColor: 'var(--em-status-warn-bg)',
      color: 'var(--em-status-warn)',
      borderColor: 'var(--em-status-warn-border)',
    },
    error: {
      backgroundColor: 'var(--em-status-err-bg)',
      color: 'var(--em-status-err)',
      borderColor: 'var(--em-status-err-border)',
    },
    info: {
      backgroundColor: 'var(--em-status-info-bg)',
      color: 'var(--em-status-info)',
      borderColor: 'var(--em-status-info-border)',
    },
  };

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.3rem',
        padding: '0.18rem 0.52rem',
        borderRadius: 'var(--em-radius-sm)',
        border: '1px solid',
        fontSize: '0.72rem',
        fontWeight: 500,
        lineHeight: 1.3,
        letterSpacing: mono ? '0.01em' : undefined,
        fontFamily: mono ? 'var(--em-font-mono)' : 'var(--em-font-sans)',
        ...toneStyles[tone],
        ...style,
      }}
    >
      {children}
    </span>
  );
}
