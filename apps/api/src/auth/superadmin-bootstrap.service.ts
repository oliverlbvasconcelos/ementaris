import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { hashPassword } from '../common/crypto.util';
import { PrismaService } from '../prisma/prisma.service';

export interface SuperadminBootstrapResult {
  action: 'skipped' | 'created' | 'updated';
  email?: string;
  userId?: string;
  passwordSynced?: boolean;
}

@Injectable()
export class SuperadminBootstrapService implements OnModuleInit {
  private readonly logger = new Logger(SuperadminBootstrapService.name);

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.bootstrapFromEnv();
    } catch (error) {
      this.logger.error(
        `Falha ao executar bootstrap do Superadmin: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async bootstrapFromEnv(env: NodeJS.ProcessEnv = process.env): Promise<SuperadminBootstrapResult> {
    const allowedSuperadminEmail =
      env.SUPERADMIN_EMAIL?.trim().toLowerCase() || 'superadmin.ementaris@gmail.com';
    const rawEmail = env.SUPERADMIN_EMAIL?.trim().toLowerCase();
    const rawPassword = env.SUPERADMIN_PASSWORD?.trim();
    const displayName = env.SUPERADMIN_NAME?.trim() || 'Admin Hub Ementaris';
    const syncPassword = env.SUPERADMIN_SYNC_PASSWORD?.trim().toLowerCase() === 'true';

    // Trava estrita: revoga isHubAdmin de qualquer conta real que não seja o SUPERADMIN_EMAIL oficial
    if (env.NODE_ENV !== 'test') {
      const revoked = await this.prisma.user.updateMany({
        where: {
          isDemo: false,
          isHubAdmin: true,
          email: { not: allowedSuperadminEmail },
        },
        data: { isHubAdmin: false },
      });
      if (revoked.count > 0) {
        this.logger.warn(
          `Trava estrita Superadmin: privilégio isHubAdmin revogado de ${revoked.count} conta(s) não autorizada(s) (apenas ${allowedSuperadminEmail} é permitido).`,
        );
      }
    }

    if (!rawEmail || !rawPassword) {
      return { action: 'skipped' };
    }

    const existing = await this.prisma.user.findUnique({
      where: { email: rawEmail },
      include: { profile: true, personalSpace: true },
    });

    if (!existing) {
      const passwordHash = hashPassword(rawPassword);
      const created = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            email: rawEmail,
            passwordHash,
            fullName: displayName,
            locale: 'pt',
            emailVerifiedAt: new Date(),
            isHubAdmin: true,
            isActive: true,
            cloudPlanActive: true,
            collaboratorStatus: 'APPROVED',
            collaboratorAreas: ['direito', 'tecnologia-da-informacao', 'medicina', 'administracao', 'jornalismo'],
            profile: {
              create: {
                perspective: 'HUB_ADMIN',
                interests: [],
                onboardingCompleted: true,
              },
            },
            personalSpace: {
              create: {
                name: 'Espaço Pessoal',
              },
            },
          },
        });

        await tx.auditLog.create({
          data: {
            actorUserId: user.id,
            action: 'SUPERADMIN_BOOTSTRAPPED',
            targetType: 'User',
            targetId: user.id,
            afterSnapshot: {
              email: user.email,
              isHubAdmin: true,
              isActive: true,
              emailVerified: true,
            },
            metadata: { mode: 'created', source: 'env' },
          },
        });

        return user;
      });

      this.logger.log(`Conta Superadmin criada automaticamente via ambiente: ${created.email}`);
      return { action: 'created', email: created.email, userId: created.id, passwordSynced: true };
    }

    const updateData: {
      isHubAdmin: boolean;
      isActive: boolean;
      cloudPlanActive: boolean;
      collaboratorStatus: 'APPROVED';
      collaboratorAreas: string[];
      emailVerifiedAt: Date;
      passwordHash?: string;
    } = {
      isHubAdmin: true,
      isActive: true,
      cloudPlanActive: true,
      collaboratorStatus: 'APPROVED',
      collaboratorAreas: ['direito', 'tecnologia-da-informacao', 'medicina', 'administracao', 'jornalismo'],
      emailVerifiedAt: existing.emailVerifiedAt ?? new Date(),
    };

    if (syncPassword) {
      updateData.passwordHash = hashPassword(rawPassword);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.id },
        data: updateData,
      });

      if (!existing.profile) {
        await tx.userProfile.create({
          data: {
            userId: existing.id,
            perspective: 'HUB_ADMIN',
            interests: [],
            onboardingCompleted: true,
          },
        });
      }

      if (!existing.personalSpace) {
        await tx.personalSpace.create({
          data: {
            userId: existing.id,
            name: 'Espaço Pessoal',
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorUserId: existing.id,
          action: 'SUPERADMIN_BOOTSTRAPPED',
          targetType: 'User',
          targetId: existing.id,
          beforeSnapshot: {
            isHubAdmin: existing.isHubAdmin,
            isActive: existing.isActive,
            emailVerified: Boolean(existing.emailVerifiedAt),
          },
          afterSnapshot: {
            isHubAdmin: true,
            isActive: true,
            emailVerified: true,
            passwordSynced: syncPassword,
          },
          metadata: { mode: 'updated', source: 'env', passwordSynced: syncPassword },
        },
      });
    });

    this.logger.log(
      `Conta Superadmin verificada via ambiente: ${existing.email}${syncPassword ? ' (senha sincronizada)' : ''}`,
    );

    return {
      action: 'updated',
      email: existing.email,
      userId: existing.id,
      passwordSynced: syncPassword,
    };
  }
}
