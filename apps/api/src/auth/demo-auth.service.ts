import {
  BadRequestException,
  Inject,
  Injectable,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  AuthSessionResponse,
  DemoExitResponse,
  DemoPersonaItem,
  DemoPersonaKey,
  DemoPersonaSummary,
} from '@ementaris/types';
import { generateOpaqueToken, hashPassword, hashToken } from '../common/crypto.util';
import { getSessionTtlMs } from '../common/runtime-config';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';
import {
  DEMO_PERSONA_CATALOG,
  DEMO_PERSONA_KEYS,
  isValidDemoPersonaKey,
  type DemoPersonaBlueprint,
} from './demo-personas.catalog';

function buildMediaUrl(storageKey?: string | null): string | null {
  if (!storageKey) return null;
  const publicBase = process.env.MEDIA_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '');
  if (publicBase) return `${publicBase}/${storageKey}`;
  const apiPrefix = (process.env.API_PREFIX || 'api/v1').replace(/^\/+|\/+$/g, '');
  return `/${apiPrefix}/media/${storageKey}`;
}

@Injectable()
export class DemoAuthService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuthService) private readonly authService: AuthService,
  ) {}

  async listPersonas(): Promise<DemoPersonaItem[]> {
    const dbUsers = await this.prisma.user.findMany({
      where: { demoPersonaKey: { in: DEMO_PERSONA_KEYS } },
      select: {
        demoPersonaKey: true,
        fullName: true,
        email: true,
        avatarStorageKey: true,
        demoPersonaSummary: true,
      },
    });
    const byKey = new Map(dbUsers.map((u) => [u.demoPersonaKey, u]));

    return DEMO_PERSONA_KEYS.map((key) => {
      const bp = DEMO_PERSONA_CATALOG[key];
      const existing = byKey.get(key);
      const summary =
        (existing?.demoPersonaSummary as DemoPersonaSummary | null | undefined) ?? bp.summary;
      return {
        personaKey: key,
        shortLabel: bp.shortLabel,
        fullName: existing?.fullName ?? bp.fullName,
        initials: bp.initials,
        email: existing?.email ?? bp.email,
        avatarUrl: buildMediaUrl(existing?.avatarStorageKey),
        perspective: bp.perspective,
        roleLabel: bp.roleLabel,
        institutionName: bp.institutionName,
        summary,
      };
    });
  }

  async ensurePersonaUser(personaKey: DemoPersonaKey): Promise<string> {
    const bp: DemoPersonaBlueprint = DEMO_PERSONA_CATALOG[personaKey];
    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [{ demoPersonaKey: personaKey }, { email: bp.email }],
      },
      select: { id: true, demoPersonaKey: true },
    });

    if (existing) {
      if (existing.demoPersonaKey !== personaKey) {
        await this.prisma.user.update({
          where: { id: existing.id },
          data: {
            isDemo: true,
            demoPersonaKey: personaKey,
            demoPersonaSummary: bp.summary as unknown as Prisma.InputJsonValue,
          },
        });
      }
      return existing.id;
    }

    // Lazy fallback provisioning if demo:populate hasn't run yet on a fresh instance
    const created = await this.prisma.user.create({
      data: {
        email: bp.email,
        username: bp.username,
        passwordHash: hashPassword(`DemoEmentaris!2026#${personaKey}`),
        fullName: bp.fullName,
        locale: 'pt',
        termsAcceptedAt: new Date(),
        termsVersion: '2026.11',
        emailVerifiedAt: new Date(),
        isDemo: true,
        demoSessionId: null,
        demoPersonaKey: personaKey,
        demoPersonaSummary: bp.summary as unknown as Prisma.InputJsonValue,
        isHubAdmin: bp.isHubAdmin,
        isActive: true,
        cloudPlanActive: true,
        collaboratorStatus: bp.collaboratorStatus,
        collaboratorAreas: bp.collaboratorAreas,
        lattesUrl: bp.lattesUrl,
        githubUrl: bp.githubUrl,
        linkedinUrl: bp.linkedinUrl,
        orcidUrl: bp.orcidUrl,
        profile: {
          create: {
            perspective: bp.perspective,
            interests: bp.interests,
            headline: bp.headline,
            bio: bp.bio,
            institutionText: bp.institutionName,
            courseOrArea: bp.courseOrArea,
            isPublic: true,
            onboardingCompleted: true,
          },
        },
        personalSpace: {
          create: {
            name: 'Espaço Pessoal (Demo)',
          },
        },
      },
      select: { id: true },
    });

    return created.id;
  }

  private async issueSessionForPersona(
    personaKey: DemoPersonaKey,
    meta: { userAgent?: string; ipAddress?: string },
    auditAction: string,
    auditMetadata?: Record<string, unknown>,
  ): Promise<AuthSessionResponse> {
    const userId = await this.ensurePersonaUser(personaKey);
    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + getSessionTtlMs());

    await this.prisma.$transaction(async (tx) => {
      await tx.userSession.create({
        data: {
          userId,
          tokenHash,
          userAgent: meta.userAgent?.slice(0, 255) ?? null,
          ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
          expiresAt,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          action: auditAction,
          targetType: 'User',
          targetId: userId,
          metadata: {
            personaKey,
            ...(auditMetadata ?? {}),
          } as Prisma.InputJsonValue,
        },
      });
    });

    const [user, personas] = await Promise.all([
      this.authService.getMe(userId),
      this.listPersonas(),
    ]);
    const activePersona = personas.find((p) => p.personaKey === personaKey) ?? null;

    return {
      token: rawToken,
      accessToken: rawToken,
      expiresAt: expiresAt.toISOString(),
      user,
      isDemo: true,
      activePersona,
    };
  }

  async enterDemo(
    personaKeyRaw: string | undefined,
    meta: { userAgent?: string; ipAddress?: string },
  ): Promise<AuthSessionResponse> {
    const personaKey: DemoPersonaKey =
      personaKeyRaw && personaKeyRaw.trim().length > 0
        ? isValidDemoPersonaKey(personaKeyRaw.trim())
          ? personaKeyRaw.trim() as DemoPersonaKey
          : (() => {
              throw new BadRequestException(
                `Persona de demonstração inválida: "${personaKeyRaw}". Valores aceitos: ${DEMO_PERSONA_KEYS.join(', ')}.`,
              );
            })()
        : 'demo_estudante';

    return this.issueSessionForPersona(personaKey, meta, 'DEMO_MODE_ENTERED');
  }

  async switchPersona(
    currentUserId: string | null,
    currentSessionId: string | null,
    fromPersonaKey: string | null,
    targetPersonaKeyRaw: string,
    meta: { userAgent?: string; ipAddress?: string },
  ): Promise<AuthSessionResponse> {
    if (!isValidDemoPersonaKey(targetPersonaKeyRaw?.trim())) {
      throw new BadRequestException(
        `Persona de demonstração inválida: "${targetPersonaKeyRaw}". Valores aceitos: ${DEMO_PERSONA_KEYS.join(', ')}.`,
      );
    }
    const targetPersonaKey = targetPersonaKeyRaw.trim() as DemoPersonaKey;

    if (currentSessionId) {
      await this.prisma.userSession
        .update({
          where: { id: currentSessionId },
          data: { revokedAt: new Date() },
        })
        .catch(() => undefined);
    }

    return this.issueSessionForPersona(targetPersonaKey, meta, 'DEMO_PERSONA_SWITCHED', {
      fromUserId: currentUserId,
      fromPersonaKey,
      toPersonaKey: targetPersonaKey,
    });
  }

  async exitDemo(
    currentUserId: string | null,
    currentSessionId: string | null,
  ): Promise<DemoExitResponse> {
    if (currentSessionId) {
      await this.prisma.userSession
        .update({
          where: { id: currentSessionId },
          data: { revokedAt: new Date() },
        })
        .catch(() => undefined);
    }

    if (currentUserId) {
      await this.prisma.auditLog
        .create({
          data: {
            actorUserId: currentUserId,
            action: 'DEMO_MODE_EXITED',
            targetType: 'User',
            targetId: currentUserId,
          },
        })
        .catch(() => undefined);
    }

    return {
      exited: true,
      redirectTo: '/auth/register',
      loginUrl: '/auth/login',
      message:
        'Sessão de demonstração encerrada com segurança. Crie sua conta real gratuita ou faça login.',
    };
  }
}
