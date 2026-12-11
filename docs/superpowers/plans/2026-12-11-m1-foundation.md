# M1. Фундамент монорепо — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Правило проекта о ветках и коммитах (изменено 2026-12-11):** ветки `main` ← `dev` ← `m1-foundation`. В шаге «Checkpoint» запусти проверки задачи и, если они зелёные, сделай коммит без отдельной просьбы; в коммит добавляй только файлы задачи. Если есть `origin`, после коммита делай push рабочей ветки. Слияние в `dev` — через pull request при зелёных проверках; перенос `dev` в `main` — только по просьбе пользователя. Полные правила — в `CLAUDE.md`.

**Goal:** Монорепозиторий на npm workspaces, в котором `packages/shared`, `apps/api` (NestJS 12) и `apps/web` (Angular 22) собираются, тестируются, линтуются и обмениваются данными через общую Zod-схему `GET /api/health`.

**Architecture:** `packages/shared` — ESM-библиотека на TypeScript, собирается `tsc` в `dist/` и подключается обоими приложениями как workspace-зависимость `@q-card/shared`. API — проект, сгенерированный Nest CLI 12 (ESM + Vitest + oxlint по умолчанию), с глобальным префиксом `/api`. Web — проект Angular CLI 22 (standalone, zoneless, Vitest), в dev-режиме ходит в API через прокси `/api` → `http://localhost:3000`.

**Tech Stack:** Node 26 (`.nvmrc`), npm 11 workspaces, TypeScript `~6.0.3`, Zod 4, Vitest 5 (shared, web) / 4 (api — как сгенерировал Nest), NestJS 12, Angular 22, angular-eslint 22, oxlint, Prettier 3, concurrently 10, GitHub Actions (`actions/checkout@v7`, `actions/setup-node@v7`).

**Контекст для исполнителя:**
- Рабочая директория: `/Users/piotr/Desktop/q-card`. Там уже есть `docs/` — не трогать.
- Версии CLI закреплены (`@angular/cli@22.3.1`, `@nestjs/cli@12.0.15`) — проверены 2026-12-11; дефолты генераторов проверены пробной генерацией.
- Angular 22 требует TypeScript `>=6.0 <6.1` — не обновлять TypeScript до 7.
- Решения проекта — в `docs/DECISIONS.md`.

---

## Карта файлов

```
q-card/
├─ .editorconfig                 # общие настройки редактора
├─ .gitignore
├─ .nvmrc                        # 26
├─ .prettierrc / .prettierignore # единый стиль для всех пакетов
├─ package.json                  # workspaces + корневые скрипты
├─ README.md
├─ .github/workflows/ci.yml      # формат → линт → тесты → сборка
├─ packages/shared/
│  ├─ package.json               # @q-card/shared, ESM, exports → dist
│  ├─ tsconfig.json              # для проверки типов (включая тесты)
│  ├─ tsconfig.build.json        # сборка src → dist без тестов
│  └─ src/
│     ├─ index.ts                # публичный API пакета
│     ├─ health.ts               # healthResponseSchema + HealthResponse
│     └─ health.spec.ts
├─ apps/api/                     # сгенерировано Nest CLI, затем:
│  ├─ src/main.ts                # bootstrap + configureApp
│  ├─ src/configure-app.ts       # глобальный префикс /api (общий для main и e2e)
│  ├─ src/app.module.ts          # регистрирует HealthController
│  ├─ src/health/health.controller.ts
│  ├─ src/health/health.controller.spec.ts
│  └─ test/health.e2e-spec.ts
└─ apps/web/                     # сгенерировано Angular CLI, затем:
   ├─ proxy.conf.json            # /api → localhost:3000 в dev
   └─ src/app/
      ├─ app.config.ts           # + provideHttpClient(withFetch())
      ├─ app.ts / app.html / app.scss / app.spec.ts
      └─ health/health.service.ts (+ .spec.ts)
```

---

### Task 1: Репозиторий и корневой workspace

**Files:**
- Create: `.gitignore`, `.prettierignore`, `.prettierrc`, `.editorconfig`, `.nvmrc`, `package.json`

- [x] **Step 1: Инициализировать git и создать ветки `main` → `dev` → `m1-foundation`**

