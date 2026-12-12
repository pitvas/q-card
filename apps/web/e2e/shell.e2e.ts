import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const LIGHT_SURFACE = 'rgb(251, 248, 255)';
const DARK_SURFACE = 'rgb(18, 19, 25)';

async function expectNoAxeViolations(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

/** Зоны нажатия ≥ 44 px (DECISIONS §9). */
async function expectTouchTargets(page: Page): Promise<void> {
  const small = await page.locator('a, button').evaluateAll((elements) =>
    elements
      .map((element) => ({ element, box: element.getBoundingClientRect() }))
      .filter(({ box }) => box.width > 0 && (box.width < 44 || box.height < 44))
      .map(({ element, box }) => `${element.outerHTML.slice(0, 60)} ${box.width}x${box.height}`),
  );
  expect(small).toEqual([]);
}

function bodyBackground(page: Page): Promise<string> {
  return page.evaluate(() => getComputedStyle(document.body).backgroundColor);
}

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

const consoleErrors: string[] = [];

test.beforeEach(({ page }) => {
  consoleErrors.length = 0;
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(error.message));
});

test.afterEach(() => {
  expect(consoleErrors).toEqual([]);
});

// Три сценария (DECISIONS §9: 2–3 сценария в мобильном viewport + axe).

test('English browser: decks screen, API status, accessibility', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, exact: true, name: 'Decks' })).toBeVisible();
  await expect(page).toHaveTitle('Decks · q-card');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(await bodyBackground(page)).toBe(LIGHT_SURFACE);
  await expectTouchTargets(page);
  await expectNoAxeViolations(page);

  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(
    page.getByRole('heading', { level: 1, exact: true, name: 'Settings' }),
  ).toBeVisible();
  await expect(page.getByTestId('api-status')).toHaveText('API: ok, DB: ok (e2e)');
  await expectTouchTargets(page);
  await expectNoAxeViolations(page);

  // Новый браузер получает своё пространство (M4); токен переживает перезагрузку.
  await expect.poll(() => readDeviceToken(page)).toMatch(/^[A-Za-z0-9_-]{43}$/);
  const token = (await readDeviceToken(page))!;
  const auth = { Authorization: `Bearer ${token}` };
  expect((await request.get(`${API}/api/workspaces/current`, { headers: auth })).status()).toBe(
    200,
  );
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
});

test('settings: language and theme switch and survive a reload', async ({ page }) => {
  await page.goto('/settings');
  await page.getByTestId('lang-ru').locator('button').click();
  await expect(
    page.getByRole('heading', { level: 1, exact: true, name: 'Настройки' }),
  ).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page).toHaveTitle('Настройки · q-card');
  await expectTouchTargets(page);

  await page.getByTestId('theme-dark').locator('button').click();
  await expect(page.locator('html')).toHaveClass(/theme-dark/);
  await expect.poll(() => bodyBackground(page)).toBe(DARK_SURFACE);

  await page.reload();
  await expect(
    page.getByRole('heading', { level: 1, exact: true, name: 'Настройки' }),
  ).toBeVisible();
  await expect(page.locator('html')).toHaveClass(/theme-dark/);
  expect(await bodyBackground(page)).toBe(DARK_SURFACE);
  await expectNoAxeViolations(page);

  // Адресная строка Android следует за выбранной темой на любом экране, не только в настройках.
  await page.goto('/');
  await expect(page.locator('meta[name="theme-color"]').first()).toHaveAttribute(
    'content',
    '#121319',
  );
  await expect(page.locator('meta[name="theme-color"]').last()).toHaveAttribute(
    'content',
    '#121319',
  );
  await page.goto('/settings');

  await page.getByTestId('theme-system').locator('button').click();
  await expect.poll(() => bodyBackground(page)).toBe(LIGHT_SURFACE);
});

test.describe('Russian browser with a dark system theme', () => {
  test.use({ locale: 'ru-RU', colorScheme: 'dark' });

  test('starts in Russian with the dark theme and passes axe', async ({ page }) => {
    await page.goto('/');
    await expect(
      page.getByRole('heading', { level: 1, exact: true, name: 'Колоды' }),
    ).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
    expect(await bodyBackground(page)).toBe(DARK_SURFACE);
    await expectTouchTargets(page);
    await expectNoAxeViolations(page);
  });
});
