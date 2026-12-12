# M4. Гостевое пространство и токены устройств — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task (M3–M14 — отдельный исполнитель на задачу, затем ревью соответствия и ревью качества; см. `CLAUDE.md`). Steps use checkbox (`- [ ]`) syntax for tracking.

> **Ветки и коммиты:** `main` ← `dev` ← `m4-guest-workspaces` (создана от `dev`). Исключение — Task 1: временный эндпоинт выкатывается раньше остального этапа, поэтому идёт отдельной веткой `chore/ip-probe` с собственным pull request в `dev`. Она создаётся от ветки этапа после коммита плана, чтобы запись DECISIONS об эндпоинте попала в `dev` и на прод вместе с ним; Task 2 вливает `dev` обратно в ветку этапа (`git merge`, не rebase). В шаге «Checkpoint» исполнитель запускает проверки задачи и при зелёных проверках делает коммит; в коммит — только файлы задачи (`git add <файлы>`), после коммита — `git push`. Перенос `dev` в `main` — только по команде пользователя (в этапе их два: после Task 1 и после закрытия).

> **Модель исполнителей:** все задачи — `sonnet`. Если исполнитель вернул «заблокирован» из-за сложности — повторить на модели сессии. Задачу 1 (новый публичный маршрут) и задачи 4–6 (токен, guard, лимиты) после ревью проверяет `security-reviewer`, задачу 7 (Dexie) — `sync-reviewer`.

**Goal:** у каждого посетителя своё пространство на сервере: `POST /api/workspaces` выдаёт токен устройства, остальные маршруты требуют `Authorization: Bearer`, лимиты запросов защищают публичное демо; клиент создаёт пространство при первом визите и хранит токен в IndexedDB.

**Architecture:** Сервер: таблицы `workspaces` и `devices` (в `devices` — SHA-256-хэш токена). Два глобальных guard в порядке объявления: `AppThrottlerGuard` (наследник `ThrottlerGuard`: потолок `ip` 300/мин на все запросы; лимит `device` 120/мин по хэшу токена, когда он есть; лимит `guest` 10/час по IP только на создании пространства; на 429 всегда ставит `Retry-After`) и `DeviceAuthGuard` (Bearer → устройство; `@Public()` — исключения; раз в час обновляет `devices.last_seen_at` и `workspaces.last_active_at`). Ошибки 401 — тело `{ code, message }` со схемой в `packages/shared`. Клиент: Dexie-база `q-card` с таблицей `session`; `SessionService` отдаёт токен (из базы или создаёт пространство, один запрос на все параллельные вызовы); функциональный интерсептор подставляет токен в запросы к API, кроме публичных, и на `401 workspace_not_found` один раз пересоздаёт пространство и повторяет запрос (сообщение пользователю и очистка локальной копии — M12). Создание пространства запускается при старте в фоне и не блокирует отрисовку (Render просыпается до минуты, DECISIONS §8).

**Tech Stack:** NestJS 12.6, `@nestjs/throttler` 6.8.0, Drizzle `1.0.0-rc.6` (PGlite / node-postgres), `node:crypto`, Zod 4; Angular 22.3, Dexie 4.4.7, `fake-indexeddb` 6.2.9 (unit-тесты), Playwright 1.66.

**Контекст для исполнителя:**
- Рабочая директория: `/Users/piotr/Desktop/q-card`. Команды — из корня, если не сказано иное. Порт 3000 может занимать чужой процесс — не трогать его; e2e используют 3100/4300.
- Факты проверены 2026-12-12 агентом `docs-researcher` пробными прогонами:
  - `@nestjs/throttler@6.8.0` поддерживает Nest 12 (peer `^12.0.0`), пакет CJS — именованные импорты из ESM работают. `ttl` — миллисекунды. Именованные throttler'ы применяются ко всем маршрутам; `skipIf(context)` и `getTracker(req, context)` задаются на каждый throttler; `getTracker` throttler'а важнее метода guard. На 429 guard ставит `Retry-After<суффикс>`, где суффикс — `-<имя>` для любого имени, кроме `default`; поэтому `AppThrottlerGuard` сам ставит обычный `Retry-After` (DECISIONS §8: «Ответ 429 + Retry-After»). `ThrottlerLimitDetail.timeToBlockExpire` — секунды. Хранилище по умолчанию — in-memory (Render Free — один инстанс; перезапуск сбрасывает счётчики, это принято).
  - Несколько `APP_GUARD` в одном модуле выполняются в порядке объявления. `UnauthorizedException({ code, message })` отдаёт ровно этот объект телом ответа, статус 401.
  - Express 5 с `trust proxy = N` доверяет N ближайшим узлам и берёт `req.ip` из N-й записи `X-Forwarded-For` справа (если записей меньше — самую дальнюю). Task 1 выяснил на проде: N = 3 (клиент → Cloudflare → балансировщик Render, DECISIONS §8).
  - Drizzle rc.6: `uuid().primaryKey().defaultRandom()` → `gen_random_uuid()` (работает в PGlite 0.6.3 без расширений); `timestamp(name, { withTimezone: true })`; `.references(() => t.id, { onDelete: 'cascade' })`; третий аргумент `pgTable` — функция, возвращающая объект с индексами.
  - Dexie 4.4.7 (Apache-2.0, ESM, тип `EntityTable`); `fake-indexeddb` 6.2.9 (Apache-2.0, `import 'fake-indexeddb/auto'`); в `@angular/build:unit-test` опция `setupFiles` (массив путей).
- Решения: DECISIONS §4 (токен 256 бит в `Authorization: Bearer`, в базе SHA-256-хэш, cookie нет), §7 (`workspaces`, `devices`, `touched_at`; удаление пространства каскадом по `workspace_id`), §8 («Лимиты и защита»: 120 запросов/мин на устройство, потолок 300/мин с IP на все запросы, создание гостя 10/час с IP, 429 + `Retry-After`, `trust proxy`; ответ `401 { code, message }` с кодами `missing_token`/`workspace_not_found`, публичные маршруты `GET /api/health` и `POST /api/workspaces`, `GET /api/workspaces/current` → `{ id, createdAt }`; «Автоудаление»: `last_active_at` не чаще раза в час на устройство; проверка `trust proxy` временным эндпоинтом), §9 (Playwright 2–3 сценария — новый сценарий не добавляем, расширяем существующий).
- Вне M4 (не делать): баннер гостя, сообщение «пространство удалено» и очистка локальной копии при `workspace_not_found` (M12), очистка пустышек и предохранитель размера БД (M12), выставление `touched_at` (ROADMAP M5).

---

## Карта файлов

```
q-card/
├─ packages/shared/src/
│  ├─ workspace.ts (+ .spec.ts)            # схемы ответов, формат токена, коды ошибок 401
│  └─ index.ts                             # экспорт
├─ apps/api/
│  ├─ package.json                         # + @nestjs/throttler
│  ├─ drizzle/<timestamp>_guest_workspaces/ # новая миграция (генерируется)
│  ├─ src/
│  │  ├─ app.module.ts                     # ThrottlerModule, WorkspacesModule, APP_GUARD ×2
│  │  ├─ db/schema.ts                      # + workspaces, devices
│  │  ├─ debug/debug-ip.controller.ts      # ВРЕМЕННО: Task 1, удаляется в Task 10
│  │  ├─ health/health.controller.ts       # + @Public()
│  │  ├─ auth/device-token.ts (+ .spec.ts) # генерация, хэш, разбор Bearer
│  │  ├─ auth/public.decorator.ts          # @Public()
│  │  ├─ auth/device-auth.guard.ts         # глобальный guard
│  │  ├─ auth/current-auth.decorator.ts    # @CurrentAuth()
│  │  ├─ http/throttling.ts (+ .spec.ts)   # throttler'ы, AppThrottlerGuard, @GuestCreationLimit()
│  │  └─ workspaces/workspaces.{module,service,controller}.ts
│  └─ test/
│     ├─ debug-ip.e2e-spec.ts              # ВРЕМЕННО: Task 1, удаляется в Task 10
│     ├─ workspaces.e2e-spec.ts            # пространство, guard, активность
│     └─ throttling.e2e-spec.ts            # лимиты и Retry-After
└─ apps/web/
   ├─ package.json                         # + dexie, fake-indexeddb (dev)
   ├─ angular.json                         # test.options.setupFiles
   ├─ src/test-setup.ts                    # fake-indexeddb/auto
   ├─ src/app/core/local-db.ts             # Dexie-база и токен LOCAL_DB
   ├─ src/app/core/session.service.ts (+ .spec.ts)
   ├─ src/app/core/auth.interceptor.ts (+ .spec.ts)
   ├─ src/app/app.config.ts                # интерсептор, фоновое создание пространства
   └─ e2e/shell.e2e.ts                     # сценарий 1 проверяет пространство
```

---

### Task 1: Временный эндпоинт `GET /api/debug/ip` (отдельный релиз)

**Ветка:** `chore/ip-probe` от `m4-guest-workspaces` на последнем docs-коммите плана (`docs: resolve the M4 plan review findings` или позже, если план правился), до любых задач кода: так в `dev` уходят эндпоинт и записи DECISIONS/ROADMAP/плана, которые его описывают.

