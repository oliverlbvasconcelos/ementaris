import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App';

function stubBaseFetch() {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation((url: string) => {
      if (url.endsWith('/me')) {
        return Promise.resolve({
          ok: false,
          status: 401,
          json: async () => ({ message: 'Unauthorized' }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => [],
      });
    }),
  );
}

describe('App (Landing at /, Legal pages, Signup consent, and Editorial Feed at /feed)', () => {
  it('renders Landing Page without theme selector, with separate pillars band, and legal links', async () => {
    stubBaseFetch();

    window.history.replaceState({}, '', '/');
    const { container, unmount } = render(<App />);
    expect(await screen.findByText('Explorar Demonstração (Avaliadores)')).toBeInTheDocument();
    expect(screen.getByText('Entrar na Plataforma')).toBeInTheDocument();

    // Theme selector removed from LP
    expect(screen.queryByLabelText('Alternar tema')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Switch theme')).not.toBeInTheDocument();

    // MRAC / Rigor Epistêmico / Fila Aberta rendered in dedicated distinct band (#pilares)
    const pillarsSection = container.querySelector('section#pilares.em-band-pillars');
    expect(pillarsSection).not.toBeNull();

    // Legal links present in footer
    expect(screen.getByText('Termos de Uso')).toBeInTheDocument();
    expect(screen.getByText('Política de Privacidade')).toBeInTheDocument();
    expect(screen.getByText('Política de Cookies')).toBeInTheDocument();
    unmount();
  });

  it('renders public Legal pages (/termos, /privacidade, /cookies) without login', async () => {
    stubBaseFetch();

    window.history.replaceState({}, '', '/termos');
    const { unmount: unmountTerms } = render(<App />);
    expect(await screen.findByText('Termos de Uso da Plataforma Ementaris')).toBeInTheDocument();
    unmountTerms();

    window.history.replaceState({}, '', '/privacidade');
    const { unmount: unmountPrivacy } = render(<App />);
    expect(
      await screen.findByText('Política de Privacidade e Proteção de Dados (LGPD)'),
    ).toBeInTheDocument();
    unmountPrivacy();

    window.history.replaceState({}, '', '/cookies');
    const { unmount: unmountCookies } = render(<App />);
    expect(
      await screen.findByText('Política de Cookies e Armazenamento Local'),
    ).toBeInTheDocument();
    unmountCookies();
  });

  it('requires mandatory Terms/Privacy/Cookies checkbox on /auth/register', async () => {
    stubBaseFetch();

    window.history.replaceState({}, '', '/auth/register');
    const { unmount } = render(<App />);
    expect(await screen.findByRole('heading', { name: 'Criar conta' })).toBeInTheDocument();
    const checkbox = screen.getByRole('checkbox');
    expect(checkbox).toBeRequired();
    expect(checkbox).not.toBeChecked();
    unmount();
  });

  it('blocks anonymous access on /feed and prompts login (no visitor mode)', async () => {
    stubBaseFetch();

    window.history.replaceState({}, '', '/feed');
    render(<App />);
    expect(await screen.findByText('Faça login para acessar esta área')).toBeInTheDocument();
    expect(screen.queryByText('Gestão & Auditoria')).not.toBeInTheDocument();
  });
});
