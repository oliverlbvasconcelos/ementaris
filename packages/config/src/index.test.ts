import { describe, expect, it } from 'vitest';
import { resolveDeploymentMode } from './index.js';

describe('resolveDeploymentMode', () => {
  it('returns cloud when explicitly set to cloud', () => {
    expect(resolveDeploymentMode('cloud')).toBe('cloud');
  });

  it('defaults to self-hosted for undefined or unknown values', () => {
    expect(resolveDeploymentMode(undefined)).toBe('self-hosted');
    expect(resolveDeploymentMode('other')).toBe('self-hosted');
  });
});