```bash
cd /Users/piotr/Desktop/q-card && git init -b main
git add docs CLAUDE.md skills-lock.json .claude/settings.json .claude/agents .claude/hooks .claude/skills
git commit -m "chore: add project docs and agent harness"
git switch -c dev
git switch -c m1-foundation
```
Expected: `Initialized empty Git repository in /Users/piotr/Desktop/q-card/.git/`; `git branch` показывает `dev`, `main`, `* m1-foundation`.

Это единственный прямой коммит в `main` за весь проект: ветке `dev` нужна точка отсчёта. Вся дальнейшая работа M1 идёт в `m1-foundation`.

- [x] **Step 2: Создать `.gitignore`**

```gitignore
node_modules/
dist/
coverage/
.angular/
*.log
.DS_Store
.env
.env.*
!.env.example
.claude/settings.local.json
```

- [x] **Step 3: Создать `.prettierrc` и `.prettierignore`**

`.prettierrc`:
```json
{
  "printWidth": 100,
  "singleQuote": true,
  "trailingComma": "all",
  "overrides": [{ "files": "*.html", "options": { "parser": "angular" } }]
}
```

`.prettierignore`:
```
node_modules
dist
coverage
.angular
package-lock.json
```

- [x] **Step 4: Создать `.editorconfig` и `.nvmrc`**

`.editorconfig`:
```ini
root = true

[*]
charset = utf-8
indent_style = space
indent_size = 2
insert_final_newline = true
trim_trailing_whitespace = true

[*.ts]
quote_type = single

[*.md]
max_line_length = off
trim_trailing_whitespace = false
```

`.nvmrc`:
```
26
```

- [x] **Step 5: Создать корневой `package.json`**

```json
{
  "name": "q-card",
  "version": "0.0.0",
  "private": true,
  "packageManager": "npm@11.21.3",
  "engines": {
    "node": ">=24.15.0"
  },
  "workspaces": ["packages/*", "apps/*"],
  "scripts": {
    "format": "prettier --write .",
    "format:check": "prettier --check ."
  },
  "devDependencies": {
    "prettier": "^3.10.2",
    "typescript": "~6.0.3"
  }
}
```

- [x] **Step 6: Установить зависимости**

Run: `npm install`
Expected: `added N packages` без ошибок; появился `package-lock.json`.

- [x] **Step 7: Проверить окружение**

Run: `node -v && npx prettier --version && npx tsc -v`
Expected: `v26.x`, `3.x`, `Version 6.0.x`

- [x] **Step 8: Checkpoint (коммит в ветке этапа при зелёных проверках)**

```bash
git add .gitignore .prettierignore .prettierrc .editorconfig .nvmrc package.json package-lock.json
git commit -m "chore: initialize npm workspaces monorepo"
```

---

### Task 2: `packages/shared` — пакет и первая общая схема (TDD)

**Files:**
- Create: `packages/shared/package.json`, `packages/shared/tsconfig.json`, `packages/shared/tsconfig.build.json`
- Create: `packages/shared/src/health.spec.ts`, `packages/shared/src/health.ts`, `packages/shared/src/index.ts`

- [x] **Step 1: Создать `packages/shared/package.json`**

```json
{
  "name": "@q-card/shared",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "default": "./dist/index.js"
    }
  },
  "scripts": {
    "build": "tsc -p tsconfig.build.json",
    "dev": "tsc -p tsconfig.build.json --watch --preserveWatchOutput",
    "test": "vitest run",
    "lint": "oxlint src/"
  },
  "dependencies": {
    "zod": "^4.6.7"
  },
  "devDependencies": {
    "oxlint": "^1.97.0",
    "vitest": "^5.1.2"
  }
}
```

- [x] **Step 2: Создать `packages/shared/tsconfig.json` и `tsconfig.build.json`**

`tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "strict": true,
    "declaration": true,
    "sourceMap": true,
    "outDir": "dist",
    "rootDir": "src",
    "skipLibCheck": true,
    "isolatedModules": true,
    "verbatimModuleSyntax": true,
    "types": []
  },
  "include": ["src"]
}
```

`tsconfig.build.json`:
```json
{
  "extends": "./tsconfig.json",
  "exclude": ["src/**/*.spec.ts"]
}
```

