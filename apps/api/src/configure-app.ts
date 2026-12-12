import type { NestExpressApplication } from '@nestjs/platform-express';
import { ENV, type Env } from './config/env.js';
import { isAllowedOrigin } from './http/cors.js';

/**
 * Глобальная настройка приложения. Вызывается и в main.ts, и в e2e-тестах,
 * чтобы тесты проверяли ту же конфигурацию, что работает в проде.
 */
export function configureApp(app: NestExpressApplication): void {
  const env = app.get<Env>(ENV);
  app.setGlobalPrefix('api');

  // Перед приложением на Render три узла: сокет и балансировщик Render (10.x), узел Cloudflare.
  // X-Forwarded-For приходит как «клиент, Cloudflare, балансировщик» — req.ip берётся третьим
  // справа (проверено на проде 2026-12-12, DECISIONS §8). `true` доверял бы первой записи,
  // которую клиент подделывает сам.
  app.set('trust proxy', 3);

  const webOrigin = env.WEB_ORIGIN;
  if (webOrigin) {
    app.enableCors({
      origin: (origin, callback) =>
        callback(null, origin !== undefined && isAllowedOrigin(origin, webOrigin)),
      methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
      allowedHeaders: ['Authorization', 'Content-Type'],
      exposedHeaders: ['Retry-After'],
      maxAge: 600,
    });
  }
}
