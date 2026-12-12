# M2. База данных и «ходячий скелет» в проде — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (M2 — одна сессия без субагентов, см. `CLAUDE.md`). Steps use checkbox (`- [ ]`) syntax for tracking.

> **Ветки и коммиты:** `main` ← `dev` ← `m2-prod-skeleton` (ветка создана от `dev`). В шаге «Checkpoint» запусти проверки задачи и при зелёных проверках сделай коммит без отдельной просьбы; в коммит — только файлы задачи (`git add <файлы>`). После коммита — `git push` рабочей ветки. Слияние в `dev` — через pull request при зелёных проверках. Перенос `dev` в `main` (он и запускает первый деплой) — только по команде пользователя. Полные правила — в `CLAUDE.md`.

**Goal:** Тот же скелет, что в M1, но в интернете: фронт на Cloudflare Pages, API на Render, Postgres в Neon; `/api/health` проверяет базу; push в `main` с зелёным CI сам выкатывает миграции, API и фронт.

**Architecture:** API получает конфигурацию из env через Zod-схему (`EnvModule`, токен `ENV`). `DatabaseModule` открывает Drizzle поверх `pg` (если задан `DATABASE_URL` — прод, Neon) или PGlite (локально и в тестах; миграции применяются при старте). `HealthService` делает `select 1`; контроллер отдаёт `200` или `503` по контракту из `docs/DECISIONS.md` §8. CORS разрешает домен фронта (`WEB_ORIGIN`) и его поддомены первого уровня (превью Cloudflare). Фронт берёт адрес API из `environment.ts` (в dev — пусто, работает прокси). CI: job `deploy` (только `main`) — миграции по прямой строке Neon → deploy hook Render с `ref=<SHA>` → ожидание, пока `/api/health` отдаст этот SHA → `wrangler pages deploy`; job `preview` на каждый PR из этого репозитория.

**Tech Stack:** Drizzle `1.0.0-rc.6` (точная версия, `drizzle-orm` + `drizzle-kit`), `pg` 8.23, `@electric-sql/pglite` 0.6, Zod 4, NestJS 12 (Express), Vitest 5 во всех пакетах, Angular 22, `cloudflare/wrangler-action@v4`, Render Free, Neon Free, Cloudflare Pages (Direct Upload).

**Контекст для исполнителя:**
- Рабочая директория: `/Users/piotr/Desktop/q-card`, ветка `m2-prod-skeleton`.
- Факты о версиях проверены 2026-12-11 агентом `docs-researcher` и пробными запусками во временной папке: в Drizzle 1.0 опции `schema` у `drizzle()` нет (заменена на `relations`) — не передавай её; общий тип базы для обоих драйверов — `PgAsyncDatabase<PgQueryResultHKT>` из `drizzle-orm/pg-core`; формат миграций — `drizzle/<timestamp>_<name>/migration.sql` + `snapshot.json`; `drizzle-kit generate` не требует подключения к базе.
- Vitest 5 + Vite 8 (Oxc) эмитят `design:paramtypes` при `emitDecoratorMetadata: true`, поэтому DI Nest по типу конструктора работает в тестах без `unplugin-swc`. Это проверяется в Task 4 (первый сервис, внедряемый по типу). Если тест падает с `Nest can't resolve dependencies` — подключить `unplugin-swc` по рецепту docs.nestjs.com/recipes/swc и записать это в план.
- Порт API локально — 3000 (локальная настройка по выбору пользователя 2026-12-11, не решение уровня DECISIONS; конфликт с другим проектом на `127.0.0.1:3000` не трогаем).
- Имена сервисов, заложенные в код и CI: Render — `q-card-api` (`https://q-card-api.onrender.com`), Cloudflare Pages — `q-card` (`https://q-card.pages.dev`). Если при создании (Task 9) имя оказалось занятым, для Render замени адрес API в `apps/web/src/environments/environment.ts` и в переменной `API_URL`; для Pages — адрес фронта в `WEB_ORIGIN` на Render и в `docs/DEPLOY.md`. **Факт после Task 9:** проект Pages `q-card` получил адрес `https://q-card-5gh.pages.dev` (поддомен `q-card` в `pages.dev` занят). В код адрес фронта не зашит: он нужен только в `WEB_ORIGIN` на Render и в проверке критерия; тесты используют `q-card.pages.dev` как пример.
- Решения, на которые опирается план: `docs/DECISIONS.md` §6 (Drizzle, драйвер, строки Neon), §7 (`app_meta`), §8 (хостинг, контракт `/api/health`, `APP_VERSION`, health check Render, деплой, секреты), §9 (Vitest 5), §11 (Node 26).

---

## Карта файлов

```
q-card/
├─ package.json                          # + overrides minimatch (npm audit)
├─ .gitignore                            # + .data/
├─ .env.example                          # переменные API с пояснениями
├─ README.md                             # + раздел «Деплой»
├─ docs/DEPLOY.md                        # пошаговая настройка Neon, Render, Cloudflare, GitHub
├─ scripts/wait-for-deploy.mjs           # CI: ждёт, пока /api/health отдаст нужный SHA
├─ .claude/hooks/guard-edit.sh           # + защита snapshot.json миграций Drizzle 1.0
├─ .github/workflows/ci.yml              # + jobs deploy (main) и preview (PR)
├─ packages/shared/src/health.ts         # контракт {status, version, db}
├─ packages/shared/src/health.spec.ts
├─ apps/api/
│  ├─ package.json                       # Vitest 5, @types/node 26, drizzle, pg, pglite, zod; db:* скрипты
│  ├─ drizzle.config.ts
│  ├─ drizzle/<timestamp>_init/          # сгенерированная миграция app_meta
│  ├─ src/config/env.ts (+ .spec.ts)     # Zod-схема env, loadEnv(), токен ENV
│  ├─ src/config/env.module.ts           # глобальный провайдер ENV
│  ├─ src/db/schema.ts                   # таблица app_meta
│  ├─ src/db/connection.ts (+ .spec.ts)  # openDatabase(): pg или PGlite (+ миграции)
│  ├─ src/db/database.module.ts          # глобальные провайдеры DATABASE, закрытие при остановке
│  ├─ src/health/health.service.ts (+ .spec.ts)
│  ├─ src/health/health.controller.ts (+ .spec.ts)
│  ├─ src/http/cors.ts (+ .spec.ts)      # isAllowedOrigin()
│  ├─ src/configure-app.ts               # префикс, trust proxy, CORS
│  ├─ src/app.module.ts / src/main.ts
│  ├─ test/create-test-app.ts            # общий запуск приложения для e2e
│  ├─ test/health.e2e-spec.ts
│  └─ test/http.e2e-spec.ts              # CORS и trust proxy
└─ apps/web/src/
   ├─ environments/environment.ts        # apiBaseUrl прода
   ├─ environments/environment.development.ts  # apiBaseUrl = '' (прокси)
   └─ app/ app.ts, app.spec.ts, health/health.service.ts (+ .spec.ts)
```

---

### Task 1: Хвосты M1 в `apps/api` и `npm audit`

**Files:**
- Modify: `apps/api/package.json`, `package.json` (корень), `package-lock.json` (через npm)

> **Исполнено с отклонением (2026-12-11):** `apps/web` закреплял `typescript-eslint` точной версией 8.72.2, чей `typescript-estree` тянул `minimatch` 10.2.6 (уязвим). Вместо override для `@typescript-eslint/typescript-estree` поднят `typescript-eslint` до 8.75.0 (`npm pkg set "devDependencies.typescript-eslint=8.75.0" -w web`, исправление из `npm audit`, peer `typescript <6.1`). Override остался только для `@nestjs/cli`. Lockfile держал `minimatch@11.0.9`, поэтому после `npm install` понадобился `npm update minimatch`. Итог: все `minimatch` — 11.0.12, `found 0 vulnerabilities`.

- [x] **Step 1: Обновить зависимости `apps/api` и убрать собственный Prettier**

```bash
npm pkg delete scripts.format devDependencies.prettier -w api
npm pkg set "devDependencies.vitest=^5.1.2" "devDependencies.@vitest/coverage-v8=^5.1.2" "devDependencies.@types/node=^26.6.12" -w api
```
Почему: форматирование — корневым Prettier (`npm run format`); Vitest 5 и `@types/node` 26 — решения §9 и §11.

- [x] **Step 2: Закрыть `npm audit` точечными `overrides`**

