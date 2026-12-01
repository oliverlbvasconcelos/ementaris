import type { MailAdapter, MailMessage, MailSendResult } from '../mail.types';

export class DisabledMailAdapter implements MailAdapter {
  readonly driver = 'disabled' as const;

  async send(message: MailMessage): Promise<MailSendResult> {
    return {
      messageId: `disabled-${message.jobId}`,
      provider: 'disabled',
      skipped: true,
    };
  }
}
