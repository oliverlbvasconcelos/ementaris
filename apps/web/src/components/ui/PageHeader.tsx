import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  breadcrumbs?: BreadcrumbItem[];
  meta?: ReactNode;
  actions?: ReactNode;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  breadcrumbs,
  meta,
  actions,
}: PageHeaderProps) {
  return (
    <header className="em-page-header">
      {eyebrow && <p className="em-eyebrow" style={{ marginBottom: '0.25rem' }}>{eyebrow}</p>}
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav className="em-breadcrumbs" aria-label="Breadcrumb">
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <span key={`${crumb.label}-${idx}`} className="em-breadcrumb-item">
                {crumb.onClick && !isLast ? (
                  <button
                    type="button"
                    className="em-breadcrumb-link"
                    onClick={crumb.onClick}
                  >
                    {crumb.label}
                  </button>
                ) : (
                  <span className={isLast ? 'em-breadcrumb-current' : undefined}>
                    {crumb.label}
                  </span>
                )}
                {!isLast && <ChevronRight size={13} aria-hidden="true" />}
              </span>
            );
          })}
        </nav>
      )}

      <div className="em-page-header-row">
        <div className="em-page-header-copy">
          <div className="em-page-header-title-row">
            <h1 className="em-page-title">{title}</h1>
            {meta}
          </div>
          {description && <p className="em-page-desc">{description}</p>}
        </div>
        {actions && <div className="em-page-header-actions">{actions}</div>}
      </div>
    </header>
  );
}
