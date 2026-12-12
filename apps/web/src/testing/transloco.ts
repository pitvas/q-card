import { TranslocoTestingModule } from '@jsverse/transloco';
import en from '../i18n/en.json';
import ru from '../i18n/ru.json';
import type { Lang } from '../app/core/preferences';

/** Transloco для unit-тестов: настоящие переводы, загружены синхронно. */
export function translocoTesting(lang: Lang = 'en') {
  return TranslocoTestingModule.forRoot({
    langs: { en, ru },
    translocoConfig: {
      availableLangs: ['en', 'ru'],
      defaultLang: lang,
      reRenderOnLangChange: true,
    },
    preloadLangs: true,
  });
}
