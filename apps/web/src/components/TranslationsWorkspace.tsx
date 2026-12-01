import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Globe, Languages, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';
import type { AuthUserSummary, Locale } from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import {
  authApi,
  translationsApi,
  type ContentTranslationRecord,
} from '../services/api';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { PageHeader } from './ui/PageHeader';
import { EmptyState, ErrorState, LoadingState } from './ui/StateViews';
import { useToast } from './ui/ToastProvider';

interface TranslationsWorkspaceProps {
  authToken: string;
  locale: Locale;
  user: AuthUserSummary;
  onLocaleChange: (next: Locale) => void;
  onUserUpdated: (user: AuthUserSummary) => void;
}

export function TranslationsWorkspace({
  authToken,
  locale,
  user,
  onLocaleChange,
  onUserUpdated,
}: TranslationsWorkspaceProps) {
  const isPt = locale === 'pt';
  const toast = useToast();
  const [history, setHistory] = useState<ContentTranslationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [translating, setTranslating] = useState(false);
  const [savingPref, setSavingPref] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const [sourceLocale, setSourceLocale] = useState<Locale>(locale);
  const [targetLocale, setTargetLocale] = useState<Locale>(locale === 'pt' ? 'en' : 'pt');
  const [entityLabel, setEntityLabel] = useState('ementa-cc-204');
  const [textInput, setTextInput] = useState(
    'Ementa: Engenharia de Software, Inteligência Artificial, Governança de Dados e Avaliação Formativa para estudantes de graduação.',
  );
  const [latestResult, setLatestResult] = useState<ContentTranslationRecord | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await translationsApi.listHistory(authToken);
      setHistory(list);
      if (list.length > 0) {
        setLatestResult((prev) => prev ?? list[0] ?? null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load translation registry');
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  async function handleSaveLanguagePreference(nextLocale: Locale) {
    setSavingPref(true);
    try {
      const updated = await authApi.updatePreferences(authToken, nextLocale);
      onLocaleChange(nextLocale);
      onUserUpdated(updated);
      toast.success(
        nextLocale === 'pt'
          ? 'Preferência de idioma salva em Português (PT).'
          : 'Language preference saved to English (EN).',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update language preference');
    } finally {
      setSavingPref(false);
    }
  }

  async function handleTranslate(e: FormEvent) {
    e.preventDefault();
    if (!textInput.trim()) return;
    setTranslating(true);
    try {
      const record = await translationsApi.translate(authToken, {
        entityType: 'CUSTOM',
        entityId: entityLabel.trim() || 'custom-text',
        fieldName: 'syllabus',
        sourceLocale,
        targetLocale,
        text: textInput.trim(),
      });
      setLatestResult(record);
      await loadHistory();
      toast.success(
        isPt
          ? 'Tradução derivada gerada. O conteúdo original permanece intacto.'
          : 'Derived translation generated. The original content remains intact.',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Translation failed');
    } finally {
      setTranslating(false);
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDeleteId) return;
    try {
      await translationsApi.deleteTranslation(authToken, pendingDeleteId);
      if (latestResult?.id === pendingDeleteId) {
        setLatestResult(null);
      }
      setPendingDeleteId(null);
      await loadHistory();
      toast.success(isPt ? 'Tradução derivada removida.' : 'Derived translation deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete derived translation');
    }
  }

  return (
    <div className="em-stack-lg">
      <PageHeader
        title={isPt ? 'Traduções & Proveniência' : 'Translations & Provenance'}
        description={
          isPt
            ? 'Tradução derivada sob demanda com preservação integral do texto original e registro de idioma, mecanismo e data.'
            : 'On-demand derived translations preserving the original text intact with locale, mechanism, and timestamp provenance.'
        }
        actions={
          <div style={{ display: 'flex', gap: '0.4rem' }}>
            <Button
              size="sm"
              variant={locale === 'pt' ? 'primary' : 'secondary'}
              disabled={savingPref}
              onClick={() => void handleSaveLanguagePreference('pt')}
            >
              <Globe size={14} />
              PT
            </Button>
            <Button
              size="sm"
              variant={locale === 'en' ? 'primary' : 'secondary'}
              disabled={savingPref}
              onClick={() => void handleSaveLanguagePreference('en')}
            >
              <Globe size={14} />
              EN
            </Button>
          </div>
        }
      />

      {error && (
        <ErrorState
          title={isPt ? 'Erro ao carregar traduções' : 'Failed to load translations'}
          message={error}
          onRetry={() => void loadHistory()}
        />
      )}

      <Card padding="lg">
        <div className="em-section-head">
          <div>
            <h2 className="em-section-heading">
              <Languages size={17} />
              {isPt ? 'Gerar tradução derivada' : 'Generate derived translation'}
            </h2>
            <p className="em-section-sub">
              {isPt
                ? `Idioma da conta de ${user.fullName}: ${user.locale.toUpperCase()}`
                : `Account language for ${user.fullName}: ${user.locale.toUpperCase()}`}
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleTranslate(e)} className="em-form">
          <div className="em-form-row-3">
            <label className="em-field">
              <span className="em-field-label">
                {isPt ? 'Identificador de referência' : 'Reference identifier'}
              </span>
              <input
                className="em-mono"
                value={entityLabel}
                onChange={(e) => setEntityLabel(e.target.value)}
                placeholder="ementa-cc-204"
              />
            </label>

            <label className="em-field">
              <span className="em-field-label">{isPt ? 'Idioma de origem' : 'Source locale'}</span>
              <select
                value={sourceLocale}
                onChange={(e) => {
                  const val = e.target.value as Locale;
                  setSourceLocale(val);
                  setTargetLocale(val === 'pt' ? 'en' : 'pt');
                }}
              >
                <option value="pt">Português (PT)</option>
                <option value="en">English (EN)</option>
              </select>
            </label>

            <label className="em-field">
              <span className="em-field-label">{isPt ? 'Idioma de destino' : 'Target locale'}</span>
              <select
                value={targetLocale}
                onChange={(e) => {
                  const val = e.target.value as Locale;
                  setTargetLocale(val);
                  if (val === sourceLocale) {
                    setSourceLocale(val === 'pt' ? 'en' : 'pt');
                  }
                }}
              >
                <option value="en">English (EN)</option>
                <option value="pt">Português (PT)</option>
              </select>
            </label>
          </div>

          <label className="em-field">
            <span className="em-field-label">
              {isPt ? 'Texto acadêmico original' : 'Original academic text'}{' '}
              <span className="em-field-req">*</span>
            </span>
            <textarea
              rows={3}
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              required
            />
          </label>

          <div>
            <Button type="submit" variant="primary" size="sm" disabled={translating}>
              <Languages size={14} />
              {translating
                ? isPt
                  ? 'Traduzindo...'
                  : 'Translating...'
                : isPt
                  ? 'Gerar tradução derivada'
                  : 'Generate derived translation'}
            </Button>
          </div>
        </form>

        {latestResult && (
          <div className="em-grid-2" style={{ marginTop: '1.25rem' }}>
            <Card padding="md" tone="subtle">
              <div className="em-section-head" style={{ marginBottom: '0.5rem' }}>
                <strong style={{ fontSize: '0.86rem' }}>
                  {isPt ? 'Original (Preservado)' : 'Original (Preserved)'}
                </strong>
                <Badge tone="neutral" mono>
                  {latestResult.sourceLocale.toUpperCase()}
                </Badge>
              </div>
              <p className="em-list-body" style={{ margin: 0 }}>
                {latestResult.originalText}
              </p>
            </Card>

            <Card padding="md" tone="subtle">
              <div className="em-section-head" style={{ marginBottom: '0.5rem' }}>
                <strong style={{ fontSize: '0.86rem' }}>
                  {isPt ? 'Tradução Derivada' : 'Derived Translation'}
                </strong>
                <Badge tone="accent" mono>
                  {latestResult.targetLocale.toUpperCase()}
                </Badge>
              </div>
              <p className="em-list-body" style={{ margin: 0 }}>
                {latestResult.translatedText}
              </p>
              <p
                className="em-list-meta"
                style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.65rem' }}
              >
                <ShieldAlert size={13} />
                <span>
                  {isPt
                    ? `Automática (${latestResult.mechanism}) · Não revisada por humano`
                    : `Machine translated (${latestResult.mechanism}) · Not human-reviewed`}
                </span>
              </p>
            </Card>
          </div>
        )}
      </Card>

      <Card padding="lg">
        <div className="em-section-head">
          <h2 className="em-section-heading">
            {isPt ? 'Registro de Traduções' : 'Translation Registry'}
          </h2>
          <Button variant="secondary" size="sm" onClick={() => void loadHistory()} disabled={loading}>
            <RefreshCw size={14} />
            {isPt ? 'Atualizar' : 'Refresh'}
          </Button>
        </div>

        {loading ? (
          <LoadingState rows={2} />
        ) : history.length === 0 ? (
          <EmptyState
            icon={<Languages size={20} />}
            title={isPt ? 'Nenhuma tradução derivada registrada' : 'No derived translations yet'}
            description={
              isPt
                ? 'Gere sua primeira tradução acima para acompanhar a proveniência.'
                : 'Generate your first translation above to track provenance.'
            }
          />
        ) : (
          <div className="em-stack-sm">
            {history.map((item) => (
              <article key={item.id} className="em-list-row">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap' }}>
                    <Badge tone="neutral" mono>
                      {item.sourceLocale.toUpperCase()} → {item.targetLocale.toUpperCase()}
                    </Badge>
                    <Badge tone="accent" mono>
                      {item.mechanism}
                    </Badge>
                    <span className="em-list-meta em-mono" style={{ margin: 0 }}>
                      {item.entityType} · {item.entityId} ·{' '}
                      {new Date(item.updatedAt).toLocaleString(isPt ? 'pt-BR' : 'en-US')}
                    </span>
                  </div>
                  <p className="em-list-body">
                    <strong>{isPt ? 'Original:' : 'Original:'}</strong> {item.originalText}
                  </p>
                  <p className="em-list-body" style={{ marginTop: '0.2rem' }}>
                    <strong>{isPt ? 'Derivada:' : 'Derived:'}</strong> {item.translatedText}
                  </p>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={isPt ? 'Remover tradução derivada' : 'Delete derived translation'}
                  onClick={() => setPendingDeleteId(item.id)}
                >
                  <Trash2 size={14} />
                </Button>
              </article>
            ))}
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={pendingDeleteId !== null}
        title={isPt ? 'Remover tradução derivada?' : 'Delete derived translation?'}
        description={
          isPt
            ? 'Apenas a tradução derivada será removida. O conteúdo original permanece intacto.'
            : 'Only the derived translation will be removed. The original text remains intact.'
        }
        confirmLabel={isPt ? 'Remover' : 'Delete'}
        cancelLabel={isPt ? 'Cancelar' : 'Cancel'}
        destructive
        onCancel={() => setPendingDeleteId(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