`@nestjs/cli@12.0.15` (последняя 12.x) и `@typescript-eslint/typescript-estree@8.75.0` закрепляют `minimatch@11.0.9` точной версией; уязвимости GHSA-3924-r96c-gp9w и GHSA-c859-jr93-m5j4 исправлены в 11.0.12. Добавить в корневой `package.json` (после `devDependencies`):

```json
  "overrides": {
    "@nestjs/cli": {
      "minimatch": "11.0.12"
    },
    "@typescript-eslint/typescript-estree": {
      "minimatch": "11.0.12"
    }
  }
```
Точечно, а не глобально: другие пакеты могут зависеть от `minimatch` 3.x/9.x, глобальный override сломал бы их.

- [x] **Step 3: Установить и проверить**

```bash
npm install
npm ls vitest @types/node minimatch -w api
npm audit
```
Expected: `vitest@5.1.x`, `@types/node@26.x`, все `minimatch` — `11.0.12`; `found 0 vulnerabilities`.

- [x] **Step 4: Прогнать тесты и сборку API**

Run: `npm run build -w @q-card/shared && npm test -w api && npm run test:e2e -w api && npm run build -w api && npm run lint -w api`
Expected: `3 passed`, `2 passed`, сборка без ошибок, `Found 0 warnings and 0 errors.`

- [x] **Step 5: Checkpoint**

```bash
npm run format:check
git add package.json package-lock.json apps/api/package.json
git commit -m "chore(api): move to Vitest 5 and Node 26 types, fix npm audit"
git push -u origin m2-prod-skeleton
```

---

### Task 2: Конфигурация API через env и Zod (TDD)

**Files:**
- Modify: `apps/api/package.json` (зависимость `zod`)
- Create: `apps/api/src/config/env.spec.ts`, `apps/api/src/config/env.ts`, `apps/api/src/config/env.module.ts`

- [x] **Step 1: Добавить `zod` в зависимости API**

```bash
npm pkg set "dependencies.zod=^4.6.7" -w api && npm install
```
Почему: API валидирует env своей схемой; полагаться на `zod`, пришедший транзитивно через `@q-card/shared`, нельзя.

- [x] **Step 2: Написать падающий тест `apps/api/src/config/env.spec.ts`**

```ts
import { loadEnv } from './env.js';

describe('loadEnv', () => {
  it('applies local defaults when nothing is set', () => {
    expect(loadEnv({})).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      APP_VERSION: 'dev',
      PGLITE_DATA_DIR: '.data/pglite',
    });
  });

  it('treats empty strings as unset', () => {
    expect(loadEnv({ APP_VERSION: '', DATABASE_URL: '' }).APP_VERSION).toBe('dev');
    expect(loadEnv({ DATABASE_URL: '' }).DATABASE_URL).toBeUndefined();
  });

  it('coerces PORT to a number', () => {
    expect(loadEnv({ PORT: '10000' }).PORT).toBe(10000);
  });

  it('accepts a Postgres connection string and a web origin', () => {
    const env = loadEnv({
      DATABASE_URL: 'postgresql://user:pass@ep-x-pooler.eu-central-1.aws.neon.tech/db?sslmode=require',
      WEB_ORIGIN: 'https://q-card.pages.dev',
    });
    expect(env.DATABASE_URL).toContain('neon.tech');
    expect(env.WEB_ORIGIN).toBe('https://q-card.pages.dev');
  });

  it('rejects a malformed WEB_ORIGIN', () => {
    expect(() => loadEnv({ WEB_ORIGIN: 'q-card.pages.dev' })).toThrow();
  });

  it('requires DATABASE_URL and WEB_ORIGIN in production', () => {
    expect(() => loadEnv({ NODE_ENV: 'production' })).toThrow(/DATABASE_URL/);
    expect(() =>
      loadEnv({ NODE_ENV: 'production', DATABASE_URL: 'postgresql://u:p@h/db' }),
    ).toThrow(/WEB_ORIGIN/);
    expect(
      loadEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://u:p@h/db',
        WEB_ORIGIN: 'https://q-card.pages.dev',
      }).NODE_ENV,
    ).toBe('production');
  });
});
```

- [x] **Step 3: Убедиться, что тест падает**

Run: `npm test -w api -- src/config`
Expected: FAIL — `Failed to resolve import "./env.js"` (или `Cannot find module`).

- [x] **Step 4: Реализовать `apps/api/src/config/env.ts`**

```ts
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
```

- [x] **Step 5: Убедиться, что тесты проходят**

Run: `npm test -w api -- src/config`
Expected: PASS — `6 passed`. Если `toThrow(/DATABASE_URL/)` не совпал из-за формата сообщения `ZodError` — проверь, что `path` попадает в текст ошибки (`error.message` у Zod 4 — JSON со списком issues), и не ослабляй проверку.

- [x] **Step 6: Создать `apps/api/src/config/env.module.ts`**

```ts
import { Global, Module } from '@nestjs/common';
import { ENV, loadEnv } from './env.js';

@Global()
@Module({
  providers: [{ provide: ENV, useFactory: () => loadEnv(process.env) }],
  exports: [ENV],
})
export class EnvModule {}
```
Модуль подключается в `AppModule` в Task 4 вместе с базой.

- [x] **Step 7: Checkpoint**

```bash
npm run lint -w api && npm run build -w api && npm test -w api && npm run format:check
git add apps/api/package.json package-lock.json apps/api/src/config
git commit -m "feat(api): validate environment with a Zod schema"
git push
```

---

### Task 3: Drizzle, таблица `app_meta` и подключение к базе (TDD)

**Files:**
- Modify: `apps/api/package.json`, `.gitignore`, `.claude/hooks/guard-edit.sh`
- Create: `apps/api/drizzle.config.ts`, `apps/api/src/db/schema.ts`, `apps/api/src/db/connection.spec.ts`, `apps/api/src/db/connection.ts`, `apps/api/src/db/database.module.ts`, `apps/api/drizzle/<timestamp>_init/{migration.sql,snapshot.json}` (генерируется)

- [x] **Step 1: Установить зависимости**

```bash
npm install -w api --save-exact drizzle-orm@1.0.0-rc.6 && \
npm install -w api --save-exact -D drizzle-kit@1.0.0-rc.6 && \
npm install -w api pg@^8.23.1 @electric-sql/pglite@^0.6.3 && \
npm install -w api -D @types/pg@^8.23.1
npm pkg set "scripts.db:generate=drizzle-kit generate" "scripts.db:migrate=drizzle-kit migrate" -w api
```
Expected: в `apps/api/package.json` `"drizzle-orm": "1.0.0-rc.6"` и `"drizzle-kit": "1.0.0-rc.6"` без `^` (решение §6: pre-release закреплён точно).

- [x] **Step 2: Описать таблицу `apps/api/src/db/schema.ts`**

```ts
import { pgTable, text } from 'drizzle-orm/pg-core';

/** Служебные значения сервера, например `last_cleanup_at` (DECISIONS §7). */
export const appMeta = pgTable('app_meta', {
  key: text().primaryKey(),
  value: text().notNull(),
});
```

- [x] **Step 3: Создать `apps/api/drizzle.config.ts`**

```ts
import { defineConfig } from 'drizzle-kit';

// Миграции применяются по прямой (unpooled) строке Neon — так советует Neon для Drizzle Kit.
// generate к базе не подключается, поэтому локально строка не нужна.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.DATABASE_URL_UNPOOLED ?? '' },
});
```

- [x] **Step 4: Сгенерировать первую миграцию**

Run: `npm run db:generate -w api -- --name init`
Expected: `[✓] Your SQL migration ➜ drizzle/<timestamp>_init/migration.sql`. Проверить содержимое:

```bash
cat apps/api/drizzle/*_init/migration.sql
```
Expected: `CREATE TABLE "app_meta" ( "key" text PRIMARY KEY, "value" text NOT NULL );` (форматирование может отличаться). Миграция после применения неизменяема — правки схемы только новой миграцией.

- [x] **Step 5: Защитить снапшоты Drizzle 1.0 в хуке `.claude/hooks/guard-edit.sh`**

Шаблон `*/drizzle/*.sql` уже ловит `drizzle/<timestamp>_init/migration.sql` (`*` в `case` совпадает и с `/`), а `snapshot.json` нового формата — нет. Заменить строку шаблонов на:

