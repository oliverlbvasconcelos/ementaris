import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ProfilesService } from './profiles.service';
import type { MediaStorageService } from './media-storage.service';
import type { PrismaService } from '../prisma/prisma.service';

function createMocks() {
  const prisma = {
    user: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    userProfile: {
      findFirst: vi.fn(),
      upsert: vi.fn(),
    },
    organization: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    organizationMembership: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    editorialEngine: { findMany: vi.fn() },
    studyUnit: { findMany: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  } as unknown as PrismaService;

  const mediaStorage = {
    buildPublicUrl: vi.fn((k?: string | null) => (k ? `/api/v1/media/${k}` : null)),
    generateSafeKey: vi.fn(() => 'avatars/u1/0123456789abcdef0123456789abcdef.png'),
    putObject: vi.fn(),
    deleteObject: vi.fn(),
  } as unknown as MediaStorageService;

  return { prisma, mediaStorage, service: new ProfilesService(prisma, mediaStorage) };
}

describe('ProfilesService (privacy, permissions, and Explore filtering)', () => {
  it('hides private personal profile completely from visitors', async () => {
    const { prisma, service } = createMocks();
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: 'u1',
      username: 'maria-privada',
      fullName: 'Maria Privada',
      email: 'maria@secret.edu.br',
      avatarStorageKey: 'avatars/u1/abc.png',
      collaboratorStatus: 'NONE',
      lattesUrl: 'http://lattes.cnpq.br/123',
      githubUrl: null,
      linkedinUrl: null,
      profile: {
        perspective: 'STUDENT',
        isPublic: false,
        bio: 'Segredo',
        headline: 'Aluna',
        institutionText: 'UFX',
        courseOrArea: 'Computação',
        interests: ['IA'],
        websiteUrl: null,
        showBio: true,
        showInstitution: true,
        showInterests: true,
        showSocialLinks: true,
        showMemberships: true,
        showContributions: true,
        previousSlugs: [],
      },
    } as never);

    const visitorView = await service.getPublicPersonalProfile('maria-privada', null, false);
    expect(visitorView.status).toBe('private');
    expect(visitorView.profile).toBeNull();
    expect(visitorView.isOwnProfile).toBe(false);

    // Owner previewing as visitor also sees private view
    const ownerPreview = await service.getPublicPersonalProfile('maria-privada', 'u1', true);
    expect(ownerPreview.status).toBe('private');
    expect(ownerPreview.profile).toBeNull();
    expect(ownerPreview.isOwnProfile).toBe(true);
  });

  it('returns NotFoundException when profile slug does not exist', async () => {
    const { prisma, service } = createMocks();
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.userProfile.findFirst).mockResolvedValue(null);

    await expect(service.getPublicPersonalProfile('nao-existe', null)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('rejects institutional profile edits from non-admin users', async () => {
    const { prisma, service } = createMocks();
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ isHubAdmin: false } as never);
    vi.mocked(prisma.organizationMembership.findUnique).mockResolvedValue({
      role: 'STUDENT',
      status: 'ACTIVE',
    } as never);

    await expect(
      service.updateInstitutionProfile('u-student', 'org-1', { name: 'Hacked Univ' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('prevents the last active institution admin from leaving', async () => {
    const { prisma, service } = createMocks();
    vi.mocked(prisma.organizationMembership.findUnique).mockResolvedValue({
      id: 'm1',
      role: 'ADMIN',
      status: 'ACTIVE',
    } as never);
    vi.mocked(prisma.organizationMembership.count).mockResolvedValue(1);

    await expect(service.leaveOrganization('u-admin', 'org-1')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('filters Explore queries strictly to public non-demo profiles and institutions', async () => {
    const { prisma, service } = createMocks();
    vi.mocked(prisma.user.findMany).mockResolvedValue([]);
    vi.mocked(prisma.organization.findMany).mockResolvedValue([]);

    await service.exploreProfiles({ q: 'direito', type: 'all' });

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          isDemo: false,
          profile: { is: { isPublic: true } },
        }),
      }),
    );
    expect(prisma.organization.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          isDemo: false,
          isPublic: true,
        }),
      }),
    );
  });
});
