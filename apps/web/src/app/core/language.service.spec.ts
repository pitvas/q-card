import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { translocoTesting } from '../../testing/transloco';
import { LanguageService } from './language.service';
import { LANG_KEY } from './preferences';

describe('LanguageService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [translocoTesting()] });
  });

  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    document.documentElement.lang = 'en';
  });

  it('starts in Russian for a Russian browser without a saved choice', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('ru-RU');
    const service = TestBed.inject(LanguageService);
    await service.init();
    expect(service.lang()).toBe('ru');
    expect(TestBed.inject(TranslocoService).getActiveLang()).toBe('ru');
    expect(document.documentElement.lang).toBe('ru');
    expect(localStorage.getItem(LANG_KEY)).toBeNull();
  });

  it('prefers a saved choice over the browser language', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('ru-RU');
    localStorage.setItem(LANG_KEY, 'en');
    const service = TestBed.inject(LanguageService);
    await service.init();
    expect(service.lang()).toBe('en');
  });

  it('switches language, updates <html lang> and saves the choice', async () => {
    const service = TestBed.inject(LanguageService);
    await service.init();
    await service.use('ru');
    expect(service.lang()).toBe('ru');
    expect(TestBed.inject(TranslocoService).translate('settings.title')).toBe('Настройки');
    expect(document.documentElement.lang).toBe('ru');
    expect(localStorage.getItem(LANG_KEY)).toBe('ru');
  });
});
