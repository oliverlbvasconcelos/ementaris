import {
  Body,
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Inject,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  InstanceMailSettingsResponse,
  SendTestMailResponse,
} from '@ementaris/types';
import { AuthGuard, type AuthenticatedRequest } from '../../auth/auth.guard';
import { InstanceAdminGuard } from './instance-admin.guard';
import { UpdateInstanceMailSettingsDto } from './mail.dto';
import { MailSettingsService } from './mail-settings.service';
import { MailService } from './mail.service';
import type { RequestUrlContext } from './mail.types';

const TEST_RATE_WINDOW_MS = 60_000;
const TEST_RATE_MAX = 5;

function toRequestUrlContext(req: AuthenticatedRequest): RequestUrlContext {
  return {
    headers: req.headers,
    protocol: req.protocol,
  };
}

@ApiTags('admin-mail')
@ApiBearerAuth()
@UseGuards(AuthGuard, InstanceAdminGuard)
@Controller('admin/instance/mail-settings')
export class MailAdminController {
  private readonly testBuckets = new Map<string, { count: number; resetAt: number }>();

  constructor(
    @Inject(MailSettingsService) private readonly settingsService: MailSettingsService,
    @Inject(MailService) private readonly mailService: MailService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Retorna configuração ativa de e-mail transacional da instância (segredo mascarado)',
  })
  getSettings(@Req() req: AuthenticatedRequest): Promise<InstanceMailSettingsResponse> {
    return this.settingsService.getPublicSettings(toRequestUrlContext(req));
  }

  @Put()
  @ApiOperation({
    summary: 'Atualiza configuração de e-mail transacional da instância (self-hosted)',
  })
  updateSettings(
    @Req() req: AuthenticatedRequest,
    @Body() dto: UpdateInstanceMailSettingsDto,
  ): Promise<InstanceMailSettingsResponse> {
    return this.settingsService.updateSettings(
      req.auth.user.id,
      dto,
      toRequestUrlContext(req),
    );
  }

  @Post('test')
  @ApiOperation({
    summary: 'Envia e-mail real de diagnóstico para o administrador logado (limite: 5 req/min)',
  })
  async sendTestEmail(@Req() req: AuthenticatedRequest): Promise<SendTestMailResponse> {
    this.enforceTestRateLimit(req.auth.user.id);

    return this.mailService.sendDiagnosticTestEmail({
      to: req.auth.user.email,
      adminName: req.auth.user.fullName,
      locale: req.auth.user.locale,
      requestContext: toRequestUrlContext(req),
    });
  }

  private enforceTestRateLimit(userId: string): void {
    const now = Date.now();
    const current = this.testBuckets.get(userId);
    if (!current || current.resetAt <= now) {
      this.testBuckets.set(userId, { count: 1, resetAt: now + TEST_RATE_WINDOW_MS });
      return;
    }
    current.count += 1;
    if (current.count > TEST_RATE_MAX) {
      const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
      throw new HttpException(
        `Test email rate limit exceeded (5/min). Retry in ${retryAfterSec}s.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}