- [x] **Step 3: Написать падающий тест `packages/shared/src/health.spec.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { healthResponseSchema } from './health.js';

describe('healthResponseSchema', () => {
  it('accepts a valid health payload', () => {
    const payload = { status: 'ok', version: '0.0.0' };
    expect(healthResponseSchema.parse(payload)).toEqual(payload);
  });

  it('rejects an unknown status', () => {
    const result = healthResponseSchema.safeParse({ status: 'down', version: '0.0.0' });
    expect(result.success).toBe(false);
  });

  it('rejects an empty version', () => {
    const result = healthResponseSchema.safeParse({ status: 'ok', version: '' });
    expect(result.success).toBe(false);
  });
});
```

- [x] **Step 4: Установить зависимости пакета**

Run: `npm install`
Expected: установлены `zod`, `vitest`, `oxlint`; `node_modules/@q-card/shared` — симлинк на `packages/shared`.

- [x] **Step 5: Убедиться, что тест падает**

Run: `npm test -w @q-card/shared`
Expected: FAIL — `Failed to resolve import "./health.js"` (или `Cannot find module`).

- [x] **Step 6: Реализовать `packages/shared/src/health.ts`**

```ts
import { z } from 'zod';

/** Контракт ответа `GET /api/health` — общий для API и клиента. */
export const healthResponseSchema = z.object({
  status: z.literal('ok'),
  version: z.string().min(1),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
```

- [x] **Step 7: Создать публичный вход `packages/shared/src/index.ts`**

```ts
export { healthResponseSchema, type HealthResponse } from './health.js';
```

- [x] **Step 8: Убедиться, что тесты проходят**

Run: `npm test -w @q-card/shared`
Expected: PASS — `3 passed`.

- [x] **Step 9: Собрать пакет**

Run: `npm run build -w @q-card/shared && ls packages/shared/dist`
Expected: `health.d.ts health.js index.d.ts index.js` (+ `.map`), без `health.spec.*`.

- [x] **Step 10: Линт**

Run: `npm run lint -w @q-card/shared`
Expected: `Found 0 warnings and 0 errors.`

- [x] **Step 11: Checkpoint (коммит в ветке этапа при зелёных проверках)**

```bash
git add packages/shared package.json package-lock.json
git commit -m "feat(shared): add package with health response schema"
```

---

### Task 3: `apps/api` — генерация NestJS 12 и `GET /api/health` (TDD)

**Files:**
- Generate: `apps/api/**` (Nest CLI)
- Delete: `apps/api/AGENTS.md`, `apps/api/.prettierrc`, `apps/api/src/app.controller.ts`, `apps/api/src/app.controller.spec.ts`, `apps/api/src/app.service.ts`, `apps/api/test/app.e2e-spec.ts`
- Create: `apps/api/src/health/health.controller.spec.ts`, `apps/api/src/health/health.controller.ts`, `apps/api/src/configure-app.ts`, `apps/api/test/health.e2e-spec.ts`
- Modify (replace): `apps/api/src/app.module.ts`, `apps/api/src/main.ts`, `apps/api/package.json` (через `npm pkg`)

- [x] **Step 1: Сгенерировать проект**

```bash
mkdir -p apps && cd apps && npx -y @nestjs/cli@12.0.15 new api --skip-git --skip-install --package-manager npm --strict --type esm --no-observe --skip-skills --no-interactive && cd ..
```
Expected: создана `apps/api` с `nest-cli.json`, `vitest.config.ts`, `vitest.config.e2e.ts`, `.oxlintrc.json`, `src/`, `test/`.

- [x] **Step 2: Убрать лишнее из шаблона**

```bash
rm apps/api/AGENTS.md apps/api/.prettierrc \
   apps/api/src/app.controller.ts apps/api/src/app.controller.spec.ts apps/api/src/app.service.ts \
   apps/api/test/app.e2e-spec.ts
npm pkg delete scripts.deploy "devDependencies.@nestjs/mau" -w api
npm pkg set "dependencies.@q-card/shared=*" "devDependencies.typescript=~6.0.3" -w api
```
Почему: `AGENTS.md` и `@nestjs/mau` (деплой на платформу Nest) нам не нужны; `.prettierrc` заменяется корневым; TypeScript закрепляем на 6.0, как у Angular.

- [x] **Step 3: Установить зависимости**

Run: `npm install`
Expected: без ошибок; `apps/api/node_modules` может отсутствовать — зависимости поднимаются в корень.

- [x] **Step 4: Написать падающий unit-тест `apps/api/src/health/health.controller.spec.ts`**