```bash
  */drizzle/*.sql | */migrations/*.sql | */drizzle/meta/* | */migrations/meta/* | */drizzle/*/snapshot.json)
```
Проверить:
```bash
SNAP=$(ls apps/api/drizzle/*_init/snapshot.json)
echo '{"tool_input":{"file_path":"'"$PWD/$SNAP"'"}}' | bash .claude/hooks/guard-edit.sh; echo "exit=$?"
```
Expected: `Blocked: … is an existing migration …`, `exit=2`.

- [x] **Step 6: Игнорировать локальную базу PGlite** — добавить в `.gitignore` строку:

```
.data/
```

- [x] **Step 7: Написать падающий тест `apps/api/src/db/connection.spec.ts`**

```ts
import { sql } from 'drizzle-orm';
import { openDatabase, type DatabaseConnection } from './connection.js';
import { appMeta } from './schema.js';

describe('openDatabase (PGlite)', () => {
  let connection: DatabaseConnection;

  beforeEach(async () => {
    connection = await openDatabase({ PGLITE_DATA_DIR: 'memory://' });
  });

  afterEach(async () => {
    await connection.close();
  });

  it('applies migrations, so app_meta exists and is empty', async () => {
    await expect(connection.db.select().from(appMeta)).resolves.toEqual([]);
  });

  it('round-trips a row through app_meta', async () => {
    await connection.db.insert(appMeta).values({ key: 'last_cleanup_at', value: '2026-12-11' });
    await expect(connection.db.select().from(appMeta)).resolves.toEqual([
      { key: 'last_cleanup_at', value: '2026-12-11' },
    ]);
  });

  it('answers a raw query', async () => {
    await expect(connection.db.execute(sql`select 1`)).resolves.toBeDefined();
  });
});
```

- [x] **Step 8: Убедиться, что тест падает**

Run: `npm test -w api -- src/db`
Expected: FAIL — `Failed to resolve import "./connection.js"`.

- [x] **Step 9: Реализовать `apps/api/src/db/connection.ts`**

```ts
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';
import type { PgAsyncDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import { Pool } from 'pg';
import type { Env } from '../config/env.js';

/** Общий тип базы для node-postgres (прод) и PGlite (локально, тесты). */
export type Database = PgAsyncDatabase<PgQueryResultHKT>;

export interface DatabaseConnection {
  db: Database;
  close(): Promise<void>;
}

/** apps/api/drizzle — одинаково из src/db (тесты) и dist/db (сборка). */
const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../drizzle', import.meta.url));

/**
 * Прод (задан DATABASE_URL): пул `pg` к pooled-строке Neon; миграции применяет CI.
 * Иначе PGlite: миграции применяются сразу, чтобы локальная база не требовала шагов.
 */
export async function openDatabase(
  env: Pick<Env, 'PGLITE_DATA_DIR'> & Partial<Pick<Env, 'DATABASE_URL'>>,
): Promise<DatabaseConnection> {
  if (env.DATABASE_URL) {
    // Neon сам пулит соединения (PgBouncer), поэтому свой пул маленький.
    const pool = new Pool({
      connectionString: env.DATABASE_URL,
      max: 5,
      connectionTimeoutMillis: 5_000,
    });
    return { db: drizzlePg({ client: pool }), close: () => pool.end() };
  }

  if (!env.PGLITE_DATA_DIR.startsWith('memory://')) {
    mkdirSync(env.PGLITE_DATA_DIR, { recursive: true });
  }
  const client = new PGlite(env.PGLITE_DATA_DIR);
  const db = drizzlePglite({ client });
  await migratePglite(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return { db, close: () => client.close() };
}
```

- [x] **Step 10: Убедиться, что тесты проходят**

Run: `npm test -w api -- src/db`
Expected: PASS — `3 passed`.

- [x] **Step 11: Создать `apps/api/src/db/database.module.ts`**

```ts
import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';
import { openDatabase, type DatabaseConnection } from './connection.js';

/** Drizzle-база для внедрения: `@Inject(DATABASE) db: Database`. */
export const DATABASE = Symbol('DATABASE');
const DATABASE_CONNECTION = Symbol('DATABASE_CONNECTION');

@Global()
@Module({
  providers: [
    { provide: DATABASE_CONNECTION, inject: [ENV], useFactory: (env: Env) => openDatabase(env) },
    {
      provide: DATABASE,
      inject: [DATABASE_CONNECTION],
      useFactory: (connection: DatabaseConnection) => connection.db,
    },
  ],
  exports: [DATABASE],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(DATABASE_CONNECTION) private readonly connection: DatabaseConnection) {}

  async onApplicationShutdown(): Promise<void> {
    await this.connection.close();
  }
}
```

- [x] **Step 12: Checkpoint**

```bash
npm run lint -w api && npm run build -w api && npm test -w api && npm run test:e2e -w api && npm run format:check
git add apps/api/package.json package-lock.json apps/api/drizzle.config.ts apps/api/drizzle apps/api/src/db .gitignore .claude/hooks/guard-edit.sh
git commit -m "feat(api): add Drizzle with app_meta table on Postgres and PGlite"
git push
```

---

### Task 4: `/api/health` проверяет базу: контракт `{status, version, db}` и `503` (TDD)

**Files:**
- Modify: `packages/shared/src/health.ts`, `packages/shared/src/health.spec.ts`, `apps/api/src/app.module.ts`, `apps/api/src/health/health.controller.ts`, `apps/api/src/health/health.controller.spec.ts`, `apps/api/test/health.e2e-spec.ts`, `apps/web/src/app/app.spec.ts`, `apps/web/src/app/health/health.service.spec.ts`
- Create: `apps/api/src/health/health.service.ts`, `apps/api/src/health/health.service.spec.ts`, `apps/api/test/create-test-app.ts`

- [x] **Step 1: Переписать тест схемы `packages/shared/src/health.spec.ts`**

```ts
import { healthResponseSchema } from './health.js';

describe('healthResponseSchema', () => {
  it('accepts a healthy response', () => {
    expect(
      healthResponseSchema.safeParse({ status: 'ok', version: 'abc1234', db: 'ok' }).success,
    ).toBe(true);
  });

  it('accepts a degraded response with the database unavailable', () => {
    expect(
      healthResponseSchema.safeParse({ status: 'degraded', version: 'dev', db: 'unavailable' })
        .success,
    ).toBe(true);
  });

  it('rejects a response without the db field', () => {
    expect(healthResponseSchema.safeParse({ status: 'ok', version: 'dev' }).success).toBe(false);
  });

  it('rejects an empty version', () => {
    expect(healthResponseSchema.safeParse({ status: 'ok', version: '', db: 'ok' }).success).toBe(
      false,
    );
  });
});
```

- [x] **Step 2: Убедиться, что тест падает**

Run: `npm test -w @q-card/shared`
Expected: FAIL — `accepts a degraded response…` и `rejects a response without the db field`.

- [x] **Step 3: Обновить `packages/shared/src/health.ts`**

```ts
import * as z from 'zod';

/**
 * Контракт ответа `GET /api/health` — общий для API и клиента.
 * База недоступна → HTTP 503 с `status: 'degraded'`, `db: 'unavailable'` (DECISIONS §8).
 */
export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  version: z.string().min(1),
  db: z.enum(['ok', 'unavailable']),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
```

- [x] **Step 4: Убедиться, что тест схемы проходит, и пересобрать shared**

Run: `npm test -w @q-card/shared && npm run build -w @q-card/shared`
Expected: PASS — `4 passed`; сборка без ошибок.

- [x] **Step 5: Написать падающий тест `apps/api/src/health/health.service.spec.ts`**

```ts
import { Test } from '@nestjs/testing';
import { healthResponseSchema } from '@q-card/shared';
import { ENV } from '../config/env.js';
import { DATABASE } from '../db/database.module.js';
import { HealthService } from './health.service.js';

async function createService(execute: () => Promise<unknown>): Promise<HealthService> {
  const moduleRef = await Test.createTestingModule({
    providers: [
      HealthService,
      { provide: DATABASE, useValue: { execute } },
      { provide: ENV, useValue: { APP_VERSION: 'abc1234' } },
    ],
  }).compile();
  return moduleRef.get(HealthService);
}

describe('HealthService', () => {
  it('reports ok when the database answers', async () => {
    const service = await createService(() => Promise.resolve({ rows: [] }));
    await expect(service.check()).resolves.toEqual({
      status: 'ok',
      version: 'abc1234',
      db: 'ok',
    });
  });

  it('reports degraded when the database query fails', async () => {
    const service = await createService(() => Promise.reject(new Error('connection refused')));
    const result = await service.check();
    expect(result).toEqual({ status: 'degraded', version: 'abc1234', db: 'unavailable' });
    expect(healthResponseSchema.safeParse(result).success).toBe(true);
  });
});
```

