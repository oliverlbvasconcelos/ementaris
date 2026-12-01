import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, FlaskConical } from 'lucide-react';
import type { AuthSessionResponse, Locale } from '@ementaris/types';
import { Button, Card } from '@ementaris/ui';
import { authApi } from '../services/api';
import { localizeApiError } from '../utils/error-messages';
import { PolarisMark } from './EditorialDiagrams';

type AuthMode = 'login' | 'register' | 'forgot' | 'verify';

interface AuthViewProps {
  locale: Locale;
  initialMode?: AuthMode;
  demoBusy?: boolean;
  onEnterDemo?: () => void;
  onAuthenticated: (session: AuthSessionResponse) => void;
  onBack: () => void;
}

function readQueryToken(): string {
  if (typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.search).get('token')?.trim() ?? '';
}

export function AuthView({
  locale,
  initialMode = 'login',
  demoBusy = false,
  onEnterDemo,
  onAuthenticated,
  onBack,
}: AuthViewProps) {
  const isPt = locale === 'pt';
  const urlToken = readQueryToken();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [resetToken, setResetToken] = useState(initialMode === 'forgot' ? urlToken : '');
  const [newPassword, setNewPassword] = useState('');
  const [forgotSent, setForgotSent] = useState(initialMode === 'forgot' && urlToken.length > 0);
  const [devResetToken, setDevResetToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialMode !== 'verify') return;
    if (!urlToken) {
      setError(
        isPt
          ? 'Link de verificação incompleto ou sem token.'
          : 'Verification link is missing a token.',
      );
      return;
    }
    setLoading(true);
    void authApi
      .verifyEmail(urlToken)
      .then(() => {
        setSuccessMsg(
          isPt
            ? 'E-mail confirmado com sucesso! Agora você já pode entrar na sua conta.'
            : 'Email verified successfully! You can now sign in to your account.',
        );
        setMode('login');
      })
      .catch((err: unknown) => {
        setError(
          localizeApiError(err instanceof Error ? err.message : 'Error', locale),
        );
        setMode('login');
      })
      .finally(() => setLoading(false));
  }, [initialMode, isPt, locale, urlToken]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      if (mode === 'register') {
        if (!acceptedTerms) {
          setError(
            isPt
              ? 'Você precisa aceitar os Termos de Uso, a Política de Privacidade e a Política de Cookies para criar sua conta.'
              : 'You must accept the Terms of Use, Privacy Policy, and Cookie Policy to create an account.',
          );
          setLoading(false);
          return;
        }
        const res = await authApi.register({ email, password, fullName, locale, acceptedTerms: true });
        onAuthenticated(res);
      } else if (mode === 'login') {
        const res = await authApi.login({ email, password });
        onAuthenticated(res);
      } else if (mode === 'forgot' && !forgotSent) {
        const res = await authApi.forgotPassword(email);
        setForgotSent(true);
        if (res.devResetToken) {
          setDevResetToken(res.devResetToken);
          setResetToken(res.devResetToken);
        }
        setSuccessMsg(
          isPt
            ? 'Se o e-mail existir, o procedimento de recuperação foi gerado.'
            : 'If the email exists, a recovery token has been generated.',
        );
      } else {
        await authApi.resetPassword(resetToken, newPassword);
        setSuccessMsg(
          isPt
            ? 'Senha redefinida com sucesso. Faça login com a nova senha.'
            : 'Password reset successfully. Sign in with your new password.',
        );
        setMode('login');
        setForgotSent(false);
      }
    } catch (err) {
      setError(localizeApiError(err instanceof Error ? err.message : 'Error', locale));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="em-auth-shell">
      <div className="em-auth-card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '1.25rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <PolarisMark size={26} />
            <span
              style={{
                fontFamily: 'var(--em-font-display)',
                fontWeight: 600,
                fontSize: '1.3rem',
                color: 'var(--em-text-primary)',
              }}
            >
              Ementaris
            </span>
          </div>
          <Button variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeft size={14} />
            {isPt ? 'Voltar' : 'Back'}
          </Button>
        </div>

        <Card padding="lg" style={{ boxShadow: 'var(--em-shadow-elevated)' }}>
          <div className="em-tabs" style={{ marginBottom: '1.25rem' }}>
            <button
              type="button"
              className={`em-tab ${mode === 'login' ? 'em-tab--active' : ''}`}
              onClick={() => {
                setMode('login');
                setError(null);
              }}
            >
              {isPt ? 'Entrar' : 'Sign in'}
            </button>
            <button
              type="button"
              className={`em-tab ${mode === 'register' ? 'em-tab--active' : ''}`}
              onClick={() => {
                setMode('register');
                setError(null);
              }}
            >
              {isPt ? 'Criar conta' : 'Create account'}
            </button>
            <button
              type="button"
              className={`em-tab ${mode === 'forgot' ? 'em-tab--active' : ''}`}
              onClick={() => {
                setMode('forgot');
                setForgotSent(false);
                setError(null);
              }}
            >
              {isPt ? 'Recuperar' : 'Recover'}
            </button>
          </div>

          <h1
            style={{
              fontFamily: 'var(--em-font-display)',
              fontSize: '1.5rem',
              fontWeight: 600,
              margin: '0 0 1rem',
              color: 'var(--em-text-primary)',
            }}
          >
            {mode === 'login' && (isPt ? 'Acessar sua conta' : 'Sign in to your account')}
            {mode === 'register' &&
              (isPt ? 'Criar conta' : 'Create account')}
            {mode === 'forgot' && (isPt ? 'Recuperar senha' : 'Reset password')}
          </h1>

          {error && (
            <div className="em-banner em-banner--error" role="alert" style={{ marginBottom: '1rem' }}>
              {error}
            </div>
          )}

          {successMsg && (
            <div className="em-banner em-banner--success" role="status" style={{ marginBottom: '1rem' }}>
              {successMsg}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="em-form">
            {mode === 'register' && (
              <label className="em-field">
                <span className="em-field-label">
                  {isPt ? 'Nome completo' : 'Full name'} <span className="em-field-req">*</span>
                </span>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={isPt ? 'Maria Silva' : 'Alex Morgan'}
                />
              </label>
            )}

            {(!forgotSent || mode !== 'forgot') && (
              <label className="em-field">
                <span className="em-field-label">
                  E-mail <span className="em-field-req">*</span>
                </span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nome@universidade.edu.br"
                />
              </label>
            )}

            {(mode === 'login' || mode === 'register') && (
              <label className="em-field">
                <span className="em-field-label">
                  {isPt ? 'Senha (mín. 8 caracteres)' : 'Password (min. 8 chars)'}{' '}
                  <span className="em-field-req">*</span>
                </span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
            )}

            {mode === 'register' && (
              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.6rem',
                  fontSize: '0.84rem',
                  lineHeight: 1.5,
                  color: 'var(--em-text-secondary)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  required
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  style={{ marginTop: '0.2rem', flexShrink: 0 }}
                />
                <span>
                  {isPt ? (
                    <>
                      Li e concordo com os{' '}
                      <a href="/termos" target="_blank" rel="noopener noreferrer" style={{ fontWeight: 600 }}>
                        Termos de Uso
                      </a>
                      , a{' '}
                      <a href="/privacidade" target="_blank" rel="noopener noreferrer" style={{ fontWeight: 600 }}>
                        Política de Privacidade
                      </a>{' '}
                      e a{' '}
                      <a href="/cookies" target="_blank" rel="noopener noreferrer" style={{ fontWeight: 600 }}>
                        Política de Cookies
                      </a>{' '}
                      da Ementaris. <span className="em-field-req">*</span>
                    </>
                  ) : (
                    <>
                      I have read and agree to the{' '}
                      <a href="/termos" target="_blank" rel="noopener noreferrer" style={{ fontWeight: 600 }}>
                        Terms of Use
                      </a>
                      ,{' '}
                      <a href="/privacidade" target="_blank" rel="noopener noreferrer" style={{ fontWeight: 600 }}>
                        Privacy Policy
                      </a>
                      , and{' '}
                      <a href="/cookies" target="_blank" rel="noopener noreferrer" style={{ fontWeight: 600 }}>
                        Cookie Policy
                      </a>
                      . <span className="em-field-req">*</span>
                    </>
                  )}
                </span>
              </label>
            )}

            {mode === 'forgot' && forgotSent && (
              <>
                {devResetToken && (
                  <p className="em-mono" style={{ fontSize: '0.78rem', color: 'var(--em-accent-text)', margin: 0 }}>
                    Dev token: {devResetToken}
                  </p>
                )}
                <label className="em-field">
                  <span className="em-field-label">{isPt ? 'Token de recuperação' : 'Recovery token'}</span>
                  <input
                    type="text"
                    required
                    className="em-mono"
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                  />
                </label>
                <label className="em-field">
                  <span className="em-field-label">{isPt ? 'Nova senha' : 'New password'}</span>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </label>
              </>
            )}

            <Button type="submit" variant="primary" disabled={loading} style={{ width: '100%' }}>
              {loading
                ? isPt
                  ? 'Processando...'
                  : 'Processing...'
                : mode === 'login'
                  ? isPt
                    ? 'Entrar'
                    : 'Sign in'
                  : mode === 'register'
                    ? isPt
                      ? 'Criar conta'
                      : 'Create account'
                    : forgotSent
                      ? isPt
                        ? 'Redefinir senha'
                        : 'Reset password'
                      : isPt
                        ? 'Enviar recuperação'
                        : 'Send recovery'}
            </Button>
          </form>

          {mode === 'login' && onEnterDemo && (
            <div
              style={{
                marginTop: '1.1rem',
                paddingTop: '1rem',
                borderTop: '1px solid var(--em-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
              }}
            >
              <button
                type="button"
                className="em-eval-demo-btn"
                disabled={demoBusy || loading}
                onClick={onEnterDemo}
                style={{ width: '100%', justifyContent: 'center', padding: '0.62rem 1rem', fontSize: '0.86rem' }}
              >
                <FlaskConical size={15} />
                {demoBusy
                  ? isPt
                    ? 'Abrindo Modo Demonstração...'
                    : 'Opening Demo Mode...'
                  : isPt
                    ? 'Explorar Demonstração (6 Perfis)'
                    : 'Explore Demo Mode (6 Profiles)'}
              </button>
              <p
                style={{
                  margin: 0,
                  fontSize: '0.76rem',
                  textAlign: 'center',
                  color: 'var(--em-text-muted)',
                }}
              >
                {isPt
                  ? 'Teste instantaneamente como Autodidata, Estudante, Colaborador Voluntário, Docente, Admin IES ou Admin do Hub.'
                  : 'Instantly test as Self-Learner, Student, Volunteer Collaborator, Faculty, University Admin, or Hub Admin.'}
              </p>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
