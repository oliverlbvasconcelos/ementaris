import { BadRequestException } from '@nestjs/common';

export function assertSafeHttpUrl(raw: string | null | undefined, fieldName = 'url'): string | null {
  if (!raw || raw.trim().length === 0) {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed.length > 2048) {
    throw new BadRequestException(`${fieldName} exceeds maximum length of 2048 characters`);
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new BadRequestException(`${fieldName} must be a valid http(s) URL`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new BadRequestException(`${fieldName} must use http:// or https:// protocol`);
  }
  return trimmed;
}
