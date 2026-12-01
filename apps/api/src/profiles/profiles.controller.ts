import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  AuthGuard,
  OptionalAuthGuard,
  type AuthenticatedRequest,
  type OptionalAuthRequest,
} from '../auth/auth.guard';
import { MAX_IMAGE_BYTES } from './image-validation.util';
import { MediaStorageService } from './media-storage.service';
import {
  UpdateInstitutionProfileDto,
  UpdateMyMembershipDto,
  UpdateMyProfileDto,
} from './profiles.dto';
import { ProfilesService } from './profiles.service';

@ApiTags('profiles')
@Controller()
export class ProfilesController {
  constructor(
    @Inject(ProfilesService) private readonly profilesService: ProfilesService,
    @Inject(MediaStorageService) private readonly mediaStorage: MediaStorageService,
  ) {}

  @Get('profiles/explore')
  @ApiOperation({ summary: 'Explora perfis pessoais e institucionais públicos' })
  exploreProfiles(
    @Query('q') q?: string,
    @Query('type') type?: 'all' | 'people' | 'institutions',
    @Query('area') area?: string,
  ) {
    return this.profilesService.exploreProfiles({ q, type, area });
  }

  @Get('profiles/me')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retorna perfil editável e configurações de visibilidade do usuário autenticado' })
  getMyProfile(@Req() req: AuthenticatedRequest) {
    return this.profilesService.getMyEditableProfile(req.auth.user.id);
  }

  @Patch('profiles/me')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza dados públicos e configurações de privacidade do próprio perfil' })
  updateMyProfile(@Req() req: AuthenticatedRequest, @Body() dto: UpdateMyProfileDto) {
    return this.profilesService.updateMyProfile(req.auth.user.id, dto);
  }

  @Post('profiles/me/avatar')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_IMAGE_BYTES + 1024 * 64 },
    }),
  )
  @ApiOperation({ summary: 'Faz upload ou substitui a foto de perfil pessoal' })
  uploadMyAvatar(
    @Req() req: AuthenticatedRequest,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.profilesService.uploadMyAvatar(req.auth.user.id, file);
  }

  @Delete('profiles/me/avatar')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Remove a foto de perfil pessoal' })
  deleteMyAvatar(@Req() req: AuthenticatedRequest) {
    return this.profilesService.deleteMyAvatar(req.auth.user.id);
  }

  @Patch('profiles/me/memberships/:organizationId')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Configura visibilidade pública/privada e título do próprio vínculo institucional' })
  updateMyMembership(
    @Req() req: AuthenticatedRequest,
    @Param('organizationId') organizationId: string,
    @Body() dto: UpdateMyMembershipDto,
  ) {
    return this.profilesService.updateMyMembership(req.auth.user.id, organizationId, dto);
  }

  @Delete('profiles/me/memberships/:organizationId')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Encerra o próprio vínculo institucional' })
  leaveOrganization(
    @Req() req: AuthenticatedRequest,
    @Param('organizationId') organizationId: string,
  ) {
    return this.profilesService.leaveOrganization(req.auth.user.id, organizationId);
  }

  @Get('profiles/users/:slug')
  @UseGuards(OptionalAuthGuard)
  @ApiOperation({ summary: 'Retorna página pública de um perfil pessoal respeitando privacidade' })
  getPublicPersonalProfile(
    @Param('slug') slug: string,
    @Query('preview') preview: string | undefined,
    @Req() req: OptionalAuthRequest,
  ) {
    return this.profilesService.getPublicPersonalProfile(
      slug,
      req.auth?.user.id ?? null,
      preview === 'visitor',
    );
  }

  @Get('profiles/institutions/:slug')
  @UseGuards(OptionalAuthGuard)
  @ApiOperation({ summary: 'Retorna página pública de um perfil institucional' })
  getPublicInstitutionProfile(@Param('slug') slug: string, @Req() req: OptionalAuthRequest) {
    return this.profilesService.getPublicInstitutionProfile(slug, req.auth?.user.id ?? null);
  }

  @Patch('profiles/institutions/:organizationId')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza o perfil institucional (somente administrador autorizado)' })
  updateInstitutionProfile(
    @Req() req: AuthenticatedRequest,
    @Param('organizationId') organizationId: string,
    @Body() dto: UpdateInstitutionProfileDto,
  ) {
    return this.profilesService.updateInstitutionProfile(req.auth.user.id, organizationId, dto);
  }

  @Post('profiles/institutions/:organizationId/logo')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_IMAGE_BYTES + 1024 * 64 },
    }),
  )
  @ApiOperation({ summary: 'Faz upload ou substitui o logotipo institucional' })
  uploadInstitutionLogo(
    @Req() req: AuthenticatedRequest,
    @Param('organizationId') organizationId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.profilesService.uploadInstitutionLogo(req.auth.user.id, organizationId, file);
  }

  @Delete('profiles/institutions/:organizationId/logo')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Remove o logotipo institucional' })
  deleteInstitutionLogo(
    @Req() req: AuthenticatedRequest,
    @Param('organizationId') organizationId: string,
  ) {
    return this.profilesService.deleteInstitutionLogo(req.auth.user.id, organizationId);
  }

  @Get('media/:folder/:entityId/:filename')
  @ApiOperation({ summary: 'Serve imagens de perfil e logotipo validadas com headers seguros' })
  async serveMedia(
    @Param('folder') folder: string,
    @Param('entityId') entityId: string,
    @Param('filename') filename: string,
    @Res() res: Response,
  ) {
    const key = `${folder}/${entityId}/${filename}`;
    const { buffer, mimeType } = await this.mediaStorage.getObject(key);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(buffer);
  }
}
