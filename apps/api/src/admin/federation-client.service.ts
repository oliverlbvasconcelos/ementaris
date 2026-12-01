import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { DEFAULT_APP_VERSION } from '@ementaris/config';
import { getFederationConfig, isHubInstanceMode, isTestRuntime } from '../common/runtime-config';
import { decryptSecret, encryptSecret } from '../modules/mail/mail-crypto.util';
import { PrismaService } from '../prisma/prisma.service';
import { assertFederationPayloadLgpdSafe } from './federation-lgpd.util';

export interface FederationRuntimeStatus {
  instanceMode: 'hub' | 'self-hosted';
  status: 'CONNECTED' | 'ISOLATED' | 'ERROR' | 'HUB_AUTHORITY';
  syncEnabled: boolean;
  publishPublicUnits: boolean;
  hubCentralApiUrl: string;
  nodeId: string | null;
  hasRegisteredToken: boolean;
  lastSyncAt: string | null;
  lastError: string | null;
}

@Injectable()
export class FederationClientService implements OnModuleInit {
  private readonly logger = new Logger(FederationClientService.name);

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  onModuleInit(): void {
    // Non-blocking boot handshake only in self-hosted runtime (never blocks boot if Hub is offline)
    if (isHubInstanceMode() || isTestRuntime()) return;
    const fed = getFederationConfig();
    if (!fed.readEnabled) return;

    setTimeout(() => {
      void this.syncWithHub().catch((err) => {
        this.logger.warn(
          `Handshake inicial com Hub Central adiado (instância segue operacional normalmente): ${err instanceof Error ? err.message : String(err)}`,
        );
      });
    }, 1500);
  }

  private async ensureSettings() {
    const fed = getFederationConfig();
    return this.prisma.governanceSettings.upsert({
      where: { id: 'singleton' },
      update: {},
      create: {
        id: 'singleton',
        syncEnabled: fed.readEnabled,
        syncHubUrl: fed.hubCentralUrl,
        lgpdAnonymizeUsers: true,
        monthlyTokenLimit: 1_000_000,
        dailyCostLimitUsd: 25.0,
        mracDefaultCriteria: {},
      },
    });
  }

  async getStatus(): Promise<FederationRuntimeStatus> {
    const fed = getFederationConfig();
    if (isHubInstanceMode()) {
      return {
        instanceMode: 'hub',
        status: 'HUB_AUTHORITY',
        syncEnabled: true,
        publishPublicUnits: true,
        hubCentralApiUrl: fed.hubCentralUrl,
        nodeId: 'hub-central',
        hasRegisteredToken: true,
        lastSyncAt: new Date().toISOString(),
        lastError: null,
      };
    }

    const settings = await this.ensureSettings();
    const status = !settings.syncEnabled
      ? 'ISOLATED'
      : settings.lastFederationError
        ? 'ERROR'
        : settings.encryptedFederationToken
          ? 'CONNECTED'
          : 'ERROR';

    return {
      instanceMode: 'self-hosted',
      status,
      syncEnabled: settings.syncEnabled,
      publishPublicUnits: fed.publishPublicUnits,
      hubCentralApiUrl: settings.syncHubUrl || fed.hubCentralUrl,
      nodeId: settings.federationNodeId,
      hasRegisteredToken: Boolean(settings.encryptedFederationToken),
      lastSyncAt: settings.lastFederationSyncAt?.toISOString() ?? null,
      lastError: settings.lastFederationError,
    };
  }

  private resolveHubBase(settingsUrl?: string | null): string {
    const raw = (settingsUrl || getFederationConfig().hubCentralUrl).trim().replace(/\/+$/, '');
    return raw.endsWith('/api/v1') ? raw : `${raw}/api/v1`;
  }

