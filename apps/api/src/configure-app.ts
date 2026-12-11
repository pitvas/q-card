import type { INestApplication } from '@nestjs/common';

/**
 * Глобальная настройка приложения. Вызывается и в main.ts, и в e2e-тестах,
 * чтобы тесты проверяли ту же конфигурацию, что работает в проде.
 */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api');
}
