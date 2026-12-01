import { useRef, useState } from 'react';
import { Camera, Check, Crop, Trash2, Upload, X } from 'lucide-react';
import type { Locale } from '@ementaris/types';
import { Button } from '@ementaris/ui';
import { resolveMediaUrl } from '../services/api';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BYTES = 2 * 1024 * 1024;

interface ImageUploadControlProps {
  locale: Locale;
  currentImageUrl: string | null;
  fallbackLabel: string;
  shape?: 'circle' | 'square';
  sizePx?: number;
  label: string;
  helperText?: string;
  onUpload: (file: File) => Promise<void>;
  onRemove: () => Promise<void>;
}

export function ImageUploadControl({
  locale,
  currentImageUrl,
  fallbackLabel,
  shape = 'circle',
  sizePx = 88,
  label,
  helperText,
  onUpload,
  onRemove,
}: ImageUploadControlProps) {
  const isPt = locale === 'pt';
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resolvedCurrent = resolveMediaUrl(currentImageUrl);
  const borderRadius = shape === 'circle' ? '999px' : '12px';

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_TYPES.has(file.type)) {
      setError(
        isPt
          ? 'Formato inválido. Selecione uma imagem JPEG, PNG ou WebP.'
          : 'Invalid format. Please choose a JPEG, PNG, or WebP image.',
      );
      e.target.value = '';
      return;
    }

    if (file.size > MAX_BYTES) {
      setError(
        isPt
          ? 'A imagem excede o limite de 2 MB.'
          : 'Image exceeds the 2 MB size limit.',
      );
      e.target.value = '';
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setZoom(1);
  }

  function cancelSelection() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setSelectedFile(null);
    setZoom(1);
    setError(null);
    if (inputRef.current) inputRef.current.value = '';
  }

  async function renderCroppedSquare(file: File, scale: number): Promise<File> {
    if (typeof document === 'undefined' || typeof Image === 'undefined') {
      return file;
    }
    const imgUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Invalid image'));
        el.src = imgUrl;
      });

      const canvas = document.createElement('canvas');
      const outputSize = 512;
      canvas.width = outputSize;
      canvas.height = outputSize;
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;

      const minSide = Math.min(img.naturalWidth, img.naturalHeight);
      const cropSide = minSide / Math.max(1, scale);
      const sx = (img.naturalWidth - cropSide) / 2;
      const sy = (img.naturalHeight - cropSide) / 2;

      ctx.drawImage(img, sx, sy, cropSide, cropSide, 0, 0, outputSize, outputSize);

      const mime = file.type === 'image/png' ? 'image/png' : file.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), mime, 0.9),
      );
      if (!blob) return file;
      return new File([blob], file.name, { type: mime });
    } catch {
      return file;
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  }

  async function handleConfirmUpload() {
    if (!selectedFile) return;
    setBusy(true);
    setError(null);
    try {
      const processed = await renderCroppedSquare(selectedFile, zoom);
      await onUpload(processed);
      cancelSelection();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isPt
            ? 'Falha ao enviar imagem. A imagem anterior foi preservada.'
            : 'Upload failed. Previous image preserved.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove() {
    setBusy(true);
    setError(null);
    try {
      await onRemove();
      cancelSelection();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao remover imagem');
    } finally {
      setBusy(false);
    }
  }

  const activePreview = previewUrl ?? resolvedCurrent;

  return (
    <div className="em-stack-sm">
      <div style={{ display: 'flex', alignItems: 'center', gap: '1.1rem', flexWrap: 'wrap' }}>
        <div
          style={{
            width: sizePx,
            height: sizePx,
            borderRadius,
            overflow: 'hidden',
            border: '2px solid var(--em-border-hairline)',
            background: 'var(--em-bg-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            position: 'relative',
          }}
        >
          {activePreview ? (
            <img
              src={activePreview}
              alt={label}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                transform: previewUrl ? `scale(${zoom})` : undefined,
                transition: 'transform 120ms ease',
              }}
            />
          ) : (
            <span
              style={{
                fontFamily: 'var(--em-font-display)',
                fontWeight: 700,
                fontSize: sizePx > 72 ? '1.65rem' : '1.1rem',
                color: 'var(--em-text-secondary)',
              }}
            >
              {fallbackLabel}
            </span>
          )}
        </div>

        <div className="em-stack-xs" style={{ flex: 1, minWidth: '220px' }}>
          <div style={{ fontWeight: 600, fontSize: '0.94rem', color: 'var(--em-text-primary)' }}>
            {label}
          </div>
          <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--em-text-muted)' }}>
            {helperText ??
              (isPt
                ? 'JPEG, PNG ou WebP · Máximo 2 MB · Ajuste quadrado automático'
                : 'JPEG, PNG, or WebP · Max 2 MB · Automatic square crop')}
          </p>

          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            style={{ display: 'none' }}
            aria-label={label}
          />

          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginTop: '0.25rem' }}>
            {!previewUrl ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => inputRef.current?.click()}
                >
                  {resolvedCurrent ? <Camera size={14} /> : <Upload size={14} />}
                  {resolvedCurrent
                    ? isPt
                      ? 'Substituir imagem'
                      : 'Replace image'
                    : isPt
                      ? 'Selecionar imagem'
                      : 'Select image'}
                </Button>
                {resolvedCurrent && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void handleRemove()}
                  >
                    <Trash2 size={14} />
                    {isPt ? 'Remover' : 'Remove'}
                  </Button>
                )}
              </>
            ) : (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  disabled={busy}
                  onClick={() => void handleConfirmUpload()}
                >
                  <Check size={14} />
                  {busy
                    ? isPt
                      ? 'Enviando...'
                      : 'Uploading...'
                    : isPt
                      ? 'Confirmar envio'
                      : 'Confirm upload'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={cancelSelection}
                >
                  <X size={14} />
                  {isPt ? 'Cancelar' : 'Cancel'}
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      {previewUrl && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            padding: '0.6rem 0.85rem',
            borderRadius: '6px',
            background: 'var(--em-bg-subtle)',
            border: '1px solid var(--em-border-hairline)',
          }}
        >
          <Crop size={14} color="var(--em-text-muted)" />
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.6rem',
              fontSize: '0.8rem',
              color: 'var(--em-text-secondary)',
              flex: 1,
            }}
          >
            <span>{isPt ? 'Enquadramento quadrado (zoom):' : 'Square crop zoom:'}</span>
            <input
              type="range"
              min={1}
              max={2.4}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              style={{ flex: 1, maxWidth: '180px' }}
            />
            <span className="em-mono">{zoom.toFixed(2)}x</span>
          </label>
        </div>
      )}

      {error && (
        <div className="em-banner em-banner--error" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}