```ts
import { Test } from '@nestjs/testing';
import { healthResponseSchema } from '@q-card/shared';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
    }).compile();
    controller = moduleRef.get(HealthController);
  });

  it('returns a payload that matches the shared schema', () => {
    const result = healthResponseSchema.safeParse(controller.getHealth());
    expect(result.success).toBe(true);
  });

  it('reports the version from APP_VERSION', () => {
    process.env.APP_VERSION = '1.2.3';
    try {
      expect(controller.getHealth().version).toBe('1.2.3');
    } finally {
      delete process.env.APP_VERSION;
    }
  });

  it('falls back to "dev" when APP_VERSION is not set', () => {
    delete process.env.APP_VERSION;
    expect(controller.getHealth().version).toBe('dev');
  });
});
```

- [x] **Step 5: Убедиться, что тест падает**

Run: `npm test -w api`
Expected: FAIL — `Cannot find module './health.controller.js'` (или `Failed to resolve import`).

- [x] **Step 6: Реализовать `apps/api/src/health/health.controller.ts`**

```ts
import { Controller, Get } from '@nestjs/common';
import type { HealthResponse } from '@q-card/shared';

@Controller('health')
export class HealthController {
  @Get()
  getHealth(): HealthResponse {
    return { status: 'ok', version: process.env.APP_VERSION || 'dev' };
  }
}
```

- [x] **Step 7: Убедиться, что unit-тесты проходят**

Run: `npm test -w api`
Expected: PASS — `3 passed`.

- [x] **Step 8: Написать падающий e2e-тест `apps/api/test/health.e2e-spec.ts`**

```ts
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { healthResponseSchema } from '@q-card/shared';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';

describe('GET /api/health (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('responds 200 with a payload matching the shared schema', async () => {
    const response = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(healthResponseSchema.safeParse(response.body).success).toBe(true);
  });

  it('does not serve health without the /api prefix', async () => {
    await request(app.getHttpServer()).get('/health').expect(404);
  });
});
```

- [x] **Step 9: Убедиться, что e2e падает**

Run: `npm run test:e2e -w api`
Expected: FAIL — `Cannot find module '../src/configure-app.js'`.

- [x] **Step 10: Создать `apps/api/src/configure-app.ts`**

```ts
import type { INestApplication } from '@nestjs/common';

/**
 * Глобальная настройка приложения. Вызывается и в main.ts, и в e2e-тестах,
 * чтобы тесты проверяли ту же конфигурацию, что работает в проде.
 */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api');
}
```

- [x] **Step 11: Заменить `apps/api/src/app.module.ts`**

```ts
import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller.js';

@Module({
  controllers: [HealthController],
})
export class AppModule {}
```

- [x] **Step 12: Заменить `apps/api/src/main.ts`**

```ts
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
```

- [x] **Step 13: Убедиться, что e2e и unit проходят**

Run: `npm test -w api && npm run test:e2e -w api`
Expected: PASS — `3 passed`, затем `2 passed`.

- [x] **Step 14: Собрать и проверить вручную**

```bash
npm run build -w api
node apps/api/dist/main.js &
API_PID=$!; sleep 2
curl -s http://localhost:3000/api/health; echo
kill $API_PID
```
Expected: `{"status":"ok","version":"dev"}`

- [x] **Step 15: Линт**

Run: `npm run lint -w api`
Expected: `Found 0 warnings and 0 errors.`

- [x] **Step 16: Checkpoint (коммит в ветке этапа при зелёных проверках)**

```bash
git add apps/api package.json package-lock.json
git commit -m "feat(api): scaffold NestJS app with /api/health"
```

---

### Task 4: `apps/web` — генерация Angular 22 и отображение статуса API (TDD)

**Files:**
- Generate: `apps/web/**` (Angular CLI)
- Delete: `apps/web/.editorconfig`, `apps/web/.prettierrc`, `apps/web/.gitignore`, `apps/web/.vscode/`
- Create: `apps/web/src/app/health/health.service.spec.ts`, `apps/web/src/app/health/health.service.ts`, `apps/web/proxy.conf.json`
- Modify (replace): `apps/web/src/app/app.config.ts`, `apps/web/src/app/app.ts`, `apps/web/src/app/app.html`, `apps/web/src/app/app.scss`, `apps/web/src/app/app.spec.ts`
- Modify: `apps/web/package.json` (через `npm pkg`), `apps/web/angular.json` (через `ng config`)

- [x] **Step 1: Сгенерировать проект**