- [x] **Step 6: Переписать тест контроллера `apps/api/src/health/health.controller.spec.ts`**

Контроллер получает `HealthService` по типу конструктора — это первая проверка DI по метаданным в Vitest 5 (DECISIONS §9).

```ts
import { HttpStatus } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { HealthResponse } from '@q-card/shared';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';

async function createController(health: HealthResponse): Promise<HealthController> {
  const moduleRef = await Test.createTestingModule({
    controllers: [HealthController],
    providers: [{ provide: HealthService, useValue: { check: () => Promise.resolve(health) } }],
  }).compile();
  return moduleRef.get(HealthController);
}

describe('HealthController', () => {
  it('returns the health payload and keeps status 200 when the database is ok', async () => {
    const health: HealthResponse = { status: 'ok', version: 'dev', db: 'ok' };
    const controller = await createController(health);
    const response = { status: vi.fn() };
    await expect(controller.getHealth(response as never)).resolves.toEqual(health);
    expect(response.status).not.toHaveBeenCalled();
  });

  it('answers 503 when the database is unavailable', async () => {
    const health: HealthResponse = { status: 'degraded', version: 'dev', db: 'unavailable' };
    const controller = await createController(health);
    const response = { status: vi.fn() };
    await expect(controller.getHealth(response as never)).resolves.toEqual(health);
    expect(response.status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
  });
});
```

- [x] **Step 7: Убедиться, что тесты падают**

Run: `npm test -w api -- src/health`
Expected: FAIL — `Failed to resolve import "./health.service.js"`.

- [x] **Step 8: Реализовать `apps/api/src/health/health.service.ts`**

```ts
import { Inject, Injectable } from '@nestjs/common';
import type { HealthResponse } from '@q-card/shared';
import { sql } from 'drizzle-orm';
import { ENV, type Env } from '../config/env.js';
import type { Database } from '../db/connection.js';
import { DATABASE } from '../db/database.module.js';

@Injectable()
export class HealthService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(ENV) private readonly env: Pick<Env, 'APP_VERSION'>,
  ) {}

  /** Проверяет базу запросом `select 1`; любая ошибка — база недоступна. */
  async check(): Promise<HealthResponse> {
    const dbOk = await this.db.execute(sql`select 1`).then(
      () => true,
      () => false,
    );
    return dbOk
      ? { status: 'ok', version: this.env.APP_VERSION, db: 'ok' }
      : { status: 'degraded', version: this.env.APP_VERSION, db: 'unavailable' };
  }
}
```

- [x] **Step 9: Заменить `apps/api/src/health/health.controller.ts`**

```ts
import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import type { HealthResponse } from '@q-card/shared';
import type { Response } from 'express';
import { HealthService } from './health.service.js';

@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  /** 200 — всё в порядке; 503 — база недоступна, тело по той же схеме (DECISIONS §8). */
  @Get()
  async getHealth(@Res({ passthrough: true }) response: Response): Promise<HealthResponse> {
    const health = await this.health.check();
    if (health.db !== 'ok') {
      response.status(HttpStatus.SERVICE_UNAVAILABLE);
    }
    return health;
  }
}
```
`import type { Response }` обязателен: при `isolatedModules` + `emitDecoratorMetadata` тип в сигнатуре декорированного метода нельзя импортировать как значение (TS1272).

- [x] **Step 10: Убедиться, что unit-тесты проходят**

Run: `npm test -w api`
Expected: PASS — все тесты, включая `HealthController` (DI по типу конструктора работает без SWC). Если `Nest can't resolve dependencies of the HealthController (?)` — подключить `unplugin-swc` (см. «Контекст для исполнителя»).

- [x] **Step 11: Подключить модули в `apps/api/src/app.module.ts`**

```ts
import { Module } from '@nestjs/common';
import { EnvModule } from './config/env.module.js';
import { DatabaseModule } from './db/database.module.js';
import { HealthController } from './health/health.controller.js';
import { HealthService } from './health/health.service.js';

@Module({
  imports: [EnvModule, DatabaseModule],
  controllers: [HealthController],
  providers: [HealthService],
})
export class AppModule {}
```

- [x] **Step 12: Создать общий запуск для e2e `apps/api/test/create-test-app.ts`**

```ts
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
```

- [x] **Step 13: Переписать `apps/api/test/health.e2e-spec.ts`**

```ts
import type { NestExpressApplication } from '@nestjs/platform-express';
import { healthResponseSchema } from '@q-card/shared';
import request from 'supertest';
import { DATABASE } from '../src/db/database.module.js';
import { createTestApp, TEST_VERSION } from './create-test-app.js';

describe('GET /api/health (e2e)', () => {
  let app: NestExpressApplication;

  afterEach(async () => {
    await app.close();
  });

  it('responds 200 with db ok against a migrated PGlite database', async () => {
    app = await createTestApp();
    const response = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(response.body).toEqual({ status: 'ok', version: TEST_VERSION, db: 'ok' });
    expect(healthResponseSchema.safeParse(response.body).success).toBe(true);
  });

  it('responds 503 with a schema-valid body when the database is down', async () => {
    app = await createTestApp((builder) =>
      builder
        .overrideProvider(DATABASE)
        .useValue({ execute: () => Promise.reject(new Error('down')) }),
    );
    const response = await request(app.getHttpServer()).get('/api/health').expect(503);
    expect(response.body).toEqual({ status: 'degraded', version: TEST_VERSION, db: 'unavailable' });
    expect(healthResponseSchema.safeParse(response.body).success).toBe(true);
  });

  it('does not serve health without the /api prefix', async () => {
    app = await createTestApp();
    await request(app.getHttpServer()).get('/health').expect(404);
  });
});
```

- [x] **Step 14: Убедиться, что e2e проходят**

Run: `npm run test:e2e -w api`
Expected: PASS — `3 passed`.

- [x] **Step 15: Обновить фикстуры web под новую схему, чтобы ветка оставалась зелёной**

В `apps/web/src/app/app.spec.ts` и `apps/web/src/app/health/health.service.spec.ts` во всех успешных `flush({ status: 'ok', version: '1.2.3' })` добавить `db: 'ok'`; в `health.service.spec.ts` ожидаемое значение — `{ status: 'ok', version: '1.2.3', db: 'ok' }`. Отображение статуса меняется в Task 6.

Run: `npm test -w web`
Expected: PASS — `4 passed`.

- [x] **Step 16: Проверить вручную**

```bash
npm run build -w api
(cd apps/api && PGLITE_DATA_DIR=memory:// APP_VERSION=manual PORT=3100 node dist/main.js) &
API_PID=$!; sleep 3
curl -s -w ' %{http_code}\n' http://localhost:3100/api/health
kill $API_PID
```
Expected: `{"status":"ok","version":"manual","db":"ok"} 200` (порт 3100 — чтобы не задеть чужой процесс на 3000).

- [x] **Step 17: Checkpoint**

```bash
npm run lint && npm test && npm run build && npm run format:check
git add packages/shared/src apps/api/src apps/api/test apps/web/src/app/app.spec.ts apps/web/src/app/health/health.service.spec.ts
git commit -m "feat: report database status in /api/health with 503 on failure"
git push
```

---

### Task 5: CORS для фронта и превью, `trust proxy`, остановка без потери соединений (TDD)

**Files:**
- Create: `apps/api/src/http/cors.spec.ts`, `apps/api/src/http/cors.ts`, `apps/api/test/http.e2e-spec.ts`
- Modify: `apps/api/src/configure-app.ts`, `apps/api/src/main.ts`

- [x] **Step 1: Написать падающий тест `apps/api/src/http/cors.spec.ts`**

