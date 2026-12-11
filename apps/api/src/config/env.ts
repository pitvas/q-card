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
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') return;
    for (const key of ['DATABASE_URL', 'WEB_ORIGIN'] as const) {
      if (!env[key]) {
        ctx.addIssue({ code: 'custom', path: [key], message: `${key} is required in production` });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

/** Проверяет env; пустые строки считаются незаданными (так их отдают панели хостингов). */
export function loadEnv(source: Record<string, string | undefined>): Env {
  const defined = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value !== ''),
  );
  return envSchema.parse(defined);
}
