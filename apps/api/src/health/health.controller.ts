import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import type { HealthResponse } from '@q-card/shared';
import type { Response } from 'express';
import { Public } from '../auth/public.decorator.js';
import { HealthService } from './health.service.js';

@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  /** 200 — всё в порядке; 503 — база недоступна, тело по той же схеме (DECISIONS §8). */
  @Public()
  @Get()
  async getHealth(@Res({ passthrough: true }) response: Response): Promise<HealthResponse> {
    const health = await this.health.check();
    if (health.db !== 'ok') {
      response.status(HttpStatus.SERVICE_UNAVAILABLE);
    }
    return health;
  }
}