```ts
import { isAllowedOrigin } from './cors.js';

const WEB = 'https://q-card.pages.dev';

describe('isAllowedOrigin', () => {
  it.each([
    ['the production origin', 'https://q-card.pages.dev'],
    ['a deployment preview', 'https://3f2a9c1b.q-card.pages.dev'],
    ['a branch alias preview', 'https://m2-prod-skeleton.q-card.pages.dev'],
  ])('allows %s', (_label, origin) => {
    expect(isAllowedOrigin(origin, WEB)).toBe(true);
  });

  it.each([
    ['another site', 'https://evil.example'],
    ['a look-alike suffix', 'https://q-card.pages.dev.evil.example'],
    ['a look-alike prefix', 'https://evil-q-card.pages.dev'],
    ['a nested subdomain', 'https://a.b.q-card.pages.dev'],
    ['plain http', 'http://q-card.pages.dev'],
    ['another port', 'https://q-card.pages.dev:8443'],
    ['the opaque null origin', 'null'],
  ])('rejects %s', (_label, origin) => {
    expect(isAllowedOrigin(origin, WEB)).toBe(false);
  });
});
```

- [x] **Step 2: Убедиться, что тест падает**

Run: `npm test -w api -- src/http`
Expected: FAIL — `Failed to resolve import "./cors.js"`.

- [x] **Step 3: Реализовать `apps/api/src/http/cors.ts`**

```ts
/**
 * Разрешён сам origin фронта и его поддомены первого уровня:
 * Cloudflare Pages отдаёт превью как `<hash>.<project>.pages.dev` и `<branch>.<project>.pages.dev`.
 */
export function isAllowedOrigin(origin: string, webOrigin: string): boolean {
  let candidate: URL;
  try {
    candidate = new URL(origin);
  } catch {
    return false;
  }
  const allowed = new URL(webOrigin);
  if (candidate.protocol !== allowed.protocol || candidate.port !== allowed.port) {
    return false;
  }
  const host = candidate.hostname;
  if (host === allowed.hostname) return true;
  const suffix = `.${allowed.hostname}`;
  return host.endsWith(suffix) && !host.slice(0, -suffix.length).includes('.');
}
```

- [x] **Step 4: Убедиться, что тесты проходят**

Run: `npm test -w api -- src/http`
Expected: PASS — `10 passed`.

- [x] **Step 5: Написать падающий e2e `apps/api/test/http.e2e-spec.ts`**

```ts
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp, TEST_WEB_ORIGIN } from './create-test-app.js';

describe('HTTP setup (e2e)', () => {
  let app: NestExpressApplication;

  beforeEach(async () => {
    app = await createTestApp();
  });

  afterEach(async () => {
    await app.close();
  });

  it('allows CORS from the web origin', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/health')
      .set('Origin', TEST_WEB_ORIGIN)
      .expect(200);
    expect(response.headers['access-control-allow-origin']).toBe(TEST_WEB_ORIGIN);
  });

  it('allows CORS preflight from a preview origin with the Authorization header', async () => {
    const preview = 'https://3f2a9c1b.q-card.pages.dev';
    const response = await request(app.getHttpServer())
      .options('/api/health')
      .set('Origin', preview)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'authorization,content-type');
    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe(preview);
    expect(response.headers['access-control-allow-headers']).toMatch(/authorization/i);
  });

  it('does not allow CORS from a foreign origin', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/health')
      .set('Origin', 'https://evil.example');
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('trusts exactly one proxy hop (Render)', () => {
    expect(app.getHttpAdapter().getInstance().get('trust proxy')).toBe(1);
  });
});
```

- [x] **Step 6: Убедиться, что e2e падает**

Run: `npm run test:e2e -w api`
Expected: FAIL — нет заголовка `access-control-allow-origin`, `trust proxy` = `false`.

- [x] **Step 7: Заменить `apps/api/src/configure-app.ts`**

```ts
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

  // Перед приложением на Render один прокси: req.ip — последняя запись X-Forwarded-For.
  // `true` доверял бы первой записи, которую клиент подделывает сам.
  app.set('trust proxy', 1);

  const webOrigin = env.WEB_ORIGIN;
  if (webOrigin) {
    app.enableCors({
      origin: (origin, callback) =>
        callback(null, origin !== undefined && isAllowedOrigin(origin, webOrigin)),
      methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
      allowedHeaders: ['Authorization', 'Content-Type'],
      maxAge: 600,
    });
  }
}
```
Локально `WEB_ORIGIN` не задан: фронт ходит через dev-прокси с того же origin, CORS не нужен.

- [x] **Step 8: Заменить `apps/api/src/main.ts`**

```ts
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { ENV, type Env } from './config/env.js';
import { configureApp } from './configure-app.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureApp(app);
  // Render останавливает инстанс сигналом SIGTERM: закрываем пул соединений с базой.
  app.enableShutdownHooks();
  await app.listen(app.get<Env>(ENV).PORT);
}
await bootstrap();
```

- [x] **Step 9: Убедиться, что все тесты API проходят**

Run: `npm test -w api && npm run test:e2e -w api`
Expected: PASS — unit без падений, e2e `7 passed`.

- [x] **Step 10: Checkpoint**

```bash
npm run lint -w api && npm run build -w api && npm run format:check
git add apps/api/src/http apps/api/src/configure-app.ts apps/api/src/main.ts apps/api/test/http.e2e-spec.ts
git commit -m "feat(api): allow CORS from the web origin and previews, trust one proxy hop"
git push
```

После задачи — ревью агентом `security-reviewer` (CORS, заголовки, `trust proxy`). Находки — новыми коммитами.

---

### Task 6: Фронт — адрес API для прода, «API: ok, DB: ok» и обработка `503` (TDD)

**Files:**
- Generate: `apps/web/src/environments/environment.ts`, `apps/web/src/environments/environment.development.ts`, правка `apps/web/angular.json` (`fileReplacements`)
- Modify: `apps/web/src/app/health/health.service.ts`, `apps/web/src/app/health/health.service.spec.ts`, `apps/web/src/app/app.ts`, `apps/web/src/app/app.spec.ts`

- [x] **Step 1: Сгенерировать файлы окружений**

```bash
cd apps/web && npx ng generate environments && cd ../..
git diff apps/web/angular.json
```
Expected: созданы два файла; в конфигурации `development` появился `fileReplacements` (`environment.ts` → `environment.development.ts`).

- [x] **Step 2: Задать адрес API**

`apps/web/src/environments/environment.ts`:
```ts
/** Прод и превью Cloudflare: API на Render (CORS разрешает оба origin). */
export const environment = {
  apiBaseUrl: 'https://q-card-api.onrender.com',
};
```
`apps/web/src/environments/environment.development.ts`:
```ts
/** `ng serve`: запросы к /api уходят через proxy.conf.json. */
export const environment = {
  apiBaseUrl: '',
};
```

- [x] **Step 3: Переписать `apps/web/src/app/health/health.service.spec.ts`**

Запросы сопоставляются по окончанию URL: тест не зависит от того, с какой конфигурацией собран (`apiBaseUrl` пустой или прод).

```ts
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { HealthService } from './health.service';

const isHealth = (req: { url: string }) => req.url.endsWith('/api/health');

describe('HealthService', () => {
  let service: HealthService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(HealthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('returns the parsed payload for a healthy response', async () => {
    const result = firstValueFrom(service.check());
    http.expectOne(isHealth).flush({ status: 'ok', version: '1.2.3', db: 'ok' });
    await expect(result).resolves.toEqual({ status: 'ok', version: '1.2.3', db: 'ok' });
  });

  it('returns the body of a 503 response when the database is unavailable', async () => {
    const result = firstValueFrom(service.check());
    http
      .expectOne(isHealth)
      .flush(
        { status: 'degraded', version: '1.2.3', db: 'unavailable' },
        { status: 503, statusText: 'Service Unavailable' },
      );
    await expect(result).resolves.toEqual({
      status: 'degraded',
      version: '1.2.3',
      db: 'unavailable',
    });
  });

  it('errors on a 503 response whose body does not match the schema', async () => {
    const result = firstValueFrom(service.check());
    http.expectOne(isHealth).flush('upstream down', { status: 503, statusText: 'Unavailable' });
    await expect(result).rejects.toThrow();
  });

  it('errors on other HTTP failures', async () => {
    const result = firstValueFrom(service.check());
    http.expectOne(isHealth).flush('boom', { status: 500, statusText: 'Server Error' });
    await expect(result).rejects.toBeDefined();
  });

  it('errors when the response does not match the shared schema', async () => {
    const result = firstValueFrom(service.check());
    http.expectOne(isHealth).flush({ status: 'broken' });
    await expect(result).rejects.toThrow();
  });
});
```

