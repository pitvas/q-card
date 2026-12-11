import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { ENV, loadEnv } from '../src/config/env.js';
import { configureApp } from '../src/configure-app.js';

export const TEST_WEB_ORIGIN = 'https://q-card.pages.dev';
export const TEST_VERSION = 'e2e-sha';

/** Приложение с той же настройкой, что в main.ts, на PGlite в памяти. */
export async function createTestApp(
  customize: (builder: TestingModuleBuilder) => TestingModuleBuilder = (builder) => builder,
): Promise<NestExpressApplication> {
  const builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ENV)
    .useValue(
      loadEnv({
        NODE_ENV: 'test',
        PGLITE_DATA_DIR: 'memory://',
        APP_VERSION: TEST_VERSION,
        WEB_ORIGIN: TEST_WEB_ORIGIN,
      }),
    );
  const moduleRef = await customize(builder).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return app;
}
