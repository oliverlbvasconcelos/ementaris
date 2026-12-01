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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Perspective } from '@ementaris/types';
import type { Request, Response } from 'express';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard';
import { setSessionCookie } from '../auth/session-cookie.util';
import { CreateDemoSessionDto, SwitchDemoPerspectiveDto } from './demo.dto';
import { DemoService } from './demo.service';

@ApiTags('demo')
@Controller('demo')
export class DemoController {
  constructor(@Inject(DemoService) private readonly demoService: DemoService) {}

  @Post('sessions')
  @ApiOperation({
    summary:
      'Inicia uma sessão de demonstração isolada e persistida no PostgreSQL para avaliadores',
  })
  async createSession(
    @Body() dto: CreateDemoSessionDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = await this.demoService.createSession(dto, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    setSessionCookie(res, session.token, session.expiresAt);
    return session;
  }

  @Get('sessions/current')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retorna detalhes da sessão de demonstração ativa' })
  getCurrent(@Req() req: AuthenticatedRequest) {
    return this.demoService.getCurrentSession(req.auth.user.id);
  }

  @Post('sessions/current/perspective')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Alterna a perspectiva do avaliador (Autodidata, Aluno, Professor, Admin) na sessão demo',
  })
  switchPerspective(
    @Req() req: AuthenticatedRequest,
    @Body() dto: SwitchDemoPerspectiveDto,
  ) {
    return this.demoService.switchPerspective(
      req.auth.user.id,
      dto.perspective as Perspective,
    );
  }

  @Post('sessions/current/reset')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Reinicia os dados da sessão de demonstração atual para o estado inicial',
  })
  resetSession(@Req() req: AuthenticatedRequest) {
    return this.demoService.resetCurrentSession(req.auth.user.id);
  }
}