**Files:**
- Create: `apps/api/src/debug/debug-ip.controller.ts`, `apps/api/test/debug-ip.e2e-spec.ts`
- Modify: `apps/api/src/app.module.ts`

- [x] **Step 1: Ветка**

```bash
git fetch origin && git switch m4-guest-workspaces && git pull --ff-only
git log --oneline origin/dev..HEAD   # только docs-коммиты плана и решений, без кода
git switch -c chore/ip-probe
```

- [x] **Step 2: Тест** — `apps/api/test/debug-ip.e2e-spec.ts`:

```ts
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp } from './create-test-app.js';

describe('GET /api/debug/ip (e2e, temporary)', () => {
  let app: NestExpressApplication;

  beforeEach(async () => {
    app = await createTestApp();
  });

  afterEach(async () => {
    await app.close();
  });

  it('echoes the client IP chosen by trust proxy and the raw forwarding headers', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/debug/ip')
      .set('X-Forwarded-For', '198.51.100.7, 203.0.113.9')
      .set('CF-Connecting-IP', '203.0.113.9')
      .expect(200);
    expect(response.body).toEqual({
      ip: '203.0.113.9',
      forwardedFor: '198.51.100.7, 203.0.113.9',
      cfConnectingIp: '203.0.113.9',
    });
  });
});
```

- [x] **Step 3: Запустить — падает**

Run: `npm run build -w @q-card/shared && npm run test:e2e -w api`
Expected: FAIL — `expected 404 to be 200` (маршрута нет).

- [x] **Step 4: Реализация** — `apps/api/src/debug/debug-ip.controller.ts`:

```ts
import { Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';

/**
 * ВРЕМЕННО (DECISIONS §8, M4): проверка `trust proxy` на настоящем Render до включения лимитов по IP.
 * Отдаёт запросившему только его собственные адрес и заголовки. Удаляется в конце M4.
 */
@Controller('debug')
export class DebugIpController {
  @Get('ip')
  ip(@Req() request: Request): {
    ip: string | null;
    forwardedFor: string | null;
    cfConnectingIp: string | null;
  } {
    return {
      ip: request.ip ?? null,
      forwardedFor: header(request, 'x-forwarded-for'),
      cfConnectingIp: header(request, 'cf-connecting-ip'),
    };
  }
}

function header(request: Request, name: string): string | null {
  const value = request.headers[name];
  return Array.isArray(value) ? value.join(', ') : (value ?? null);
}
```

В `apps/api/src/app.module.ts`: `import { DebugIpController } from './debug/debug-ip.controller.js';` и `controllers: [HealthController, DebugIpController],`.

- [x] **Step 5: Запустить — проходит**

Run: `npm run test:e2e -w api`
Expected: все e2e API проходят (7 прежних + 1).

- [x] **Step 6: Checkpoint и pull request в `dev`**

```bash
npm run format:check && npm run lint && npm test && npm run build
git add apps/api/src/debug/debug-ip.controller.ts apps/api/test/debug-ip.e2e-spec.ts apps/api/src/app.module.ts
git commit -m "feat(api): add a temporary endpoint to check trust proxy on Render"
git push -u origin chore/ip-probe
gh pr create --base dev --title "feat(api): temporary trust proxy probe" --body-file <тело с пояснением и ссылкой на DECISIONS §8>
gh pr checks --watch && gh pr merge --merge --delete-branch
```

Перед слиянием — `security-reviewer` на эндпоинт (отдаёт только адрес и заголовки самого запроса, без логов и хранения).

- [x] **Step 7: Выкатка — команда пользователя.** Координатор просит пользователя перенести `dev` → `main` (PR `release: trust proxy probe`). После его команды: PR, `gh pr checks --watch`, слияние, ожидание job `deploy`, проверка `curl -s https://q-card-api.onrender.com/api/health` → `version` = SHA слияния.

- [x] **Step 8: Проверка на проде** (координатор, не исполнитель):

```bash
curl -4 -s https://q-card-5gh.pages.dev/cdn-cgi/trace | grep '^ip='
curl -4 -s https://q-card-api.onrender.com/api/debug/ip
curl -4 -s -H 'X-Forwarded-For: 198.51.100.7' https://q-card-api.onrender.com/api/debug/ip
```

`/cdn-cgi/trace` своего сайта на Cloudflare Pages показывает настоящий IP клиента без обращения к сторонним сервисам. Expected: в обоих ответах `ip` равен IP из trace; во втором `forwardedFor` начинается с `198.51.100.7`, но `ip` не `198.51.100.7`. Записать оба ответа (без IP пользователя — заменить на `<client>`) в отчёт задачи.

Если `ip` не совпал с настоящим: найти позицию настоящего IP в `forwardedFor`, считая справа (последняя запись — 1). Значение `trust proxy` = эта позиция. Изменение `app.set('trust proxy', N)` в `configure-app.ts`, ожидания в тестах, которые подставляют адрес через `X-Forwarded-For` (`test/http.e2e-spec.ts`, `test/debug-ip.e2e-spec.ts`, а если Task 6 уже написан — `test/throttling.e2e-spec.ts`: при N хопах адрес клиента — N-я запись справа), и текст DECISIONS §8 — через `/decision` и отдельный коммит в Task 2. Если настоящего IP в цепочке нет вовсе, а `cfConnectingIp` совпадает — остановиться и вынести пользователю выбор (доверять `CF-Connecting-IP` небезопасно, если запрос может прийти на Render мимо Cloudflare).

---

### Task 2: Ветка этапа получает эндпоинт и результат проверки

**Ветка:** `m4-guest-workspaces`.

- [x] **Step 1: Влить `dev`**

```bash
git switch m4-guest-workspaces && git pull --ff-only origin m4-guest-workspaces
git fetch origin && git merge --no-edit origin/dev
npm run build -w @q-card/shared && npm run test:e2e -w api
git push
```
Expected: merge без конфликтов; e2e API проходят (включая `debug-ip`).

- [x] **Step 2: Результат проверки.** Если Task 1 Step 8 подтвердил `trust proxy = 1` — шаг пустой, отметить «подтверждено: <дата>, ответы в отчёте Task 1». Иначе — правка из Task 1 Step 8 (`configure-app.ts`, `test/http.e2e-spec.ts`, `test/debug-ip.e2e-spec.ts`, DECISIONS через `/decision`; Task 6 тогда пишет `throttling.e2e-spec.ts` под N хопов), проверки и коммит `fix(api): trust <N> proxy hops on Render`.

---

### Task 3: Контракты пространства в `packages/shared`

**Files:**
- Create: `packages/shared/src/workspace.ts`, `packages/shared/src/workspace.spec.ts`
- Modify: `packages/shared/src/index.ts`

- [x] **Step 1: Тест** — `packages/shared/src/workspace.spec.ts`:

```ts
import {
  authErrorSchema,
  createWorkspaceResponseSchema,
  currentWorkspaceResponseSchema,
  DEVICE_TOKEN_PATTERN,
} from './workspace.js';

const TOKEN = 'a'.repeat(43);

describe('workspace contracts', () => {
  it('accepts a 256-bit base64url device token only', () => {
    expect(DEVICE_TOKEN_PATTERN.test(TOKEN)).toBe(true);
    expect(DEVICE_TOKEN_PATTERN.test('A-_0'.repeat(10) + 'abc')).toBe(true);
    expect(DEVICE_TOKEN_PATTERN.test('a'.repeat(42))).toBe(false);
    expect(DEVICE_TOKEN_PATTERN.test('a'.repeat(44))).toBe(false);
    expect(DEVICE_TOKEN_PATTERN.test('a'.repeat(42) + '=')).toBe(false);
    expect(DEVICE_TOKEN_PATTERN.test('a'.repeat(42) + '+')).toBe(false);
  });

  it('parses the create-workspace response', () => {
    expect(createWorkspaceResponseSchema.parse({ token: TOKEN })).toEqual({ token: TOKEN });
    expect(() => createWorkspaceResponseSchema.parse({ token: 'short' })).toThrow();
  });

  it('parses the current-workspace response', () => {
    const body = { id: '0b9c1f2e-3d4a-4b5c-8d6e-7f8091a2b3c4', createdAt: '2026-12-12T10:00:00.000Z' };
    expect(currentWorkspaceResponseSchema.parse(body)).toEqual(body);
    expect(() => currentWorkspaceResponseSchema.parse({ ...body, id: 'nope' })).toThrow();
    expect(() => currentWorkspaceResponseSchema.parse({ ...body, createdAt: 'yesterday' })).toThrow();
  });

  it('knows the 401 error codes', () => {
    expect(authErrorSchema.parse({ code: 'missing_token', message: 'x' }).code).toBe('missing_token');
    expect(authErrorSchema.parse({ code: 'workspace_not_found', message: 'x' }).code).toBe(
      'workspace_not_found',
    );
    expect(() => authErrorSchema.parse({ code: 'other', message: 'x' })).toThrow();
  });
});
```

- [x] **Step 2: Запустить — падает**

