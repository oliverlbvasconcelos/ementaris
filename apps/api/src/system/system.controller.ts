import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { SystemHealth, SystemInfo } from '@ementaris/types';
import { SystemService } from './system.service';

@ApiTags('system')
@Controller()
export class SystemController {
  constructor(@Inject(SystemService) private readonly systemService: SystemService) {}

  @Get('health')
  @ApiOperation({ summary: 'Verifica saúde da API e conectividade com o PostgreSQL' })
  @ApiResponse({ status: 200, description: 'Estado operacional da API e do banco.' })
  async getHealth(): Promise<SystemHealth> {
    return this.systemService.getHealth();
  }

  @Get('system/info')
  @ApiOperation({ summary: 'Retorna metadados públicos da instância (Cloud ou Self-Hosted)' })
  @ApiResponse({ status: 200, description: 'Metadados operacionais sem dados sensíveis.' })
  getInfo(): SystemInfo {
    return this.systemService.getSystemInfo();
  }
}
