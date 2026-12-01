import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'destructive' | 'ghost';
export type ButtonSize = 'sm' | 'md';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  style,
  children,
  ...props
}: ButtonProps) {
  const baseStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.45rem',
    fontFamily: 'var(--em-font-sans)',
    fontWeight: 500,
    fontSize: size === 'sm' ? '0.8125rem' : '0.875rem',
    padding: size === 'sm' ? '0.4rem 0.78rem' : '0.55rem 1.05rem',
    minHeight: size === 'sm' ? '32px' : '38px',
    borderRadius: 'var(--em-radius-md)',
    cursor: props.disabled ? 'not-allowed' : 'pointer',
    opacity: props.disabled ? 0.55 : 1,
    transition: 'background-color 140ms ease, border-color 140ms ease, color 140ms ease',
    border: '1px solid transparent',
    lineHeight: 1.2,
    whiteSpace: 'nowrap',
  };

  const variantStyles: Record<ButtonVariant, React.CSSProperties> = {
    primary: {
      backgroundColor: 'var(--em-accent-primary)',
      color: '#fdfbf6',
      borderColor: 'var(--em-accent-primary)',
    },
    secondary: {
      backgroundColor: 'var(--em-bg-surface)',
      color: 'var(--em-text-primary)',
      borderColor: 'var(--em-border-strong)',
    },
    destructive: {
      backgroundColor: 'var(--em-status-err-bg)',
      color: 'var(--em-status-err)',
      borderColor: 'var(--em-status-err-border)',
    },
    ghost: {
      backgroundColor: 'transparent',
      color: 'var(--em-text-secondary)',
      borderColor: 'transparent',
    },
  };

  return (
    <button
      className={`em-ui-btn em-ui-btn--${variant} ${className}`.trim()}
      style={{ ...baseStyle, ...variantStyles[variant], ...style }}
      {...props}
    >
      {children}
    </button>
  );
}
