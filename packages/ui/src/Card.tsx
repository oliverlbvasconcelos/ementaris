import type { CSSProperties, MouseEventHandler, ReactNode } from 'react';

export interface CardProps {
  children: ReactNode;
  style?: CSSProperties;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  tone?: 'surface' | 'subtle' | 'flat';
  onClick?: MouseEventHandler<HTMLDivElement>;
}

export function Card({
  children,
  style,
  className = '',
  padding = 'md',
  tone = 'surface',
  onClick,
}: CardProps) {
  const paddingMap: Record<NonNullable<CardProps['padding']>, string> = {
    none: '0',
    sm: '0.9rem 1rem',
    md: '1.25rem 1.35rem',
    lg: '1.6rem 1.75rem',
  };

  const bgMap: Record<NonNullable<CardProps['tone']>, string> = {
    surface: 'var(--em-bg-surface)',
    subtle: 'var(--em-bg-subtle)',
    flat: 'transparent',
  };

  return (
    <div
      className={`em-ui-card ${className}`.trim()}
      onClick={onClick}
      style={{
        backgroundColor: bgMap[tone],
        border: '1px solid var(--em-border-hairline)',
        borderRadius: 'var(--em-radius-lg)',
        padding: paddingMap[padding],
        ...style,
      }}
    >
      {children}
    </div>
  );
}
