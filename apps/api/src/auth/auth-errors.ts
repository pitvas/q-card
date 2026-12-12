import { UnauthorizedException } from '@nestjs/common';
import type { AuthError } from '@q-card/shared';

/** Тела 401 в одном месте: guard и сервис отвечают одинаково. */
export const missingToken = () =>
  new UnauthorizedException({
    code: 'missing_token',
    message: 'Authorization: Bearer <device token> is required',
  } satisfies AuthError);

export const workspaceNotFound = () =>
  new UnauthorizedException({
    code: 'workspace_not_found',
    message: 'The device token is unknown or its workspace was deleted',
  } satisfies AuthError);
