import type { ReactNode } from 'react';

interface TechnicalMetaItem {
  label: string;
  value: ReactNode;
}

export function TechnicalMeta({ items }: { items: TechnicalMetaItem[] }) {
  return (
    <dl className="em-tech-meta">
      {items.map((item) => (
        <div key={item.label} className="em-tech-meta-item">
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
