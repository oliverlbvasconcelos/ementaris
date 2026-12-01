import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@ementaris/ui';

interface PaginationProps {
  page: number;
  totalPages: number;
  total?: number;
  limit?: number;
  onPageChange: (newPage: number) => void;
  compact?: boolean;
  locale?: 'pt' | 'en';
}

export function Pagination({
  page,
  totalPages,
  total,
  limit,
  onPageChange,
  compact = false,
  locale = 'pt',
}: PaginationProps) {
  if (totalPages <= 1 && (!total || total === 0)) return null;

  const isPt = locale === 'pt';
  const startItem = total !== undefined && limit !== undefined ? (page - 1) * limit + 1 : null;
  const endItem =
    total !== undefined && limit !== undefined ? Math.min(total, page * limit) : null;

  const handlePrev = () => {
    if (page > 1) onPageChange(page - 1);
  };

  const handleNext = () => {
    if (page < totalPages) onPageChange(page + 1);
  };

  if (compact) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.4rem',
          padding: '0.35rem 0.2rem',
          fontSize: '0.78rem',
          color: 'var(--em-text-muted)',
        }}
      >
        <Button
          size="sm"
          variant="ghost"
          disabled={page <= 1}
          onClick={handlePrev}
          style={{ padding: '0.2rem 0.45rem', fontSize: '0.74rem' }}
        >
          <ChevronLeft size={13} /> {isPt ? 'Anterior' : 'Prev'}
        </Button>
        <span style={{ fontWeight: 600 }}>
          {page} / {Math.max(1, totalPages)}
        </span>
        <Button
          size="sm"
          variant="ghost"
          disabled={page >= totalPages}
          onClick={handleNext}
          style={{ padding: '0.2rem 0.45rem', fontSize: '0.74rem' }}
        >
          {isPt ? 'Próxima' : 'Next'} <ChevronRight size={13} />
        </Button>
      </div>
    );
  }

  // Range of page numbers
  const pages: number[] = [];
  const delta = 2;
  const left = Math.max(1, page - delta);
  const right = Math.min(totalPages, page + delta);
  for (let i = left; i <= right; i += 1) pages.push(i);

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.75rem',
        padding: '0.75rem 0',
        marginTop: '0.5rem',
      }}
    >
      <div style={{ fontSize: '0.84rem', color: 'var(--em-text-secondary)' }}>
        {total !== undefined && startItem !== null && endItem !== null ? (
          <span>
            {isPt
              ? `Exibindo ${startItem}–${endItem} de ${total} ${total === 1 ? 'item' : 'itens'}`
              : `Showing ${startItem}–${endItem} of ${total} ${total === 1 ? 'item' : 'items'}`}
          </span>
        ) : (
          <span>
            {isPt ? `Página ${page} de ${totalPages}` : `Page ${page} of ${totalPages}`}
          </span>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
        <Button
          size="sm"
          variant="secondary"
          disabled={page <= 1}
          onClick={handlePrev}
          aria-label={isPt ? 'Página anterior' : 'Previous page'}
        >
          <ChevronLeft size={14} />
          {isPt ? 'Anterior' : 'Previous'}
        </Button>

        {pages[0] && pages[0] > 1 && (
          <>
            <Button
              size="sm"
              variant={page === 1 ? 'primary' : 'ghost'}
              onClick={() => onPageChange(1)}
            >
              1
            </Button>
            {pages[0] > 2 && <span style={{ padding: '0 0.2rem', color: 'var(--em-text-muted)' }}>…</span>}
          </>
        )}

        {pages.map((p) => (
          <Button
            key={p}
            size="sm"
            variant={page === p ? 'primary' : 'ghost'}
            onClick={() => onPageChange(p)}
          >
            {p}
          </Button>
        ))}

        {pages[pages.length - 1] && pages[pages.length - 1]! < totalPages && (
          <>
            {pages[pages.length - 1]! < totalPages - 1 && (
              <span style={{ padding: '0 0.2rem', color: 'var(--em-text-muted)' }}>…</span>
            )}
            <Button
              size="sm"
              variant={page === totalPages ? 'primary' : 'ghost'}
              onClick={() => onPageChange(totalPages)}
            >
              {totalPages}
            </Button>
          </>
        )}

        <Button
          size="sm"
          variant="secondary"
          disabled={page >= totalPages}
          onClick={handleNext}
          aria-label={isPt ? 'Próxima página' : 'Next page'}
        >
          {isPt ? 'Próxima' : 'Next'}
          <ChevronRight size={14} />
        </Button>
      </div>
    </div>
  );
}
