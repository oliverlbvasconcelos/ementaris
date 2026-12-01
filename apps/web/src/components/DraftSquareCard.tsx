import type { DraftCardItem } from '@ementaris/types';
import { normalizeEditorialTitle } from '../utils/editorial-format';

interface DraftSquareCardProps {
  draft: DraftCardItem;
  coverUrl: string;
  canCurate: boolean;
  onOpenUnit: (code: string) => void;
  onOpenCurate?: (unitId: string) => void;
}

/**
 * Card quadrado minimalista (aspect-square) sem botões de ação no rodapé.
 * O card inteiro é clicável: abre a Bancada de Curadoria se o perfil for curador aprovado,
 * ou abre a página da Unidade caso contrário.
 */
export function DraftSquareCard({
  draft,
  coverUrl,
  canCurate,
  onOpenUnit,
  onOpenCurate,
}: DraftSquareCardProps) {
  const cleanTitle = normalizeEditorialTitle(draft.title);
  const cleanExcerpt = normalizeEditorialTitle(draft.summaryExcerpt);

  function handleActivate() {
    if (canCurate && onOpenCurate) {
      onOpenCurate(draft.id);
    } else {
      onOpenUnit(draft.code);
    }
  }

  return (
    <article
      className="em-draft-square-card"
      role="button"
      tabIndex={0}
      onClick={handleActivate}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleActivate();
        }
      }}
      style={{ cursor: 'pointer' }}
    >
      {/* Capa Temática Única (52% superior do card quadrado) */}
      <div
        style={{
          position: 'relative',
          height: '52%',
          minHeight: '148px',
          background: 'linear-gradient(135deg, #0B2E59 0%, #1E3A5F 100%)',
          overflow: 'hidden',
        }}
      >
        <img
          src={coverUrl}
          alt={cleanTitle}
          loading="lazy"
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(180deg, rgba(11,46,89,0.52) 0%, rgba(11,46,89,0.06) 55%, rgba(11,46,89,0.35) 100%)',
          }}
        />

        {/* Badges discretos no topo */}
        <div
          style={{
            position: 'absolute',
            top: '0.65rem',
            left: '0.7rem',
            right: '0.7rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.4rem',
          }}
        >
          <span
            style={{
              background: 'rgba(11, 46, 89, 0.88)',
              color: '#FAF9F6',
              fontSize: '0.68rem',
              fontWeight: 700,
              padding: '0.2rem 0.52rem',
              borderRadius: '4px',
              maxWidth: '64%',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {draft.areaName}
          </span>

          <span
            style={{
              background: draft.mracBand === 'PRIORITY' ? '#2A594B' : '#B95F42',
              color: '#FFFFFF',
              fontSize: '0.68rem',
              fontWeight: 700,
              padding: '0.2rem 0.48rem',
              borderRadius: '4px',
              fontFamily: 'var(--font-mono, ui-monospace, monospace)',
              whiteSpace: 'nowrap',
            }}
          >
            MRAC {draft.mracScore.toFixed(1)}
          </span>
        </div>
      </div>

      {/* Corpo Limpo do Card Quadrado (48% inferior — sem botões de ação) */}
      <div
        style={{
          flex: 1,
          padding: '0.9rem 1rem',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: '0.45rem',
          minHeight: 0,
        }}
      >
        <div style={{ minHeight: 0 }}>
          <h3
            className="em-clamp-2"
            title={cleanTitle}
            style={{
              margin: '0 0 0.4rem',
              fontSize: '0.98rem',
              lineHeight: 1.32,
              fontWeight: 700,
              color: 'var(--em-text-primary)',
              fontFamily: 'var(--em-font-display)',
            }}
          >
            {cleanTitle}
          </h3>

          <p
            className="em-clamp-3"
            style={{
              margin: 0,
              fontSize: '0.82rem',
              lineHeight: 1.48,
              color: 'var(--em-text-secondary)',
            }}
          >
            {cleanExcerpt}
          </p>
        </div>
      </div>
    </article>
  );
}