```bash
cd apps && npx -y @angular/cli@22.3.1 new web --directory web --routing --style=scss --ssr=false --zoneless --ai-config=none --package-manager=npm --skip-install --commit=false --defaults && cd ..
```
Expected: создана `apps/web`; внутри **нет** `.git` (CLI видит, что мы уже в git-репозитории). Проверка: `test ! -d apps/web/.git && echo ok` → `ok`.

- [x] **Step 2: Убрать дубли корневых настроек и подготовить скрипты**

```bash
rm -rf apps/web/.editorconfig apps/web/.prettierrc apps/web/.gitignore apps/web/.vscode
npm pkg delete devDependencies.prettier -w web
npm pkg set "scripts.test=ng test --watch=false" "dependencies.@q-card/shared=*" -w web
```

- [x] **Step 3: Установить зависимости**

Run: `npm install`
Expected: без ошибок.

- [x] **Step 4: Прогнать сгенерированные тесты (базовая линия)**

Run: `npm test -w web`
Expected: PASS — `2 passed` (тесты шаблона `App`). Если CLI ответит `Unknown argument: watch`, заменить скрипт: `npm pkg set "scripts.test=ng test --no-watch" -w web` и повторить.

- [x] **Step 5: Написать падающий тест `apps/web/src/app/health/health.service.spec.ts`**

```ts
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { HealthService } from './health.service';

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

  it('returns the parsed payload for a valid response', async () => {
    const result = firstValueFrom(service.check());
    http.expectOne('/api/health').flush({ status: 'ok', version: '1.2.3' });
    await expect(result).resolves.toEqual({ status: 'ok', version: '1.2.3' });
  });

  it('errors when the response does not match the shared schema', async () => {
    const result = firstValueFrom(service.check());
    http.expectOne('/api/health').flush({ status: 'broken' });
    await expect(result).rejects.toThrow();
  });
});
```

- [x] **Step 6: Убедиться, что тест падает**

Run: `npm test -w web`
Expected: FAIL — не найден модуль `./health.service`.

- [x] **Step 7: Реализовать `apps/web/src/app/health/health.service.ts`**

```ts
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { healthResponseSchema, type HealthResponse } from '@q-card/shared';
import { map, type Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class HealthService {
  private readonly http = inject(HttpClient);

  /** Запрашивает статус API и проверяет ответ общей Zod-схемой. */
  check(): Observable<HealthResponse> {
    return this.http
      .get<unknown>('/api/health')
      .pipe(map((body) => healthResponseSchema.parse(body)));
  }
}
```

- [x] **Step 8: Убедиться, что тесты сервиса проходят**

Run: `npm test -w web`
Expected: PASS — тесты `HealthService` зелёные (тесты шаблона `App` пока тоже).

- [x] **Step 9: Заменить `apps/web/src/app/app.config.ts`**

```ts
import { provideHttpClient, withFetch } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), provideRouter(routes), provideHttpClient(withFetch())],
};
```

- [x] **Step 10: Заменить тест `apps/web/src/app/app.spec.ts` (падающий)**

```ts
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { App } from './app';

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

  it('shows the API status after a successful health check', async () => {
    const fixture = TestBed.createComponent(App);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/health').flush({ status: 'ok', version: '1.2.3' });
    await fixture.whenStable();
    expect(statusText(fixture.nativeElement)).toBe('API: ok (1.2.3)');
  });

  it('shows "unavailable" when the API request fails', async () => {
    const fixture = TestBed.createComponent(App);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/health').flush('boom', { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(statusText(fixture.nativeElement)).toBe('API: unavailable');
  });
});
```

- [x] **Step 11: Убедиться, что тест падает**

Run: `npm test -w web`
Expected: FAIL — в разметке нет `[data-testid="api-status"]` (`expected undefined to be 'API: ok (1.2.3)'`) и/или `Expected one matching request for criteria "Match URL: /api/health", found none`.

- [x] **Step 12: Заменить `apps/web/src/app/app.ts`**

```ts
import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterOutlet } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { HealthService } from './health/health.service';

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
      map(({ status, version }) => `API: ${status} (${version})`),
      catchError(() => of('API: unavailable')),
    ),
    { initialValue: 'API: checking…' },
  );
}
```

- [x] **Step 13: Заменить `apps/web/src/app/app.html` и очистить `app.scss`**

`app.html` (полностью заменяет шаблон-заглушку):
```html
<main>
  <h1>q-card</h1>
  <p data-testid="api-status">{{ apiStatus() }}</p>
</main>
<router-outlet />
```

