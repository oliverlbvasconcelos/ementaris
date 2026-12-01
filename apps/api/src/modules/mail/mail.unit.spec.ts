import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Resend } from 'resend';
import { ResendMailAdapter } from './adapters/resend.adapter';
import { buildSecretHint, decryptSecret, encryptSecret } from './mail-crypto.util';
import { MailPermanentError, MailTransientError, maskIpAddress } from './mail.types';
import {
  renderClassStudentInvitedTemplate,
  renderCurationVolunteerUpdateTemplate,
  renderOrgMembershipDecidedTemplate,
  renderOrgMembershipRequestedTemplate,
  renderResetPasswordTemplate,
  renderVerifyEmailTemplate,
} from './templates/mail-templates';
import { UrlResolverService } from './url-resolver.service';

describe('Transactional Mail — Unit Tests', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  describe('AES-256-GCM Encryption (mail-crypto.util)', () => {
    const key = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

    it('encrypts and decrypts secrets in iv:authTag:ciphertext hex format', () => {
      const secret = 're_live_super_secret_1234';
      const encrypted = encryptSecret(secret, key);

      const parts = encrypted.split(':');
      expect(parts).toHaveLength(3);
      expect(parts[0]).toMatch(/^[0-9a-f]{24}$/);
      expect(parts[1]).toMatch(/^[0-9a-f]{32}$/);
      expect(encrypted).not.toContain(secret);

      expect(decryptSecret(encrypted, key)).toBe(secret);
    });

    it('rejects tampered ciphertext', () => {
      const encrypted = encryptSecret('my-smtp-pass', key);
      const [iv, tag, ct] = encrypted.split(':');
      const tampered = `${iv}:${tag}:${ct!.slice(0, -2)}ff`;
      expect(() => decryptSecret(tampered, key)).toThrow();
    });

    it('builds masked secret hints safely', () => {
      expect(buildSecretHint('re_test_abcd1234')).toBe('••••1234');
      expect(buildSecretHint('abc')).toBe('••••');
      expect(buildSecretHint('')).toBeNull();
      expect(buildSecretHint(null)).toBeNull();
    });
  });

  describe('UrlResolverService', () => {
    function createResolver(dbAppWebUrl: string | null = null) {
      const mockPrisma = {
        instanceMailSettings: {
          findFirst: vi.fn().mockResolvedValue(dbAppWebUrl ? { appWebUrl: dbAppWebUrl } : null),
        },
      };
      return new UrlResolverService(mockPrisma as never);
    }

    it('follows strict precedence: DB > APP_WEB_URL > sanitized Request > localhost fallback', async () => {
      process.env.MAIL_LOCK_ENV = 'false';
      process.env.APP_WEB_URL = 'https://ementaris.vercel.app/';

      // 1. DB overrides env
      const r1 = createResolver('https://uni.edu.br///');
      expect(await r1.resolveBaseUrl()).toBe('https://uni.edu.br');

      // 2. Env overrides request when DB is null
      const r2 = createResolver(null);
      expect(
        await r2.resolveBaseUrl({
          headers: { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'other.edu.br' },
        }),
      ).toBe('https://ementaris.vercel.app');

      // 3. Sanitized Request fallback when DB & env are unset
      delete process.env.APP_WEB_URL;
      process.env.CORS_ORIGINS = 'https://portal.uni.edu.br';
      expect(
        await r2.resolveBaseUrl({
          headers: { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'portal.uni.edu.br' },
        }),
      ).toBe('https://portal.uni.edu.br');

      // Rejects Host Header Injection / non-whitelisted host
      expect(
        await r2.resolveBaseUrl({
          headers: { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'evil.com/phish' },
        }),
      ).toBe('http://localhost:5173');

      expect(
        await r2.resolveBaseUrl({
          headers: { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'untrusted.com' },
        }),
      ).toBe('http://localhost:5173');

      // 4. Final dev fallback
      expect(await r2.resolveBaseUrl()).toBe('http://localhost:5173');
    });

    it('builds all 6 required URL helpers with proper encoding and slash normalization', async () => {
      process.env.APP_WEB_URL = 'https://ementaris.vercel.app/';
      const resolver = createResolver(null);

      expect(await resolver.buildVerifyEmailUrl('tok+1/2')).toBe(
        'https://ementaris.vercel.app/auth/verificar-email?token=tok%2B1%2F2',
      );
      expect(await resolver.buildResetPasswordUrl('rst=99')).toBe(
        'https://ementaris.vercel.app/auth/redefinir-senha?token=rst%3D99',
      );
      expect(await resolver.buildClassInviteUrl('EM-1234')).toBe(
        'https://ementaris.vercel.app/turmas/entrar?codigo=EM-1234',
      );
      expect(await resolver.buildOrgApprovalUrl('uf-exemplo')).toBe(
        'https://ementaris.vercel.app/organizacoes/uf-exemplo/membros',
      );
      expect(await resolver.buildCurationQueueUrl()).toBe(
        'https://ementaris.vercel.app/rascunhos',
      );
      expect(await resolver.buildCurationQueueUrl('draft-42')).toBe(
        'https://ementaris.vercel.app/rascunhos/draft-42',
      );
      expect(await resolver.buildCuratorStudioUrl()).toBe(
        'https://ementaris.vercel.app/estudio-editorial',
      );
    });
  });

  describe('Official 6 Templates (pt-BR & en) + Editorial Minimalist Identity', () => {
    const root = 'https://ementaris.vercel.app';

    it('renders auth.verify_email in pt-BR and en with editorial palette, fallback URL and LGPD notice', () => {
      const pt = renderVerifyEmailTemplate(
        {
          userName: 'Ana <Silva>',
          instanceName: 'Plataforma Ementaris',
          verifyUrl: `${root}/auth/verificar-email?token=abc`,
          expiresInHours: 24,
        },
        'pt-BR',
        root,
      );
      expect(pt.html).toContain('#FAF9F6');
      expect(pt.html).toContain('#0B2E59');
      expect(pt.html).toContain('#E5E3DC');
      expect(pt.html).toContain('Ana &lt;Silva&gt;');
      expect(pt.html).toContain('Confirmar meu e-mail');
      expect(pt.html).toContain('Se o botão acima não funcionar');
      expect(pt.html).toContain('13.709/2018');
      expect(pt.text).toContain(`${root}/auth/verificar-email?token=abc`);

      const en = renderVerifyEmailTemplate(
        {
          userName: 'Ana',
          instanceName: 'Ementaris Platform',
          verifyUrl: `${root}/auth/verificar-email?token=abc`,
          expiresInHours: 24,
        },
        'en',
        root,
      );
      expect(en.html).toContain('Confirm my email');
      expect(en.text).toContain('LGPD');
    });

    it('renders auth.reset_password with masked IP and ignore notice', () => {
      expect(maskIpAddress('189.45.120.88')).toBe('189.45.xxx.xxx');
      const rendered = renderResetPasswordTemplate(
        {
          userName: 'Carlos',
          instanceName: 'Plataforma Ementaris',
          resetUrl: `${root}/auth/redefinir-senha?token=xyz`,
          expiresInMinutes: 60,
          requestedAt: '29/11/2026 16:00 UTC',
          requestIp: maskIpAddress('189.45.120.88'),
        },
        'pt-BR',
        root,
      );
      expect(rendered.html).toContain('Redefinir minha senha');
      expect(rendered.html).toContain('189.45.xxx.xxx');
      expect(rendered.html).toContain('ignore este e-mail');
    });

    it('renders org.membership_requested and org.membership_decided', () => {
      const reqMail = renderOrgMembershipRequestedTemplate(
        {
          adminName: 'Coord. Maria',
          requesterName: 'João',
          requesterEmail: 'joao@uni.edu.br',
          requestedRole: 'Docente',
          organizationName: 'UF Exemplo',
          reviewUrl: `${root}/organizacoes/uf-exemplo/membros`,
        },
        'pt-BR',
        root,
        'Plataforma Ementaris',
      );
      expect(reqMail.html).toContain('Analisar solicitação de vínculo');
      expect(reqMail.html).toContain('joao@uni.edu.br');

      const decMail = renderOrgMembershipDecidedTemplate(
        {
          userName: 'João',
          organizationName: 'UF Exemplo',
          roleName: 'Docente',
          decision: 'approved',
          workspaceUrl: `${root}/app/organizations`,
        },
        'pt-BR',
        root,
        'Plataforma Ementaris',
      );
      expect(decMail.html).toContain('Acessar espaço institucional');
    });

    it('renders class.student_invited with monospaced inviteCode box', () => {
      const mail = renderClassStudentInvitedTemplate(
        {
          teacherName: 'Prof. Helena',
          className: 'Algoritmos 2026.2',
          courseName: 'CC101 — Estruturas de Dados',
          organizationName: 'UF Exemplo',
          inviteCode: 'EM-99AA22',
          joinUrl: `${root}/turmas/entrar?codigo=EM-99AA22`,
        },
        'pt-BR',
        root,
        'Plataforma Ementaris',
      );
      expect(mail.html).toContain('EM-99AA22');
      expect(mail.html).toContain('IBM Plex Mono');
      expect(mail.html).toContain('Entrar na turma');
    });

    it('renders curation.volunteer_update with 30-min complementary hour notice on approval', () => {
      const approved = renderCurationVolunteerUpdateTemplate(
        {
          userName: 'Lucas',
          eventType: 'application_approved',
          areaName: 'Ciência da Computação',
          queueUrl: `${root}/rascunhos`,
        },
        'pt-BR',
        root,
        'Plataforma Ementaris',
      );
      expect(approved.html).toContain('30 minutos de hora complementar auditável');
      expect(approved.html).toContain('checklist obrigatório de verificação');
      expect(approved.html).toContain('Abrir Fila de Curadoria');

      const drafts = renderCurationVolunteerUpdateTemplate(
        {
          userName: 'Lucas',
          eventType: 'new_drafts_available',
          areaName: 'Ciência da Computação',
          draftsCount: 5,
          queueUrl: `${root}/rascunhos`,
        },
        'en',
        root,
        'Ementaris',
      );
      expect(drafts.subject).toContain('5 new draft(s)');
      expect(drafts.html).toContain('Open Curation Queue');
    });
  });

  describe('ResendMailAdapter', () => {
    const baseMsg = {
      jobId: 'job-idemp-123',
      templateId: 'auth.verify_email' as const,
      to: 'student@uni.edu.br',
      from: 'Plataforma Ementaris <noreply@ementaris.head2b.com>',
      replyTo: 'contato@head2b.com',
      subject: 'Confirme seu e-mail',
      html: '<p>Hello</p>',
      text: 'Hello',
      environment: 'production',
    };

    it('passes Idempotency-Key header and template/environment tags on send', async () => {
      const sendMock = vi.fn().mockResolvedValue({ data: { id: 're_msg_001' }, error: null });
      const adapter = new ResendMailAdapter('re_fake', { emails: { send: sendMock } } as unknown as Resend);

      const res = await adapter.send(baseMsg);
      expect(res).toEqual({ messageId: 're_msg_001', provider: 'resend' });
      expect(sendMock).toHaveBeenCalledWith(
        expect.objectContaining({
          headers: { 'Idempotency-Key': 'job-idemp-123' },
          tags: [
            { name: 'template', value: 'auth_verify_email' },
            { name: 'environment', value: 'production' },
          ],
        }),
      );
    });

    it('throws MailTransientError on 429 and 500 responses', async () => {
      const send429 = vi.fn().mockResolvedValue({
        data: null,
        error: { statusCode: 429, name: 'rate_limit_exceeded', message: 'Too many requests' },
      });
      const adapter429 = new ResendMailAdapter('re_fake', { emails: { send: send429 } } as unknown as Resend);
      await expect(adapter429.send(baseMsg)).rejects.toBeInstanceOf(MailTransientError);

      const send500 = vi.fn().mockResolvedValue({
        data: null,
        error: { statusCode: 500, name: 'internal_server_error', message: 'Upstream down' },
      });
      const adapter500 = new ResendMailAdapter('re_fake', { emails: { send: send500 } } as unknown as Resend);
      await expect(adapter500.send(baseMsg)).rejects.toBeInstanceOf(MailTransientError);
    });

    it('throws MailPermanentError on 401/403/422 responses', async () => {
      for (const statusCode of [400, 401, 403, 422]) {
        const sendErr = vi.fn().mockResolvedValue({
          data: null,
          error: { statusCode, name: 'validation_error', message: 'Invalid domain or key' },
        });
        const adapter = new ResendMailAdapter('re_fake', { emails: { send: sendErr } } as unknown as Resend);
        await expect(adapter.send(baseMsg)).rejects.toBeInstanceOf(MailPermanentError);
      }
    });
  });
});