- [x] **Step 4: Переписать `apps/web/src/app/app.spec.ts`**

```ts
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { App } from './app';

const isHealth = (req: { url: string }) => req.url.endsWith('/api/health');

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  function statusText(element: HTMLElement): string | undefined {
    return element.querySelector('[data-testid="api-status"]')?.textContent?.trim();
  }

  async function render(flush: (http: HttpTestingController) => void): Promise<string | undefined> {
    const fixture = TestBed.createComponent(App);
    flush(TestBed.inject(HttpTestingController));
    await fixture.whenStable();
    return statusText(fixture.nativeElement);
  }

  it('shows API and DB status with the version', async () => {
    const text = await render((http) =>
      http.expectOne(isHealth).flush({ status: 'ok', version: 'dev', db: 'ok' }),
    );
    expect(text).toBe('API: ok, DB: ok (dev)');
  });

  it('shortens a commit SHA to 7 characters', async () => {
    const sha = '0123456789abcdef0123456789abcdef01234567';
    const text = await render((http) =>
      http.expectOne(isHealth).flush({ status: 'ok', version: sha, db: 'ok' }),
    );
    expect(text).toBe('API: ok, DB: ok (0123456)');
  });

  it('shows the database as unavailable on a 503', async () => {
    const text = await render((http) =>
      http
        .expectOne(isHealth)
        .flush(
          { status: 'degraded', version: 'dev', db: 'unavailable' },
          { status: 503, statusText: 'Service Unavailable' },
        ),
    );
    expect(text).toBe('API: ok, DB: unavailable (dev)');
  });

  it('shows "unavailable" when the API request fails', async () => {
    const text = await render((http) =>
      http.expectOne(isHealth).flush('boom', { status: 500, statusText: 'Server Error' }),
    );
    expect(text).toBe('API: unavailable');
  });
});
```

- [x] **Step 5: Убедиться, что тесты падают**

Run: `npm test -w web`
Expected: FAIL — `returns the body of a 503…`, тексты `API: ok, DB: …`.

- [x] **Step 6: Заменить `apps/web/src/app/health/health.service.ts`**

```ts
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { healthResponseSchema, type HealthResponse } from '@q-card/shared';
import { catchError, map, of, throwError, type Observable } from 'rxjs';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class HealthService {
  private readonly http = inject(HttpClient);

  /**
   * Запрашивает статус API и проверяет ответ общей Zod-схемой.
   * 503 — API работает, но база недоступна: тело ответа то же (DECISIONS §8).
   */
  check(): Observable<HealthResponse> {
    return this.http.get<unknown>(`${environment.apiBaseUrl}/api/health`).pipe(
      catchError((error: unknown) =>
        error instanceof HttpErrorResponse && error.status === 503
          ? of(error.error)
          : throwError(() => error),
      ),
      map((body) => healthResponseSchema.parse(body)),
    );
  }
}
```

- [x] **Step 7: Заменить `apps/web/src/app/app.ts`**

```ts
import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterOutlet } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { HealthService } from './health/health.service';

/** SHA коммита сокращается до 7 символов, как в GitHub; `dev` остаётся как есть. */
function shortVersion(version: string): string {
  return /^[0-9a-f]{40}$/.test(version) ? version.slice(0, 7) : version;
}

@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly health = inject(HealthService);

  protected readonly apiStatus = toSignal(
    this.health.check().pipe(
      map(({ db, version }) => `API: ok, DB: ${db} (${shortVersion(version)})`),
      catchError(() => of('API: unavailable')),
    ),
    { initialValue: 'API: checking…' },
  );
}
```
Строки интерфейса пока в коде: Transloco подключается в M3 (оболочка), там они переедут в словари EN/RU.

- [x] **Step 8: Убедиться, что тесты проходят**

Run: `npm test -w web`
Expected: PASS — `9 passed`.

- [x] **Step 9: Проверить сборку и адрес API в прод-бандле**

```bash
npm run build -w web
grep -l "q-card-api.onrender.com" apps/web/dist/web/browser/*.js
```
Expected: сборка без предупреждений бюджета; адрес найден в одном из чанков.

- [x] **Step 10: Проверить в браузере локально**

Запустить `npm run dev`, открыть `http://localhost:4200` (Playwright, мобильный viewport 390×844).
Expected: `API: ok, DB: ok (dev)`, в консоли нет ошибок. Остановить запущенные процессы.

- [x] **Step 11: Checkpoint**

```bash
npm run lint -w web && npm run format:check
git add apps/web/angular.json apps/web/src/environments apps/web/src/app/app.ts apps/web/src/app/app.spec.ts apps/web/src/app/health
git commit -m "feat(web): show API and database status from the production API"
git push
```

После задачи — проверка агентом `ui-verifier`: `http://localhost:4200` в мобильном viewport, состояния `API: ok, DB: ok`, `DB: unavailable` (API запущен с недоступной базой: `DATABASE_URL=postgresql://u:p@127.0.0.1:1/db`) и `API: unavailable` (API остановлен). Тема, языки и axe — с M3, когда появится оболочка. Находки — новыми коммитами.

---

### Task 7: `.env.example`, инструкция по настройке хостинга, README

**Files:**
- Create: `.env.example`, `docs/DEPLOY.md`
- Modify: `README.md`

- [x] **Step 1: Создать `.env.example`**

```bash
# Справочник переменных API (apps/api). Файл .env API сам не читает: локально все переменные
# необязательны (без DATABASE_URL — PGlite в apps/api/.data/pglite, миграции применяются при старте),
# а нужные для разового запуска задаются в команде: `PORT=3100 npm run start:dev -w api`.
# В проде значения задаются в настройках Render, секреты для CI — в GitHub (см. docs/DEPLOY.md).

# development | test | production. В production обязательны DATABASE_URL и WEB_ORIGIN.
NODE_ENV=development

# Порт API. Render передаёт свой PORT сам.
PORT=3000

# Версия в /api/health. На Render задаётся командой запуска из RENDER_GIT_COMMIT.
APP_VERSION=dev

# Neon, pooled-строка (хост с -pooler). Пусто — PGlite.
DATABASE_URL=

# Папка локальной базы PGlite или memory://
PGLITE_DATA_DIR=.data/pglite

# Origin фронта для CORS; его поддомены (превью Cloudflare) разрешаются автоматически.
WEB_ORIGIN=

# Только для миграций в CI (drizzle-kit migrate): прямая строка Neon без -pooler.
DATABASE_URL_UNPOOLED=
```

- [x] **Step 2: Создать `docs/DEPLOY.md`** — пошаговая инструкция для пользователя (выполняется в Task 9):

````markdown
# Деплой q-card

Схема: GitHub Actions → миграции в Neon → deploy hook Render (API) → Cloudflare Pages (фронт).
Деплой запускает только push в `main` с зелёным CI. Руками ничего не выкатывается.

Имена по умолчанию: Render — `q-card-api`, Cloudflare Pages — `q-card`. Если имя занято,
запомни выданное и поменяй адрес в `apps/web/src/environments/environment.ts` и в переменных GitHub.

## 1. Neon (база)

1. Зарегистрироваться на https://neon.com (Free, без карты).
2. Create project: имя `q-card`, регион **AWS Europe Central 1 (Frankfurt)** — рядом с Render Frankfurt.
3. Dashboard → Connect: скопировать две строки подключения:
   - **pooled** (переключатель «Connection pooling» включён, хост содержит `-pooler`) — для Render (`DATABASE_URL`);
   - **direct** (pooling выключен) — для миграций в GitHub (`DATABASE_URL_UNPOOLED`).
4. В обеих строках заменить `sslmode=require` на `sslmode=verify-full` и убрать `&channel_binding=require`, если он есть: API в проде без `verify-full` не стартует — проверка сертификата Neon не должна зависеть от версии драйвера `pg`.

## 2. Render (API)

1. Зарегистрироваться на https://render.com через GitHub, дать доступ к репозиторию `q-card`.
2. New → Web Service → репозиторий `q-card`:
   - Name: `q-card-api`; Region: **Frankfurt**; Branch: `main`; Root Directory: пусто;
   - Runtime: Node;
   - Build Command: `npm ci --include=dev && npm run build -w @q-card/shared && npm run build -w api`
   - Start Command: `APP_VERSION=$RENDER_GIT_COMMIT node apps/api/dist/main.js`
   - Instance Type: **Free**.