  async ensureHandshake(
    options: { hubBaseUrl?: string; fetchImpl?: typeof fetch; instanceName?: string } = {},
  ): Promise<{ token: string; nodeId: string; hubApiBase: string }> {
    const settings = await this.ensureSettings();
    if (!settings.syncEnabled) {
      throw new Error('Instância em Modo Isolado (Opt-out LGPD) — tráfego externo bloqueado.');
    }

    const hubApiBase = this.resolveHubBase(options.hubBaseUrl ?? settings.syncHubUrl);
    if (settings.encryptedFederationToken && settings.federationNodeId) {
      return {
        token: decryptSecret(settings.encryptedFederationToken),
        nodeId: settings.federationNodeId,
        hubApiBase,
      };
    }

    const nodeId =
      settings.federationNodeId ||
      `node-${createHash('sha256')
        .update(`${process.env.APP_PUBLIC_URL || 'self-hosted'}:${Date.now()}`)
        .digest('hex')
        .slice(0, 12)}`;

    const payload = {
      nodeId,
      name: options.instanceName || process.env.VITE_APP_NAME || 'Instância Ementaris Self-Hosted',
      organizationName: process.env.SUPERADMIN_NAME || 'Instituição Self-Hosted',
      platformVersion: process.env.APP_VERSION || DEFAULT_APP_VERSION,
      baseUrl: process.env.APP_PUBLIC_URL || process.env.APP_WEB_URL || 'self-hosted://local',
    };
    assertFederationPayloadLgpdSafe(payload);

    const fetchImpl = options.fetchImpl ?? fetch;
    const res = await fetchImpl(`${hubApiBase}/federation/nodes/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errText = `Handshake falhou (HTTP ${res.status})`;
      await this.prisma.governanceSettings.update({
        where: { id: 'singleton' },
        data: { lastFederationError: errText },
      });
      throw new Error(errText);
    }

    const body = (await res.json()) as { federationNodeToken: string; nodeId?: string };
    const encrypted = encryptSecret(body.federationNodeToken);
    await this.prisma.governanceSettings.update({
      where: { id: 'singleton' },
      data: {
        federationNodeId: body.nodeId || nodeId,
        encryptedFederationToken: encrypted,
        lastFederationSyncAt: new Date(),
        lastFederationError: null,
      },
    });

    return {
      token: body.federationNodeToken,
      nodeId: body.nodeId || nodeId,
      hubApiBase,
    };
  }

  async syncWithHub(
    options: { hubBaseUrl?: string; fetchImpl?: typeof fetch; instanceName?: string } = {},
  ): Promise<{
    ok: boolean;
    isolated?: boolean;
    pulledUnits: number;
    pulledEngines: number;
    heartbeatOk: boolean;
    error?: string;
  }> {
    const settings = await this.ensureSettings();
    if (!settings.syncEnabled) {
      return {
        ok: true,
        isolated: true,
        pulledUnits: 0,
        pulledEngines: 0,
        heartbeatOk: false,
      };
    }

    const fetchImpl = options.fetchImpl ?? fetch;
    try {
      const { token, hubApiBase } = await this.ensureHandshake(options);
      const sharedUnitsCount = await this.prisma.studyUnit.count({
        where: { status: 'APPROVED_PUBLISHED' },
      });

      const hbPayload = {
        platformVersion: process.env.APP_VERSION || DEFAULT_APP_VERSION,
        sharedUnitsCount,
      };
      assertFederationPayloadLgpdSafe(hbPayload);

      const hbRes = await fetchImpl(`${hubApiBase}/federation/nodes/heartbeat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Federation-Token': token,
        },
        body: JSON.stringify(hbPayload),
      });

      if (!hbRes.ok) {
        const msg = `Heartbeat recusado pelo Hub Central (HTTP ${hbRes.status})`;
        await this.prisma.governanceSettings.update({
          where: { id: 'singleton' },
          data: { lastFederationError: msg },
        });
        return { ok: false, pulledUnits: 0, pulledEngines: 0, heartbeatOk: false, error: msg };
      }

      const [unitsRes, enginesRes] = await Promise.all([
        fetchImpl(`${hubApiBase}/federation/public/study-units?limit=25`, {
          headers: { 'X-Federation-Token': token },
        }),
        fetchImpl(`${hubApiBase}/federation/public/engines`, {
          headers: { 'X-Federation-Token': token },
        }),
      ]);

      let pulledUnits = 0;
      let pulledEngines = 0;

      if (unitsRes.ok) {
        const data = (await unitsRes.json()) as { items?: Array<Record<string, unknown>> };
        pulledUnits = Array.isArray(data.items) ? data.items.length : 0;
      }

      if (enginesRes.ok) {
        const data = (await enginesRes.json()) as {
          communityEngines?: Array<Record<string, unknown>>;
        };
        pulledEngines = Array.isArray(data.communityEngines) ? data.communityEngines.length : 0;
      }

      await this.prisma.governanceSettings.update({
        where: { id: 'singleton' },
        data: {
          lastFederationSyncAt: new Date(),
          lastFederationError: null,
        },
      });

      return {
        ok: true,
        pulledUnits,
        pulledEngines,
        heartbeatOk: true,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro desconhecido na sincronização federada';
      await this.prisma.governanceSettings.update({
        where: { id: 'singleton' },
        data: { lastFederationError: msg },
      });
      return { ok: false, pulledUnits: 0, pulledEngines: 0, heartbeatOk: false, error: msg };
    }
  }

  async publishCuratedUnitToHub(
    unitPayload: {
      title: string;
      subtitle?: string | null;
      summary: string;
      argumentation?: string | null;
      areaSlug: string;
      verifiedFacts: Prisma.JsonValue;
      interpretations?: Prisma.JsonValue;
      uncertainties?: Prisma.JsonValue;
      citedSources: Prisma.JsonValue;
      practicalActivity?: string | null;
      mracScore: number;
      promptVersion?: string | null;
      curatorName?: string | null;
      isPrivate?: boolean;
    },
    options: { hubBaseUrl?: string; fetchImpl?: typeof fetch } = {},
  ): Promise<{ ok: boolean; skipped?: boolean; reason?: string; statusCode?: number }> {
    const settings = await this.ensureSettings();
    const fed = getFederationConfig();
    if (!settings.syncEnabled || !fed.publishPublicUnits) {
      return { ok: true, skipped: true, reason: 'Modo isolado ou publicação federada desativada.' };
    }
    if (unitPayload.isPrivate) {
      return { ok: true, skipped: true, reason: 'Unidade marcada como privada/intranet (LGPD).' };
    }

    const integrityHash = createHash('sha256')
      .update(`${unitPayload.title}:${unitPayload.areaSlug}:${unitPayload.summary}`)
      .digest('hex')
      .slice(0, 32);

    const safePayload = {
      title: unitPayload.title,
      subtitle: unitPayload.subtitle ?? undefined,
      summary: unitPayload.summary,
      argumentation: unitPayload.argumentation ?? undefined,
      areaSlug: unitPayload.areaSlug,
      verifiedFacts: Array.isArray(unitPayload.verifiedFacts) ? unitPayload.verifiedFacts : [],
      interpretations: Array.isArray(unitPayload.interpretations) ? unitPayload.interpretations : [],
      uncertainties: Array.isArray(unitPayload.uncertainties) ? unitPayload.uncertainties : [],
      citedSources: Array.isArray(unitPayload.citedSources) ? unitPayload.citedSources : [],
      practicalActivity: unitPayload.practicalActivity ?? undefined,
      mracScore: unitPayload.mracScore,
      promptVersion: unitPayload.promptVersion ?? undefined,
      curatorName: unitPayload.curatorName ?? undefined,
      integrityHash,
      isPrivate: false,
    };

    // Outbound LGPD barrier — throws if any PII or secret leaked into payload
    assertFederationPayloadLgpdSafe(safePayload);

    const { token, hubApiBase } = await this.ensureHandshake(options);
    const fetchImpl = options.fetchImpl ?? fetch;
    const res = await fetchImpl(`${hubApiBase}/federation/public/study-units`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Federation-Token': token,
      },
      body: JSON.stringify(safePayload),
    });

    return {
      ok: res.ok,
      statusCode: res.status,
      reason: res.ok ? undefined : `Hub Central retornou HTTP ${res.status}`,
    };
  }
}
