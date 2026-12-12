import { createHash, randomBytes } from 'node:crypto';
import { DEVICE_TOKEN_PATTERN } from '@q-card/shared';

/** 32 случайных байта (256 бит) в base64url — 43 символа (DECISIONS §4). */
export function generateDeviceToken(): string {
  return randomBytes(32).toString('base64url');
}

/**
 * В базе хранится только SHA-256 токена: утечка таблицы не даёт войти.
 * Соль не нужна — токен случайный и длинный, перебор по хэшу бессмыслен.
 */
export function hashDeviceToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** `Bearer <токен>` → токен; любой другой формат → `null`. Схема сравнивается без учёта регистра (RFC 9110). */
export function parseBearer(header: string | undefined): string | null {
  const parts = (header ?? '').split(' ');
  if (parts.length !== 2) return null;
  const [scheme, token] = parts;
  return scheme.toLowerCase() === 'bearer' && DEVICE_TOKEN_PATTERN.test(token) ? token : null;
}