`app.scss`:
```scss
main {
  padding: 1rem;
  font-family: system-ui, sans-serif;
}
```

- [x] **Step 14: Убедиться, что все тесты web проходят**

Run: `npm test -w web`
Expected: PASS — `4 passed` (2 × `HealthService`, 2 × `App`).

- [x] **Step 15: Настроить dev-прокси**

`apps/web/proxy.conf.json`:
```json
{
  "/api": {
    "target": "http://localhost:3000",
    "secure": false
  }
}
```

Run: `cd apps/web && npx ng config projects.web.architect.serve.options.proxyConfig proxy.conf.json && cd ../..`
Expected: в `apps/web/angular.json` у `serve` появилось `"options": { "proxyConfig": "proxy.conf.json" }`.

- [x] **Step 16: Собрать**

Run: `npm run build -w web`
Expected: `Application bundle generation complete.`; артефакты в `apps/web/dist/web/browser`.

- [x] **Step 17: Проверить вручную**

В двух терминалах:
```bash
npm run build -w api && node apps/api/dist/main.js
```
```bash
npm start -w web
```
Открыть `http://localhost:4200` → на странице `API: ok (dev)`. Остановить оба процесса (Ctrl+C).

- [x] **Step 18: Checkpoint (коммит в ветке этапа при зелёных проверках)**

```bash
git add apps/web package.json package-lock.json
git commit -m "feat(web): scaffold Angular app showing API health"
```

---

### Task 5: Линт для `apps/web` (angular-eslint)

**Files:**
- Generate/Modify: `apps/web/eslint.config.js`, `apps/web/angular.json` (target `lint`), `apps/web/package.json`

- [x] **Step 1: Добавить angular-eslint**

Run: `cd apps/web && npx ng add angular-eslint@22.8.0 --skip-confirmation && cd ../..`
Expected: создан `apps/web/eslint.config.js`, в `angular.json` появился target `lint`, в devDependencies — `angular-eslint`, `eslint`, `typescript-eslint`.

- [x] **Step 2: Добавить npm-скрипт и выровнять зависимости**

```bash
npm pkg set "scripts.lint=ng lint" -w web
npm install
```

- [x] **Step 3: Прогнать линт**

Run: `npm run lint -w web`
Expected: `All files pass linting.` Если есть ошибки в сгенерированном или нашем коде — исправить код (не отключать правила), повторить.

- [x] **Step 4: Checkpoint (коммит в ветке этапа при зелёных проверках)**

```bash
git add apps/web package.json package-lock.json
git commit -m "chore(web): add angular-eslint"
```

---

### Task 6: Корневые скрипты и единое форматирование

**Files:**
- Modify (replace): `package.json`

- [x] **Step 1: Заменить корневой `package.json` (devDependencies — сохранить то, что уже добавил npm, если версии новее)**

```json
{
  "name": "q-card",
  "version": "0.0.0",
  "private": true,
  "packageManager": "npm@11.21.3",
  "engines": {
    "node": ">=24.15.0"
  },
  "workspaces": ["packages/*", "apps/*"],
  "scripts": {
    "build": "npm run build -w @q-card/shared && npm run build -w api && npm run build -w web",
    "test": "npm run build -w @q-card/shared && npm run test --workspaces --if-present && npm run test:e2e -w api",
    "lint": "npm run lint --workspaces --if-present",
    "format": "prettier --write .",
    "format:check": "prettier --check ."
  },
  "devDependencies": {
    "prettier": "^3.10.2",
    "typescript": "~6.0.3"
  }
}
```
Почему `build` по цепочке: оба приложения импортируют `@q-card/shared` из `dist`, поэтому он собирается первым.

- [x] **Step 2: Отформатировать весь репозиторий единым стилем**

Run: `npm run format && npm run format:check`
Expected: `All matched files use Prettier code style!`

- [x] **Step 3: Полная проверка**

Run: `npm run lint && npm test && npm run build`
Expected: линт — без ошибок во всех трёх пакетах; тесты — shared `3 passed`, api `3 passed`, web `4 passed`, api e2e `2 passed`; сборка — все три пакета собраны.

- [x] **Step 4: Checkpoint (коммит в ветке этапа при зелёных проверках)**

```bash
git add -u && git add package.json
git commit -m "chore: add root scripts and unify formatting"
```

---