3. Environment Variables:
   - `NODE_VERSION` = `26`
   - `NODE_ENV` = `production`
   - `DATABASE_URL` = pooled-строка Neon
   - `WEB_ORIGIN` = `https://q-card-5gh.pages.dev`
4. Settings:
   - Auto-Deploy → **Off** (деплой запускает только CI);
   - Health Check Path → оставить **пустым**: проверка каждые несколько секунд держала бы Neon проснувшимся (DECISIONS §8);
   - Deploy Hook → скопировать URL (это секрет).

`--include=dev` нужен потому, что при `NODE_ENV=production` `npm ci` не ставит devDependencies, а без них не собрать.

## 3. Cloudflare Pages (фронт)

1. Зарегистрироваться на https://dash.cloudflare.com (Free).
2. В терминале (один раз, это не деплой):
   ```bash
   npx wrangler@4 login
   npx wrangler@4 pages project create q-card --production-branch=main
   npx wrangler@4 logout   # OAuth-токен wrangler даёт доступ ко всему аккаунту — не оставлять его на машине
   ```
3. My Profile → API Tokens → Create Token → Custom token: права **Account → Cloudflare Pages → Edit**, только твой аккаунт. Скопировать токен.
4. Скопировать **Account ID** (Workers & Pages → правая колонка).

## 4. GitHub (секреты и переменные)

Секреты вводятся в терминале, значение не попадает в историю команд:

```bash
# Окружение production: секреты доступны только job деплоя из main.
gh api -X PUT repos/pitvas/q-card/environments/production \
  -F 'deployment_branch_policy[protected_branches]=false' \
  -F 'deployment_branch_policy[custom_branch_policies]=true'
gh api -X POST repos/pitvas/q-card/environments/production/deployment-branch-policies -f name=main

gh secret set DATABASE_URL_UNPOOLED --env production   # direct-строка Neon
gh secret set RENDER_DEPLOY_HOOK_URL --env production  # URL deploy hook Render

# Нужны и деплою, и превью PR — на уровне репозитория.
gh secret set CLOUDFLARE_API_TOKEN
gh secret set CLOUDFLARE_ACCOUNT_ID

# Не секреты.
gh variable set API_URL --body https://q-card-api.onrender.com
gh variable set PAGES_PROJECT --body q-card
```

## Проверка

После push в `main`: Actions → CI → job `deploy` зелёный; https://q-card-5gh.pages.dev показывает
`API: ok, DB: ok (<sha>)`, где `<sha>` — первые 7 символов последнего коммита `main`.
````

- [x] **Step 3: Дополнить `README.md` разделом «Деплой»** (после «Скрипты»):

```markdown
## Деплой

Фронт — Cloudflare Pages, API — Render Free, база — Neon Free. Push в `main` с зелёным CI
применяет миграции, выкатывает API и фронт; на каждый pull request публикуется превью фронта.
Настройка аккаунтов и секретов — [`docs/DEPLOY.md`](docs/DEPLOY.md), переменные API — `.env.example`.
```

- [x] **Step 4: Checkpoint**

```bash
npm run format:check
git add .env.example docs/DEPLOY.md README.md
git commit -m "docs: add deployment guide and environment example"
git push
```

---

### Task 8: CI — деплой из `main` и превью на pull request

**Files:**
- Create: `scripts/wait-for-deploy.mjs`
- Modify: `.github/workflows/ci.yml`

- [x] **Step 1: Создать `scripts/wait-for-deploy.mjs`**

```js
// Ждёт, пока API отдаст версию выкатываемого коммита и рабочую базу.
// Render Free собирает и будит сервис несколько минут, поэтому опрос, а не один запрос.
const { HEALTH_URL, EXPECTED_VERSION } = process.env;
if (!HEALTH_URL || !EXPECTED_VERSION) {
  console.error('HEALTH_URL and EXPECTED_VERSION are required');
  process.exit(1);
}

const deadline = Date.now() + 20 * 60_000;
while (Date.now() < deadline) {
  try {
    const response = await fetch(HEALTH_URL, { signal: AbortSignal.timeout(60_000) });
    const body = await response.json();
    console.log(`${response.status} version=${body.version} db=${body.db}`);
    if (response.ok && body.version === EXPECTED_VERSION && body.db === 'ok') {
      process.exit(0);
    }
  } catch (error) {
    console.log(`not ready: ${error instanceof Error ? error.message : String(error)}`);
  }
  await new Promise((resolve) => setTimeout(resolve, 15_000));
}
console.error(`Timed out waiting for ${HEALTH_URL} to report ${EXPECTED_VERSION}`);
process.exit(1);
```

- [x] **Step 2: Заменить `.github/workflows/ci.yml`**

```yaml
name: CI

on:
  push:
    branches: [main, dev]
  pull_request:

concurrency:
  group: ci-${{ github.ref }}
  # Начатый деплой из main не прерываем: миграции уже могли примениться.
  cancel-in-progress: ${{ github.ref != 'refs/heads/main' }}

permissions:
  contents: read

jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
          cache: npm
      - run: npm ci
      - run: npm run format:check
      - run: npm run lint
      - run: npm test
      - run: npm run build

  # Превью фронта на каждый PR из этого репозитория (у PR из форков нет секретов).
  # Превью ходят в прод-API; CORS разрешает поддомены <project>.pages.dev.
  preview:
    needs: verify
    if: github.event_name == 'pull_request' && github.event.pull_request.head.repo.full_name == github.repository
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
          cache: npm
      - run: npm ci
      - run: npm run build -w @q-card/shared && npm run build -w web
      - id: deploy
        uses: cloudflare/wrangler-action@v4
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          command: pages deploy apps/web/dist/web/browser --project-name=${{ vars.PAGES_PROJECT }} --branch=${{ github.head_ref }}
      - name: Publish the preview URL
        run: echo "Preview $PREVIEW_URL" >> "$GITHUB_STEP_SUMMARY"
        env:
          PREVIEW_URL: ${{ steps.deploy.outputs.pages-deployment-alias-url || steps.deploy.outputs.deployment-url }}

  # Выкатка: миграции → API (Render) → ожидание нужной версии → фронт (Cloudflare Pages).
  deploy:
    needs: verify
    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    environment: production
    concurrency:
      group: deploy-production
      cancel-in-progress: false
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
          cache: npm
      - run: npm ci
      - name: Apply database migrations (Neon, direct connection)
        run: npm run db:migrate -w api
        env:
          DATABASE_URL_UNPOOLED: ${{ secrets.DATABASE_URL_UNPOOLED }}
      - name: Deploy API (Render deploy hook, this exact commit)
        run: curl -fsS -X POST "${RENDER_DEPLOY_HOOK_URL}&ref=${GITHUB_SHA}" > /dev/null
        env:
          RENDER_DEPLOY_HOOK_URL: ${{ secrets.RENDER_DEPLOY_HOOK_URL }}
      - name: Wait until the API serves this commit
        timeout-minutes: 21
        run: node scripts/wait-for-deploy.mjs
        env:
          HEALTH_URL: ${{ vars.API_URL }}/api/health
          EXPECTED_VERSION: ${{ github.sha }}
      - run: npm run build -w @q-card/shared && npm run build -w web
      - uses: cloudflare/wrangler-action@v4
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          command: pages deploy apps/web/dist/web/browser --project-name=${{ vars.PAGES_PROJECT }} --branch=main
```
Почему так: фронт выкатывается только после того, как API отдал нужный SHA, — новый фронт не встретит старый API; миграции обратно совместимы (DECISIONS §8), поэтому их применение до выкатки API безопасно. Защита веток требует только `verify`; `preview` и `deploy` в обязательные проверки не входят.

> **После ревью `security-reviewer` (2026-12-11):** все actions закреплены по полному SHA с комментарием версии (`checkout` v7.0.1, `setup-node` v7.2.0, `wrangler-action` v4.1.3), добавлен `.github/dependabot.yml` (обновление пинов `github-actions` раз в месяц); превью публикуется с `--branch=pr-<номер PR>` вместо `github.head_ref` — PR с головной веткой `main` иначе выкатил бы фронт в прод; Dependabot-PR превью не получают (нет секретов). Актуальный текст — в `.github/workflows/ci.yml`.

