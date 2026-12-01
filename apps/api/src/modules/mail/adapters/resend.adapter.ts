import { Resend } from 'resend';
import {
  MailPermanentError,
  MailTransientError,
  type MailAdapter,
  type MailMessage,
  type MailSendResult,
} from '../mail.types';

function sanitizeResendTagValue(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_');
  return cleaned.length > 0 ? cleaned.slice(0, 256) : 'unknown';
}

export class ResendMailAdapter implements MailAdapter {
  readonly driver = 'resend' as const;
  private readonly client: Resend;

  constructor(apiKey: string, clientOverride?: Resend) {
    if (!clientOverride && (!apiKey || apiKey.trim().length === 0)) {
      throw new MailPermanentError(
        'RESEND_API_KEY is missing or empty. Configure a valid Resend API key.',
        401,
        'RESEND_MISSING_API_KEY',
      );
    }
    this.client = clientOverride ?? new Resend(apiKey.trim());
  }

  async send(message: MailMessage): Promise<MailSendResult> {
    const nodeEnv = message.environment || process.env.NODE_ENV || 'development';

    let response: {
      data: { id: string } | null;
      error: { message: string; name?: string; statusCode?: number | null } | null;
    };

    try {
      response = (await this.client.emails.send({
        from: message.from,
        to: message.to,
        ...(message.replyTo ? { replyTo: message.replyTo } : {}),
        subject: message.subject,
        html: message.html,
        text: message.text,
        headers: {
          'Idempotency-Key': message.jobId,
        },
        tags: [
          { name: 'template', value: sanitizeResendTagValue(message.templateId) },
          { name: 'environment', value: sanitizeResendTagValue(nodeEnv) },
        ],
      })) as typeof response;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Network error calling Resend API';
      throw new MailTransientError(errMsg, 503, 'RESEND_NETWORK_ERROR');
    }

    if (response.error) {
      const statusCode = response.error.statusCode ?? undefined;
      const errMessage = response.error.message || 'Unknown Resend API error';
      const errName = response.error.name || 'RESEND_ERROR';

      if (statusCode === 429 || (statusCode !== undefined && statusCode >= 500)) {
        throw new MailTransientError(
          `Resend transient error (${statusCode}): ${errMessage}`,
          statusCode,
          statusCode === 429 ? 'RESEND_RATE_LIMITED' : 'RESEND_SERVER_ERROR',
        );
      }

      if (statusCode === 400 || statusCode === 401 || statusCode === 403 || statusCode === 422) {
        throw new MailPermanentError(
          `Resend rejected email (${statusCode} ${errName}): ${errMessage}`,
          statusCode,
          `RESEND_${statusCode}`,
        );
      }

      throw new MailTransientError(
        `Resend delivery error: ${errMessage}`,
        statusCode ?? 500,
        errName.toUpperCase(),
      );
    }

    return {
      messageId: response.data?.id ?? `resend-${message.jobId}`,
      provider: 'resend',
    };
  }
}
