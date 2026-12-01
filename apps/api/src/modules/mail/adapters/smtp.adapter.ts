import nodemailer, { type Transporter } from 'nodemailer';
import {
  MailPermanentError,
  MailTransientError,
  type MailAdapter,
  type MailMessage,
  type MailSendResult,
} from '../mail.types';

export interface SmtpAdapterConfig {
  host: string;
  port: number;
  secure: boolean;
  user?: string | null;
  pass?: string | null;
}

export class SmtpMailAdapter implements MailAdapter {
  readonly driver = 'smtp' as const;
  private readonly transporter: Transporter;

  constructor(config: SmtpAdapterConfig) {
    if (!config.host || config.host.trim().length === 0) {
      throw new MailPermanentError(
        'SMTP host is required when MAIL_DRIVER=smtp.',
        400,
        'SMTP_MISSING_HOST',
      );
    }

    this.transporter = nodemailer.createTransport({
      host: config.host.trim(),
      port: config.port || 587,
      secure: Boolean(config.secure),
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
      ...(config.user
        ? {
            auth: {
              user: config.user,
              pass: config.pass ?? '',
            },
          }
        : {}),
    });
  }

  async send(message: MailMessage): Promise<MailSendResult> {
    try {
      const info = await this.transporter.sendMail({
        from: message.from,
        to: message.to,
        ...(message.replyTo ? { replyTo: message.replyTo } : {}),
        subject: message.subject,
        html: message.html,
        text: message.text,
        headers: {
          'X-Ementaris-Template': message.templateId,
          'X-Idempotency-Key': message.jobId,
        },
      });

      return {
        messageId: info.messageId || `smtp-${message.jobId}`,
        provider: 'smtp',
      };
    } catch (err) {
      const smtpErr = err as { responseCode?: number; code?: string; message?: string };
      const code = smtpErr.responseCode;
      const msg = smtpErr.message || 'SMTP send failed';

      // SMTP 535/534/550/553 or auth failure -> permanent
      if (
        smtpErr.code === 'EAUTH' ||
        (typeof code === 'number' && code >= 500 && code < 600)
      ) {
        throw new MailPermanentError(
          `SMTP permanent failure (${code ?? smtpErr.code}): ${msg}`,
          code ?? 500,
          smtpErr.code || `SMTP_${code}`,
        );
      }

      throw new MailTransientError(
        `SMTP transient failure (${code ?? smtpErr.code ?? 'NETWORK'}): ${msg}`,
        code ?? 503,
        smtpErr.code || 'SMTP_TRANSIENT',
      );
    }
  }
}
