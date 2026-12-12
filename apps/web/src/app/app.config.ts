import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  isDevMode,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { TitleStrategy, provideRouter } from '@angular/router';
import { provideTransloco } from '@jsverse/transloco';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth.interceptor';
import { BundledTranslocoLoader } from './core/bundled-transloco-loader';
import { LanguageService } from './core/language.service';
import { SessionService } from './core/session.service';
import { ThemeService } from './core/theme.service';
import { provideIcons } from './core/icons';
import { LANGS } from './core/preferences';
import { TranslatedTitleStrategy } from './core/translated-title-strategy';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    { provide: TitleStrategy, useClass: TranslatedTitleStrategy },
    provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
    provideIcons(),
    provideTransloco({
      config: {
        availableLangs: [...LANGS],
        defaultLang: 'en',
        fallbackLang: 'en',
        reRenderOnLangChange: true,
        prodMode: !isDevMode(),
      },
      loader: BundledTranslocoLoader,
    }),
    provideAppInitializer(() => inject(LanguageService).init()),
    // ThemeService при старте: на любом экране <meta name="theme-color"> следует за выбранной темой.
    provideAppInitializer(() => {
      inject(ThemeService);
    }),
    // Пространство создаётся при первом визите в фоне: Render просыпается до минуты, отрисовку не ждём.
    provideAppInitializer(() => {
      void inject(SessionService)
        .token()
        .catch(() => undefined);
    }),
  ],
};
