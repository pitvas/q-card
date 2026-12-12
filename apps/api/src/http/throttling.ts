import { Injectable, SetMetadata, type ExecutionContext } from '@nestjs/common';
import {
  ThrottlerException,
  ThrottlerGuard,
  type ThrottlerLimitDetail,
  type ThrottlerModuleOptions,
  type ThrottlerOptions,
} from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { hashDeviceToken, parseBearer } from '../auth/device-token.js';
import { clientKey } from './client-key.js';

const GUEST_CREATION = 'q-card:guestCreation';

/** Маршрут создания гостя: на нём дополнительно действует лимит `guest` (10 в час с IP). */
export const GuestCreationLimit = () => SetMetadata(GUEST_CREATION, true);

const asRequest = (request: Record<string, unknown>) => request as unknown as Request;
const bearerOf = (request: Record<string, unknown>) =>
  parseBearer(asRequest(request).headers.authorization);
const byIp = (request: Record<string, unknown>) => clientKey(asRequest(request).ip);

/** Лимиты публичного демо (DECISIONS §8). Хранилище in-memory: один инстанс Render. */
export const THROTTLERS: ThrottlerOptions[] = [
  // Потолок с IP на все запросы. Лимит устройства ниже считается по токену до проверки в базе,
  // поэтому без потолка случайные токены и запросы без токена ничем не ограничены.
  { name: 'ip', ttl: 60_000, limit: 300, getTracker: byIp },
  {
    name: 'device',
    ttl: 60_000,
    limit: 120,
    skipIf: (context: ExecutionContext) =>
      bearerOf(context.switchToHttp().getRequest<Record<string, unknown>>()) === null,
    getTracker: (request: Record<string, unknown>) =>
      `device:${hashDeviceToken(bearerOf(request)!)}`,
  },
  {
    name: 'guest',
    ttl: 3_600_000,
    limit: 10,
    skipIf: (context: ExecutionContext) =>
      Reflect.getMetadata(GUEST_CREATION, context.getHandler()) !== true,
    // Только IP: заголовок Authorization на этом маршруте клиент выбирает сам.
    getTracker: byIp,
  },
];

/**
 * Счётчик на устройство и на IP общий для всех маршрутов (DECISIONS §8), а не на маршрут:
 * по умолчанию throttler добавляет в ключ контроллер и обработчик.
 */
export const THROTTLER_CONFIG: ThrottlerModuleOptions = {
  throttlers: THROTTLERS,
  // Свой обычный `Retry-After` ставит guard ниже; `X-RateLimit-*` и `Retry-After-<имя>` не нужны.
  setHeaders: false,
  generateKey: (_context, tracker, throttlerName) => `${throttlerName}:${tracker}`,
};

@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  /** Throttler ставит `Retry-After-<имя>`; клиенту обещан обычный `Retry-After` (DECISIONS §8). */
  protected override async throwThrottlingException(
    context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    context
      .switchToHttp()
      .getResponse<Response>()
      .setHeader('Retry-After', String(Math.max(1, detail.timeToBlockExpire)));
    throw new ThrottlerException('Too Many Requests');
  }
}
