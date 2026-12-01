import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  UpdatePerspectiveDto,
  UpdatePreferencesDto,
  VerifyEmailDto,
} from './auth.dto';
import { AuthGuard, type AuthenticatedRequest } from './auth.guard';
import { AuthService } from './auth.service';
import { DemoRestrictionGuard } from './demo-restriction.guard';
import { clearSessionCookie, setSessionCookie } from './session-cookie.util';

@ApiTags('auth')
@Controller()
export class AuthController {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  @Post('auth/register')
  @ApiOperation({ summary: 'Cria conta, perfil e espaço pessoal automático' })
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = await this.authService.register(dto, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
      requestContext: { headers: req.headers, protocol: req.protocol },
    });
    setSessionCookie(res, session.token, session.expiresAt);
    return session;
  }

  @Post('auth/login')
  @ApiOperation({ summary: 'Autentica usuário e cria sessão revogável' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = await this.authService.login(dto, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    setSessionCookie(res, session.token, session.expiresAt);
    return session;
  }

  @Post('auth/verify-email')
  @ApiOperation({ summary: 'Confirma verificação de e-mail por token' })
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto);
  }

  @Post('auth/forgot-password')
  @ApiOperation({ summary: 'Solicita recuperação de senha' })
  forgotPassword(@Body() dto: ForgotPasswordDto, @Req() req: Request) {
    return this.authService.forgotPassword(dto, {
      ipAddress: req.ip,
      requestContext: { headers: req.headers, protocol: req.protocol },
    });
  }

  @Post('auth/reset-password')
  @ApiOperation({ summary: 'Redefine senha e revoga sessões anteriores' })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Post('auth/change-password')
  @UseGuards(AuthGuard, DemoRestrictionGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Altera a senha do usuário autenticado mediante senha atual' })
  changePassword(@Req() req: AuthenticatedRequest, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(req.auth.user.id, req.auth.sessionId, dto);
  }

  @Post('auth/logout')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Encerra e revoga a sessão atual' })
  async logout(
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.logout(req.auth.sessionId);
    clearSessionCookie(res);
    return result;
  }

  @Get('auth/sessions')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lista sessões ativas e revogadas do usuário' })
  listSessions(@Req() req: AuthenticatedRequest) {
    return this.authService.listSessions(req.auth.user.id, req.auth.sessionId);
  }

  @Delete('auth/sessions/:sessionId')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoga uma sessão específica do próprio usuário' })
  revokeSession(@Req() req: AuthenticatedRequest, @Param('sessionId') sessionId: string) {
    return this.authService.revokeSession(req.auth.user.id, sessionId);
  }

  @Get('me')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retorna identidade, perfil e espaço pessoal do usuário autenticado' })
  getMe(@Req() req: AuthenticatedRequest) {
    return this.authService.getMe(req.auth.user.id);
  }

  @Patch('me/perspective')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Atualiza perspectiva de uso no onboarding (nunca concede privilégios)',
  })
  updatePerspective(@Req() req: AuthenticatedRequest, @Body() dto: UpdatePerspectiveDto) {
    return this.authService.updatePerspective(req.auth.user.id, dto);
  }

  @Patch('me/preferences')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Atualiza preferências de idioma (PT/EN) do usuário autenticado',
  })
  updatePreferences(@Req() req: AuthenticatedRequest, @Body() dto: UpdatePreferencesDto) {
    return this.authService.updatePreferences(req.auth.user.id, dto);
  }
}
