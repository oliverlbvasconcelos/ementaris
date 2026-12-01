import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { SystemService } from './system.service';
import type { PrismaService } from '../prisma/prisma.service';

describe('SystemService', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('reports ok when database query succeeds', async () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/ementaris';
    process.env.DEPLOYMENT_MODE = 'cloud';

    const mockPrisma = {
      $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    } as unknown as PrismaService;

    const service = new SystemService(mockPrisma);
    const health = await service.getHealth();

    expect(health.status).toBe('ok');
    expect(health.deploymentMode).toBe('cloud');
    expect(health.database.status).toBe('connected');
    expect(typeof health.database.latencyMs).toBe('number');
  });

  it('reports degraded when database query fails', async () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/ementaris';
    process.env.DEPLOYMENT_MODE = 'self-hosted';

    const mockPrisma = {
      $queryRaw: vi.fn().mockRejectedValue(new Error('connection refused')),
    } as unknown as PrismaService;

    const service = new SystemService(mockPrisma);
    const health = await service.getHealth();

    expect(health.status).toBe('degraded');
    expect(health.deploymentMode).toBe('self-hosted');
    expect(health.database.status).toBe('disconnected');
    expect(health.database.latencyMs).toBeNull();
  });

  it('returns public system info with commercialLayerEnabled fixed to false', () => {
    process.env.DEPLOYMENT_MODE = 'cloud';
    const mockPrisma = {} as PrismaService;
    const service = new SystemService(mockPrisma);

    const info = service.getSystemInfo();
    expect(info.name).toBe('Ementaris');
    expect(info.capabilities.cloudHosted).toBe(true);
    expect(info.capabilities.selfHostedSupported).toBe(true);
    expect(info.capabilities.commercialLayerEnabled).toBe(false);
  });
});
