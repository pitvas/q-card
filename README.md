# q-card

Приложение для заучивания слов по мотивам Quizlet: колоды, карточки, режимы
«Карточки», «Заучивание», «Подбор пар», импорт/экспорт CSV. PWA, работает в
мобильных браузерах.

> Статус: в разработке. Решения — [`docs/DECISIONS.md`](docs/DECISIONS.md),
> этапы — [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Стек

Angular 22 · NestJS 12 · TypeScript 6 · Zod · Vitest · npm workspaces

## Структура

| Пакет             | Что внутри                                 |
| ----------------- | ------------------------------------------ |
| `apps/web`        | Клиент на Angular                          |
| `apps/api`        | API на NestJS                              |
| `packages/shared` | Общие схемы и логика для клиента и сервера |

## Запуск

Нужен Node 26 (см. `.nvmrc`).

```bash
npm install
npm run dev        # shared (watch) + api :3000 + web :4200
```

Открыть http://localhost:4200.

## Скрипты

| Команда          | Что делает                              |
| ---------------- | --------------------------------------- |
| `npm run dev`    | Разработка: все пакеты с пересборкой    |
| `npm test`       | Unit-тесты всех пакетов и e2e-тесты API |
| `npm run lint`   | Линтеры всех пакетов                    |
| `npm run build`  | Сборка всех пакетов                     |
| `npm run format` | Форматирование Prettier                 |
| `npm run e2e`    | Тесты оболочки в браузере (Playwright)  |

### Тесты в браузере

```bash
npx playwright install chromium   # один раз
npm run e2e
```

Playwright сам собирает API, поднимает его на PGlite в памяти (порт 3100) и фронт (порт 4300),
затем проверяет оболочку в мобильном Chromium: язык, тему, статус API, доступность (axe, WCAG 2.2 AA)
и зоны нажатия. Отчёт при падении — `apps/web/playwright-report`.

## Деплой

Фронт — Cloudflare Pages, API — Render Free, база — Neon Free. Push в `main` с зелёным CI
применяет миграции, выкатывает API и фронт; на каждый pull request публикуется превью фронта.
Настройка аккаунтов и секретов — [`docs/DEPLOY.md`](docs/DEPLOY.md), переменные API — `.env.example`.
