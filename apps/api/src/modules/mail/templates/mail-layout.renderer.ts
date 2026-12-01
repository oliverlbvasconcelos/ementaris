import type { MailLocale } from '../mail.types';

export interface MailLayoutInput {
  locale: MailLocale;
  instanceName: string;
  platformRootUrl: string;
  preheader: string;
  eyebrow?: string;
  heading: string;
  paragraphs: string[];
  codeBox?: {
    label: string;
    value: string;
  };
  callout?: {
    tone: 'info' | 'warning' | 'success';
    text: string;
  };
  cta?: {
    label: string;
    url: string;
  };
  metaRows?: Array<{ label: string; value: string }>;
  footnote?: string;
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const FONT_SERIF = "Georgia, 'Times New Roman', serif";
const FONT_SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, sans-serif";
const FONT_MONO = "'IBM Plex Mono', Consolas, monospace";

export class MailLayoutRenderer {
  static renderHtml(input: MailLayoutInput): string {
    const isEn = input.locale === 'en';
    const langAttr = isEn ? 'en' : 'pt-BR';
    const safeInstance = escapeHtml(input.instanceName);
    const safeRootUrl = escapeHtml(input.platformRootUrl);
    const safeHeading = escapeHtml(input.heading);
    const safePreheader = escapeHtml(input.preheader);

    const paragraphsHtml = input.paragraphs
      .map(
        (p) =>
          `<p style="margin:0 0 16px 0;font-family:${FONT_SANS};font-size:15px;line-height:1.6;color:#2C2C2C;">${escapeHtml(p)}</p>`,
      )
      .join('');

    const codeBoxHtml = input.codeBox
      ? `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0;">
          <tr>
            <td style="background-color:#FAF9F6;border:1px solid #E5E3DC;border-radius:4px;padding:16px 20px;text-align:center;">
              <div style="font-family:${FONT_SANS};font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:#5A5852;margin-bottom:8px;">
                ${escapeHtml(input.codeBox.label)}
              </div>
              <div style="font-family:${FONT_MONO};font-size:22px;font-weight:700;letter-spacing:0.12em;color:#0B2E59;">
                ${escapeHtml(input.codeBox.value)}
              </div>
            </td>
          </tr>
        </table>`
      : '';

    const metaRowsHtml =
      input.metaRows && input.metaRows.length > 0
        ? `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0;border-top:1px solid #E5E3DC;border-bottom:1px solid #E5E3DC;">
          ${input.metaRows
            .map(
              (row) => `
              <tr>
                <td style="padding:8px 0;font-family:${FONT_SANS};font-size:13px;color:#5A5852;width:42%;vertical-align:top;">
                  ${escapeHtml(row.label)}
                </td>
                <td style="padding:8px 0;font-family:${FONT_MONO};font-size:13px;color:#1A1A1A;vertical-align:top;word-break:break-word;">
                  ${escapeHtml(row.value)}
                </td>
              </tr>`,
            )
            .join('')}
        </table>`
        : '';

    const calloutColors: Record<'info' | 'warning' | 'success', { bg: string; border: string; text: string }> = {
      info: { bg: '#F4F6F9', border: '#0B2E59', text: '#1A1A1A' },
      warning: { bg: '#FDF8F2', border: '#9A5B13', text: '#2C2C2C' },
      success: { bg: '#F3F8F5', border: '#1B5E3F', text: '#1A1A1A' },
    };

    const calloutHtml = input.callout
      ? `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0;">
          <tr>
            <td style="background-color:${calloutColors[input.callout.tone].bg};border-left:3px solid ${calloutColors[input.callout.tone].border};padding:12px 16px;font-family:${FONT_SANS};font-size:14px;line-height:1.55;color:${calloutColors[input.callout.tone].text};">
              ${escapeHtml(input.callout.text)}
            </td>
          </tr>
        </table>`
      : '';

    const fallbackIntro = isEn
      ? 'If the button above does not work, copy and paste the address below into your browser:'
      : 'Se o botão acima não funcionar, copie e cole o endereço abaixo no seu navegador:';

    const ctaHtml = input.cta
      ? `
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 18px 0;">
          <tr>
            <td align="left" bgcolor="#0B2E59" style="border-radius:4px;">
              <a href="${escapeHtml(input.cta.url)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#0B2E59;color:#FFFFFF;font-family:${FONT_SANS};font-size:15px;font-weight:600;line-height:1.2;text-decoration:none;padding:12px 24px;border-radius:4px;">
                ${escapeHtml(input.cta.label)}
              </a>
            </td>
          </tr>
        </table>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px 0;">
          <tr>
            <td style="padding:12px 14px;background-color:#FAF9F6;border:1px solid #E5E3DC;border-radius:4px;">
              <p style="margin:0 0 6px 0;font-family:${FONT_SANS};font-size:12px;line-height:1.5;color:#5A5852;">
                ${escapeHtml(fallbackIntro)}
              </p>
              <p style="margin:0;font-family:${FONT_MONO};font-size:12px;line-height:1.5;color:#0B2E59;word-break:break-all;">
                <a href="${escapeHtml(input.cta.url)}" target="_blank" rel="noopener noreferrer" style="color:#0B2E59;text-decoration:underline;word-break:break-all;">${escapeHtml(input.cta.url)}</a>
              </p>
            </td>
          </tr>
        </table>`
      : '';

    const footnoteHtml = input.footnote
      ? `<p style="margin:12px 0 0 0;font-family:${FONT_SANS};font-size:13px;line-height:1.55;color:#5A5852;">${escapeHtml(input.footnote)}</p>`
      : '';

    const eyebrowHtml = input.eyebrow
      ? `<div style="font-family:${FONT_SANS};font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.08em;color:#0B2E59;margin-bottom:8px;">${escapeHtml(input.eyebrow)}</div>`
      : '';

    const lgpdNote = isEn
      ? 'This transactional message was sent in accordance with the Brazilian General Data Protection Law (LGPD — Law No. 13.709/2018) strictly to fulfill an action or institutional notification requested on this instance.'
      : 'Esta mensagem transacional foi enviada em conformidade com a Lei Geral de Proteção de Dados Pessoais (LGPD — Lei nº 13.709/2018), estritamente para atender a uma ação ou notificação institucional nesta instância.';

    return `<!DOCTYPE html>
<html lang="${langAttr}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeHeading}</title>
</head>
<body style="margin:0;padding:0;background-color:#FAF9F6;color:#2C2C2C;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${safePreheader}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FAF9F6;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:#FFFFFF;border:1px solid #E5E3DC;border-top:3px solid #0B2E59;">
          <tr>
            <td style="padding:24px 32px 16px 32px;border-bottom:1px solid #E5E3DC;">
              <a href="${safeRootUrl}" target="_blank" rel="noopener noreferrer" style="font-family:${FONT_SERIF};font-size:18px;font-weight:700;color:#1A1A1A;text-decoration:none;">
                ${safeInstance}
              </a>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px 24px 32px;">
              ${eyebrowHtml}
              <h1 style="margin:0 0 18px 0;font-family:${FONT_SERIF};font-size:24px;font-weight:700;line-height:1.3;color:#1A1A1A;">
                ${safeHeading}
              </h1>
              ${paragraphsHtml}
              ${codeBoxHtml}
              ${metaRowsHtml}
              ${calloutHtml}
              ${ctaHtml}
              ${footnoteHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px 24px 32px;background-color:#FAF9F6;border-top:1px solid #E5E3DC;">
              <p style="margin:0 0 6px 0;font-family:${FONT_SANS};font-size:12px;line-height:1.5;color:#1A1A1A;font-weight:600;">
                ${safeInstance} · <a href="${safeRootUrl}" target="_blank" rel="noopener noreferrer" style="color:#0B2E59;text-decoration:underline;">${safeRootUrl}</a>
              </p>
              <p style="margin:0;font-family:${FONT_SANS};font-size:11px;line-height:1.55;color:#6E6B64;">
                ${escapeHtml(lgpdNote)}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  }

  static renderText(input: MailLayoutInput): string {
    const isEn = input.locale === 'en';
    const lines: string[] = [];

    lines.push(input.instanceName.toUpperCase());
    lines.push('='.repeat(Math.min(60, Math.max(20, input.instanceName.length))));
    lines.push('');
    lines.push(input.heading);
    lines.push('');

    for (const p of input.paragraphs) {
      lines.push(p);
      lines.push('');
    }

    if (input.codeBox) {
      lines.push(`${input.codeBox.label}: ${input.codeBox.value}`);
      lines.push('');
    }

    if (input.metaRows && input.metaRows.length > 0) {
      for (const row of input.metaRows) {
        lines.push(`- ${row.label}: ${row.value}`);
      }
      lines.push('');
    }

    if (input.callout) {
      lines.push(`[!] ${input.callout.text}`);
      lines.push('');
    }

    if (input.cta) {
      lines.push(`${input.cta.label}:`);
      lines.push(input.cta.url);
      lines.push('');
    }

    if (input.footnote) {
      lines.push(input.footnote);
      lines.push('');
    }

    lines.push('---');
    lines.push(`${input.instanceName} (${input.platformRootUrl})`);
    lines.push(
      isEn
        ? 'Sent in compliance with LGPD (Brazilian Law No. 13.709/2018).'
        : 'Enviado em conformidade com a LGPD (Lei nº 13.709/2018).',
    );

    return lines.join('\n');
  }
}
