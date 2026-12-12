import * as z from 'zod';

/** Токен провайдера с проверенной конфигурацией. */
export const ENV = Symbol('ENV');

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    /** SHA выкатываемого коммита (на Render — из RENDER_GIT_COMMIT). */
    APP_VERSION: z.string().min(1).default('dev'),
    /** Строка Neon (pooled). Не задана — работаем на PGlite. */
    DATABASE_URL: z.url().optional(),
    /** Папка PGlite или `memory://` (тесты). */
    PGLITE_DATA_DIR: z.string().min(1).default('.data/pglite'),
    /** Origin фронта; его поддомены первого уровня — превью Cloudflare. */
    WEB_ORIGIN: z.url().optional(),
    /** Встроенная переменная Render (`true`): по ней ловим запуск в проде без NODE_ENV. */
    RENDER: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.RENDER && env.NODE_ENV !== 'production') {
      ctx.addIssue({
        code: 'custom',
        path: ['NODE_ENV'],
        message: 'NODE_ENV must be production on Render, otherwise the API would run on PGlite',
      });
    }
    if (env.NODE_ENV !== 'production') return;
    for (const key of ['DATABASE_URL', 'WEB_ORIGIN'] as const) {
      if (!env[key]) {
        ctx.addIssue({ code: 'custom', path: [key], message: `${key} is required in production` });
      }
    }
    if (
      env.DATABASE_URL &&
      new URL(env.DATABASE_URL).searchParams.get('sslmode') !== 'verify-full'
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['DATABASE_URL'],
        message: 'DATABASE_URL must use sslmode=verify-full in production',
      });
    }
    if (env.WEB_ORIGIN && !isStrictOrigin(env.WEB_ORIGIN)) {
      ctx.addIssue({
        code: 'custom',
        path: ['WEB_ORIGIN'],
        message:
          'WEB_ORIGIN must be an https origin of a single site, e.g. https://q-card.pages.dev',
      });
    }
  });

/**
 * Только https, без пути и userinfo, минимум три метки в хосте: правило CORS разрешает
 * поддомены WEB_ORIGIN, и `https://pages.dev` открыл бы API всем проектам Cloudflare Pages.
 */
function isStrictOrigin(value: string): boolean {
  const url = new URL(value);
  return (
    url.protocol === 'https:' &&
    url.origin === value.replace(/\/$/, '') &&
    url.username === '' &&
    url.hostname.split('.').length >= 3
  );
}

export type Env = z.infer<typeof envSchema>;

/** Проверяет env; пустые строки считаются незаданными (так их отдают панели хостингов). */
export function loadEnv(source: Record<string, string | undefined>): Env {
  const defined = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value !== ''),
  );
  return envSchema.parse(defined);
}
