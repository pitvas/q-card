import { defineConfig, devices } from '@playwright/test';

const CI = Boolean(process.env['CI']);

// API в e2e всегда на PGlite в памяти: webServer наследует окружение, и выставленный в shell
// DATABASE_URL увёл бы тесты в настоящую базу.
delete process.env['DATABASE_URL'];

// Свои порты (3100, 4300): e2e не цепляется к `npm run dev` и чужим процессам на 3000/4200.
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  // Повтор нужен ради trace первой попытки; нестабильный тест всё равно валит job и не пропускает деплой.
  failOnFlakyTests: CI,
  reporter: CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4300',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'mobile-chromium', use: { ...devices['Pixel 7'] } }],
  webServer: [
    {
      name: 'api',
      command: 'node ../api/dist/main.js',
      url: 'http://localhost:3100/api/health',
      env: { PORT: '3100', PGLITE_DATA_DIR: 'memory://', APP_VERSION: 'e2e' },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      name: 'web',
      command: 'npx ng serve --port 4300 --proxy-config proxy.e2e.json',
      url: 'http://localhost:4300',
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
