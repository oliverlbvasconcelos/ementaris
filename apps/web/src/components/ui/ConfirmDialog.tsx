import { useEffect } from 'react';
import { X } from 'lucide-react';
import { Button } from '@ementaris/ui';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="em-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="em-confirm-title"
      aria-describedby="em-confirm-desc"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div className="em-modal-card em-confirm-card" onClick={(e) => e.stopPropagation()}>
        <div className="em-modal-head">
          <h2 id="em-confirm-title" className="em-modal-title">
            {title}
          </h2>
          <button
            type="button"
            className="em-icon-btn"
            onClick={onCancel}
            disabled={busy}
            aria-label={cancelLabel}
          >
            <X size={16} />
          </button>
        </div>

        <p id="em-confirm-desc" className="em-confirm-desc">
          {description}
        </p>

        <div className="em-confirm-actions">
          <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={destructive ? 'destructive' : 'primary'}
            size="sm"
            disabled={busy}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
