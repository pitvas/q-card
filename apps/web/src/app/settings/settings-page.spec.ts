import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideIcons } from '../core/icons';
import { LanguageService } from '../core/language.service';
import { ThemeService } from '../core/theme.service';
import { translocoTesting } from '../../testing/transloco';
import { SettingsPage } from './settings-page';

const isHealth = (req: { url: string }) => req.url.endsWith('/api/health');

describe('SettingsPage', () => {
  let fixture: ComponentFixture<SettingsPage>;
  let http: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [SettingsPage, translocoTesting()],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideIcons()],
    });
    fixture = TestBed.createComponent(SettingsPage);
    http = TestBed.inject(HttpTestingController);
    await fixture.whenStable();
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
    document.documentElement.classList.remove('theme-light', 'theme-dark');
    document.documentElement.lang = 'en';
  });

  const element = () => fixture.nativeElement as HTMLElement;
  const status = () => element().querySelector('[data-testid="api-status"]')?.textContent?.trim();
  const toggle = (testId: string) =>
    element().querySelector<HTMLButtonElement>(`[data-testid="${testId}"] button`)!;

  async function flushHealth(
    respond: (req: ReturnType<HttpTestingController['expectOne']>) => void,
  ) {
    respond(http.expectOne(isHealth));
    await fixture.whenStable();
  }

  it('shows that the API is being checked until it answers', async () => {
    expect(status()).toBe('Checking the API…');
    await flushHealth((req) => req.flush({ status: 'ok', version: 'dev', db: 'ok' }));
  });

  it('marks the current theme choice', async () => {
    TestBed.inject(ThemeService).set('dark');
    await fixture.whenStable();
    expect(element().querySelector('[data-testid="theme-dark"]')?.classList).toContain(
      'mat-button-toggle-checked',
    );
    expect(localStorage.getItem('q-card.theme')).toBe('dark');
    http.expectOne(isHealth);
  });

  it('shows API and DB status with a shortened commit SHA', async () => {
    await flushHealth((req) =>
      req.flush({ status: 'ok', version: '0123456789abcdef0123456789abcdef01234567', db: 'ok' }),
    );
    expect(status()).toBe('API: ok, DB: ok (0123456)');
  });

  it('shows the database as unavailable on a 503', async () => {
    await flushHealth((req) =>
      req.flush(
        { status: 'degraded', version: 'dev', db: 'unavailable' },
        { status: 503, statusText: 'Service Unavailable' },
      ),
    );
    expect(status()).toBe('API: ok, DB: unavailable (dev)');
  });

  it('shows the API as unavailable when the request fails', async () => {
    await flushHealth((req) => req.flush('boom', { status: 500, statusText: 'Server Error' }));
    expect(status()).toBe('API: unavailable');
  });

  it('switches the theme', async () => {
    toggle('theme-dark').click();
    await fixture.whenStable();
    expect(TestBed.inject(ThemeService).preference()).toBe('dark');
    expect(document.documentElement.classList.contains('theme-dark')).toBe(true);
    http.expectOne(isHealth);
  });

  it('switches the language and re-renders in Russian', async () => {
    toggle('lang-ru').click();
    await vi.waitFor(() => expect(TestBed.inject(LanguageService).lang()).toBe('ru'));
    await fixture.whenStable();
    expect(element().querySelector('h1')?.textContent?.trim()).toBe('Настройки');
    expect(document.documentElement.lang).toBe('ru');
    http.expectOne(isHealth);
  });
});
