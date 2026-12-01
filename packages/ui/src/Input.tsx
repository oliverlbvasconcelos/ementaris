import type { InputHTMLAttributes } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  mono?: boolean;
}

export function Input({
  label,
  hint,
  mono = false,
  id,
  className = '',
  style,
  ...props
}: InputProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.32rem', width: '100%' }}>
      {label && (
        <label
          htmlFor={id}
          style={{
            fontFamily: 'var(--em-font-sans)',
            fontSize: '0.8rem',
            fontWeight: 500,
            color: 'var(--em-text-secondary)',
          }}
        >
          {label}
        </label>
      )}
      <input
        id={id}
        className={`em-ui-input ${className}`.trim()}
        style={{
          width: '100%',
          minHeight: '38px',
          padding: '0.5rem 0.72rem',
          borderRadius: 'var(--em-radius-md)',
          border: '1px solid var(--em-border-strong)',
          backgroundColor: props.disabled ? 'var(--em-bg-subtle)' : 'var(--em-bg-surface)',
          color: 'var(--em-text-primary)',
          fontFamily: mono ? 'var(--em-font-mono)' : 'var(--em-font-sans)',
          fontSize: '0.86rem',
          lineHeight: 1.4,
          outline: 'none',
          opacity: props.disabled ? 0.7 : 1,
          ...style,
        }}
        {...props}
      />
      {hint && (
        <span
          style={{
            fontFamily: 'var(--em-font-sans)',
            fontSize: '0.75rem',
            color: 'var(--em-text-muted)',
            lineHeight: 1.4,
          }}
        >
          {hint}
        </span>
      )}
    </div>
  );
}
