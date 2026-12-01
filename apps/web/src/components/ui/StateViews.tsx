import type { ReactNode } from 'react';
import { AlertTriangle, Lock, RefreshCw } from 'lucide-react';
import { Button } from '@ementaris/ui';

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="em-state-box">
      {icon && (
        <div className="em-state-icon" aria-hidden="true">
          {icon}
        </div>
      )}
      <h3 className="em-state-title">{title}</h3>
      {description && <p className="em-state-desc">{description}</p>}
      {action && <div className="em-state-action">{action}</div>}
    </div>
  );
}

export function LoadingState({
  label,
  rows = 3,
}: {
  label?: string;
  rows?: number;
}) {
  return (
    <div className="em-skeleton-wrap" role="status" aria-busy="true" aria-label={label ?? 'Carregando'}>
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="em-skeleton-row">
          <div className="em-skeleton-line em-skeleton-line--title" />
          <div className="em-skeleton-line em-skeleton-line--body" />
        </div>
      ))}
    </div>
  );
}

export function ErrorState({
  title,
  message,
  retryLabel,
  onRetry,
}: {
  title: string;
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="em-state-box em-state-box--error" role="alert">
      <div className="em-state-icon em-state-icon--error" aria-hidden="true">
        <AlertTriangle size={20} />
      </div>
      <h3 className="em-state-title">{title}</h3>
      <p className="em-state-desc">{message}</p>
      {onRetry && (
        <div className="em-state-action">
          <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
            <RefreshCw size={14} />
            {retryLabel ?? 'Tentar novamente'}
          </Button>
        </div>
      )}
    </div>
  );
}

export function AccessDeniedState({
  title,
  description,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
}: {
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}) {
  return (
    <div className="em-state-box em-state-box--denied" role="region" aria-label={title}>
      <div className="em-state-icon" aria-hidden="true">
        <Lock size={20} />
      </div>
      <h2 className="em-state-title">{title}</h2>
      <p className="em-state-desc">{description}</p>
      <div className="em-state-action" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
        <Button type="button" variant="primary" size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
        {secondaryLabel && onSecondary && (
          <Button type="button" variant="secondary" size="sm" onClick={onSecondary}>
            {secondaryLabel}
          </Button>
        )}
      </div>
    </div>
  );
}