Run: `npm test -w @q-card/shared`
Expected: FAIL — `Cannot find module './workspace.js'`.

- [x] **Step 3: Реализация** — `packages/shared/src/workspace.ts`:

```ts
import * as z from 'zod';

/** Токен устройства: 32 случайных байта в base64url без `=` (DECISIONS §4). */
export const DEVICE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export const deviceTokenSchema = z.string().regex(DEVICE_TOKEN_PATTERN);

/** `POST /api/workspaces` → 201: новое гостевое пространство и токен этого устройства. */
export const createWorkspaceResponseSchema = z.object({ token: deviceTokenSchema });
export type CreateWorkspaceResponse = z.infer<typeof createWorkspaceResponseSchema>;

/** `GET /api/workspaces/current` → 200: пространство, к которому привязан токен. */
export const currentWorkspaceResponseSchema = z.object({
  id: z.uuid(),
  createdAt: z.iso.datetime(),
});
export type CurrentWorkspaceResponse = z.infer<typeof currentWorkspaceResponseSchema>;

/**
 * Тело ответа 401. `missing_token` — нет заголовка или он не в формате `Bearer <токен>`;
 * `workspace_not_found` — токен неизвестен (устройство или всё пространство удалено, DECISIONS §8).
 */
export const AUTH_ERROR_CODES = ['missing_token', 'workspace_not_found'] as const;
export const authErrorSchema = z.object({
  code: z.enum(AUTH_ERROR_CODES),
  message: z.string(),
});
export type AuthError = z.infer<typeof authErrorSchema>;
```

`packages/shared/src/index.ts` — добавить:

```ts
export {
  AUTH_ERROR_CODES,
  authErrorSchema,
  createWorkspaceResponseSchema,
  currentWorkspaceResponseSchema,
  DEVICE_TOKEN_PATTERN,
  deviceTokenSchema,
  type AuthError,
  type CreateWorkspaceResponse,
  type CurrentWorkspaceResponse,
} from './workspace.js';
```

- [x] **Step 4: Запустить — проходит**

Run: `npm test -w @q-card/shared && npm run build -w @q-card/shared`
Expected: тесты shared проходят (4 + 4), сборка без ошибок.

- [x] **Step 5: Checkpoint**

```bash
npm run format:check && npm run lint -w @q-card/shared && npm test -w @q-card/shared
git add packages/shared/src/workspace.ts packages/shared/src/workspace.spec.ts packages/shared/src/index.ts
git commit -m "feat(shared): add workspace and device token contracts"
git push
```

---

### Task 4: Таблицы `workspaces` и `devices`, токен устройства

**Files:**
- Modify: `apps/api/src/db/schema.ts`
- Create: `apps/api/drizzle/<timestamp>_guest_workspaces/{migration.sql,snapshot.json}` (генерируется), `apps/api/src/auth/device-token.ts`, `apps/api/src/auth/device-token.spec.ts`

- [x] **Step 1: Тест токена** — `apps/api/src/auth/device-token.spec.ts`:

```ts
import { DEVICE_TOKEN_PATTERN } from '@q-card/shared';
import { generateDeviceToken, hashDeviceToken, parseBearer } from './device-token.js';

describe('device token', () => {
  it('generates 256-bit base64url tokens that never repeat', () => {
    const tokens = new Set(Array.from({ length: 100 }, () => generateDeviceToken()));
    expect(tokens.size).toBe(100);
    for (const token of tokens) expect(token).toMatch(DEVICE_TOKEN_PATTERN);
  });

  it('hashes with SHA-256 into 64 hex chars, deterministically', () => {
    const token = generateDeviceToken();
    expect(hashDeviceToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashDeviceToken(token)).toBe(hashDeviceToken(token));
    expect(hashDeviceToken(token)).not.toBe(hashDeviceToken(generateDeviceToken()));
    // Известный вектор: sha256("abc").
    expect(hashDeviceToken('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('extracts a well-formed bearer token and rejects everything else', () => {
    const token = 'a'.repeat(43);
    expect(parseBearer(`Bearer ${token}`)).toBe(token);
    expect(parseBearer(`bearer ${token}`)).toBe(token);
    expect(parseBearer(undefined)).toBeNull();
    expect(parseBearer('')).toBeNull();
    expect(parseBearer(token)).toBeNull();
    expect(parseBearer(`Basic ${token}`)).toBeNull();
    expect(parseBearer(`Bearer ${token} extra`)).toBeNull();
    expect(parseBearer(`Bearer  ${token}`)).toBeNull();
    expect(parseBearer('Bearer short')).toBeNull();
  });
});
```

- [x] **Step 2: Запустить — падает**

Run: `npm test -w api`
Expected: FAIL — `Cannot find module './device-token.js'`.

- [x] **Step 3: Реализация** — `apps/api/src/auth/device-token.ts`:

```ts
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
```

- [x] **Step 4: Запустить — проходит** (`npm test -w api`).

- [x] **Step 5: Схема** — `apps/api/src/db/schema.ts` целиком:

```ts
import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/** Служебные значения сервера, например `last_cleanup_at` (DECISIONS §7). */
export const appMeta = pgTable('app_meta', {
  key: text().primaryKey(),
  value: text().notNull(),
});

const timestamptz = (name: string) => timestamp(name, { withTimezone: true });

/**
 * Пространство гостя или аккаунта (DECISIONS §7). `touched_at` — первое собственное действие
 * (выставляется с M5); `last_active_at` — для удаления гостей после 90 дней без активности.
 */
export const workspaces = pgTable('workspaces', {
  id: uuid().primaryKey().defaultRandom(),
  createdAt: timestamptz('created_at').notNull().defaultNow(),
  touchedAt: timestamptz('touched_at'),
  lastActiveAt: timestamptz('last_active_at').notNull().defaultNow(),
});

/** Устройство пространства: в базе только SHA-256 его токена (DECISIONS §4). */
export const devices = pgTable(
  'devices',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    lastSeenAt: timestamptz('last_seen_at').notNull().defaultNow(),
  },
  // Удаление пространства каскадом ищет его устройства — без индекса это полный проход таблицы.
  (table) => ({ workspaceIdx: index('devices_workspace_id_idx').on(table.workspaceId) }),
);
```

Если тип третьего аргумента в rc.6 требует массив (`tsc` ругается) — вернуть `[index('devices_workspace_id_idx').on(table.workspaceId)]` и сообщить.

- [x] **Step 6: Миграция**

```bash
npm run db:generate -w api -- --name guest_workspaces
ls apps/api/drizzle
cat apps/api/drizzle/*_guest_workspaces/migration.sql
```
Expected: новая папка `<timestamp>_guest_workspaces` рядом с `20261211195015_init`; в SQL — `CREATE TABLE "workspaces"` (`gen_random_uuid()`, `timestamp with time zone`, `DEFAULT now()`), `CREATE TABLE "devices"` с `UNIQUE("token_hash")`, внешний ключ `ON DELETE cascade` и `CREATE INDEX "devices_workspace_id_idx"`. Ничего, кроме этих двух таблиц, индекса и ключа. Файлы миграции после коммита не меняются (CLAUDE.md).

- [x] **Step 7: Миграция применяется на PGlite**

Run: `npm test -w api && npm run test:e2e -w api`
Expected: все проходят (тесты поднимают PGlite в памяти и применяют обе миграции).

- [x] **Step 8: Checkpoint**

```bash
npm run format:check && npm run lint -w api && npm test -w api && npm run test:e2e -w api && npm run build -w api
git add apps/api/src/db/schema.ts apps/api/drizzle apps/api/src/auth/device-token.ts apps/api/src/auth/device-token.spec.ts
git commit -m "feat(api): add workspaces and devices tables and device tokens"
git push
```

---

### Task 5: Пространство, guard и активность

**Files:**
- Create: `apps/api/src/auth/public.decorator.ts`, `apps/api/src/auth/current-auth.decorator.ts`, `apps/api/src/auth/device-auth.guard.ts`, `apps/api/src/workspaces/workspaces.service.ts`, `apps/api/src/workspaces/workspaces.controller.ts`, `apps/api/src/workspaces/workspaces.module.ts`, `apps/api/test/workspaces.e2e-spec.ts`
- Modify: `apps/api/src/app.module.ts`, `apps/api/src/health/health.controller.ts`, `apps/api/src/debug/debug-ip.controller.ts`

- [x] **Step 1: Тесты** — `apps/api/test/workspaces.e2e-spec.ts`:

