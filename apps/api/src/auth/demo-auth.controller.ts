import {
  Body,
  Controller,
  Get,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import type { Request, Response } from 'express';
import { OptionalAuthGuard, type OptionalAuthRequest } from './auth.guard';
import { DemoAuthService } from './demo-auth.service';
import { clearSessionCookie, setSessionCookie } from './session-cookie.util';

export class EnterDemoDto {
  @IsOptional()
  @IsString()
  personaKey?: string;
}

export class SwitchDemoPersonaDto {
  @IsString()
  personaKey!: string;
}

@ApiTags('auth-demo')
@Controller('auth/demo')
export class DemoAuthController {
  constructor(@Inject(DemoAuthService) private readonly demoAuthService: DemoAuthService) {}

  @Get('personas')
  @ApiOperation({
    summary: 'Lista as 5 personas oficiais do Modo Demonstração com permissões e guia de uso',
  })
  listPersonas() {
    return this.demoAuthService.listPersonas();
  }

  @Post('enter')
  @ApiOperation({
    summary: 'Inicia sessão autenticada no Modo Demonstração na persona solicitada (padrão: demo_autodidata)',
  })
  async enter(
    @Body() dto: EnterDemoDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = await this.demoAuthService.enterDemo(dto.personaKey, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    setSessionCookie(res, session.token, session.expiresAt);
    return session;
  }

  @Post('switch')
  @UseGuards(OptionalAuthGuard)
  @ApiOperation({
    summary: 'Alterna instantaneamente entre as 5 personas de demonstração sem logout manual',
  })
  async switchPersona(
    @Body() dto: SwitchDemoPersonaDto,
    @Req() req: OptionalAuthRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = await this.demoAuthService.switchPersona(
      req.auth?.user.id ?? null,
      req.auth?.sessionId ?? null,
      req.auth?.user.demoPersonaKey ?? null,
      dto.personaKey,
      {
        userAgent: req.headers['user-agent'],
        ipAddress: req.ip,
      },
    );
    setSessionCookie(res, session.token, session.expiresAt);
    return session;
  }

  @Post('exit')
  @UseGuards(OptionalAuthGuard)
  @ApiOperation({
    summary: 'Encerra a sessão de demonstração e retorna instruções limpas para cadastro/login real',
  })
  async exit(
    @Req() req: OptionalAuthRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.demoAuthService.exitDemo(
      req.auth?.user.id ?? null,
      req.auth?.sessionId ?? null,
    );
    clearSessionCookie(res);
    return result;
  }
}