- [x] **Step 3: Проверить синтаксис workflow**

Run: `npx -y @action-validator/cli@0.6 .github/workflows/ci.yml` — если пакет недоступен, `npx -y yaml-lint .github/workflows/ci.yml`.
Expected: без ошибок. Окончательная проверка — запуск в GitHub (Task 10).

- [x] **Step 4: Checkpoint**

```bash
npm run format:check
git add scripts/wait-for-deploy.mjs .github/workflows/ci.yml
git commit -m "ci: deploy migrations, API and web from main, publish previews for pull requests"
git push
```

После задачи — ревью агентом `security-reviewer` (workflow деплоя, секреты, окружение `production`).

---

### Task 9: Аккаунты и секреты (выполняет пользователь)

**Files:** нет (изменения — во внешних сервисах). Если имена сервисов оказались заняты — Modify: `apps/web/src/environments/environment.ts`, `apps/api/test/create-test-app.ts`, `.env.example`, `docs/DEPLOY.md`.

- [x] **Step 1: Пользователь выполняет `docs/DEPLOY.md`, разделы 1–4.** Исполнитель не вводит токены, пароли и строки подключения — только подсказывает по шагам.

- [x] **Step 2: Проверить, что всё на месте (значения секретов не видны)**

```bash
gh secret list --repo pitvas/q-card
gh secret list --repo pitvas/q-card --env production
gh variable list --repo pitvas/q-card
```
Expected: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`; в `production` — `DATABASE_URL_UNPOOLED`, `RENDER_DEPLOY_HOOK_URL`; переменные `API_URL`, `PAGES_PROJECT`.

- [x] **Step 3: Если выданные имена отличаются от `q-card-api` / `q-card`** — заменить адреса в файлах из списка выше и Checkpoint: Факт: Render — `q-card-api` совпал; Pages — `q-card`, но домен `q-card-5gh.pages.dev` (в код не зашит, поправлены `docs/DEPLOY.md` и критерий, коммит `cd90ad9`).

```bash
npm test && npm run build && npm run format:check
git add apps/web/src/environments/environment.ts apps/api/test/create-test-app.ts .env.example docs/DEPLOY.md
git commit -m "chore: use the actual Render and Cloudflare Pages addresses"
git push
```

---

### Task 10: Закрытие этапа в два шага (правило `CLAUDE.md` для этапов с продовым критерием)

**Шаг А — до прода (без отдельной просьбы):**

- [x] **Step 1: Полная проверка с чистой установки**

Run: `rm -rf node_modules && npm ci && npm run format:check && npm run lint && npm test && npm run build && npm audit`
Expected: всё с кодом 0; `found 0 vulnerabilities`.

- [x] **Step 2: `/milestone-close M2`, часть без прода** — все пункты критерия, кроме продовых; `spec-guardian`, `security-reviewer` (итоговое состояние CORS и workflow), `ui-verifier` (локально). Отчёт пользователю: продовая часть ждёт переноса `dev` → `main`.

- [x] **Step 3: Pull request `m2-prod-skeleton` → `dev`**

Сначала записать в `.git/PR_BODY.md` (вне рабочего дерева, в коммит не попадёт): что сделано по задачам 1–8, вывод Step 1, находки ревьюеров и как они закрыты, строку `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.

```bash
gh pr create --base dev --head m2-prod-skeleton --title "feat: M2 production walking skeleton" --body-file .git/PR_BODY.md
gh pr checks --watch
```
Expected: `verify` и `preview` зелёные. Превью открывается, но показывает `API: unavailable`, пока API ни разу не выкачен (первый деплой — из `main`); это ожидаемо.

- [x] **Step 4: Слить в `dev`** при зелёных проверках: `gh pr merge --merge --delete-branch`.

**Шаг Б — после переноса `dev` → `main` по команде пользователя (это первая выкладка):**

- [x] **Step 5: Дождаться деплоя и проверить API**

```bash
gh run watch $(gh run list --branch main --limit 1 --json databaseId --jq '.[0].databaseId') --exit-status
curl -s -w ' %{http_code}\n' https://q-card-api.onrender.com/api/health
git fetch origin && git rev-parse origin/main
```
Expected: job `deploy` зелёный; `{"status":"ok","version":"<SHA main>","db":"ok"} 200`.

- [x] **Step 5a: Если сборка на Render упала из-за версии Node** (Render официально не перечисляет Node 26) — показать пользователю лог сборки и остановиться: понижение версии — это изменение решения §11 через `/decision`. — не понадобилось: Node 26 на Render собрался и стартовал.

- [x] **Step 5b: Если подключение к Neon падает с ошибкой `channel_binding`** — попросить пользователя проверить, что в `DATABASE_URL` на Render и в секрете `DATABASE_URL_UNPOOLED` нет `channel_binding`, а `sslmode=verify-full` на месте (`docs/DEPLOY.md`, раздел 1; с `sslmode=require` API в проде не стартует, DECISIONS §8), и перезапустить job `deploy`. — не понадобилось: миграция и API подключились к Neon с первого раза.

- [x] **Step 5c: `trust proxy = 1` на реальном Render.** Число прокси-хопов перед приложением в документации Render не подтверждено. В M2 нечего проверять снаружи: `req.ip` пока нигде не используется. Проверка переносится в M4 (`@nestjs/throttler`, 10 гостей/час с IP): там до включения лимитов добавляется временный лог `req.ip` + `X-Forwarded-For` и сверяется с реальным IP. Перенос записан в `docs/ROADMAP.md`, раздел M4. — перенесено в M4 (запись в `docs/ROADMAP.md`).

- [x] **Step 6: `/milestone-close M2`, продовая часть** — пункты критерия на публичных URL. Если что-то не прошло — исправление новой веткой `fix/<имя>` от `dev`.

---

## Критерий готовности M2

Из `docs/ROADMAP.md`: «публичный URL фронта показывает «API: ok, DB: ok»; push в `main` с зелёным CI сам выкатывает обе части».

- [x] `https://q-card-5gh.pages.dev` (Playwright, мобильный viewport) показывает `API: ok, DB: ok (<sha7>)`, где `<sha7>` — первые 7 символов `git rev-parse origin/main`; в консоли браузера нет ошибок (CORS в том числе).
- [x] `curl -s https://q-card-api.onrender.com/api/health` → `200`, `db: "ok"`, `version` равен SHA `main`.
- [x] Последний запуск CI на `main` (`gh run list --branch main --limit 1`) — `success`, job `deploy` выполнил все шаги: миграции, deploy hook, ожидание версии, `pages deploy`. Ручных деплоев не было.
- [x] В Neon есть таблица `app_meta` (видна в Neon Console → Tables) — миграции применены из CI.
- [x] Превью pull request открывается по адресу `pr-<номер>.q-card-5gh.pages.dev` и после первого деплоя API показывает `API: ok, DB: ok` (CORS для превью работает).
- [x] `npm ci && npm run format:check && npm run lint && npm test && npm run build` — зелёные; `npm audit` — `found 0 vulnerabilities`; `apps/api` на Vitest 5, без собственного Prettier и скрипта `format`, `@types/node` 26.

## От тебя

1. Зарегистрироваться в **Neon**, **Render** и **Cloudflare** (все — бесплатные тарифы; Neon Free и Cloudflare Free работают без карты, у Render документация прямо этого не утверждает — если какой-то сервис попросит карту, остановись и скажи мне: это противоречит решению «$0 без карты»).
2. Создать проект Neon, сервис Render и проект Cloudflare Pages по `docs/DEPLOY.md` (появится в Task 7).
3. Ввести секреты в GitHub командами `gh secret set` из `docs/DEPLOY.md` — сам я токены и строки подключения не ввожу.
4. Дать команду на перенос `dev` → `main` — это первая выкладка.


**Итог закрытия (2026-12-12).** Шаг A: PR #3 → `dev` (`c3d5f9d`). Шаг B: PR #4 → `main` (`ae1a00e`), CI run 48977569516 — `verify` и `deploy` зелёные (миграции, hook, ожидание версии, Pages). Прод: `https://q-card-5gh.pages.dev` и превью `pr-3` показывают `API: ok, DB: ok (ae1a00e)` без ошибок в консоли; `/api/health` → `200 {"status":"ok","version":"ae1a00e…","db":"ok"}`; в Neon (Postgres 18.7) есть `public.app_meta` и `drizzle.__drizzle_migrations`.
