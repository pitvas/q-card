import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { WorkspacesService } from '../workspaces/workspaces.service.js';
import { missingToken, workspaceNotFound } from './auth-errors.js';
import type { AuthenticatedRequest } from './current-auth.decorator.js';
import { parseBearer } from './device-token.js';
import { IS_PUBLIC } from './public.decorator.js';

/** Глобальный guard: каждый маршрут, кроме `@Public()`, требует токен устройства (DECISIONS §4). */
@Injectable()
export class DeviceAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly workspaces: WorkspacesService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = parseBearer(request.headers.authorization);
    if (!token) {
      throw missingToken();
    }
    const device = await this.workspaces.findDevice(token);
    if (!device) {
      throw workspaceNotFound();
    }
    await this.workspaces.recordActivity(device);
    request.auth = { deviceId: device.deviceId, workspaceId: device.workspaceId };
    return true;
  }
}
