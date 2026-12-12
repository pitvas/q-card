# Деплой q-card

Схема: GitHub Actions → миграции в Neon → deploy hook Render (API) → Cloudflare Pages (фронт).
Деплой запускает только push в `main` с зелёным CI. Руками ничего не выкатывается.

Имена по умолчанию: Render — `q-card-api`, Cloudflare Pages — `q-card`. Если имя занято,
запомни выданное. Адрес API записан в `apps/web/src/environments/environment.ts`
и в переменной GitHub `API_URL`; адрес фронта —
только в `WEB_ORIGIN` на Render (раздел 2). Проект Pages `q-card` получил адрес `q-card-5gh.pages.dev`.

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
   - `WEB_ORIGIN` = `https://q-card-5gh.pages.dev` (адрес, который Cloudflare выдал проекту `q-card`: имя `q-card.pages.dev` занято)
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

После push в `main`: Actions → CI → job `deploy` зелёный; https://q-card-5gh.pages.dev/settings
в английском интерфейсе показывает `API: ok, DB: ok (<sha>)` (в русском — `API: работает, база: работает (<sha>)`),
где `<sha>` — первые 7 символов последнего коммита `main`.