```ts
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  authErrorSchema,
  createWorkspaceResponseSchema,
  currentWorkspaceResponseSchema,
} from '@q-card/shared';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { hashDeviceToken } from '../src/auth/device-token.js';
import type { Database } from '../src/db/connection.js';
import { DATABASE } from '../src/db/database.module.js';
import { devices, workspaces } from '../src/db/schema.js';
import { createTestApp } from './create-test-app.js';

describe('Workspaces and device auth (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;

  beforeEach(async () => {
    app = await createTestApp();
    db = app.get<Database>(DATABASE);
  });

  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  async function createWorkspace(): Promise<string> {
    const response = await http().post('/api/workspaces').expect(201);
    return createWorkspaceResponseSchema.parse(response.body).token;
  }

  const current = (token?: string) => {
    const req = http().get('/api/workspaces/current');
    return token === undefined ? req : req.set('Authorization', `Bearer ${token}`);
  };

  it('creates a workspace and stores only the hash of the device token', async () => {
    const token = await createWorkspace();
    const rows = await db.select().from(devices);
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).toBe(hashDeviceToken(token));
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  it('returns the workspace of the token', async () => {
    const token = await createWorkspace();
    const response = await current(token).expect(200);
    const body = currentWorkspaceResponseSchema.parse(response.body);
    const [device] = await db.select().from(devices);
    expect(body.id).toBe(device.workspaceId);
  });

  it('keeps workspaces apart', async () => {
    const first = currentWorkspaceResponseSchema.parse((await current(await createWorkspace())).body);
    const second = currentWorkspaceResponseSchema.parse(
      (await current(await createWorkspace())).body,
    );
    expect(first.id).not.toBe(second.id);
  });

  it.each([
    ['no header', undefined],
    ['a malformed header', 'Token abc'],
    ['a short token', 'Bearer short'],
  ])('rejects a request with %s as missing_token', async (_case, header) => {
    const req = http().get('/api/workspaces/current');
    const response = await (header ? req.set('Authorization', header) : req).expect(401);
    expect(authErrorSchema.parse(response.body).code).toBe('missing_token');
  });

  it('rejects a well-formed unknown token as workspace_not_found', async () => {
    await createWorkspace();
    const response = await current('b'.repeat(43)).expect(401);
    expect(authErrorSchema.parse(response.body).code).toBe('workspace_not_found');
  });

  it('rejects the token of a deleted workspace', async () => {
    const token = await createWorkspace();
    await db.delete(workspaces);
    expect(await db.select().from(devices)).toHaveLength(0);
    const response = await current(token).expect(401);
    expect(authErrorSchema.parse(response.body).code).toBe('workspace_not_found');
  });

  it('keeps health and workspace creation public', async () => {
    await http().get('/api/health').expect(200);
    await http().post('/api/workspaces').expect(201);
  });

  it('records activity at most once an hour per device', async () => {
    const token = await createWorkspace();
    const [device] = await db.select().from(devices);
    const twoHoursAgo = new Date(Date.now() - 2 * 3_600_000);
    await db.update(devices).set({ lastSeenAt: twoHoursAgo }).where(eq(devices.id, device.id));
    await db
      .update(workspaces)
      .set({ lastActiveAt: twoHoursAgo })
      .where(eq(workspaces.id, device.workspaceId));

    await current(token).expect(200);
    const [seen] = await db.select().from(devices);
    const [active] = await db.select().from(workspaces);
    expect(seen.lastSeenAt.getTime()).toBeGreaterThan(twoHoursAgo.getTime());
    expect(active.lastActiveAt.getTime()).toBe(seen.lastSeenAt.getTime());

    await current(token).expect(200);
    const [again] = await db.select().from(devices);
    expect(again.lastSeenAt.getTime()).toBe(seen.lastSeenAt.getTime());
  });
});
```

- [x] **Step 2: Запустить — падает**

Run: `npm run test:e2e -w api`
Expected: FAIL — `POST /api/workspaces` отвечает 404.

- [x] **Step 3: Декораторы**

`apps/api/src/auth/public.decorator.ts`:

```ts
import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'q-card:isPublic';

/** Маршрут без токена устройства: здоровье API и создание пространства. Всё остальное — только с токеном. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
```

`apps/api/src/auth/current-auth.decorator.ts`:

```ts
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
```

- [x] **Step 4: Сервис** — `apps/api/src/workspaces/workspaces.service.ts`:

```ts
import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { generateDeviceToken, hashDeviceToken } from '../auth/device-token.js';
import type { Database } from '../db/connection.js';
import { DATABASE } from '../db/database.module.js';
import { devices, workspaces } from '../db/schema.js';

/** `last_active_at` обновляется не чаще раза в час на устройство (DECISIONS §8). */
export const ACTIVITY_INTERVAL_MS = 3_600_000;

export interface DeviceRecord {
  deviceId: string;
  workspaceId: string;
  lastSeenAt: Date;
}

@Injectable()
export class WorkspacesService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /** Новое гостевое пространство с одним устройством; токен возвращается один раз и не хранится. */
  async create(): Promise<string> {
    const token = generateDeviceToken();
    await this.db.transaction(async (tx) => {
      const [workspace] = await tx.insert(workspaces).values({}).returning({ id: workspaces.id });
      await tx
        .insert(devices)
        .values({ workspaceId: workspace.id, tokenHash: hashDeviceToken(token) });
    });
    return token;
  }

  async findDevice(token: string): Promise<DeviceRecord | null> {
    const [row] = await this.db
      .select({
        deviceId: devices.id,
        workspaceId: devices.workspaceId,
        lastSeenAt: devices.lastSeenAt,
      })
      .from(devices)
      .where(eq(devices.tokenHash, hashDeviceToken(token)))
      .limit(1);
    return row ?? null;
  }

  /** Отмечает активность устройства и пространства, если прошло больше часа с прошлой отметки. */
  async recordActivity(device: DeviceRecord, now = new Date()): Promise<void> {
    if (now.getTime() - device.lastSeenAt.getTime() < ACTIVITY_INTERVAL_MS) return;
    await this.db.transaction(async (tx) => {
      await tx.update(devices).set({ lastSeenAt: now }).where(eq(devices.id, device.deviceId));
      await tx
        .update(workspaces)
        .set({ lastActiveAt: now })
        .where(eq(workspaces.id, device.workspaceId));
    });
  }

  async getById(workspaceId: string): Promise<{ id: string; createdAt: Date }> {
    const [row] = await this.db
      .select({ id: workspaces.id, createdAt: workspaces.createdAt })
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId))
      .limit(1);
    if (!row) throw new Error(`Workspace ${workspaceId} disappeared during the request`);
    return row;
  }
}
```

Если `values({})` в rc.6 не компилируется или не вставляет строку со значениями по умолчанию — заменить на `values({ lastActiveAt: new Date() })` и сообщить.

- [x] **Step 5: Guard** — `apps/api/src/auth/device-auth.guard.ts`:

```ts
import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthError } from '@q-card/shared';
import { WorkspacesService } from '../workspaces/workspaces.service.js';
import type { AuthenticatedRequest } from './current-auth.decorator.js';
import { parseBearer } from './device-token.js';
import { IS_PUBLIC } from './public.decorator.js';

/** Глобальный guard: каждый маршрут, кроме `@Public()`, требует токен устройства (DECISIONS §4). */
@Injectable()
export class DeviceAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly workspaces: WorkspacesService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = parseBearer(request.headers.authorization);
    if (!token) {
      throw new UnauthorizedException({
        code: 'missing_token',
        message: 'Authorization: Bearer <device token> is required',
      } satisfies AuthError);
    }
    const device = await this.workspaces.findDevice(token);
    if (!device) {
      throw new UnauthorizedException({
        code: 'workspace_not_found',
        message: 'The device token is unknown or its workspace was deleted',
      } satisfies AuthError);
    }
    await this.workspaces.recordActivity(device);
    request.auth = { deviceId: device.deviceId, workspaceId: device.workspaceId };
    return true;
  }
}
```

- [x] **Step 6: Контроллер и модуль**

`apps/api/src/workspaces/workspaces.controller.ts`:

```ts
import { Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import type { CreateWorkspaceResponse, CurrentWorkspaceResponse } from '@q-card/shared';
import { CurrentAuth, type DeviceAuth } from '../auth/current-auth.decorator.js';
import { Public } from '../auth/public.decorator.js';
import { WorkspacesService } from './workspaces.service.js';

@Controller('workspaces')
export class WorkspacesController {
  constructor(private readonly workspaces: WorkspacesService) {}

  /** Гостевое пространство при первом визите (DECISIONS §4). Лимит по IP добавляет Task 6. */
  @Public()
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(): Promise<CreateWorkspaceResponse> {
    return { token: await this.workspaces.create() };
  }

  @Get('current')
  async current(@CurrentAuth() auth: DeviceAuth): Promise<CurrentWorkspaceResponse> {
    const workspace = await this.workspaces.getById(auth.workspaceId);
    return { id: workspace.id, createdAt: workspace.createdAt.toISOString() };
  }
}
```

`apps/api/src/workspaces/workspaces.module.ts`:

```ts
import { Module } from '@nestjs/common';
import { WorkspacesController } from './workspaces.controller.js';
import { WorkspacesService } from './workspaces.service.js';

@Module({
  controllers: [WorkspacesController],
  providers: [WorkspacesService],
  exports: [WorkspacesService],
})
export class WorkspacesModule {}
```

`apps/api/src/app.module.ts` целиком:

```ts
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { DeviceAuthGuard } from './auth/device-auth.guard.js';
import { EnvModule } from './config/env.module.js';
import { DatabaseModule } from './db/database.module.js';
import { DebugIpController } from './debug/debug-ip.controller.js';
import { HealthController } from './health/health.controller.js';
import { HealthService } from './health/health.service.js';
import { WorkspacesModule } from './workspaces/workspaces.module.js';

@Module({
  imports: [EnvModule, DatabaseModule, WorkspacesModule],
  controllers: [HealthController, DebugIpController],
  providers: [HealthService, { provide: APP_GUARD, useClass: DeviceAuthGuard }],
})
export class AppModule {}
```

`@Public()` — на класс `HealthController` и на класс `DebugIpController` (импорт `../auth/public.decorator.js`).

- [x] **Step 7: Запустить — проходит**

Run: `npm run build -w @q-card/shared && npm test -w api && npm run test:e2e -w api`
Expected: все проходят, включая 10 новых в `workspaces.e2e-spec.ts`; прежние health/http/debug-ip без изменений.

- [x] **Step 8: Checkpoint**

```bash
npm run format:check && npm run lint -w api && npm test -w api && npm run test:e2e -w api && npm run build -w api
git add apps/api/src/auth apps/api/src/workspaces apps/api/src/app.module.ts apps/api/src/health/health.controller.ts apps/api/src/debug/debug-ip.controller.ts apps/api/test/workspaces.e2e-spec.ts
git commit -m "feat(api): create guest workspaces and require device tokens"
git push
```

Затем — `security-reviewer` на задачи 4–5.

---

### Task 6: Лимиты запросов

**Files:**
- Modify: `apps/api/package.json` (через npm), `package-lock.json`, `apps/api/src/app.module.ts`, `apps/api/src/workspaces/workspaces.controller.ts`
- Create: `apps/api/src/http/client-key.ts`, `apps/api/src/http/client-key.spec.ts`, `apps/api/src/http/throttling.ts`, `apps/api/test/throttling.e2e-spec.ts`

- [x] **Step 0: Ключ лимита по адресу (TDD).** DECISIONS §8: IPv4 — полный адрес, IPv6 — подсеть /64 (у обычного IPv6-клиента целая /64, полный адрес обходил бы лимит). `apps/api/src/http/client-key.spec.ts`:

```ts
import { clientKey } from './client-key.js';

describe('clientKey', () => {
  it('keeps IPv4 addresses whole, including IPv4-mapped IPv6', () => {
    expect(clientKey('203.0.113.7')).toBe('ip:203.0.113.7');
    expect(clientKey('::ffff:203.0.113.7')).toBe('ip:203.0.113.7');
    expect(clientKey('203.0.113.8')).not.toBe(clientKey('203.0.113.7'));
  });

  it('groups IPv6 addresses by their /64 prefix', () => {
    const key = clientKey('2001:db8:1:2:aaaa::1');
    expect(key).toBe('ip6:2001:db8:1:2::/64');
    expect(clientKey('2001:db8:1:2:bbbb:cccc:dddd:eeee')).toBe(key);
    expect(clientKey('2001:0DB8:0001:0002::1')).toBe(key);
    expect(clientKey('2001:db8:1:3::1')).not.toBe(key);
  });

  it('expands :: and drops the zone id', () => {
    expect(clientKey('2001:db8::1')).toBe('ip6:2001:db8:0:0::/64');
    expect(clientKey('::1')).toBe('ip6:0:0:0:0::/64');
    expect(clientKey('fe80::1%eth0')).toBe('ip6:fe80:0:0:0::/64');
    expect(clientKey('64:ff9b::192.0.2.1')).toBe('ip6:64:ff9b:0:0::/64');
  });

  it('has a key for a missing address', () => {
    expect(clientKey(undefined)).toBe('ip:unknown');
  });
});
```

Run: `npm test -w api` → FAIL (`Cannot find module './client-key.js'`). Реализация — `apps/api/src/http/client-key.ts`:

```ts
import { isIPv6 } from 'node:net';

const MAPPED_IPV4 = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i;

/**
 * Ключ лимитов по адресу клиента (DECISIONS §8): IPv4 — полный адрес, IPv6 — подсеть /64.
 * Провайдер выдаёт IPv6-клиенту целую /64, поэтому счётчик на полный адрес обходится сменой адреса.
 */
export function clientKey(ip: string | undefined): string {
  if (!ip) return 'ip:unknown';
  const mapped = MAPPED_IPV4.exec(ip);
  if (mapped) return `ip:${mapped[1]}`;
  if (!isIPv6(ip.split('%')[0])) return `ip:${ip}`;
  return `ip6:${hextets(ip).slice(0, 4).join(':')}::/64`;
}

/** Восемь групп IPv6 без ведущих нулей; встроенный IPv4 в конце считается за две группы. */
function hextets(ip: string): string[] {
  const [head, tail] = ip.split('%')[0].toLowerCase().split('::') as [string, string | undefined];
  const groups = (part: string | undefined) =>
    part ? part.split(':').flatMap((g) => (g.includes('.') ? ['0', '0'] : [g])) : [];
  const left = groups(head);
  const right = groups(tail);
  const zeros = tail === undefined ? [] : Array<string>(8 - left.length - right.length).fill('0');
  return [...left, ...zeros, ...right].map((g) => parseInt(g, 16).toString(16));
}
```

Run: `npm test -w api` → PASS.

- [x] **Step 1: Пакет**

```bash
npm install -w api @nestjs/throttler@6.8.0
npm ls @nestjs/throttler -w api
```
Expected: `@nestjs/throttler@6.8.0`, без `UNMET PEER`.

- [x] **Step 2: Тесты** — `apps/api/test/throttling.e2e-spec.ts`. Адрес клиента задаётся заголовком `X-Forwarded-For` из одной записи: при `trust proxy = 3` (DECISIONS §8) все узлы цепочки доверены, и `req.ip` — самая дальняя, то есть эта запись.

```ts
import type { NestExpressApplication } from '@nestjs/platform-express';
import { createWorkspaceResponseSchema } from '@q-card/shared';
import request from 'supertest';
import { createTestApp } from './create-test-app.js';

describe('Rate limits (e2e)', () => {
  let app: NestExpressApplication;

  beforeEach(async () => {
    app = await createTestApp();
  });

  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const createFrom = (ip: string) => http().post('/api/workspaces').set('X-Forwarded-For', ip);

  function expectRetryAfter(response: request.Response): void {
    expect(response.status).toBe(429);
    expect(Number(response.headers['retry-after'])).toBeGreaterThan(0);
  }

  it('allows 10 new guests per hour from one IP, then answers 429 with Retry-After', async () => {
    for (let i = 0; i < 10; i++) await createFrom('203.0.113.1').expect(201);
    const blocked = await createFrom('203.0.113.1');
    expectRetryAfter(blocked);
    expect(Number(blocked.headers['retry-after'])).toBeLessThanOrEqual(3600);
    await createFrom('203.0.113.2').expect(201);
  });

  it('counts an IPv6 client by its /64 subnet', async () => {
    for (let i = 1; i <= 10; i++) await createFrom(`2001:db8:1:2::${i}`).expect(201);
    expectRetryAfter(await createFrom('2001:db8:1:2:ffff::99'));
    await createFrom('2001:db8:1:3::1').expect(201);
  });

  it('does not let a bearer header bypass the guest limit', async () => {
    for (let i = 0; i < 10; i++) {
      await createFrom('203.0.113.3').set('Authorization', `Bearer ${String(i).padEnd(43, 'x')}`);
    }
    const blocked = await createFrom('203.0.113.3').set('Authorization', `Bearer ${'y'.repeat(43)}`);
    expectRetryAfter(blocked);
  });

  it('allows 120 requests per minute per device, then answers 429 with Retry-After', async () => {
    const token = createWorkspaceResponseSchema.parse((await createFrom('203.0.113.4').expect(201)).body)
      .token;
    const other = createWorkspaceResponseSchema.parse((await createFrom('203.0.113.4').expect(201)).body)
      .token;
    const current = (t: string) =>
      http()
        .get('/api/workspaces/current')
        .set('X-Forwarded-For', '203.0.113.4')
        .set('Authorization', `Bearer ${t}`);

    for (let i = 0; i < 120; i++) await current(token).expect(200);
    const blocked = await current(token);
    expectRetryAfter(blocked);
    expect(Number(blocked.headers['retry-after'])).toBeLessThanOrEqual(60);
    // Лимит — на устройство, а не на IP: второе устройство за тем же адресом не задето.
    await current(other).expect(200);
  });

  it('caps requests without a token at 300 per minute per IP', async () => {
    for (let i = 0; i < 300; i++) {
      await http().get('/api/health').set('X-Forwarded-For', '203.0.113.5').expect(200);
    }
    const blocked = await http().get('/api/health').set('X-Forwarded-For', '203.0.113.5');
    expectRetryAfter(blocked);
    expect(Number(blocked.headers['retry-after'])).toBeLessThanOrEqual(60);
    await http().get('/api/health').set('X-Forwarded-For', '203.0.113.6').expect(200);
  });

  it('does not let random tokens bypass the IP cap', async () => {
    // Каждый случайный токен получает свой счётчик устройства — держит только потолок с IP.
    for (let i = 0; i < 300; i++) {
      await http()
        .get('/api/workspaces/current')
        .set('X-Forwarded-For', '203.0.113.7')
        .set('Authorization', `Bearer ${String(i).padStart(43, 'r')}`)
        .expect(401);
    }
    expectRetryAfter(
      await http()
        .get('/api/workspaces/current')
        .set('X-Forwarded-For', '203.0.113.7')
        .set('Authorization', `Bearer ${'s'.repeat(43)}`),
    );
  });
});
```

