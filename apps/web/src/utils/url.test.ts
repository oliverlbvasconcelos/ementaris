import { describe, expect, it } from 'vitest';
import { sanitizeHttpUrl } from './url';

describe('sanitizeHttpUrl (XSS protection)', () => {
  it('allows http and https URLs', () => {
    expect(sanitizeHttpUrl('https://ementaris.org/docs?a=1')).toBe('https://ementaris.org/docs?a=1');
    expect(sanitizeHttpUrl('http://example.org')).toBe('http://example.org/');
  });

  it('blocks javascript:, data:, vbscript:, and invalid URLs', () => {
    expect(sanitizeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeHttpUrl('  JAVASCRIPT:alert(document.cookie)  ')).toBeNull();
    expect(sanitizeHttpUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizeHttpUrl('vbscript:msgbox(1)')).toBeNull();
    expect(sanitizeHttpUrl('not-a-url')).toBeNull();
    expect(sanitizeHttpUrl('')).toBeNull();
    expect(sanitizeHttpUrl(null)).toBeNull();
  });
});
