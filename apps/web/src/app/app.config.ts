import { provideHttpClient, withFetch } from '@angular/common/http';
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
import { BundledTranslocoLoader } from './core/bundled-transloco-loader';
import { LanguageService } from './core/language.service';
import { ThemeService } from './core/theme.service';
import { provideIcons } from './core/icons';
import { LANGS } from './core/preferences';
import { TranslatedTitleStrategy } from './core/translated-title-strategy';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    { provide: TitleStrategy, useClass: TranslatedTitleStrategy },
    provideHttpClient(withFetch()),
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
  ],
};
