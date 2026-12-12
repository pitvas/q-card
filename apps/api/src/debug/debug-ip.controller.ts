import { Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Public } from '../auth/public.decorator.js';

/**
 * ВРЕМЕННО (DECISIONS §8, M4): проверка `trust proxy` на настоящем Render до включения лимитов по IP.
 * Отдаёт запросившему только его собственные адрес и заголовки. Удаляется в конце M4.
 */
@Controller('debug')
export class DebugIpController {
  @Public()
  @Get('ip')
  ip(@Req() request: Request): {
    ip: string | null;
    forwardedFor: string | null;
    cfConnectingIp: string | null;
  } {
    return {
      ip: request.ip ?? null,
      forwardedFor: header(request, 'x-forwarded-for'),
      cfConnectingIp: header(request, 'cf-connecting-ip'),
    };
  }
}

function header(request: Request, name: string): string | null {
  const value = request.headers[name];
  return Array.isArray(value) ? value.join(', ') : (value ?? null);
}
