import type { CSSProperties, ReactNode } from 'react';

export type AlertTone = 'info' | 'warn' | 'ok' | 'error';

export interface AlertProps {
  tone?: AlertTone;
  title?: string;
  children: ReactNode;
  style?: CSSProperties;
  className?: string;
}

export function Alert({ tone = 'info', title, children, style, className = '' }: AlertProps) {
  const toneStyles: Record<AlertTone, CSSProperties> = {
    info: {
      backgroundColor: 'var(--em-status-info-bg)',
      color: 'var(--em-status-info)',
      borderColor: 'var(--em-status-info-border)',
    },
    warn: {
      backgroundColor: 'var(--em-status-warn-bg)',
      color: 'var(--em-status-warn)',
      borderColor: 'var(--em-status-warn-border)',
    },
    ok: {
      backgroundColor: 'var(--em-status-ok-bg)',
      color: 'var(--em-status-ok)',
      borderColor: 'var(--em-status-ok-border)',
    },
    error: {
      backgroundColor: 'var(--em-status-err-bg)',
      color: 'var(--em-status-err)',
      borderColor: 'var(--em-status-err-border)',
    },
  };

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`em-ui-alert em-ui-alert--${tone} ${className}`.trim()}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.25rem',
        padding: '0.85rem 1rem',
        borderRadius: 'var(--em-radius-md)',
        border: '1px solid',
        fontFamily: 'var(--em-font-sans)',
        fontSize: '0.84rem',
        lineHeight: 1.5,
        ...toneStyles[tone],
        ...style,
      }}
    >
      {title && <strong style={{ fontWeight: 600 }}>{title}</strong>}
      <div>{children}</div>
    </div>
  );
}
