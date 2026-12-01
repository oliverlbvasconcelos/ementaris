import { Inject, Injectable } from '@nestjs/common';
import {
  DEFAULT_APP_VERSION,
  resolveDeploymentMode,
  resolveInstanceMode,
} from '@ementaris/config';
import type { SystemHealth, SystemInfo } from '@ementaris/types';
import { getAiConfig, getFederationConfig } from '../common/runtime-config';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SystemService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async getHealth(): Promise<SystemHealth> {
    const deploymentMode = resolveDeploymentMode(process.env.DEPLOYMENT_MODE);
    const version = process.env.APP_VERSION || DEFAULT_APP_VERSION;

    let dbStatus: 'connected' | 'disconnected' = 'disconnected';
    let latencyMs: number | null = null;

    if (process.env.DATABASE_URL) {
      const start = Date.now();
      try {
        await this.prisma.$queryRaw`SELECT 1`;
        dbStatus = 'connected';
        latencyMs = Date.now() - start;
      } catch {
        dbStatus = 'disconnected';
        latencyMs = null;
      }
    }

    return {
      status: dbStatus === 'connected' ? 'ok' : 'degraded',
      service: 'ementaris-api',
      version,
      deploymentMode,
      database: {
        status: dbStatus,
        latencyMs,
      },
      timestamp: new Date().toISOString(),
    };
  }

  getSystemInfo(): SystemInfo {
    const deploymentMode = resolveDeploymentMode(process.env.DEPLOYMENT_MODE);
    const instanceMode = resolveInstanceMode(
      process.env.INSTANCE_MODE,
      process.env.DEPLOYMENT_MODE,
    );
    const version = process.env.APP_VERSION || DEFAULT_APP_VERSION;
    const federation = getFederationConfig();

    return {
      name: 'Ementaris',
      version,
      deploymentMode,
      instanceMode,
      supportedLocales: ['pt', 'en'],
      phase: 'Open Source Apache 2.0 — Hub Central & Self-Hosted Federado',
      capabilities: {
        cloudHosted: instanceMode === 'hub',
        selfHostedSupported: true,
        commercialLayerEnabled: false,
        aiEnvConfigured: Boolean(getAiConfig().apiKey),
      },
      federation: {
        hubCentralUrl: federation.hubCentralUrl,
        readEnabled: federation.readEnabled,
        publishPublicUnits: federation.publishPublicUnits,
      },
    };
  }
}
