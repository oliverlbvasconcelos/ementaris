import { describe, expect, it } from 'vitest';
import { getDictionary } from './index.js';

describe('i18n dictionaries', () => {
  it('returns Portuguese and English dictionaries with matching structure', () => {
    const pt = getDictionary('pt');
    const en = getDictionary('en');

    expect(pt.brand.name).toBe('Ementaris');
    expect(en.brand.name).toBe('Ementaris');
    expect(pt.hybrid.cards).toHaveLength(3);
    expect(en.hybrid.cards).toHaveLength(3);
    expect(pt.profiles.items).toHaveLength(6);
    expect(en.profiles.items).toHaveLength(6);
  });
});
