import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Globe,
  Lock,
  Mail,
  RefreshCw,
  Send,
  Server,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import type {
  InstanceMailSettingsResponse,
  Locale,
  MailDriver,
  SendTestMailResponse,
} from '@ementaris/types';
import { Alert, Badge, Button, Card, Input } from '@ementaris/ui';
import { mailAdminApi } from '../services/api';
import { useToast } from './ui/ToastProvider';

interface InstanceMailSettingsSectionProps {
  locale: Locale;
  authToken: string;
  adminEmail: string;
}

const DRIVER_OPTIONS: Array<{
  id: MailDriver;
  ptLabel: string;
  enLabel: string;
  ptBadge: string;
  enBadge: string;
  ptDesc: string;
  enDesc: string;
}> = [
  {
    id: 'resend',
    ptLabel: 'Resend API (Cloud)',
    enLabel: 'Resend API (Cloud)',
    ptBadge: 'Resend API',
    enBadge: 'Resend API',
    ptDesc: 'Envio via API REST oficial do Resend com idempotência e rastreamento por template.',
    enDesc: 'Official Resend REST API delivery with idempotency keys and template tags.',
  },
  {
    id: 'smtp',
    ptLabel: 'Servidor SMTP (Self-Hosted)',
    enLabel: 'SMTP Server (Self-Hosted)',
    ptBadge: 'SMTP',
    enBadge: 'SMTP',
    ptDesc: 'Servidor SMTP institucional (universidades, empresas ou provedores próprios).',
    enDesc: 'Institutional SMTP server (universities, enterprises, or custom providers).',
  },
  {
    id: 'console',
    ptLabel: 'Console / Logs (Desenvolvimento)',
    enLabel: 'Console / Logs (Development)',
    ptBadge: 'Console / Logs',
    enBadge: 'Console / Logs',
    ptDesc: 'Imprime destinatário, assunto, texto e links de ação nos logs do servidor/Docker.',
    enDesc: 'Prints recipient, subject, text, and action links directly to server/Docker logs.',
  },
  {
    id: 'disabled',
    ptLabel: 'Desativado (Intranet Fechada)',
    enLabel: 'Disabled (Closed Intranet)',
    ptBadge: 'Desativado',
    enBadge: 'Disabled',
    ptDesc: 'Desativa envios externos e libera criação de conta sem exigir confirmação por e-mail.',
    enDesc: 'Disables outbound mail and allows account creation without email confirmation.',
  },
];

function getDriverBadgeTone(driver: MailDriver): 'ok' | 'info' | 'warn' | 'neutral' {
  switch (driver) {
    case 'resend':
      return 'ok';
    case 'smtp':
      return 'info';
    case 'console':
      return 'warn';
    case 'disabled':
    default:
      return 'neutral';
  }
}

