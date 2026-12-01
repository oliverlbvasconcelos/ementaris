import { Logger } from '@nestjs/common';
import type { MailAdapter, MailMessage, MailSendResult } from '../mail.types';

export class ConsoleMailAdapter implements MailAdapter {
  readonly driver = 'console' as const;
  private readonly logger = new Logger(ConsoleMailAdapter.name);

  async send(message: MailMessage): Promise<MailSendResult> {
    const linksBlock =
      message.actionUrls && message.actionUrls.length > 0
        ? message.actionUrls.map((url, idx) => `  [${idx + 1}] ${url}`).join('\n')
        : '  (none)';

    const output = [
      '============================================================',
      `[MAIL:CONSOLE] Template: ${message.templateId} | Job: ${message.jobId}`,
      `From:     ${message.from}`,
      `To:       ${message.to}`,
      ...(message.replyTo ? [`Reply-To: ${message.replyTo}`] : []),
      `Subject:  ${message.subject}`,
      'Action Links:',
      linksBlock,
      '------------------------------------------------------------',
      message.text,
      '============================================================',
    ].join('\n');

    this.logger.log(`\n${output}`);

    return {
      messageId: `console-${message.jobId}`,
      provider: 'console',
    };
  }
}