- [x] **Step 3: Запустить — падает**

Run: `npm run test:e2e -w api`
Expected: FAIL — 11-й `POST /api/workspaces` отвечает 201 вместо 429.

- [x] **Step 4: Реализация** — `apps/api/src/http/throttling.ts`:

```ts
import { Injectable, SetMetadata, type ExecutionContext } from '@nestjs/common';
import {
  ThrottlerException,
  ThrottlerGuard,
  type ThrottlerLimitDetail,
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
    throw new ThrottlerException();
  }
}
```

Ключ счётчика задаёт `getTracker` каждого throttler'а (он важнее метода guard), поэтому `AppThrottlerGuard` переопределяет только ответ 429. Если сигнатуры `getTracker`/`skipIf` в `node_modules/@nestjs/throttler/dist/*.d.ts` отличаются — подогнать типы (не логику) и сообщить.

`apps/api/src/app.module.ts`: импорт `ThrottlerModule` из `@nestjs/throttler`, `AppThrottlerGuard, THROTTLERS` из `./http/throttling.js`; `imports: [EnvModule, DatabaseModule, ThrottlerModule.forRoot(THROTTLERS), WorkspacesModule]`; `providers` — **сначала** throttler, потом авторизация (лимит считается до похода в базу):

```ts
  providers: [
    HealthService,
    { provide: APP_GUARD, useClass: AppThrottlerGuard },
    { provide: APP_GUARD, useClass: DeviceAuthGuard },
  ],
```

`workspaces.controller.ts`: `@GuestCreationLimit()` на `create()` (импорт `../http/throttling.js`); комментарий метода — «… Лимит: 10 в час с IP (DECISIONS §8).»

- [x] **Step 5: Запустить — проходит**

Run: `npm run test:e2e -w api`
Expected: все e2e проходят. Тест `workspaces.e2e-spec.ts` не упирается в лимит гостей: каждый тест создаёт новое приложение с пустым хранилищем, и ни один не создаёт больше 10 пространств.

- [x] **Step 6: Checkpoint**

```bash
npm run format:check && npm run lint -w api && npm test -w api && npm run test:e2e -w api && npm run build -w api
git add apps/api/package.json package-lock.json apps/api/src/http/client-key.ts apps/api/src/http/client-key.spec.ts apps/api/src/http/throttling.ts apps/api/src/app.module.ts apps/api/src/workspaces/workspaces.controller.ts apps/api/test/throttling.e2e-spec.ts
git commit -m "feat(api): rate limit devices, IPs and guest creation"
git push
```

Затем — `security-reviewer` на задачу 6 (и итог 4–6).

---

### Task 7: Dexie и `SessionService`

**Files:**
- Modify: `apps/web/package.json` (через npm), `package-lock.json`, `apps/web/angular.json`
- Create: `apps/web/src/test-setup.ts`, `apps/web/src/app/core/local-db.ts`, `apps/web/src/app/core/session.service.ts`, `apps/web/src/app/core/session.service.spec.ts`

- [x] **Step 1: Пакеты и IndexedDB в тестах**

```bash
npm install -w web dexie@4.4.7
npm install -w web -D fake-indexeddb@6.2.9
```

`apps/web/src/test-setup.ts`:

```ts
// jsdom без IndexedDB: Dexie в unit-тестах работает поверх fake-indexeddb.
import 'fake-indexeddb/auto';
```

`apps/web/angular.json` → `projects.web.architect.test`: добавить `"options": { "setupFiles": ["src/test-setup.ts"] }`. Проверить, что `tsconfig.spec.json` включает файл (`src/**/*.ts`); если нет — добавить в `include`.

- [x] **Step 2: Тесты** — `apps/web/src/app/core/session.service.spec.ts`:

```ts
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LOCAL_DB, openLocalDb, type LocalDb } from './local-db';
import { SessionService } from './session.service';

const TOKEN = 'a'.repeat(43);
const OTHER = 'b'.repeat(43);

describe('SessionService', () => {
  let db: LocalDb;
  let http: HttpTestingController;
  let session: SessionService;

  beforeEach(() => {
    db = openLocalDb(`test-${crypto.randomUUID()}`);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: LOCAL_DB, useValue: db }],
    });
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(SessionService);
  });

  afterEach(async () => {
    http.verify();
    await db.delete();
  });

  /** Ждёт запрос создания пространства (Dexie асинхронный) и отвечает на него. */
  async function answerCreate(token: string): Promise<void> {
    await vi.waitFor(() => http.expectOne({ method: 'POST', url: '/api/workspaces' }).flush({ token }), {
      timeout: 1000,
    });
  }

  it('creates a workspace on the first visit and stores the token', async () => {
    const token = session.token();
    await answerCreate(TOKEN);
    await expect(token).resolves.toBe(TOKEN);
    expect(await db.session.get('current')).toEqual({ id: 'current', token: TOKEN });
  });

  it('reuses the stored token without a request', async () => {
    await db.session.put({ id: 'current', token: TOKEN });
    await expect(session.token()).resolves.toBe(TOKEN);
  });

  it('sends one request for parallel callers', async () => {
    const both = Promise.all([session.token(), session.token()]);
    await answerCreate(TOKEN);
    await expect(both).resolves.toEqual([TOKEN, TOKEN]);
  });

  it('rejects a malformed server answer and retries on the next call', async () => {
    const broken = session.token();
    await answerCreate('short');
    await expect(broken).rejects.toThrow();
    expect(await db.session.get('current')).toBeUndefined();

    const retry = session.token();
    await answerCreate(TOKEN);
    await expect(retry).resolves.toBe(TOKEN);
  });

  it('replaces a rejected token with a new workspace', async () => {
    await db.session.put({ id: 'current', token: TOKEN });
    await session.token();
    await session.reset(TOKEN);
    const fresh = session.token();
    await answerCreate(OTHER);
    await expect(fresh).resolves.toBe(OTHER);
  });

  it('ignores a reset for a token that was already replaced', async () => {
    await db.session.put({ id: 'current', token: OTHER });
    await session.reset(TOKEN);
    await expect(session.token()).resolves.toBe(OTHER);
  });
});
```

- [x] **Step 3: Запустить — падает**

Run: `npm test -w web`
Expected: FAIL — `Cannot find module './local-db'`.

- [x] **Step 4: Реализация**

`apps/web/src/app/core/local-db.ts`:

```ts
import { InjectionToken } from '@angular/core';
import Dexie, { type EntityTable } from 'dexie';

/** Токен устройства — одна запись с ключом `current` (DECISIONS §4, §5). */
export interface SessionRecord {
  id: 'current';
  token: string;
}

export type LocalDb = Dexie & { session: EntityTable<SessionRecord, 'id'> };

/**
 * Локальная база клиента. Новые таблицы (колоды, карточки, outbox — M6) добавляются
 * новой версией схемы: `db.version(2).stores({...})`, прежние версии не меняются.
 */
export function openLocalDb(name = 'q-card'): LocalDb {
  const db = new Dexie(name) as LocalDb;
  db.version(1).stores({ session: 'id' });
  return db;
}

export const LOCAL_DB = new InjectionToken<LocalDb>('LOCAL_DB', {
  providedIn: 'root',
  factory: () => openLocalDb(),
});
```

`apps/web/src/app/core/session.service.ts`:

```ts
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { createWorkspaceResponseSchema } from '@q-card/shared';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { LOCAL_DB } from './local-db';

/**
 * Токен устройства: из IndexedDB или новое гостевое пространство при первом визите (DECISIONS §4).
 * Параллельные вызовы ждут один запрос.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly db = inject(LOCAL_DB);
  private readonly http = inject(HttpClient);
  private pending: Promise<string> | null = null;

  token(): Promise<string> {
    this.pending ??= this.loadOrCreate().catch((error: unknown) => {
      // Неудача не запоминается: следующий запрос попробует снова (Render мог спать).
      this.pending = null;
      throw error;
    });
    return this.pending;
  }

  /**
   * Сервер не узнал токен (401): забыть его, следующий `token()` создаст новое пространство.
   * Сбрасывается только тот токен, который отвергли, — параллельные 401 не создают лишних пространств.
   */
  async reset(rejected: string): Promise<void> {
    const saved = await this.db.session.get('current');
    if (saved && saved.token !== rejected) return;
    await this.db.session.delete('current');
    this.pending = null;
  }

  private async loadOrCreate(): Promise<string> {
    const saved = await this.db.session.get('current');
    if (saved) return saved.token;
    const body = await firstValueFrom(
      this.http.post<unknown>(`${environment.apiBaseUrl}/api/workspaces`, null),
    );
    const { token } = createWorkspaceResponseSchema.parse(body);
    await this.db.session.put({ id: 'current', token });
    return token;
  }
}
```