export function InstanceMailSettingsSection({
  locale,
  authToken,
  adminEmail,
}: InstanceMailSettingsSectionProps) {
  const isPt = locale === 'pt';
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [settings, setSettings] = useState<InstanceMailSettingsResponse | null>(null);

  // Form state
  const [driver, setDriver] = useState<MailDriver>('console');
  const [appWebUrl, setAppWebUrl] = useState('');
  const [fromName, setFromName] = useState('Plataforma Ementaris');
  const [fromEmail, setFromEmail] = useState('noreply@ementaris.head2b.com');
  const [replyTo, setReplyTo] = useState('');
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpSecure, setSmtpSecure] = useState(false);
  const [smtpUser, setSmtpUser] = useState('');
  const [secretInput, setSecretInput] = useState('');

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<SendTestMailResponse | null>(null);

  const hydrateForm = useCallback((data: InstanceMailSettingsResponse) => {
    setSettings(data);
    setDriver(data.driver);
    setAppWebUrl(data.appWebUrl ?? '');
    setFromName(data.fromName);
    setFromEmail(data.fromEmail);
    setReplyTo(data.replyTo ?? '');
    setSmtpHost(data.smtpHost ?? '');
    setSmtpPort(data.smtpPort ? String(data.smtpPort) : '587');
    setSmtpSecure(Boolean(data.smtpSecure));
    setSmtpUser(data.smtpUser ?? '');
    setSecretInput('');
  }, []);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await mailAdminApi.getSettings(authToken);
      hydrateForm(data);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : isPt
            ? 'Não foi possível carregar as configurações de e-mail da instância.'
            : 'Could not load instance mail settings.',
      );
    } finally {
      setLoading(false);
    }
  }, [authToken, hydrateForm, isPt]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (settings?.isLockedByEnv) return;

    setSaving(true);
    setTestResult(null);
    try {
      const parsedPort = smtpPort.trim() ? Number.parseInt(smtpPort.trim(), 10) : null;
      const updated = await mailAdminApi.updateSettings(authToken, {
        driver,
        appWebUrl: appWebUrl.trim() || null,
        fromName: fromName.trim(),
        fromEmail: fromEmail.trim(),
        replyTo: replyTo.trim() || null,
        smtpHost: driver === 'smtp' ? smtpHost.trim() || null : null,
        smtpPort: driver === 'smtp' && parsedPort && Number.isFinite(parsedPort) ? parsedPort : null,
        smtpSecure: driver === 'smtp' ? smtpSecure : false,
        smtpUser: driver === 'smtp' ? smtpUser.trim() || null : null,
        ...(secretInput.trim().length > 0 ? { secret: secretInput.trim() } : {}),
      });
      hydrateForm(updated);
      toast.success(
        isPt
          ? 'Configurações de e-mail transacional salvas com criptografia AES-256-GCM.'
          : 'Transactional email settings saved with AES-256-GCM encryption.',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error saving mail settings');
    } finally {
      setSaving(false);
    }
  }

  async function handleSendTest() {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await mailAdminApi.sendTestEmail(authToken);
      setTestResult(result);
      if (result.success) {
        toast.success(
          isPt
            ? `E-mail de diagnóstico enviado para ${adminEmail}.`
            : `Diagnostic test email sent to ${adminEmail}.`,
        );
      } else {
        toast.error(
          result.errorMessage ||
            (isPt ? 'Falha ao enviar e-mail de teste.' : 'Failed to send test email.'),
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error sending test email';
      setTestResult({
        success: false,
        driver: settings?.driver ?? driver,
        resolvedBaseUrl: settings?.resolvedBaseUrl ?? '',
        errorCode: 'REQUEST_ERROR',
        errorMessage: msg,
      });
      toast.error(msg);
    } finally {
      setTesting(false);
    }
  }

  function handleUseCurrentOrigin() {
    if (typeof window !== 'undefined' && window.location?.origin) {
      setAppWebUrl(window.location.origin);
      toast.info(
        isPt
          ? `URL preenchida com ${window.location.origin}. Salve para aplicar.`
          : `URL set to ${window.location.origin}. Save to apply.`,
      );
    }
  }

  if (loading) {
    return (
      <Card padding="lg">
        <p className="em-section-sub">
          {isPt
            ? 'Carregando configurações de e-mail transacional da instância...'
            : 'Loading instance transactional email settings...'}
        </p>
      </Card>
    );
  }

  if (loadError) {
    return (
      <Card padding="lg">
        <Alert tone="error" title={isPt ? 'Acesso indisponível' : 'Access unavailable'}>
          {loadError}
        </Alert>
      </Card>
    );
  }

  const activeDriverOption =
    DRIVER_OPTIONS.find((d) => d.id === (settings?.driver ?? driver)) ?? DRIVER_OPTIONS[2]!;
  const isLocked = Boolean(settings?.isLockedByEnv);

  return (
    <div className="em-stack-md">
      <Card padding="lg">
        <div className="em-section-head">
          <div>
            <h2 className="em-section-heading">
              <Mail size={17} />
              {isPt
                ? 'Configurações da Instância — E-mail Transacional'
                : 'Instance Settings — Transactional Email'}
            </h2>
            <p className="em-section-sub">
              {isPt
                ? 'Defina o provedor de disparos transacionais (Resend Cloud ou SMTP institucional self-hosted) e a URL pública utilizada nos links dos e-mails.'
                : 'Configure the transactional email provider (Resend Cloud or self-hosted institutional SMTP) and the public base URL used in email action links.'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <Badge tone={getDriverBadgeTone(settings?.driver ?? driver)}>
              {isPt ? activeDriverOption.ptBadge : activeDriverOption.enBadge}
            </Badge>
            <Badge tone="neutral" mono>
              {settings?.origin === 'database'
                ? isPt
                  ? 'ORIGEM: BANCO'
                  : 'SOURCE: DB'
                : isPt
                  ? 'ORIGEM: .ENV'
                  : 'SOURCE: ENV'}
            </Badge>
          </div>
        </div>

        {isLocked && (
          <div style={{ marginBottom: '1.1rem' }}>
            <Alert
              tone="info"
              title={
                isPt
                  ? 'Configuração gerenciada por variáveis de ambiente (MAIL_LOCK_ENV=true)'
                  : 'Configuration locked by environment variables (MAIL_LOCK_ENV=true)'
              }
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <Lock size={14} />
                {isPt
                  ? 'Esta instância está em modo somente leitura para credenciais de e-mail (ex.: Hub Central no Coolify). Alterações devem ser feitas nas variáveis de ambiente do servidor.'
                  : 'This instance is in read-only mode for email credentials (e.g., Central Cloud Hub). Updates must be made via server environment variables.'}
              </span>
            </Alert>
          </div>
        )}

        <form onSubmit={(e) => void handleSave(e)} className="em-stack-md">
          {/* Driver Selector */}
          <div>
            <p
              style={{
                fontFamily: 'var(--em-font-sans)',
                fontSize: '0.82rem',
                fontWeight: 600,
                color: 'var(--em-text-secondary)',
                marginBottom: '0.55rem',
              }}
            >
              {isPt ? 'Driver de Envio (MAIL_DRIVER)' : 'Delivery Driver (MAIL_DRIVER)'}
            </p>
            <div className="em-grid-2">
              {DRIVER_OPTIONS.map((opt) => {
                const selected = driver === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isLocked}
                    className={`em-list-row em-list-row--interactive ${
                      selected ? 'em-list-row--selected' : ''
                    }`}
                    style={{
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      gap: '0.35rem',
                      opacity: isLocked && !selected ? 0.6 : 1,
                    }}
                    onClick={() => setDriver(opt.id)}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        width: '100%',
                        alignItems: 'center',
                      }}
                    >
                      <span className="em-list-title">{isPt ? opt.ptLabel : opt.enLabel}</span>
                      {selected && (
                        <Badge tone="accent">{isPt ? 'Selecionado' : 'Selected'}</Badge>
                      )}
                    </div>
                    <p className="em-list-meta" style={{ textAlign: 'left' }}>
                      {isPt ? opt.ptDesc : opt.enDesc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Public Platform URL */}
          <Card tone="subtle" padding="md">
            <div className="em-stack-sm">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.5rem',
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    fontWeight: 600,
                    fontSize: '0.86rem',
                    color: 'var(--em-text-primary)',
                  }}
                >
                  <Globe size={15} />
                  {isPt ? 'URL Pública da Plataforma (app_web_url)' : 'Public Platform URL (app_web_url)'}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={isLocked}
                  onClick={handleUseCurrentOrigin}
                >
                  {isPt ? 'Usar endereço atual do navegador' : 'Use current browser origin'}
                </Button>
              </div>
              <Input
                id="mail-app-web-url"
                type="url"
                mono
                disabled={isLocked}
                value={appWebUrl}
                onChange={(e) => setAppWebUrl(e.target.value)}
                placeholder="https://ementaris.universidade.edu.br"
                hint={
                  isPt
                    ? `URL base resolvida no momento: ${settings?.resolvedBaseUrl ?? '—'}`
                    : `Currently resolved base URL: ${settings?.resolvedBaseUrl ?? '—'}`
                }
              />
            </div>
          </Card>

          {/* Sender Identity */}
          <div className="em-grid-2">
            <Input
              id="mail-from-name"
              label={isPt ? 'Nome do Remetente' : 'Sender Name'}
              disabled={isLocked}
              required
              value={fromName}
              onChange={(e) => setFromName(e.target.value)}
              placeholder="Plataforma Ementaris"
            />
            <Input
              id="mail-from-email"
              type="email"
              mono
              label={isPt ? 'E-mail do Remetente' : 'Sender Email'}
              disabled={isLocked}
              required
              value={fromEmail}
              onChange={(e) => setFromEmail(e.target.value)}
              placeholder="noreply@ementaris.head2b.com"
            />
          </div>

          <Input
            id="mail-reply-to"
            type="email"
            mono
            label={isPt ? 'Reply-To (opcional)' : 'Reply-To (optional)'}
            disabled={isLocked}
            value={replyTo}
            onChange={(e) => setReplyTo(e.target.value)}
            placeholder="contato@head2b.com"
          />

          {/* Driver-specific fields */}
          {driver === 'resend' && (
            <Card tone="subtle" padding="md">
              <div className="em-stack-sm">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: 600, fontSize: '0.86rem', color: 'var(--em-text-primary)' }}>
                    {isPt ? 'Credenciais Resend API' : 'Resend API Credentials'}
                  </span>
                  {settings?.hasSecret && settings.secretHint && (
                    <Badge tone="ok" mono>
                      {isPt ? `Salva: ${settings.secretHint}` : `Saved: ${settings.secretHint}`}
                    </Badge>
                  )}
                </div>
                <Input
                  id="mail-resend-key"
                  type="password"
                  mono
                  disabled={isLocked}
                  value={secretInput}
                  onChange={(e) => setSecretInput(e.target.value)}
                  label={isPt ? 'Resend API Key' : 'Resend API Key'}
                  placeholder={
                    settings?.hasSecret
                      ? isPt
                        ? 'Deixe em branco para manter a chave criptografada atual'
                        : 'Leave blank to keep the currently saved encrypted key'
                      : 're_xxxxxxxxxxxxxxxxxxxxxxxx'
                  }
                  hint={
                    isPt
                      ? 'Armazenada no PostgreSQL com criptografia autenticada AES-256-GCM.'
                      : 'Stored in PostgreSQL using authenticated AES-256-GCM encryption.'
                  }
                />
              </div>
            </Card>
          )}

          {driver === 'smtp' && (
            <Card tone="subtle" padding="md">
              <div className="em-stack-sm">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      fontWeight: 600,
                      fontSize: '0.86rem',
                      color: 'var(--em-text-primary)',
                    }}
                  >
                    <Server size={15} />
                    {isPt ? 'Servidor SMTP Institucional' : 'Institutional SMTP Server'}
                  </span>
                  {settings?.hasSecret && settings.secretHint && (
                    <Badge tone="ok" mono>
                      {isPt ? `Senha salva: ${settings.secretHint}` : `Saved pass: ${settings.secretHint}`}
                    </Badge>
                  )}
                </div>

                <div className="em-grid-2">
                  <Input
                    id="mail-smtp-host"
                    mono
                    disabled={isLocked}
                    required
                    label={isPt ? 'Host SMTP' : 'SMTP Host'}
                    value={smtpHost}
                    onChange={(e) => setSmtpHost(e.target.value)}
                    placeholder="smtp.universidade.edu.br"
                  />
                  <Input
                    id="mail-smtp-port"
                    type="number"
                    mono
                    min={1}
                    max={65535}
                    disabled={isLocked}
                    required
                    label={isPt ? 'Porta' : 'Port'}
                    value={smtpPort}
                    onChange={(e) => setSmtpPort(e.target.value)}
                    placeholder="587"
                  />
                </div>

                <div className="em-grid-2">
                  <Input
                    id="mail-smtp-user"
                    mono
                    disabled={isLocked}
                    label={isPt ? 'Usuário SMTP' : 'SMTP Username'}
                    value={smtpUser}
                    onChange={(e) => setSmtpUser(e.target.value)}
                    placeholder="noreply@universidade.edu.br"
                  />
                  <Input
                    id="mail-smtp-pass"
                    type="password"
                    mono
                    disabled={isLocked}
                    label={isPt ? 'Senha SMTP' : 'SMTP Password'}
                    value={secretInput}
                    onChange={(e) => setSecretInput(e.target.value)}
                    placeholder={
                      settings?.hasSecret
                        ? isPt
                          ? 'Deixe em branco para manter a senha atual'
                          : 'Leave blank to keep current password'
                        : '••••••••••••'
                    }
                  />
                </div>

                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    fontSize: '0.84rem',
                    color: 'var(--em-text-secondary)',
                    cursor: isLocked ? 'not-allowed' : 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    disabled={isLocked}
                    checked={smtpSecure}
                    onChange={(e) => setSmtpSecure(e.target.checked)}
                  />
                  {isPt
                    ? 'Usar conexão TLS/SSL implícita (porta 465)'
                    : 'Use implicit TLS/SSL connection (port 465)'}
                </label>
              </div>
            </Card>
          )}

          {driver === 'console' && (
            <Alert
              tone="warn"
              title={isPt ? 'Modo Console / Logs ativo' : 'Console / Logs mode selected'}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <Terminal size={14} />
                {isPt
                  ? 'Nenhum e-mail será enviado pela rede. O destinatário, o texto e todos os links de ação (verificação, redefinição de senha, convites) serão impressos nos logs do Docker/terminal.'
                  : 'No outbound emails will be sent over the network. Recipients, plain-text content, and all action links will be printed to the server/Docker logs.'}
              </span>
            </Alert>
          )}

          {driver === 'disabled' && (
            <Alert
              tone="info"
              title={isPt ? 'Modo Intranet Fechada (Desativado)' : 'Closed Intranet Mode (Disabled)'}
            >
              {isPt
                ? 'Os disparos transacionais serão desativados e novas contas serão criadas já verificadas sem exigir confirmação por e-mail.'
                : 'Transactional emails are disabled and new user accounts are verified automatically without requiring email confirmation.'}
            </Alert>
          )}

          {/* Actions */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.75rem',
              paddingTop: '0.5rem',
              borderTop: '1px solid var(--em-border-hairline)',
            }}
          >
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              {!isLocked && (
                <Button type="submit" variant="primary" disabled={saving}>
                  {saving
                    ? isPt
                      ? 'Salvando...'
                      : 'Saving...'
                    : isPt
                      ? 'Salvar Configurações'
                      : 'Save Settings'}
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                disabled={testing}
                onClick={() => void handleSendTest()}
              >
                <Send size={14} />
                {testing
                  ? isPt
                    ? 'Enviando diagnóstico...'
                    : 'Sending test...'
                  : isPt
                    ? 'Enviar E-mail de Teste'
                    : 'Send Test Email'}
              </Button>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void loadSettings()}
            >
              <RefreshCw size={14} />
              {isPt ? 'Atualizar status' : 'Refresh status'}
            </Button>
          </div>
        </form>
      </Card>

      {/* Diagnostic test feedback */}
      {testResult && (
        <Card padding="md">
          {testResult.success ? (
            <Alert
              tone="ok"
              title={
                isPt
                  ? `E-mail de teste enviado para ${adminEmail}`
                  : `Diagnostic test email sent to ${adminEmail}`
              }
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <CheckCircle2 size={14} />
                  {isPt ? 'ID da mensagem:' : 'Message ID:'}{' '}
                  <code className="em-mono">{testResult.messageId ?? '—'}</code>
                </span>
                <span>
                  {isPt ? 'Driver ativo:' : 'Active driver:'}{' '}
                  <code className="em-mono">{testResult.driver}</code> ·{' '}
                  {isPt ? 'URL base resolvida:' : 'Resolved base URL:'}{' '}
                  <code className="em-mono">{testResult.resolvedBaseUrl}</code>
                </span>
              </div>
            </Alert>
          ) : (
            <Alert
              tone="error"
              title={
                isPt
                  ? `Falha no envio de diagnóstico (${testResult.errorCode ?? 'ERRO'})`
                  : `Diagnostic send failed (${testResult.errorCode ?? 'ERROR'})`
              }
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <ShieldAlert size={14} />
                  {testResult.errorMessage}
                </span>
                <span className="em-mono" style={{ fontSize: '0.78rem' }}>
                  driver={testResult.driver} · baseUrl={testResult.resolvedBaseUrl}
                </span>
              </div>
            </Alert>
          )}
        </Card>
      )}
    </div>
  );
}
