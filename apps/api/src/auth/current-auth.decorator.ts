import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

/** Кто прислал запрос: выставляет DeviceAuthGuard. */
export interface DeviceAuth {
  deviceId: string;
  workspaceId: string;
}

export interface AuthenticatedRequest extends Request {
  auth?: DeviceAuth;
}

export const CurrentAuth = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const auth = context.switchToHttp().getRequest<AuthenticatedRequest>().auth;
  if (!auth) throw new Error('CurrentAuth used on a route without DeviceAuthGuard');
  return auth;
});
