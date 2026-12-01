import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  normalizeSlugCandidate,
  validateExplicitSlug,
  validateOptionalSafeUrl,
} from './slug.util';

describe('slug.util', () => {
  it('normalizes accented names into clean slugs', () => {
    expect(normalizeSlugCandidate('María José da Silva')).toBe('maria-jose-da-silva');
    expect(normalizeSlugCandidate('Dr. João Pedro')).toBe('dr-joao-pedro');
  });

  it('rejects reserved slugs and invalid characters', () => {
    expect(() => validateExplicitSlug('admin')).toThrow(BadRequestException);
    expect(() => validateExplicitSlug('configuracoes')).toThrow(BadRequestException);
    expect(() => validateExplicitSlug('ab')).toThrow(BadRequestException);
    expect(() => validateExplicitSlug('Maria Silva')).toThrow(BadRequestException);
    expect(validateExplicitSlug('maria-silva-2026')).toBe('maria-silva-2026');
  });

  it('validates optional URLs and blocks javascript/data schemes', () => {
    expect(validateOptionalSafeUrl(null, 'Site')).toBeNull();
    expect(validateOptionalSafeUrl('   ', 'Site')).toBeNull();
    expect(validateOptionalSafeUrl('https://ementaris.org', 'Site')).toBe('https://ementaris.org/');
    expect(() => validateOptionalSafeUrl('javascript:alert(1)', 'Site')).toThrow(BadRequestException);
    expect(() => validateOptionalSafeUrl('data:text/html,<h1>x</h1>', 'Site')).toThrow(BadRequestException);
  });
});
