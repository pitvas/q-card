import { Controller, Get } from '@nestjs/common';
import type { HealthResponse } from '@q-card/shared';

@Controller('health')
export class HealthController {
  @Get()
  getHealth(): HealthResponse {
    return { status: 'ok', version: process.env.APP_VERSION || 'dev' };
  }
}