### Task 7: Разработка одной командой (`npm run dev`)

**Files:**
- Modify: `package.json`

- [x] **Step 1: Установить concurrently**

Run: `npm install -D concurrently@^10.1.0`
Expected: `concurrently` в корневых devDependencies.

- [x] **Step 2: Добавить скрипты `predev` и `dev`**

```bash
npm pkg set "scripts.predev=npm run build -w @q-card/shared"
npm pkg set "scripts.dev=concurrently -k -n shared,api,web -c blue,green,magenta \"npm run dev -w @q-card/shared\" \"npm run start:dev -w api\" \"npm start -w web\""
```
Почему `predev`: API и web стартуют сразу и должны найти уже собранный `dist` пакета `shared`; дальше `tsc --watch` пересобирает его при изменениях.

- [x] **Step 3: Проверить**

Run: `npm run dev`
Expected: три процесса с префиксами `[shared]`, `[api]`, `[web]`; `http://localhost:4200` показывает `API: ok (dev)`. Остановить Ctrl+C (флаг `-k` гасит все три).

- [x] **Step 4: Checkpoint (коммит в ветке этапа при зелёных проверках)**

```bash
git add package.json package-lock.json
git commit -m "chore: run shared, api and web with one dev command"
```

---

### Task 8: CI в GitHub Actions

**Files:**
- Create: `.github/workflows/ci.yml`

- [x] **Step 1: Создать `.github/workflows/ci.yml`**

```yaml
name: CI

on:
  push:
    branches: [main, dev]
  pull_request:

concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true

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
```

- [x] **Step 2: Повторить шаги CI локально с чистой установкой**

Run: `rm -rf node_modules && npm ci && npm run format:check && npm run lint && npm test && npm run build`
Expected: все команды завершаются с кодом 0.

- [x] **Step 3: Checkpoint (коммит в ветке этапа при зелёных проверках)**

```bash
git add .github/workflows/ci.yml
git commit -m "ci: add format, lint, test and build workflow"
```

Реальный прогон в GitHub — после того как пользователь создаст репозиторий и появится `origin`: тогда рабочая ветка пушится и открывается pull request в `dev`.

---

### Task 9: README

**Files:**
- Create: `README.md`

- [x] **Step 1: Создать `README.md`**

````markdown
# q-card

Приложение для заучивания слов по мотивам Quizlet: колоды, карточки, режимы
«Карточки», «Заучивание», «Подбор пар», импорт/экспорт CSV. PWA, работает в
мобильных браузерах.

> Статус: в разработке. Решения — [`docs/DECISIONS.md`](docs/DECISIONS.md),
> этапы — [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Стек

Angular 22 · NestJS 12 · TypeScript 6 · Zod · Vitest · npm workspaces

## Структура

| Пакет | Что внутри |
|---|---|
| `apps/web` | Клиент на Angular |
| `apps/api` | API на NestJS |
| `packages/shared` | Общие схемы и логика для клиента и сервера |

## Запуск

Нужен Node 26 (см. `.nvmrc`).

```bash
npm install
npm run dev        # shared (watch) + api :3000 + web :4200
```

Открыть http://localhost:4200.

## Скрипты

| Команда | Что делает |
|---|---|
| `npm run dev` | Разработка: все пакеты с пересборкой |
| `npm test` | Unit- и e2e-тесты всех пакетов |
| `npm run lint` | Линтеры всех пакетов |
| `npm run build` | Сборка всех пакетов |
| `npm run format` | Форматирование Prettier |
````

- [x] **Step 2: Проверить форматирование**

Run: `npm run format:check`
Expected: `All matched files use Prettier code style!` (если нет — `npm run format`).

- [x] **Step 3: Checkpoint (коммит в ветке этапа при зелёных проверках)**

```bash
git add README.md
git commit -m "docs: add README"
```

---

## Критерий готовности M1

- [x] `npm ci && npm run format:check && npm run lint && npm test && npm run build` — всё зелёное.
- [x] `npm run dev` → `http://localhost:4200` показывает `API: ok (dev)`.
- [x] Ответ `/api/health` проверяется **одной и той же** схемой `healthResponseSchema` в тестах API и в клиенте.
- [x] В `apps/web` и `apps/api` нет собственных `.git`, `.prettierrc`, `.editorconfig`.
- [x] TypeScript во всех пакетах — `6.0.x`: `npm ls typescript` не показывает версий 7.x.
