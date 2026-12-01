import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type {
  AuthSessionResponse,
  AuthUserSummary,
  DemoPersonaKey,
  DemoPersonaSummary,
  Locale,
  Perspective,
  SessionInfo,
} from '@ementaris/types';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from '../common/crypto.util';
import {
  getResetTokenTtlMs,
  getSessionTtlMs,
  getVerificationTokenTtlMs,
  shouldExposeDevTokens,
} from '../common/runtime-config';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../modules/mail/mail.service';
import type { RequestUrlContext } from '../modules/mail/mail.types';
import { normalizeSlugCandidate } from '../profiles/slug.util';
import type {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  UpdatePerspectiveDto,
  UpdatePreferencesDto,
  VerifyEmailDto,
} from './auth.dto';

const CURRENT_TERMS_VERSION = '2026.11';

function buildMediaUrl(storageKey?: string | null): string | null {
  if (!storageKey) return null;
  const publicBase = process.env.MEDIA_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '');
  if (publicBase) return `${publicBase}/${storageKey}`;
  const apiPrefix = (process.env.API_PREFIX || 'api/v1').replace(/^\/+|\/+$/g, '');
  return `/${apiPrefix}/media/${storageKey}`;
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(MailService) private readonly mailService: MailService,
  ) {}

  async register(
    dto: RegisterDto,
    meta: { userAgent?: string; ipAddress?: string; requestContext?: RequestUrlContext },
  ): Promise<AuthSessionResponse> {
    const email = dto.email.trim().toLowerCase();
    const locale: Locale = dto.locale === 'en' ? 'en' : 'pt';
    if (dto.acceptedTerms !== true) {
      throw new BadRequestException(
        locale === 'en'
          ? 'You must accept the Terms of Use, Privacy Policy, and Cookie Policy to create an account.'
          : 'É obrigatório aceitar os Termos de Uso, a Política de Privacidade e a Política de Cookies para criar sua conta.',
      );
    }

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException(
        locale === 'en'
          ? 'Email is already registered'
          : 'Este e-mail já está cadastrado. Faça login ou recupere sua senha.',
      );
    }

    const mailDisabled = await this.mailService.isMailDisabled();
    const passwordHash = hashPassword(dto.password);
    const verificationToken = generateOpaqueToken(24);
    const verificationTokenHash = mailDisabled ? null : hashToken(verificationToken);
    const verificationTtlMs = getVerificationTokenTtlMs();
    const verificationExpiresAt = mailDisabled ? null : new Date(Date.now() + verificationTtlMs);

    const sessionToken = generateOpaqueToken(32);
    const sessionTokenHash = hashToken(sessionToken);
    const sessionExpiresAt = new Date(Date.now() + getSessionTtlMs());
    const username = await this.generateUniqueUsername(dto.fullName.trim());

    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          username,
          passwordHash,
          fullName: dto.fullName.trim(),
          locale,
          termsAcceptedAt: new Date(),
          termsVersion: CURRENT_TERMS_VERSION,
          emailVerifiedAt: mailDisabled ? new Date() : null,
          verificationTokenHash,
          verificationExpiresAt,
          profile: {
            create: {
              perspective: 'SELF_LEARNER',
              interests: [],
              isPublic: true,
              onboardingCompleted: false,
            },
          },
          personalSpace: {
            create: {
              name: locale === 'en' ? 'Personal Space' : 'Espaço Pessoal',
            },
          },
        },
        include: {
          profile: true,
          personalSpace: true,
        },
      });

      await tx.userSession.create({
        data: {
          userId: user.id,
          tokenHash: sessionTokenHash,
          userAgent: meta.userAgent?.slice(0, 255) ?? null,
          ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
          expiresAt: sessionExpiresAt,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          action: 'USER_REGISTERED',
          targetType: 'User',
          targetId: user.id,
          metadata: { locale, mailDisabled },
        },
      });

      return user;
    });

    if (!mailDisabled && !created.isDemo) {
      await this.mailService.sendVerifyEmail({
        to: created.email,
        userName: created.fullName,
        token: verificationToken,
        locale: created.locale,
        expiresInHours: Math.max(1, Math.round(verificationTtlMs / 3_600_000)),
        context: {
          isDemo: created.isDemo,
          demoSessionId: created.demoSessionId,
          requestContext: meta.requestContext,
        },
      });
    }

    return {
      token: sessionToken,
      expiresAt: sessionExpiresAt.toISOString(),
      user: this.toUserSummary(created),
      ...(!mailDisabled && shouldExposeDevTokens()
        ? { devVerificationToken: verificationToken }
        : {}),
    };
  }

  async login(
    dto: LoginDto,
    meta: { userAgent?: string; ipAddress?: string },
  ): Promise<AuthSessionResponse> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { profile: true, personalSpace: true },
    });

    if (!user || !verifyPassword(dto.password, user.passwordHash)) {
      throw new UnauthorizedException('E-mail ou senha inválidos.');
    }

    if (!user.isActive) {
      throw new ForbiddenException(
        'Esta conta foi suspensa pela administração da instância. Contate o suporte.',
      );
    }

    if (user.isHubAdmin && user.collaboratorStatus !== 'APPROVED') {
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          collaboratorStatus: 'APPROVED',
          collaboratorAreas: ['direito', 'tecnologia-da-informacao', 'medicina', 'administracao', 'jornalismo'],
        },
      });
      user.collaboratorStatus = 'APPROVED';
      user.collaboratorAreas = ['direito', 'tecnologia-da-informacao', 'medicina', 'administracao', 'jornalismo'];
    }

    const sessionToken = generateOpaqueToken(32);
    const sessionTokenHash = hashToken(sessionToken);
    const sessionExpiresAt = new Date(Date.now() + getSessionTtlMs());

    await this.prisma.userSession.create({
      data: {
        userId: user.id,
        tokenHash: sessionTokenHash,
        userAgent: meta.userAgent?.slice(0, 255) ?? null,
        ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
        expiresAt: sessionExpiresAt,
      },
    });

    return {
      token: sessionToken,
      expiresAt: sessionExpiresAt.toISOString(),
      user: this.toUserSummary(user),
    };
  }

  async verifyEmail(dto: VerifyEmailDto): Promise<{ verified: boolean }> {
    const tokenHash = hashToken(dto.token.trim());
    const user = await this.prisma.user.findFirst({
      where: {
        verificationTokenHash: tokenHash,
        verificationExpiresAt: { gt: new Date() },
      },
    });

    if (!user) {
      throw new BadRequestException('Token de verificação inválido ou expirado.');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerifiedAt: new Date(),
        verificationTokenHash: null,
        verificationExpiresAt: null,
      },
    });

    return { verified: true };
  }

  async forgotPassword(
    dto: ForgotPasswordDto,
    meta?: { ipAddress?: string; requestContext?: RequestUrlContext },
  ): Promise<{ accepted: boolean; devResetToken?: string }> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user) {
      return { accepted: true };
    }

    const resetToken = generateOpaqueToken(24);
    const resetTokenHash = hashToken(resetToken);
    const resetTtlMs = getResetTokenTtlMs();
    const resetExpiresAt = new Date(Date.now() + resetTtlMs);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { resetTokenHash, resetExpiresAt },
    });

    await this.mailService.sendResetPassword({
      to: user.email,
      userName: user.fullName,
      token: resetToken,
      locale: user.locale,
      expiresInMinutes: Math.max(5, Math.round(resetTtlMs / 60_000)),
      requestedAt: new Date(),
      requestIp: meta?.ipAddress ?? null,
      context: {
        isDemo: user.isDemo,
        demoSessionId: user.demoSessionId,
        requestContext: meta?.requestContext,
      },
    });

    return {
      accepted: true,
      ...(shouldExposeDevTokens() ? { devResetToken: resetToken } : {}),
    };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ reset: boolean }> {
    const tokenHash = hashToken(dto.token.trim());
    const user = await this.prisma.user.findFirst({
      where: {
        resetTokenHash: tokenHash,
        resetExpiresAt: { gt: new Date() },
      },
    });

    if (!user) {
      throw new BadRequestException('Token de redefinição de senha inválido ou expirado.');
    }

    if (user.isDemo) {
      throw new ForbiddenException(
        'Não é permitido alterar a senha de contas do Modo Demonstração. Crie uma conta real gratuita para gerenciar suas credenciais.',
      );
    }

    const newHash = hashPassword(dto.newPassword);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash: newHash,
          resetTokenHash: null,
          resetExpiresAt: null,
        },
      });

      await tx.userSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          action: 'USER_PASSWORD_RESET',
          targetType: 'User',
          targetId: user.id,
        },
      });
    });

    return { reset: true };
  }

  async changePassword(
    userId: string,
    currentSessionId: string,
    dto: ChangePasswordDto,
  ): Promise<{ changed: boolean }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    if (user.isDemo) {
      throw new ForbiddenException(
        'Alteração de senha ou e-mail não é permitida no Modo Demonstração. Saia do Modo Demonstração e crie uma conta real gratuita.',
      );
    }

    if (!verifyPassword(dto.currentPassword, user.passwordHash)) {
      throw new BadRequestException('A senha atual informada está incorreta.');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('A nova senha deve ser diferente da senha atual.');
    }

    const newHash = hashPassword(dto.newPassword);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash: newHash },
      });

      await tx.userSession.updateMany({
        where: {
          userId,
          id: { not: currentSessionId },
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          action: 'USER_PASSWORD_CHANGED',
          targetType: 'User',
          targetId: userId,
        },
      });
    });

    return { changed: true };
  }

  private async generateUniqueUsername(fullName: string): Promise<string> {
    const base = normalizeSlugCandidate(fullName, 'usuario');
    let candidate = base;
    let suffix = 2;
    while (suffix < 1000) {
      const existing = await this.prisma.user.findUnique({
        where: { username: candidate },
        select: { id: true },
      });
      if (!existing) return candidate;
      candidate = `${base.slice(0, 34)}-${suffix}`;
      suffix++;
    }
    return `${base.slice(0, 28)}-${Date.now().toString(36).slice(-6)}`;
  }

  async logout(sessionId: string): Promise<{ loggedOut: boolean }> {
    await this.prisma.userSession.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });
    return { loggedOut: true };
  }

  async listSessions(userId: string, currentSessionId: string): Promise<SessionInfo[]> {
    const sessions = await this.prisma.userSession.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });

    return sessions.map((s) => ({
      id: s.id,
      userAgent: s.userAgent,
      ipAddress: s.ipAddress,
      expiresAt: s.expiresAt.toISOString(),
      revokedAt: s.revokedAt ? s.revokedAt.toISOString() : null,
      createdAt: s.createdAt.toISOString(),
      isCurrent: s.id === currentSessionId,
    }));
  }

  async revokeSession(userId: string, sessionId: string): Promise<{ revoked: boolean }> {
    const session = await this.prisma.userSession.findFirst({
      where: { id: sessionId, userId },
    });

    if (!session) {
      throw new NotFoundException('Session not found');
    }

    await this.prisma.userSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });

    return { revoked: true };
  }

  async getMe(userId: string): Promise<AuthUserSummary> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true, personalSpace: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return this.toUserSummary(user);
  }

  async updatePerspective(userId: string, dto: UpdatePerspectiveDto): Promise<AuthUserSummary> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });

    let institutionText: string | undefined;
    let courseOrArea: string | undefined;

    if (dto.universityId) {
      const org = await this.prisma.organization.findUnique({
        where: { id: dto.universityId },
        select: { id: true, name: true },
      });
      if (org) {
        institutionText = org.name;
        if (dto.perspective === 'ADMIN' && user) {
          const existingAdmin = await this.prisma.organizationMembership.findFirst({
            where: { organizationId: org.id, role: 'ADMIN', status: 'ACTIVE' },
          });
          const isFirstAdmin = !existingAdmin;
          const status = isFirstAdmin ? 'APPROVED' : 'PENDING';

          await this.prisma.universityClaimRequest.create({
            data: {
              userId,
              organizationId: org.id,
              institutionalEmail: user.email.toLowerCase(),
              requestedRole: 'ADMIN',
              documentationNote: 'Administrador institucional cadastrado via Onboarding.',
              status,
              reviewedAt: isFirstAdmin ? new Date() : null,
              reviewNotes: isFirstAdmin
                ? 'Primeiro administrador institucional autoconcedido para IES oficial e-MEC.'
                : null,
            },
          });

          if (isFirstAdmin) {
            await this.prisma.organizationMembership.upsert({
              where: { organizationId_userId: { organizationId: org.id, userId } },
              create: {
                organizationId: org.id,
                userId,
                role: 'ADMIN',
                status: 'ACTIVE',
              },
              update: {
                role: 'ADMIN',
                status: 'ACTIVE',
              },
            });
          }
        }
      }
    }

    if (dto.courseId) {
      const course = await this.prisma.academicProgram.findUnique({
        where: { id: dto.courseId },
        select: { name: true },
      });
      if (course) {
        courseOrArea = course.name;
      }
    }

    await this.prisma.userProfile.upsert({
      where: { userId },
      update: {
        perspective: dto.perspective,
        ...(dto.interests !== undefined ? { interests: dto.interests } : {}),
        ...(institutionText ? { institutionText } : {}),
        ...(courseOrArea ? { courseOrArea } : {}),
        ...(dto.onboardingCompleted !== undefined
          ? { onboardingCompleted: dto.onboardingCompleted }
          : {}),
      },
      create: {
        userId,
        perspective: dto.perspective,
        interests: dto.interests ?? [],
        institutionText: institutionText ?? null,
        courseOrArea: courseOrArea ?? null,
        onboardingCompleted: dto.onboardingCompleted ?? false,
      },
    });

    return this.getMe(userId);
  }

  async updatePreferences(userId: string, dto: UpdatePreferencesDto): Promise<AuthUserSummary> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { locale: dto.locale },
    });

    await this.prisma.auditLog.create({
      data: {
        actorUserId: userId,
        action: 'auth.preferences.updated',
        targetType: 'User',
        targetId: userId,
        metadata: { locale: dto.locale },
      },
    });

    return this.getMe(userId);
  }

  private toUserSummary(user: {
    id: string;
    email: string;
    username?: string | null;
    fullName: string;
    locale: string;
    avatarStorageKey?: string | null;
    termsAcceptedAt?: Date | null;
    isDemo?: boolean;
    demoSessionId?: string | null;
    demoPersonaKey?: string | null;
    demoPersonaSummary?: unknown;
    isHubAdmin?: boolean;
    cloudPlanActive?: boolean;
    collaboratorStatus?: string;
    collaboratorAreas?: string[];
    lattesUrl?: string | null;
    githubUrl?: string | null;
    linkedinUrl?: string | null;
    emailVerifiedAt: Date | null;
    profile: {
      perspective: string;
      interests: string[];
      onboardingCompleted: boolean;
    } | null;
    personalSpace: { id: string } | null;
  }): AuthUserSummary {
    return {
      id: user.id,
      email: user.email,
      username: user.username ?? null,
      fullName: user.fullName,
      locale: user.locale === 'en' ? 'en' : 'pt',
      emailVerified: user.emailVerifiedAt !== null,
      avatarUrl: buildMediaUrl(user.avatarStorageKey),
      termsAcceptedAt: user.termsAcceptedAt ? user.termsAcceptedAt.toISOString() : null,
      perspective: (user.profile?.perspective as Perspective) ?? 'SELF_LEARNER',
      interests: user.profile?.interests ?? [],
      onboardingCompleted: user.profile?.onboardingCompleted ?? false,
      personalSpaceId: user.personalSpace?.id ?? null,
      isDemo: user.isDemo ?? false,
      demoSessionId: user.demoSessionId ?? null,
      demoPersonaKey: (user.demoPersonaKey as DemoPersonaKey | null | undefined) ?? null,
      demoPersonaSummary: (user.demoPersonaSummary as DemoPersonaSummary | null | undefined) ?? null,
      isHubAdmin: user.isHubAdmin ?? false,
      cloudPlanActive: user.cloudPlanActive ?? false,
      collaboratorStatus: user.isHubAdmin ? 'APPROVED' : ((user.collaboratorStatus as AuthUserSummary['collaboratorStatus']) ?? 'NONE'),
      collaboratorAreas: user.isHubAdmin && (!user.collaboratorAreas || user.collaboratorAreas.length === 0)
        ? ['direito', 'tecnologia-da-informacao', 'medicina', 'administracao', 'jornalismo']
        : (user.collaboratorAreas ?? []),
      lattesUrl: user.lattesUrl ?? null,
      githubUrl: user.githubUrl ?? null,
      linkedinUrl: user.linkedinUrl ?? null,
    };
  }
}