- [x] **Step 5: Запустить — проходит**

Run: `npm run build -w @q-card/shared && npm test -w web`
Expected: все тесты web проходят (45 + 6).

- [x] **Step 6: Checkpoint**

```bash
npm run format:check && npm run lint -w web && npm test -w web && npm run build -w web
git add apps/web/package.json package-lock.json apps/web/angular.json apps/web/src/test-setup.ts apps/web/src/app/core/local-db.ts apps/web/src/app/core/session.service.ts apps/web/src/app/core/session.service.spec.ts
git commit -m "feat(web): store the device token in IndexedDB and create a guest workspace"
git push
```

Если `tsconfig.spec.json` пришлось менять — добавить его в `git add`. Затем — `sync-reviewer` (Dexie-схема).

---

### Task 8: Интерсептор и создание пространства при старте

**Files:**
- Create: `apps/web/src/app/core/auth.interceptor.ts`, `apps/web/src/app/core/auth.interceptor.spec.ts`
- Modify: `apps/web/src/app/app.config.ts`

- [x] **Step 1: Тесты** — `apps/web/src/app/core/auth.interceptor.spec.ts`:

```ts
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { authInterceptor } from './auth.interceptor';
import { SessionService } from './session.service';

const TOKEN = 'a'.repeat(43);
const FRESH = 'b'.repeat(43);

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let session: { token: ReturnType<typeof vi.fn>; reset: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    session = {
      token: vi.fn().mockResolvedValue(TOKEN),
      reset: vi.fn().mockResolvedValue(undefined),
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: SessionService, useValue: session },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  const nextRequest = (url: string) => vi.waitFor(() => backend.expectOne(url), { timeout: 1000 });

  it('adds the device token to API requests', async () => {
    const result = firstValueFrom(http.get('/api/workspaces/current'));
    const req = await nextRequest('/api/workspaces/current');
    expect(req.request.headers.get('Authorization')).toBe(`Bearer ${TOKEN}`);
    req.flush({ ok: true });
    await expect(result).resolves.toEqual({ ok: true });
  });

  it.each([
    ['GET', '/api/health'],
    ['POST', '/api/workspaces'],
  ])('leaves the public route %s %s alone', async (method, url) => {
    const result = firstValueFrom(http.request(method, url));
    const req = backend.expectOne(url);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
    await result;
    expect(session.token).not.toHaveBeenCalled();
  });

  it('leaves requests to other hosts alone', async () => {
    const result = firstValueFrom(http.get('https://example.com/api/workspaces/current'));
    const req = backend.expectOne('https://example.com/api/workspaces/current');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
    await result;
  });

  it('replaces a rejected token once and retries', async () => {
    session.token.mockResolvedValueOnce(TOKEN).mockResolvedValueOnce(FRESH);
    const result = firstValueFrom(http.get('/api/workspaces/current'));
    (await nextRequest('/api/workspaces/current')).flush(
      { code: 'workspace_not_found', message: 'x' },
      { status: 401, statusText: 'Unauthorized' },
    );
    const retry = await nextRequest('/api/workspaces/current');
    expect(retry.request.headers.get('Authorization')).toBe(`Bearer ${FRESH}`);
    retry.flush({ ok: true });
    await expect(result).resolves.toEqual({ ok: true });
    expect(session.reset).toHaveBeenCalledWith(TOKEN);
  });

  it('gives up after the second 401', async () => {
    session.token.mockResolvedValueOnce(TOKEN).mockResolvedValueOnce(FRESH);
    const result = firstValueFrom(http.get('/api/workspaces/current'));
    const notFound = { code: 'workspace_not_found', message: 'x' };
    const unauthorized = { status: 401, statusText: 'Unauthorized' };
    (await nextRequest('/api/workspaces/current')).flush(notFound, unauthorized);
    (await nextRequest('/api/workspaces/current')).flush(notFound, unauthorized);
    await expect(result).rejects.toMatchObject({ status: 401 });
    expect(session.reset).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['missing_token', { code: 'missing_token', message: 'x' }],
    ['an unknown body', {}],
  ])('keeps the token on a 401 with %s', async (_case, body) => {
    const result = firstValueFrom(http.get('/api/workspaces/current'));
    (await nextRequest('/api/workspaces/current')).flush(body, {
      status: 401,
      statusText: 'Unauthorized',
    });
    await expect(result).rejects.toMatchObject({ status: 401 });
    expect(session.reset).not.toHaveBeenCalled();
  });

  it('does not touch the token on other errors', async () => {
    const result = firstValueFrom(http.get('/api/workspaces/current'));
    (await nextRequest('/api/workspaces/current')).flush({}, { status: 500, statusText: 'Error' });
    await expect(result).rejects.toMatchObject({ status: 500 });
    expect(session.reset).not.toHaveBeenCalled();
  });
});
```

- [x] **Step 2: Запустить — падает** (`Cannot find module './auth.interceptor'`).

- [x] **Step 3: Реализация** — `apps/web/src/app/core/auth.interceptor.ts`:

```ts
import {
  HttpErrorResponse,
  type HttpInterceptorFn,
  type HttpRequest,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { authErrorSchema } from '@q-card/shared';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { SessionService } from './session.service';

/** Маршруты API без токена: здоровье и создание пространства. */
function needsToken(request: HttpRequest<unknown>): boolean {
  const prefix = `${environment.apiBaseUrl}/api/`;
  if (!request.url.startsWith(prefix)) return false;
  const path = request.url.slice(prefix.length).split('?')[0];
  return !(path === 'health' || (path === 'workspaces' && request.method === 'POST'));
}

const withToken = (request: HttpRequest<unknown>, token: string) =>
  request.clone({ setHeaders: { Authorization: `Bearer ${token}` } });

/** Сервер не знает токен: пространство или устройство удалено (DECISIONS §8). */
function isWorkspaceNotFound(error: unknown): boolean {
  if (!(error instanceof HttpErrorResponse) || error.status !== 401) return false;
  const body = authErrorSchema.safeParse(error.error);
  return body.success && body.data.code === 'workspace_not_found';
}

/**
 * Токен устройства в каждом запросе к API (DECISIONS §4). На `401 workspace_not_found` токен
 * забывается, создаётся новое пространство и запрос повторяется один раз. `missing_token` —
 * ошибка клиента, токен не трогаем. Сообщение пользователю и очистка локальной копии — M12.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  if (!needsToken(request)) return next(request);
  const session = inject(SessionService);
  return from(session.token()).pipe(
    switchMap((token) =>
      next(withToken(request, token)).pipe(
        catchError((error: unknown) => {
          if (!isWorkspaceNotFound(error)) return throwError(() => error);
          return from(session.reset(token)).pipe(
            switchMap(() => from(session.token())),
            switchMap((fresh) => next(withToken(request, fresh))),
          );
        }),
      ),
    ),
  );
};
```

`apps/web/src/app/app.config.ts`:
- `provideHttpClient(withFetch(), withInterceptors([authInterceptor]))` (импорт `withInterceptors` из `@angular/common/http`, `authInterceptor` из `./core/auth.interceptor`, `SessionService` из `./core/session.service`);
- после инициализатора темы:

```ts
    // Пространство создаётся при первом визите в фоне: Render просыпается до минуты, отрисовку не ждём.
    provideAppInitializer(() => {
      void inject(SessionService)
        .token()
        .catch(() => undefined);
    }),
```

- [x] **Step 4: Запустить — проходит**

Run: `npm test -w web && npm run build -w web`
Expected: все тесты web проходят (+9), сборка без предупреждений бюджета. Тесты оболочки (`shell.spec`, `settings-page.spec`, `app.spec`) не трогают интерсептор — если какой-то начнёт видеть лишний `POST /api/workspaces`, значит он поднимает `appConfig`; сообщить, не ослабляя `http.verify()`.

- [x] **Step 5: Checkpoint**

```bash
npm run format:check && npm run lint -w web && npm test -w web && npm run build -w web
git add apps/web/src/app/core/auth.interceptor.ts apps/web/src/app/core/auth.interceptor.spec.ts apps/web/src/app/app.config.ts
git commit -m "feat(web): send the device token with API requests and create the workspace on start"
git push
```

---

### Task 9: Браузерная проверка пространства

**Files:**
- Modify: `apps/web/e2e/shell.e2e.ts`

Новый сценарий не добавляется (DECISIONS §9: 2–3 сценария) — расширяется первый.

- [x] **Step 1: Помощник** — в `apps/web/e2e/shell.e2e.ts` после `bodyBackground`:

```ts
const API = 'http://localhost:3100';

/** Токен устройства из IndexedDB страницы (база `q-card`, таблица `session`, запись `current`). */
function readDeviceToken(page: Page): Promise<string | null> {
  return page.evaluate(
    () =>
      new Promise<string | null>((resolve) => {
        const open = indexedDB.open('q-card');
        open.onerror = () => resolve(null);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains('session')) {
            db.close();
            resolve(null);
            return;
          }
          const get = db.transaction('session').objectStore('session').get('current');
          get.onsuccess = () => {
            db.close();
            resolve((get.result as { token?: string } | undefined)?.token ?? null);
          };
          get.onerror = () => {
            db.close();
            resolve(null);
          };
        };
      }),
  );
}
```

