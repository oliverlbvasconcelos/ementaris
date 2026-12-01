import { BadRequestException } from '@nestjs/common';

const FORBIDDEN_KEY_PATTERNS = [
  /email/i,
  /password/i,
  /session[_-]?token/i,
  /token[_-]?hash/i,
  /api[_-]?key/i,
  /smtp[_-]?(user|pass)/i,
  /resend[_-]?api/i,
  /invite[_-]?code/i,
  /student[_-]?list/i,
  /enrolled[_-]?students/i,
  /class[_-]?messages/i,
  /private[_-]?ppc/i,
  /encrypted[_-]?secret/i,
];

const FORBIDDEN_VALUE_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'e-mail pessoal', regex: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i },
  { label: 'chave OpenAI (sk-...)', regex: /\bsk-[A-Za-z0-9]{16,}\b/ },
  { label: 'chave Google/Gemini (AIza...)', regex: /\bAIza[0-9A-Za-z_-]{20,}\b/ },
  { label: 'chave Resend (re_...)', regex: /\bre_[A-Za-z0-9]{16,}\b/ },
  { label: 'credencial PostgreSQL', regex: /postgres(?:ql)?:\/\/[^:\s]+:[^@\s]+@/i },
  { label: 'chave privada PEM', regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
];

export interface LgpdScanResult {
  safe: boolean;
  violations: string[];
}

/**
 * Recursively scans any outbound or inbound federation payload to guarantee zero LGPD/secret leakage.
 */
export function scanFederationPayloadForLgpd(payload: unknown, path = 'root'): LgpdScanResult {
  const violations: string[] = [];

  const visit = (node: unknown, currentPath: string) => {
    if (node === null || node === undefined) return;
    if (typeof node === 'string') {
      for (const rule of FORBIDDEN_VALUE_PATTERNS) {
        if (rule.regex.test(node)) {
          violations.push(`LGPD/Segurança: ${rule.label} detectado em "${currentPath}".`);
        }
      }
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((item, idx) => visit(item, `${currentPath}[${idx}]`));
      return;
    }
    if (typeof node === 'object') {
      for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
        for (const keyRx of FORBIDDEN_KEY_PATTERNS) {
          if (keyRx.test(key)) {
            violations.push(`LGPD/Segurança: campo proibido "${key}" em "${currentPath}.${key}".`);
          }
        }
        visit(value, `${currentPath}.${key}`);
      }
    }
  };

  visit(payload, path);
  return {
    safe: violations.length === 0,
    violations,
  };
}

export function assertFederationPayloadLgpdSafe(payload: unknown): void {
  const result = scanFederationPayloadForLgpd(payload);
  if (!result.safe) {
    throw new BadRequestException(
      `Barreira LGPD bloqueou o envio/recebimento federado: ${result.violations[0]}`,
    );
  }
}
