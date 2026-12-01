import type { DeploymentMode } from '@ementaris/types';

export const DEFAULT_APP_VERSION = '0.1.0';
export const DEFAULT_API_PREFIX = 'api/v1';
export const DEFAULT_HUB_PUBLIC_URL = 'https://ementaris.vercel.app';
export const DEFAULT_HUB_CENTRAL_API_URL = 'https://p7shbjmwkuwnmxwnwo8rlc4l.187.41.100.7.sslip.io';

export type InstanceMode = 'hub' | 'self-hosted';

export function resolveDeploymentMode(raw?: string): DeploymentMode {
  if (raw === 'cloud' || raw === 'hub') {
    return 'cloud';
  }
  return 'self-hosted';
}

export function resolveInstanceMode(
  instanceModeRaw?: string,
  deploymentModeRaw?: string,
): InstanceMode {
  const normalized = (instanceModeRaw || '').trim().toLowerCase();
  if (normalized === 'hub' || normalized === 'cloud') return 'hub';
  if (normalized === 'self-hosted') return 'self-hosted';
  return resolveDeploymentMode(deploymentModeRaw) === 'cloud' ? 'hub' : 'self-hosted';
}