- [x] **Step 2: Проверки в сценарии 1** — в тесте `English browser: decks screen, API status, accessibility` получить фикстуру `request` (`async ({ page, request }) =>`) и в конец добавить:

```ts
  // Новый браузер получает своё пространство (M4); токен переживает перезагрузку.
  await expect.poll(() => readDeviceToken(page)).toMatch(/^[A-Za-z0-9_-]{43}$/);
  const token = (await readDeviceToken(page))!;
  const auth = { Authorization: `Bearer ${token}` };
  expect((await request.get(`${API}/api/workspaces/current`, { headers: auth })).status()).toBe(200);
  expect((await request.get(`${API}/api/workspaces/current`)).status()).toBe(401);
  expect(
    (
      await request.get(`${API}/api/workspaces/current`, {
        headers: { Authorization: `Bearer ${'z'.repeat(43)}` },
      })
    ).status(),
  ).toBe(401);
  await page.reload();
  await expect(page.getByTestId('api-status')).toHaveText('API: ok, DB: ok (e2e)');
  expect(await readDeviceToken(page)).toBe(token);
```

Если `readDeviceToken` срабатывает раньше, чем Dexie создал базу, и создаёт пустую базу версии 1 — Dexie её обновит (версия Dexie 1 = IndexedDB 10), `expect.poll` дождётся токена. Если нет — сообщить, не добавлять `waitForTimeout`.

- [x] **Step 3: Запустить**

Run: `npm run e2e`
Expected: `3 passed`. Консоль без ошибок (проверка в `afterEach`).

- [x] **Step 4: Checkpoint**

```bash
npm run format:check && npm run lint && npm test && npm run build && npm run e2e
git add apps/web/e2e/shell.e2e.ts
git commit -m "test(web): check in the browser that a new visitor gets a workspace"
git push
```

---

### Task 10: Удалить временный эндпоинт, документация

**Files:**
- Delete: `apps/api/src/debug/debug-ip.controller.ts`, `apps/api/test/debug-ip.e2e-spec.ts`
- Modify: `apps/api/src/app.module.ts`, `apps/api/test/http.e2e-spec.ts`, `README.md`

- [x] **Step 1: Тест отсутствия** — в `apps/api/test/http.e2e-spec.ts` добавить:

```ts
  it('no longer exposes the temporary trust proxy probe', async () => {
    // Несуществующий маршрут отвечает 404 обработчиком «not found» адаптера: guard к нему не привязаны.
    await request(app.getHttpServer()).get('/api/debug/ip').expect(404);
  });
```

Тест сначала запустить до удаления — должен упасть (`expected 404, got 200`), после Step 2 — пройти. Если после удаления ответ не 404 — сообщить, не подгонять ожидание.

- [x] **Step 2: Удаление**

```bash
git rm -q apps/api/src/debug/debug-ip.controller.ts apps/api/test/debug-ip.e2e-spec.ts
```
В `app.module.ts` убрать импорт и `DebugIpController` из `controllers`.

- [x] **Step 3: README** — в раздел про API (или после «Скрипты», если раздела нет) добавить:

```markdown
### API

| Маршрут | Доступ | Что делает |
| --- | --- | --- |
| `GET /api/health` | публичный | Статус API и базы (`503`, если база недоступна) |
| `POST /api/workspaces` | публичный, 10/час с IP | Новое гостевое пространство → `{ token }` |
| `GET /api/workspaces/current` | токен устройства | Пространство токена |

Токен устройства передаётся как `Authorization: Bearer <token>`; без него или с неизвестным — `401`
с `{ code: 'missing_token' | 'workspace_not_found' }`. Лимиты — 120 запросов в минуту на устройство и 300 в минуту с IP,
при превышении — `429` и `Retry-After`.
```

- [x] **Step 4: Checkpoint**

```bash
npm run format:check && npm run lint && npm test && npm run build && npm run e2e
grep -rn 'debug/ip\|DebugIp' apps/ || echo 'probe removed'
git add apps/api/src/app.module.ts apps/api/test/http.e2e-spec.ts README.md
git commit -m "chore(api): remove the temporary trust proxy probe"
git push
```

(`git rm` уже добавил удаления в индекс.)

---

### Task 11: Закрытие этапа

- [x] **Step 1: Полная проверка с чистой установки**

```bash
npm ci && npm run format:check && npm run lint && npm test && npm run build && npm run e2e && npm audit
```
Expected: всё с кодом 0; `npm audit` — `found 0 vulnerabilities`.

- [x] **Step 2: `/milestone-close M4`** — критерий ниже; `spec-guardian`; `security-reviewer` на итог (guard, лимиты, токен, хранение на клиенте); `sync-reviewer` (Dexie-схема, токены устройств).

- [x] **Step 3: Pull request `m4-guest-workspaces` → `dev`** — `gh pr checks --watch` (`verify`, `e2e`, `preview`), затем `gh pr merge --merge --delete-branch`.

Этап закрывается в два шага (`CLAUDE.md`, «Этапы, чей критерий требует прода»): временный эндпоинт живёт на проде с Task 1, и M4 не закрыт, пока он там отвечает.

- [x] **Step 4: Предложить пользователю перенос `dev` → `main`.** Выполняется только по его команде.

- [x] **Step 5: Второй шаг закрытия — `/milestone-close M4` на проде** после выкатки:

```bash
curl -s https://q-card-api.onrender.com/api/health                                   # version = SHA слияния
curl -s -o /dev/null -w '%{http_code}\n' https://q-card-api.onrender.com/api/debug/ip  # 404
curl -s -o /dev/null -w '%{http_code}\n' https://q-card-api.onrender.com/api/workspaces/current  # 401
curl -s -X POST https://q-card-api.onrender.com/api/workspaces                       # 201 и {"token":"…"}
```

Одно пространство-пустышка на проде допустимо: его уберёт очистка M12. Если эндпоинт отвечает не 404 — этап не закрыт, исправление новой веткой от `dev`.

---

## Критерий готовности M4

Из `docs/ROADMAP.md`: «новый браузер получает пространство; запросы без/с чужим токеном → 401; e2e-тесты guard и лимитов зелёные».

- [x] Новый браузер получает пространство: Playwright, сценарий 1 — токен появляется в IndexedDB, `GET /api/workspaces/current` с ним → 200, после перезагрузки токен тот же (`npm run e2e`, job `e2e` на PR).
- [x] Запросы без токена и с чужим (неизвестным) токеном → 401 с кодами `missing_token` и `workspace_not_found`: `test/workspaces.e2e-spec.ts` и Playwright-сценарий 1.
- [x] e2e-тесты guard и лимитов зелёные: `npm test` (включает `test:e2e` API: `workspaces`, `throttling`) локально и job `verify` на PR — 10 гостей/час с IP, 120 запросов/мин на устройство, потолок 300/мин с IP (в том числе против случайных токенов), `429` + `Retry-After`.
- [x] `trust proxy` проверен на настоящем Render до лимитов (Task 1 Step 8, ответы в отчёте), временный эндпоинт удалён из кода (Task 10) и с прода — `GET /api/debug/ip` → 404 (Task 11 Step 5, второй шаг закрытия).
- [x] `npm ci && npm run format:check && npm run lint && npm test && npm run build && npm run e2e` — зелёные; `npm audit` — `found 0 vulnerabilities`.

## Отступления при исполнении

- `trust proxy = 3`, а не 1: проверка на проде показала цепочку «клиент → Cloudflare → балансировщик Render» (DECISIONS §8, журнал).
- Ключ лимитов по адресу — `normalizeIp(ip, 64)` из `@nestjs/throttler` вместо своей `hextets()` из Task 6 Step 0: та хуже разбирала IPv4-mapped адреса (ревью безопасности). Решение §8 (IPv6 по /64) то же.
- Счётчики лимитов общие для всех маршрутов (`generateKey` без имени обработчика), 429 без `X-RateLimit-*` и `Retry-After-<имя>`, `Retry-After` открыт через CORS `exposedHeaders`.
- `@Public()` — только на методах; `test/public-routes.e2e-spec.ts` фиксирует список публичных маршрутов.
- `SessionService` после ревью синхронизации: токен читается из Dexie при каждом вызове, создание пространства — под межвкладочным замком (Web Locks) с `add` вместо `put`, таймаут создания 90 с, при отказе записи в IndexedDB токен живёт в памяти вкладки без повторного создания.
- Бюджет начального бандла поднят до 600 kB (DECISIONS §9).

## От тебя

- Две выкатки `dev` → `main` по твоей команде: после Task 1 (временный эндпоинт — до лимитов) и после закрытия этапа.
- Если проверка `trust proxy` покажет, что настоящего IP в `X-Forwarded-For` нет, — выбор, чему доверять (вынесу с вариантами).
